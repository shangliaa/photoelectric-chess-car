# walls.py — 挡板直线提取与全局定位
# 已知静态场地（3m×2m 矩形 + 四周挡板），不建图不跑 SLAM：
#   点云 → RANSAC 提取挡板直线 → 航向聚类对齐场地轴 → 各墙距离解算 (x,y)
# 思路对应论文①的"已知地图定位"，替代 Gmapping/AMCL 的极简裁剪版
# （裁剪依据见方案 v2 3.2 节与《可行性论证报告》3.5 节修正引导方案）

import math

import numpy as np

import config


class Pose:
    __slots__ = ('x', 'y', 'yaw', 'conf', 'n_walls', 'residual')

    def __init__(self, x, y, yaw, conf, n_walls, residual):
        self.x = x          # mm，场地系
        self.y = y          # mm
        self.yaw = yaw      # deg，CCW 为正，0=场地 +x 方向
        self.conf = conf    # 0-1 置信度
        self.n_walls = n_walls
        self.residual = residual  # mm，多墙一致性残差

    def __repr__(self):
        return f'Pose(x={self.x:.0f},y={self.y:.0f},yaw={self.yaw:.1f}°,conf={self.conf:.2f},{self.n_walls}墙)'


class Wall:
    __slots__ = ('phi', 'rho', 'n_pts', 'extent')

    def __init__(self, phi, rho, n_pts, extent):
        self.phi = phi      # 法向角 deg [0,360)
        self.rho = rho      # mm，车到直线的法向距离（恒 ≥0）
        self.n_pts = n_pts
        self.extent = extent  # mm，直线跨度


def polar_to_xy(points):
    """ScanPoint 列表 → 车体系 xy（x 前、y 左，mm）。雷达角度顺时针为正 → y 取负。"""
    if not points:
        return np.empty((0, 2))
    a = np.radians([p.bearing_deg for p in points])
    r = np.array([p.dist_mm for p in points])
    return np.column_stack((r * np.cos(a), -r * np.sin(a)))


def extract_walls(points, max_lines=None):
    """RANSAC 提取挡板直线，返回 Wall 列表（按内点数降序）。"""
    if max_lines is None:
        max_lines = config.WALL_MAX_LINES
    xy = polar_to_xy([p for p in points if p.dist_mm <= config.WALL_RANGE_LIMIT_MM])
    walls = []
    rng = np.random.default_rng(7)
    for _ in range(max_lines):
        n = len(xy)
        if n < config.WALL_MIN_INLIERS:
            break
        best_in, best_model = None, None
        for _ in range(200):
            i, j = rng.integers(0, n, 2)
            if i == j:
                continue
            p, q = xy[i], xy[j]
            d = q - p
            norm = math.hypot(d[0], d[1])
            if norm < config.WALL_MIN_EXTENT_MM * 0.5:
                continue
            nv = np.array([-d[1], d[0]]) / norm
            rho = float(nv @ p)
            dist = np.abs(xy @ nv - rho)
            inl = dist < config.WALL_RANSAC_TOL_MM
            cnt = int(inl.sum())
            if best_in is None or cnt > int(best_in.sum()):
                best_in, best_model = inl, (nv, rho)
        if best_in is None or int(best_in.sum()) < config.WALL_MIN_INLIERS:
            break
        # 内点上最小二乘精修（总体最小二乘：PCA 主方向）
        pts = xy[best_in]
        mean = pts.mean(axis=0)
        u, s, vt = np.linalg.svd(pts - mean, full_matrices=False)
        direction = vt[0]
        nv = np.array([-direction[1], direction[0]])
        if nv[0] < 0:
            nv = -nv
        rho = float(nv @ mean)
        # ★ rho 归一化为正：nv 强制朝 +x 后，线在车另一侧时 rho 为负，
        #   localize 按 phi 归边会把"西侧墙"错当 east（x 冒出 3000 级假值）。
        #   翻转法向使 rho≥0 恒成立，phi 始终为真实外法向。
        if rho < 0:
            nv = -nv
            rho = -rho
        proj = (pts - mean) @ direction
        extent = float(proj.max() - proj.min())
        xy = xy[~best_in]
        if extent < config.WALL_MIN_EXTENT_MM:
            continue
        walls.append(Wall(math.degrees(math.atan2(nv[1], nv[0])) % 360.0, rho,
                          len(pts), extent))
    walls.sort(key=lambda w: -w.n_pts)
    return walls


def wrap(angle):
    return (angle + 180) % 360 - 180


def localize(walls, previous=None, initial_yaw=None, dt=0.2):
    """Select a rectangle solution from measured normals and a heading prior.
    Return None on loss of observability. Never invent a missing coordinate.
    """
    valid = [w for w in walls if w.extent >= config.WALL_MIN_EXTENT_MM
             and w.n_pts >= config.WALL_MIN_INLIERS]
    if len(valid) < 2:
        return None
    prior = previous.yaw if previous else (
        config.START_YAW if initial_yaw is None else initial_yaw)
    # Fit orthogonal families modulo 90 degrees, independent of wrap at zero.
    groups = [[v for v in valid if abs(wrap(4*(v.phi-w.phi))) <= 32]
              for w in valid]
    group = max(groups, key=lambda g: sum(w.n_pts for w in g))
    z = sum(w.n_pts * np.exp(4j * math.radians(w.phi)) for w in group)
    base = -math.degrees(np.angle(z)) / 4
    candidates = []
    for turn in range(4):
        yaw = (base + turn*90) % 360
        delta = abs(wrap(yaw-prior))
        if delta > (min(65, 15+240*dt) if previous else 42):
            continue
        sides = {}
        for w in group:
            psi = (w.phi+yaw) % 360
            i = round(psi/90) % 4
            if abs(wrap(psi-i*90)) <= 8 and (i not in sides or
                                                 sides[i].n_pts < w.n_pts):
                sides[i] = w
        axes = [[], []]
        for i,w in sides.items():
            half = (config.FIELD_HALF_X, config.FIELD_HALF_Y)[i%2]
            axes[i%2].append(((half-w.rho)*(1 if i < 2 else -1), w.n_pts))
        if not all(axes):
            continue
        residual = max(max(a for a,_ in ax)-min(a for a,_ in ax) for ax in axes)
        if residual > 100:
            continue
        x,y = [sum(a*n for a,n in ax)/sum(n for _,n in ax) for ax in axes]
        c,s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        x -= config.LIDAR_FORWARD_MM*c - config.LIDAR_LEFT_MM*s
        y -= config.LIDAR_FORWARD_MM*s + config.LIDAR_LEFT_MM*c
        if abs(x) > config.FIELD_HALF_X or abs(y) > config.FIELD_HALF_Y:
            continue
        jump = math.hypot(x-previous.x,y-previous.y) if previous else 0
        if previous and jump > min(500,100+1000*dt):
            continue
        count = len(sides)
        support = sum(w.n_pts for w in sides.values())
        conf = (0.17*count + 0.32*min(support/220,1))*(1-residual/250)
        # Two perpendicular walls alone do not establish the field axes.
        if count < 3:
            conf = min(conf, 0.45)
        pose = Pose(x,y,yaw,conf,count,residual)
        candidates.append((delta + residual*0.25 + jump*0.05, pose))
    return min(candidates, key=lambda t:t[0])[1] if candidates else None


class Tracker:
    def __init__(self, initial_yaw=None):
        self.initial_yaw = initial_yaw
        self.pose = None
        self.ts = None
        self.first = None

    def update(self, walls, stamp):
        if self.first is None:
            self.first = stamp
        # With no recent reference, a half-turn is indistinguishable. Require
        # reseeding at a known heading after a long outage.
        if stamp-(self.ts if self.ts is not None else self.first) > 0.75:
            return None
        dt = stamp-self.ts if self.ts is not None else 0.2
        if dt <= 0:
            return None
        p = localize(walls, self.pose, self.initial_yaw, dt)
        if p is None or p.conf < config.POSE_CONF_MIN:
            return None
        self.pose, self.ts = p, stamp
        return p

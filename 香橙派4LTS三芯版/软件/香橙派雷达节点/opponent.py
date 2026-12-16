# opponent.py — 对方车/大障碍检测
# 原理：剔除挡板内点后，剩余点云中"大尺寸簇"（≫棋子上限）即对方车或大型障碍。
# 用途：OBJ 摘要（K230 用于避让，防"恶意冲撞对方车扣分"）——方案 v2 4.1 节

import time

import numpy as np

import config


class Opponent:
    __slots__ = ('bearing', 'dist', 'size', 'near', 'last_ts', 'hits')

    def __init__(self):
        self.bearing = 0.0   # deg，顺时针为正（车体系）
        self.dist = 0.0      # mm
        self.size = 0.0      # mm，簇外接尺寸
        self.near = False    # dist < OPP_NEAR_MM → K230 应避让
        self.last_ts = 0.0
        self.hits = 0

    def valid(self, max_age_s=1.0):
        return self.hits > 0 and (time.monotonic() - self.last_ts) < max_age_s

    def __repr__(self):
        return f'OPP({self.bearing:.0f}°,{self.dist:.0f}mm,s{self.size:.0f}{"!近" if self.near else ""})'


class OpponentDetector:
    """按距离排序返回本圈障碍候选。"""

    LINK_MM = 120.0  # 聚类连接距离（大于棋子的 60mm）

    def __init__(self):
        self.state = Opponent()

    def update(self, scan, wall_inlier_mask_fn=None):
        pts = [p for p in scan
               if not (wall_inlier_mask_fn and wall_inlier_mask_fn(p))]
        clusters = self._cluster(pts) if len(pts) >= 5 else []
        targets = []
        for cl in clusters:
            if (cl['n'] >= 5 and
                    config.OPP_CLUSTER_MIN_MM <= cl['size'] <= config.OPP_CLUSTER_MAX_MM):
                obj = Opponent()
                obj.bearing, obj.dist = cl['bearing'], cl['dist']
                obj.size, obj.near = cl['size'], obj.dist < config.OPP_NEAR_MM
                obj.last_ts, obj.hits = time.monotonic(), 1
                targets.append(obj)
        # Keep all directions. Empty scan explicitly clears previous detections.
        return sorted(targets, key=lambda obj: obj.dist)

    def _cluster(self, pts):
        n = len(pts)
        xy = np.empty((n, 2))
        a = np.radians([p.bearing_deg for p in pts])
        r = np.array([p.dist_mm for p in pts])
        xy[:, 0] = r * np.cos(a)
        xy[:, 1] = -r * np.sin(a)
        xy[:,0] += config.LIDAR_FORWARD_MM
        xy[:,1] += config.LIDAR_LEFT_MM
        parent = list(range(n))

        def find(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        link2 = self.LINK_MM ** 2
        for i in range(n):
            offsets = xy[i+1:]-xy[i]
            for j in np.flatnonzero(np.sum(offsets*offsets,axis=1) < link2)+i+1:
                ri, rj = find(i), find(j)
                if ri != rj:
                    parent[ri] = rj
        groups = {}
        for i in range(n):
            groups.setdefault(find(i), []).append(i)
        out = []
        for idx in groups.values():
            g = xy[idx]
            sx = float(g[:, 0].max() - g[:, 0].min())
            sy = float(g[:, 1].max() - g[:, 1].min())
            out.append({
                'n': len(idx),
                'bearing': float(np.degrees(np.arctan2(-g[:,1].mean(), g[:,0].mean()))) % 360.0,
                'dist': float(np.hypot(g[:,0],g[:,1]).min()),
                'size': (sx ** 2 + sy ** 2) ** 0.5,
            })
        return out

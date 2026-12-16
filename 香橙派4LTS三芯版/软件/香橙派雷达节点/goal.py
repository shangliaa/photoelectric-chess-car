# goal.py — 己方球门方位解算
# 场地系先验球门位置（config.GOAL_FIELD_POS）+ 雷达定位 Pose → 车体系方位/距离
# 供 GOAL,<bearing>,<dist> 摘要：K230 全程知道"往哪边推"，防止推错门

import math

import config


def goal_in_car_frame(pose):
    """Pose → (bearing_deg, dist_mm)。
    bearing：车体系顺时针为正（与雷达角度/摘要协议一致，0=车头正前方）。
    pose 为 None 返回 None。
    """
    if pose is None:
        return None
    gx, gy = config.GOAL_FIELD_POS
    dx = gx - pose.x
    dy = gy - pose.y
    dist = math.hypot(dx, dy)
    if dist < 1.0:
        return 0.0, 0.0
    # 场地系方位角（CCW，从场地 +x 起）
    field_ang = math.atan2(dy, dx)
    # 旋转到车体系：减去车头航向（CCW）→ 车体系 CCW 角 → 取负得顺时针 bearing
    car_ccw = field_ang - math.radians(pose.yaw)
    bearing = (-math.degrees(car_ccw)) % 360.0
    return bearing, dist

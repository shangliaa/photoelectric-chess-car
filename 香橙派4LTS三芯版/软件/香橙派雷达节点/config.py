# config.py — 香橙派雷达节点配置（赛题一 三芯架构）
# 香橙派4LTS 只跑雷达：T-mini Plus 点云 → 定位/球门/对方车 → 摘要发给 K230
# 协议依据：《YDLIDAR T-mini Plus 开发手册 V1.0》3.1 节
#           《T-miniPlus雷达硬件连接说明.md》《T-miniPlus雷达集成可行性论证报告.md》

# ---------- 串口 ----------
LIDAR_PORT = '/dev/ttyUSB_lidar'   # udev 固定别名（见 README，未配置时改为 /dev/ttyUSB0）
LIDAR_BAUD = 230400                # 数据手册 2.2 节
K230_PORT = '/dev/ttyUSB_k230'     # USB-TTL → K230 12pin 排针3(GPIO33 RX)/排针5(GPIO32 TX)
K230_BAUD = 115200

# ---------- 场地常量（区赛参考细则 2026-11：净尺寸 3m×2m，四周 300mm 挡板）----------
# 场地坐标系：几何中心为原点，x 轴指向"东"（任一定义，装车时标定一致即可），
# y 轴指向"北"，航向为从 x 轴起逆时针（CCW）度数。
# 区域布局（细则图1）：球门区 400×600 居两端线中央；发车区 300×300 两侧；
#                     中央棋子堆放区 600×600（32 枚棋子全部随机布于此区）。
# 注意：挡板已加高至 300mm（原 80mm），雷达任何合理安装高度的扫描面都在
#       挡板高度以下，定位不再受挡板顶高度约束，且场外杂波被挡板屏蔽。
FIELD_HALF_X = 1500.0   # mm，东西挡板
FIELD_HALF_Y = 1000.0   # mm，南北挡板

# 从己方发车区启动。车身沿长轴朝场内，不能斜放 288 mm 宽推板。
MY_GOAL_SIDE = 'west'
SIDE = -1 if MY_GOAL_SIDE == 'west' else 1
GOAL_FIELD_POS = (SIDE * 1300.0, 0.0)
START_YAW = 0.0 if SIDE < 0 else 180.0
# 雷达光心相对轮轴中点的前、左偏置，装车后填写
LIDAR_FORWARD_MM = 0.0
LIDAR_LEFT_MM = 0.0
SCAN_TTL = 0.32
# ---------- 点云过滤 ----------
RANGE_MIN_MM = 60      # T-mini Plus 盲区 0.05m，留裕量
RANGE_MAX_MM = 3500    # 场地对角线 3.6m 内
FLAG_FILTER = True     # 过滤干扰标记点（Flag=2 镜面反射 / Flag=3 环境光，手册 3.1.3）

# 零位角标定：雷达 0° 标记相对"车头正前方"的角度偏移（顺时针为正，度）
# 标定方法：车头正前方放一块挡板，看点云中挡板回波的角度，取其均值填入
ANGLE_OFFSET_DEG = 337.3

# 车身遮挡扇区
# 每项 (中心方位度, 半宽)，装车后用点云视图实测填入；Mode B 留空
WHEEL_BLIND_SECTORS = []

# ---------- 挡板定位（walls.py）----------
WALL_RANSAC_TOL_MM = 25.0     # 直线内点距离阈值
WALL_MIN_INLIERS = 25         # 一条挡板直线最少点数
WALL_MIN_EXTENT_MM = 250.0    # 挡板直线最短跨度
WALL_MAX_LINES = 4
WALL_RANGE_LIMIT_MM = 3600.0  # 参与定位的点距离上限

# ---------- 棋子检测（已撤销）----------
# 区赛参考细则明确：棋子直径 67mm、厚 17mm、平放。雷达最低可达扫描面约 50mm，
# 物理上高于 17mm 棋顶，雷达永远看不到棋子 → Mode A（雷达找子）撤销。
# 雷达固定职责：定位 + 球门 + 对方车避撞；找子全靠 K230 视觉。

# ---------- 对方车检测（opponent.py）----------
OPP_CLUSTER_MIN_MM = 120.0      # 簇外接尺寸下限（棋子直径上限 67mm 以下的大家伙）
OPP_CLUSTER_MAX_MM = 900.0
OPP_NEAR_MM = 300.0             # 小于此距离通知 K230 避让（防"恶意冲撞"）

# ---------- 摘要输出（digest_link.py）----------
DIGEST_RATE_HZ = 10
POSE_CONF_MIN = 0.5             # 低于门限不下发

# ---------- 日志 ----------
LOG_LEVEL = 'INFO'

"""W288. Millimetres. Red/west and white/east must match the lidar node."""
MY_COLOR = 'red'
MATCH_MS = 120000       # 加赛 60000。板载辅助上限，裁判计时为准
RADAR_BAUD = UART_BAUDRATE = 115200
RADAR_HEARTBEAT_MS = 2000
SCAN_MS = 400
MIN_CONF = 0.50
IMG_WIDTH, IMG_HEIGHT, IMG_CENTER_X = 640,480,320
BLADE_MM = 288
SWEEP_MM = 210
CLEARANCE = 30
CONTACT_MM = 160.5
PRE_PUSH_MM = 310
GOAL_X = -1300 if MY_COLOR=='red' else 1300
SEARCH_OPP_FALLBACK_MS = 8000
MOVE_SPEED = 25
TURN_SPEED = 24
PUSH_SPEED = 18
# 标定工具生成 9 个系数。空值仅观察，不虚构摄像头安装外参。
GROUND_H = None
# 未测色时，球门只用场地几何，独立色块调试默认关闭。
GOAL_THRESHOLD = {'red': None, 'white': None}[MY_COLOR]
BLOB_AREA_MIN = 500
PIECE_VALUES = {
    # 红字（甲队）
    'red_shuai': 10,   # 帅
    'red_shi':   2,    # 仕
    'red_xiang': 2,    # 相
    'red_ma':    3,    # 马
    'red_che':   5,    # 车
    'red_pao':   3,    # 炮
    'red_bing':  1,    # 兵
    # 白字（乙队）
    'white_jiang': 10, # 将
    'white_shi':   2,  # 士
    'white_xiang': 2,  # 象
    'white_ma':    3,  # 马
    'white_che':   5,  # 车
    'white_pao':   3,  # 炮
    'white_zu':    1,  # 卒
}

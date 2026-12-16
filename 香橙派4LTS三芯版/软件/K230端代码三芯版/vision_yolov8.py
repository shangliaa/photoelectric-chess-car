# vision_yolov8.py — K230 摄像头采集 + YOLOv8 kmodel 棋子检测（现行唯一视觉模块）
# 旧管线 vision.py / vision_ocr.py / vision_kmodel.py 已随新棋子（黑底红/白字）退役删除

import gc
from media.media import *
from libs.PipeLine import PipeLine, ScopedTiming
from libs.YOLO import YOLOv8
from libs.Utils import *
import config

# YOLOv8 标签 -> config.PIECE_VALUES 键 的映射（与训练 data.yaml 类别顺序一致）
# 区赛参考细则 2026-11：棋体黑底，红字=甲队(hong-*)，白字=乙队(bai-*)，双面同字
# 类别 ID 顺序（训练时 data.yaml 必须一致）：白系 0-6，红系 7-13
KMODEL_TO_CONFIG = {
    'bai-zu': 'white_zu',
    'bai-xiang': 'white_xiang',
    'bai-ma': 'white_ma',
    'bai-pao': 'white_pao',
    'bai-che': 'white_che',
    'bai-shi': 'white_shi',
    'bai-jiang': 'white_jiang',
    'hong-bing': 'red_bing',
    'hong-xiang': 'red_xiang',
    'hong-shi': 'red_shi',
    'hong-shuai': 'red_shuai',
    'hong-ma': 'red_ma',
    'hong-pao': 'red_pao',
    'hong-che': 'red_che',
}

RGB888P_SIZE = [640, 480]
KMODEL_PATH = "/sdcard/yolov8/best_yolov8.kmodel"


class Vision:
    def __init__(self):
        self.pl = None
        self.yolo = None
        self.labels = []
        # 帧缓存：同一帧的推理只算一次
        self._cache_img_id = None
        self._cache_pieces = None
        self._init_pipeline()
        self._init_detector()
        print('[vision] YOLOv8 视觉模块初始化完成')

    # ---------- Pipeline + YOLOv8 初始化 ----------
    def _init_pipeline(self):
        self.pl = PipeLine(rgb888p_size=RGB888P_SIZE,
                           display_size=RGB888P_SIZE,
                           display_mode="lcd")
        self.pl.create()
        self.display_size = self.pl.display_size

    def _init_detector(self):
        self.labels = [
            'bai-zu', 'bai-xiang', 'bai-ma', 'bai-pao', 'bai-che', 'bai-shi', 'bai-jiang',
            'hong-bing', 'hong-xiang', 'hong-shi', 'hong-shuai', 'hong-ma', 'hong-pao', 'hong-che',
        ]
        self.yolo = YOLOv8(
            task_type="detect",
            mode="video",
            kmodel_path=KMODEL_PATH,
            labels=self.labels,
            rgb888p_size=RGB888P_SIZE,
            model_input_size=[320, 320],
            display_size=self.display_size,
            conf_thresh=0.45,
            nms_thresh=0.45,
            max_boxes_num=50,
            debug_mode=0,
        )
        self.yolo.config_preprocess()
        print('[vision] YOLOv8 kmodel 加载完成，类别数=%d' % len(self.labels))

    # ---------- 帧获取 ----------
    def snapshot(self):
        """获取一帧图像（RGB888P，供模型推理）。"""
        self._cache_img_id = None
        return self.pl.get_frame()

    # ---------- YOLOv8 棋子检测 ----------
    def find_my_pieces(self, img):
        """用 YOLOv8 检测所有棋子，返回 blob 列表。

        每个 blob 含：x,y,w,h,cx,cy,area, color(red/white), type(config键), value(分值), confidence
        """
        img_id = id(img)
        if self._cache_img_id == img_id and self._cache_pieces is not None:
            return self._cache_pieces

        res = self.yolo.run(img)
        pieces = []

        # res 格式: numpy 数组 [[x1,y1,x2,y2,score,class_id], ...]（rgb888p_size 坐标系）
        if res is not None:
            try:
                n = len(res)
            except TypeError:
                n = 0
            for i in range(n):
                det = res[i]
                x1 = int(det[0])
                y1 = int(det[1])
                x2 = int(det[2])
                y2 = int(det[3])
                score = float(det[4])
                cls_id = int(det[5])
                w = x2 - x1
                h = y2 - y1
                if w <= 0 or h <= 0:
                    continue
                cx = (x1 + x2) // 2
                cy = (y1 + y2) // 2
                area = w * h
                yolo_label = self.labels[cls_id] if 0 <= cls_id < len(self.labels) else ''
                config_key = KMODEL_TO_CONFIG.get(yolo_label, '')
                color = 'red' if yolo_label.startswith('hong') else 'white'
                value = config.PIECE_VALUES.get(config_key, 0)

                # 解码保留贴边目标，搜索阶段另行筛选
                if not config_key or not (0 <= cx < 640 and 0 <= cy < 480):
                    continue
                pieces.append({
                    'x': x1, 'y': y1, 'w': w, 'h': h,
                    'cx': cx, 'cy': cy, 'area': area,
                    'color': color,
                    'type': config_key,
                    'value': value,
                    'confidence': score,
                    'edge': min(x1,y1,640-x2,480-y2)<3,
                })

        self._cache_img_id = img_id
        self._cache_pieces = pieces
        return pieces

    def find_all_pieces(self, img, judge_color=False):
        """兼容旧接口：返回所有棋子（模型已含颜色，judge_color 忽略）。"""
        return self.find_my_pieces(img)

    def find_red_pieces(self, img):
        return [p for p in self.find_my_pieces(img) if p['color'] == 'red']

    def find_white_pieces(self, img):
        return [p for p in self.find_my_pieces(img) if p['color'] == 'white']

    # ---------- 球门检测（颜色阈值，保留原逻辑） ----------
    def find_goal(self, img):
        """返回球门色块（取最大的一个），无则 None。"""
        if config.GOAL_THRESHOLD is None:
            return None
        goal_img = img
        try:
            blobs = goal_img.find_blobs([config.GOAL_THRESHOLD],
                                        area_threshold=config.BLOB_AREA_MIN,
                                        pixels_threshold=config.BLOB_AREA_MIN,
                                        merge=True)
        except Exception:
            return None
        if not blobs:
            return None
        best = max(blobs, key=lambda b: b[2] * b[3])
        return {
            'x': best[0], 'y': best[1], 'w': best[2], 'h': best[3],
            'cx': best[5], 'cy': best[6], 'area': best[4]
        }

    # ---------- 绘制 / 显示 ----------
    def draw_blobs(self, img, blobs, color=(0, 255, 0)):
        """在 OSD 层绘制棋子框 + 类别标签（调试用）。"""
        for b in blobs:
            self.pl.osd_img.draw_rectangle(b['x'], b['y'], b['w'], b['h'],
                                           color=color, thickness=2)
            self.pl.osd_img.draw_cross(b['cx'], b['cy'], color=color, thickness=2)
            if 'type' in b and b['type']:
                conf = b.get('confidence', 0)
                label = '%s %.2f' % (b['type'], conf)
                if not config.GROUND_H:
                    label += ' (%d,%d)' % (b['cx'], b['cy'])
                if b.get('color') == 'red':
                    txt_color = (255, 0, 0, 255)
                else:
                    txt_color = (255, 255, 255, 255)
                self.pl.osd_img.draw_string_advanced(
                    b['x'], max(0, b['y'] - 22), 16, label, color=txt_color)

    def draw_string(self, x, y, text, color=(255, 255, 255)):
        self.pl.osd_img.draw_string_advanced(x, y, 24, text, color=color)

    def clear_osd(self):
        self.pl.osd_img.clear()

    def show_image(self):
        self.pl.show_image()

    # ---------- 资源释放 ----------
    def deinit(self):
        try:
            if self.yolo:
                self.yolo.deinit()
        except Exception:
            pass
        try:
            if self.pl:
                self.pl.destroy()
        except Exception:
            pass
        try:
            MediaManager.deinit()
        except Exception:
            pass

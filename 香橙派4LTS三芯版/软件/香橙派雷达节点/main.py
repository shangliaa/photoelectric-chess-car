# main.py — 香橙派4LTS 雷达节点主程序（赛题一 三芯架构）
# 职责（方案 v2 已批准 + 区赛参考细则 2026-11 修订）：T-mini Plus 点云 → 定位/球门/对方车 → 摘要 → K230
# 不做：决策（K230）、运动（ESP32-S3）、找子（棋子厚 17mm 平放，雷达物理不可见，Mode A 已撤销）
# K230 侧心跳超时自动降级，本节点故障不影响纯视觉兜底逻辑

import logging
import math
import time

import config
from lidar_driver import TMiniPlus
from walls import extract_walls, Tracker
from goal import goal_in_car_frame
from opponent import OpponentDetector
from digest_link import DigestLink

logging.basicConfig(
    level=getattr(logging, config.LOG_LEVEL),
    format='%(asctime)s %(levelname)s %(message)s')
log = logging.getLogger('lidar_node')


def make_wall_mask(walls, tol_mm=None):
    """生成 ScanPoint→bool 函数：点是否落在挡板直线附近（供棋子/对方车检测剔除）。"""
    if tol_mm is None:
        tol_mm = config.WALL_RANSAC_TOL_MM
    lines = [(math.radians(w.phi), w.rho) for w in walls]

    def mask(p):
        if not lines:
            return False
        x = p.dist_mm * math.cos(math.radians(p.bearing_deg))
        y = -p.dist_mm * math.sin(math.radians(p.bearing_deg))
        for phi, rho in lines:
            if abs(x * math.cos(phi) + y * math.sin(phi) - rho) < tol_mm:
                return True
        return False

    return mask


def main():
    log.info('雷达节点启动（职责：定位+球门+对方车避撞；找子由 K230 视觉负责）')

    lidar = TMiniPlus(config.LIDAR_PORT, config.LIDAR_BAUD)
    lidar.start()

    opp_det = OpponentDetector()

    digest = DigestLink()

    tracker = Tracker()
    last_scan_ts = 0.0
    last_status = 0.0
    try:
        while True:
            scan, stamp = lidar.snapshot()
            now = time.monotonic()
            if not scan or stamp == last_scan_ts or now-stamp > config.SCAN_TTL:
                if now-last_status > 3:
                    log.warning('等待新点云 %s', lidar.error or '')
                    last_status = now
                time.sleep(0.01)
                continue
            last_scan_ts = stamp
            walls = extract_walls(scan)
            pose = tracker.update(walls, stamp)
            goal = goal_in_car_frame(pose)
            objects = opp_det.update(scan, make_wall_mask(walls))
            digest.publish(stamp, pose, goal, objects)
            if now-last_status >= 1:
                log.info('walls=%d pose=%s goal=%s objects=%d age=%.3f',
                         len(walls), pose, goal, len(objects), time.monotonic()-stamp)
                last_status = now
    except KeyboardInterrupt:
        log.info('用户中断')
    finally:
        digest.close()
        lidar.stop()
        log.info('已退出，共发送 %d 条摘要', digest.tx_count)


if __name__ == '__main__':
    main()

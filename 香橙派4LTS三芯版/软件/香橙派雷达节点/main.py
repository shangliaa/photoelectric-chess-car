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


def run_node(digest):
    # 首次上电可以等待晚接入的雷达。已有扫描后再断线，朝向先验作废。
    had_scan = False
    next_warning = 0.0
    while True:
        lidar = None
        try:
            try:
                lidar = TMiniPlus(config.LIDAR_PORT, config.LIDAR_BAUD)
                lidar.start()
            except OSError as exc:
                reason = str(exc)
            else:
                tracker = None if had_scan else Tracker()
                opp_det = OpponentDetector()
                last_scan_ts = last_status = 0.0
                last_rx = time.monotonic()
                log.info('雷达已打开 %s，等待新圈', config.LIDAR_PORT)
                if tracker is None:
                    log.warning('雷达重连，仅恢复扫描。回到已知发车朝向后重启服务以恢复定位')
                while True:
                    scan, stamp = lidar.snapshot()
                    now = time.monotonic()
                    if lidar.error:
                        reason = lidar.error
                        break
                    if stamp != last_scan_ts and 0 <= now-stamp <= config.SCAN_TTL:
                        last_scan_ts = last_rx = stamp
                        if scan:
                            had_scan = True
                            walls = extract_walls(scan)
                            pose = tracker.update(walls, stamp) if tracker else None
                            goal = goal_in_car_frame(pose)
                            objects = opp_det.update(scan, make_wall_mask(walls))
                            if not lidar.error:
                                digest.publish(stamp, pose, goal, objects)
                            if now-last_status >= 1:
                                log.info('walls=%d pose=%s goal=%s objects=%d age=%.3f',
                                         len(walls), pose, goal, len(objects), time.monotonic()-stamp)
                                last_status = now
                    if now-last_rx >= 3.0:
                        reason = '连续 3 秒无新圈'
                        break
                    time.sleep(0.01)
        finally:
            digest.invalidate()
            if lidar is not None:
                lidar.stop()
        now = time.monotonic()
        if now >= next_warning:
            log.warning('雷达未就绪 %s，1 秒后重试：%s', config.LIDAR_PORT, reason)
            next_warning = now + 10
        time.sleep(1.0)


def main():
    log.info('雷达节点启动')
    digest = DigestLink()
    try:
        run_node(digest)
    except KeyboardInterrupt:
        log.info('用户中断')
    finally:
        digest.close()
        log.info('已退出，共发送 %d 条摘要', digest.tx_count)


if __name__ == '__main__':
    main()

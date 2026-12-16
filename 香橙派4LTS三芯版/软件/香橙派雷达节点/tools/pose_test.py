# pose_test.py — 定位算法离线/在线验证工具
# 在线：实时打印 walls/pose，验证 ANGLE_OFFSET_DEG 标定与四墙解算
# 用法：
#   python3 pose_test.py                       # 实时定位
#   python3 pose_test.py --static              # 静止放车，连续 20 圈统计位姿抖动（验收指标 ±30mm/±3°）

import argparse
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import numpy as np

import config
from lidar_driver import TMiniPlus
from walls import extract_walls, Tracker


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', default='/dev/ttyUSB_lidar')
    ap.add_argument('--baud', type=int, default=230400)
    ap.add_argument('--static', action='store_true', help='统计 20 圈位姿抖动')
    ap.add_argument('--yaw', type=float, default=config.START_YAW, help='实际首帧航向 CCW')
    args = ap.parse_args()
    tracker, last = Tracker(args.yaw), None

    lidar = TMiniPlus(args.port, args.baud)
    lidar.start()

    hist = []
    print('Ctrl+C 退出。期望：x/y 抖动 ≤30mm，yaw 抖动 ≤3°')
    try:
        while True:
            scan, stamp = lidar.snapshot()
            if not scan or stamp == last or time.monotonic()-stamp > config.SCAN_TTL:
                time.sleep(0.02)
                continue
            walls = extract_walls(scan)
            last = stamp
            pose = tracker.update(walls, stamp)
            if pose is None:
                print(f'walls={len(walls)} 定位失败（检查有效墙、残差、方向与参考超时）')
                continue
            if args.static:
                hist.append((pose.x, pose.y, pose.yaw))
                if len(hist) >= 20:
                    arr = np.array(hist)
                    arr[:,2] = np.degrees(np.unwrap(np.radians(arr[:,2])))
                    print(f'20 圈统计: x={arr[:,0].mean():.0f}±{arr[:,0].std():.0f}mm '
                          f'y={arr[:,1].mean():.0f}±{arr[:,1].std():.0f}mm '
                          f'yaw={arr[:,2].mean():.1f}±{arr[:,2].std():.1f}° conf={pose.conf:.2f}')
                    hist = []
            else:
                print(f'walls={len(walls)} {pose}')
            time.sleep(0.2)
    except KeyboardInterrupt:
        pass
    finally:
        lidar.stop()


if __name__ == '__main__':
    main()

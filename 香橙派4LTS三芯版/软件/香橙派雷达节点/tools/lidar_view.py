# lidar_view.py — 点云实时视图（联调标定工具）
# 用途：①标定 config.ANGLE_OFFSET_DEG（车头前放挡板看回波角度）
#       ②实测 WHEEL_BLIND_SECTORS 车轮遮挡扇区（Mode A）
#       ③M0 实测：棋子放在 0.5/1/2m 处看有无稳定回波（Mode A 可行性判定）
# 用法：python3 lidar_view.py [--port /dev/ttyUSB_lidar] [--baud 230400]
#   无屏/远程查看：python3 lidar_view.py --save pointcloud.png
#   → 每秒存一帧 PNG；VS Code 打开该文件会随磁盘更新自动刷新，等效远程实时视图
# ⚠️ 运行前先停后台服务（串口互斥）：sudo systemctl stop opi-lidar

import argparse
import math
import os
import sys
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import matplotlib
import matplotlib.pyplot as plt

from lidar_driver import TMiniPlus


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', default='/dev/ttyUSB_lidar')
    ap.add_argument('--baud', type=int, default=230400)
    ap.add_argument('--max-mm', type=float, default=3600)
    ap.add_argument('--save', metavar='PNG', default=None,
                    help='无界面模式：每秒把点云存到指定 PNG（VS Code 打开自动刷新）')
    args = ap.parse_args()

    if args.save:
        # 无显示环境（SSH 远程）必须用离屏后端
        os.environ.setdefault('MPLBACKEND', 'Agg')
        matplotlib.use('Agg')

    lidar = TMiniPlus(args.port, args.baud)
    lidar.start()

    freq_hz = None
    last = None

    plt.ion()
    fig, ax = plt.subplots(figsize=(7, 7))
    sc = ax.scatter([], [], s=4)
    ax.set_xlim(-args.max_mm, args.max_mm)
    ax.set_ylim(-args.max_mm, args.max_mm)
    ax.set_aspect('equal')
    ax.grid(True)
    ax.set_xlabel('x 前 (mm)')
    ax.set_ylabel('y 左 (mm)')

    try:
        while plt.fignum_exists(fig.number):
            scan, stamp = lidar.snapshot()
            if scan and stamp != last and time.monotonic()-stamp <= 0.5:
                if last is not None:
                    freq_hz = round(1.0/(stamp-last), 1)
                last = stamp
                pts = [p for p in scan if p.dist_mm <= args.max_mm]
                if pts:
                    xs = [p.dist_mm * math.cos(math.radians(p.bearing_deg)) for p in pts]
                    ys = [-p.dist_mm * math.sin(math.radians(p.bearing_deg)) for p in pts]
                    sc.set_offsets(list(zip(xs, ys)))
                    title = f'{len(pts)} pts  |  view={freq_hz}Hz'
                    if args.save:
                        title += f'  |  {time.strftime("%H:%M:%S")}'
                    ax.set_title(title)
            if args.save:
                # 先存 .tmp.png 再原子替换，避免 VS Code 读到半张图
                fig.savefig(args.save + '.tmp.png', dpi=90)
                os.replace(args.save + '.tmp.png', args.save)
                time.sleep(1.0)
            else:
                plt.pause(0.1)
    except KeyboardInterrupt:
        pass
    finally:
        lidar.stop()
        print('已退出')


if __name__ == '__main__':
    main()

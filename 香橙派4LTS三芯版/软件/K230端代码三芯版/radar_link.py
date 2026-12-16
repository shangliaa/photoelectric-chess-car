"""UART3 framed radar observations, protocol v2."""
import time

import config


class RadarLink:
    def __init__(self):
        self.uart = None
        self._open_uart()
        self._rx_buf = ''
        # 最新摘要状态（非阻塞轮询更新）
        self.pose = None          # (x_mm, y_mm, heading_ccw_deg, conf)
        self.goal = None          # (bearing_cw_deg, dist_mm) 顺时针为正
        self.stamp = self.seq = self.pending = None
        self.objects = []
        self.last_hb_ms = None
        self.rx_count = 0

    def _open_uart(self):
        """fpioa + machine.UART 直配打开 UART3（雷达摘要接收）。

        香橙派 TX → K230 RX(GPIO33/排针3)；K230 TX(GPIO32/排针5) 备用（仅收不发）。
        打开失败 → self.uart=None → 心跳永超时 → 策略层自动降级（比赛保底，不抛异常）。
        """
        try:
            from machine import UART, FPIOA
            fpioa = FPIOA()
            fpioa.set_function(33, FPIOA.UART3_RXD)
            fpioa.set_function(32, FPIOA.UART3_TXD)
            self.uart = UART(UART.UART3, config.RADAR_BAUD)
            print('[radar] UART3 已打开（machine.UART 直配 115200）')
        except Exception as e:
            self.uart = None
            print('[radar] UART3 打开失败(%s)，雷达链路降级' % e)

    # ---------- 心跳/可用性 ----------
    @property
    def alive(self):
        """2000ms 内有心跳 → 雷达可用（K230 软依赖核心判据）。"""
        if self.last_hb_ms is None:
            return False
        return time.ticks_diff(time.ticks_ms(), self.last_hb_ms) < config.RADAR_HEARTBEAT_MS

    # ---------- 非阻塞轮询（主循环每帧调用） ----------
    def poll(self):
        data = self.uart.read() if self.uart else None
        if not data:
            return
        try:
            self._rx_buf += data.decode()
            if len(self._rx_buf) > 4096:
                raise ValueError()
        except (ValueError, UnicodeError):
            self._rx_buf = ''
            self.pending = None
            return
        while '\n' in self._rx_buf:
            line,self._rx_buf = self._rx_buf.split('\n',1)
            self._parse(line.strip())

    def _parse(self, line):
        p = line.split(',')
        now = time.ticks_ms()
        if line == 'HB,B':
            self.last_hb_ms = now
            return
        try:
            if p[0] == 'SCAN':
                seq, age = int(p[1]), int(p[2])
                self.pending = None
                if 0 <= age <= config.SCAN_MS and seq != self.seq:
                    self.pending = [seq, now, age, None, None, [], 0]
                return
            f = self.pending
            if f is None:
                return
            if p[0] == 'END':
                self.pending = None
                if int(p[1]) == f[0] and int(p[2]) == f[6]:
                    self.seq,self.stamp,self.age,self.pose,self.goal,self.objects = f[:6]
                    self.rx_count += 1
                return
            nums = tuple(float(v) for v in p[1:])
            if p[0] == 'POSE' and len(nums) == 4:
                x,y,h,q = nums
                if (abs(x)<=1500 and abs(y)<=1000 and 0<=h<=360
                        and config.MIN_CONF<=q<=1):
                    f[3] = nums
            elif p[0] in ('GOAL','OBJ') and len(nums)==2 and (
                    0<=nums[0]<=360 and 0<=nums[1]<=4000):
                if p[0]=='GOAL':
                    f[4] = nums
                else:
                    f[5].append(nums)
            else:
                raise ValueError()
            f[6] += 1
        except (ValueError, IndexError, OverflowError):
            self.pending = None

    def fresh(self):
        return (self.alive and self.stamp is not None and
                time.ticks_diff(time.ticks_ms(), self.stamp)+self.age <= config.SCAN_MS)

    def pose_field(self):
        return self.pose if self.fresh() else None

    def goal_bearing(self):
        return self.goal[0] if self.pose_field() and self.goal else None

    def blocked(self, action, value):
        if not self.fresh():
            return True
        for angle, dist in self.objects:
            if action == 'TURN':
                if dist < config.SWEEP_MM+config.CLEARANCE:
                    return True
            else:
                import math
                a = math.radians(angle)
                forward = dist*math.cos(a)*(1 if value>0 else -1)
                width = config.BLADE_MM/2+config.CLEARANCE
                if (forward >= 0 and forward < max(300,160+abs(value)+config.CLEARANCE)
                        and abs(dist*math.sin(a)) < width):
                    return True
        return False

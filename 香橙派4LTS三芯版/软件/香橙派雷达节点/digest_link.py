"""Atomic scan frames with independent transport heartbeat."""
import threading
import time

import serial

import config


class DigestLink:
    """主循环线程只写共享状态（加锁），本线程按 DIGEST_RATE_HZ 发送。"""

    def __init__(self):
        # K230 USB-TTL 未接入时软依赖：后台重试打开，不阻塞/不崩溃主程序
        # （K230 端 2000ms 收不到 HB 自动降级回无舵机版逻辑）
        self.ser = None
        self._open_fail_logged = False
        self._lock = threading.Lock()
        self.frame = None
        self._running = True
        self._last_hb = 0.0
        self.tx_count = 0
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()

    # ---- 主循环调用（非阻塞写共享状态）----
    def publish(self, stamp, pose, goal, objects):
        with self._lock:
            self.frame = (stamp, pose, goal, objects)

    def invalidate(self):
        """丢弃尚未发送的扫描，保留心跳和递增的序号。"""
        with self._lock:
            self.frame = None

    def _try_open(self):
        """尝试打开 K230 串口；成功返回 True。失败 1 次/10 秒告警，避免刷屏。"""
        if self.ser is not None:
            return True
        try:
            self.ser = serial.Serial(config.K230_PORT, config.K230_BAUD, timeout=0, write_timeout=0.1)
            if self._open_fail_logged:
                print('[digest] K230 串口已接入')
                self._open_fail_logged = False
            return True
        except Exception:
            if not self._open_fail_logged:
                print(f'[digest] K230 串口({config.K230_PORT})未就绪，后台重试中...')
                self._open_fail_logged = True
            return False

    def _send(self, line):
        if not self._try_open():
            return
        try:
            self.ser.write((line + '\n').encode('ascii'))
            self.tx_count += 1
        except Exception as e:
            print(f'[digest] 发送失败: {e}')
            try:
                self.ser.close()
            except Exception:
                pass
            self.ser = None   # 下次发送时重试重连

    def _loop(self):
        period = 1.0 / config.DIGEST_RATE_HZ
        sent = None
        due = 0.0
        seq = 0
        while self._running:
            now = time.monotonic()
            if self._try_open():
                if now-self._last_hb >= 0.25:
                    self._send('HB,B')
                    self._last_hb = now
                with self._lock:
                    f = self.frame
                if now>=due and f and f[0] != sent and 0 <= now-f[0] <= config.SCAN_TTL:
                    due = now+period
                    sent = f[0]
                    seq = (seq+1) % 65536
                    self._send(encode_frame(seq, f, now))
            time.sleep(0.01 if self.ser else period)

    def close(self):
        self._running = False
        self._thread.join(timeout=1.0)
        if self.ser is not None:
            self.ser.close()

def encode_frame(seq, frame, now):
    stamp, pose, goal, objects = frame
    lines = ['SCAN,%d,%d' % (seq, max(0,int((now-stamp)*1000)))]
    if pose and pose.conf >= config.POSE_CONF_MIN:
        lines.append('POSE,%.0f,%.0f,%.1f,%.2f' % (pose.x,pose.y,pose.yaw,pose.conf))
        if goal:
            lines.append('GOAL,%.1f,%.0f' % goal)
    for obj in objects:
        if obj.dist <= 600:
            lines.append('OBJ,%.1f,%.0f' % (obj.bearing,obj.dist))
    lines.append('END,%d,%d' % (seq,len(lines)-1))
    return '\n'.join(lines)

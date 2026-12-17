# lidar_driver.py — YDLIDAR T-mini Plus 串口驱动（后台线程）
# 协议依据：《YDLIDAR T-mini Plus 开发手册 V1.0》第 2-3 章（本地
#   硬件/硬件说明书/08.雷达通用资料/YDLIDAR T-mini Plus 开发手册_V1.0 (232122).pdf）
#
# 报文结构：
#   系统报文头: A5 5A | 应答长度(30bit)+应答模式(2bit) 4B 小端 | 类型码 1B
#   扫描应答:   类型码 0x81，持续应答，内容为连续点云包
#   点云包:     PH(2B=AA 55) CT(1B) LSN(1B) FSA(2B) LSA(2B) CS(2B) Si(3B × LSN)
#     - CT bit0=1 → 一圈起始包（LSN=1，只含 1 个采样点）
#     - Si 三字节: S1=光强(0-255)，S2 低 2bit=Flag(2/3=干扰)，距离=(S3<<6)+(S2>>2) mm
#     - 角度: FSA/LSA 为 16bit 小端，角度=(值>>1)/64 度，顺时针为正
#     - 中间角 Angle_i = AngleFSA + (AngleLSA-AngleFSA)/(LSN-1) × i
#     - 校验 CS: 0x55AA ^ (CT<<8|LSN) ^ FSA ^ LSA ^ Σ( 0x00<<8|S1 ) ^ Σ( S3<<8|S2 )
#   命令: A5 60 起扫  A5 65 停止  A5 90 设备信息  A5 92 健康  A5 0D 读频率  A5 40 重启

import threading
import time

import config

HDR0, HDR1 = 0xA5, 0x5A          # 系统报文头
PH0, PH1 = 0xAA, 0x55            # 点云包头（小端 0x55AA）
TYPE_SCAN = 0x81

CMD_SCAN = b'\xa5\x60'
CMD_STOP = b'\xa5\x65'
CMD_INFO = b'\xa5\x90'
CMD_HEALTH = b'\xa5\x92'
CMD_GET_FREQ = b'\xa5\x0d'
CMD_REBOOT = b'\xa5\x40'


class ScanPoint:
    __slots__ = ('bearing_deg', 'dist_mm', 'quality')

    def __init__(self, bearing_deg, dist_mm, quality=0):
        self.bearing_deg = bearing_deg   # 顺时针为正，0°=雷达零位（未经 ANGLE_OFFSET 校正）
        self.dist_mm = dist_mm
        self.quality = quality           # 光强 0-255

    def __repr__(self):
        return f'({self.bearing_deg:.1f}°,{self.dist_mm:.0f}mm,q{self.quality})'


class TMiniPlus:
    """T-mini Plus 驱动。

    用法:
        lidar = TMiniPlus('/dev/ttyUSB_lidar')
        lidar.start()               # 发 A5 60 起扫 + 启动接收线程
        pts, _age = lidar.latest_scan()   # (最近一圈点云列表, 数据年龄s)；无数据 scan=None
        lidar.stop()
    调试:
        lidar = TMiniPlus(port, hex_dump=True)  # 打印原始帧，供抓帧比对
    """

    def __init__(self, port, baud=230400, hex_dump=False):
        import serial
        self.ser = serial.Serial(port, baud, timeout=0.05, write_timeout=0.5)
        self.hex_dump = hex_dump
        self._buf = bytearray()
        self._lock = threading.Lock()
        self._scan = None              # 最近一圈 List[ScanPoint]
        self._scan_ts = 0.0
        self._rev = []                 # 当前圈累积
        self._running = False
        self._thread = None
        self.packet_errors = 0
        self.packets_ok = 0
        self.mode = 'idle'             # idle / scanning / error
        self.error = None
        # 单次应答缓存（设备信息/健康）
        self._single = None

    # ---------------- 生命周期 ----------------
    def start(self):
        self.ser.reset_input_buffer()
        self.ser.write(CMD_SCAN)
        self._running = True
        self.mode = 'scanning'
        self._thread = threading.Thread(target=_reader_loop, args=(self,), daemon=True)
        self._thread.start()

    def stop(self):
        self._running = False
        try:
            if self._thread:
                self._thread.join(timeout=1.0)
            self.ser.write(CMD_STOP)
        except OSError:
            pass  # 拔出后可能无法发送停止指令，仍需释放描述符
        finally:
            try:
                self.ser.close()
            except OSError:
                pass
            self.mode = 'idle'

    def latest_scan(self, max_age_s=0.5):
        """返回 (scan, age_s)。scan 为最近一圈点云列表，过期返回 (None, age)。"""
        with self._lock:
            scan, ts = self._scan, self._scan_ts
        if scan is None:
            return None, 1e9
        age = time.monotonic() - ts
        return (scan if age <= max_age_s else None), age

    def snapshot(self):
        with self._lock:
            return self._scan, self._scan_ts

    def data_age(self):
        with self._lock:
            if self._scan_ts == 0.0:
                return 1e9
            return time.monotonic() - self._scan_ts

    # ---------------- 单次应答命令 ----------------
    def _read_single(self, cmd, timeout_s=1.0):
        """发送单次应答命令并读取 A5 5A 报文（内容原样返回）。"""
        self.ser.reset_input_buffer()
        self.ser.write(cmd)
        deadline = time.monotonic() + timeout_s
        buf = bytearray()
        while time.monotonic() < deadline:
            buf.extend(self.ser.read(64))
            frame = _extract_single_frame(buf)
            if frame is not None:
                return frame
        return None

    def device_info(self):
        return self._read_single(CMD_INFO)

    def health(self):
        return self._read_single(CMD_HEALTH)

    def scan_frequency(self):
        frame = self._read_single(CMD_GET_FREQ)
        if frame and len(frame) >= 2:
            return frame[0] / 10.0
        return None


# ---------------- 内部：接收线程 ----------------
def _reader_loop(lidar):
    """持续解析点云包流。"""
    while lidar._running:
        try:
            chunk = lidar.ser.read(512)
            if chunk:
                lidar._buf.extend(chunk)
                if lidar.hex_dump:
                    print('RX:', chunk.hex(' '))
                _consume(lidar)
        except Exception as e:
            # 旧文件描述符无法随 USB 重新枚举恢复，通知上层重建驱动。
            lidar.error = repr(e)
            lidar.mode = 'error'
            return


def _consume(lidar):
    """从缓冲区中尽量解析点云包。"""
    buf = lidar._buf
    pos = 0
    while True:
        # 找包头 AA 55
        idx = buf.find(bytes([PH0, PH1]), pos)
        if idx < 0:
            # 保留尾部可能的半包
            del buf[:max(0, len(buf) - 3)]
            return
        pos = idx
        need = 10  # PH2+CT1+LSN1+FSA2+LSA2+CS2
        if len(buf) - pos < need:
            del buf[:pos]
            return
        ct = buf[pos + 2]
        lsn = buf[pos + 3]
        if lsn == 0 or lsn > 60:      # 非法包长，视为失步
            lidar.packet_errors += 1
            pos += 1
            continue
        total = need + 3 * lsn
        if len(buf) - pos < total:
            del buf[:pos]
            return
        pkt = buf[pos:pos + total]
        pos += total
        if not _parse_packet(lidar, pkt, ct, lsn):
            lidar.packet_errors += 1
            continue
        lidar.packets_ok += 1


def _parse_packet(lidar, pkt, ct, lsn):
    fsa = pkt[4] | (pkt[5] << 8)
    lsa = pkt[6] | (pkt[7] << 8)
    cs = pkt[8] | (pkt[9] << 8)
    # 校验（手册 3.1.6，实包验证 2026-11-28）：CS = 0x55AA ^ (LSN<<8|CT) ^ FSA ^ LSA ^ ΣSi
    # Si 拆两字：小数部 s1、整数部 (s3<<8)|s2；实测 CT/LSN 组合为 (LSN<<8)|CT（高 LSN 低 CT）
    acc = 0x55AA ^ ((lsn << 8) | ct) ^ fsa ^ lsa
    for i in range(lsn):
        base = 10 + 3 * i
        s1, s2, s3 = pkt[base], pkt[base + 1], pkt[base + 2]
        acc ^= (0x00 << 8) | s1
        acc ^= (s3 << 8) | s2
    if acc != cs:
        return False

    ang_fsa = (fsa >> 1) / 64.0
    ang_lsa = (lsa >> 1) / 64.0
    step = 0.0 if lsn <= 1 else _ang_diff(ang_lsa, ang_fsa) / (lsn - 1)

    new_rev = bool(ct & 0x01)
    if new_rev:
        # 上一圈封圈
        _seal(lidar)
    for i in range(lsn):
        base = 10 + 3 * i
        s1, s2, s3 = pkt[base], pkt[base + 1], pkt[base + 2]
        dist = (s3 << 6) + (s2 >> 2)
        flag = s2 & 0x03
        if config.FLAG_FILTER and flag >= 2:
            continue
        ang = (ang_fsa + step * i) % 360.0
        lidar._rev.append(ScanPoint(ang, float(dist), s1))
    if new_rev:
        # 起始包已含新圈第一个点，_rev 即新圈
        pass
    return True


def _seal(lidar):
    import config
    if lidar._rev:
        pts = []
        for p in lidar._rev:
            b = (p.bearing_deg - config.ANGLE_OFFSET_DEG) % 360.0
            if p.dist_mm < config.RANGE_MIN_MM or p.dist_mm > config.RANGE_MAX_MM:
                continue
            if _in_blind(b, config.WHEEL_BLIND_SECTORS):
                continue
            pts.append(ScanPoint(b, p.dist_mm, p.quality))
        with lidar._lock:
            lidar._scan = pts
            lidar._scan_ts = time.monotonic()
    lidar._rev = []


def _in_blind(bearing, sectors):
    for center, half in sectors:
        d = abs((bearing - center + 180.0) % 360.0 - 180.0)
        if d <= half:
            return True
    return False


def _ang_diff(a, b):
    """a-b 归一到 (-180,180]。"""
    d = (a - b) % 360.0
    if d > 180.0:
        d -= 360.0
    return d


def _extract_single_frame(buf):
    """从字节流中提取一条完整单次应答报文（A5 5A + 4B长度 + 类型 + 内容）。"""
    idx = buf.find(bytes([HDR0, HDR1]))
    if idx < 0:
        del buf[:max(0, len(buf) - 1)]
        return None
    if len(buf) - idx < 7:
        del buf[:idx]
        return None
    length = (buf[idx + 2] | (buf[idx + 3] << 8) | (buf[idx + 4] << 16)) & 0x3FFFFFFF
    total = 7 + length
    if len(buf) - idx < total:
        del buf[:idx]
        return None
    content = bytes(buf[idx + 7: idx + total])
    del buf[:idx + total]
    return content

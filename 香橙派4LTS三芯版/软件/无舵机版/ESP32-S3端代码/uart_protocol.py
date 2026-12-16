"""Motion protocol v2. One outstanding action. STOP always preempts."""
import time
from machine import UART, Pin
import config


class Protocol:
    def __init__(self, motion):
        self.uart = UART(1, baudrate=config.UART_BAUDRATE,
                         tx=Pin(config.PIN_UART_TX), rx=Pin(config.PIN_UART_RX))
        self.motion = motion
        self.buf = ''
        self.active = None
        self.last_rx = self.last_pose = time.ticks_ms()

    def send(self, line):
        self.uart.write((line+'\n').encode())

    def abort(self, reason):
        self.motion.stop()
        self.active = None
        self.send('ERR,'+reason)

    def handle(self, line):
        p = line.split(',')
        cmd = p[0]
        if cmd == 'STOP':
            self.motion.stop()
            self.active = None
            self.send('DONE,STOP')
        elif line == 'PING':
            self.last_rx = time.ticks_ms()
        elif cmd in ('TURN','MOVE') and len(p) == 4:
            if self.active:
                self.abort('BUSY')
                return
            value, speed, seq = int(p[1]), int(p[2]), int(p[3])
            if not (0 < abs(value) <= (500 if cmd == 'MOVE' else 180)
                    and 1 <= speed <= 60 and 0 <= seq <= 65535):
                raise ValueError()
            self.last_rx = time.ticks_ms()
            action = self.motion.move_distance if cmd == 'MOVE' else self.motion.turn_angle
            action(value,speed)
            self.active = '%s,%d' % (cmd,seq)
            self.send('ACK,'+self.active)
        else:
            raise ValueError()

    def poll(self):
        if self.uart.any():
            try:
                self.buf += (self.uart.read() or b'').decode()
                if len(self.buf) > 512:
                    raise ValueError()
                while '\n' in self.buf:
                    line, self.buf = self.buf.split('\n',1)
                    self.handle(line.strip())
            except (ValueError, UnicodeError):
                self.buf = ''
                self.abort('FRAME')
        now = time.ticks_ms()
        if self.active and time.ticks_diff(now,self.last_rx) > config.LINK_MS:
            self.abort('LINK')
        fault = self.motion.update()
        if fault:
            self.abort(fault)
        elif self.active and not self.motion.is_busy():
            self.send('DONE,'+self.active)
            self.active = None
        if time.ticks_diff(now,self.last_pose) >= config.POSE_MS:
            self.last_pose = now
            self.send('ODOM,%.1f,%.1f,%.1f' % self.motion.get_pose())

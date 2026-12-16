"""Non-blocking motion link. Keep one outstanding command."""
import time
from machine import UART
import config


class UartComm:
    def __init__(self):
        self.uart = UART(1, baudrate=config.UART_BAUDRATE)
        self.buf = ''
        self.seq = time.ticks_ms() % 65536
        self.active = self.error = self.odom = self.last_rx = None
        self.last_ping = None

    def send(self, line):
        self.uart.write((line+'\n').encode())

    def stop(self):
        self.active = None
        self.send('STOP')

    def online(self):
        return self.last_rx is not None and time.ticks_diff(
            time.ticks_ms(),self.last_rx) < 550

    def issue(self, cmd, value, speed):
        if self.active or self.error or not self.online():
            return False
        self.seq = (self.seq+1)%65536
        self.active = (cmd,int(value),str(self.seq))
        self.started = time.ticks_ms()
        self.acked = False
        self.send('%s,%d,%d,%d' % (cmd,int(value),speed,self.seq))
        return True

    def poll(self):
        now = time.ticks_ms()
        if self.last_ping is None or time.ticks_diff(now,self.last_ping)>=180:
            self.send('PING')
            self.last_ping = now
        try:
            self.buf += (self.uart.read() or b'').decode()
            if len(self.buf)>2048:
                raise ValueError()
            while '\n' in self.buf:
                line,self.buf = self.buf.split('\n',1)
                p = line.strip().split(',')
                if p[0]=='ODOM' and len(p)==4:
                    odom = tuple(float(x) for x in p[1:])
                    if not all(abs(x)<1000000 for x in odom):
                        raise ValueError()
                    self.odom,self.last_rx = odom,now
                elif p[0]=='ERR' or (p[0]=='READY' and self.last_rx is not None):
                    self.error = line[:32]
                elif self.active and p[1:]==[self.active[0],self.active[2]]:
                    if p[0]=='ACK':
                        self.acked = True
                    if p[0]=='DONE':
                        self.active = None
        except (ValueError, UnicodeError):
            self.error,self.buf = 'UART_FRAME',''
        if self.active and (not self.online() or time.ticks_diff(now,self.started)>
                            (5100 if self.acked else 650)):
            self.error = 'NO_REPLY'
        if self.error and self.active:
            self.stop()

(()=>{var Y={"\u8F6F\u4EF6/K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248/config.py":`"""W288. Millimetres. Red/west and white/east must match the lidar node."""
MY_COLOR = 'red'
MATCH_MS = 120000       # \u52A0\u8D5B 60000\u3002\u677F\u8F7D\u8F85\u52A9\u4E0A\u9650\uFF0C\u88C1\u5224\u8BA1\u65F6\u4E3A\u51C6
RADAR_BAUD = UART_BAUDRATE = 115200
RADAR_HEARTBEAT_MS = 2000
SCAN_MS = 400
MIN_CONF = 0.50
IMG_WIDTH, IMG_HEIGHT, IMG_CENTER_X = 640,480,320
BLADE_MM = 288
SWEEP_MM = 210
CLEARANCE = 30
CONTACT_MM = 160.5
PRE_PUSH_MM = 310
GOAL_X = -1300 if MY_COLOR=='red' else 1300
SEARCH_OPP_FALLBACK_MS = 8000
MOVE_SPEED = 25
TURN_SPEED = 24
PUSH_SPEED = 18
# \u6807\u5B9A\u5DE5\u5177\u751F\u6210 9 \u4E2A\u7CFB\u6570\u3002\u7A7A\u503C\u4EC5\u89C2\u5BDF\uFF0C\u4E0D\u865A\u6784\u6444\u50CF\u5934\u5B89\u88C5\u5916\u53C2\u3002
GROUND_H = None
# \u672A\u6D4B\u8272\u65F6\uFF0C\u7403\u95E8\u53EA\u7528\u573A\u5730\u51E0\u4F55\uFF0C\u72EC\u7ACB\u8272\u5757\u8C03\u8BD5\u9ED8\u8BA4\u5173\u95ED\u3002
GOAL_THRESHOLD = {'red': None, 'white': None}[MY_COLOR]
BLOB_AREA_MIN = 500
PIECE_VALUES = {
    # \u7EA2\u5B57\uFF08\u7532\u961F\uFF09
    'red_shuai': 10,   # \u5E05
    'red_shi':   2,    # \u4ED5
    'red_xiang': 2,    # \u76F8
    'red_ma':    3,    # \u9A6C
    'red_che':   5,    # \u8F66
    'red_pao':   3,    # \u70AE
    'red_bing':  1,    # \u5175
    # \u767D\u5B57\uFF08\u4E59\u961F\uFF09
    'white_jiang': 10, # \u5C06
    'white_shi':   2,  # \u58EB
    'white_xiang': 2,  # \u8C61
    'white_ma':    3,  # \u9A6C
    'white_che':   5,  # \u8F66
    'white_pao':   3,  # \u70AE
    'white_zu':    1,  # \u5352
}
`,"\u8F6F\u4EF6/K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248/geometry.py":`"""Field (east,north,CCW), body (forward,left), commands CW."""
import math
import config as C


def wrap(a):
    return (a+180)%360-180


def distance(p,q):
    return math.sqrt((p[0]-q[0])**2+(p[1]-q[1])**2)


def world(pose, f, l):
    a = math.radians(pose[2])
    c,s = math.cos(a), math.sin(a)
    return pose[0]+f*c-l*s, pose[1]+f*s+l*c


def project(pose, piece):
    h = C.GROUND_H
    if not h:
        return None
    u,v = piece['cx'],piece['cy']
    z = u*h[6]+v*h[7]+h[8]
    if abs(z)<1e-7:
        return None
    f,l = (u*h[0]+v*h[1]+h[2])/z, (u*h[3]+v*h[4]+h[5])/z
    if 80<f<1800 and abs(l)<1300:
        p = world(pose,f,l)
        if abs(p[0])<1500 and abs(p[1])<1000:
            return p


def inside(p, side=None):
    sign = (1 if C.GOAL_X>0 else -1) if side is None else side
    # 33.5 mm radius + 30 mm extra allowance. A geometric candidate only.
    return 1163.5 < sign*p[0] < 1436.5 and abs(p[1]) < 236.5


def bearing(pose, p):
    return wrap(pose[2]-math.degrees(math.atan2(p[1]-pose[1],p[0]-pose[0])))


def prepush(p):
    d = distance(p,(C.GOAL_X,0))
    if d < 1:
        return None
    q = p[0]+(p[0]-C.GOAL_X)*C.PRE_PUSH_MM/d, p[1]*(1+C.PRE_PUSH_MM/d)
    if abs(q[0])<1500-C.SWEEP_MM-C.CLEARANCE and abs(q[1])<1000-C.SWEEP_MM-C.CLEARANCE:
        return q


def segment_distance(a,b,p):
    dx,dy = b[0]-a[0],b[1]-a[1]
    t = max(0,min(1,((p[0]-a[0])*dx+(p[1]-a[1])*dy)/max(1,dx*dx+dy*dy)))
    return distance((a[0]+dx*t,a[1]+dy*t),p)


def waypoint(pose, p, goal, direction):
    # Walk around the target instead of crossing it on the way to pre-push.
    if segment_distance(pose,goal,p) >= 260:
        return goal, direction
    angle = math.atan2(pose[1]-p[1],pose[0]-p[0])
    options = []
    for side in ([direction] if direction else [-1,1]):
        a = angle + side*math.radians(38)
        q = p[0]+340*math.cos(a),p[1]+340*math.sin(a)
        if abs(q[0])<1260 and abs(q[1])<760:
            options.append((distance(q,goal),q,side))
    if options:
        _,q,side = min(options)
        return q,side
    return None,0


def fits(pose, cmd, value):
    # Conservative W288 footprint about axle midpoint. Include intermediate yaw.
    n = 1+int(abs(value)/3) if cmd=='TURN' else 1
    for i in range(n+1):
        f = value*i/n if cmd=='MOVE' else 0
        yaw = pose[2]-(value*i/n if cmd=='TURN' else 0)
        x,y = world(pose,f,0)
        for forward,width in ((159,C.BLADE_MM/2),(110,77),(-113,77)):
            for left in (width,-width):
                xx,yy = world((x,y,yaw),forward,left)
                if abs(xx)>1485 or abs(yy)>985:
                    return False
    return True


def fuse(anchor, origin, current):
    if not origin or not current:
        return anchor
    # ESP local odometry is x forward, y left and yaw CW from power-on.
    dx,dy = current[0]-origin[0],current[1]-origin[1]
    dh = wrap(current[2]-origin[2])
    if abs(dh)>60 or dx*dx+dy*dy>250**2:
        return anchor
    xy = world((anchor[0],anchor[1],anchor[2]+origin[2]),dx,dy)
    return xy+(wrap(anchor[2]-dh),anchor[3])
`,"\u8F6F\u4EF6/K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248/main.py":`import time
from vision_yolov8 import Vision
from uart_comm import UartComm
from radar_link import RadarLink
from strategy import Strategy


def run():
    comm = UartComm()
    vision = None
    try:
        comm.stop()
        radar = RadarLink()
        vision = Vision()
        strategy = Strategy(comm,radar)
        try:
            from ybUtils.YbKey import YbKey
            key = YbKey()
        except Exception as exc:
            key = None
            print('NO BUTTON: monitor only',exc)
        armed = False
        released = time.ticks_ms()
        clock = time.clock()
        while True:
            clock.tick()
            radar.poll()
            comm.poll()
            img = vision.snapshot()
            pieces = vision.find_my_pieces(img)
            radar.poll()
            comm.poll()
            if key:
                if key.is_pressed():
                    if armed:
                        if strategy.started is None:
                            strategy.start()
                        else:
                            strategy.halt('BUTTON')
                    armed = False
                    released = time.ticks_ms()
                elif time.ticks_diff(time.ticks_ms(),released)>200:
                    armed = True
            strategy.run_once(pieces)
            vision.clear_osd()
            vision.draw_blobs(img,pieces)
            if strategy.target_piece:
                vision.draw_blobs(img,[strategy.target_piece],color=(255,0,0))
            vision.draw_string(0,0,'%s %s %.1f' % (
                strategy.state,strategy.reason,clock.fps()))
            vision.draw_string(0,28,'HB:%d P:%d ESP:%d N:%d C:%d' % (
                radar.alive, bool(radar.pose_field()),comm.online(),
                radar.rx_count,strategy.attempts))
            vision.show_image()
    finally:
        comm.stop()
        if vision:
            vision.deinit()


run()
`,"\u8F6F\u4EF6/K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248/radar_link.py":`"""UART3 framed radar observations, protocol v2."""
import time

import config


class RadarLink:
    def __init__(self):
        self.uart = None
        self._open_uart()
        self._rx_buf = ''
        # \u6700\u65B0\u6458\u8981\u72B6\u6001\uFF08\u975E\u963B\u585E\u8F6E\u8BE2\u66F4\u65B0\uFF09
        self.pose = None          # (x_mm, y_mm, heading_ccw_deg, conf)
        self.goal = None          # (bearing_cw_deg, dist_mm) \u987A\u65F6\u9488\u4E3A\u6B63
        self.stamp = self.seq = self.pending = None
        self.objects = []
        self.last_hb_ms = None
        self.rx_count = 0

    def _open_uart(self):
        """fpioa + machine.UART \u76F4\u914D\u6253\u5F00 UART3\uFF08\u96F7\u8FBE\u6458\u8981\u63A5\u6536\uFF09\u3002

        \u9999\u6A59\u6D3E TX \u2192 K230 RX(GPIO33/\u6392\u94883)\uFF1BK230 TX(GPIO32/\u6392\u94885) \u5907\u7528\uFF08\u4EC5\u6536\u4E0D\u53D1\uFF09\u3002
        \u6253\u5F00\u5931\u8D25 \u2192 self.uart=None \u2192 \u5FC3\u8DF3\u6C38\u8D85\u65F6 \u2192 \u7B56\u7565\u5C42\u81EA\u52A8\u964D\u7EA7\uFF08\u6BD4\u8D5B\u4FDD\u5E95\uFF0C\u4E0D\u629B\u5F02\u5E38\uFF09\u3002
        """
        try:
            from machine import UART, FPIOA
            fpioa = FPIOA()
            fpioa.set_function(33, FPIOA.UART3_RXD)
            fpioa.set_function(32, FPIOA.UART3_TXD)
            self.uart = UART(UART.UART3, config.RADAR_BAUD)
            print('[radar] UART3 \u5DF2\u6253\u5F00\uFF08machine.UART \u76F4\u914D 115200\uFF09')
        except Exception as e:
            self.uart = None
            print('[radar] UART3 \u6253\u5F00\u5931\u8D25(%s)\uFF0C\u96F7\u8FBE\u94FE\u8DEF\u964D\u7EA7' % e)

    # ---------- \u5FC3\u8DF3/\u53EF\u7528\u6027 ----------
    @property
    def alive(self):
        """2000ms \u5185\u6709\u5FC3\u8DF3 \u2192 \u96F7\u8FBE\u53EF\u7528\uFF08K230 \u8F6F\u4F9D\u8D56\u6838\u5FC3\u5224\u636E\uFF09\u3002"""
        if self.last_hb_ms is None:
            return False
        return time.ticks_diff(time.ticks_ms(), self.last_hb_ms) < config.RADAR_HEARTBEAT_MS

    # ---------- \u975E\u963B\u585E\u8F6E\u8BE2\uFF08\u4E3B\u5FAA\u73AF\u6BCF\u5E27\u8C03\u7528\uFF09 ----------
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
        while '\\n' in self._rx_buf:
            line,self._rx_buf = self._rx_buf.split('\\n',1)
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
`,"\u8F6F\u4EF6/K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248/strategy.py":`"""W288 supervised start, non-blocking match state machine."""
import time
import config as C
from geometry import (world, distance, bearing, inside, prepush, project, fits,
                      fuse, waypoint, segment_distance, wrap)


class Strategy:
    def __init__(self, comm, radar):
        self.comm,self.radar = comm,radar
        self.state = 'READY'
        self.started = self.no_own = None
        self.target = self.target_piece = None
        self.anchor_seq = self.origin = None
        self.votes = self.attempts = self.scans = 0
        self.reason = ''
        self.last_pose_time = None

    def enter(self, state):
        self.state = state
        self.since = time.ticks_ms()
        self.votes = 0
        self.vote_seq = None
        if state=='SEARCH':
            self.target = self.target_piece = None
            self.scans = 0
            self.scan_step = 30
        self.reason = ''

    def halt(self, reason):
        self.comm.stop()
        self.started = None
        self.enter('STOPPED')
        self.reason = reason

    def start(self):
        if self.state != 'READY':
            return
        if not C.GROUND_H or len(C.GROUND_H)!=9:
            self.reason = 'CALIBRATE'
        elif self.comm.error or not self.comm.online():
            self.reason = 'ESP NOT READY'
        elif not self.radar.pose_field():
            self.reason = 'WAIT POSE'
        elif not self.side_ok(self.radar.pose_field()):
            self.reason = 'CHECK SIDE'
        else:
            self.started = time.ticks_ms()
            self.last_pose_time = self.started
            self.enter('NAV_CENTER')

    def side_ok(self, pose):
        rb = self.radar.goal_bearing()
        return rb is not None and abs(wrap(rb-bearing(pose,(C.GOAL_X,0)))) < 5

    def hold(self, reason):
        if self.comm.active:
            self.comm.stop()
        if self.state != 'RECOVERY':
            self.enter('RECOVERY')
        self.reason = reason

    def action(self, cmd, value, speed=None):
        v = int(round(value))
        if not v or self.comm.active:
            return False
        if self.radar.blocked(cmd,v):
            self.enter('AVOID')
            return False
        if not fits(self.pose,cmd,v):
            self.hold('WALL')
            return False
        return self.comm.issue(cmd,v,speed or (C.TURN_SPEED if cmd=='TURN' else C.MOVE_SPEED))

    def steer(self, q, step=80, tolerance=8):
        err = bearing(self.pose,q)
        if abs(err)>tolerance:
            self.action('TURN',max(-30,min(30,err)))
        else:
            self.action('MOVE',min(step,distance(self.pose,q)))

    def candidates(self, pieces):
        options = []
        for item in pieces:
            if item['area'] < 200 or item.get('edge',False):
                continue
            p = project(self.pose,item)
            if p and not inside(p) and prepush(p):
                options.append((item,p))
        return options

    def choose(self,pieces,now):
        options = self.candidates(pieces)
        own = [(i,p) for i,p in options if i['color']==C.MY_COLOR]
        if own:
            self.no_own = None
            options = own
        else:
            if self.no_own is None:
                self.no_own = now
            if time.ticks_diff(now,self.no_own)<C.SEARCH_OPP_FALLBACK_MS:
                return None
        if not options:
            return None

        def merit(pair):
            i,p = pair
            b = prepush(p)
            nearby = sum(1 for _,other in options if other!=p and
                         segment_distance(p,(C.GOAL_X,0),other)<C.BLADE_MM/2+34)
            cost = distance(self.pose,b)+distance(p,(C.GOAL_X,0))+500
            return (i['value'] if own else 1)*i['confidence']/(cost*(1+0.2*nearby))
        return max(options,key=merit)

    def track(self,pieces):
        # Same camp/class, world gate and image continuity. Reject ambiguous pairs.
        old = self.target_piece
        matches = []
        for item in pieces:
            if item['type']!=old['type'] or item['color']!=old['color']:
                continue
            p = project(self.pose,item)
            if not p:
                continue
            delta = distance(self.target,p)
            gate = 90 if self.state in ('PUSH','VERIFY_GOAL') else 75
            if delta>gate:
                continue
            dx,dy = abs(item['cx']-old['cx']),abs(item['cy']-old['cy'])
            area_ratio = min(item['area'],old['area'])/max(item['area'],old['area'])
            score = delta+min(30,(dx+dy)*0.06)+12*(1-area_ratio)
            matches.append((score,item,p))
        matches.sort(key=lambda x:x[0])
        if not matches or (len(matches)>1 and matches[1][0]-matches[0][0]<10):
            return False
        _,self.target_piece,self.target = matches[0]
        self.last_seen = time.ticks_ms()
        return True

    def run_once(self,pieces):
        now = time.ticks_ms()
        if self.started is None:
            return
        if self.comm.error or not self.comm.online():
            self.halt(self.comm.error or 'ESP LOST')
            return
        if time.ticks_diff(now,self.started)>=C.MATCH_MS:
            self.halt('TIME')
            return
        raw = self.radar.pose_field()
        if time.ticks_diff(now,self.last_pose_time)>1200:
            self.halt('RESEED')
            return
        if not raw or not self.side_ok(raw):
            self.hold('VISION ONLY')
            return
        self.last_pose_time = now
        if self.anchor_seq!=self.radar.seq:
            self.anchor_seq,self.origin = self.radar.seq,self.comm.odom
        self.pose = fuse(raw,self.origin,self.comm.odom)
        age = time.ticks_diff(now,self.since)
        if self.comm.active:
            cmd,v,_ = self.comm.active
            if self.radar.blocked(cmd,v):
                self.comm.stop()
                self.enter('AVOID')
                return
        if self.state in ('ALIGN','PUSH','VERIFY_GOAL','LOCK'):
            if not self.track(pieces):
                if self.comm.active:
                    self.comm.stop()
                self.votes = 0
                if time.ticks_diff(now,self.last_seen)>600:
                    self.enter('RETREAT' if self.state in ('PUSH','VERIFY_GOAL') else 'SEARCH')
                return
        if self.comm.active:
            return
        if self.state=='RECOVERY':
            if age>400:
                self.enter('SEARCH')
        elif self.state=='AVOID':
            if age>400 and not self.radar.blocked('MOVE',50):
                self.enter('SEARCH')
            elif age>850 and not self.radar.blocked('MOVE',-60):
                if self.action('MOVE',-60):
                    self.enter('BYPASS')
        elif self.state=='BYPASS':
            side = 30 if self.radar.objects and self.radar.objects[0][0]>180 else -30
            if self.action('TURN',side):
                self.enter('SEARCH')
        elif self.state=='NAV_CENTER':
            if self.candidates(pieces) or distance(self.pose,(0,0))<=460 or age>12000:
                self.enter('SEARCH')
            else:
                self.steer((0,0))
        elif self.state=='SEARCH':
            best = self.choose(pieces,now)
            if best:
                self.target_piece,self.target = best
                self.last_seen = now
                self.direction = 0
                self.enter('LOCK')
            elif self.scans>=12:
                self.enter('NAV_CENTER')
            else:
                # Keep the alternate direction throughout this sweep. Reversing
                # back on the next clear heading would revisit the same wall.
                step = self.scan_step
                if not fits(self.pose,'TURN',step) and fits(self.pose,'TURN',-step):
                    self.scan_step = step = -step
                if self.action('TURN',step):
                    self.scans += 1
        elif self.state=='LOCK':
            self.votes += 1
            if self.votes>=2:
                self.enter('PLAN_PUSH')
        elif self.state=='PLAN_PUSH':
            self.pre = prepush(self.target)
            self.enter('APPROACH' if self.pre else 'SEARCH')
        elif self.state=='APPROACH':
            # Target may leave view while driving around it. Reacquire before contact.
            if age>12000:
                self.enter('SEARCH')
            elif distance(self.pose,self.pre)<32:
                self.enter('FACE')
            elif distance(self.pose,self.target)<250:
                if self.action('MOVE',-70):
                    self.enter('SEARCH')
            else:
                q,self.direction = waypoint(self.pose,self.target,self.pre,self.direction)
                if q:
                    self.steer(q,70,6)
                else:
                    self.enter('SEARCH')
        elif self.state=='FACE':
            err = bearing(self.pose,self.target)
            if age>5000:
                self.enter('SEARCH')
            elif abs(err)>6:
                self.action('TURN',max(-35,min(35,err)))
            else:
                self.last_seen = now
                self.enter('ALIGN')
        elif self.state=='ALIGN':
            err = bearing(self.pose,self.target)
            if age>4500 or abs(wrap(err-bearing(self.pose,(C.GOAL_X,0))))>12:
                self.enter('SEARCH')
            elif abs(err)>5:
                self.action('TURN',max(-15,min(15,err)))
            else:
                self.enter('PUSH')
        elif self.state=='PUSH':
            piece_err = bearing(self.pose,self.target)
            goal_err = bearing(self.pose,(C.GOAL_X,0))
            err = piece_err*0.6 + goal_err*0.4
            if inside(self.target):
                # A clipped contact box cannot confirm a score. Back off once
                # through the usual rear-obstacle and wall checks to see it.
                if not self.target_piece.get('edge'):
                    self.enter('VERIFY_GOAL')
                elif self.action('MOVE',-65,C.PUSH_SPEED):
                    self.enter('VERIFY_GOAL')
            elif (age>18000 or abs(piece_err)>20 or abs(goal_err)>25 or
                  distance(self.pose,self.target)<C.CONTACT_MM-45):
                self.enter('RETREAT')
            elif abs(err)>5:
                self.action('TURN',max(-7,min(7,err)),C.PUSH_SPEED)
            else:
                self.action('MOVE',40,C.PUSH_SPEED)
        elif self.state=='VERIFY_GOAL':
            if self.target_piece.get('edge'):
                self.votes = 0
                if age>1200:
                    self.enter('RETREAT')
            elif not inside(self.target):
                self.enter('PUSH')
            elif self.vote_seq!=self.radar.seq:
                self.votes += 1
                self.vote_seq = self.radar.seq
                if self.votes>=3:
                    if self.target_piece['color']==C.MY_COLOR:
                        self.attempts += 1
                    self.no_own = None
                    self.enter('RETREAT')
        elif self.state=='RETREAT':
            if self.action('MOVE',-120):
                self.enter('SEARCH')
`,"\u8F6F\u4EF6/K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248/uart_comm.py":`"""Non-blocking motion link. Keep one outstanding command."""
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
        self.uart.write((line+'\\n').encode())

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
            while '\\n' in self.buf:
                line,self.buf = self.buf.split('\\n',1)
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
`,"\u8F6F\u4EF6/K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248/vision_yolov8.py":`# vision_yolov8.py \u2014 K230 \u6444\u50CF\u5934\u91C7\u96C6 + YOLOv8 kmodel \u68CB\u5B50\u68C0\u6D4B\uFF08\u73B0\u884C\u552F\u4E00\u89C6\u89C9\u6A21\u5757\uFF09
# \u65E7\u7BA1\u7EBF vision.py / vision_ocr.py / vision_kmodel.py \u5DF2\u968F\u65B0\u68CB\u5B50\uFF08\u9ED1\u5E95\u7EA2/\u767D\u5B57\uFF09\u9000\u5F79\u5220\u9664

import gc
from media.media import *
from libs.PipeLine import PipeLine, ScopedTiming
from libs.YOLO import YOLOv8
from libs.Utils import *
import config

# YOLOv8 \u6807\u7B7E -> config.PIECE_VALUES \u952E \u7684\u6620\u5C04\uFF08\u4E0E\u8BAD\u7EC3 data.yaml \u7C7B\u522B\u987A\u5E8F\u4E00\u81F4\uFF09
# \u533A\u8D5B\u53C2\u8003\u7EC6\u5219 2026-11\uFF1A\u68CB\u4F53\u9ED1\u5E95\uFF0C\u7EA2\u5B57=\u7532\u961F(hong-*)\uFF0C\u767D\u5B57=\u4E59\u961F(bai-*)\uFF0C\u53CC\u9762\u540C\u5B57
# \u7C7B\u522B ID \u987A\u5E8F\uFF08\u8BAD\u7EC3\u65F6 data.yaml \u5FC5\u987B\u4E00\u81F4\uFF09\uFF1A\u767D\u7CFB 0-6\uFF0C\u7EA2\u7CFB 7-13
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
        # \u5E27\u7F13\u5B58\uFF1A\u540C\u4E00\u5E27\u7684\u63A8\u7406\u53EA\u7B97\u4E00\u6B21
        self._cache_img_id = None
        self._cache_pieces = None
        self._init_pipeline()
        self._init_detector()
        print('[vision] YOLOv8 \u89C6\u89C9\u6A21\u5757\u521D\u59CB\u5316\u5B8C\u6210')

    # ---------- Pipeline + YOLOv8 \u521D\u59CB\u5316 ----------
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
        print('[vision] YOLOv8 kmodel \u52A0\u8F7D\u5B8C\u6210\uFF0C\u7C7B\u522B\u6570=%d' % len(self.labels))

    # ---------- \u5E27\u83B7\u53D6 ----------
    def snapshot(self):
        """\u83B7\u53D6\u4E00\u5E27\u56FE\u50CF\uFF08RGB888P\uFF0C\u4F9B\u6A21\u578B\u63A8\u7406\uFF09\u3002"""
        self._cache_img_id = None
        return self.pl.get_frame()

    # ---------- YOLOv8 \u68CB\u5B50\u68C0\u6D4B ----------
    def find_my_pieces(self, img):
        """\u7528 YOLOv8 \u68C0\u6D4B\u6240\u6709\u68CB\u5B50\uFF0C\u8FD4\u56DE blob \u5217\u8868\u3002

        \u6BCF\u4E2A blob \u542B\uFF1Ax,y,w,h,cx,cy,area, color(red/white), type(config\u952E), value(\u5206\u503C), confidence
        """
        img_id = id(img)
        if self._cache_img_id == img_id and self._cache_pieces is not None:
            return self._cache_pieces

        res = self.yolo.run(img)
        pieces = []

        # res \u683C\u5F0F: numpy \u6570\u7EC4 [[x1,y1,x2,y2,score,class_id], ...]\uFF08rgb888p_size \u5750\u6807\u7CFB\uFF09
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

                # \u89E3\u7801\u4FDD\u7559\u8D34\u8FB9\u76EE\u6807\uFF0C\u641C\u7D22\u9636\u6BB5\u53E6\u884C\u7B5B\u9009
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
        """\u517C\u5BB9\u65E7\u63A5\u53E3\uFF1A\u8FD4\u56DE\u6240\u6709\u68CB\u5B50\uFF08\u6A21\u578B\u5DF2\u542B\u989C\u8272\uFF0Cjudge_color \u5FFD\u7565\uFF09\u3002"""
        return self.find_my_pieces(img)

    def find_red_pieces(self, img):
        return [p for p in self.find_my_pieces(img) if p['color'] == 'red']

    def find_white_pieces(self, img):
        return [p for p in self.find_my_pieces(img) if p['color'] == 'white']

    # ---------- \u7403\u95E8\u68C0\u6D4B\uFF08\u989C\u8272\u9608\u503C\uFF0C\u4FDD\u7559\u539F\u903B\u8F91\uFF09 ----------
    def find_goal(self, img):
        """\u8FD4\u56DE\u7403\u95E8\u8272\u5757\uFF08\u53D6\u6700\u5927\u7684\u4E00\u4E2A\uFF09\uFF0C\u65E0\u5219 None\u3002"""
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

    # ---------- \u7ED8\u5236 / \u663E\u793A ----------
    def draw_blobs(self, img, blobs, color=(0, 255, 0)):
        """\u5728 OSD \u5C42\u7ED8\u5236\u68CB\u5B50\u6846 + \u7C7B\u522B\u6807\u7B7E\uFF08\u8C03\u8BD5\u7528\uFF09\u3002"""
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

    # ---------- \u8D44\u6E90\u91CA\u653E ----------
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
`,"\u8F6F\u4EF6/\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9/config.py":`# config.py \u2014 \u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9\u914D\u7F6E\uFF08\u8D5B\u9898\u4E00 \u4E09\u82AF\u67B6\u6784\uFF09
# \u9999\u6A59\u6D3E4LTS \u53EA\u8DD1\u96F7\u8FBE\uFF1AT-mini Plus \u70B9\u4E91 \u2192 \u5B9A\u4F4D/\u7403\u95E8/\u5BF9\u65B9\u8F66 \u2192 \u6458\u8981\u53D1\u7ED9 K230
# \u534F\u8BAE\u4F9D\u636E\uFF1A\u300AYDLIDAR T-mini Plus \u5F00\u53D1\u624B\u518C V1.0\u300B3.1 \u8282
#           \u300AT-miniPlus\u96F7\u8FBE\u786C\u4EF6\u8FDE\u63A5\u8BF4\u660E.md\u300B\u300AT-miniPlus\u96F7\u8FBE\u96C6\u6210\u53EF\u884C\u6027\u8BBA\u8BC1\u62A5\u544A.md\u300B

# ---------- \u4E32\u53E3 ----------
LIDAR_PORT = '/dev/ttyUSB_lidar'   # udev \u56FA\u5B9A\u522B\u540D\uFF08\u89C1 README\uFF0C\u672A\u914D\u7F6E\u65F6\u6539\u4E3A /dev/ttyUSB0\uFF09
LIDAR_BAUD = 230400                # \u6570\u636E\u624B\u518C 2.2 \u8282
K230_PORT = '/dev/ttyUSB_k230'     # USB-TTL \u2192 K230 12pin \u6392\u94883(GPIO33 RX)/\u6392\u94885(GPIO32 TX)
K230_BAUD = 115200

# ---------- \u573A\u5730\u5E38\u91CF\uFF08\u533A\u8D5B\u53C2\u8003\u7EC6\u5219 2026-11\uFF1A\u51C0\u5C3A\u5BF8 3m\xD72m\uFF0C\u56DB\u5468 300mm \u6321\u677F\uFF09----------
# \u573A\u5730\u5750\u6807\u7CFB\uFF1A\u51E0\u4F55\u4E2D\u5FC3\u4E3A\u539F\u70B9\uFF0Cx \u8F74\u6307\u5411"\u4E1C"\uFF08\u4EFB\u4E00\u5B9A\u4E49\uFF0C\u88C5\u8F66\u65F6\u6807\u5B9A\u4E00\u81F4\u5373\u53EF\uFF09\uFF0C
# y \u8F74\u6307\u5411"\u5317"\uFF0C\u822A\u5411\u4E3A\u4ECE x \u8F74\u8D77\u9006\u65F6\u9488\uFF08CCW\uFF09\u5EA6\u6570\u3002
# \u533A\u57DF\u5E03\u5C40\uFF08\u7EC6\u5219\u56FE1\uFF09\uFF1A\u7403\u95E8\u533A 400\xD7600 \u5C45\u4E24\u7AEF\u7EBF\u4E2D\u592E\uFF1B\u53D1\u8F66\u533A 300\xD7300 \u4E24\u4FA7\uFF1B
#                     \u4E2D\u592E\u68CB\u5B50\u5806\u653E\u533A 600\xD7600\uFF0832 \u679A\u68CB\u5B50\u5168\u90E8\u968F\u673A\u5E03\u4E8E\u6B64\u533A\uFF09\u3002
# \u6CE8\u610F\uFF1A\u6321\u677F\u5DF2\u52A0\u9AD8\u81F3 300mm\uFF08\u539F 80mm\uFF09\uFF0C\u96F7\u8FBE\u4EFB\u4F55\u5408\u7406\u5B89\u88C5\u9AD8\u5EA6\u7684\u626B\u63CF\u9762\u90FD\u5728
#       \u6321\u677F\u9AD8\u5EA6\u4EE5\u4E0B\uFF0C\u5B9A\u4F4D\u4E0D\u518D\u53D7\u6321\u677F\u9876\u9AD8\u5EA6\u7EA6\u675F\uFF0C\u4E14\u573A\u5916\u6742\u6CE2\u88AB\u6321\u677F\u5C4F\u853D\u3002
FIELD_HALF_X = 1500.0   # mm\uFF0C\u4E1C\u897F\u6321\u677F
FIELD_HALF_Y = 1000.0   # mm\uFF0C\u5357\u5317\u6321\u677F

# \u4ECE\u5DF1\u65B9\u53D1\u8F66\u533A\u542F\u52A8\u3002\u8F66\u8EAB\u6CBF\u957F\u8F74\u671D\u573A\u5185\uFF0C\u4E0D\u80FD\u659C\u653E 288 mm \u5BBD\u63A8\u677F\u3002
MY_GOAL_SIDE = 'west'
SIDE = -1 if MY_GOAL_SIDE == 'west' else 1
GOAL_FIELD_POS = (SIDE * 1300.0, 0.0)
START_YAW = 0.0 if SIDE < 0 else 180.0
# \u96F7\u8FBE\u5149\u5FC3\u76F8\u5BF9\u8F6E\u8F74\u4E2D\u70B9\u7684\u524D\u3001\u5DE6\u504F\u7F6E\uFF0C\u88C5\u8F66\u540E\u586B\u5199
LIDAR_FORWARD_MM = 0.0
LIDAR_LEFT_MM = 0.0
SCAN_TTL = 0.32
# ---------- \u70B9\u4E91\u8FC7\u6EE4 ----------
RANGE_MIN_MM = 60      # T-mini Plus \u76F2\u533A 0.05m\uFF0C\u7559\u88D5\u91CF
RANGE_MAX_MM = 3500    # \u573A\u5730\u5BF9\u89D2\u7EBF 3.6m \u5185
FLAG_FILTER = True     # \u8FC7\u6EE4\u5E72\u6270\u6807\u8BB0\u70B9\uFF08Flag=2 \u955C\u9762\u53CD\u5C04 / Flag=3 \u73AF\u5883\u5149\uFF0C\u624B\u518C 3.1.3\uFF09

# \u96F6\u4F4D\u89D2\u6807\u5B9A\uFF1A\u96F7\u8FBE 0\xB0 \u6807\u8BB0\u76F8\u5BF9"\u8F66\u5934\u6B63\u524D\u65B9"\u7684\u89D2\u5EA6\u504F\u79FB\uFF08\u987A\u65F6\u9488\u4E3A\u6B63\uFF0C\u5EA6\uFF09
# \u6807\u5B9A\u65B9\u6CD5\uFF1A\u8F66\u5934\u6B63\u524D\u65B9\u653E\u4E00\u5757\u6321\u677F\uFF0C\u770B\u70B9\u4E91\u4E2D\u6321\u677F\u56DE\u6CE2\u7684\u89D2\u5EA6\uFF0C\u53D6\u5176\u5747\u503C\u586B\u5165
ANGLE_OFFSET_DEG = 337.3

# \u8F66\u8EAB\u906E\u6321\u6247\u533A
# \u6BCF\u9879 (\u4E2D\u5FC3\u65B9\u4F4D\u5EA6, \u534A\u5BBD)\uFF0C\u88C5\u8F66\u540E\u7528\u70B9\u4E91\u89C6\u56FE\u5B9E\u6D4B\u586B\u5165\uFF1BMode B \u7559\u7A7A
WHEEL_BLIND_SECTORS = []

# ---------- \u6321\u677F\u5B9A\u4F4D\uFF08walls.py\uFF09----------
WALL_RANSAC_TOL_MM = 25.0     # \u76F4\u7EBF\u5185\u70B9\u8DDD\u79BB\u9608\u503C
WALL_MIN_INLIERS = 25         # \u4E00\u6761\u6321\u677F\u76F4\u7EBF\u6700\u5C11\u70B9\u6570
WALL_MIN_EXTENT_MM = 250.0    # \u6321\u677F\u76F4\u7EBF\u6700\u77ED\u8DE8\u5EA6
WALL_MAX_LINES = 4
WALL_RANGE_LIMIT_MM = 3600.0  # \u53C2\u4E0E\u5B9A\u4F4D\u7684\u70B9\u8DDD\u79BB\u4E0A\u9650

# ---------- \u68CB\u5B50\u68C0\u6D4B\uFF08\u5DF2\u64A4\u9500\uFF09----------
# \u533A\u8D5B\u53C2\u8003\u7EC6\u5219\u660E\u786E\uFF1A\u68CB\u5B50\u76F4\u5F84 67mm\u3001\u539A 17mm\u3001\u5E73\u653E\u3002\u96F7\u8FBE\u6700\u4F4E\u53EF\u8FBE\u626B\u63CF\u9762\u7EA6 50mm\uFF0C
# \u7269\u7406\u4E0A\u9AD8\u4E8E 17mm \u68CB\u9876\uFF0C\u96F7\u8FBE\u6C38\u8FDC\u770B\u4E0D\u5230\u68CB\u5B50 \u2192 Mode A\uFF08\u96F7\u8FBE\u627E\u5B50\uFF09\u64A4\u9500\u3002
# \u96F7\u8FBE\u56FA\u5B9A\u804C\u8D23\uFF1A\u5B9A\u4F4D + \u7403\u95E8 + \u5BF9\u65B9\u8F66\u907F\u649E\uFF1B\u627E\u5B50\u5168\u9760 K230 \u89C6\u89C9\u3002

# ---------- \u5BF9\u65B9\u8F66\u68C0\u6D4B\uFF08opponent.py\uFF09----------
OPP_CLUSTER_MIN_MM = 120.0      # \u7C07\u5916\u63A5\u5C3A\u5BF8\u4E0B\u9650\uFF08\u68CB\u5B50\u76F4\u5F84\u4E0A\u9650 67mm \u4EE5\u4E0B\u7684\u5927\u5BB6\u4F19\uFF09
OPP_CLUSTER_MAX_MM = 900.0
OPP_NEAR_MM = 300.0             # \u5C0F\u4E8E\u6B64\u8DDD\u79BB\u901A\u77E5 K230 \u907F\u8BA9\uFF08\u9632"\u6076\u610F\u51B2\u649E"\uFF09

# ---------- \u6458\u8981\u8F93\u51FA\uFF08digest_link.py\uFF09----------
DIGEST_RATE_HZ = 10
POSE_CONF_MIN = 0.5             # \u4F4E\u4E8E\u95E8\u9650\u4E0D\u4E0B\u53D1

# ---------- \u65E5\u5FD7 ----------
LOG_LEVEL = 'INFO'
`,"\u8F6F\u4EF6/\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9/digest_link.py":`"""Atomic scan frames with independent transport heartbeat."""
import threading
import time

import serial

import config


class DigestLink:
    """\u4E3B\u5FAA\u73AF\u7EBF\u7A0B\u53EA\u5199\u5171\u4EAB\u72B6\u6001\uFF08\u52A0\u9501\uFF09\uFF0C\u672C\u7EBF\u7A0B\u6309 DIGEST_RATE_HZ \u53D1\u9001\u3002"""

    def __init__(self):
        # K230 USB-TTL \u672A\u63A5\u5165\u65F6\u8F6F\u4F9D\u8D56\uFF1A\u540E\u53F0\u91CD\u8BD5\u6253\u5F00\uFF0C\u4E0D\u963B\u585E/\u4E0D\u5D29\u6E83\u4E3B\u7A0B\u5E8F
        # \uFF08K230 \u7AEF 2000ms \u6536\u4E0D\u5230 HB \u81EA\u52A8\u964D\u7EA7\u56DE\u65E0\u8235\u673A\u7248\u903B\u8F91\uFF09
        self.ser = None
        self._open_fail_logged = False
        self._lock = threading.Lock()
        self.frame = None
        self._running = True
        self._last_hb = 0.0
        self.tx_count = 0
        self._thread = threading.Thread(target=self._loop, daemon=True)
        self._thread.start()

    # ---- \u4E3B\u5FAA\u73AF\u8C03\u7528\uFF08\u975E\u963B\u585E\u5199\u5171\u4EAB\u72B6\u6001\uFF09----
    def publish(self, stamp, pose, goal, objects):
        with self._lock:
            self.frame = (stamp, pose, goal, objects)

    def invalidate(self):
        """\u4E22\u5F03\u5C1A\u672A\u53D1\u9001\u7684\u626B\u63CF\uFF0C\u4FDD\u7559\u5FC3\u8DF3\u548C\u9012\u589E\u7684\u5E8F\u53F7\u3002"""
        with self._lock:
            self.frame = None

    def _try_open(self):
        """\u5C1D\u8BD5\u6253\u5F00 K230 \u4E32\u53E3\uFF1B\u6210\u529F\u8FD4\u56DE True\u3002\u5931\u8D25 1 \u6B21/10 \u79D2\u544A\u8B66\uFF0C\u907F\u514D\u5237\u5C4F\u3002"""
        if self.ser is not None:
            return True
        try:
            self.ser = serial.Serial(config.K230_PORT, config.K230_BAUD, timeout=0, write_timeout=0.1)
            if self._open_fail_logged:
                print('[digest] K230 \u4E32\u53E3\u5DF2\u63A5\u5165')
                self._open_fail_logged = False
            return True
        except Exception:
            if not self._open_fail_logged:
                print(f'[digest] K230 \u4E32\u53E3({config.K230_PORT})\u672A\u5C31\u7EEA\uFF0C\u540E\u53F0\u91CD\u8BD5\u4E2D...')
                self._open_fail_logged = True
            return False

    def _send(self, line):
        if not self._try_open():
            return
        try:
            self.ser.write((line + '\\n').encode('ascii'))
            self.tx_count += 1
        except Exception as e:
            print(f'[digest] \u53D1\u9001\u5931\u8D25: {e}')
            try:
                self.ser.close()
            except Exception:
                pass
            self.ser = None   # \u4E0B\u6B21\u53D1\u9001\u65F6\u91CD\u8BD5\u91CD\u8FDE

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
    return '\\n'.join(lines)
`,"\u8F6F\u4EF6/\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9/goal.py":`# goal.py \u2014 \u5DF1\u65B9\u7403\u95E8\u65B9\u4F4D\u89E3\u7B97
# \u573A\u5730\u7CFB\u5148\u9A8C\u7403\u95E8\u4F4D\u7F6E\uFF08config.GOAL_FIELD_POS\uFF09+ \u96F7\u8FBE\u5B9A\u4F4D Pose \u2192 \u8F66\u4F53\u7CFB\u65B9\u4F4D/\u8DDD\u79BB
# \u4F9B GOAL,<bearing>,<dist> \u6458\u8981\uFF1AK230 \u5168\u7A0B\u77E5\u9053"\u5F80\u54EA\u8FB9\u63A8"\uFF0C\u9632\u6B62\u63A8\u9519\u95E8

import math

import config


def goal_in_car_frame(pose):
    """Pose \u2192 (bearing_deg, dist_mm)\u3002
    bearing\uFF1A\u8F66\u4F53\u7CFB\u987A\u65F6\u9488\u4E3A\u6B63\uFF08\u4E0E\u96F7\u8FBE\u89D2\u5EA6/\u6458\u8981\u534F\u8BAE\u4E00\u81F4\uFF0C0=\u8F66\u5934\u6B63\u524D\u65B9\uFF09\u3002
    pose \u4E3A None \u8FD4\u56DE None\u3002
    """
    if pose is None:
        return None
    gx, gy = config.GOAL_FIELD_POS
    dx = gx - pose.x
    dy = gy - pose.y
    dist = math.hypot(dx, dy)
    if dist < 1.0:
        return 0.0, 0.0
    # \u573A\u5730\u7CFB\u65B9\u4F4D\u89D2\uFF08CCW\uFF0C\u4ECE\u573A\u5730 +x \u8D77\uFF09
    field_ang = math.atan2(dy, dx)
    # \u65CB\u8F6C\u5230\u8F66\u4F53\u7CFB\uFF1A\u51CF\u53BB\u8F66\u5934\u822A\u5411\uFF08CCW\uFF09\u2192 \u8F66\u4F53\u7CFB CCW \u89D2 \u2192 \u53D6\u8D1F\u5F97\u987A\u65F6\u9488 bearing
    car_ccw = field_ang - math.radians(pose.yaw)
    bearing = (-math.degrees(car_ccw)) % 360.0
    return bearing, dist
`,"\u8F6F\u4EF6/\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9/lidar_driver.py":`# lidar_driver.py \u2014 YDLIDAR T-mini Plus \u4E32\u53E3\u9A71\u52A8\uFF08\u540E\u53F0\u7EBF\u7A0B\uFF09
# \u534F\u8BAE\u4F9D\u636E\uFF1A\u300AYDLIDAR T-mini Plus \u5F00\u53D1\u624B\u518C V1.0\u300B\u7B2C 2-3 \u7AE0\uFF08\u672C\u5730
#   \u786C\u4EF6/\u786C\u4EF6\u8BF4\u660E\u4E66/08.\u96F7\u8FBE\u901A\u7528\u8D44\u6599/YDLIDAR T-mini Plus \u5F00\u53D1\u624B\u518C_V1.0 (232122).pdf\uFF09
#
# \u62A5\u6587\u7ED3\u6784\uFF1A
#   \u7CFB\u7EDF\u62A5\u6587\u5934: A5 5A | \u5E94\u7B54\u957F\u5EA6(30bit)+\u5E94\u7B54\u6A21\u5F0F(2bit) 4B \u5C0F\u7AEF | \u7C7B\u578B\u7801 1B
#   \u626B\u63CF\u5E94\u7B54:   \u7C7B\u578B\u7801 0x81\uFF0C\u6301\u7EED\u5E94\u7B54\uFF0C\u5185\u5BB9\u4E3A\u8FDE\u7EED\u70B9\u4E91\u5305
#   \u70B9\u4E91\u5305:     PH(2B=AA 55) CT(1B) LSN(1B) FSA(2B) LSA(2B) CS(2B) Si(3B \xD7 LSN)
#     - CT bit0=1 \u2192 \u4E00\u5708\u8D77\u59CB\u5305\uFF08LSN=1\uFF0C\u53EA\u542B 1 \u4E2A\u91C7\u6837\u70B9\uFF09
#     - Si \u4E09\u5B57\u8282: S1=\u5149\u5F3A(0-255)\uFF0CS2 \u4F4E 2bit=Flag(2/3=\u5E72\u6270)\uFF0C\u8DDD\u79BB=(S3<<6)+(S2>>2) mm
#     - \u89D2\u5EA6: FSA/LSA \u4E3A 16bit \u5C0F\u7AEF\uFF0C\u89D2\u5EA6=(\u503C>>1)/64 \u5EA6\uFF0C\u987A\u65F6\u9488\u4E3A\u6B63
#     - \u4E2D\u95F4\u89D2 Angle_i = AngleFSA + (AngleLSA-AngleFSA)/(LSN-1) \xD7 i
#     - \u6821\u9A8C CS: 0x55AA ^ (CT<<8|LSN) ^ FSA ^ LSA ^ \u03A3( 0x00<<8|S1 ) ^ \u03A3( S3<<8|S2 )
#   \u547D\u4EE4: A5 60 \u8D77\u626B  A5 65 \u505C\u6B62  A5 90 \u8BBE\u5907\u4FE1\u606F  A5 92 \u5065\u5EB7  A5 0D \u8BFB\u9891\u7387  A5 40 \u91CD\u542F

import threading
import time

import config

HDR0, HDR1 = 0xA5, 0x5A          # \u7CFB\u7EDF\u62A5\u6587\u5934
PH0, PH1 = 0xAA, 0x55            # \u70B9\u4E91\u5305\u5934\uFF08\u5C0F\u7AEF 0x55AA\uFF09
TYPE_SCAN = 0x81

CMD_SCAN = b'\\xa5\\x60'
CMD_STOP = b'\\xa5\\x65'
CMD_INFO = b'\\xa5\\x90'
CMD_HEALTH = b'\\xa5\\x92'
CMD_GET_FREQ = b'\\xa5\\x0d'
CMD_REBOOT = b'\\xa5\\x40'


class ScanPoint:
    __slots__ = ('bearing_deg', 'dist_mm', 'quality')

    def __init__(self, bearing_deg, dist_mm, quality=0):
        self.bearing_deg = bearing_deg   # \u987A\u65F6\u9488\u4E3A\u6B63\uFF0C0\xB0=\u96F7\u8FBE\u96F6\u4F4D\uFF08\u672A\u7ECF ANGLE_OFFSET \u6821\u6B63\uFF09
        self.dist_mm = dist_mm
        self.quality = quality           # \u5149\u5F3A 0-255

    def __repr__(self):
        return f'({self.bearing_deg:.1f}\xB0,{self.dist_mm:.0f}mm,q{self.quality})'


class TMiniPlus:
    """T-mini Plus \u9A71\u52A8\u3002

    \u7528\u6CD5:
        lidar = TMiniPlus('/dev/ttyUSB_lidar')
        lidar.start()               # \u53D1 A5 60 \u8D77\u626B + \u542F\u52A8\u63A5\u6536\u7EBF\u7A0B
        pts, _age = lidar.latest_scan()   # (\u6700\u8FD1\u4E00\u5708\u70B9\u4E91\u5217\u8868, \u6570\u636E\u5E74\u9F84s)\uFF1B\u65E0\u6570\u636E scan=None
        lidar.stop()
    \u8C03\u8BD5:
        lidar = TMiniPlus(port, hex_dump=True)  # \u6253\u5370\u539F\u59CB\u5E27\uFF0C\u4F9B\u6293\u5E27\u6BD4\u5BF9
    """

    def __init__(self, port, baud=230400, hex_dump=False):
        import serial
        self.ser = serial.Serial(port, baud, timeout=0.05, write_timeout=0.5)
        self.hex_dump = hex_dump
        self._buf = bytearray()
        self._lock = threading.Lock()
        self._scan = None              # \u6700\u8FD1\u4E00\u5708 List[ScanPoint]
        self._scan_ts = 0.0
        self._rev = []                 # \u5F53\u524D\u5708\u7D2F\u79EF
        self._running = False
        self._thread = None
        self.packet_errors = 0
        self.packets_ok = 0
        self.mode = 'idle'             # idle / scanning / error
        self.error = None
        # \u5355\u6B21\u5E94\u7B54\u7F13\u5B58\uFF08\u8BBE\u5907\u4FE1\u606F/\u5065\u5EB7\uFF09
        self._single = None

    # ---------------- \u751F\u547D\u5468\u671F ----------------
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
            pass  # \u62D4\u51FA\u540E\u53EF\u80FD\u65E0\u6CD5\u53D1\u9001\u505C\u6B62\u6307\u4EE4\uFF0C\u4ECD\u9700\u91CA\u653E\u63CF\u8FF0\u7B26
        finally:
            try:
                self.ser.close()
            except OSError:
                pass
            self.mode = 'idle'

    def latest_scan(self, max_age_s=0.5):
        """\u8FD4\u56DE (scan, age_s)\u3002scan \u4E3A\u6700\u8FD1\u4E00\u5708\u70B9\u4E91\u5217\u8868\uFF0C\u8FC7\u671F\u8FD4\u56DE (None, age)\u3002"""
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

    # ---------------- \u5355\u6B21\u5E94\u7B54\u547D\u4EE4 ----------------
    def _read_single(self, cmd, timeout_s=1.0):
        """\u53D1\u9001\u5355\u6B21\u5E94\u7B54\u547D\u4EE4\u5E76\u8BFB\u53D6 A5 5A \u62A5\u6587\uFF08\u5185\u5BB9\u539F\u6837\u8FD4\u56DE\uFF09\u3002"""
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


# ---------------- \u5185\u90E8\uFF1A\u63A5\u6536\u7EBF\u7A0B ----------------
def _reader_loop(lidar):
    """\u6301\u7EED\u89E3\u6790\u70B9\u4E91\u5305\u6D41\u3002"""
    while lidar._running:
        try:
            chunk = lidar.ser.read(512)
            if chunk:
                lidar._buf.extend(chunk)
                if lidar.hex_dump:
                    print('RX:', chunk.hex(' '))
                _consume(lidar)
        except Exception as e:
            # \u65E7\u6587\u4EF6\u63CF\u8FF0\u7B26\u65E0\u6CD5\u968F USB \u91CD\u65B0\u679A\u4E3E\u6062\u590D\uFF0C\u901A\u77E5\u4E0A\u5C42\u91CD\u5EFA\u9A71\u52A8\u3002
            lidar.error = repr(e)
            lidar.mode = 'error'
            return


def _consume(lidar):
    """\u4ECE\u7F13\u51B2\u533A\u4E2D\u5C3D\u91CF\u89E3\u6790\u70B9\u4E91\u5305\u3002"""
    buf = lidar._buf
    pos = 0
    while True:
        # \u627E\u5305\u5934 AA 55
        idx = buf.find(bytes([PH0, PH1]), pos)
        if idx < 0:
            # \u4FDD\u7559\u5C3E\u90E8\u53EF\u80FD\u7684\u534A\u5305
            del buf[:max(0, len(buf) - 3)]
            return
        pos = idx
        need = 10  # PH2+CT1+LSN1+FSA2+LSA2+CS2
        if len(buf) - pos < need:
            del buf[:pos]
            return
        ct = buf[pos + 2]
        lsn = buf[pos + 3]
        if lsn == 0 or lsn > 60:      # \u975E\u6CD5\u5305\u957F\uFF0C\u89C6\u4E3A\u5931\u6B65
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
    # \u6821\u9A8C\uFF08\u624B\u518C 3.1.6\uFF0C\u5B9E\u5305\u9A8C\u8BC1 2026-11-28\uFF09\uFF1ACS = 0x55AA ^ (LSN<<8|CT) ^ FSA ^ LSA ^ \u03A3Si
    # Si \u62C6\u4E24\u5B57\uFF1A\u5C0F\u6570\u90E8 s1\u3001\u6574\u6570\u90E8 (s3<<8)|s2\uFF1B\u5B9E\u6D4B CT/LSN \u7EC4\u5408\u4E3A (LSN<<8)|CT\uFF08\u9AD8 LSN \u4F4E CT\uFF09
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
        # \u4E0A\u4E00\u5708\u5C01\u5708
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
        # \u8D77\u59CB\u5305\u5DF2\u542B\u65B0\u5708\u7B2C\u4E00\u4E2A\u70B9\uFF0C_rev \u5373\u65B0\u5708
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
    """a-b \u5F52\u4E00\u5230 (-180,180]\u3002"""
    d = (a - b) % 360.0
    if d > 180.0:
        d -= 360.0
    return d


def _extract_single_frame(buf):
    """\u4ECE\u5B57\u8282\u6D41\u4E2D\u63D0\u53D6\u4E00\u6761\u5B8C\u6574\u5355\u6B21\u5E94\u7B54\u62A5\u6587\uFF08A5 5A + 4B\u957F\u5EA6 + \u7C7B\u578B + \u5185\u5BB9\uFF09\u3002"""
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
`,"\u8F6F\u4EF6/\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9/main.py":`# main.py \u2014 \u9999\u6A59\u6D3E4LTS \u96F7\u8FBE\u8282\u70B9\u4E3B\u7A0B\u5E8F\uFF08\u8D5B\u9898\u4E00 \u4E09\u82AF\u67B6\u6784\uFF09
# \u804C\u8D23\uFF08\u65B9\u6848 v2 \u5DF2\u6279\u51C6 + \u533A\u8D5B\u53C2\u8003\u7EC6\u5219 2026-11 \u4FEE\u8BA2\uFF09\uFF1AT-mini Plus \u70B9\u4E91 \u2192 \u5B9A\u4F4D/\u7403\u95E8/\u5BF9\u65B9\u8F66 \u2192 \u6458\u8981 \u2192 K230
# \u4E0D\u505A\uFF1A\u51B3\u7B56\uFF08K230\uFF09\u3001\u8FD0\u52A8\uFF08ESP32-S3\uFF09\u3001\u627E\u5B50\uFF08\u68CB\u5B50\u539A 17mm \u5E73\u653E\uFF0C\u96F7\u8FBE\u7269\u7406\u4E0D\u53EF\u89C1\uFF0CMode A \u5DF2\u64A4\u9500\uFF09
# K230 \u4FA7\u5FC3\u8DF3\u8D85\u65F6\u81EA\u52A8\u964D\u7EA7\uFF0C\u672C\u8282\u70B9\u6545\u969C\u4E0D\u5F71\u54CD\u7EAF\u89C6\u89C9\u515C\u5E95\u903B\u8F91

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
    """\u751F\u6210 ScanPoint\u2192bool \u51FD\u6570\uFF1A\u70B9\u662F\u5426\u843D\u5728\u6321\u677F\u76F4\u7EBF\u9644\u8FD1\uFF08\u4F9B\u68CB\u5B50/\u5BF9\u65B9\u8F66\u68C0\u6D4B\u5254\u9664\uFF09\u3002"""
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
    # \u9996\u6B21\u4E0A\u7535\u53EF\u4EE5\u7B49\u5F85\u665A\u63A5\u5165\u7684\u96F7\u8FBE\u3002\u5DF2\u6709\u626B\u63CF\u540E\u518D\u65AD\u7EBF\uFF0C\u671D\u5411\u5148\u9A8C\u4F5C\u5E9F\u3002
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
                log.info('\u96F7\u8FBE\u5DF2\u6253\u5F00 %s\uFF0C\u7B49\u5F85\u65B0\u5708', config.LIDAR_PORT)
                if tracker is None:
                    log.warning('\u96F7\u8FBE\u91CD\u8FDE\uFF0C\u4EC5\u6062\u590D\u626B\u63CF\u3002\u56DE\u5230\u5DF2\u77E5\u53D1\u8F66\u671D\u5411\u540E\u91CD\u542F\u670D\u52A1\u4EE5\u6062\u590D\u5B9A\u4F4D')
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
                        reason = '\u8FDE\u7EED 3 \u79D2\u65E0\u65B0\u5708'
                        break
                    time.sleep(0.01)
        finally:
            digest.invalidate()
            if lidar is not None:
                lidar.stop()
        now = time.monotonic()
        if now >= next_warning:
            log.warning('\u96F7\u8FBE\u672A\u5C31\u7EEA %s\uFF0C1 \u79D2\u540E\u91CD\u8BD5\uFF1A%s', config.LIDAR_PORT, reason)
            next_warning = now + 10
        time.sleep(1.0)


def main():
    log.info('\u96F7\u8FBE\u8282\u70B9\u542F\u52A8')
    digest = DigestLink()
    try:
        run_node(digest)
    except KeyboardInterrupt:
        log.info('\u7528\u6237\u4E2D\u65AD')
    finally:
        digest.close()
        log.info('\u5DF2\u9000\u51FA\uFF0C\u5171\u53D1\u9001 %d \u6761\u6458\u8981', digest.tx_count)


if __name__ == '__main__':
    main()
`,"\u8F6F\u4EF6/\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9/opponent.py":`# opponent.py \u2014 \u5BF9\u65B9\u8F66/\u5927\u969C\u788D\u68C0\u6D4B
# \u539F\u7406\uFF1A\u5254\u9664\u6321\u677F\u5185\u70B9\u540E\uFF0C\u5269\u4F59\u70B9\u4E91\u4E2D"\u5927\u5C3A\u5BF8\u7C07"\uFF08\u226B\u68CB\u5B50\u4E0A\u9650\uFF09\u5373\u5BF9\u65B9\u8F66\u6216\u5927\u578B\u969C\u788D\u3002
# \u7528\u9014\uFF1AOBJ \u6458\u8981\uFF08K230 \u7528\u4E8E\u907F\u8BA9\uFF0C\u9632"\u6076\u610F\u51B2\u649E\u5BF9\u65B9\u8F66\u6263\u5206"\uFF09\u2014\u2014\u65B9\u6848 v2 4.1 \u8282

import time

import numpy as np

import config


class Opponent:
    __slots__ = ('bearing', 'dist', 'size', 'near', 'last_ts', 'hits')

    def __init__(self):
        self.bearing = 0.0   # deg\uFF0C\u987A\u65F6\u9488\u4E3A\u6B63\uFF08\u8F66\u4F53\u7CFB\uFF09
        self.dist = 0.0      # mm
        self.size = 0.0      # mm\uFF0C\u7C07\u5916\u63A5\u5C3A\u5BF8
        self.near = False    # dist < OPP_NEAR_MM \u2192 K230 \u5E94\u907F\u8BA9
        self.last_ts = 0.0
        self.hits = 0

    def valid(self, max_age_s=1.0):
        return self.hits > 0 and (time.monotonic() - self.last_ts) < max_age_s

    def __repr__(self):
        return f'OPP({self.bearing:.0f}\xB0,{self.dist:.0f}mm,s{self.size:.0f}{"!\u8FD1" if self.near else ""})'


class OpponentDetector:
    """\u6309\u8DDD\u79BB\u6392\u5E8F\u8FD4\u56DE\u672C\u5708\u969C\u788D\u5019\u9009\u3002"""

    LINK_MM = 120.0  # \u805A\u7C7B\u8FDE\u63A5\u8DDD\u79BB\uFF08\u5927\u4E8E\u68CB\u5B50\u7684 60mm\uFF09

    def __init__(self):
        self.state = Opponent()

    def update(self, scan, wall_inlier_mask_fn=None):
        pts = [p for p in scan
               if not (wall_inlier_mask_fn and wall_inlier_mask_fn(p))]
        clusters = self._cluster(pts) if len(pts) >= 5 else []
        targets = []
        for cl in clusters:
            if (cl['n'] >= 5 and
                    config.OPP_CLUSTER_MIN_MM <= cl['size'] <= config.OPP_CLUSTER_MAX_MM):
                obj = Opponent()
                obj.bearing, obj.dist = cl['bearing'], cl['dist']
                obj.size, obj.near = cl['size'], obj.dist < config.OPP_NEAR_MM
                obj.last_ts, obj.hits = time.monotonic(), 1
                targets.append(obj)
        # Keep all directions. Empty scan explicitly clears previous detections.
        return sorted(targets, key=lambda obj: obj.dist)

    def _cluster(self, pts):
        n = len(pts)
        xy = np.empty((n, 2))
        a = np.radians([p.bearing_deg for p in pts])
        r = np.array([p.dist_mm for p in pts])
        xy[:, 0] = r * np.cos(a)
        xy[:, 1] = -r * np.sin(a)
        xy[:,0] += config.LIDAR_FORWARD_MM
        xy[:,1] += config.LIDAR_LEFT_MM
        parent = list(range(n))

        def find(i):
            while parent[i] != i:
                parent[i] = parent[parent[i]]
                i = parent[i]
            return i

        link2 = self.LINK_MM ** 2
        for i in range(n):
            offsets = xy[i+1:]-xy[i]
            for j in np.flatnonzero(np.sum(offsets*offsets,axis=1) < link2)+i+1:
                ri, rj = find(i), find(j)
                if ri != rj:
                    parent[ri] = rj
        groups = {}
        for i in range(n):
            groups.setdefault(find(i), []).append(i)
        out = []
        for idx in groups.values():
            g = xy[idx]
            sx = float(g[:, 0].max() - g[:, 0].min())
            sy = float(g[:, 1].max() - g[:, 1].min())
            out.append({
                'n': len(idx),
                'bearing': float(np.degrees(np.arctan2(-g[:,1].mean(), g[:,0].mean()))) % 360.0,
                'dist': float(np.hypot(g[:,0],g[:,1]).min()),
                'size': (sx ** 2 + sy ** 2) ** 0.5,
            })
        return out
`,"\u8F6F\u4EF6/\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9/walls.py":`# walls.py \u2014 \u6321\u677F\u76F4\u7EBF\u63D0\u53D6\u4E0E\u5168\u5C40\u5B9A\u4F4D
# \u5DF2\u77E5\u9759\u6001\u573A\u5730\uFF083m\xD72m \u77E9\u5F62 + \u56DB\u5468\u6321\u677F\uFF09\uFF0C\u4E0D\u5EFA\u56FE\u4E0D\u8DD1 SLAM\uFF1A
#   \u70B9\u4E91 \u2192 RANSAC \u63D0\u53D6\u6321\u677F\u76F4\u7EBF \u2192 \u822A\u5411\u805A\u7C7B\u5BF9\u9F50\u573A\u5730\u8F74 \u2192 \u5404\u5899\u8DDD\u79BB\u89E3\u7B97 (x,y)
# \u601D\u8DEF\u5BF9\u5E94\u8BBA\u6587\u2460\u7684"\u5DF2\u77E5\u5730\u56FE\u5B9A\u4F4D"\uFF0C\u66FF\u4EE3 Gmapping/AMCL \u7684\u6781\u7B80\u88C1\u526A\u7248
# \uFF08\u88C1\u526A\u4F9D\u636E\u89C1\u65B9\u6848 v2 3.2 \u8282\u4E0E\u300A\u53EF\u884C\u6027\u8BBA\u8BC1\u62A5\u544A\u300B3.5 \u8282\u4FEE\u6B63\u5F15\u5BFC\u65B9\u6848\uFF09

import math

import numpy as np

import config


class Pose:
    __slots__ = ('x', 'y', 'yaw', 'conf', 'n_walls', 'residual')

    def __init__(self, x, y, yaw, conf, n_walls, residual):
        self.x = x          # mm\uFF0C\u573A\u5730\u7CFB
        self.y = y          # mm
        self.yaw = yaw      # deg\uFF0CCCW \u4E3A\u6B63\uFF0C0=\u573A\u5730 +x \u65B9\u5411
        self.conf = conf    # 0-1 \u7F6E\u4FE1\u5EA6
        self.n_walls = n_walls
        self.residual = residual  # mm\uFF0C\u591A\u5899\u4E00\u81F4\u6027\u6B8B\u5DEE

    def __repr__(self):
        return f'Pose(x={self.x:.0f},y={self.y:.0f},yaw={self.yaw:.1f}\xB0,conf={self.conf:.2f},{self.n_walls}\u5899)'


class Wall:
    __slots__ = ('phi', 'rho', 'n_pts', 'extent')

    def __init__(self, phi, rho, n_pts, extent):
        self.phi = phi      # \u6CD5\u5411\u89D2 deg [0,360)
        self.rho = rho      # mm\uFF0C\u8F66\u5230\u76F4\u7EBF\u7684\u6CD5\u5411\u8DDD\u79BB\uFF08\u6052 \u22650\uFF09
        self.n_pts = n_pts
        self.extent = extent  # mm\uFF0C\u76F4\u7EBF\u8DE8\u5EA6


def polar_to_xy(points):
    """ScanPoint \u5217\u8868 \u2192 \u8F66\u4F53\u7CFB xy\uFF08x \u524D\u3001y \u5DE6\uFF0Cmm\uFF09\u3002\u96F7\u8FBE\u89D2\u5EA6\u987A\u65F6\u9488\u4E3A\u6B63 \u2192 y \u53D6\u8D1F\u3002"""
    if not points:
        return np.empty((0, 2))
    a = np.radians([p.bearing_deg for p in points])
    r = np.array([p.dist_mm for p in points])
    return np.column_stack((r * np.cos(a), -r * np.sin(a)))


def extract_walls(points, max_lines=None):
    """RANSAC \u63D0\u53D6\u6321\u677F\u76F4\u7EBF\uFF0C\u8FD4\u56DE Wall \u5217\u8868\uFF08\u6309\u5185\u70B9\u6570\u964D\u5E8F\uFF09\u3002"""
    if max_lines is None:
        max_lines = config.WALL_MAX_LINES
    xy = polar_to_xy([p for p in points if p.dist_mm <= config.WALL_RANGE_LIMIT_MM])
    walls = []
    rng = np.random.default_rng(7)
    for _ in range(max_lines):
        n = len(xy)
        if n < config.WALL_MIN_INLIERS:
            break
        best_in, best_model = None, None
        for _ in range(200):
            i, j = rng.integers(0, n, 2)
            if i == j:
                continue
            p, q = xy[i], xy[j]
            d = q - p
            norm = math.hypot(d[0], d[1])
            if norm < config.WALL_MIN_EXTENT_MM * 0.5:
                continue
            nv = np.array([-d[1], d[0]]) / norm
            rho = float(nv @ p)
            dist = np.abs(xy @ nv - rho)
            inl = dist < config.WALL_RANSAC_TOL_MM
            cnt = int(inl.sum())
            if best_in is None or cnt > int(best_in.sum()):
                best_in, best_model = inl, (nv, rho)
        if best_in is None or int(best_in.sum()) < config.WALL_MIN_INLIERS:
            break
        # \u5185\u70B9\u4E0A\u6700\u5C0F\u4E8C\u4E58\u7CBE\u4FEE\uFF08\u603B\u4F53\u6700\u5C0F\u4E8C\u4E58\uFF1APCA \u4E3B\u65B9\u5411\uFF09
        pts = xy[best_in]
        mean = pts.mean(axis=0)
        u, s, vt = np.linalg.svd(pts - mean, full_matrices=False)
        direction = vt[0]
        nv = np.array([-direction[1], direction[0]])
        if nv[0] < 0:
            nv = -nv
        rho = float(nv @ mean)
        # \u2605 rho \u5F52\u4E00\u5316\u4E3A\u6B63\uFF1Anv \u5F3A\u5236\u671D +x \u540E\uFF0C\u7EBF\u5728\u8F66\u53E6\u4E00\u4FA7\u65F6 rho \u4E3A\u8D1F\uFF0C
        #   localize \u6309 phi \u5F52\u8FB9\u4F1A\u628A"\u897F\u4FA7\u5899"\u9519\u5F53 east\uFF08x \u5192\u51FA 3000 \u7EA7\u5047\u503C\uFF09\u3002
        #   \u7FFB\u8F6C\u6CD5\u5411\u4F7F rho\u22650 \u6052\u6210\u7ACB\uFF0Cphi \u59CB\u7EC8\u4E3A\u771F\u5B9E\u5916\u6CD5\u5411\u3002
        if rho < 0:
            nv = -nv
            rho = -rho
        proj = (pts - mean) @ direction
        extent = float(proj.max() - proj.min())
        xy = xy[~best_in]
        if extent < config.WALL_MIN_EXTENT_MM:
            continue
        walls.append(Wall(math.degrees(math.atan2(nv[1], nv[0])) % 360.0, rho,
                          len(pts), extent))
    walls.sort(key=lambda w: -w.n_pts)
    return walls


def wrap(angle):
    return (angle + 180) % 360 - 180


def localize(walls, previous=None, initial_yaw=None, dt=0.2):
    """Select a rectangle solution from measured normals and a heading prior.
    Return None on loss of observability. Never invent a missing coordinate.
    """
    valid = [w for w in walls if w.extent >= config.WALL_MIN_EXTENT_MM
             and w.n_pts >= config.WALL_MIN_INLIERS]
    if len(valid) < 2:
        return None
    prior = previous.yaw if previous else (
        config.START_YAW if initial_yaw is None else initial_yaw)
    # Fit orthogonal families modulo 90 degrees, independent of wrap at zero.
    groups = [[v for v in valid if abs(wrap(4*(v.phi-w.phi))) <= 32]
              for w in valid]
    group = max(groups, key=lambda g: sum(w.n_pts for w in g))
    z = sum(w.n_pts * np.exp(4j * math.radians(w.phi)) for w in group)
    base = -math.degrees(np.angle(z)) / 4
    candidates = []
    for turn in range(4):
        yaw = (base + turn*90) % 360
        delta = abs(wrap(yaw-prior))
        if delta > (min(65, 15+240*dt) if previous else 42):
            continue
        sides = {}
        for w in group:
            psi = (w.phi+yaw) % 360
            i = round(psi/90) % 4
            if abs(wrap(psi-i*90)) <= 8 and (i not in sides or
                                                 sides[i].n_pts < w.n_pts):
                sides[i] = w
        axes = [[], []]
        for i,w in sides.items():
            half = (config.FIELD_HALF_X, config.FIELD_HALF_Y)[i%2]
            axes[i%2].append(((half-w.rho)*(1 if i < 2 else -1), w.n_pts))
        if not all(axes):
            continue
        residual = max(max(a for a,_ in ax)-min(a for a,_ in ax) for ax in axes)
        if residual > 100:
            continue
        x,y = [sum(a*n for a,n in ax)/sum(n for _,n in ax) for ax in axes]
        c,s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
        x -= config.LIDAR_FORWARD_MM*c - config.LIDAR_LEFT_MM*s
        y -= config.LIDAR_FORWARD_MM*s + config.LIDAR_LEFT_MM*c
        if abs(x) > config.FIELD_HALF_X or abs(y) > config.FIELD_HALF_Y:
            continue
        jump = math.hypot(x-previous.x,y-previous.y) if previous else 0
        if previous and jump > min(500,100+1000*dt):
            continue
        count = len(sides)
        support = sum(w.n_pts for w in sides.values())
        conf = (0.17*count + 0.32*min(support/220,1))*(1-residual/250)
        # Two perpendicular walls alone do not establish the field axes.
        if count < 3:
            conf = min(conf, 0.45)
        pose = Pose(x,y,yaw,conf,count,residual)
        candidates.append((delta + residual*0.25 + jump*0.05, pose))
    return min(candidates, key=lambda t:t[0])[1] if candidates else None


class Tracker:
    def __init__(self, initial_yaw=None):
        self.initial_yaw = initial_yaw
        self.pose = None
        self.ts = None
        self.first = None

    def update(self, walls, stamp):
        if self.first is None:
            self.first = stamp
        # With no recent reference, a half-turn is indistinguishable. Require
        # reseeding at a known heading after a long outage.
        if stamp-(self.ts if self.ts is not None else self.first) > 0.75:
            return None
        dt = stamp-self.ts if self.ts is not None else 0.2
        if dt <= 0:
            return None
        p = localize(walls, self.pose, self.initial_yaw, dt)
        if p is None or p.conf < config.POSE_CONF_MIN:
            return None
        self.pose, self.ts = p, stamp
        return p
`,"\u8F6F\u4EF6/\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801/config.py":`# config.py \u2014 ESP32-S3 \u5168\u5C40\u914D\u7F6E\uFF08\u5F15\u811A\u3001\u7269\u7406\u53C2\u6570\u3001\u8FD0\u52A8\u53C2\u6570\uFF09
# \u6240\u6709\u53EF\u8C03\u53C2\u6570\u96C6\u4E2D\u5728\u6B64\uFF0C\u63A5\u7EBF\u6539\u52A8\u53EA\u9700\u4FEE\u6539\u672C\u6587\u4EF6
# \u5E95\u76D8\uFF1A\u56DB\u9A71\u8F6E\u5F0F\u5C0F\u8F66\uFF084\xD7 TT \u7F16\u7801\u5668\u7535\u673A\uFF0C\u56DB\u8DEF\u667A\u80FD\u7535\u673A\u9A71\u52A8\u6A21\u5757\uFF09
# \u7535\u673A\u9A71\u52A8\uFF1A\u56DB\u8DEF\u667A\u80FD\u9A71\u52A8\u677F\uFF08AT8236\xD74 + MCU \u534F\u5904\u7406\u5668\uFF09\uFF0CI2C \u901A\u4FE1\uFF08\u5730\u5740 0x26\uFF09\uFF0C\u5185\u7F6E PID + \u7F16\u7801\u5668
# \u59FF\u6001\uFF1A\u4E9A\u535A 9 \u8F74\u65E0\u6C14\u538B\u8BA1\u9AD8\u7CBE\u5EA6 IMU\uFF08YB-MRA02\uFF09\uFF0CI2C \u901A\u4FE1\uFF08\u5730\u5740 0x23\uFF09\uFF0C\u677F\u8F7D\u59FF\u6001\u878D\u5408
# \u6D4B\u8DDD\uFF1ATinyF \u6FC0\u5149\u6D4B\u8DDD\u6A21\u5757 \xD71\uFF08\u8F66\u5934\u4E2D\u592E\uFF09\uFF0CUART \u901A\u4FE1\uFF0CASCII \u5E27\u4E3B\u52A8\u8F93\u51FA

# ===================== I2C \u603B\u7EBF =====================
# 9 \u8F74 IMU (0x23) + \u56DB\u8DEF\u7535\u673A\u9A71\u52A8\u677F (0x26) \u5171\u6302\u4E00\u6761\u603B\u7EBF
# \u6CE8\u610F\uFF1AIMU \u534F\u8BAE\u8981\u6C42\u65F6\u949F 100kHz\uFF0C\u8BF7\u52FF\u63D0\u9AD8 I2C_FREQ
PIN_I2C_SCL = 10
PIN_I2C_SDA = 11
I2C_FREQ = 100000

# ===================== 9 \u8F74 IMU\uFF08YB-MRA02\uFF09=====================
IMU_I2C_ADDR = 0x23
IMU_EULER_ROLL_REG = 0x26      # \u6B27\u62C9\u89D2\u5BC4\u5B58\u5668\uFF08float\uFF0C\u5C0F\u7AEF\uFF0C\u5F27\u5EA6\uFF09
IMU_EULER_PITCH_REG = 0x2A
IMU_EULER_YAW_REG = 0x2E
IMU_ALGO_REG = 0x61            # \u7B97\u6CD5\u7C7B\u578B\u5BC4\u5B58\u5668\uFF1A9 = \u4E5D\u8F74\u7B97\u6CD5
IMU_YAW_SIGN = 1.0             # \u822A\u5411\u7B26\u53F7\u7CFB\u6570\uFF1A\u82E5\u53F3\u8F6C\u65F6\u822A\u5411\u51CF\u5C0F\uFF0C\u6539\u4E3A -1.0

# ===================== \u56DB\u8DEF\u7535\u673A\u9A71\u52A8\u677F\uFF08I2C\uFF09=====================
# \u901A\u9053\u6620\u5C04\uFF1AM1=\u5DE6\u524D, M2=\u5DE6\u540E, M3=\u53F3\u524D, M4=\u53F3\u540E
MOTOR_I2C_ADDR = 0x26
# \u9A71\u52A8\u677F\u7535\u673A\u53C2\u6570\uFF08\u4E0A\u7535\u914D\u7F6E\u4E00\u6B21\uFF0C\u9A71\u52A8\u677F\u65AD\u7535\u4FDD\u5B58\uFF09
MOTOR_TYPE = 3           # 3: TT\u7535\u673A(\u5E26\u7F16\u7801\u5668)
MOTOR_GEAR_RATIO = 45    # \u51CF\u901F\u6BD4\uFF0813\u7EBF\u91D1\u5C5E\u5355\u8F74TT\u7535\u673A 1:45\uFF09
MOTOR_PHASE_LINES = 13   # \u78C1\u73AF\u7EBF\u6570
MOTOR_WHEEL_DIAMETER = 65  # \u8F6E\u5B50\u76F4\u5F84(mm)
MOTOR_DEADZONE = 1250    # PWM \u6B7B\u533A
# \u901F\u5EA6\u6307\u4EE4\u8303\u56F4\uFF1A-1000~1000\uFF08\u9A71\u52A8\u677F\u5185\u90E8 PID\uFF09
MOTOR_SPEED_MAX = 1000

# ===================== TinyF \u6FC0\u5149\u6D4B\u8DDD\uFF08UART2\uFF09=====================
# TinyF \u5F15\u811A\uFF1A1=VDD 5V, 2=RX, 3=TX, 4=GND\uFF085/6 \u811A\u60AC\u7A7A\uFF09
# \u4E32\u53E3 115200 8N1\uFF0CASCII \u5E27 "\u8DDD\u79BB, \u72B6\u6001\\n"\uFF08\u8DDD\u79BB\u5355\u4F4D mm\uFF0C\u72B6\u6001 0=\u6709\u6548\uFF09\uFF0C\u7EA6 30Hz \u4E3B\u52A8\u8F93\u51FA
PIN_TINYF_TX = 17         # ESP32 TX -> TinyF RX\uFF08\u5F15\u811A2\uFF09
PIN_TINYF_RX = 18         # ESP32 RX <- TinyF TX\uFF08\u5F15\u811A3\uFF09
TINYF_BAUDRATE = 115200
TINYF_TIMEOUT_MS = 100    # \u8D85\u8FC7\u6B64\u65F6\u95F4\u65E0\u65B0\u5E27\u89C6\u4E3A\u6570\u636E\u65E0\u6548\uFF0830Hz \u5E27\u95F4\u9694\u7EA6 33ms\uFF09
TINYF_MAX_RANGE_MM = 4000  # \u91CF\u7A0B\u4E0A\u9650\uFF08\u8D85\u51FA\u89C6\u4E3A\u65E0\u6548\uFF09

# ===================== \u4E0E K230 \u901A\u4FE1\u7684\u4E32\u53E3\uFF08UART1\uFF09=====================
PIN_UART_TX = 12         # ESP32 TX -> K230 RX
PIN_UART_RX = 13         # ESP32 RX <- K230 TX
UART_BAUDRATE = 115200

# ===================== \u6269\u5C55\u9884\u7559\u53E3 =====================
# \u539F VL53L0X XSHUT \u5F15\u811A\u5DF2\u91CA\u653E\uFF0C\u53EF\u4F5C\u6269\u5C55\u4F7F\u7528\uFF1A
#   GPIO21\u3001GPIO38 \u2014\u2014 \u7A7A\u95F2\uFF08\u9884\u7559\uFF1A\u6269\u5C55\u4F20\u611F\u5668/\u5907\u7528 IO\uFF09
# \u4E91\u53F0\u8235\u673A\u7531 K230 \u76F4\u63A5 PWM \u63A7\u5236\uFF08GPIO42/43\uFF09\uFF0C\u4E0D\u5360\u7528 ESP32 \u5F15\u811A

# ===================== \u7269\u7406\u53C2\u6570 =====================
# \u56DB\u9A71\u8F6E\u5F0F\u5C0F\u8F66\uFF0865mm \u6A61\u80F6\u8F6E\u80CE\uFF0C\u5E95\u76D8\u5BBD 148mm\uFF09
WHEEL_DIAMETER_MM = 65.0       # \u8F66\u8F6E\u76F4\u5F84\uFF08mm\uFF09\uFF0CTT \u5E95\u76D8\u6807\u914D 65mm \u6A61\u80F6\u8F6E
WHEEL_BASE_MM = 148.0          # \u5DE6\u53F3\u8F6E\u8DDD\uFF08mm\uFF09\uFF0C\u6309\u5E95\u76D8\u5B9E\u9645\u5BBD\u5EA6\u4FEE\u6539
# TT \u7F16\u7801\u5668\u7535\u673A\uFF0813\u7EBF\u91D1\u5C5E\u5355\u8F74\uFF09\uFF1A\u78C1\u73AF 13 \u7EBF \xD7 \u51CF\u901F\u6BD4 45 = \u6BCF\u5708 585 \u8109\u51B2\uFF08AB\u76F84\u500D\u9891\u540E 2340\uFF09
ENCODER_PPR = 13 * 45          # \u6BCF\u5708\u8109\u51B2\u6570\uFF08\u672A4\u500D\u9891\uFF09
PULSES_PER_REV = ENCODER_PPR * 4   # AB\u76F84\u500D\u9891\u540E\u6BCF\u5708\u8109\u51B2\u6570

# ===================== \u8FD0\u52A8\u53C2\u6570 =====================
# \u901F\u5EA6\u6362\u7B97\uFF1A\u5360\u7A7A\u6BD4 30% = \u9A71\u52A8\u677F\u901F\u5EA6\u503C 300\uFF08-1000~1000 \u91CF\u7A0B\uFF09
MOVE_SPEED_PCT = 30            # \u9ED8\u8BA4\u524D\u8FDB\u901F\u5EA6\u5360\u7A7A\u6BD4 (%)\uFF0C\u5BF9\u5E94\u9A71\u52A8\u677F\u901F\u5EA6 300
TURN_SPEED_PCT = 30            # \u9ED8\u8BA4\u8F6C\u5411\u901F\u5EA6\u5360\u7A7A\u6BD4 (%)\uFF0C\u5BF9\u5E94\u9A71\u52A8\u677F\u901F\u5EA6 300
MOVE_STEP_MM = 50              # \u6BCF\u6B21\u524D\u8FDB\u6B65\u8FDB\u8DDD\u79BB\uFF08mm\uFF09\uFF0C\u89C6\u89C9\u4F3A\u670D\u7528
TURN_DEADZONE_DEG = 3.0        # \u8F6C\u5411\u6B7B\u533A\uFF08\u5EA6\uFF09\uFF0C\u5C0F\u4E8E\u6B64\u503C\u4E0D\u8F6C
OBSTACLE_THRESHOLD_MM = 150    # \u907F\u969C\u8DDD\u79BB\u9608\u503C\uFF08mm\uFF09

USE_TINYF = False    # \u5B9E\u88C5\u5E76\u5B8C\u6210\u906E\u6321\u6D4B\u8BD5\u540E\u624D\u542F\u7528
LINK_MS = 850
STALL_MS = 850
ACTION_MS = 4500
POSE_MS = 100
`,"\u8F6F\u4EF6/\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801/imu.py":`# imu.py \u2014 \u4E9A\u535A 9 \u8F74\u65E0\u6C14\u538B\u8BA1\u9AD8\u7CBE\u5EA6 IMU\uFF08YB-MRA02\uFF09\u59FF\u6001\u8BFB\u53D6
# I2C \u5730\u5740 0x23\uFF0C\u65F6\u949F 100kHz\uFF0C\u677F\u8F7D\u59FF\u6001\u878D\u5408\u76F4\u63A5\u8F93\u51FA\u6B27\u62C9\u89D2\uFF08float\uFF0C\u5C0F\u7AEF\uFF0C\u5F27\u5EA6\uFF09
# \u65E0\u9700\u8F6F\u4EF6\u9640\u87BA\u79EF\u5206\u4E0E\u5F00\u673A\u9759\u6B62\u6821\u51C6\uFF0C\u822A\u5411\u6F02\u79FB\u8FDC\u5C0F\u4E8E MPU6050 \u8F6F\u4EF6\u79EF\u5206\u65B9\u6848
# \u63A5\u53E3\u4E0E\u65E7 MPU6050 \u9A71\u52A8\u4FDD\u6301\u517C\u5BB9\uFF1Aheading \u5C5E\u6027 / update_heading() / reset_heading()

import math
import struct
from machine import I2C, Pin
import config


class YbImu:
    """9 \u8F74 IMU \u59FF\u6001\u4F20\u611F\u5668\uFF08I2C 0x23\uFF09\u3002"""

    def __init__(self, i2c: I2C, addr=config.IMU_I2C_ADDR):
        self._i2c = i2c
        self._addr = addr
        self._offset = 0.0    # reset_heading() \u8BB0\u5F55\u7684\u539F\u59CB\u822A\u5411\u504F\u79FB
        self._last_raw = 0.0  # \u6700\u8FD1\u4E00\u6B21\u539F\u59CB\u822A\u5411\uFF08\u5EA6\uFF09
        self._heading = 0.0
        self._check_algo()

    # ---------- \u5185\u90E8\u8BFB\u53D6 ----------
    def _read_reg(self, reg, n):
        return self._i2c.readfrom_mem(self._addr, reg, n)

    def _check_algo(self):
        """\u68C0\u67E5\u7B97\u6CD5\u7C7B\u578B\u662F\u5426\u4E3A\u4E5D\u8F74\uFF089\uFF09\uFF0C\u4EC5\u63D0\u793A\u4E0D\u963B\u65AD\u3002"""
        try:
            algo = self._read_reg(config.IMU_ALGO_REG, 1)[0]
            if algo != 9:
                print(f'\u8B66\u544A: IMU \u7B97\u6CD5\u7C7B\u578B\u4E3A {algo}\uFF08\u975E9\u8F74\uFF09\uFF0C\u5EFA\u8BAE\u7528\u4E0A\u4F4D\u673A\u5207\u6362\u4E3A 9')
            else:
                print(f'IMU \u5C31\u7EEA\uFF089\u8F74\u7B97\u6CD5\uFF0C\u5730\u5740 {hex(self._addr)}\uFF09')
        except Exception as e:
            print(f'IMU \u7B97\u6CD5\u7C7B\u578B\u8BFB\u53D6\u5931\u8D25\uFF08\u4E3B\u5FAA\u73AF\u542F\u52A8\u524D\u8FD8\u5C06\u68C0\u67E5\u822A\u5411\uFF09: {e}')

    # ---------- \u6570\u636E\u8BFB\u53D6 ----------
    def read_euler(self):
        """\u8BFB\u53D6\u6B27\u62C9\u89D2\uFF0C\u8FD4\u56DE (roll, pitch, yaw)\uFF0C\u5355\u4F4D\uFF1A\u5EA6\u3002"""
        roll = struct.unpack('<f', self._read_reg(config.IMU_EULER_ROLL_REG, 4))[0]
        pitch = struct.unpack('<f', self._read_reg(config.IMU_EULER_PITCH_REG, 4))[0]
        yaw = struct.unpack('<f', self._read_reg(config.IMU_EULER_YAW_REG, 4))[0]
        return (math.degrees(roll), math.degrees(pitch), math.degrees(yaw))

    def update_heading(self):
        """\u8BFB\u53D6 YAW \u5E76\u66F4\u65B0\u822A\u5411\u89D2\uFF08\u5EA6\uFF0C\u5F52\u4E00\u5316\u5230 -180~180\uFF09\u3002"""
        roll, pitch, yaw = self.read_euler()
        raw = (yaw * config.IMU_YAW_SIGN + 180.0) % 360.0 - 180.0
        if not -180 <= raw <= 180:
            raise ValueError('IMU_INVALID')
        self._last_raw = raw
        self._heading = (raw - self._offset + 180.0) % 360.0 - 180.0
        return self._heading

    @property
    def heading(self):
        return self._heading

    def reset_heading(self):
        """\u4EE5\u5F53\u524D\u671D\u5411\u4E3A 0\xB0\uFF08\u6D88\u9664\u5B89\u88C5/\u5F00\u673A\u5E26\u6765\u7684\u521D\u59CB\u89D2\uFF09\u3002"""
        self._offset = self._last_raw
        self._heading = 0.0


# ---- \u5355\u5143\u6D4B\u8BD5\uFF1A\u65CB\u8F6C\u5C0F\u8F66\uFF0C\u4E32\u53E3\u89C2\u5BDF\u822A\u5411\u89D2\u53D8\u5316 ----
# \u9A8C\u8BC1\u65B9\u6CD5\uFF1A\u5C0F\u8F66\u5411\u53F3\uFF08\u987A\u65F6\u9488\uFF09\u65CB\u8F6C\u65F6\u822A\u5411\u5E94\u589E\u5927\uFF1B\u82E5\u51CF\u5C0F\uFF0C\u628A config.IMU_YAW_SIGN \u6539\u4E3A -1.0
if __name__ == '__main__':
    import time
    i2c = I2C(0, scl=Pin(config.PIN_I2C_SCL), sda=Pin(config.PIN_I2C_SDA), freq=config.I2C_FREQ)
    print('I2C \u8BBE\u5907:', [hex(a) for a in i2c.scan()])
    imu = YbImu(i2c)
    imu.update_heading()
    imu.reset_heading()
    print('\u65CB\u8F6C\u5C0F\u8F66\u89C2\u5BDF\u822A\u5411\uFF08\u53F3\u8F6C\u5E94\u589E\u5927\uFF09\uFF1A')
    while True:
        h = imu.update_heading()
        roll, pitch, yaw = imu.read_euler()
        print(f'heading={h:.1f}  raw_yaw={yaw:.1f}  roll={roll:.1f}  pitch={pitch:.1f}')
        time.sleep_ms(100)
`,"\u8F6F\u4EF6/\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801/main.py":`import time
from machine import I2C, Pin
import config
from motor import DualMotor
from motion import MotionController
from uart_protocol import Protocol


def run():
    bus = I2C(0, scl=Pin(config.PIN_I2C_SCL), sda=Pin(config.PIN_I2C_SDA),
              freq=config.I2C_FREQ)
    motor = DualMotor(bus)
    proto = None
    try:
        motor.stop()
        devices = bus.scan()
        print('I2C', devices)
        if config.IMU_I2C_ADDR not in devices or config.MOTOR_I2C_ADDR not in devices:
            raise OSError('CHECK_IMU_AND_MOTOR')
        motion = MotionController(bus)
        motion.motors.configure()
        proto = Protocol(motion)
        proto.send('READY,2')
        while True:
            proto.poll()
            time.sleep_ms(5)
    finally:
        for _ in range(3):
            try:
                motor.stop()
                break
            except OSError:
                time.sleep_ms(10)
        if proto:
            proto.send('ERR,HALT')


run()
`,"\u8F6F\u4EF6/\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801/motion.py":`# motion.py \u2014 \u9AD8\u5C42\u8FD0\u52A8\u63A7\u5236
# \u63D0\u4F9B\uFF1A\u524D\u8FDB\u6307\u5B9A\u8DDD\u79BB\u3001\u8F6C\u5411\u6307\u5B9A\u89D2\u5EA6\u3001\u822A\u8FF9\u63A8\u7B97\u3001\u907F\u969C
# \u975E\u963B\u585E\u8BBE\u8BA1\uFF1Aupdate() \u5728\u4E3B\u5FAA\u73AF\u5468\u671F\u8C03\u7528\uFF0Cmove_distance/turn_angle \u5206\u6B65\u6267\u884C
# \u822A\u5411\u6765\u6E90\uFF1A9 \u8F74 IMU \u677F\u8F7D\u878D\u5408\u8F93\u51FA\u7684 YAW\uFF08\u65E0\u9700\u8F6F\u4EF6\u79EF\u5206\uFF0C\u6F02\u79FB\u5C0F\uFF09

import math
import time
import config
from motor import DualMotor
from imu import YbImu
from tinyf import TinyF

PULSES_PER_MM = config.PULSES_PER_REV / (math.pi * config.WHEEL_DIAMETER_MM)


class MotionController:
    def __init__(self, i2c):
        self.motors = DualMotor(i2c)
        self.imu = YbImu(i2c)
        self.ranging = TinyF() if config.USE_TINYF else None
        # \u822A\u8FF9\u63A8\u7B97
        self.motors.stop()
        self.motors.update()
        self.imu.update_heading()
        self.imu.reset_heading()
        self.x = 0.0
        self.y = 0.0
        self._last_enc_l = self.motors.enc_l.count
        self._last_enc_r = self.motors.enc_r.count
        # \u8FD0\u52A8\u72B6\u6001
        self._state = 'idle'   # idle / moving / turning
        self._target_dist_mm = 0.0
        self._target_angle = 0.0
        self._speed_pct = 0
        self._start_heading = 0.0
        self.obstacle = False

    # ---------- \u822A\u8FF9\u63A8\u7B97 ----------
    def update_odometry(self):
        cl = self.motors.enc_l.count
        cr = self.motors.enc_r.count
        dl = (cl - self._last_enc_l) / PULSES_PER_MM
        dr = (cr - self._last_enc_r) / PULSES_PER_MM
        self._last_enc_l = cl
        self._last_enc_r = cr
        d_center = (dl + dr) / 2.0
        # \u7528 IMU \u822A\u5411\u505A\u822A\u8FF9\u63A8\u7B97
        heading_rad = math.radians(self.imu.heading)
        self.x += d_center * math.cos(heading_rad)
        self.y -= d_center * math.sin(heading_rad)

    def get_pose(self):
        return self.x, self.y, self.imu.heading

    # ---------- \u8FD0\u52A8\u6307\u4EE4 ----------
    def move_distance(self, dist_mm, speed_pct=None):
        """\u524D\u8FDB dist_mm\uFF08\u8D1F=\u540E\u9000\uFF09\u3002\u975E\u963B\u585E\uFF0C\u9700\u5468\u671F\u8C03\u7528 update()\u3002"""
        if speed_pct is None:
            speed_pct = config.MOVE_SPEED_PCT
        self._begin()
        self._state = 'moving'
        self._target_dist_mm = dist_mm
        self._speed_pct = speed_pct
        self._start_heading = self.imu.heading
        self._start_enc_l = self.motors.enc_l.count
        self._start_enc_r = self.motors.enc_r.count

    def turn_angle(self, angle_deg, speed_pct=None):
        """\u539F\u5730\u8F6C\u5411 angle_deg\uFF08\u6B63=\u987A\u65F6\u9488\u53F3\u8F6C\uFF09\u3002\u975E\u963B\u585E\u3002"""
        if speed_pct is None:
            speed_pct = config.TURN_SPEED_PCT
        self._begin()
        self._state = 'turning'
        self._target_angle = angle_deg
        self._speed_pct = speed_pct
        self._start_heading = self.imu.heading

    def _begin(self):
        if self.is_busy():
            raise ValueError('BUSY')
        self.obstacle = False
        self.started = self.progress_ms = time.ticks_ms()
        self.progress = 0.0

    def _guard(self, distance):
        now = time.ticks_ms()
        if distance > self.progress + 1.0:
            self.progress, self.progress_ms = distance, now
        if time.ticks_diff(now, self.started) > config.ACTION_MS:
            self.stop()
            return 'TIMEOUT'
        if time.ticks_diff(now, self.progress_ms) > config.STALL_MS:
            self.stop()
            return 'STALL'

    def stop(self):
        self._state = 'idle'
        self.motors.stop()

    def is_busy(self):
        return self._state != 'idle'

    # ---------- \u5468\u671F\u66F4\u65B0 ----------
    def update(self):
        # IMU \u822A\u5411\u66F4\u65B0
        self.imu.update_heading()
        # \u7535\u673A\u7F16\u7801\u5668\u8F6E\u8BE2\uFF08\u9A71\u52A8\u677F\u5185\u7F6E PID\uFF0C\u65E0\u9700\u8F6F\u4EF6\u8C03\u901F\uFF09
        self.motors.update()
        # \u822A\u8FF9\u63A8\u7B97
        self.update_odometry()

        if self._state == 'moving':
            # \u907F\u969C\u68C0\u6D4B\uFF08TinyF \u5355\u6A21\u5757\uFF0C\u8F66\u5934\u4E2D\u592E\uFF09
            if self._target_dist_mm > 0 and self.ranging:
                self._check_obstacle()
            if self.obstacle:
                self.stop()
                return 'OBSTACLE'
            # \u8BA1\u7B97\u5DF2\u8D70\u8DDD\u79BB
            cl = self.motors.enc_l.count
            cr = self.motors.enc_r.count
            dl = (cl - self._start_enc_l) / PULSES_PER_MM
            dr = (cr - self._start_enc_r) / PULSES_PER_MM
            traveled = (dl + dr) / 2.0
            progress = traveled if self._target_dist_mm > 0 else -traveled
            if progress >= abs(self._target_dist_mm):
                self.stop()
                return
            # \u822A\u5411\u4FDD\u6301\uFF1A\u7528 IMU \u4E0E\u8D77\u59CB\u822A\u5411\u504F\u5DEE\u505A\u5DEE\u901F\u4FEE\u6B63
            fault = self._guard(progress)
            if fault:
                return fault
            heading_err = self._imu_norm_angle(self.imu.heading - self._start_heading)
            corr = heading_err * 2.0  # \u4FEE\u6B63\u7CFB\u6570
            s = self._speed_pct if self._target_dist_mm > 0 else -self._speed_pct
            self.motors.set_speeds(s - corr, s + corr)

        elif self._state == 'turning':
            # IMU \u822A\u5411\u95ED\u73AF\u8F6C\u5411
            err = self._imu_norm_angle(
                (self._start_heading + self._target_angle) - self.imu.heading)
            if abs(err) < config.TURN_DEADZONE_DEG:
                self.stop()
                return
            # \u5DEE\u901F\uFF1A\u53F3\u8F6C\uFF08\u6B63\uFF09\u65F6\u5DE6\u8F6E\u6B63\u3001\u53F3\u8F6E\u8D1F
            fault = self._guard(abs(self._target_angle)-abs(err))
            if fault:
                return fault
            direction = 1.0 if err > 0 else -1.0
            speed = min(self._speed_pct, max(10, abs(err) * 1.5))
            self.motors.set_speeds(direction * speed, -direction * speed)

    def _check_obstacle(self):
        d = self.ranging.read_range()
        if 0 < d < config.OBSTACLE_THRESHOLD_MM:
            self.obstacle = True
        else:
            self.obstacle = False

    @staticmethod
    def _imu_norm_angle(a):
        while a > 180:
            a -= 360
        while a < -180:
            a += 360
        return a
`,"\u8F6F\u4EF6/\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801/motor.py":`# motor.py \u2014 \u56DB\u8DEF\u667A\u80FD\u7535\u673A\u9A71\u52A8\u6A21\u5757\u901A\u4FE1\uFF08I2C \u7248\uFF09
# \u9A71\u52A8\u677F\uFF1AAT8236\xD74 + MCU \u534F\u5904\u7406\u5668\uFF0CI2C \u5730\u5740 0x26\uFF0C\u5185\u7F6E PID \u4E0E\u7F16\u7801\u5668\u8BFB\u53D6
# \u901A\u9053\u6620\u5C04\uFF1AM1=\u5DE6\u524D, M2=\u5DE6\u540E, M3=\u53F3\u524D, M4=\u53F3\u540E
#
# \u5BC4\u5B58\u5668\u534F\u8BAE\uFF08\u5B98\u65B9 IIC\u901A\u4FE1\u534F\u8BAE.xlsx\uFF0C\u7AEF\u5E8F\u4E0E\u5B98\u65B9 ESP32 C \u4F8B\u7A0B\u9010\u5B57\u8282\u4E00\u81F4\uFF09\uFF1A
#   0x01 \u7535\u673A\u7C7B\u578B(u8)   0x02 \u6B7B\u533A(u16 \u5927\u7AEF)  0x03 \u78C1\u73AF\u7EBF\u6570(u16 \u5927\u7AEF)
#   0x04 \u51CF\u901F\u6BD4(u16 \u5927\u7AEF)  0x05 \u8F6E\u5F84(float \u5C0F\u7AEF)
#   0x06 \u901F\u5EA6\u63A7\u5236(4\xD7int16 \u5927\u7AEF, -1000~1000)   0x07 PWM \u63A7\u5236(4\xD7int16 \u5927\u7AEF, -3600~3600)
#   0x20/0x21 = M1 \u7F16\u7801\u5668\u603B\u8109\u51B2 \u9AD816\u4F4D/\u4F4E16\u4F4D\uFF08\u5404 u16 \u5927\u7AEF\uFF0C\u62FC\u6210\u6709\u7B26\u53F7 32 \u4F4D\uFF09
#   0x22/0x23 = M2    0x24/0x25 = M3    0x26/0x27 = M4
#
# \u7528\u6CD5\uFF1A
#   dm = DualMotor(i2c)
#   dm.configure()        # \u4E0A\u7535\u914D\u7F6E\u7535\u673A\u53C2\u6570\uFF08\u53EA\u9700\u6267\u884C\u4E00\u6B21\uFF0C\u9A71\u52A8\u677F\u65AD\u7535\u4FDD\u5B58\uFF09
#   dm.set_speeds(50, 50) # \u5DE6\u53F3\u4FA7\u901F\u5EA6 -100~100\uFF0C\u540C\u4FA7\u524D\u540E\u8F6E\u540C\u901F

import struct
import time
from machine import I2C
import config

# \u5BC4\u5B58\u5668\u5730\u5740
REG_MOTOR_TYPE = 0x01
REG_DEADZONE = 0x02
REG_PULSE_LINES = 0x03
REG_GEAR_RATIO = 0x04
REG_WHEEL_DIA = 0x05
REG_SPEED = 0x06
REG_PWM = 0x07
REG_ENC_TOTAL_HIGH = (0x20, 0x22, 0x24, 0x26)  # M1~M4 \u603B\u8109\u51B2\u9AD816\u4F4D\u5BC4\u5B58\u5668
REG_ENC_TOTAL_LOW = (0x21, 0x23, 0x25, 0x27)  # M1~M4 \u603B\u8109\u51B2\u4F4E16\u4F4D\u5BC4\u5B58\u5668


class MotorDriver:
    """\u56DB\u8DEF\u667A\u80FD\u7535\u673A\u9A71\u52A8\u677F I2C \u901A\u4FE1\u5C01\u88C5\u3002"""

    def __init__(self, i2c: I2C, addr=config.MOTOR_I2C_ADDR):
        self._i2c = i2c
        self._addr = addr
        # \u7F16\u7801\u5668\u603B\u8109\u51B2\u7F13\u5B58\uFF08M1=\u5DE6\u524D, M2=\u5DE6\u540E, M3=\u53F3\u524D, M4=\u53F3\u540E\uFF09
        self.enc = [0, 0, 0, 0]

    # ---------- \u5E95\u5C42\u8BFB\u5199 ----------
    def _write_reg(self, reg, data):
        self._i2c.writeto_mem(self._addr, reg, bytes(data))

    def _read_reg(self, reg, n):
        return self._i2c.readfrom_mem(self._addr, reg, n)

    # ---------- \u914D\u7F6E ----------
    def _safe_write(self, reg, data, retries=3):
        """\u5199\u5BC4\u5B58\u5668\uFF0C\u5931\u8D25\u91CD\u8BD5\uFF1B\u5168\u90E8\u5931\u8D25\u8FD4\u56DE False \u4F46\u4E0D\u629B\u5F02\u5E38\u3002"""
        for _ in range(retries):
            try:
                self._write_reg(reg, data)
                return True
            except OSError:
                time.sleep_ms(20)
        return False

    def configure(self):
        """\u4E0A\u7535\u5199\u5165\u7535\u673A\u53C2\u6570\uFF08\u9A71\u52A8\u677F\u65AD\u7535\u4FDD\u5B58\uFF0C\u91CD\u590D\u5199\u5165\u65E0\u5BB3\uFF09\u3002
        \u5199\u5165\u5931\u8D25\u65F6\u7981\u6B62\u81EA\u52A8\u53D1\u8F66\u3002"""
        ok = True
        ok &= self._safe_write(REG_MOTOR_TYPE, [config.MOTOR_TYPE])
        time.sleep_ms(20)
        dz = config.MOTOR_DEADZONE & 0xFFFF
        ok &= self._safe_write(REG_DEADZONE, [(dz >> 8) & 0xFF, dz & 0xFF])
        time.sleep_ms(20)
        pl = config.MOTOR_PHASE_LINES & 0xFFFF
        ok &= self._safe_write(REG_PULSE_LINES, [(pl >> 8) & 0xFF, pl & 0xFF])
        time.sleep_ms(20)
        gr = config.MOTOR_GEAR_RATIO & 0xFFFF
        ok &= self._safe_write(REG_GEAR_RATIO, [(gr >> 8) & 0xFF, gr & 0xFF])
        time.sleep_ms(20)
        ok &= self._safe_write(REG_WHEEL_DIA, list(struct.pack('<f', config.MOTOR_WHEEL_DIAMETER)))
        time.sleep_ms(20)
        if ok:
            print('\u7535\u673A\u9A71\u52A8\u53C2\u6570\u5DF2\u5199\u5165(I2C)')
        else:
            raise OSError('MOTOR_CONFIG')

    # ---------- \u63A7\u5236 ----------
    def set_speeds(self, m1, m2, m3, m4):
        """\u8BBE\u7F6E 4 \u4E2A\u7535\u673A\u901F\u5EA6\uFF08-1000~1000\uFF0C\u9A71\u52A8\u677F\u5185\u7F6E PID\uFF09\u3002"""
        self._write_reg(REG_SPEED, list(struct.pack('>hhhh', int(m1), int(m2), int(m3), int(m4))))

    def set_pwm(self, m1, m2, m3, m4):
        """\u76F4\u63A5\u8BBE\u7F6E PWM\uFF08-3600~3600\uFF09\uFF0C\u65E0 PID\u3002"""
        self._write_reg(REG_PWM, list(struct.pack('>hhhh', int(m1), int(m2), int(m3), int(m4))))

    def stop(self):
        self.set_speeds(0, 0, 0, 0)

    # ---------- \u7F16\u7801\u5668 ----------
    def _read_total(self, idx):
        """\u8BFB 32 \u4F4D\u7F16\u7801\u5668\u603B\u8109\u51B2\uFF08\u6709\u7B26\u53F7\uFF09\u3002
        \u9632\u8FDB\u4F4D\u8DF3\u53D8\uFF1A\u603B\u8109\u51B2\u62C6\u9AD8/\u4F4E\u4E24\u4E2A 16 \u4F4D\u5BC4\u5B58\u5668\uFF0C\u8BFB\u53D6\u95F4\u9699\u53EF\u80FD\u8FDB\u4F4D\u2014\u2014
        \u5148\u8BFB\u9AD8\u3001\u518D\u8BFB\u4F4E\u3001\u590D\u8BFB\u9AD8\uFF0C\u82E5\u9AD8\u53D8\u5316\u5219\u7528\u65B0\u9AD8\u4F4E\u91CD\u8BFB\u4F4E\u4F4D\u3002"""
        high_reg = REG_ENC_TOTAL_HIGH[idx]
        low_reg = REG_ENC_TOTAL_LOW[idx]
        h1 = int.from_bytes(self._read_reg(high_reg, 2), 'big')
        lo = int.from_bytes(self._read_reg(low_reg, 2), 'big')
        h2 = int.from_bytes(self._read_reg(high_reg, 2), 'big')
        if h1 != h2:
            lo = int.from_bytes(self._read_reg(low_reg, 2), 'big')
            h1 = h2
        v = (h1 << 16) | lo
        if v >= 0x80000000:
            v -= 0x100000000
        return v

    def poll_encoders(self):
        """\u66F4\u65B0\u7F16\u7801\u5668\u603B\u8109\u51B2\u7F13\u5B58\uFF08\u53EA\u8BFB\u524D\u8F6E M1/M3\uFF0Cmotion \u822A\u8FF9\u63A8\u7B97\u4EC5\u7528\u524D\u8F6E\uFF09\u3002"""
        self.enc[0] = self._read_total(0)  # M1 \u5DE6\u524D
        self.enc[2] = self._read_total(2)  # M3 \u53F3\u524D
        return self.enc


class DualMotor:
    """\u56DB\u9A71\u5C01\u88C5\uFF0C\u5BF9\u5916\u63A5\u53E3 set_speeds(left_pct, right_pct)\u3002
    \u540C\u4FA7\u524D\u540E\u8F6E\u63A5\u6536\u76F8\u540C\u901F\u5EA6\u6307\u4EE4\uFF1B\u7F16\u7801\u5668\u53D6\u5DE6\u524D(M1)\u3001\u53F3\u524D(M3)\u3002"""

    def __init__(self, i2c: I2C):
        self.driver = MotorDriver(i2c)
        # \u65B9\u5411\u7B26\u53F7\uFF1A\u82E5\u5B9E\u6D4B\u7535\u673A\u8F6C\u5411\u76F8\u53CD\uFF0C\u5C06\u5BF9\u5E94\u4FA7\u6539\u4E3A -1
        self._left_sign = 1
        self._right_sign = 1

    def configure(self):
        self.driver.configure()

    def set_speeds(self, left_pct, right_pct):
        """\u8BBE\u7F6E\u5DE6\u53F3\u4FA7\u901F\u5EA6\u5360\u7A7A\u6BD4 -100~100\uFF08\u8D1F=\u53CD\u8F6C\uFF09\u3002"""
        # \u767E\u5206\u6BD4 -> \u9A71\u52A8\u901F\u5EA6(-1000~1000)
        left_pct = max(-100, min(100, left_pct))
        right_pct = max(-100, min(100, right_pct))
        left = int(left_pct / 100.0 * config.MOTOR_SPEED_MAX) * self._left_sign
        right = int(right_pct / 100.0 * config.MOTOR_SPEED_MAX) * self._right_sign
        self.driver.set_speeds(left, left, right, right)

    def stop(self):
        self.driver.stop()

    def update(self):
        """\u5468\u671F\u8C03\u7528\uFF1A\u8F6E\u8BE2\u7F16\u7801\u5668\uFF08\u9A71\u52A8\u677F\u5185\u7F6E PID\uFF0C\u65E0\u9700\u8F6F\u4EF6\u8C03\u901F\uFF09\u3002"""
        self.driver.poll_encoders()

    @property
    def enc_l(self):
        """\u5DE6\u524D\u7F16\u7801\u5668\u603B\u8109\u51B2\uFF08M1\uFF09\u3002"""
        return _EncoderProxy(self.driver, 0)

    @property
    def enc_r(self):
        """\u53F3\u524D\u7F16\u7801\u5668\u603B\u8109\u51B2\uFF08M3\uFF09\u3002"""
        return _EncoderProxy(self.driver, 2)


class _EncoderProxy:
    """\u7F16\u7801\u5668\u8BA1\u6570\u4EE3\u7406\uFF0C\u4F7F motion.py \u53EF\u901A\u8FC7 .count \u8BBF\u95EE\u3002"""

    def __init__(self, driver, index):
        self._driver = driver
        self._idx = index

    @property
    def count(self):
        return self._driver.enc[self._idx]


# ---- \u5355\u5143\u6D4B\u8BD5\uFF1AI2C \u63A7\u901F + \u56DB\u8F6E\u7F16\u7801\u5668\u589E\u91CF\u8BCA\u65AD ----
# \u2605 \u7F16\u7801\u5668\u8BFB\u6570\u662F"\u9A71\u52A8\u677F\u4E0A\u7535\u4EE5\u6765\u7684\u7D2F\u8BA1\u603B\u8109\u51B2"\uFF0C\u5305\u542B\u4E4B\u524D\u6D4B\u8BD5\u7684\u6B8B\u7559\uFF0C
#   \u6240\u4EE5\u5FC5\u987B\u770B"\u589E\u91CF"\uFF08\u540C\u4E00\u9636\u6BB5\u524D\u540E\u4E24\u6B21\u8BFB\u6570\u4E4B\u5DEE\uFF09\uFF0C\u4E0D\u80FD\u76F4\u63A5\u6BD4\u603B\u6570\uFF01
# \u6D41\u7A0B\uFF1A\u524D\u8FDB \u2192 \u5168\u901F\u5012\u9000 \u2192 \u539F\u5730\u53F3\u8F6C \u2192 \u539F\u5730\u5DE6\u8F6C\uFF0C\u6BCF\u6BB5 2 \u79D2\uFF0C\u6253\u5370\u56DB\u8F6E\u589E\u91CF
# \u8BCA\u65AD\u6807\u51C6\uFF1A
#   1. \u524D\u8FDB/\u5012\u9000\uFF08\u56DB\u8F6E\u540C\u6307\u4EE4\uFF09\uFF1AM1~M4 \u589E\u91CF\u5E94\u57FA\u672C\u76F8\u7B49\uFF08\u8BEF\u5DEE <10%\uFF09
#      \xB7 \u67D0\u8F6E\u6052\u4E3A\u5176\u4ED6\u8F6E\u7684\u7EA6 1/2 \u2192 \u8BE5\u8F6E\u7F16\u7801\u5668\u7F3A\u4E00\u76F8\uFF08A/B \u7EBF\u4E00\u6839\u63A5\u89E6\u4E0D\u826F\uFF09
#      \xB7 \u67D0\u8F6E\u5012\u9000\u589E\u91CF\u8FDC\u5C0F\u4E8E\u81EA\u5DF1\u524D\u8FDB\u7684\u589E\u91CF \u2192 \u8BE5\u8F6E\u7535\u673A\u53CD\u8F6C\u4E4F\u529B
#   2. \u539F\u5730\u8F6C\u5411\uFF1A\u5404\u8F6E\u589E\u91CF\u7EDD\u5BF9\u503C\u5E94 \u2248 \u524D\u8FDB\u589E\u91CF\uFF08\u539F\u5730\u8F6C\u65F6\u5DE6\u53F3\u8F6E\u901F\u76F8\u540C\uFF09
#      \xB7 \u5DE6\u8F6C/\u53F3\u8F6C\u5BF9\u7167\uFF1A\u5F02\u5E38\u8DDF\u7740"\u53CD\u8F6C\u7684\u90A3\u4E00\u4FA7"\u8D70 \u2192 \u7535\u673A\u53CD\u8F6C\u4E4F\u529B
#                       \u59CB\u7EC8\u56FA\u5B9A\u5728\u540C\u4E00\u4FA7 \u2192 \u8BE5\u4FA7\u7F16\u7801\u5668\u95EE\u9898
if __name__ == '__main__':
    from machine import Pin
    i2c = I2C(0, scl=Pin(config.PIN_I2C_SCL), sda=Pin(config.PIN_I2C_SDA), freq=config.I2C_FREQ)
    print('I2C \u8BBE\u5907:', [hex(a) for a in i2c.scan()])  # \u5E94\u542B 0x23(IMU) \u4E0E 0x26(\u9A71\u52A8\u677F)
    dm = DualMotor(i2c)
    print('\u914D\u7F6E\u7535\u673A\u53C2\u6570...')
    dm.configure()

    def read_all():
        """\u8BFB M1~M4 \u56DB\u8F6E\u7F16\u7801\u5668\u603B\u8109\u51B2\uFF1AM1=\u5DE6\u524D M2=\u5DE6\u540E M3=\u53F3\u524D M4=\u53F3\u540E"""
        return [dm.driver._read_total(i) for i in range(4)]

    def phase(name, left, right, e0):
        """\u6267\u884C 2 \u79D2\u52A8\u4F5C\u540E\u505C\u8F66\uFF0C\u6253\u5370\u56DB\u8F6E\u7F16\u7801\u5668\u589E\u91CF\uFF0C\u8FD4\u56DE\u65B0\u7684\u603B\u8109\u51B2\u5217\u8868\u3002"""
        print(name)
        dm.set_speeds(left, right)
        time.sleep(2)
        dm.stop()
        time.sleep_ms(200)   # \u7B49\u8F66\u8F6E\u5B8C\u5168\u505C\u7A33\u518D\u8BFB\u6570\uFF0C\u907F\u514D\u51CF\u901F\u5C3E\u6570\u5E72\u6270\u589E\u91CF
        e1 = read_all()
        print(f'  M1\u5DE6\u524D={e1[0] - e0[0]}  M2\u5DE6\u540E={e1[1] - e0[1]}'
              f'  M3\u53F3\u524D={e1[2] - e0[2]}  M4\u53F3\u540E={e1[3] - e0[3]}')
        return e1

    e = read_all()
    print('\u8D77\u59CB\u603B\u8109\u51B2 M1~M4 =', e, '\uFF08\u542B\u5386\u53F2\u6B8B\u7559\uFF0C\u4E0B\u9762\u770B\u589E\u91CF\uFF09')
    e = phase('\u524D\u8FDB 2 \u79D2 (L=30, R=30)   # 30% = \u9A71\u52A8\u677F\u901F\u5EA6 300', 30, 30, e)
    e = phase('\u5168\u901F\u5012\u9000 2 \u79D2 (L=-30, R=-30)  \u2190 \u5224\u522B\u7F16\u7801\u5668/\u7535\u673A\u53CD\u8F6C', -30, -30, e)
    e = phase('\u539F\u5730\u53F3\u8F6C 2 \u79D2 (L=-30, R=30)   \u2190 \u4E0A\u6B21\u5F02\u5E38\u9879', -30, 30, e)
    e = phase('\u539F\u5730\u5DE6\u8F6C 2 \u79D2 (L=30, R=-30)   \u2190 \u5BF9\u7167\u7EC4', 30, -30, e)
    print('\u6D4B\u8BD5\u5B8C\u6210')
`,"\u8F6F\u4EF6/\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801/tinyf.py":`# tinyf.py \u2014 TinyF \u6FC0\u5149\u6D4B\u8DDD\u6A21\u5757\u9A71\u52A8\uFF08UART2\uFF09
# \u4E9A\u535A TinyF\uFF08\u4E0E\u5FAE\u96EA TOF MINIF \u540C\u6B3E\uFF09\uFF1A115200 8N1\uFF0CASCII \u5E27\u4E3B\u52A8\u8F93\u51FA\uFF0C\u7EA6 30Hz
# \u5E27\u683C\u5F0F\uFF1A"\u8DDD\u79BB, \u72B6\u6001\\n"\uFF08\u5E27\u5934\u7A7A\u683C0x20\uFF0C\u8DDD\u79BB\u4E3Amm\u5341\u8FDB\u5236ASCII\uFF0C\u5206\u9694", "\uFF0C\u72B6\u60010=\u6709\u6548\uFF09
# \u6A21\u5757\u5F15\u811A\uFF1A1=VDD 5V, 2=RX, 3=TX, 4=GND\uFF085/6 \u811A\u60AC\u7A7A\uFF09
# \u5B89\u88C5\u4F4D\u7F6E\uFF1A\u8F66\u5934\u4E2D\u592E\uFF0C\u68C0\u6D4B\u524D\u65B9\u969C\u788D\u7269\uFF08\u6321\u677F/\u5BF9\u65B9\u8F66\u8F86\uFF09

import time
from machine import UART, Pin
import config


class TinyF:
    """TinyF \u6FC0\u5149\u6D4B\u8DDD\uFF08\u5355\u6A21\u5757\uFF0C\u8F66\u5934\u4E2D\u592E\uFF09\u3002"""

    def __init__(self, uart_id=2):
        self._uart = UART(uart_id, baudrate=config.TINYF_BAUDRATE,
                          tx=Pin(config.PIN_TINYF_TX), rx=Pin(config.PIN_TINYF_RX))
        self._buf = ''
        self._dist = -1        # \u6700\u65B0\u6709\u6548\u8DDD\u79BB\uFF08mm\uFF09
        self._last_ms = 0      # \u6700\u65B0\u6709\u6548\u5E27\u65F6\u95F4\u6233

    def _parse(self, line):
        """\u89E3\u6790\u4E00\u884C ASCII \u5E27\uFF0C\u5982 ' 327, 0'\u3002"""
        line = line.strip()
        if not line:
            return
        try:
            parts = line.split(',')
            dist = int(parts[0].strip())
            status = int(parts[1].strip()) if len(parts) > 1 else 0
        except (ValueError, IndexError):
            return
        if status != 0:
            return  # \u72B6\u6001\u975E 0\uFF1A\u672C\u6B21\u6D4B\u91CF\u65E0\u6548
        if dist < 0 or dist > config.TINYF_MAX_RANGE_MM:
            return  # \u8D85\u51FA\u91CF\u7A0B
        self._dist = dist
        self._last_ms = time.ticks_ms()

    def poll(self):
        """\u975E\u963B\u585E\u89E3\u6790\u4E32\u53E3\u7F13\u51B2\u533A\uFF0C\u591A\u5E27\u53EA\u7559\u6700\u65B0\u3002\u8FD4\u56DE\u7F13\u5B58\u7684\u6700\u65B0\u8DDD\u79BB\uFF08\u65E0\u5219 -1\uFF09\u3002"""
        if self._uart.any():
            data = self._uart.read()
            if data:
                self._buf += data.decode('ascii')
                if len(self._buf) > 1024:
                    self._buf = ''
                while '\\n' in self._buf:
                    line, self._buf = self._buf.split('\\n', 1)
                    self._parse(line)
        return self._dist

    def read_range(self):
        """\u8FD4\u56DE\u6700\u65B0\u6709\u6548\u8DDD\u79BB\uFF08mm\uFF09\uFF1B\u65E0\u6709\u6548\u6570\u636E\u6216\u6570\u636E\u8FC7\u671F\u8FD4\u56DE -1\u3002
        -1 \u5728\u907F\u969C\u903B\u8F91\u4E2D\u89C6\u4E3A\u300C\u65E0\u969C\u788D\u300D\uFF0C\u4E0D\u4F1A\u8BEF\u505C\u3002"""
        self.poll()
        if self._dist < 0:
            return -1
        if time.ticks_diff(time.ticks_ms(), self._last_ms) > config.TINYF_TIMEOUT_MS:
            return -1
        return self._dist


# ---- \u5355\u5143\u6D4B\u8BD5\uFF1A\u4E32\u53E3\u6253\u5370\u524D\u65B9\u8DDD\u79BB\uFF0C\u7528\u624B\u906E\u6321\u6D4B\u8BD5 ----
if __name__ == '__main__':
    tf = TinyF()
    print('TinyF \u6D4B\u8DDD\u6D4B\u8BD5\uFF08\u906E\u6321\u89C2\u5BDF\u6570\u503C\u53D8\u5316\uFF09\uFF1A')
    while True:
        d = tf.read_range()
        print(f'dist={d}mm')
        time.sleep_ms(200)
`,"\u8F6F\u4EF6/\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801/uart_protocol.py":`"""Motion protocol v2. One outstanding action. STOP always preempts."""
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
        self.uart.write((line+'\\n').encode())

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
                while '\\n' in self.buf:
                    line, self.buf = self.buf.split('\\n',1)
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
`,"lab/bridge.py":`"""Adapter for trusted, local project sources. No board I/O or firmware main loops."""
import base64
import builtins
import hashlib
import random
from pathlib import Path
from types import ModuleType, SimpleNamespace as NS

ROOT = Path(__file__).resolve().parents[1]
O, K, E = [ROOT/'\u8F6F\u4EF6'/s for s in ('\u9999\u6A59\u6D3E\u96F7\u8FBE\u8282\u70B9','K230\u7AEF\u4EE3\u7801\u4E09\u82AF\u7248','\u65E0\u8235\u673A\u7248/ESP32-S3\u7AEF\u4EE3\u7801')]
MODEL = ROOT/'\u6A21\u578B\u8BAD\u7EC3/yolov8\u8BAD\u7EC3/runs/detect/runs/v4_r2/weights/best.onnx'

def fingerprint():
    digest = hashlib.sha256()
    for folder in (O,K,E):
        for p in sorted(folder.glob('*.py')):
            digest.update(p.read_bytes())
    if MODEL.exists():
        digest.update(str(MODEL.stat().st_mtime_ns).encode())
    return digest.hexdigest()[:12]

def board(folder, names, **ports):
    # Each car and board has its own config and clock. Never register them globally.
    def get(name, *args, **kwargs):
        return ports[name] if name in ports else builtins.__import__(name,*args,**kwargs)
    for name in names.split():
        m = ports[name] = ModuleType(name)
        p = folder/(name+'.py')
        m.__file__ = str(p)
        m.__builtins__ = dict(vars(builtins),__import__=get)
        exec(compile(p.read_bytes(),str(p),'exec'),vars(m))
    return NS(**ports)

class Wire:
    def __init__(self, car, channel):
        self.car,self.channel,self.queue = car,channel,[]
    def write(self,data):
        c = self.car
        drop = (c.fault=='esp' and self.channel != 'OPI') or (
            c.fault=='hb' and self.channel=='OPI' and not data.startswith(b'HB'))
        drop = drop or c.rng.random()*100 < c.loss
        c.logs.append([self.channel,data.decode().strip(),drop])
        if not drop:
            self.peer.queue.append((c.ms+c.delay,data))
    def any(self):
        return bool(self.queue and self.queue[0][0] <= self.car.ms)
    def read(self):
        data = b''
        while self.any():
            data += self.queue.pop(0)[1]
        return data

class Motors:
    def __init__(self,_):
        self.enc_l,self.enc_r = NS(count=0),NS(count=0)
        self.stop()
    def set_speeds(self,l,r):
        self.speeds = [l,r]
    def stop(self):
        self.set_speeds(0,0)
    def update(self): pass

class Detector:
    def __init__(self,**kw): pass
    def config_preprocess(self): pass
    def run(self,x): return x

class Car:
    def __init__(self,i,spec):
        self.ms,self.logs,self.last_hb,self.seq = 2000,[],0,0
        self.rng = random.Random(spec['seed']+i)
        self.fault,self.loss,self.delay = '',0,0
        clock = NS(ticks_ms=lambda:self.ms,ticks_diff=lambda x,y:x-y)
        self.op,self.k,self.e = [Wire(self,n) for n in ('OPI','K230','ESP')]
        self.op.peer,self.k.peer,self.e.peer = self.op,self.e,self.k
        o = self.o = board(O,'config lidar_driver walls opponent goal digest_link main')
        o.config.GOAL_FIELD_POS = (1300 if i else -1300,0)
        self.tracker = o.walls.Tracker(initial_yaw=180*i)
        self.opp = o.opponent.OpponentDetector()
        imu = NS(heading=0,update_heading=lambda:None,reset_heading=lambda:None)
        esp = board(E,'config motion uart_protocol', time=clock,
                    machine=NS(UART=lambda *a,**k:self.e,Pin=int),
                    motor=NS(DualMotor=Motors),imu=NS(YbImu=lambda _:imu),tinyf=NS(TinyF=None))
        self.mm = esp.motion.PULSES_PER_MM
        self.motion = esp.motion.MotionController(None)
        self.protocol = esp.uart_protocol.Protocol(self.motion)
        libs = {'media.media':ModuleType('media'),'libs.Utils':ModuleType('utils'),
                'libs.PipeLine':NS(PipeLine=None,ScopedTiming=None),'libs.YOLO':NS(YOLOv8=Detector)}
        b = board(K,'config geometry radar_link uart_comm strategy vision_yolov8',
                  time=clock,machine=NS(UART=lambda *a,**k:self.k),**libs)
        cfg = b.config
        if i:
            cfg.MY_COLOR,cfg.GOAL_X = 'white',1300
        if spec['width']!=cfg.BLADE_MM:
            cfg.BLADE_MM = spec['width']
            cfg.SWEEP_MM = 154 if cfg.BLADE_MM==144 else 210
        if spec['H']:
            cfg.GROUND_H = spec['H']
        if spec.get('extra'):
            cfg.MATCH_MS = 60000
        b.radar_link.RadarLink._open_uart = lambda obj:setattr(obj,'uart',self.op)
        self.radar = b.radar_link.RadarLink()
        self.comm = b.uart_comm.UartComm()
        self.s = b.strategy.Strategy(self.comm,self.radar)
        v = self.vision = b.vision_yolov8.Vision.__new__(b.vision_yolov8.Vision)
        v.display_size = [640,480]
        v._init_detector()
        self.pieces = []
        self.model = None
        self.project = b.geometry.project

    def step(self,d):
        self.ms = d['ms']+2000
        self.fault,self.loss,self.delay = d['fault'],d['loss'],d['delay']
        o,r,c,m,s = self.o,self.radar,self.comm,self.motion,self.s
        m.imu.heading = d['imu']
        m.motors.enc_l.count,m.motors.enc_r.count = (round(x*self.mm) for x in d['enc'])
        self.protocol.poll()
        if self.ms-self.last_hb>=250:
            self.last_hb = self.ms
            self.op.write(b'HB,B\\n')
        if 'scan' in d:
            scan = [o.lidar_driver.ScanPoint(i,x,100) for i,x in enumerate(d['scan']) if 60<=x<=3500]
            w = o.walls.extract_walls(scan)
            now = self.ms/1000
            pose = self.tracker.update(w,now)
            objs = self.opp.update(scan,o.main.make_wall_mask(w))
            frame = (now,pose,o.goal.goal_in_car_frame(pose),objs)
            self.seq += 1
            self.op.write((o.digest_link.encode_frame(self.seq,frame,now)+'\\n').encode())
            det = d.get('boxes',[])
            if 'img' in d:
                if self.model is None:
                    self.model = Yolo(MODEL.read_bytes())
                det = self.model(d['img'])
            self.vision._cache_img_id = None
            self.pieces = self.vision.find_my_pieces(det)
        r.poll()
        c.poll()
        if s.state=='READY': s.start()
        s.run_once(self.pieces)
        logs,self.logs = self.logs,[]
        pose = r.pose_field()
        return dict(pwm=m.motors.speeds,state=s.state,reason=s.reason,pose=pose,odom=c.odom,
                    active=c.active,seq=r.seq,hb=r.alive,online=c.online(),objects=r.objects,
                    target=s.target,pre=getattr(s,'pre',None) if s.target else None,
                    logs=logs,votes=s.votes,attempts=s.attempts,
                    boxes=[[p['x'],p['y'],p['x']+p['w'],p['y']+p['h'],p['confidence'],p['type']] for p in self.pieces])

class Yolo:
    def __init__(self,raw):
        import onnxruntime as ort
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        self.net = ort.InferenceSession(raw,sess_options=opts,providers=['CPUExecutionProvider'])
        self.input = self.net.get_inputs()[0]
        if self.input.shape!=[1,3,320,320] or self.net.get_outputs()[0].shape!=[1,18,2100]:
            raise ValueError('\u9700\u8981 YOLOv8 320\xD7320 14 \u7C7B NCHW \u6A21\u578B')
    def __call__(self,s):
        import cv2
        import numpy as np
        rgb = cv2.imdecode(np.frombuffer(base64.b64decode(s),np.uint8),1)
        frame = np.full((320,320,3),114,np.uint8)
        frame[40:280] = cv2.resize(rgb,(320,240))[:,:,::-1]
        x = frame.transpose(2,0,1)[None].astype('float32')/255
        y = self.net.run(None,{self.input.name:x})[0][0].T
        y = y[y[:,4:].max(axis=1)>.45]
        if not len(y): return []
        boxes = y[:,:4]*2
        boxes[:,:2] -= boxes[:,2:]/2
        boxes[:,1] -= 80
        score = y[:,4:].max(axis=1)
        return [[max(0,float(a)),max(0,float(b)),min(640,float(a+w)),min(480,float(b+h)),
                 float(score[j]),int(y[j,4:].argmax())]
                for j in cv2.dnn.NMSBoxes(boxes.tolist(),score.tolist(),.45,.45)[:50]
                for a,b,w,h in [boxes[j]]]
`,"lab/policy.py":`"""Small expression language using Python syntax. No eval, imports, attributes or loops."""
import ast
import math
import operator as op

OPS = {ast.Add:op.add,ast.Sub:op.sub,ast.Mult:op.mul,ast.Div:op.truediv,
       ast.Mod:op.mod,ast.Lt:op.lt,ast.LtE:op.le,ast.Gt:op.gt,ast.GtE:op.ge,
       ast.Eq:op.eq,ast.NotEq:op.ne}
FUN = dict(abs=abs,min=min,max=max,round=round,len=len,atan2=math.atan2,
           hypot=math.hypot,degrees=math.degrees)

class Policy:
    def __init__(self,src):
        tree = ast.parse(src)
        if len(list(ast.walk(tree)))>600 or len(tree.body)!=1 or not isinstance(tree.body[0],ast.FunctionDef):
            raise ValueError('\u53EA\u652F\u6301\u5355\u4E2A decide(obs) \u51FD\u6570\uFF0C\u6700\u591A 600 \u4E2A\u8BED\u6CD5\u8282\u70B9')
        f = tree.body[0]
        if f.name!='decide' or len(f.args.args)!=1:
            raise ValueError('\u8BF7\u5B9A\u4E49 decide(obs)')
        self.arg,self.body = f.args.args[0].arg,f.body

    def __call__(self,obs):
        env = {self.arg:obs}
        def val(n):
            if isinstance(n,ast.Constant): return n.value
            if isinstance(n,ast.Name): return env[n.id]
            if isinstance(n,ast.Subscript): return val(n.value)[val(n.slice)]
            if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not): return not val(n.operand)
            if isinstance(n,ast.IfExp): return val(n.body if val(n.test) else n.orelse)
            if isinstance(n,ast.BoolOp):
                for node in n.values:
                    r = val(node)
                    if bool(r)==isinstance(n.op,ast.Or): break
                return r
            if isinstance(n,ast.Compare) and len(n.ops)==1:
                a,b = val(n.left),val(n.comparators[0])
                if type(a) in (int,float,str,bool,type(None)) and type(b) in (int,float,str,bool,type(None)):
                    return OPS[type(n.ops[0])](a,b)
            if isinstance(n,(ast.List,ast.Tuple)): return [number(val(x)) for x in n.elts]
            if isinstance(n,ast.BinOp):
                return number(OPS[type(n.op)](number(val(n.left)),number(val(n.right))))
            if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.USub): return -number(val(n.operand))
            if isinstance(n,ast.Call) and isinstance(n.func,ast.Name):
                if n.func.id=='len': return len(val(n.args[0]))
                return number(FUN[n.func.id](*(number(val(a)) for a in n.args)))
            raise ValueError('\u4E0D\u652F\u6301\u7684\u7B56\u7565\u8868\u8FBE\u5F0F '+type(n).__name__)
        def number(v):
            if type(v) in (float,int) and abs(v)<=1e10: return v
            raise ValueError('\u9700\u8981\u6709\u9650\u6570\u503C')
        def run(body):
            for n in body:
                if isinstance(n,ast.If):
                    r = run(n.body if val(n.test) else n.orelse)
                    if r is not None: return r
                elif isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name):
                    env[n.targets[0].id] = val(n.value)
                elif isinstance(n,ast.Return):
                    return val(n.value)
                else: raise ValueError('\u53EA\u652F\u6301\u8D4B\u503C\u3001\u6761\u4EF6\u548C\u8FD4\u56DE\u5DE6\u53F3\u8F6E\u767E\u5206\u6BD4')
        result = run(self.body)
        if not isinstance(result,list) or len(result)!=2: raise ValueError('\u9700\u8981\u8FD4\u56DE\u4E24\u4E2A\u8F6E\u901F')
        return list(map(number,result))
`,"lab/server.py":`import argparse
import json
import secrets
import traceback
import webbrowser
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from threading import Lock
from bridge import Car,Yolo,MODEL,ROOT,fingerprint,base64
from project_policy import Policy
from pathlib import Path

TOKEN = secrets.token_hex(24)
lock = Lock()
cars, policies, models = {},{},{}
sid = None

def route(url,d):
    global sid
    if url=='/status':
        return dict(hash=fingerprint(),onnx=MODEL.exists())
    if url=='/reset':
        sid = secrets.token_hex(8)
        cars.clear()
        policies.clear()
        for i,a in enumerate(d['teams']):
            if a['engine']=='project':
                cars[i] = Car(i,a)
                if a.get('model'):
                    data = a['model']
                    if models.get(i,(None,))[0]!=data:
                        models[i] = (data,Yolo(base64.b64decode(data)))
                    cars[i].model = models[i][1]
            if a.get('py'): policies[i] = Policy(a['py'])
        return dict(id=sid,hash=fingerprint())
    if url!='/tick' or sid!=d['id']: raise ValueError('\u4F1A\u8BDD\u5DF2\u5207\u6362\uFF0C\u8BF7\u590D\u4F4D\u672C\u9875')
    return [cars[i].step(a) if i in cars else dict(pwm=policies[i](a)) if i in policies and a is not None else None
            for i,a in enumerate(d['data'])]

`,"lab/project_policy.py":`"""Browser only. Interpret an explicit AST subset, never execute imported modules."""\r
from policy import ast, math, OPS, FUN, Policy as Single\r
\r
class Policy:\r
    def __init__(self,src):\r
        if isinstance(src,str):\r
            self.single=Single(src)\r
            return\r
        self.single=None\r
        self.functions={}\r
        self.alias={}\r
        self.state={}\r
        if 'main' not in src: raise ValueError('\u591A\u6587\u4EF6\u5165\u53E3\u9700\u8981 main.py')\r
        for mod,text in src.items():\r
            tree=ast.parse(text,filename=mod+'.py')\r
            if sum(1 for _ in ast.walk(tree))>1500: raise ValueError(mod+'.py \u8FC7\u4E8E\u590D\u6742')\r
            names=self.alias[mod]={}\r
            for f in tree.body:\r
                if isinstance(f,ast.ImportFrom) and not f.level and f.module in (*src,'robot','math'):\r
                    for a in f.names:\r
                        if a.name=='*': raise ValueError('\u8BF7\u660E\u786E\u5BFC\u5165\u51FD\u6570\u540D')\r
                        names[a.asname or a.name]=(f.module,a.name)\r
                elif isinstance(f,ast.FunctionDef) and not (f.decorator_list or f.args.defaults or f.args.vararg or f.args.kwarg or f.args.kwonlyargs or f.args.posonlyargs):\r
                    self.functions[mod,f.name]=f\r
                elif isinstance(f,ast.Assign) and len(f.targets)==1 and isinstance(f.targets[0],ast.Name):\r
                    value=ast.literal_eval(f.value)\r
                    if type(value) not in (int,float): raise ValueError('\u6A21\u5757\u5E38\u91CF\u4EC5\u652F\u6301\u6570\u503C')\r
                    names[f.targets[0].id]=value\r
                else: raise ValueError(f'{mod}.py:{f.lineno} \u4EC5\u652F\u6301 from \u5BFC\u5165\u3001\u6570\u5B57\u5E38\u91CF\u548C\u51FD\u6570')\r
        for names in self.alias.values():\r
            for ref in names.values():\r
                if isinstance(ref,tuple) and ref not in self.functions and not (ref[0]=='robot' and ref[1] in 'camera lidar pose goal millis motor read write'.split() or ref[0]=='math' and ref[1] in FUN):\r
                    raise ValueError('\u672A\u77E5\u63A5\u53E3 '+'.'.join(ref))\r
        if ('main','decide') not in self.functions: raise ValueError('main.py \u7F3A\u5C11 decide(obs)')\r
\r
    def __call__(self,obs):\r
        if self.single: return self.single(obs)\r
        self.left=5000\r
        self.obs=obs\r
        result=self.invoke('main','decide',[obs],0)\r
        if not isinstance(result,list) or len(result)!=2: raise ValueError('\u9700\u8981\u8FD4\u56DE\u4E24\u4E2A\u8F6E\u901F')\r
        return result\r
\r
    def invoke(self,mod,name,args,depth):\r
        if depth>12: raise ValueError('\u51FD\u6570\u5D4C\u5957\u8D85\u8FC7 12 \u5C42')\r
        f=self.functions[mod,name]\r
        if len(args)!=len(f.args.args): raise ValueError(name+' \u53C2\u6570\u6570\u91CF\u9519\u8BEF')\r
        env={a.arg:v for a,v in zip(f.args.args,args)}\r
        names=self.alias[mod]\r
        def call(key,values):\r
            target,fn=names.get(key,(mod,key))\r
            if target=='robot':\r
                def write(k,v):\r
                    if not isinstance(k,str) or len(k)>40 or (k not in self.state and len(self.state)>=64): raise ValueError('\u72B6\u6001\u952E\u8D85\u9650')\r
                    self.state[k]=number(v)\r
                    return v\r
                return dict(camera=lambda:self.obs['pieces'],lidar=lambda:self.obs['scan'],\r
                    pose=lambda:self.obs['pose'],goal=lambda:self.obs['goal'],\r
                    millis=lambda:round(self.obs['time']*1000),motor=lambda l,r:[number(l),number(r)],\r
                    read=lambda k:self.state.get(k,0),write=write)[fn](*values)\r
            if (target,fn) in self.functions: return self.invoke(target,fn,values,depth+1)\r
            if fn=='len': return len(values[0])\r
            return number(FUN[fn](*(number(x) for x in values)))\r
        def val(n):\r
            self.left-=1\r
            if self.left<0: raise ValueError("\u8D85\u51FA\u6BCF\u5E27\u8BA1\u7B97\u9884\u7B97")\r
            if isinstance(n,ast.Constant): return n.value\r
            if isinstance(n,ast.Name): return env[n.id] if n.id in env else names[n.id]\r
            if isinstance(n,ast.Subscript): return val(n.value)[val(n.slice)]\r
            if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.Not): return not val(n.operand)\r
            if isinstance(n,ast.IfExp): return val(n.body if val(n.test) else n.orelse)\r
            if isinstance(n,ast.BoolOp):\r
                for node in n.values:\r
                    r = val(node)\r
                    if bool(r)==isinstance(n.op,ast.Or): break\r
                return r\r
            if isinstance(n,ast.Compare) and len(n.ops)==1:\r
                a,b = val(n.left),val(n.comparators[0])\r
                if type(a) in (int,float,str,bool,type(None)) and type(b) in (int,float,str,bool,type(None)):\r
                    return OPS[type(n.ops[0])](a,b)\r
            if isinstance(n,(ast.List,ast.Tuple)): return [number(val(x)) for x in n.elts]\r
            if isinstance(n,ast.BinOp):\r
                return number(OPS[type(n.op)](number(val(n.left)),number(val(n.right))))\r
            if isinstance(n,ast.UnaryOp) and isinstance(n.op,ast.USub): return -number(val(n.operand))\r
            if isinstance(n,ast.Call) and isinstance(n.func,ast.Name):\r
                if n.keywords: raise ValueError("\u4EC5\u652F\u6301\u4F4D\u7F6E\u53C2\u6570")\r
                return call(n.func.id,[val(x) for x in n.args])\r
            raise ValueError('\u4E0D\u652F\u6301\u7684\u7B56\u7565\u8868\u8FBE\u5F0F '+type(n).__name__)\r
        def number(v):\r
            if type(v) in (float,int) and abs(v)<=1e10: return v\r
            raise ValueError('\u9700\u8981\u6709\u9650\u6570\u503C')\r
        def run(body):\r
            for n in body:\r
                if isinstance(n,ast.If):\r
                    r = run(n.body if val(n.test) else n.orelse)\r
                    if r is not None: return r\r
                elif isinstance(n,ast.Assign) and isinstance(n.targets[0],ast.Name):\r
                    env[n.targets[0].id] = val(n.value)\r
                elif isinstance(n,ast.Expr) and isinstance(n.value,ast.Call): val(n.value)\r
                elif isinstance(n,ast.Return):\r
                    return val(n.value)\r
                else: raise ValueError('\u53EA\u652F\u6301\u8D4B\u503C\u3001\u6761\u4EF6\u548C\u8FD4\u56DE\u5DE6\u53F3\u8F6E\u767E\u5206\u6BD4')\r
        return run(f.body)\r
`};var u=Uint8Array,R=Uint16Array,An=Int32Array,fn=new u([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),cn=new u([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),Mn=new u([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),pn=function(n,e){for(var r=new R(31),i=0;i<31;++i)r[i]=e+=1<<n[i-1];for(var s=new An(r[30]),i=1;i<30;++i)for(var p=r[i];p<r[i+1];++p)s[p]=p-r[i]<<5|i;return{b:r,r:s}},dn=pn(fn,2),_n=dn.b,Nn=dn.r;_n[28]=258,Nn[258]=28;var un=pn(cn,0),Tn=un.b,Vn=un.r,K=new R(32768);for(o=0;o<32768;++o)E=(o&43690)>>1|(o&21845)<<1,E=(E&52428)>>2|(E&13107)<<2,E=(E&61680)>>4|(E&3855)<<4,K[o]=((E&65280)>>8|(E&255)<<8)>>1;var E,o,L=(function(n,e,r){for(var i=n.length,s=0,p=new R(e);s<i;++s)n[s]&&++p[n[s]-1];var g=new R(e);for(s=1;s<e;++s)g[s]=g[s-1]+p[s-1]<<1;var c;if(r){c=new R(1<<e);var d=15-e;for(s=0;s<i;++s)if(n[s])for(var l=s<<4|n[s],f=e-n[s],t=g[n[s]-1]++<<f,a=t|(1<<f)-1;t<=a;++t)c[K[t]>>d]=l}else for(c=new R(i),s=0;s<i;++s)n[s]&&(c[s]=K[g[n[s]-1]++]>>15-n[s]);return c}),P=new u(288);for(o=0;o<144;++o)P[o]=8;var o;for(o=144;o<256;++o)P[o]=9;var o;for(o=256;o<280;++o)P[o]=7;var o;for(o=280;o<288;++o)P[o]=8;var o,mn=new u(32);for(o=0;o<32;++o)mn[o]=5;var o;var Sn=L(P,9,1);var Rn=L(mn,5,1),q=function(n){for(var e=n[0],r=1;r<n.length;++r)n[r]>e&&(e=n[r]);return e},y=function(n,e,r){var i=e/8|0;return(n[i]|n[i+1]<<8)>>(e&7)&r},W=function(n,e){var r=e/8|0;return(n[r]|n[r+1]<<8|n[r+2]<<16)>>(e&7)},On=function(n){return(n+7)/8|0},In=function(n,e,r){return(e==null||e<0)&&(e=0),(r==null||r>n.length)&&(r=n.length),new u(n.subarray(e,r))};var Ln=["unexpected EOF","invalid block type","invalid length/literal","invalid distance","stream finished","no stream handler",,"no callback","invalid UTF-8 data","invalid extra field","date not in range 1980-2099","filename too long","stream finishing","invalid zip data","comment too long"],b=function(n,e,r){var i=new Error(e||Ln[n]);if(i.code=n,Error.captureStackTrace&&Error.captureStackTrace(i,b),!r)throw i;return i},Pn=function(n,e,r,i){var s=n.length,p=i?i.length:0,g=s*8,c=!r,d=e.i,l=c||d!=2,f=e.f||0,t=e.p||0,a=e.b||0,_=e.l,x=e.d,w=e.m,h=e.n;if(!s||f&&!_)return c?new u(0):r.subarray(0,e.b||0);c&&(r=new u(s*3));var k=function(an){var on=r.length;if(an>on){var ln=new u(Math.max(on*2,an));ln.set(r),r=ln}};do{if(!_){f=y(n,t,1);var U=y(n,t+1,3);if(t+=3,U)if(U==1)_=Sn,x=Rn,w=9,h=5;else if(U==2){var z=y(n,t,31)+257,$=y(n,t+10,15)+4,Q=z+y(n,t+5,31)+1;t+=14;for(var O=new u(Q),H=new u(19),m=0;m<$;++m)H[Mn[m]]=y(n,t+m*3,7);t+=$*3;for(var J=q(H),vn=(1<<J)-1,yn=L(H,J,1),m=0;m<Q;){var nn=yn[y(n,t,vn)];t+=nn&15;var v=nn>>4;if(v<16)O[m++]=v;else{var T=0,D=0;for(v==16?(D=3+y(n,t,3),t+=2,T=O[m-1]):v==17?(D=3+y(n,t,7),t+=3):v==18&&(D=11+y(n,t,127),t+=7);D--;)O[m++]=T}}var en=O.subarray(0,z),A=O.subarray(z);w=q(en),h=q(A),_=L(en,w,1),x=L(A,h,1)}else b(1);else{var v=On(t)+4,F=n[v-4]|n[v-3]<<8,G=v+F;if(G>s){d&&b(0);break}l&&k(a+F),r.set(n.subarray(v,Math.min(G,v+r.length-a)),a),e.b=a+=F,e.p=t=G*8,e.f=f;continue}if(t>g){d&&b(0);break}}l&&k(a+131072);for(var bn=(1<<w)-1,xn=(1<<h)-1,B=t;;B=t){var T=_[W(n,t)&bn],S=T>>4;if(t+=T&15,t>g){d&&b(0);break}if(T||b(2),S<256)r[a++]=S;else if(S==256){B=t,_=null;break}else{var rn=S-254;if(S>264){var m=S-257,I=fn[m];rn=y(n,t,(1<<I)-1)+_n[m],t+=I}var j=x[W(n,t)&xn],V=j>>4;j||b(3),t+=j&15;var A=Tn[V];if(V>3){var I=cn[V];A+=W(n,t)&(1<<I)-1,t+=I}if(t>g){d&&b(0);break}l&&k(a+131072);var tn=a+rn;if(a<A){var sn=p-A,En=Math.min(A,tn);for(sn+a<0&&b(3);a<En;++a)r[a]=i[sn+a]}for(;a<tn;++a)r[a]=r[a-A]}}e.l=_,e.p=B,e.b=a,e.f=f,_&&(f=1,e.m=w,e.d=x,e.n=h)}while(!f&&(l||a<r.length));return a!=r.length&&c?In(r,0,a):r.subarray(0,a)};var Cn=new u(0);var Dn=function(n){(n[0]!=31||n[1]!=139||n[2]!=8)&&b(6,"invalid gzip data");var e=n[3],r=10;e&4&&(r+=(n[10]|n[11]<<8)+2);for(var i=(e>>3&1)+(e>>4&1);i>0;i-=!n[r++]);return r+(e&2)},kn=function(n){var e=n.length;return(n[e-4]|n[e-3]<<8|n[e-2]<<16|n[e-1]<<24)>>>0};function X(n,e){var r=Dn(n),i=n.length-r-8,s=kn(n);return(i<0||s>i*1032)&&b(6,"invalid gzip data"),Pn(n.subarray(r,-8),{i:2},e&&e.out||new u(s),e&&e.dictionary)}var Un=typeof TextDecoder<"u"&&new TextDecoder,Fn=0;try{Un.decode(Cn,{stream:!0}),Fn=1}catch{}var C=n=>new URL(n,self.location.href).href,M,N,gn,Gn;async function Z(n){let e=await fetch(C(n));if(!e.ok)throw Error("\u65E0\u6CD5\u52A0\u8F7D "+n);return new Uint8Array(await e.arrayBuffer())}function hn(n){return Uint8Array.from(atob(n),e=>e.charCodeAt(0))}async function zn(){importScripts(C("pyodide.js")),M=await self.loadPyodide({indexURL:C("./"),packages:["numpy"]});for(let[n,e]of Object.entries(Y)){let r="/opto/"+n;M.FS.mkdirTree(r.slice(0,r.lastIndexOf("/"))),M.FS.writeFile(r,e)}M.runPython(`import sys,types,json
sys.modules["serial"]=types.ModuleType("serial")
sys.path.insert(0,"/opto/lab")
import bridge
bridge.fingerprint=lambda: "e11937f4963e"
from server import route`)}async function Hn(n){if(N&&gn===n)return;if(!self.ort){importScripts(C("ort.min.js")),self.ort.env.wasm.numThreads=1;let i=X(await Z("inference.bin"));self.ort.env.wasm.wasmPaths={mjs:C("ort-wasm-simd-threaded.mjs"),wasm:URL.createObjectURL(new Blob([i],{type:"application/wasm"}))}}let e=n?hn(n):X(new Uint8Array(await new Blob(await Promise.all([Z("vision.bin"),Z("vision2.bin")])).arrayBuffer())),r=await self.ort.InferenceSession.create(e,{executionProviders:["wasm"]});N&&await N.release(),N=r,gn=n}async function Bn(n){let e=await createImageBitmap(new Blob([hn(n)],{type:"image/jpeg"})),r=new OffscreenCanvas(320,320).getContext("2d");r.fillStyle="#727272",r.fillRect(0,0,320,320),r.drawImage(e,0,40,320,240),e.close();let i=r.getImageData(0,0,320,320).data,s=new Float32Array(3*102400);for(let l=0;l<3;l++)for(let f=0;f<102400;f++)s[l*102400+f]=i[4*f+l]/255;let p=(await N.run({[N.inputNames[0]]:new self.ort.Tensor("float32",s,[1,3,320,320])}))[N.outputNames[0]];if(p.dims.join()!="1,18,2100")throw Error("\u9700\u8981 YOLOv8 320 \u8F93\u5165 14 \u7C7B\u68C0\u6D4B\u6A21\u578B");let g=[],c=[],d=p.data;for(let l=0;l<2100;l++){let f=-1,t=.45;for(let h=0;h<14;h++)d[(h+4)*2100+l]>t&&(t=d[(h+4)*2100+l],f=h);if(f<0)continue;let a=d[l]*2,_=d[2100+l]*2-80,x=d[4200+l],w=d[6300+l];g.push([a-x,_-w,a+x,_+w,t,f])}for(let l of g.sort((f,t)=>t[4]-f[4])){let f=t=>(t[2]-t[0])*(t[3]-t[1]);if(!c.some(t=>{let a=Math.max(0,Math.min(l[2],t[2])-Math.max(l[0],t[0]))*Math.max(0,Math.min(l[3],t[3])-Math.max(l[1],t[1]));return a/(f(l)+f(t)-a)>.45})&&(c.push(l),c.length===50))break}return c.map(([l,f,t,a,_,x])=>[Math.max(0,l),Math.max(0,f),Math.min(640,t),Math.min(480,a),_,x])}self.onmessage=async({data:{id:n,op:e,input:r,onnx:i}})=>{try{if(await(Gn??=zn()),e==="reset"){i&&await Hn(r.teams[0].model);for(let p of r.teams)delete p.model}r.data?.[0]?.img&&(r.data[0].boxes=await Bn(r.data[0].img),delete r.data[0].img),M.globals.set("_data",JSON.stringify(r)),M.globals.set("_op","/"+e);let s=M.runPython("json.dumps(route(_op,json.loads(_data)),allow_nan=False,default=float)");self.postMessage({id:n,result:JSON.parse(s)})}catch(s){self.postMessage({id:n,error:String(s)})}};})();

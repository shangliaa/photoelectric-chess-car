"""W288 supervised start, non-blocking match state machine."""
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

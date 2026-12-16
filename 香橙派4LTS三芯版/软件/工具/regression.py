"""PC only: no serial or file writes. Run with python -B."""
from pathlib import Path
import sys, math, time, types
import numpy as np
root = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/'香橙派雷达节点'))
from walls import Tracker,extract_walls,wrap
from lidar_driver import ScanPoint
from opponent import OpponentDetector
from goal import goal_in_car_frame
from digest_link import encode_frame
from calibrate_ground import fit


def scene(x,y,h,blind,noise,rng):
    pts = []
    for i in range(360):
        if abs(wrap(i-180))<blind/2:
            continue
        a = math.radians(h-i)
        dist = min((math.copysign(d,v)-pos)/v for v,pos,d in
                   [(math.cos(a),x,1500),(math.sin(a),y,1000)] if abs(v)>1e-8)
        dist += rng.normal(0,noise)
        if 60<=dist<=3500:
            pts.append(ScanPoint(i,dist))
    return pts


def benchmark(blind,noise):
    rng = np.random.default_rng(20)
    errors = []
    good = 0
    for x,y in [(300,200),(0,0),(-1200,-700),(900,0),(0,750)]:
        tr = Tracker(180)
        for i in range(24):
            yaw = (180+15*i)%360
            scan = scene(x,y,yaw,blind,noise,rng)
            pose = tr.update(extract_walls(scan),i*0.2)
            if pose is None:
                continue
            d,a = math.hypot(pose.x-x,pose.y-y),abs(wrap(pose.yaw-yaw))
            errors.append((d,a))
            good += int(d<50 and a<3)
    print('blind',blind,'noise',noise,'valid',len(errors),'pass',good,
          'max mm/deg',np.round(np.max(errors,axis=0),3) if errors else '-')
    if not blind:
        assert good>=118
    assert len(errors)==good, 'wrong pose accepted'


if __name__=='__main__':
    for blind,noise in [(0,0),(0,8),(60,8),(120,8),(180,8),(240,8)]:
        benchmark(blind,noise)
    assert not extract_walls([ScanPoint(i*12,1100) for i in range(30)])
    det = OpponentDetector()
    obs = det.update([ScanPoint(a,200) for a in [340,350,355,5,10,20]])
    assert abs(wrap(obs[0].bearing))<1 and not det.update([])
    pose = Tracker(180).update(extract_walls(scene(0,0,180,0,0,np.random.default_rng(0))),1)
    assert pose and abs(wrap(goal_in_car_frame(pose)[0]))<1
    frame = encode_frame(1,(1,pose,goal_in_car_frame(pose),obs),1.05)
    h,_ = fit([[u,v,500-v,320-u] for u in range(120,580,120) for v in (50,150,300)])
    assert np.allclose(h,[[0,-1,500],[-1,0,320],[0,0,1]],atol=1e-6)

    class Serial:
        def __init__(self,*args,**kwargs):
            self.data = b''
            self.tx = []
        def write(self,data):
            self.tx.append(data.decode().strip())
        def read(self):
            data,self.data = self.data,b''
            return data
        def any(self):
            return len(self.data)

    now = 1000
    time.ticks_ms = lambda: now
    time.ticks_diff = lambda a,b:a-b
    sys.modules['machine'] = types.SimpleNamespace(UART=Serial,Pin=int,I2C=object)
    del sys.modules['config']
    sys.path.insert(0,str(root/'K230端代码三芯版'))
    import config as K
    from radar_link import RadarLink
    from strategy import Strategy
    from uart_comm import UartComm
    from geometry import inside, fits, fuse, bearing
    RadarLink._open_uart = lambda self:None
    r = RadarLink()
    r._parse('HB,B')
    for l in frame.splitlines():
        r._parse(l)
    assert r.pose_field() and r.blocked('MOVE',40) and not r.blocked('MOVE',-60)
    now += 401
    r._parse('HB,B')
    assert r.alive and not r.pose_field()
    for l in ['SCAN,2,5','POSE,0,0,180,0.13','END,2,1']:
        r._parse(l)
    assert r.fresh() and not r.objects and r.pose_field() is None
    for l in ['SCAN,3,0','POSE,0,0,180,0.99','END,3,2']:
        r._parse(l)
    assert r.pose_field() is None
    now += 2001
    assert not r.alive
    assert inside((-1300,0)) and not inside((-1100,0)) and not inside((1300,0))
    assert not fits((-1300,0,180),'MOVE',70)
    assert abs(bearing((0,0,0),(1,1))+45)<0.1
    assert fuse((0,0,90,1),(0,0,0),(20,0,10))[1:3]==(20,80)
    u = UartComm()
    u.uart.data = b'ODOM,0,0,0\n'
    u.poll()
    assert u.issue('MOVE',40,20)
    seq = u.active[2]
    u.uart.data = ('ACK,MOVE,%s\nDONE,MOVE,0\n'%seq).encode()
    u.poll()
    assert u.acked and u.active
    u.uart.data = ('DONE,MOVE,%s\n'%seq).encode()
    u.poll()
    assert not u.active
    r._parse('HB,B')
    for l in encode_frame(4,(1,pose,goal_in_car_frame(pose),[]),1).splitlines():
        r._parse(l)
    s = Strategy(u,r)
    s.start()
    assert s.started is None
    K.GROUND_H = tuple(h.ravel())
    s.start()
    assert s.started and s.state=='NAV_CENTER'
    red = dict(color='red',type='red_shuai',cx=320,cy=190,area=50001,confidence=.99,value=10)
    white = dict(red,color='white',type='white_zu',value=1)
    s.run_once([red])
    s.run_once([red])
    assert s.state=='LOCK' and not s.track([white])
    s.run_once([red])
    s.run_once([red])
    assert s.state=='PLAN_PUSH'
    for _ in range(5):
        s.run_once([red])
    assert u.active and u.active[:2]==('MOVE',40)
    s.run_once([white])
    assert not u.active and s.attempts==0
    now += 401
    u.last_rx = now
    s.run_once([])
    assert s.state=='RECOVERY'
    now += K.MATCH_MS
    s.run_once([])
    assert s.state=='STOPPED'
    # Geometric entry needs three different radar frames, not repeated video.
    s = Strategy(u,r)
    s.started = s.last_pose_time = now
    s.enter('PUSH')
    s.target_piece = dict(red,cy=330)
    s.target = (-1280,0)
    s.last_seen = now
    u.error = None
    u.last_rx = now
    r._parse('HB,B')
    for i in [10,11,11,12,13]:
        for l in ['SCAN,%d,0'%i,'POSE,-1110,0,180,0.95','GOAL,0,190','END,%d,2'%i]:
            r._parse(l)
        s.run_once([s.target_piece])
        if i<13:
            assert s.attempts==0
    assert s.attempts==1 and s.state=='RETREAT'
    # Ideal forward camera and exact actuator, no slip or random opponents.
    # Full approach on both sides of field, including the trip around a piece.
    for sign in (-1,1):
        K.GOAL_X=sign*1300
        K.MY_COLOR='red' if sign<0 else 'white'
        K.GROUND_H=(0,-3,1500,-3,0,960,0,0,1)
        r,u=RadarLink(),UartComm()
        s=Strategy(u,r)
        from geometry import world,distance
        car=(sign*1320,sign*800,0 if sign<0 else 180)
        piece=(0,0)
        for j in range(490):
            now+=200
            u.last_rx=now
            r._parse('HB,B')
            r._parse('SCAN,%d,0'%j)
            r._parse('POSE,%.1f,%.1f,%.1f,1.0'%car)
            r._parse('GOAL,%.1f,1000'%(bearing(car,(K.GOAL_X,0))%360))
            r._parse('END,%d,2'%j)
            if not j:
                s.start()
            a=math.radians(bearing(car,piece))
            d=distance(car,piece)
            f,l=d*math.cos(a),-d*math.sin(a)
            items=[]
            if 100<f<1450 and abs(l)<min(900,f*0.8):
                items=[dict(red if sign<0 else white,cx=320-l/3,cy=(1500-f)/3)]
            s.run_once(items)
            if u.active:
                cmd,val,_=u.active
                if cmd=='TURN':
                    car=(car[0],car[1],(car[2]-val)%360)
                else:
                    car=world(car,val,0)+(car[2],)
                    if val>0 and distance(car,piece)<K.CONTACT_MM:
                        piece=world(car,K.CONTACT_MM,0)
                u.active=None
            if s.attempts and s.state=='SEARCH':
                break
        print('ideal trial',sign,j,s.state,s.reason,car,piece,s.attempts)
        assert s.attempts==1 and inside(piece) and s.state=='SEARCH'
    for name in ['media','media.media','libs','libs.PipeLine','libs.YOLO','libs.Utils']:
        sys.modules[name]=types.SimpleNamespace(PipeLine=object,ScopedTiming=object,YOLOv8=object)
    from vision_yolov8 import Vision
    v = Vision.__new__(Vision)
    v.yolo = types.SimpleNamespace(run=lambda x:x)
    v.labels=['bai-zu']*14
    counts = [0,0,0]
    labels = root.parent/'模型训练'/'yolov8训练'/'dataset'/'labels'/'test'
    for path in labels.glob('*.txt'):
        frame = []
        for line in path.read_text().splitlines():
            if not line.strip():
                continue
            c,x,y,w,ht = map(float,line.split())
            frame.append([(x-w/2)*640,(y-ht/2)*480,(x+w/2)*640,(y+ht/2)*480,.99,int(c)])
        v._cache_img_id = None
        boxes = v.find_my_pieces(frame)
        counts[0]+=len(frame)
        counts[1]+=len(boxes)
        counts[2]+=sum(i['area']>=200 and not i['edge'] for i in boxes)
    print('label replay: input, decoded, search size/margin only',counts)
    assert counts[0]==counts[1] and counts[0]>0
    print('PASS radar, geometry, calibration, serial and decision checks')

    del sys.modules['config']
    sys.path.insert(0,str(root/'无舵机版'/'ESP32-S3端代码'))
    from uart_protocol import Protocol
    from motion import MotionController
    m = MotionController.__new__(MotionController)
    m._state,m.ranging,m.x,m.y = 'idle',None,0,0
    m._last_enc_l=m._last_enc_r=0
    m.imu=types.SimpleNamespace(heading=0,update_heading=lambda:None)
    enc = types.SimpleNamespace(count=0)
    m.motors=types.SimpleNamespace(enc_l=enc,enc_r=enc,stop=lambda:None,
                                  update=lambda:None,set_speeds=lambda l,r:None)
    p=Protocol(m)
    p.handle('MOVE,40,30,1')
    p.poll()
    assert p.uart.tx==['ACK,MOVE,1'] and m.is_busy()
    enc.count=500
    p.poll()
    assert p.uart.tx[-1]=='DONE,MOVE,1' and not m.is_busy()
    p.handle('TURN,30,20,2')
    now+=900
    p.poll()
    assert not p.active and 'ERR,LINK' in p.uart.tx
    p.handle('TURN,30,20,3')
    now+=900
    p.handle('PING')
    p.poll()
    assert not p.active and 'ERR,STALL' in p.uart.tx
    print('PASS ESP32 completion, watchdog and stall checks')

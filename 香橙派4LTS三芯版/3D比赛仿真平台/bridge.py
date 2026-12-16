"""Adapter for trusted, local project sources. No board I/O or firmware main loops."""
import base64
import builtins
import hashlib
import random
from pathlib import Path
from types import ModuleType, SimpleNamespace as NS

ROOT = Path(__file__).resolve().parents[1]
O, K, E = [ROOT/'软件'/s for s in ('香橙派雷达节点','K230端代码三芯版','无舵机版/ESP32-S3端代码')]
MODEL = ROOT/'模型训练/yolov8训练/runs/detect/runs/v4_r2/weights/best.onnx'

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
            self.op.write(b'HB,B\n')
        if 'scan' in d:
            scan = [o.lidar_driver.ScanPoint(i,x,100) for i,x in enumerate(d['scan']) if 60<=x<=3500]
            w = o.walls.extract_walls(scan)
            now = self.ms/1000
            pose = self.tracker.update(w,now)
            objs = self.opp.update(scan,o.main.make_wall_mask(w))
            frame = (now,pose,o.goal.goal_in_car_frame(pose),objs)
            self.seq += 1
            self.op.write((o.digest_link.encode_frame(self.seq,frame,now)+'\n').encode())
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
            raise ValueError('需要 YOLOv8 320×320 14 类 NCHW 模型')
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

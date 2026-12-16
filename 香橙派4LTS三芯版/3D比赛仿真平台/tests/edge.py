"""Reproduce a near-field clipped detection on both halves, with actual Strategy/UartComm."""
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from bridge import Car

def scenario(side,variant,baseline):
    # A one-dimensional test camera: forward = 600 - v, left = 320 - u.
    car=Car(side,dict(width=288,seed=80,H=[0,-1,600,-1,0,320,0,0,1]))
    s,r,u=car.s,car.radar,car.comm
    sign=1 if side else -1
    def observe(seq,forward,edge,elapsed=80,axle=1040):
        car.ms+=elapsed
        u.last_rx=car.ms
        r._parse('HB,B')
        for line in ('SCAN,%d,0'%seq,'POSE,%d,0,%d,0.95'%(sign*axle,0 if side else 180),
                     'GOAL,0,%d'%(1300-axle),'END,%d,2'%seq):
            r._parse(line)
        piece=dict(color='white' if side else 'red',type='white_ma' if side else 'red_ma',
                   cx=320,cy=600-forward,area=8500,confidence=.96,value=3,edge=edge)
        if not s.target:
            s.started=s.last_pose_time=s.last_seen=car.ms
            s.enter('PUSH')
            s.target_piece=piece
            s.target=(sign*(axle+forward),0)
        s.run_once([piece])
    if variant=='outside':
        observe(1,160,True,axle=930)
        assert u.active[:2]==('MOVE',40)
        return
    if variant=='rear':
        original=r.blocked
        r.blocked=lambda cmd,v: v<0 or original(cmd,v)
    observe(1,160,True)
    cmd=u.active[:2] if u.active else None
    print(side,variant,cmd,s.state,s.attempts)
    if baseline:
        assert cmd==('MOVE',40)
        return
    if variant=='rear':
        assert not cmd and s.state=='AVOID'
        return
    assert cmd==('MOVE',-65) and s.attempts==0
    # Deliver completion via the actual parser, then hold the same observation across polls.
    car.k.queue.append((car.ms,('DONE,MOVE,%s\n'%u.active[2]).encode()))
    u.poll()
    for seq in [2,2,3,4]:
        observe(seq,225,variant=='clipped',axle=975)
        assert not u.active
        if seq<4 or variant=='clipped': assert not s.attempts
    if variant=='clipped':
        observe(5,225,True,elapsed=950,axle=975)
        assert not s.attempts and s.state=='RETREAT'
    else:
        assert s.attempts==1 and s.state=='RETREAT'

for side in [0,1]:
    for case in ('outside','visible','clipped','rear'):
        scenario(side,case,'--baseline' in sys.argv)
print('PASS mirrored clipped-target cases')

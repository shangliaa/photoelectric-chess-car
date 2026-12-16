"""Replay SEARCH at the logged 2614 wall pose. No motor hardware."""
import sys, math
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from bridge import Car
from types import SimpleNamespace

def scenario(i,blocked):
    car=Car(i,dict(width=288,seed=2614,H=[1]*9))
    s,r,u=car.s,car.radar,car.comm
    x,y,h=(-1281,148,266) if not i else (1281,-148,86)
    s.started=s.last_pose_time=car.ms
    s.enter('SEARCH')
    def tick(seq):
        car.ms+=50
        u.last_rx=car.ms
        r._parse('HB,B')
        a,d=car.o.goal.goal_in_car_frame(SimpleNamespace(x=x,y=y,yaw=h))
        for line in ('SCAN,%d,0'%seq,'POSE,%d,%d,%d,0.99'%(x,y,h),'GOAL,%.2f,%.1f'%(a,d),'END,%d,2'%seq):
            r._parse(line)
        if blocked:r.objects=[(5,150)]
        s.run_once([])
    tick(1)
    print(i,blocked,s.state,s.reason,u.active)
    if blocked:
        assert s.state=='AVOID' and not u.active
    elif '--baseline' in sys.argv:
        assert s.reason=='WALL' and not u.active
    else:
        assert u.active[:2]==('TURN',-30)
        car.k.queue.append((car.ms,('DONE,TURN,%s\n'%u.active[2]).encode()))
        u.poll()
        h=(h+30)%360
        tick(2)
        assert u.active[:2]==('TURN',-30),'must not oscillate'
for side in [0,1]:
    for blocked in [False,True]:scenario(side,blocked)
print('PASS wall and obstacle checks')

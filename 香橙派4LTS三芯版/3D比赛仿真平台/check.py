import math
from bridge import Car, fingerprint, MODEL, Yolo
from policy import Policy

def test():
    for side in [0,1]:
        car=Car(side,dict(width=288,seed=22,H=[1]*9))
        scan=[round(min(2820/abs(math.cos(a)) if math.cos(a)>0 else 180/abs(math.cos(a)),(200 if math.sin(a)>0 else 1800)/max(abs(math.sin(a)),1e-9))) for a in map(math.radians,range(360))]
        def run(ms,fault=''):
            return car.step(dict(ms=ms,fault=fault,loss=0,delay=0,imu=0,enc=[0,0],scan=scan,boxes=[[120,90,150,135,.9,7]]))
        for ms in range(0,301,50): out=run(ms)
        print(side,out)
        assert out['pose'] and out['online'] and out['hb'] and out['boxes'] and out['active']
        for ms in range(350,2001,50): out=run(ms,'hb')
        assert out['hb'] and not out['pose'] and out['state']=='STOPPED',out
        car=Car(side,dict(width=288,seed=22,H=None))
        for ms in range(0,351,50): out=run(ms)
        assert out['reason']=='CALIBRATE' and not out['active'] and not any(out['pwm']),out
        car=Car(side,dict(width=288,seed=22,H=[1]*9))
        for ms in range(0,1601,50): out=run(ms,'esp' if ms>=350 else '')
        assert not out['online'] and out['state']=='STOPPED' and not any(out['pwm']),out
        car=Car(side,dict(width=288,seed=22,H=[1]*9))
        for ms in range(0,1701,50): out=run(ms,'stall')
        assert out['state']=='STOPPED' and not any(out['pwm']) and 'STALL' in out['reason'],out
        print('PASS',side,'CALIBRATE / HB-only / ESP link lost / encoder stall')
    assert Policy("def decide(obs):\n return [10,obs['time']*2]")({'time':5})==[10,10]
    print('OK',fingerprint())

if __name__=='__main__': test()

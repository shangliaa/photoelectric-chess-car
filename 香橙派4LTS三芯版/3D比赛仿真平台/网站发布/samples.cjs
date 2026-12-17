const fs=require('fs')
const read=f=>fs.readFileSync('../示例队伍/'+f,'utf8')
module.exports={
 'main.py':`from robot import camera, lidar, pose, goal, millis, motor, read, write
from aim import turn

def decide(obs):
    write("frames", read("frames")+1)
    if lidar()[0] < 180:
        return motor(-15,-15)
    targets = camera()
    if not targets:
        return motor(-10,10)
    return turn(pose(),targets[0])
`,
 'aim.py':`from math import atan2, degrees
from robot import motor

def turn(p,m):
    a = degrees(atan2(m['y']-p[1],m['x']-p[0]))
    e = (a-p[2]+540)%360-180
    if abs(e)<8:
        return motor(25,25)
    return motor(-12,12) if e>0 else motor(12,-12)
`,
 'drive.js':read('drive.js'),'drive.py':read('drive.py'),'team.json':read('team.json'),
 'car.obj':`# +X forward, Y up
v -135 0 -76
v -135 0 76
v 135 0 76
v 135 0 -76
v -135 90 -76
v -135 90 76
v 135 35 76
v 135 35 -76
f 4 3 2 1
f 5 6 7 8
f 1 2 6 5
f 2 3 7 6
f 3 4 8 7
f 4 1 5 8
`
}
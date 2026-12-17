from robot import camera, lidar, pose, goal, millis, motor, read, write
from aim import turn

def decide(obs):
    write("frames", read("frames")+1)
    if lidar()[0] < 180:
        return motor(-15,-15)
    targets = camera()
    if not targets:
        return motor(-10,10)
    return turn(pose(),targets[0])

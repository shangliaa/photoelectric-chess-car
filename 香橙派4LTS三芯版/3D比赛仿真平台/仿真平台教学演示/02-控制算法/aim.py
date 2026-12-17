from math import atan2, degrees
from robot import motor

def turn(p,m):
    a = degrees(atan2(m['y']-p[1],m['x']-p[0]))
    e = (a-p[2]+540)%360-180
    if abs(e)<8:
        return motor(25,25)
    return motor(-12,12) if e>0 else motor(12,-12)

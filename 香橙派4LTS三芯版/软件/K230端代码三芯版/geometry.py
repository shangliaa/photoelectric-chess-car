"""Field (east,north,CCW), body (forward,left), commands CW."""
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

def decide(obs):
    # 以得分区判断方向，24 秒一个周期
    p = obs['pose']
    g = obs['goal']
    t = obs['time'] % 24
    side = 1 if g[0] < 0 else -1
    x = side * 590
    y = side * -430
    if t > 8:
        y = 0
    if t > 11:
        x = g[0]
        y = g[1]
        if t < 14 and obs['pieces']:
            m = obs['pieces'][0]
            if m['own']:
                x = m['x']
                y = m['y']
    # 周期末或接近目标端边界时后退
    if t > 22 or (t > 11 and p[0]*side < -1140):
        return [-25,-25]
    e = (degrees(atan2(y-p[1],x-p[0]))-p[2]+540)%360-180
    if abs(e)>10:
        return [-12,12] if e>0 else [12,-12]
    return [40-e/2,40+e/2]

def decide(obs):
    if not obs['pieces']:
        return [-10, 10]
    piece = obs['pieces'][0]
    p = obs['pose']
    err = (degrees(atan2(piece['y']-p[1], piece['x']-p[0]))-p[2]+540)%360-180
    if abs(err)<7:
        return [20,20]
    return [-12,12] if err>0 else [12,-12]

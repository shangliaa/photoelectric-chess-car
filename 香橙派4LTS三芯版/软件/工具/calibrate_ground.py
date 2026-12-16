"""Fit a pixel-to-piece-centre homography, report independent errors."""
import argparse
import csv
import cv2
import numpy as np


def fit(rows):
    a = np.asarray(rows, dtype=float)
    if len(a)<12 or a.shape[1]!=4 or not np.isfinite(a).all():
        raise ValueError('Need >=12 rows: u,v,forward_mm,left_mm')
    h, mask = cv2.findHomography(a[:,:2], a[:,2:], cv2.RANSAC, 20)
    if h is None or mask.sum()<max(10,0.8*len(a)):
        raise ValueError('Unstable fit: check geometry and rejected samples')
    return h/h[2,2],mask.ravel()


def load(path):
    with open(path,encoding='utf-8-sig') as f:
        return np.array([[float(r[k]) for k in ('u','v','forward_mm','left_mm')]
                         for r in csv.DictReader(f)],float)


if __name__=='__main__':
    p = argparse.ArgumentParser()
    p.add_argument('train')
    p.add_argument('check')
    args = p.parse_args()
    train,check = load(args.train),load(args.check)
    h,used = fit(train)
    if len(check)<6 or not np.isfinite(check).all() or set(map(tuple,train)) & set(map(tuple,check)):
        raise ValueError('Use at least 6 independent check observations')
    pred = cv2.perspectiveTransform(check[:,:2].copy().reshape(-1,1,2),h).reshape(-1,2)
    err = np.linalg.norm(pred-check[:,2:],axis=1)
    print('inliers',int(used.sum()),'/',len(train),'errors mm',err.round(1))
    for lo,hi,tol in [(100,300,15),(300,600,30),(600,1001,60)]:
        values = err[(check[:,2]>=lo)&(check[:,2]<hi)]
        if len(values)<2 or max(values)>tol:
            raise ValueError('Check coverage or error at %d..%d mm' % (lo,hi))
    print('GROUND_H =',tuple(map(float,h.ravel())))

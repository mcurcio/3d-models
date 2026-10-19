"""Measure a two-half mold whose split line runs along X (single object per plate).

Usage: python3 -I measure.py <plate.json> [object]
Reports per half: split-face y, radius peaks at mid height, ear extent and thickness,
flange radius at first layer, and z of flange top / label top.
Path radii are corrected by half the outer-wall line width (0.21 mm).
"""
import json
import math
import sys
from collections import Counter

d = json.load(open(sys.argv[1]))
obj = sys.argv[2] if len(sys.argv) > 2 else next(iter(d))
L = d[obj]
HW = 0.21

def pts(z, feat='Outer wall'):
    return [(p[0], p[1]) for s in L[z].get(feat, []) for p in ((s[0], s[1]), (s[2], s[3]))]

mid = pts('41.0')
xs = [p[0] for p in mid]
cx = (min(xs) + max(xs)) / 2
ys = sorted(p[1] for p in mid)
gaps = [(ys[i + 1] - ys[i], ys[i], ys[i + 1]) for i in range(len(ys) - 1)]
g = max(gaps)
print(f'object {obj}: x span {min(xs):.2f}..{max(xs):.2f} (width {max(xs)-min(xs)+2*HW:.2f}) cx={cx:.2f}')
print(f'  split gap between halves: y {g[1]:.2f}..{g[2]:.2f} (gap {g[0]-2*HW:.2f})')
for name, sel, face in (('top', lambda p: p[1] > g[2] - 0.01, g[2]), ('bottom', lambda p: p[1] < g[1] + 0.01, g[1])):
    hp = [p for p in mid if sel(p)]
    body = [p for p in hp if abs(p[1] - face) > 6]
    r = Counter(round(math.hypot(p[0] - cx, p[1] - face), 1) for p in body)
    peaks = sorted(r.items(), key=lambda kv: -kv[1])[:6]
    rs = sorted(math.hypot(p[0] - cx, p[1] - face) for p in body)
    ear = [p for p in hp if abs(p[1] - face) < 6 and abs(p[0] - cx) > rs[-1] + 1]
    ear_t = max(abs(p[1] - face) for p in ear) + HW if ear else 0
    print(f'  {name}: face y={face:.2f}  radius min {rs[0]-HW:.2f} max {rs[-1]+HW:.2f}; peaks {sorted(peaks)}')
    print(f'     ear thickness {ear_t:.2f}, ear tip |x| {max(abs(p[0]-cx) for p in hp)+HW:.2f}')
    # how high does the body top surface sit / any variation in max radius over z
zs = sorted(L, key=float)
prev = None
for z in zs:
    p = pts(z)
    if not p:
        continue
    rmax = max(math.hypot(q[0] - cx, q[1] - (g[1] + g[2]) / 2) for q in p)
    n = len(L[z].get('Outer wall', []))
    sig = round(rmax, 1)
    if prev is None or abs(sig - prev) > 0.3:
        print(f'  z={z}: max radius from center {rmax+HW:.2f} ({n} outer segs)')
        prev = sig
print('  top z', zs[-1], 'top surface layers:', [z for z in zs if L[z].get('Top surface')][:12])

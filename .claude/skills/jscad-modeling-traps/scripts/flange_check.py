"""Check a single mold half's flange (and wall) for through-holes.

Usage: python3 flange_check.py <half.stl> <params.json> <A|B>
Half in its own frame: flange underside on z=0, half A on y>=0 (B on y<=0).
Vertical-ray parity per column; reports columns in the flange footprint whose
material does not span what it must:
  - outside the seal groove: solid over z 0.1 .. flangeThickness-0.1
  - over the groove: solid over the roof, z grooveDepth+0.1 .. flangeThickness-0.1
"""
import json
import struct
import sys

import numpy as np

RES = 0.1
path, params_path, which = sys.argv[1:4]
p = json.load(open(params_path))
r_in = p['diameter'] / 2
r_out = r_in + p['wallThickness']
reach = r_in + p['flangeReach']
centre = r_out + p['sealOffset']
g_in = centre - p['tongueWidth'] / 2 - p['sealClearance']
g_out = centre + p['tongueWidth'] / 2 + p['sealClearance']
g_depth = p['tongueHeight'] + p['sealClearance']
ft = p['flangeThickness']

b = open(path, 'rb').read()
n = struct.unpack_from('<I', b, 80)[0]
tris = np.frombuffer(b, dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]), count=n, offset=84)['v'].astype(np.float64)

xs = np.arange(-reach, reach, RES) + RES * 0.37
ys = (np.arange(0, reach, RES) + RES * 0.61) * (1 if which == 'A' else -1)
hits = {}
for t in tris:
    (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = t
    det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
    if abs(det) < 1e-12:
        continue
    lo, hi = sorted((min(y0, y1, y2), max(y0, y1, y2)))
    ysel = np.nonzero((ys >= lo) & (ys <= hi))[0]
    xsel = np.nonzero((xs >= min(x0, x1, x2)) & (xs <= max(x0, x1, x2)))[0]
    if not len(ysel) or not len(xsel):
        continue
    X, Y = np.meshgrid(xs[xsel], ys[ysel], indexing='ij')
    l0 = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / det
    l1 = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / det
    l2 = 1 - l0 - l1
    ins = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
    zz = l0 * z0 + l1 * z1 + l2 * z2
    for i, j in zip(*np.nonzero(ins)):
        hits.setdefault((xsel[i], ysel[j]), []).append(zz[i, j])

bad = []
checked = 0
for i, x in enumerate(xs):
    for j, y in enumerate(ys):
        r = np.hypot(x, y)
        if not (r_in + 0.2 < r < reach - 0.2) or abs(y) < 0.2:
            continue
        if g_in - 0.15 < r < g_in + 0.15 or g_out - 0.15 < r < g_out + 0.15:
            continue  # groove side walls: ambiguous at this resolution
        need = (g_depth + 0.1, ft - 0.1) if g_in < r < g_out else (0.1, ft - 0.1)
        h = sorted(hits.get((i, j), []))
        spans = [(h[k], h[k + 1]) for k in range(0, len(h) - 1, 2)]
        checked += 1
        if not any(a <= need[0] and c >= need[1] for a, c in spans):
            bad.append((round(x, 2), round(y, 2), len(h), [round(v, 2) for v in h]))
print(f'{path.split("/")[-1]}: flange columns checked {checked}, missing material in {len(bad)}')
kinds = {'no surface crossed (true through-hole)': [b for b in bad if b[2] == 0],
         'odd crossings (mesh defect)': [b for b in bad if b[2] % 2],
         'even crossings, gap in material': [b for b in bad if b[2] and not b[2] % 2]}
for k, rows in kinds.items():
    if not rows:
        print(f'  {k}: 0'); continue
    xs_, ys_ = [r[0] for r in rows], [r[1] for r in rows]
    print(f'  {k}: {len(rows)} columns, x {min(xs_)}..{max(xs_)}, y {min(ys_)}..{max(ys_)}; e.g. {rows[len(rows)//2]}')

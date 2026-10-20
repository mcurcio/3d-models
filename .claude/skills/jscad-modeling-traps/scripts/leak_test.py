"""Leak test for a closed split mold: voxelise parts, cap the top, plug declared
holes, flood-fill from the cavity, and report whether liquid reaches outside.

Usage: python3 -I leak_test.py <dir> <params.json> <part.stl>... [--no-plug]
Parts must be in assembled positions. Each part is voxelised on its own
(vertical-ray parity) and the results OR-ed, so touching parts don't confuse parity.
"""
import json
import struct
import sys

import numpy as np

RES = 0.25
args = [a for a in sys.argv[1:] if not a.startswith('--')]
plug = '--no-plug' not in sys.argv
d, params_path, parts = args[0], args[1], args[2:]
p = json.load(open(params_path))
r_in = p['diameter'] / 2
reach = r_in + p['flangeReach']
floor = p.get('baseHeight', p['baseThickness'])  # casting floor = base plate top
z_top = floor + p['height']

xs = np.arange(-reach - 2, reach + 2, RES) + RES * 0.37   # off-grid centres avoid edge hits
ys = np.arange(-reach - 2, reach + 2, RES) + RES * 0.61
zs = np.arange(-1, z_top + 2, RES) + RES * 0.5
solid = np.zeros((len(xs), len(ys), len(zs)), bool)


def load(path):
    b = open(path, 'rb').read()
    n = struct.unpack_from('<I', b, 80)[0]
    a = np.frombuffer(b, dtype=np.dtype([('n', '<f4', 3), ('v', '<f4', (3, 3)), ('a', '<u2')]), count=n, offset=84)
    return a['v'].astype(np.float64)


for part in parts:
    tris = load(f'{d}/{part}')
    I, J, H = [], [], []
    for t in tris:
        (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = t
        det = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(det) < 1e-12:
            continue  # vertical triangle: parallel to the rays
        i0, i1 = np.searchsorted(xs, min(x0, x1, x2)), np.searchsorted(xs, max(x0, x1, x2))
        j0, j1 = np.searchsorted(ys, min(y0, y1, y2)), np.searchsorted(ys, max(y0, y1, y2))
        if i0 >= i1 or j0 >= j1:
            continue
        X_, Y_ = np.meshgrid(xs[i0:i1], ys[j0:j1], indexing='ij')
        l0 = ((y1 - y2) * (X_ - x2) + (x2 - x1) * (Y_ - y2)) / det
        l1 = ((y2 - y0) * (X_ - x2) + (x0 - x2) * (Y_ - y2)) / det
        l2 = 1 - l0 - l1
        inside = (l0 >= 0) & (l1 >= 0) & (l2 >= 0)
        ii, jj = np.nonzero(inside)
        I.append(ii + i0); J.append(jj + j0); H.append((l0 * z0 + l1 * z1 + l2 * z2)[ii, jj])
    I, J, H = np.concatenate(I), np.concatenate(J), np.concatenate(H)
    # Each surface crossing flips inside/outside for every voxel above it in that column.
    cross = np.zeros(solid.shape, np.int32)
    K = np.searchsorted(zs, H)
    ok = K < len(zs)
    np.add.at(cross, (I[ok], J[ok], K[ok]), 1)
    solid |= (np.cumsum(cross, axis=2) % 2) == 1

X, Y, Z = np.meshgrid(xs, ys, zs, indexing='ij')
R = np.hypot(X, Y)
# Cap: a lid over the open top of the cavity (the pour opening is not a leak).
blocked = solid | ((Z >= z_top - 0.5) & (R <= r_in + 0.5))
if plug:
    for g in p['cableGaps']:
        sign = 1 if g['side'] == 'right' else -1
        r, dz = g['diameter'] / 2, Z - (floor + g['z'])
        # Teardrop, as the engine cuts it: the circle plus a 45° roof up to r·√2.
        tear = (np.hypot(Y, dz) <= r + RES) | ((dz >= 0) & (np.abs(Y) + dz <= r * np.sqrt(2) + RES * 1.5))
        bore = tear & (sign * X > r_in - 1)  # only where the bore passes through wall and ear
        blocked |= bore

seed = (np.argmin(abs(xs)), np.argmin(abs(ys)), np.argmin(abs(zs - (floor + p['height'] / 2))))
assert not blocked[seed], 'seed is inside material'
free = ~blocked
outside = (R > reach + 0.5) | (Z < -0.5)
seen = np.zeros_like(blocked)
seen[seed] = True
leak = None
while True:
    grown = seen.copy()
    grown[1:] |= seen[:-1]; grown[:-1] |= seen[1:]
    grown[:, 1:] |= seen[:, :-1]; grown[:, :-1] |= seen[:, 1:]
    grown[:, :, 1:] |= seen[:, :, :-1]; grown[:, :, :-1] |= seen[:, :, 1:]
    grown &= free
    hit = grown & outside
    if hit.any():
        leak = tuple(np.argwhere(hit)[0])
        seen = grown
        break
    if (grown == seen).all():
        break
    seen = grown

filled = int(seen.sum())
print(f'parts={parts} plug_holes={plug} cavity voxels reached={filled}')
if leak is None:
    print('SEALED: no path from the cavity to the outside')
else:
    # Report where the escaping region crosses the mold's outer skin (r between r_in and reach).
    esc = seen & (R > r_in + 0.5) & (R < reach)
    pts = np.argwhere(esc)
    print(f'LEAK: reached outside at x={X[leak]:.1f} y={Y[leak]:.1f} z={Z[leak]:.1f}')
    if len(pts):
        sx, sy, sz = xs[pts[:, 0]], ys[pts[:, 1]], zs[pts[:, 2]]
        print(f'  escape region inside the wall/flange: {len(pts)} voxels, '
              f'x {sx.min():.1f}..{sx.max():.1f}, y {sy.min():.1f}..{sy.max():.1f}, z {sz.min():.1f}..{sz.max():.1f}')

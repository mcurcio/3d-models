"""Rasterize wall paths at chosen z heights into a PNG grid (pure stdlib).

Usage: python3 -I render.py <plate.json> <out.png> z1 z2 ...
Outer wall = black, inner wall = blue, others = grey. 4 px per mm.
"""
import json
import struct
import sys
import zlib

src, out, *zq = sys.argv[1:]
d = json.load(open(src))
segs_all = [s for layers in d.values() for z in layers for s in layers[z].get('Outer wall', [])]
minx = min(min(s[0], s[2]) for s in segs_all) - 2
miny = min(min(s[1], s[3]) for s in segs_all) - 2
maxx = max(max(s[0], s[2]) for s in segs_all) + 2
maxy = max(max(s[1], s[3]) for s in segs_all) + 2
S = 4
tw, th = int((maxx - minx) * S), int((maxy - miny) * S)
cols = 4
rows = (len(zq) + cols - 1) // cols
W, H = tw * cols, th * rows
img = bytearray([255]) * (W * H * 3)

def px(x, y, c):
    if 0 <= x < W and 0 <= y < H:
        i = (y * W + x) * 3
        img[i:i + 3] = bytes(c)

colors = {'Outer wall': (0, 0, 0), 'Inner wall': (40, 90, 230)}
for k, z in enumerate(zq):
    ox, oy = (k % cols) * tw, (k // cols) * th
    for x in range(tw):
        px(ox + x, oy, (255, 0, 0))
    for y in range(th):
        px(ox, oy + y, (255, 0, 0))
    for layers in d.values():
        for feat, segs in layers.get(z, {}).items():
            c = colors.get(feat, (170, 170, 170))
            for x0, y0, x1, y1 in segs:
                n = int(max(abs(x1 - x0), abs(y1 - y0)) * S * 2) + 1
                for i in range(n + 1):
                    t = i / n
                    X = (x0 + (x1 - x0) * t - minx) * S
                    Y = (maxy - (y0 + (y1 - y0) * t)) * S
                    px(ox + int(X), oy + int(Y), c)
    # z label as tick marks: draw z*2 short dashes along top
    for i in range(int(float(z) * 2)):
        for y in range(6):
            px(ox + 4 + i * 3, oy + 3 + y, (255, 0, 0))

raw = b''.join(b'\x00' + bytes(img[y * W * 3:(y + 1) * W * 3]) for y in range(H))

def chunk(t, b):
    return struct.pack('>I', len(b)) + t + b + struct.pack('>I', zlib.crc32(t + b) & 0xffffffff)

open(out, 'wb').write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', W, H, 8, 2, 0, 0, 0))
                      + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))
print(W, H)

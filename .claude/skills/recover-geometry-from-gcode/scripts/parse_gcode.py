"""Extract per-object, per-layer wall extrusion points from a Bambu G-code file.

Usage: python3 -I parse_gcode.py <gcode> <out.json>
Output: {label_id: {z: {feature: [[x0,y0,x1,y1], ...]}}}
"""
import json
import re
import sys
from collections import defaultdict

path, out = sys.argv[1], sys.argv[2]
data = defaultdict(lambda: defaultdict(lambda: defaultdict(list)))
obj = None
feat = None
z = 0.0
x = y = 0.0
rel_e = True
num = re.compile(r'([XYZEF])(-?[\d.]+)')
with open(path, errors='replace') as f:
    for line in f:
        if line.startswith(';'):
            if line.startswith('; start printing object, unique label id:'):
                obj = line.split(':')[1].strip()
            elif line.startswith('; stop printing object'):
                obj = None
            elif line.startswith('; FEATURE:'):
                feat = line.split(':', 1)[1].strip()
            elif line.startswith('; Z_HEIGHT:'):
                z = round(float(line.split(':')[1]), 2)
            continue
        if line.startswith('M83'):
            rel_e = True
        elif line.startswith('M82'):
            rel_e = False
        if not (line.startswith('G1 ') or line.startswith('G0 ')):
            continue
        vals = dict(num.findall(line.split(';')[0]))
        nx = float(vals.get('X', x))
        ny = float(vals.get('Y', y))
        e = float(vals.get('E', 0))
        if feat and e > 0 and ('X' in vals or 'Y' in vals):
            if feat in ('Outer wall', 'Inner wall', 'Overhang wall', 'Floating vertical shell', 'Bottom surface', 'Top surface'):
                data[obj or '_'][z][feat].append([round(x, 3), round(y, 3), round(nx, 3), round(ny, 3)])
        x, y = nx, ny

json.dump(data, open(out, 'w'))
print({k: (min(v), max(v), len(v)) for k, v in data.items()})

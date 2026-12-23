"""Inspects every walking and running frame of every cat for broken legs. Exits with an error when something is off.

  one piece   nothing floats: legs, tail and body are one connected shape
  on ground   at least one paw stands on the ground line while walking, and none sinks below it
  forepaw     one forepaw carries the front at any moment of the walk
  no slide    a planted paw stays on the same spot of the floor from frame to frame
  no gap      between chin and forelegs there is chest, not background
"""
import json, os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'characters')
bad = 0
for cat in json.load(open(os.path.join(ROOT, 'index.json'))):
    d = os.path.join(ROOT, cat['id']); m = json.load(open(os.path.join(d, 'manifest.json'))); W, H, base = m['frame']['width'], m['frame']['height'], m['origin']['y']; out = []
    for name in ('walk_right', 'walk_left', 'walk_down', 'walk_up', 'run', 'stand'):
        a = m['animations'][name]; sheet = np.array(Image.open(os.path.join(d, name + '.png'))); prev = None; worst = 0; issues = []
        for f in range(a['frames']):
            px = sheet[:, f * W:(f + 1) * W]; solid = px[..., 3] > 0; lab, n = nd.label(solid, np.ones((3, 3)))
            size = sorted(nd.sum(solid, lab, range(1, n + 1)))[::-1]
            if len(size) > 1 and size[1] > 2: issues.append(f'{f}: loose piece of {int(size[1])} px')
            low = np.nonzero(solid.any(1))[0].max()
            if low > base: issues.append(f'{f}: paw {low - base} px below the ground')
            up = 3 if name == 'walk_up' else 2                                  # from behind, the paw that stays down is the far one, a little higher in the picture
            if name != 'run' and low < base - up: issues.append(f'{f}: floats {base - up - low} px')
            if name == 'walk_right':
                hx, ny = a['anchors'][f]['neck']; row = solid[ny + 2:ny + 7, hx:hx + 3]
                if not row.all(): issues.append(f'{f}: gap under the chin')
                if not solid[base - 3:base, hx - 12:].any(): issues.append(f'{f}: no forepaw on the ground')
                feet = nd.label(solid[base - 2])[0]; now = [tuple(np.nonzero(feet == k)[0][[0, -1]]) for k in range(1, feet.max() + 1)]
                if prev is not None:
                    shift = a['stride'] / a['frames']
                    for x0, x1 in prev:                                  # same paw = nearest one of similar width
                        c = [abs((y0 + y1 - x0 - x1) / 2 + shift) for y0, y1 in now if abs((y1 - y0) - (x1 - x0)) <= 2]
                        if c and min(c) < 4: worst = max(worst, min(c))
                prev = now
        if worst > 1.6: issues.append(f'planted paw slides {worst:.1f} px')
        if issues: bad += 1; out.append(f'  {name}: ' + '; '.join(issues[:4]) + (f' (+{len(issues) - 4})' if len(issues) > 4 else ''))
    print(cat['id'], 'ok' if not out else 'PROBLEMS', *out, sep='\n' if out else ' ')
sys.exit(1 if bad else 0)

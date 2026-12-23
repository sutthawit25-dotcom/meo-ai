"""The face of the Siamese, drawn anew for every key pose. The reference lost it: uneven eyes, smudged nose, no mouth.

Everything is placed around the point between the eyes, turned by the tilt of the head.
"""
import numpy as np
from scipy import ndimage as nd

rgb = lambda *c: np.array([*c, 255], 'uint8')
# only the two blues of the iris are new; everything else is a colour her coat, the bowl or the tongue already has
INK, CREAM = rgb(18, 13, 21), rgb(251, 232, 212)
MASK, SOFT, HAZE = rgb(112, 80, 72), rgb(149, 109, 97), rgb(195, 153, 136)      # seal brown of the face, its edge, and the fade into cream
IRIS, DEEP, GLOW, WHITE = rgb(88, 152, 226), rgb(46, 96, 176), rgb(150, 206, 240), rgb(255, 255, 250)
LIP, TONGUE, MOUTH = rgb(34, 25, 31), rgb(236, 130, 130), rgb(176, 56, 64)

# pose: between the eyes (x, y), tilt in degrees, distance of an eye from the middle, look of the eyes, mouth
FACES = {'idle': (35.5, 26.0, -6, 8.6, 'open', 'smile'), 'sit': (25.3, 25.8, -7, 7.8, 'open', 'smile'), 'walk': (45.4, 25.0, -7, 7.8, 'open', 'smile'),
         'blink': (34.0, 26.6, -4, 8.0, 'closed', 'smile'), 'happy': (26.4, 25.4, -6, 7.4, 'happy', 'laugh'), 'sad': (34.6, 25.4, -5, 7.4, 'sad', 'sad'),
         'jump': (37.0, 21.6, -12, 7.4, 'open', 'smile'), 'sleep': (25.0, 25.4, 4, 7.4, 'closed', 'smile')}


def redraw(p, name):
    """Returns the pose with its new face, the boxes of the eyes and the middle of the mouth."""
    x, y, tilt, gap, eyes, mouth = FACES[name]; p = p.copy(); h, w = p.shape[:2]; Y, X = np.mgrid[0:h, 0:w]; a = np.radians(tilt); c, s = np.cos(a), np.sin(a)
    u, v = c * (X - x) + s * (Y - y), -s * (X - x) + c * (Y - y)                       # face coordinates of every pixel
    at = lambda du, dv: (x + c * du - s * dv, y + s * du + c * dv)
    on = p[..., 3] > 0; deep = nd.binary_erosion(np.pad(on, 1), iterations=3)[1:-1, 1:-1]
    p[deep & ((u / 15.5) ** 2 + ((v - 1.5) / 10.5) ** 2 <= 1)] = CREAM
    # the mask: a narrow bridge that opens into a round muzzle
    d = np.minimum(np.hypot(u / 3.4, (v + .8) / 5.8), np.hypot(u / 7.4, (v - 5.4) / 4.9))
    for limit, colour in ((1.22, HAZE), (1.04, SOFT), (.86, MASK)): p[deep & (d <= limit)] = colour
    boxes = []
    for side in (-1, 1):
        ex, ey = at(side * gap, 0); wide, tall = 8, 8; x0, y0 = int(round(ex - wide / 2)), int(round(ey - tall / 2)); boxes.append((x0, y0, wide, tall))
        if eyes == 'open': eye(p, x0, y0)
        else: lid(p, x0, y0 + 4, eyes, side)
    nx, ny = (int(round(q)) for q in at(0, 4.2))
    p[ny, nx - 1:nx + 2] = LIP; p[ny + 1, nx] = LIP
    if mouth == 'laugh':
        for j, r in enumerate((3, 3, 2, 1)): p[ny + 2 + j, nx - r:nx + r + 1] = MOUTH if j == 0 else TONGUE; p[ny + 2 + j, [nx - r - 1, nx + r + 1]] = LIP
        p[ny + 6, nx - 1:nx + 2] = LIP
    else:
        p[ny + 2, nx] = LIP; low = ny + 3
        for k in ((-2, 0), (-1, 0), (1, 0), (2, 0), (-3, -1), (3, -1)) if mouth == 'smile' else ((-1, 0), (0, 0), (1, 0), (-2, 1), (2, 1)): p[low + k[1], nx + k[0]] = LIP
    return p, tuple(boxes), (nx, ny + 4)


EYE = ('..####..',
       '.##KK##.',
       '#WWKKdd#',
       '#WWKKid#',
       '#iKKKii#',
       '#iiKKgi#',
       '.#iggg#.',
       '..####..')


def eye(p, x, y):
    look = {'#': INK, 'k': INK, 'K': INK, 'W': WHITE, 'd': DEEP, 'i': IRIS, 'g': GLOW}
    for j, row in enumerate(EYE):
        for i, q in enumerate(row):
            if q != '.': p[y + j, x + i] = look[q]


def lid(p, x, y, kind, side):
    """Closed eyes: happy arcs up, resting ones hang down, sad ones slope to the outside."""
    for i in range(8):
        k = abs(i - 3.5) / 3.5; j = {'happy': round(2 * k * k), 'closed': -round(1.6 * k * k)}.get(kind, round(side * (i - 3.5) * .42)); p[y + j, x + i] = INK
        if k < .8: p[y + j + 1, x + i] = INK

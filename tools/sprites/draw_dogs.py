"""Step 2c: key poses of the dogs. Bodies come from the ginger cat's poses (so every leg moves exactly as well), repainted
as a dog's coat; heads, ears, muzzles and tails are drawn here as smooth shapes and brought down to whole pixels.

Coordinates of a head are sprite pixels around its centre, looking a little to the right.
Run:  python3 draw_dogs.py   (writes keyposes/<dog>/*.png and keyposes/dogs.json)
"""
import json, os
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
SS = 10                                       # drawing resolution per sprite pixel
INK = np.array([10, 8, 8, 255], 'uint8')
rgb = lambda c: np.array([*c, 255], 'uint8')
mix = lambda a, b, t: tuple(int(round(x + (y - x) * t)) for x, y in zip(a, b))

# coat: high, base, low and line tones of the fur; white: light parts; ear, inner ear.
DOGS = {
    'corgi': dict(name='คอร์กี้', order=10, legs=-3, fur=((236, 166, 94), (216, 138, 68), (182, 104, 48), (118, 62, 32)), white=((255, 250, 242), (234, 216, 200)), ear=(206, 126, 62), inner=(240, 184, 168), long=1),
    'dalmatian': dict(name='ดัลเมเชี่ยน', order=11, legs=2, fur=((255, 253, 250), (246, 242, 240), (218, 211, 212), (140, 130, 138)), white=((255, 253, 250), (226, 219, 220)), ear=(64, 58, 66), inner=(64, 58, 66), spots=(52, 46, 54)),
    'pomeranian': dict(name='ปอม', order=12, fur=((250, 192, 118), (234, 158, 82), (204, 122, 56), (138, 76, 36)), white=((255, 238, 208), (246, 210, 162)), ear=(216, 134, 66), inner=(238, 176, 152), long=3),
    'golden': dict(name='โกลเด้น', order=13, fur=((252, 216, 146), (238, 190, 112), (212, 156, 82), (142, 94, 46)), white=((255, 242, 212), (247, 220, 174)), ear=(204, 142, 74), inner=(204, 142, 74), long=2),
}
# ginger pose -> head centre x, y, size, angle, how far the face is turned; crop of legs is per dog
POSES = {'idle': (34.5, 21.5, 1.0, -4, 3.5), 'blink': (29.5, 21.5, 1.0, -4, 3.5), 'sit': (25.5, 21.5, 1.0, -2, 2.5), 'walk': (47.5, 20.5, .95, 0, 6.5),
         'sleep': (15.5, 17.5, .84, 4, -2), 'jump': (34.5, 19.5, .92, -16, 4.5), 'play': (31, 19.5, .84, -8, 4), 'happy': (24, 24.0, 1.02, -3, 1.5), 'sad': (24.5, 20.5, .95, 4, 3)}
CATTAIL = {'idle': [(0, 32, 15, 61)], 'happy': [(0, 44, 9, 63)], 'walk': [(0, 18, 12, 37), (12, 18, 16, 28)], 'jump': [(0, 20, 13, 37)], 'play': [(0, 10, 9, 28)]}
# where the tail grows out of the body, and its direction in degrees (90 = up, 180 = back)
TAIL = {'idle': (15, 52, 150), 'happy': (10, 55, 150), 'blink': (6, 51, 150), 'sit': (6, 51, 150), 'sad': (5, 45, 160), 'walk': (13, 29, 118), 'jump': (12, 33, 150), 'play': (8, 26, 115)}


# ---------------------------------------------------------------- shapes
def curve(pts, n=10):
    """Closed smooth outline through the points."""
    p = np.array(pts, float); k = len(p); out = []
    for i in range(k):
        a, b, c, d = p[i - 1], p[i], p[(i + 1) % k], p[(i + 2) % k]
        for u in np.linspace(0, 1, n, endpoint=False):
            out.append(.5 * ((2 * b) + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u ** 3))
    return np.array(out)


def oval(x, y, rx, ry, n=48, fluff=0.0, k=0, phase=0.0):
    a = np.linspace(0, 2 * np.pi, n if not k else k * 8, endpoint=False)
    r = 1 + (fluff * (np.abs(np.sin(k * a / 2 + phase)) ** .8 - .5) if k else 0)
    return np.stack([x + rx * r * np.cos(a), y + ry * r * np.sin(a)], 1)


class Canvas:
    """Paints shapes one layer at a time; every layer gets its own one-pixel outline."""
    def __init__(self, w, h): self.w, self.h = w, h; self.px = np.zeros((h, w, 4), 'uint8')

    def mask(self, poly):
        im = Image.new('L', (self.w * SS, self.h * SS)); ImageDraw.Draw(im).polygon([tuple(q) for q in (np.asarray(poly) * SS)], fill=255)
        return np.asarray(im).reshape(self.h, SS, self.w, SS).mean((1, 3)) / 255

    def layer(self, shape, colour, parts=(), line=None, ink=True, seam=True):
        """parts: (polygon, colour, threshold) painted inside the shape. line: outline colour where the layer lies on the drawing so far."""
        m = np.max([self.mask(s) for s in (shape if isinstance(shape, list) else [shape])], 0) >= .5; col = np.zeros((self.h, self.w, 4), 'uint8'); col[m] = rgb(colour)
        for poly, c, *t in parts:
            q = (self.mask(poly) if not isinstance(poly, np.ndarray) or poly.ndim == 2 and poly.shape[1] == 2 else poly) >= (t[0] if t else .5); col[q & m] = rgb(c)
        before = self.px[..., 3] > 0; edge = m & ~nd.binary_erosion(np.pad(m, 1))[1:-1, 1:-1]; free = nd.binary_dilation(~(before | m)) if ink else np.zeros_like(m)
        self.px[m] = col[m]
        if seam and line is not None: self.px[edge & ~free] = rgb(line)
        self.px[edge & free] = INK
        return m


def turn(pts, cx, cy, s, deg):
    a = np.radians(deg); p = np.asarray(pts, float) * s; c, n = np.cos(a), np.sin(a)
    return np.stack([cx + c * p[:, 0] - n * p[:, 1], cy + n * p[:, 0] + c * p[:, 1]], 1)


# ---------------------------------------------------------------- heads
def head(cv, dog, at, eyes=None, mouth=None, behind=False):
    """Draws a head on the canvas. Returns where the eyes and the mouth are."""
    d = DOGS[dog]; cx, cy, s, deg, t = at; T = lambda p: turn(p, cx, cy, s, deg); hi, base, low, line = d['fur']; light, shade = d['white']; flip = -1 if t < 0 else 1; far = min(1.0, abs(t) / 8)
    ear_, inner = d['ear'], d['inner']; dark = mix(ear_, line, .45)
    def side(pts, sgn, narrow=1.0): return [(sgn * x * narrow, y) for x, y in pts]
    near_s, far_s = (-1, 1) if t >= 0 else (1, -1)

    if dog == 'corgi':
        ear = [(16.5, -4), (18.5, -15), (16.8, -23), (13.5, -24), (8.5, -18.5), (4.5, -11)]; hole = [(15.2, -7), (16.6, -15), (15.4, -20.5), (13.4, -20.8), (10.2, -16), (8, -10)]
        for sg, nw in ((far_s, 1 - .16 * far), (near_s, 1.0)):
            cv.layer(T(curve(side(ear, sg, nw))), ear_, [] if behind else [(T(curve(side(hole, sg, nw))), inner)], line=line)
        skull = curve([(-18.6, 3), (-17.2, -7), (-9.5, -13.4), (0, -14.4), (9.5, -13.4), (17.2, -7), (18.6, 3), (17.6, 8), (18.2, 11), (14.6, 11.6), (13, 14.4), (9, 14), (5.4, 16), (0, 15.4), (-5.4, 16), (-9, 14), (-13, 14.4), (-14.6, 11.6), (-18.2, 11), (-17.6, 8)], 6)
        blaze = curve([(t - 1.6, -15), (t + 1.6, -15), (t + 2.4, -4), (t + 6.5, 2.4), (t + 12.5, 5.5), (t + 13.5, 12), (t + 5, 17), (t - 5, 17), (t - 13.5, 12), (t - 12.5, 5.5), (t - 6.5, 2.4), (t - 2.4, -4)])
        parts = [(T(oval(-3, -8, 12, 6)), hi)] + ([] if behind else [(T(blaze), light), (T(oval(t, 13, 8, 3)), shade)])
        cv.layer(T(skull), base, parts, line=line)
    elif dog == 'pomeranian':
        ear = [(13.6, -8), (14.8, -16), (12.6, -19.5), (8.6, -17), (5.5, -10)]; hole = [(12.2, -10), (12.8, -14.8), (11.4, -16.6), (9.2, -14.8), (8.2, -11)]
        for sg in (far_s, near_s): cv.layer(T(curve(side(ear, sg))), ear_, [] if behind else [(T(curve(side(hole, sg))), inner)], line=line)
        parts = [(T(oval(-4, -7, 13, 7, fluff=.2, k=14)), hi)] + ([] if behind else [(T(oval(0, 9, 17, 8, fluff=.22, k=18)), light), (T(oval(t * .6, 0, 13.4, 11.4)), base), (T(oval(t, 6.2, 7.2, 5.2)), light), (T(oval(t, -4, 11, 4)), hi)])
        cv.layer(T(oval(0, .6, 21.4, 17.4, fluff=.20, k=22)), base if behind else mix(base, hi, .5), parts, line=line)
    else:
        gold = dog == 'golden'
        skull = curve([(-17.4, 1), (-16.4, -8), (-9.5, -13.8), (0, -14.8), (9.5, -13.8), (16.4, -8), (17.4, 1), (14.6, 9.4), (7.5, 14.8), (0, 15.6), (-7.5, 14.8), (-14.6, 9.4)]) if not gold else curve([(-17.4, 1), (-16.4, -8), (-9.5, -13.8), (-5, -14.6), (-3, -16.4), (0, -15), (3, -16), (5, -14.6), (9.5, -13.8), (16.4, -8), (17.4, 1), (16, 8), (16.6, 11.4), (12.6, 12), (10.6, 15), (6, 14.8), (3, 17), (0, 15.6), (-3, 17), (-6, 14.8), (-10.6, 15), (-12.6, 12), (-16.6, 11.4), (-16, 8)], 6)
        muzzle = T(curve([(t - 8.6, 6.4), (t - 6, 1.8), (t, .4), (t + 6, 1.8), (t + 8.6, 6.4), (t + 6.6, 12.4), (t, 14.6), (t - 6.6, 12.4)]))
        if gold: parts = [(T(oval(-3, -8, 12, 6)), hi)] + ([] if behind else [(T(oval(t, -3, 3.4, 9)), hi), (muzzle, light), (T(oval(t - 7.2, -4.6, 2.6, 1.3)), light), (T(oval(t + 7.2, -4.6, 2.6, 1.3)), light)])
        else:
            spots = [(-9, -10, 2.6, 1.9), (1.5, -11.5, 1.8, 1.5), (8.4, -8.6, 2.2, 1.7), (-14, 4, 1.7, 2.2), (14, 5.4, 1.4, 1.8), (-7.5, 12, 1.8, 1.2)] if not behind else [(-8, -9, 2.6, 2), (4, -11, 2, 1.6), (0, -1, 2.6, 2), (9, 1, 1.8, 2), (-9, 5, 2, 1.6), (4, 8, 1.8, 1.4)]
            parts = ([] if behind else [(muzzle, light), (T(oval(t, 13.4, 5, 1.5)), low)]) + [(T(oval(x, y, a, b)), d['spots']) for x, y, a, b in spots]
        cv.layer(T(skull), base, parts, line=line)
        flap = [(8.2, -14), (15, -13), (20.4, -7), (22.4, 0), (23, 5.4), (21.2, 6.2), (21, 9.6), (18.8, 8.6), (17, 10.6), (15.6, 7), (14.6, 2), (13, -5)] if gold else [(8.6, -13.8), (15.2, -13.4), (20.4, -8.4), (21.6, -1.4), (19.6, 4.4), (16, 4.4), (14.4, -1), (13, -7)]
        for sg, nw in ((far_s, 1 - .10 * far), (near_s, 1.0)): cv.layer(T(curve(side(flap, sg, nw))), ear_, [(T(curve(side([(x * .97 + .2, y * .8 - 1.6) for x, y in flap], sg, nw))), mix(ear_, hi, .22))], line=dark if gold else (24, 20, 24))
    cv.px[:] = strands(cv.px, dog, seed=11)
    if behind: return None

    gap = dict(corgi=7.8, pomeranian=6.6, golden=7.4, dalmatian=7.4)[dog]; ey = dict(corgi=-.4, pomeranian=-.6, golden=-.8, dalmatian=-1)[dog]; ew, eh = (5, 6) if dog != 'pomeranian' else (5, 5)
    E_ = []
    for sg in (-1, 1):
        (x, y), = T([(t + sg * gap * (1 - .12 * far * (sg == far_s)), ey)]); w = ew - (1 if far > .7 and sg == far_s else 0)
        E_.append((int(round(x - w / 2)), int(round(y - eh / 2)), w, eh))
    (nx, ny), = T([(t, 4.2)]); nx, ny = int(round(nx)), int(round(ny))
    for (x, y, w, h) in E_: paint_eye(cv.px, x, y, w, h, eyes)
    p = cv.px; p[ny - 1, nx - 2:nx + 3] = INK; p[ny, nx - 2:nx + 3] = INK; p[ny + 1, nx - 1:nx + 2] = INK; p[ny - 1, nx - 1] = rgb((150, 140, 148))
    my = ny + 4; lip = rgb(mix(line, (60, 40, 40), .5) if dog != 'dalmatian' else (90, 78, 84))
    p[ny + 2, nx] = lip
    if mouth == 'happy':
        for j, w in enumerate((4, 4, 4, 3, 2)):
            p[ny + 3 + j, nx - w:nx + w + 1] = rgb((150, 46, 56)) if j < 1 else rgb((240, 134, 140)) if j > 1 else rgb((196, 76, 84)); p[ny + 3 + j, nx - w - 1] = p[ny + 3 + j, nx + w + 1] = INK
        p[ny + 8, nx - 2:nx + 3] = INK; p[ny + 5:ny + 8, nx] = rgb((214, 104, 114))
    elif mouth == 'sad':
        p[ny + 3, nx - 1:nx + 2] = lip; p[ny + 4, nx - 2] = p[ny + 4, nx + 2] = lip
    else:
        p[ny + 3, nx - 1] = p[ny + 3, nx + 1] = lip; p[ny + 4, nx - 3:nx - 1] = lip; p[ny + 4, nx + 2:nx + 4] = lip; p[ny + 3, nx - 4] = p[ny + 3, nx + 4] = lip
    return dict(eyes=E_, mouth=(nx, my + 1), nose=(nx, ny))


def paint_eye(p, x, y, w, h, kind):
    from_ = [(i, j) for j in range(h) for i in range(w) if ((i + .5 - w / 2) / (w / 2 + .15)) ** 2 + ((j + .5 - h / 2) / (h / 2 + .15)) ** 2 <= 1]
    if kind == 'open':
        for i, j in from_: p[y + j, x + i] = INK
        p[y + h - 2, x + w // 2: x + w - 1] = rgb((112, 60, 40)); p[y + 1, x + 1] = rgb((255, 255, 250))
        if w >= 5: p[y + 1, x + 2] = rgb((255, 255, 250))
        return
    up = kind == 'happy'; m = y + h // 2 + (0 if up else 1)
    for i in range(w):
        k = abs((i + .5) / w - .5) * 2; j = int(round((1.6 * k * k) * (1 if up else -1))); p[m + j, x + i] = INK
        if k < .7: p[m + j + 1, x + i] = INK


# ---------------------------------------------------------------- tails
def tail(cv, dog, at, size=1.0, edge=None):
    d = DOGS[dog]; x, y, deg = at; hi, base, low, line = d['fur']; line = tuple(edge[:3]) if edge is not None else line; a = np.radians(deg); u = np.array([np.cos(a), -np.sin(a)]); n = np.array([-u[1], u[0]]) if deg > 90 else np.array([u[1], -u[0]])
    P = lambda along, off: (x + u[0] * along + n[0] * off, y + u[1] * along + n[1] * off)
    if dog == 'corgi': return cv.layer(oval(*P(3, 0), 6.0 * size, 5.6 * size, fluff=.3, k=10), base, [(oval(*P(5, 0), 3.2, 3.0), d['white'][0])], line=line)
    if dog == 'pomeranian': return cv.layer(oval(*P(8 * size, 1), 10.4 * size, 10.0 * size, fluff=.28, k=16), base, [(oval(*P(9, 2), 6.4, 5.8, fluff=.2, k=12), hi), (oval(*P(12, 3), 3.6, 3.4), d['white'][0])], line=line)
    if dog == 'golden': spine = [(0, 0, 3.0), (4, -.4, 4.4), (6, -.6, 3.8), (9, -.4, 6.0), (11, 0, 4.8), (14, .8, 6.2), (16, 1.6, 4.4), (18.5, 3, 4.6), (22, 5.4, 1.0)]
    else: spine = [(a, o, w + (.9 if edge is not None else 0)) for a, o, w in ((0, 0, 2.4), (6, -.8, 2.3), (12, -.2, 2.0), (17, 2, 1.8), (21, 5, 1.3))]
    hang = 1.5 if dog == 'golden' else 1                                                  # the feathers hang from the underside
    L = [P(s * size, o * size + (w if hang == 1 else min(w, 3.6))) for s, o, w in spine]; R = [P(s * size, o * size - w) for s, o, w in spine][::-1]
    if dog == 'golden':
        parts = [(curve([P(s * size, o * size + w * .2) for s, o, w in spine] + [P(s * size, o * size - w * .75) for s, o, w in spine][::-1]), hi)]
    else: parts = [(oval(*P(9 * size, 0), 1.7, 2.2), d['spots']), (oval(*P(17 * size, 2 * size), 1.7, 1.7), d['spots'])]
    return cv.layer(curve(L + R), base, parts, line=line)


# ---------------------------------------------------------------- coat
def coat(dog, art, white=None, where=None):
    """Repaints cat artwork: stripes vanish into three soft tones, white parts stay white, outlines stay."""
    d = DOGS[dog]; a = art.astype(int); r, g, b = a[..., 0], a[..., 1], a[..., 2]; on = a[..., 3] > 0; s = r + g + b; out = art.copy(); hi, base, low, line = map(rgb, d['fur']); light, shade = map(rgb, d['white'])
    ink = on & (s < 200); lines = on & ~ink & (s < 345); pale = on & (b > 195) & (r - b < 48); pink = on & (r > 215) & (g < 200) & (b > 160) & ~pale
    fur = on & ~ink & ~lines & ~pale; tone = nd.uniform_filter(np.where(fur, s, 480).astype(float), 5)
    out[fur] = base; out[fur & (tone > 545)] = hi; out[fur & (tone < 478)] = low; out[lines] = line; out[pale] = light; out[(pale & (s < 690)) | pink] = shade
    grey = on & (np.abs(r - g) < 14) & (np.abs(g - b) < 16) & (s > 200) & (s < 560); out[grey] = line
    if dog == 'dalmatian': spots(out, d['spots'], where)
    return out


def spots(p, colour, seed=0):
    """Dalmatian spots, spread evenly over the coat, never on an outline."""
    h, w = p.shape[:2]; on = (p[..., 3] > 0) & (p[..., :3].astype(int).sum(-1) > 560); rng = np.random.default_rng(7 + (seed or 0)); y, x = np.mgrid[0:h, 0:w]
    for j, cy in enumerate(np.arange(3, h + 6, 7.0)):
        for cx in np.arange(2 + 4 * (j % 2), w + 6, 8.0):
            X, Y = cx + rng.uniform(-1.3, 1.3), cy + rng.uniform(-1.2, 1.2); a, b = rng.uniform(1.1, 2.2), rng.uniform(1.0, 1.9)
            p[(((x - X) / a) ** 2 + ((y - Y) / b) ** 2 <= 1) & on] = rgb(colour)


def rim(p):
    on = p[..., 3] > 0; edge = on & ~nd.binary_erosion(np.pad(on, 1))[1:-1, 1:-1]; p[edge] = INK; return p


def strands(p, dog, box=None, seed=3):
    """Short strokes of lighter and darker hair, following the way the coat falls: back on the body, outwards on the head."""
    d = DOGS[dog]; n = d.get('long', 0)
    if not n: return p
    hi, base, low, line = map(rgb, d['fur']); light, shade = map(rgb, d['white']); soft = rgb(mix(d['fur'][1], d['fur'][2], .62)); h, w = p.shape[:2]; rng = np.random.default_rng(seed); q = p.copy()
    same = lambda a, *cs: any((a == c).all() for c in cs); ys, xs = np.nonzero(p[..., 3])
    for _ in range(int(len(ys) * (.034 + .016 * n))):
        k = rng.integers(len(ys)); y, x = int(ys[k]), int(xs[k])
        if box is not None and not box(x, y): continue
        c = p[y, x]
        if same(c, hi, base, low): c = [(soft, hi), (low, base)][rng.random() < .22][rng.random() < .5]; keep = (hi, base, low)
        elif same(c, light, shade): c = shade; keep = (light, shade)
        else: continue
        slope = -1 if rng.random() < .8 else 0
        for i in range(2 + (n > 1) + (rng.random() < .4)):
            X, Y = x + slope * (i // 2), y + i
            if 0 <= X < w and 0 <= Y < h and q[Y, X, 3] and same(p[Y, X], *keep): q[Y, X] = c
    return q


def tufts(p, dog, where, length):
    """Locks of hair standing out from the outline: small pointed triangles, darker underneath."""
    hi, base, low, line = map(rgb, DOGS[dog]['fur']); h, w = p.shape[:2]; on = p[..., 3] > 0; q = p.copy(); inner = nd.binary_erosion(np.pad(on, 1))[1:-1, 1:-1]
    gy, gx = np.gradient(nd.gaussian_filter(on.astype(float), 2.0)); ys, xs = np.nonzero(on & ~inner); done = np.zeros((h, w), bool); step = 5
    order = np.argsort(np.arctan2(ys - ys.mean(), xs - xs.mean()))
    for k in order:
        y, x = ys[k], xs[k]
        if not where(x, y) or done[max(0, y - step + 1):y + step, max(0, x - step + 1):x + step].any(): continue
        done[y, x] = True; g = np.array([-gx[y, x], -gy[y, x] + .05]); g /= max(1e-6, np.hypot(*g)); g = g * .8 + np.array([0, .6]); g /= np.hypot(*g)      # hair falls a little
        near = p[int(np.clip(y - round(g[1] * 2), 0, h - 1)), int(np.clip(x - round(g[0] * 2), 0, w - 1))]; c = near if near[3] and near[:3].astype(int).sum() > 200 else base
        for i in range(length + 1):
            X, Y = int(round(x + g[0] * i)), int(round(y + g[1] * i))
            for dx in ((-1, 0, 1) if i == 0 else (0,)):
                if 0 <= X + dx < w and 0 <= Y < h and (not on[Y, X + dx] or i == 0): q[Y, X + dx] = c
    new = q[..., 3] > 0; edge = nd.binary_dilation(new) & ~new; q[edge] = INK
    pit = ~(q[..., 3] > 0) & (nd.convolve((q[..., 3] > 0).astype(int), np.ones((3, 3), int), mode='constant') >= 7); q[pit] = INK
    full = np.pad(q[..., 3] > 0, 1, constant_values=False); air = nd.binary_dilation(~full, np.ones((3, 3)))[1:-1, 1:-1]            # ink only where the coat meets the air
    dark = lambda a: (a[..., 3] > 0) & (a[..., :3].astype(int).sum(-1) < 90)
    q[dark(q) & ~air & nd.binary_dilation(~on, iterations=3)] = base
    return q


def bib(cv, dog, x, y, wide, long, seed=0):
    """The full chest of a long-haired dog: a pale ruff that ends in points."""
    light, shade = DOGS[dog]['white']; pts = [(x - wide, y - 3)]; n = 5
    for i in range(n + 1):
        u = i / n; a = x - wide + 2 * wide * u; deep = long * (1 - (2 * u - 1) ** 2) + 2; pts.append((a, y + deep + 1.5))
        if i < n: pts.append((a + wide / n, y + deep - 1.5))
    m = (cv.mask(pts + [(x + wide, y - 3)]) >= .5) & (cv.px[..., 3] > 0) & (cv.px[..., :3].astype(int).sum(-1) > 60); cv.px[m] = rgb(light)
    low = m & ~np.roll(m, -1, 0); cv.px[low] = rgb(shade)


PAD = (12, 20, 12)    # rows above, columns left and right


def body(dog, name):
    art = np.array(Image.open(os.path.join(HERE, 'keyposes', 'orange', name + '.png')).convert('RGBA')); art[(art[..., 3] > 0) & (art[..., 3] < 255)] = 0
    h, w = art.shape[:2]; y, x = np.mgrid[0:h, 0:w]; cx, cy, s, deg, t = POSES[name]
    for a, b, c, e in CATTAIL.get(name, ()): art[b:e, a:c] = 0
    if name == 'sad':                                                                   # no tears
        a = art.astype(int); art[(a[..., 3] > 0) & (a[..., 2] > a[..., 0] + 3)] = (255, 245, 230, 255)
    ball = np.zeros((h, w), bool)
    if name == 'play': ball = np.hypot(x - 35.5, y - 42) < 8.6
    keep = art.copy()
    if name == 'sleep': gone = np.zeros((h, w), bool)
    else:
        jaw = cy + 13.0 * s * np.sqrt(np.clip(1 - ((x - cx) / (24 * s)) ** 2, 0, 1)); gone = (np.abs(x - cx) < 23 * s) & (y < jaw) & ~ball
        if name == 'walk':
            gone &= (x > 33) | (y < 20); gone |= (x > 50) & (y < 38)                    # nothing of the cat's chin stays behind
            art[(art[..., 2] > 195) & (x < 38)] = (252, 178, 104, 255)                    # no pale patch on the belly
            if dog == 'golden': art[(art[..., 2] > 195) & (y < 48)] = (255, 196, 128, 255)
        if name == 'jump': gone &= ~((x < 24) & (y > 26 + (24 - x) * .3))
    art[gone] = 0
    if name == 'play': art[(x < 11) & (y < 23)] = 0; art[(x > 8) & (x < 19) & (y < 19)] = 0
    if name != 'play':                                                                  # crumbs of the cat's outline
        for _ in range(3): thin = (art[..., 3] > 0) & (nd.convolve((art[..., 3] > 0).astype(int), np.ones((3, 3), int), mode='constant') < 4); art[thin] = 0
    lab, k = nd.label(art[..., 3] > 0); big = np.bincount(lab.ravel(), minlength=k + 1); big[0] = 0; art[(lab != big.argmax()) & ~ball] = 0
    out = coat(dog, art, where=len(name)); out[ball & (keep[..., 3] > 0)] = keep[ball & (keep[..., 3] > 0)]
    if name == 'sleep':                                                                 # the cat's ear and face disappear under fur
        a = keep.astype(int); inside = (a[..., 3] > 0) & (x > 17) & (x < 28) & (y > 2) & (y < 14); out[inside] = rgb(DOGS[dog]['fur'][1])
    return out


def pad(p): return np.pad(p, ((PAD[0], 0), (PAD[1], PAD[2]), (0, 0)))


def build(dog):
    out, info = {}, {}
    for name, at in POSES.items():
        b = pad(body(dog, name)); H, W = b.shape[:2]; cv = Canvas(W, H); at = (at[0] + PAD[1], at[1] + PAD[0], *at[2:])
        if name in TAIL: x, y, deg = TAIL[name]; tail(cv, dog, (x + PAD[1], y + PAD[0], deg), .82 if name in ('play', 'jump') else 1.0)
        b = rim(b)
        long = DOGS[dog].get('long', 0); b = strands(b, dog, seed=len(name) + 5)
        if long:                                                                        # legs and paws keep their clean outline: they are what moves
            floor = H - (15 if name == 'walk' else 11)
            b = tufts(b, dog, lambda x, y: y < floor and not (name == 'walk' and y > PAD[0] + 40), 1 if long == 1 else 2)
        m = b[..., 3] > 0; cv.px[m] = b[m]
        eyes = {'idle': 'open', 'sit': 'open', 'walk': 'open', 'play': 'open', 'jump': 'happy', 'happy': 'happy'}.get(name, 'closed')
        if long and name in ('idle', 'blink', 'sit', 'happy', 'sad'): bib(cv, dog, at[0] + at[4] * .5, at[1] + 13, 8.5 + long, 6 + 2 * long)
        f = head(cv, dog, at, eyes, {'happy': 'happy', 'jump': 'happy', 'play': 'happy', 'sad': 'sad'}.get(name))
        if name == 'play': q = pad(body(dog, name)); ball = np.zeros((H, W), bool); yy, xx = np.mgrid[0:H, 0:W]; ball = (np.hypot(xx - 35.5 - PAD[1], yy - 42 - PAD[0]) < 8.6) & (q[..., 3] > 0); cv.px[ball] = q[ball]
        out[name] = cv.px; info[name] = dict(eyes=f['eyes'], mouth=f['mouth'], nose=f['nose'])
    return out, info


def crop(p):
    ys, xs = np.nonzero(p[..., 3]); return p[ys.min():, xs.min():xs.max() + 1], int(xs.min()), int(ys.min())


def main():
    data = {}
    for dog in DOGS:
        poses, info = build(dog); d = os.path.join(HERE, 'keyposes', dog); os.makedirs(d, exist_ok=True); data[dog] = {}
        for n, p in poses.items():
            q, x0, y0 = crop(p)
            if n == 'walk': k = DOGS[dog].get('legs', 0); q = q[:k] if k < 0 else np.pad(q, ((0, k), (0, 0), (0, 0)))      # the legs are drawn later, from the hips down to the floor
            Image.fromarray(q).save(os.path.join(d, n + '.png'))
            move = lambda pt: [int(pt[0] - x0), int(pt[1] - y0)]
            data[dog][n] = dict(shift=[PAD[1] - x0, PAD[0] - y0], eyes=[[*move(e), e[2], e[3]] for e in info[n]['eyes']], mouth=move(info[n]['mouth']), nose=move(info[n]['nose']))
    json.dump(data, open(os.path.join(HERE, 'keyposes', 'dogs.json'), 'w'), indent=1)


if __name__ == '__main__': main()

"""Step 2: key poses -> animation frames, sprite sheets, manifest.json.

Everything here moves whole pixels only (no rotation, scaling or blending), so
frames stay crisp and only ever contain palette colours from the key poses.
Run:  python3 extract.py && python3 build.py
"""
import json, os
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
W, H, BASE, CX = 96, 72, 70, 48          # frame size, ground line, centre column
INK = np.array([10, 8, 8, 255], 'uint8')
CREAM = np.array([252, 239, 228, 255], 'uint8')

# pose: (column that sits on the frame centre, head-top anchor, neck anchor, head tilt in degrees)
META = {
    'idle': (25, (24, 7), (25, 39), 0), 'blink': (27, (26, 8), (27, 39), 0), 'sit': (25, (24, 6), (25, 37), 0),
    'walk1': (32, (45, 7), (43, 34), 0), 'walk3': (29, (41, 7), (39, 34), 0),
    'run1': (36, (55, 10), (45, 33), 0), 'run2': (42, (62, 8), (53, 33), 0),
    'sleep': (38, (56, 11), (44, 32), 15), 'jump1': (34, (52, 6), (44, 28), 5), 'jump2': (31, (44, 6), (39, 30), 0),
    'play1': (33, (35, 7), (35, 35), 0), 'play2': (29, (40, 8), (32, 34), 8), 'groom': (22, (20, 8), (24, 36), 0),
    'happy': (34, (32, 8), (36, 37), -10), 'sad': (21, (21, 7), (21, 36), 0), 'curious': (24, (18, 7), (27, 34), -20),
    'surprised': (27, (24, 7), (30, 33), -5), 'eating': (33, (21, 8), (34, 30), 0), 'listening': (32, (31, 9), (38, 33), -10),
    'thinking': (20, (18, 8), (24, 34), -12), 'talking': (30, (28, 6), (34, 32), -12), 'back': (22, (20, 7), (22, 24), 0),
    'dragged': (28, (22, 9), (30, 34), 10), 'alert': (27, (24, 6), (31, 32), -8), 'angry': (30, (17, 7), (24, 32), 5),
    'confused': (26, (16, 9), (26, 34), -25), 'excited': (25, (18, 7), (19, 25), 0),
}


class Frame:
    def __init__(self, px, head, neck, tilt):
        self.px, self.head, self.neck, self.tilt = px, tuple(head), tuple(neck), tilt

    def copy(self): return Frame(self.px.copy(), self.head, self.neck, self.tilt)

    def shift(self, dx=0, dy=0, box=None, keep=False):
        """Move a rectangle of pixels. keep=True leaves the old pixels in place (stretch)."""
        f = self.copy(); x0, y0, x1, y1 = box or (0, 0, W, H)
        part = self.px[y0:y1, x0:x1].copy()
        if not keep: f.px[y0:y1, x0:x1] = 0
        for y, x in zip(*np.nonzero(part[..., 3])):
            Y, X = y + y0 + dy, x + x0 + dx
            if 0 <= Y < H and 0 <= X < W: f.px[Y, X] = part[y, x]
        inside = lambda p: x0 <= p[0] < x1 and y0 <= p[1] < y1
        if inside(self.head): f.head = (self.head[0] + dx, self.head[1] + dy)
        if inside(self.neck): f.neck = (self.neck[0] + dx, self.neck[1] + dy)
        return f


def key(name):
    return np.array(Image.open(os.path.join(HERE, 'keyposes', name + '.png')).convert('RGBA'))


def put(px, *pts, c=INK):
    for x, y in pts: px[y, x] = c


def retouch(P):
    """Hand fixes for details the reference lost (cropped ear, eye highlights, kibble colour)."""
    white = np.array([255, 255, 250, 255], 'uint8')
    for n, pts in {'idle': [(17, 25), (16, 25), (31, 25), (32, 25)], 'sit': [(18, 23), (17, 23), (30, 23), (31, 23)],
                   'walk1': [(51, 21), (52, 21)], 'walk3': [(48, 22), (47, 22)], 'run1': [(57, 23), (58, 23)], 'run2': [(70, 21), (71, 21)],
                   'surprised': [(23, 18), (24, 18), (36, 17), (37, 17)], 'alert': [], 'listening': [(35, 19), (36, 19)],
                   'thinking': [(31, 20)], 'curious': []}.items():
        put(P[n], *pts, c=white)
    e = P['eating']; reg = e[31:36, 8:27]
    red = (reg[..., 0].astype(int) - reg[..., 1] > 70)
    reg[red] = [132, 84, 56, 255]
    t, s = P['talking'], P['surprised']
    t[0:7, 34:] = 0
    ear = s[0:13, 29:42]; m = ear[..., 3] > 0
    m &= np.add.outer(np.arange(13), 0 * np.arange(13)) < 11
    t[0:13, 34:47][m] = ear[m]
    t[0:7, 46:] = 0
    P['dragged'][:11, 54:] = 0


KEY = {}


def pose(name):
    cx, head, neck, tilt = META[name]; a = KEY[name]; h, w = a.shape[:2]
    px = np.zeros((H, W, 4), 'uint8'); ox, oy = CX - cx, BASE - h
    px[oy:oy + h, max(0, ox):ox + w] = a[:, max(0, -ox):W - ox]
    f = Frame(px, (head[0] + ox, head[1] + oy), (neck[0] + ox, neck[1] + oy), tilt); f.o = (ox, oy); return f


# ---------------------------------------------------------------- soft rig
# Motion comes from smooth displacement fields sampled per whole pixel: neighbouring pixels step at
# different moments, so fur, tail and ears flow instead of moving as blocks. Colours never blend.
YY, XX = np.mgrid[0:H, 0:W].astype(float)
TAU = 2 * np.pi
sin = lambda t, phase=0.0: float(np.sin(TAU * (t + phase)))
up01 = lambda t, phase=0.0: 0.5 - 0.5 * float(np.cos(TAU * (t + phase)))   # 0..1..0 over one loop


def smooth(x): x = np.clip(x, 0, 1); return x * x * (3 - 2 * x)
def ease(t): return float(smooth(np.array(t)))
def lerp_keys(t, keys):
    """Eased interpolation through [(time, value), ...]."""
    for (t0, v0), (t1, v1) in zip(keys, keys[1:]):
        if t <= t1: return v0 + (v1 - v0) * ease((t - t0) / max(1e-6, t1 - t0))
    return keys[-1][1]


def warp_px(px, dx, dy):
    sx = np.floor(XX - dx + 0.499).astype(int); sy = np.floor(YY - dy + 0.499).astype(int)  # not rint: half-to-even tears rows
    ok = (sx >= 0) & (sx < W) & (sy >= 0) & (sy < H)
    out = np.zeros_like(px); out[ok] = px[sy[ok], sx[ok]]; return out


# pose: (x0, y0, x1, y1 of the tail, pivot where it joins the body), in pose pixels
TAILS = {
    'idle': (-3, 42, 10, 70, (10, 56)), 'blink': (-3, 43, 11, 70, (11, 57)), 'sit': (-3, 41, 10, 70, (10, 55)),
    'walk1': (-3, 0, 14, 31, (13, 30)), 'happy': (-3, 32, 17, 52, (17, 49)), 'surprised': (-3, 33, 12, 55, (12, 50)),
    'listening': (-3, 23, 11, 44, (11, 42)), 'talking': (-3, 31, 14, 54, (14, 49)), 'excited': (40, 34, 60, 50, (40, 48)),
    'play1': (-3, 27, 15, 42, (15, 37)), 'play2': (-3, 6, 11, 28, (7, 29)), 'back': (39, 26, 60, 46, (38, 42)),
    'confused': (-3, 33, 11, 54, (12, 50)),
}


TAIL_EXTRA = {}   # more boxes for tails that do not fit in one


def rig(name, bob=0.0, sway=0.0, tilt=0.0, tail=0.0, curl=0.0, squash=0.0, lean=0.0, lift=0.0, blobs=(), src=None, extra=None):
    """One frame of a pose. Units are sprite pixels.
    bob/sway: head offset, fading to zero at the feet.  tilt: head rotation.  tail/curl: tail angle at base/tip (deg).
    squash: >0 flattens, <0 stretches (fraction).  lean: horizontal shear.  lift: whole cat off the ground.
    blobs: (x, y, radius, dx, dy) local soft pushes for ears, paws and toys."""
    f = pose(name); ox, oy = f.o; px = f.px if src is None else src
    base = f.copy(); foot = BASE - 1; neck = base.neck[1]
    tail_layer = None
    if name in TAILS and (tail or curl):
        x0, y0, x1, y1, (pvx, pvy) = TAILS[name]
        m = (XX >= x0 + ox) & (XX < x1 + ox) & (YY >= y0 + oy) & (YY < y1 + oy)
        for a0, b0, a1, b1 in TAIL_EXTRA.get(name, ()): m |= (XX >= a0 + ox) & (XX < a1 + ox) & (YY >= b0 + oy) & (YY < b1 + oy)
        tail_layer = np.where(m[..., None], px, 0).astype('uint8'); px = np.where(m[..., None], 0, px).astype('uint8')
    # head/upper body weight: 0 at the feet, 1 from the neck up
    w = smooth((foot - YY) / max(1, foot - neck)); hw = smooth((neck + 4 - YY) / 10)
    hx = base.head[0]
    dx = sway * w - tilt * (YY - neck) * hw + lean * (foot - YY)
    dy = bob * w + tilt * (XX - hx) * hw + squash * (foot - YY) - lift
    dx = dx + squash * 0.55 * (XX - CX)                             # keep the volume
    for bx, by, r, bdx, bdy in blobs:
        g = np.exp(-(((XX - bx - ox) ** 2 + (YY - by - oy) ** 2) / (r * r)) ** 1.5)
        dx = dx + g * bdx; dy = dy + g * bdy
    if extra is not None:
        ex, ey = extra(f); dx = dx + ex; dy = dy + ey
    out = warp_px(px, dx, dy)
    if tail_layer is not None:
        PX, PY = pvx + ox, pvy + oy; ix, iy = int(np.clip(PX, 0, W - 1)), int(np.clip(PY, 0, H - 1))
        ax, ay = PX + round(dx[iy, ix]), PY + round(dy[iy, ix])
        d = np.hypot(XX - ax, YY - ay); D = 26.0
        ang = np.radians((tail + curl * np.clip(d / D, 0, 1)) * np.clip(d / 8, 0, 1))
        c, s_ = np.cos(ang), np.sin(ang); rx, ry = XX - ax, YY - ay
        t = warp_px(tail_layer, XX - (PX + c * rx + s_ * ry), YY - (PY - s_ * rx + c * ry))
        # a turned one-pixel outline can open up: close gaps with ink
        solid = t[..., 3] > 0
        n4 = sum(np.roll(solid, k, a).astype(int) for k, a in ((1, 0), (-1, 0), (1, 1), (-1, 1)))
        t[~solid & (n4 >= 3)] = INK
        hole = out[..., 3] == 0; out[hole] = t[hole]
    at = lambda p: (p[0] + round(float(dx[int(np.clip(p[1], 0, H - 1)), int(np.clip(p[0], 0, W - 1))])), p[1] + round(float(dy[int(np.clip(p[1], 0, H - 1)), int(np.clip(p[0], 0, W - 1))])))
    return Frame(out, at(base.head), at(base.neck), base.tilt)


def loop(n, fn): return [fn(i / n) for i in range(n)]


def twitch(t, at, length=0.12):
    """Quick there-and-back pulse once per loop."""
    u = (t - at) / length
    return float(np.sin(np.pi * u)) if 0 <= u <= 1 else 0.0


# ---------------------------------------------------------------- legs
def limb(px, hip, foot, fill, below, bend=0.0, r0=4.5, r1=3.6):
    """Two-part leg with a soft joint and a paw. Outlined only under `below`, so it joins the body."""
    ax, ay = hip; bx, by = foot
    mx, my = (ax + bx) / 2 + bend, (ay + by) / 2
    d = np.full((H, W), 99.0)
    for (px0, py0, ra), (px1, py1, rb) in (((ax, ay, r0), (mx, my, (r0 + r1) / 2)), ((mx, my, (r0 + r1) / 2), (bx, by, r1))):
        L = max(0.01, (px1 - px0) ** 2 + (py1 - py0) ** 2)
        t = np.clip(((XX - px0) * (px1 - px0) + (YY - py0) * (py1 - py0)) / L, 0, 1)
        d = np.minimum(d, np.hypot(XX - px0 - t * (px1 - px0), YY - py0 - t * (py1 - py0)) - (ra + (rb - ra) * t))
    shape = (d <= 0) | (np.hypot((XX - bx - 1) / 1.25, YY - by + 0.3) <= 3.1)
    shape &= YY <= round(by) + 2
    core = shape & np.roll(shape, 1, 0) & np.roll(shape, -1, 0) & np.roll(shape, 1, 1) & np.roll(shape, -1, 1)
    edge = shape & ~core
    px[core] = fill
    px[edge & (YY >= below)] = INK
    px[edge & (YY < below) & (px[..., 3] == 0)] = INK
    if fill[0] > 200: px[core & ~np.roll(core, 1, 1) & (YY > below)] = [230, 205, 188, 255]


FAR = np.array([150, 122, 106, 255], 'uint8')
FARC = np.array([206, 182, 164, 255], 'uint8')


def torso(lid=None):
    """Side view without legs."""
    base = pose('walk1'); ox, oy = base.o; p = (lid if lid is not None else base.px).copy()
    p[oy + 43:, :] = 0; p[oy + 37:, :ox + 11] = 0; p[oy + 38:, ox + 47:] = 0
    p[oy + 43, ox + 12:ox + 47] = INK
    p[oy + 42, ox + 41:ox + 49] = CREAM
    return p, (ox, oy)


STANCE = 0.55
def step(p, reach, lift):
    """Foot path: planted and sliding back at ground speed, then swinging forward in an arc."""
    p %= 1.0
    if p < STANCE: return reach * (1 - 2 * p / STANCE), 0.0
    u = (p - STANCE) / (1 - STANCE)
    return reach * (-1 + 2 * ease(u)), lift * float(np.sin(np.pi * u)) ** 0.8


def walk_frames(lid=None, n=16):
    body, (ox, oy) = torso(lid)
    def frame(t):
        bob = -0.9 * float(np.cos(2 * TAU * t)); pitch = 0.012 * sin(2 * t, 0.12)
        b = rig('walk1', src=body, bob=0.8 * sin(2 * t, -0.08), tilt=0.02 * sin(2 * t, 0.2), tail=7 * sin(t), curl=16 * sin(t, -0.18),
                blobs=[(37, 4, 7, -0.9 * up01(2 * t, 0.3), 0.7 * up01(2 * t, 0.3))])
        shear = np.rint(bob + pitch * (XX - CX) * 4)
        bp = warp_px(b.px, 0, shear)
        q = np.zeros_like(bp); g = BASE - 3
        for hx, ph, bend in ((ox + 41, 0.5, 1.5), (ox + 19, 0.75, -1.5)):
            dx, up = step(t + ph, 8, 5); limb(q, (hx, oy + 40 + bob), (hx + dx, g - 1 - up), FAR, oy + 40, bend * up / 5)
        m = bp[..., 3] > 0; q[m] = bp[m]
        for hx, ph, bend in ((ox + 45, 0.0, 2.0), (ox + 13, 0.25, -2.0)):
            dx, up = step(t + ph, 8, 5); limb(q, (hx, oy + 38 + bob), (hx + dx, g - up), CREAM, oy + 42 + round(bob), bend * up / 5)
        k = int(round(bob))
        return Frame(q, (b.head[0], b.head[1] + k), (b.neck[0], b.neck[1] + k), 0)
    return loop(n, frame)


def run_frames(n=12):
    body, (ox, oy) = torso()
    def frame(t):
        ext = float(np.cos(TAU * (t - 0.30)))                       # +1 stretched out, -1 gathered
        air = 3.2 * up01(2 * t, 0.10); pitch = 0.055 * float(np.cos(TAU * (t - 0.08)))
        b = rig('walk1', src=body, bob=1.2 * sin(t, 0.1), tail=-26 + 6 * sin(t), curl=-14 + 16 * sin(t, -0.2),
                blobs=[(37, 4, 8, -2.0 - ext, 1.6), (58, 4, 6, -1.0, 1.0)])
        sx = 0.075 * ext; piv = CX
        dx = sx * (XX - piv); dy = -air - pitch * (XX - piv) + 1.2 * ext * np.exp(-((XX - ox - 28) / 12) ** 2)
        bp = warp_px(b.px, dx, dy); at = lambda x, y: (x + sx * (x - piv), y - air - pitch * (x - piv))
        q = np.zeros_like(bp); g = BASE - 3
        def gallop(ph):
            c, s_ = float(np.cos(TAU * (t - ph))), float(np.sin(TAU * (t - ph)))
            return 13 * c, max(0.0, -s_) * 8 + air * 0.8 + max(0, abs(c) - 0.75) * 9
        for hx, hy, ph, bend in ((ox + 42, oy + 39, 0.38, 3.0), (ox + 18, oy + 39, 0.92, -3.0)):
            fx, up = gallop(ph); limb(q, at(hx, hy), (hx + fx, g - 1 - up), FAR, 0, bend * (0.3 + up / 10))
        m = bp[..., 3] > 0; q[m] = bp[m]
        for hx, hy, ph, bend in ((ox + 45, oy + 38, 0.30, 3.0), (ox + 14, oy + 38, 0.84, -3.0)):
            fx, up = gallop(ph); h = at(hx, hy); limb(q, h, (hx + fx, g - up), CREAM, h[1] + 4, bend * (0.3 + up / 10))
        h, k = at(*b.head), at(*b.neck)
        return Frame(q, (round(h[0]), round(h[1])), (round(k[0]), round(k[1])), 0)
    return loop(n, frame)


def front_frames(lid=None, n=16):
    """Walking toward the viewer: idle head and chest on four stepping legs, tail up behind."""
    base = pose('idle'); ox, oy = base.o; src = (lid if lid is not None else base.px).copy()
    src[oy + 51:, :] = 0; src[oy + 39:, :ox + 11] = 0; src[oy + 39:, ox + 39:] = 0
    for y in range(oy + 40, oy + 51):                                # close the cut sides with outline
        xs = np.nonzero(src[y, :, 3])[0]
        if len(xs): src[y, xs[0]] = src[y, xs[-1]] = INK
    side = KEY['walk1'][3:30, :15]
    def frame(t):
        roll = sin(t); bob = -0.8 * float(np.cos(2 * TAU * t))
        q = np.zeros_like(src)
        tl = np.zeros_like(src); tl[oy + 17:oy + 44, ox + 31:ox + 46] = side[:, ::-1]
        rx, ry = XX - (ox + 33), YY - (oy + 44); d = np.hypot(rx, ry)
        a = np.radians((6 * roll + 14 * sin(t, -0.2) * np.clip(d / 26, 0, 1)) * np.clip(d / 6, 0, 1))
        q = warp_px(tl, rx - (np.cos(a) * rx + np.sin(a) * ry), ry - (-np.sin(a) * rx + np.cos(a) * ry))
        g = BASE - 3
        def foot(ph): u = (t + ph) % 1; return (4.5 * float(np.sin(np.pi * (u - .5) * 2)) if u > .5 else 0.0)
        for hx, ph in ((ox + 15, 0.0), (ox + 34, 0.5)):
            up = foot(ph); limb(q, (hx + roll * .5, oy + 47 + bob), (hx, g - 2 - up), FAR, 0, 0, 4.2, 3.4)
        b = rig('idle', src=src, bob=bob * 0.6, sway=1.1 * roll, tilt=0.02 * roll)
        bp = warp_px(b.px, np.rint(0.6 * roll), np.rint(bob * .5)); m = bp[..., 3] > 0; q[m] = bp[m]
        for hx, ph in ((ox + 20, 0.5), (ox + 30, 0.0)):
            up = foot(ph); limb(q, (hx + roll * .5, oy + 47 + bob), (hx, g - up), CREAM, oy + 50, 0, 4.4, 3.9)
        return Frame(q, b.head, b.neck, 0)
    return loop(n, frame)


# ---------------------------------------------------------------- eyelids
FUR = np.array([152, 124, 106, 255], 'uint8')
EYES = {'idle': ((11, 20, 23, 32), (28, 37, 22, 32)), 'sit': ((11, 20, 21, 31), (28, 36, 21, 30)), 'walk1': ((46, 54, 19, 28),),
        'listening': ((30, 40, 17, 25), (45, 50, 14, 21)), 'curious': ()}


def lids(name, closed):
    """The pose with half or fully closed eyes; everything else is identical, so blinks never disturb the motion."""
    f = pose(name); ox, oy = f.o; p = f.px
    for x0, x1, y0, y1 in EYES[name]:
        eye = p[oy + y0:oy + y1, ox + x0:ox + x1].copy()
        lum = eye[..., :3].astype(int).sum(-1); iris = (eye[..., 0] > 220) & (eye[..., 2] < 150)
        mask = (lum < 150) | iris | (lum > 740) & (np.arange(eye.shape[0])[:, None] < 5)
        rows = np.nonzero(mask.any(1))[0]
        if not len(rows): continue
        top, bot = rows[0], rows[-1]; line = top + (bot - top) * (0.72 if closed else 0.36)
        for y in range(top, bot + 1):
            xs = np.nonzero(mask[y])[0]
            if not len(xs): continue
            for x in range(xs[0], xs[-1] + 1):
                curve = line + (0.0 if not closed else -1.2 * (2 * abs((x + .5) / eye.shape[1] - .5)) ** 2)
                if y < curve - .5: eye[y, x] = FUR
                elif y < curve + (1.2 if closed else .5): eye[y, x] = INK
                elif closed: eye[y, x] = FUR
        p[oy + y0:oy + y1, ox + x0:ox + x1] = eye
    return p


# ---------------------------------------------------------------- animations
def build():
    for n in META: KEY[n] = key(n)
    retouch(KEY)
    A = {}
    def add(name, frames, fps, loop=True, **kw): A[name] = dict(frames=frames, fps=fps, loop=loop, **kw)
    def mirror(fr): return [Frame(w.px[:, ::-1].copy(), (W - 1 - w.head[0], w.head[1]), (W - 1 - w.neck[0], w.neck[1]), -w.tilt) for w in fr]
    def blinking(name, make, fps, eyes, **kw):
        """Adds <name> plus <name>_half and <name>_closed, frame for frame the same motion."""
        add(name, make(None), fps, **kw)
        for sfx, closed in (('_half', False), ('_closed', True)): add(name + sfx, make(lids(eyes, closed)), fps, **kw)
        A[name]['blink'] = dict(half=name + '_half', closed=name + '_closed')

    # idle: slow breath, a lazy tail wave, one ear flick
    blinking('idle', lambda src: loop(32, lambda t: rig('idle', src=src, bob=1.5 * up01(t), sway=0.7 * sin(t, 0.1), tail=9 * sin(t), curl=20 * sin(t, -0.2),
        blobs=[(40, 4, 7, 1.8 * twitch(t, .55), 1.6 * twitch(t, .55))])), 13, 'idle')
    blinking('sit', lambda src: loop(32, lambda t: rig('sit', src=src, bob=1.4 * up01(t), sway=0.8 * sin(t), tilt=0.02 * sin(t, .1), tail=6 * sin(t), curl=16 * sin(t, -0.2),
        blobs=[(6, 5, 7, -1.6 * twitch(t, .3), 1.6 * twitch(t, .3))])), 12, 'sit')
    add('blink', [Frame(lids('idle', c), pose('idle').head, pose('idle').neck, 0) for c in (False, True, True, False)], 16, loop=False)

    blinking('walk_right', walk_frames, 21, 'walk1', stride=29)
    for sfx in ('', '_half', '_closed'):
        r = A['walk_right' + sfx]; A['walk_left' + sfx] = {**r, 'frames': mirror(r['frames']), 'facing': 'left'}
    A['walk_left']['blink'] = dict(half='walk_left_half', closed='walk_left_closed')
    blinking('walk_down', front_frames, 18, 'idle', stride=17, facing='none')

    def back(t):
        l, r = max(0, sin(t)), max(0, sin(t, .5))
        return rig('back', bob=1.1 * sin(2 * t), sway=1.0 * sin(t), tilt=0.02 * sin(t, .1), tail=8 * sin(t), curl=22 * sin(t, -.2),
                   blobs=[(14, 45, 8, 0, -3.4 * l), (26, 47, 8, 0, -3.8 * r)])
    add('walk_up', loop(16, back), 18, stride=17, facing='none')
    add('run', run_frames(), 22, stride=88)

    add('sleep', loop(28, lambda t: rig('sleep', blobs=[(20, 4, 26, 0.6 * up01(t), -2.6 * up01(t)), (56, 14, 18, 0, 1.2 * up01(t, .15)), (71, 14, 6, 1.4 * twitch(t, .6), 1.2 * twitch(t, .6))])), 9)

    def jump(t):
        if t < .22 or t > .80:
            sq = lerp_keys(t, [(0, 0), (.14, .17), (.22, -.03)]) if t < .22 else lerp_keys(t, [(.80, .20), (.92, -.03), (1, 0)])
            return rig('jump2', squash=sq)
        u = (t - .22) / .58; h = 4 * u * (1 - u)
        return rig('jump1', lift=19 * h, lean=0.06 * (1 - 2 * u), squash=-0.05 * abs(1 - 2 * u))
    add('jump', [jump(i / 21) for i in range(22)], 26, loop=False)

    def bow(t):
        k = lerp_keys(t, [(0, 0), (.35, 1), (.6, 1.08), (.75, 1), (1, 0)])
        return rig('jump2', blobs=[(44, 18, 22, 3.0 * k, 5.5 * k), (10, 34, 16, -1.5 * k, -3.0 * k), (56, 44, 8, 3.2 * k, 0)])
    add('stretch', [bow(i / 23) for i in range(24)], 16, loop=False)

    def play(t):
        if t < .5:
            u = t * 2; s2 = sin(2 * u)
            return rig('play1', bob=1.0 * up01(2 * u), sway=1.4 * s2, tilt=0.035 * s2, tail=8 * sin(2 * u), curl=20 * sin(2 * u, -.2),
                       blobs=[(26, 45, 11, 2.6 * s2, 0), (38, 37, 8, 2.0 * s2, -1.6 * up01(4 * u))])
        u = t * 2 - 1; s2 = up01(2 * u)
        return rig('play2', bob=1.4 * s2, sway=1.8 * s2, tilt=0.03 * s2, tail=10 * sin(2 * u), curl=20 * sin(2 * u, -.2),
                   blobs=[(47, 45, 11, 3.0 * s2, 0), (38, 40, 9, 2.4 * s2, -1.0 * s2)])
    add('play', loop(48, play), 18)

    add('groom', loop(18, lambda t: rig('groom', bob=2.4 * up01(t), tilt=0.05 * sin(t, .05), sway=-0.8 * up01(t),
        blobs=[(12, 41, 9, 0.6 * sin(t), -2.6 * up01(t, .5)), (36, 5, 7, 1.2 * twitch(t, .5, .2), 1.0 * twitch(t, .5, .2))])), 15)

    def eat(t):
        k = 0.5 + 0.5 * sin(t); chew = 0.6 * sin(3 * t)
        return rig('eating', blobs=[(20, 12, 21, 0.5 * chew, 2.4 * k - 1.0), (60, 26, 12, 1.6 * sin(t, .2), -0.8 * up01(t)), (46, 8, 16, 0, -1.1 * up01(t, .3)), (30, 4, 6, 1.4 * twitch(t, .5, .2), 0)])
    bowl = pose('eating'); bo = bowl.o; keep = (YY >= bo[1] + 33) & (XX < bo[0] + 31); eats = loop(18, eat)
    for fr in eats: fr.px[keep] = bowl.px[keep]
    add('eating', eats, 16, facing='left')

    def bounce(name, height, wag, sway):
        def fn(t):
            h = max(0.0, float(np.sin(TAU * t))) if t < .5 else 0.0
            sq = 0.10 * float(np.sin(np.pi * (t - .5) * 2)) if t >= .5 else -0.045 * float(np.sin(TAU * t))
            return rig(name, lift=height * h, squash=sq, tail=wag * sin(2 * t), curl=wag * 1.4 * sin(2 * t, -.18), sway=sway * sin(t, .1), tilt=0.03 * sin(t),
                       blobs=[(48, 4, 7, 0.8 * h, -0.8 * h)] if name == 'happy' else ())
        return fn
    add('happy', loop(18, bounce('happy', 7, 13, 1.0)), 24)

    f = pose('sad'); o = f.o
    def sad(t):
        g = rig('sad', bob=2.0 * up01(t), sway=0.6 * sin(t), blobs=[(6, 6, 8, -1.2, 1.6), (36, 6, 8, 1.2, 1.6)])
        blue = np.array([112, 160, 222, 255], 'uint8'); y = o[1] + 33 + int(7 * ((t * 2) % 1)); fade = (t * 2) % 1 < .85
        if fade: put(g.px, *[(o[0] + x, y + k) for x in (11, 30) for k in (0, 1)], c=blue)
        return g
    add('sad', loop(28, sad), 12)

    add('curious', loop(28, lambda t: rig('curious', bob=1.3 * up01(t), sway=1.8 * sin(t), tilt=0.055 * sin(t, -.08), blobs=[(35, 3, 7, 1.6 * twitch(t, .35), 1.4 * twitch(t, .35)), (4, 14, 7, -1.4 * twitch(t, .7), 0)])), 13)

    def shock(t):
        lift = 8 * float(np.sin(np.pi * t / .3)) if t < .3 else 0
        sq = -0.08 * float(np.sin(np.pi * t / .3)) if t < .3 else 0.11 * float(np.exp(-(t - .3) * 9) * np.cos((t - .3) * 26))
        return rig('surprised', lift=lift, squash=sq, tail=-16 * min(1, t / .15), curl=10 * sin(3 * t) * (1 - t))
    add('surprised', [shock(i / 25) for i in range(26)], 24, loop=False)

    f = pose('talking'); o = f.o
    def mouth(kind):
        p = f.px.copy(); ox, oy = o
        if kind == 'open': return p
        p[oy + 18:oy + 28, ox + 33:ox + 42] = CREAM
        if kind == 'half':
            p[oy + 20, ox + 35:ox + 40] = [92, 58, 42, 255]; p[oy + 21:oy + 23, ox + 35:ox + 39] = [198, 98, 100, 255]; put(p, (ox + 36, oy + 23), (ox + 37, oy + 23), c=[232, 150, 142, 255])
        else:
            put(p, (ox + 34, oy + 20), (ox + 35, oy + 21), (ox + 36, oy + 21), (ox + 37, oy + 20), (ox + 38, oy + 21), (ox + 39, oy + 21), (ox + 40, oy + 20), c=[92, 58, 42, 255])
        return p
    M = {k: mouth(k) for k in ('open', 'half', 'closed')}
    say = 'closed half open open half closed half open half closed closed half open open open half half open half closed closed closed half half'.split()
    amp = dict(open=1.0, half=.5, closed=0.0); level = [amp[k] for k in say]; n = len(say)
    soft = [(level[i - 1] + 2 * level[i] + level[(i + 1) % n]) / 4 for i in range(n)]
    add('talking', [rig('talking', src=M[say[i]], bob=1.2 - 2.0 * soft[i], sway=0.9 * sin(i / n), tilt=-0.035 * soft[i], tail=8 * sin(i / n), curl=18 * sin(i / n, -.2)) for i in range(n)], 15)

    blinking('listening', lambda src: loop(26, lambda t: rig('listening', src=src, bob=1.2 * up01(t), sway=1.0 * sin(t), tilt=0.03 * sin(t, .1), tail=9 * sin(t), curl=22 * sin(t, -.2),
        blobs=[(41, 3, 6, 1.8 * twitch(t, .25), 1.2 * twitch(t, .25)), (18, 10, 7, -1.8 * twitch(t, .5), 1.0 * twitch(t, .5))])), 14, 'listening')
    add('thinking', loop(30, lambda t: rig('thinking', bob=1.2 * up01(2 * t), sway=1.7 * sin(t), tilt=0.045 * sin(t, -.05), blobs=[(5, 46, 8, -1.6 * sin(2 * t), 0)])), 13)

    add('dragged', loop(20, lambda t: rig('dragged', lift=9, lean=0.05 * sin(t), blobs=[(6, 38, 8, -1.8 * sin(t), 1.6 * sin(2 * t)), (16, 40, 8, 1.6 * sin(t, .12), -1.4 * sin(2 * t)),
        (46, 24, 8, 1.8 * sin(t, .3), 1.8 * sin(2 * t, .1)), (12, 10, 14, 0.9 * sin(t, .15), 0.8 * sin(t))])), 19, facing='left')

    add('petting', loop(22, lambda t: rig('blink', bob=2.0 + 1.6 * sin(2 * t), sway=2.4 * sin(t), tilt=0.06 * sin(t, -.04), tail=11 * sin(t, .2), curl=22 * sin(t),
        blobs=[(9, 6, 8, -1.6, 1.4), (41, 5, 8, 1.6, 1.4)])), 17)

    # extras beyond the requested 22
    add('excited', loop(16, bounce('excited', 7, 14, 1.6)), 24)
    add('angry', loop(20, lambda t: rig('angry', blobs=[(20, 14, 20, 0.5 * sin(3 * t), 1.2 * up01(t)), (44, 14, 16, 0, -1.6 * up01(t)), (50, 40, 10, 2.0 * sin(2 * t), 0)])), 15, facing='left')
    add('confused', loop(28, lambda t: rig('confused', bob=1.2 * up01(t), sway=1.8 * sin(t), tilt=0.05 * sin(t), tail=8 * sin(t), curl=18 * sin(t, -.2))), 13)
    return A


BRIDGES = [('sleep', '*', 'stretch', [7, 5, 3, 1], 18), ('*', 'sleep', 'stretch', [1, 3, 5, 7], 16),
           ('walk_left', 'walk_right', 'walk_down', [0, 1], 16), ('walk_right', 'walk_left', 'walk_down', [0, 1], 16)]


def save(A, cid, name, order, grab):
    """Writes the sheets and manifest of one character."""
    out = os.path.join(HERE, '..', '..', 'assets', 'characters', cid); os.makedirs(os.path.join(out, 'fx'), exist_ok=True)
    man = dict(id=cid, name=name, order=order, version=1, frame=dict(width=W, height=H), origin=dict(x=CX, y=BASE), grab=dict(x=grab[0], y=grab[1]), facing='right',
               animations={}, bridges=[{'from': a, 'to': b, 'via': v, 'frames': f, 'fps': r} for a, b, v, f, r in BRIDGES], fx={})
    for n, a in A.items():
        fr = a.pop('frames')
        for f in fr:
            m = f.px[..., 3] > 0
            assert not (m[0].any() or m[-1].any() or m[:, 0].any() or m[:, -1].any()), f'{cid}/{n} touches the frame edge'
        Image.fromarray(np.concatenate([f.px for f in fr], 1)).save(os.path.join(out, n + '.png'))
        man['animations'][n] = dict(sheet=n + '.png', frames=len(fr), **a,
            anchors=[dict(head=[*map(int, f.head)], neck=[*map(int, f.neck)], tilt=f.tilt) for f in fr])
    for fn in sorted(os.listdir(os.path.join(HERE, 'keyposes'))):
        if fn.startswith('fx_'):
            im = Image.open(os.path.join(HERE, 'keyposes', fn)); im.save(os.path.join(out, 'fx', fn[3:]))
            man['fx'][fn[3:-4]] = dict(file='fx/' + fn[3:], width=im.width, height=im.height)
    # face for menus
    f = Image.open(os.path.join(out, 'idle.png')).crop((0, 0, W, H)); y0 = f.getbbox()[1]; hx, _ = man['animations']['idle']['anchors'][0]['head']
    f.crop((hx - 22, y0 - 1, hx + 22, y0 + 39)).save(os.path.join(out, 'icon.png')); man['icon'] = 'icon.png'
    json.dump(man, open(os.path.join(out, 'manifest.json'), 'w'), ensure_ascii=False, indent=1)
    index = os.path.join(out, '..', 'index.json')
    cats = {c['id']: c for c in (json.load(open(index)) if os.path.exists(index) else [])}
    cats[cid] = dict(id=cid, name=name, order=order, icon=f'{cid}/icon.png')
    json.dump(sorted(cats.values(), key=lambda c: c['order']), open(index, 'w'), ensure_ascii=False, indent=1)
    print(cid, sum(1 for k in man['animations'] if not k.endswith(('_half', '_closed'))), 'animations', sum(v['frames'] for v in man['animations'].values()), 'frames')


def main(): save(build(), 'meo', 'MEO', 0, (68, 25))


if __name__ == '__main__':
    main()

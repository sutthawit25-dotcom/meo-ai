"""Step 2: key poses -> animation frames, sprite sheets, manifest.json.

Everything here moves whole pixels only (no rotation, scaling or blending), so
frames stay crisp and only ever contain palette colours from the key poses.
Run:  python3 extract.py && python3 build.py
"""
import json, os
import numpy as np
from PIL import Image
from scipy import ndimage as nd
from legs import compose, Leg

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
    k = P['sad']; blue = (k[..., 3] > 0) & (k[..., 2].astype(int) > k[..., 0].astype(int) + 12)        # cats do not cry
    for y, x in zip(*np.nonzero(blue)):
        near = [tuple(k[j, i]) for j in range(y - 3, y + 4) for i in range(x - 3, x + 4) if 0 <= j < k.shape[0] and 0 <= i < k.shape[1] and k[j, i, 3] and not blue[j, i] and k[j, i, :3].astype(int).sum() > 300]
        if near: k[y, x] = max(set(near), key=near.count)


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


def steady(b, fx, fy, nod=0.0, push=0.0):
    """Bends the body of a side view by the fields fx, fy, but carries the head as one piece: a sheared face has crooked eyes.
    Returns the pixels and how far the head went."""
    hx, _ = b.head; _, ny = b.neck; fx, fy = np.broadcast_to(fx, XX.shape).astype(float), np.broadcast_to(fy, XX.shape).astype(float); row = int(np.clip(ny - 8, 0, H - 1))
    w = smooth((XX - (hx - 23)) / 6) * smooth((ny + 7 - YY) / 6); mx, my = int(round(fx[row, hx] + push)), int(round(fy[row, hx] + nod))
    return warp_px(b.px, np.floor(fx * (1 - w) + mx * w + .5), np.floor(fy * (1 - w) + my * w + .5)), (mx, my)


# pose: (x0, y0, x1, y1 of the tail, pivot where it joins the body), in pose pixels
TAILS = {
    'idle': (-3, 42, 10, 70, (10, 56)), 'blink': (-3, 43, 11, 70, (11, 57)), 'sit': (-3, 41, 10, 70, (10, 55)),
    'walk1': (-3, 0, 14, 31, (13, 30)), 'happy': (-3, 32, 17, 52, (17, 49)), 'surprised': (-3, 33, 12, 55, (12, 50)),
    'listening': (-3, 23, 11, 44, (11, 42)), 'talking': (-3, 31, 14, 54, (14, 49)), 'excited': (40, 34, 60, 50, (40, 48)),
    'play1': (-3, 27, 15, 42, (15, 37)), 'play2': (-3, 6, 11, 28, (7, 29)), 'back': (39, 26, 60, 46, (38, 42)),
    'confused': (-3, 33, 11, 54, (12, 50)),
}


TAIL_EXTRA = {}   # more boxes for tails that do not fit in one


def rig(name, bob=0.0, sway=0.0, tilt=0.0, tail=0.0, curl=0.0, squash=0.0, lean=0.0, lift=0.0, blobs=(), src=None, extra=None, breath=0.0, turn=0.0, nod=0.0, tip=0.0):
    """One frame of a pose. Units are sprite pixels.
    bob/sway: head offset, fading to zero at the feet.  tilt: head rotation.  tail/curl: tail angle at base/tip (deg).
    squash: >0 flattens, <0 stretches (fraction).  lean: horizontal shear.  lift: whole cat off the ground.
    breath: ribs widen and the shoulders rise a touch.  turn/nod: the head turns, the face further than the skull.  tip: angle of the last third of the tail.
    blobs: (x, y, radius, dx, dy) local soft pushes for ears, paws and toys."""
    f = pose(name); ox, oy = f.o; px = f.px if src is None else src
    base = f.copy(); foot = BASE - 1; neck = base.neck[1]
    tail_layer = None
    if name in TAILS:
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
    if breath:
        ribs = np.exp(-((YY - (neck + foot) / 2) / max(1, (foot - neck) * .42)) ** 2)
        dx = dx + breath * .055 * np.clip(XX - CX, -16, 16) * ribs; dy = dy - breath * .75 * w
    if turn or nod:
        face = np.exp(-(((XX - hx) / 12) ** 2 + ((YY - (base.head[1] + .68 * (neck - base.head[1]))) / 9) ** 2) ** 1.5)
        dx = dx + turn * (.45 * hw + .55 * face); dy = dy + nod * (.6 * hw + .4 * face)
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
        ang = np.radians((tail + curl * np.clip(d / D, 0, 1) + tip * smooth((d / D - .35) / .5)) * np.clip(d / 8, 0, 1))
        c, s_ = np.cos(ang), np.sin(ang); rx, ry = XX - ax, YY - ay
        t = warp_px(tail_layer, XX - (PX + c * rx + s_ * ry), YY - (PY - s_ * rx + c * ry))
        # a turned one-pixel outline can open up: close gaps with ink
        solid = t[..., 3] > 0
        n4 = sum(np.roll(solid, k, a).astype(int) for k, a in ((1, 0), (-1, 0), (1, 1), (-1, 1)))
        t[~solid & (n4 >= 3)] = INK
        solid = t[..., 3] > 0; t[solid & (nd.convolve(solid.astype(int), np.ones((3, 3), int), mode='constant') <= 4) & (d > 6)] = 0      # spikes
        hole = out[..., 3] == 0; out[hole] = t[hole]
        # where the swinging tail opens a slit against the body, the outline closes it
        full = out[..., 3] > 0; shut = nd.binary_closing(np.pad(full, 4), np.ones((2, 3)))[4:-4, 4:-4]
        out[shut & ~full & (d < 30)] = INK
        rim = hole & (t[..., 3] > 0) & ~nd.binary_erosion(np.pad(out[..., 3] > 0, 1))[1:-1, 1:-1]; out[rim] = INK
    at = lambda p: (p[0] + round(float(dx[int(np.clip(p[1], 0, H - 1)), int(np.clip(p[0], 0, W - 1))])), p[1] + round(float(dy[int(np.clip(p[1], 0, H - 1)), int(np.clip(p[0], 0, W - 1))])))
    return Frame(out, at(base.head), at(base.neck), base.tilt)


def loop(n, fn): return [fn(i / n) for i in range(n)]


def twitch(t, at, length=0.12):
    """Quick there-and-back pulse once per loop."""
    u = (t - at) / length
    return float(np.sin(np.pi * u)) if 0 <= u <= 1 else 0.0


# ---------------------------------------------------------------- walking
def cycle(keys):
    """Smooth periodic curve through hand-set keys [(phase, value), ...] (Catmull-Rom)."""
    n = len(keys)
    def at(t):
        t %= 1.0; i = max([k for k in range(n) if keys[k][0] <= t] or [n - 1])
        P = lambda k: (keys[k % n][0] + k // n, keys[k % n][1])
        (t0, v0), (t1, v1), (t2, v2), (t3, v3) = P(i - 1), P(i), P(i + 1), P(i + 2)
        if t < t1: t += 1
        u = (t - t1) / (t2 - t1); m1 = (v2 - v0) / (t2 - t0) * (t2 - t1); m2 = (v3 - v1) / (t3 - t1) * (t2 - t1)
        return (2*u**3 - 3*u**2 + 1) * v1 + (u**3 - 2*u**2 + u) * m1 + (-2*u**3 + 3*u**2) * v2 + (u**3 - u**2) * m2
    return at


# ---- walk, posed key by key. Phase 0 = this paw touches down in front; 0.5 = it pushes off behind.
#            contact      weight on it   under the body   behind          push-off        fold up         passing         reach
LIFT  = cycle([(0, 0.0), (.125, 0.0),  (.25, 0.0),      (.375, 0.0),    (.50, 0.3),     (.62, 3.0),     (.75, 4.2),     (.89, 2.4)])
PITCH = cycle([(0, 0.0), (.125, 0.0),  (.25, 0.0),      (.375, 0.05),   (.50, 0.55),    (.62, 1.0),     (.75, 0.7),     (.89, 0.05)])
BEND  = cycle([(0, 0.3), (.125, 0.8),  (.25, 0.4),      (.375, 0.4),    (.50, 1.0),     (.62, 2.4),     (.75, 2.8),     (.89, 1.2)])


STANCE = .62                                                            # part of the cycle each paw stays down: a walking cat mostly has three on the floor


def step(p):
    """Time in the walk cycle -> time on the key curves above, where the ground part is one half."""
    p %= 1.0; return p / STANCE * .5 if p < STANCE else .5 + (p - STANCE) / (1 - STANCE) * .5


def reach_at(p):
    """Where the paw is, -1 behind .. 1 in front. On the ground it moves back at exactly walking speed."""
    p %= 1.0
    if p < STANCE: return 1 - 2 * p / STANCE
    u = (p - STANCE) / (1 - STANCE); m = -2 * (1 - STANCE) / STANCE
    # leaves and lands already moving with the ground, so there is no jerk at either end
    h00, h10, h01, h11 = 2*u**3 - 3*u**2 + 1, u**3 - 2*u**2 + u, -2*u**3 + 3*u**2, u**3 - u**2
    return -h00 + h10 * m + h01 + h11 * m


def arch(p, row, x0, x1, rise=2.0):
    """Cuts the torso along a gently raised belly instead of a straight line."""
    u = np.clip((XX - x0) / max(1, x1 - x0), 0, 1); p[YY >= row - rise * np.sin(np.pi * u)] = 0


# near front, near hind, far front, far hind. Cats put down one paw at a time: left hind, left fore, right hind, right fore.
GAIT = (0.75, 0.0, 0.25, 0.5)
RISE = 2                                                                # carried a little higher than when sitting: longer, readable legs


def stride(reach): return round(2 * reach / STANCE, 3)


def side_walk(name, body, hips, colours, sock_len, zone, reach, size, n=32, **tail):
    """hips: (x, y) of the four hips in frame pixels, in GAIT order. One cycle covers stride(reach) pixels of ground."""
    def frame(t):
        step2 = 2 * t                                                   # everything in the body happens once per step
        bob = -RISE - 0.5 * float(np.cos(TAU * (step2 - .5)))           # a cat glides: the back hardly rises
        rock = 0.022 * sin(step2, .10)                                  # shoulders and hips take the weight in turn
        # the head is held level while the shoulders work underneath it
        b = rig(name, src=body, tail=.6 * tail['amp'] * sin(t), curl=.8 * tail['curl'] * sin(t, -.18), tip=6 * sin(t, -.34))
        bp, (_, my) = steady(b, 0, bob + rock * (XX - CX), nod=-rock * (b.head[0] - CX)); g = BASE - 3; L = []
        at = lambda x, y: (x, y + bob + rock * (x - CX))
        for i, ((hx, hy), ph) in enumerate(zip(hips, GAIT)):
            p = t + ph; dx = reach * reach_at(p)
            L.append(Leg(at(hx + dx * .16, hy), (hx + dx, g - max(0, LIFT(step(p))) - (i > 1)), BEND(step(p)), min(1, max(0, PITCH(step(p)))), hind=i % 2 == 1))
        q = compose(bp, L[:2], L[2:], colours, sock_len, zone - RISE, size=size)
        return Frame(q, (b.head[0], b.head[1] + my), (b.neck[0], b.neck[1] + my), 0)
    return loop(n, frame)


# ---- gallop. Phase 0 = hind paws land under the body; they push off at .28, the forepaws land at .42 and leave at .70.
#                 land          under          push-off        trail           fold            swing through   reach
G_X     = cycle([(0, 0.75),   (.14, -.05),   (.28, -1.0),    (.42, -.90),    (.58, -.35),    (.74, .50),     (.88, .92)])
G_LIFT  = cycle([(0, 0.0),    (.14, 0.0),    (.28, 0.4),     (.42, 4.6),     (.58, 6.0),     (.74, 5.0),     (.88, 2.6)])
G_PITCH = cycle([(0, 0.0),    (.14, 0.0),    (.28, 0.6),     (.42, 1.0),     (.58, 1.0),     (.74, 0.4),     (.88, 0.0)])
G_BEND  = cycle([(0, 1.0),    (.14, 1.6),    (.28, 0.2),     (.42, 0.6),     (.58, 2.6),     (.74, 2.8),     (.88, 1.0)])
G_AIR   = cycle([(0, 1.2),    (.14, 0.4),    (.36, 3.4),     (.54, 0.8),     (.70, 2.0),     (.86, 3.6)])
G_LONG  = cycle([(0, -.35),   (.18, .25),    (.36, 1.0),     (.54, .25),     (.72, -.65),    (.86, -1.0)])       # stretched +1, bunched -1
G_PITCHB = cycle([(0, .035),  (.18, .055),   (.36, .01),     (.54, -.045),   (.72, -.04),    (.86, .0)])         # nose up +, nose down -


def side_run(name, body, hips, colours, sock_len, zone, size, n=24, reach=11, lift=1.0, **tail):
    def frame(t):
        air, long, pitch = G_AIR(t) + 1.5, G_LONG(t), G_PITCHB(t)
        b = rig(name, src=body, bob=1.0 * sin(t, .05), sway=.8 * long, tail=tail['base'] - 7 * long, curl=tail['base'] * .8 + 14 * sin(t, -.2))
        back = np.exp(-((XX - CX + 9) / 13) ** 2) * 1.5 * long          # the spine rounds when bunched and dips when stretched
        sx = 0.075 * long; bp, (mx, my) = steady(b, sx * (XX - CX), -air - pitch * (XX - CX) + back); g = BASE - 3
        at = lambda x, y: (x + sx * (x - CX), y - air - pitch * (x - CX))
        def leg(i, p):
            hx, hy = hips[i]
            return Leg(at(hx, hy), (hx + sx * (hx - CX) + reach * G_X(p), g - lift * max(0, G_LIFT(p)) - (i > 1)), G_BEND(p), min(1, max(0, G_PITCH(p))), hind=i % 2 == 1)
        L = [leg(0, t - .42), leg(1, t), leg(2, t - .49), leg(3, t - .07)]
        q = compose(bp, L[:2], L[2:], colours, sock_len, zone - round(air) - 1, size=size)
        return Frame(q, (b.head[0] + mx, b.head[1] + my), (b.neck[0] + mx, b.neck[1] + my), 0)
    return loop(n, frame)


def front_walk(name, src, tail_layer, colours, sock_len, cut, half, n=24):
    """Toward the viewer. src: sitting pose without its lower body (rows >= cut removed)."""
    base = pose(name); g = BASE - 3
    def frame(t):
        roll = .8 * sin(t); k = int(np.floor(-0.55 * float(np.cos(2 * TAU * t)) + .5))
        b = rig(name, src=src, bob=-k * .5, sway=.7 * roll, tilt=.010 * roll); bp = warp_px(b.px, float(np.floor(.6 * roll + .5)), float(k))
        foot = lambda ph: max(0.0, LIFT(step(t + ph)))
        near = [Leg((CX + s * (half - 6) + roll * .4, cut - 5 + k), (CX + s * (half - 7) + roll * .3, g - foot(ph))) for s, ph in ((-1, .5), (1, 0.0))]
        far = [Leg((CX + s * (half - 3), cut - 4 + k), (CX + s * (half - 1), g - 2 - foot(ph))) for s, ph in ((-1, .75), (1, .25))]
        q = compose(bp, near, far, colours, sock_len, cut - 5, facing=0, size=(6.6, 4.3)); tl = tail_layer(t)
        m = q[..., 3] == 0; q[m] = tl[m]
        return Frame(q, b.head, b.neck, 0)
    return loop(n, frame)


def back_walk(ox=0, oy=0, n=24):
    """Walking away, for artwork laid out like MEO's 'back' pose. (ox, oy): where that layout starts inside the key pose.
    Paws are picked up as a whole, so they keep their shape; the tail is carried up and only sways."""
    base = pose('back'); at = lambda x0, y0, x1, y1: (x0 + ox + base.o[0], y0 + oy + base.o[1], x1 + ox + base.o[0], y1 + oy + base.o[1])
    def frame(t):
        up = lambda ph: int(round(.55 * max(0.0, LIFT(step(t + ph))))); f = base
        if up(.5): f = f.shift(0, -up(.5), at(8, 42, 20, 49))
        if up(0): f = f.shift(0, -up(0), at(20, 42, 31, 53))
        return rig('back', src=f.px, bob=.6 * sin(2 * t), sway=.7 * sin(t), tilt=.010 * sin(t, .1), tail=4 * sin(t), curl=7 * sin(t, -.16), tip=6 * sin(t, -.3))
    return loop(n, frame)


def hanging_tail(sprite, x, y, amp, curl):
    """A tail sprite standing on (x, y), swaying."""
    h, w = sprite.shape[:2]; l = np.zeros((H, W, 4), 'uint8'); l[int(y) - h:int(y), int(x):int(x) + w] = sprite
    rx, ry = XX - (x + 3), YY - y; d = np.hypot(rx, ry)
    def at(t):
        a = np.radians((amp * sin(t) + curl * sin(t, -.2) * np.clip(d / 26, 0, 1)) * np.clip(d / 6, 0, 1))
        return warp_px(l, rx - (np.cos(a) * rx + np.sin(a) * ry), ry - (-np.sin(a) * rx + np.cos(a) * ry))
    return at


COLOURS = tuple(np.array([*c, 255], 'uint8') for c in ((152, 124, 106), (252, 239, 228), (104, 84, 74), (190, 166, 150), (252, 239, 228)))


def meo_side(lid=None):
    base = pose('walk1'); ox, oy = base.o; p = (lid if lid is not None else base.px).copy()
    p[oy + 38:, ox + 47:] = 0; p[oy + 37:, :ox + 8] = 0; arch(p, oy + 43, ox + 10, ox + 46)
    m = (YY > oy + 30) & (XX < ox + 16) & (p[..., 3] > 0) & (p[..., :3].astype(int).sum(-1) > 620); p[m] = COLOURS[0]; q = (YY > oy + 30) & (XX < ox + 16) & (p[..., 3] > 0) & (p[..., 0] > 175); p[q] = COLOURS[0]   # haunch in coat colour
    from moves import chest
    p = chest(p, (ox + 43, oy + 37), (9.5, 9.5), COLOURS[1], oy + 32, hip=ox + 43)
    return p, [(ox + 43, oy + 36), (ox + 14, oy + 36), (ox + 44, oy + 38), (ox + 19, oy + 37)], oy + 35


REACH = 8


def walk_frames(lid=None):
    p, hips, zone = meo_side(lid); return side_walk('walk1', p, hips, COLOURS, 7, zone, REACH, (7.4, 3.8), amp=7, curl=16)


def run_frames():
    p, hips, zone = meo_side(); return side_run('walk1', p, hips, COLOURS, 7, zone, (7.2, 3.8), base=-20)


def front_frames(lid=None):
    base = pose('idle'); ox, oy = base.o; src = (lid if lid is not None else base.px).copy(); cut, half = BASE - 9, 13
    src[cut:] = 0; src[oy + 39:, :CX - half] = 0; src[oy + 39:, CX + half + 1:] = 0
    for y in range(oy + 39, cut):                                        # close the cut sides with outline
        xs = np.nonzero(src[y, :, 3])[0]
        if len(xs): src[y, xs[0]] = src[y, xs[-1]] = INK
    return front_walk('idle', src, hanging_tail(KEY['walk1'][3:30, :15][:, ::-1], CX + 7, BASE - 18, 6, 14), COLOURS, 6, cut, half)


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

    add('blink', [Frame(lids('idle', c), pose('idle').head, pose('idle').neck, 0) for c in (False, True, True, False)], 16, loop=False)

    blinking('walk_right', walk_frames, 36, 'walk1', stride=stride(REACH))
    for sfx in ('', '_half', '_closed'):
        r = A['walk_right' + sfx]; A['walk_left' + sfx] = {**r, 'frames': mirror(r['frames']), 'facing': 'left'}
    A['walk_left']['blink'] = dict(half='walk_left_half', closed='walk_left_closed')
    blinking('walk_down', front_frames, 27, 'idle', stride=17, facing='none')

    add('walk_up', back_walk(), 27, stride=17, facing='none')
    add('run', run_frames(), 42, stride=84)

    import moves
    def face(name, lids_=None, mouth=None):
        a = KEY[name].copy()
        if mouth: a = moves.with_mouth(a, (25, 36) if name == 'idle' else (25, 34), mouth)
        old = KEY[name]; KEY[name] = a
        px = lids(name, lids_ == 'closed') if lids_ else pose(name).px
        KEY[name] = old; return px
    side = lambda l=None: meo_side(lids('walk1', l == 'closed') if l else None)
    bowl = KEY['eating'][31:, :32].copy(); bowl[:4][bowl[:4, :, :3].astype(int).sum(-1) > 560] = 0
    kit = moves.Kit('walk1', side, face, COLOURS, 7, (7.4, 3.8), REACH, (7, 16), bowl); moves.add_moves(add, kit)
    import life
    for n, m in life.add_life(add, meo_actor(kit)).items(): A[n].update(m)
    return A


def meo_actor(kit):
    """Which artwork MEO uses for each motion, and where its ears, paws and toys are in it."""
    import life, moves
    t = pose('talking'); ox, oy = t.o
    def mouth(kind):
        p = t.px.copy()
        if kind == 'open': return p
        p[oy + 18:oy + 28, ox + 33:ox + 42] = CREAM
        if kind == 'half':
            p[oy + 20, ox + 35:ox + 40] = [92, 58, 42, 255]; p[oy + 21:oy + 23, ox + 35:ox + 39] = [198, 98, 100, 255]; put(p, (ox + 36, oy + 23), (ox + 37, oy + 23), c=[232, 150, 142, 255])
        else: put(p, (ox + 34, oy + 20), (ox + 35, oy + 21), (ox + 36, oy + 21), (ox + 37, oy + 20), (ox + 38, oy + 21), (ox + 39, oy + 21), (ox + 40, oy + 20), c=[92, 58, 42, 255])
        return p
    mouths = {k: mouth(k) for k in ('open', 'half', 'closed')}
    art = dict(petting='blink', excited='happy', crouch='walk1', air='jump1', stretch='jump2')
    EARS = {'idle': ((6, 5), (40, 4)), 'sit': ((6, 5), (40, 4)), 'curious': ((4, 14), (35, 3)), 'listening': ((18, 10), (41, 3)), 'eating': ((12, 5), (30, 4)), 'petting': ((9, 6), (41, 5)),
            'sad': ((6, 6), (36, 6)), 'sleep': ((44, 14), (71, 14)), 'groom': ((6, 8), (36, 5)), 'angry': ((6, 9), (28, 5))}
    bowl = pose('eating'); keep = (YY >= bowl.o[1] + 33) & (XX < bowl.o[0] + 31)
    def ear(role, side, back, down):
        hx, hy = META[art.get(role, role)][1]; x, y = EARS.get(role, ((hx - 14, hy), (hx + 14, hy)))[side > 0]; return [(x, y, 7, side * back, down)]
    def tail(role, wag, tip):
        if role == 'eating': return {}, [(60, 26, 12, .14 * tip, 0)]
        if role == 'angry': return {}, [(50, 40, 10, .10 * tip, -.03 * abs(tip))]
        return dict(tail=wag, tip=tip), []
    def paw(role, dx, dy):
        x, y, r = dict(sleep=(40, 40, 8), groom=(12, 41, 9))[role]; return [(x, y, r, dx, dy)]
    def draw(role, lid, mouth, blobs=(), sleep=0.0, lick=0.0, dip=0.0, jaw=0.0, hang=None, rise=0.0, bow=None, **kw):
        if role == 'crouch': return moves.standing(kit, tail=kw.get('tail', 0), curl=kw.get('tip', 0), low=kw['low'], back=kw['back'], nod=kw['nod'])
        name = art.get(role, role); src = None; blobs = list(blobs)
        if role == 'talking': src = mouths[mouth or 'closed']
        elif lid in ('half', 'closed') and name in ('idle', 'sit', 'listening'): src = lids(name, lid == 'closed')
        if role == 'sleep': blobs += [(20, 4, 26, .6 * sleep, -2.4 * sleep)]
        if role == 'eating': blobs += [(20, 12, 21, .5 * jaw, 2.0 * dip - .8), (20, 26, 7, 0, .7 * jaw)]
        if hang is not None:
            q = hang; kw = dict(lift=9, lean=.028 * sin(q)); blobs += [(6, 38, 8, -1.0 * sin(q, -.1), .5 * up01(q)), (16, 40, 8, -.8 * sin(q, -.16), .5 * up01(q, .1)), (46, 24, 8, 1.0 * sin(q, -.2), .6 * up01(q, .2))]
        if role == 'air': kw['lift'] = 19 * rise
        if bow is not None: blobs += [(44, 18, 22, 3.0 * bow, 5.5 * bow), (10, 34, 16, -1.5 * bow, -3.0 * bow), (56, 44, 8, 3.2 * bow, 0)]
        f = rig(name, src=src, blobs=blobs, **kw)
        if role == 'eating': f.px[keep] = bowl.px[keep]
        return f
    c = life.Cat(draw, ear, tail, paw); c.facing = dict(eating=dict(facing='left'), dragged=dict(facing='left'), angry=dict(facing='left')); return c


BRIDGES = [('sleep', '*', 'stretch', [12, 9, 6, 3], 18), ('*', 'sleep', 'stretch', [3, 6, 9, 12], 16),
           ('walk_left', 'walk_right', 'walk_down', [0], 15), ('walk_right', 'walk_left', 'walk_down', [0], 15)]


def save(A, cid, name, order, grab, bowl, **more):
    """Writes the sheets and manifest of one character."""
    out = os.path.join(HERE, '..', '..', 'assets', 'characters', cid); os.makedirs(os.path.join(out, 'fx'), exist_ok=True)
    for old in os.listdir(out):                                         # sheets of moves that no longer exist
        if old.endswith('.png') and old != 'icon.png' and old[:-4] not in A: os.remove(os.path.join(out, old))
    man = dict(id=cid, name=name, order=order, version=1, frame=dict(width=W, height=H), origin=dict(x=CX, y=BASE), grab=dict(x=grab[0], y=grab[1]), bowl=dict(x=int(bowl[0]), y=int(bowl[1])), facing='right', **more,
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


def main(): A = build(); save(A, 'meo', 'MEO', 0, (68, 25), (pose('eating').o[0], pose('eating').o[1] + 31))


if __name__ == '__main__':
    import build                                                        # one shared copy of the module state
    build.main()

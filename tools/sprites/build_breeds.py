"""Step 2b: the other cats. Uses the same rig as MEO (build.py) on each breed's own key poses.

The reference has 10 poses per breed. The remaining animations (walking up/down, eating, grooming,
talking, being carried...) are built from those poses, so coat, face and proportions never change.
All coordinates below are pixels inside a key pose.
"""
import os, sys
import numpy as np
from PIL import Image
import build as B
from build import INK, rig, loop, twitch, sin, up01, lerp_keys, pose, step, warp_px, Frame, TAU

B.H, B.BASE = 80, 78                      # some of these cats are taller than MEO
B.YY, B.XX = np.mgrid[0:B.H, 0:B.W].astype(float)
W, H, BASE, CX, XX, YY = B.W, B.H, B.BASE, B.CX, B.XX, B.YY
MARK = np.array([1, 2, 3, 255], 'uint8')
rgb = lambda *c: np.array([*c, 255], 'uint8')
WHITE = rgb(255, 255, 250)
RED, PINK = rgb(176, 56, 64), rgb(236, 130, 130)

# meta: centre column, head top, neck.  eyes: x, y, w, h.  legs: thigh, sock, far thigh, far sock colours.
# walk: belly row, hind hip, front hip, hip row, chest cut (x, y).  fur: patch of plain back fur in the walk pose.
BREEDS = {
    'persian': dict(name='เปอร์เซีย', order=1,
        meta=dict(idle=(29, (30, 4), (31, 32)), blink=(28, (28, 5), (29, 30)), sit=(21, (20, 4), (21, 31)), walk=(30, (42, 3), (40, 29)), run=(25, (37, 5), (33, 27)),
                  sleep=(28, (26, 8), (26, 28)), jump=(26, (36, 4), (34, 25)), play=(25, (24, 6), (24, 30)), happy=(26, (20, 5), (20, 32)), sad=(25, (24, 5), (24, 32))),
        eyes=dict(idle=((20, 19, 7, 7), (34, 19, 7, 7)), sit=((11, 18, 7, 6), (24, 18, 6, 6)), walk=((44, 14, 5, 6),)), mouth=(31, 27), sitmouth=(21, 25),
        legs=(rgb(246, 232, 222), rgb(255, 247, 238), rgb(206, 184, 176), rgb(222, 204, 196)), walk=(37, 9, 40, 34, (43, 33)), fur=(11, 18, 26, 33),
        walktail=((-3, 0, 13, 26, (9, 27)), ((13, 0, 16, 14),)), tailblob=(4, 40, 11), happytail=(48, 32, 12), reach=6, stamp=True),
    'maine-coon': dict(name='เมนคูน', order=2,
        meta=dict(idle=(30, (33, 8), (33, 37)), blink=(28, (29, 8), (28, 33)), sit=(22, (22, 6), (23, 35)), walk=(30, (45, 8), (43, 35)), run=(27, (38, 9), (36, 31)),
                  sleep=(27, (20, 8), (20, 28)), jump=(26, (38, 6), (34, 28)), play=(25, (36, 6), (34, 25)), happy=(23, (21, 5), (22, 33)), sad=(23, (26, 5), (26, 31))),
        eyes=dict(idle=((27, 21, 7, 7), (41, 21, 6, 7)), sit=((13, 19, 8, 6), (27, 19, 7, 6)), walk=((47, 20, 6, 6),)), mouth=(38, 31), sitmouth=(24, 29),
        legs=(rgb(152, 122, 106), rgb(255, 246, 236), rgb(112, 86, 78), rgb(206, 180, 164)), walk=(47, 11, 43, 43, (49, 41)), fur=(15, 30, 31, 45),
        walktail=((-3, 8, 14, 41, (11, 39)), ((14, 8, 18, 27),)), tailblob=(6, 45, 13), happytail=(42, 48, 9), reach=7),
    'british': dict(name='บริติชชอร์ตแฮร์', order=3,
        meta=dict(idle=(27, (32, 4), (31, 33)), blink=(28, (28, 6), (28, 32)), sit=(19, (19, 3), (19, 31)), walk=(29, (40, 4), (38, 31)), run=(26, (38, 5), (34, 28)),
                  sleep=(28, (20, 8), (20, 28)), jump=(26, (38, 5), (34, 28)), play=(23, (32, 5), (30, 26)), happy=(24, (18, 7), (21, 35)), sad=(20, (22, 6), (20, 32))),
        eyes=dict(idle=((26, 17, 5, 6), (40, 16, 5, 6)), sit=((13, 16, 6, 5), (26, 16, 5, 5)), walk=((38, 16, 5, 5), (49, 15, 4, 5))), mouth=(36, 26), sitmouth=(23, 24),
        legs=(rgb(176, 165, 174), rgb(186, 176, 184), rgb(122, 110, 124), rgb(128, 116, 130)), walk=(47, 9, 42, 42, (48, 38)), fur=(8, 27, 23, 43),
        walktail=((-3, 5, 13, 24, (6, 26)), ((12, 5, 20, 19),)), tailblob=(4, 45, 11), happytail=(45, 42, 11), reach=7),
    'siamese': dict(name='วิเชียรมาศ', order=4,
        meta=dict(idle=(28, (33, 10), (32, 37)), blink=(26, (28, 8), (28, 34)), sit=(20, (22, 9), (20, 35)), walk=(31, (42, 10), (42, 37)), run=(25, (36, 9), (35, 30)),
                  sleep=(28, (22, 10), (22, 30)), jump=(26, (36, 8), (34, 32)), play=(23, (30, 9), (28, 30)), happy=(22, (20, 10), (24, 37)), sad=(26, (34, 8), (32, 30))),
        eyes=dict(idle=((22, 22, 10, 11), (41, 21, 8, 10)), sit=((14, 22, 8, 9), (31, 21, 6, 9)), walk=((35, 22, 7, 9), (50, 20, 6, 9))), mouth=(38, 33), sitmouth=(27, 31),
        legs=(rgb(236, 208, 184), rgb(112, 80, 72), rgb(150, 116, 102), rgb(84, 60, 58)), walk=(50, 9, 45, 46, (50, 40)), fur=(13, 32, 28, 45),
        walktail=((-3, 14, 11, 36, (9, 36)), ()), idletail=(-3, 31, 11, 55, (11, 55)), tailblob=None, happytail=(4, 52, 8), reach=7),
    'orange': dict(name='แมวส้ม', order=5,
        meta=dict(idle=(30, (34, 7), (34, 35)), blink=(27, (28, 7), (28, 34)), sit=(23, (24, 7), (24, 34)), walk=(33, (48, 6), (45, 35)), run=(26, (40, 7), (36, 28)),
                  sleep=(27, (20, 8), (20, 26)), jump=(26, (36, 7), (34, 30)), play=(24, (32, 7), (30, 28)), happy=(22, (21, 7), (21, 38)), sad=(21, (24, 7), (22, 32))),
        eyes=dict(idle=((28, 19, 6, 7), (42, 18, 5, 7)), sit=((20, 19, 6, 7), (34, 17, 5, 7)), walk=((48, 19, 6, 7), (60, 19, 3, 6))), mouth=(38, 30), sitmouth=(30, 29),
        legs=(rgb(252, 178, 104), rgb(255, 242, 226), rgb(210, 126, 70), rgb(232, 196, 172)), walk=(47, 11, 46, 43, (49, 40)), fur=(14, 26, 28, 38), stamp=True,
        walktail=((-3, 17, 10, 33, (10, 34)), ((10, 17, 13, 27),)), tailblob=(6, 44, 11), happytail=(5, 50, 9), reach=7),
}


# ---------------------------------------------------------------- faces
def around(p, x, y, w, h):
    """Most common bright colour right around a feature: used to paint it over."""
    ring = [tuple(p[j, i]) for j in range(max(0, y - 2), y + h + 2) for i in range(max(0, x - 2), min(p.shape[1], x + w + 2))
            if not (y <= j < y + h and x <= i < x + w) and p[j, i, 3] and p[j, i, :3].astype(int).sum() > 330]
    return np.array(max(set(ring), key=ring.count) if ring else (200, 180, 170, 255), 'uint8')


def oval(x, y, w, h):
    return [(i, j) for j in range(y, y + h) for i in range(x, x + w) if ((i + .5 - x - w / 2) / (w / 2 + .15)) ** 2 + ((j + .5 - y - h / 2) / (h / 2 + .15)) ** 2 <= 1]


def open_eyes(p, eyes, stamp):
    """Restores the highlights lost in resampling (and full pupils where the reference is squinting)."""
    for x, y, w, h in eyes:
        if stamp:
            c = around(p, x, y, w, h)
            for j in range(y - 1, y + h):
                for i in range(x - 1, x + w + 1):
                    if p[j, i, :3].astype(int).sum() < 260: p[j, i] = c
            for i, j in oval(x, y, w, h): p[j, i] = INK
            p[y + h - 2, x + w // 2: x + w - 1] = rgb(112, 60, 40)
        big = w >= 6
        for j in range(2 if big else 1):
            for i in range(2 if big else 1): p[y + 1 + (w >= 7) + j, x + 1 + (w >= 7) + i] = WHITE
    return p


def with_lids(p, eyes, closed):
    p = p.copy()
    for x, y, w, h in eyes:
        c = around(p, x, y, w, h); area = set(oval(x - 1, y - 1, w + 2, h + 2)); line = y + h * (.62 if closed else .34)
        for i, j in area:
            dark = p[j, i, :3].astype(int).sum() < 330 or (p[j, i] == WHITE).all() or int(p[j, i, 2]) > int(p[j, i, 0]) + 20 or (i, j) in set(oval(x, y, w, h))
            if not dark: continue
            if closed or j < line - .5: p[j, i] = c
        for i in range(x, x + w):
            k = abs((i + .5 - x) / w - .5) * 2
            j = int(round(line - (1.4 * k * k if closed else -0.8 * k * k)))
            p[j, i] = INK
            if closed and w >= 7 and k < .7: p[j + 1, i] = INK
    return p


def with_mouth(p, at, kind):
    p = p.copy(); x, y = at
    if kind == 'half':
        p[y, x - 1:x + 2] = INK; p[y + 1, x - 1:x + 2] = RED; p[y + 2, x] = INK
    elif kind == 'open':
        p[y - 1, x - 2:x + 3] = INK; p[y:y + 3, x - 2:x + 3] = RED; p[y + 2, x - 1:x + 2] = PINK; p[y + 3, x - 1:x + 2] = INK
        for j in range(y, y + 3): p[j, x - 3] = p[j, x + 3] = INK
    return p


# ---------------------------------------------------------------- legs
def limb(px, hip, foot, thigh, sock, below, bend=0.0, r=(4.4, 3.6), keep_body=True):
    before = px.copy()
    B.limb(px, hip, foot, MARK, below, bend, *r)
    if keep_body:                                                      # the coat stays visible above the joint
        belly = (before == INK).all(-1) & (px == MARK).all(-1) & (YY > below - 7)   # but the belly line opens where the leg starts
        old = (before[..., 3] > 0) & (YY < below) & ~belly; px[old] = before[old]
    m = (px == MARK).all(-1); split = foot[1] - 3
    px[m & (YY < split)] = thigh; px[m & (YY >= split)] = sock
    edge = m & ~np.roll(m, 1, 1) & (YY > below)
    px[edge] = (px[edge] * np.array([.88, .86, .86, 1])).astype('uint8')


def arm(px, a, b, thigh, sock, r=4.2):
    """A raised paw: outlined all round except where it leaves the body."""
    L = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2
    t = np.clip(((XX - a[0]) * (b[0] - a[0]) + (YY - a[1]) * (b[1] - a[1])) / L, 0, 1)
    d = np.hypot(XX - a[0] - t * (b[0] - a[0]), YY - a[1] - t * (b[1] - a[1]))
    px[(d <= r) & (d > r - 1.1) & (t > .15)] = INK
    core = d <= r - 1.1; px[core & (t > .45)] = sock; px[core & (t <= .45) & (t > .08)] = thigh


class Cat:
    def __init__(self, cid):
        self.id, self.c = cid, BREEDS[cid]
        d = os.path.join(B.HERE, 'keyposes', cid)
        B.KEY.clear(); B.TAILS.clear(); B.TAIL_EXTRA.clear(); B.META.clear()
        for n, (cx, head, neck) in self.c['meta'].items():
            B.KEY[n] = np.array(Image.open(os.path.join(d, n + '.png')).convert('RGBA')); B.META[n] = (cx, head, neck, 0)
        for n, eyes in self.c['eyes'].items(): open_eyes(B.KEY[n], eyes, self.c.get('stamp', False))
        box, extra = self.c['walktail']; B.TAILS['walk'] = box; B.TAIL_EXTRA['walk'] = extra
        if 'idletail' in self.c: B.TAILS['idle'] = self.c['idletail']
        self.make_back()

    def face(self, name, lids=None, mouth=None):
        k = B.KEY[name].copy()
        if mouth: k = with_mouth(k, self.c['mouth' if name == 'idle' else 'sitmouth'], mouth)
        if lids: k = with_lids(k, self.c['eyes'][name], lids == 'closed')
        return self.place(name, k)

    def place(self, name, k):
        old = B.KEY[name]; B.KEY[name] = k; f = pose(name); B.KEY[name] = old
        return f.px

    def make_back(self):
        """Back view: the sitting silhouette covered with fur from the cat's own back."""
        s = B.KEY['sit'].copy(); x0, y0, x1, y1 = self.c['fur']; patch = B.KEY['walk'][y0:y1, x0:x1]
        solid = s[..., 3] > 0; h, w = solid.shape
        inner = solid.copy()
        for _ in range(2): inner &= np.roll(inner, 1, 0) & np.roll(inner, -1, 0) & np.roll(inner, 1, 1) & np.roll(inner, -1, 1)
        dark = s[..., :3].astype(int).sum(-1) < 230
        ph, pw = patch.shape[:2]; cx = self.c['meta']['sit'][0]
        fallback = around(B.KEY['walk'], (x0 + x1) // 2, (y0 + y1) // 2, 1, 1)
        for y in range(h):
            for x in range(w):
                if not solid[y, x] or (dark[y, x] and not inner[y, x]): continue
                d = abs(x - cx) % (2 * pw); d = d if d < pw else 2 * pw - 1 - d; e = (y + d // 5) % ph
                c = patch[e, d]
                s[y, x] = c if c[3] and c[:3].astype(int).sum() > 200 else fallback
        ears = self.c['meta']['sit'][1][1] + 2
        if self.id == 'siamese':                                       # dark ears belong to the breed
            m = inner[:ears] & solid[:ears]; s[:ears][m] = rgb(112, 80, 72)
        ny = self.c['meta']['sit'][2][1] + 1                            # shoulder line
        for x in range(cx - 9, cx + 10): s[ny + int(((x - cx) / 7) ** 2 * -1), x] = (s[ny, x] * np.array([.72, .7, .72, 1])).astype('uint8')
        B.KEY['back'] = s; B.META['back'] = B.META['sit']

    # ------------------------------------------------------------ side view
    def torso(self, lids=None):
        yc, hind, front, hy, (cx, cy) = self.c['walk']
        base = pose('walk'); ox, oy = base.o
        p = self.face('walk', lids)
        p[oy + yc:, :] = 0; p[oy + cy:, ox + cx:] = 0; p[oy + hy + 1:, :ox + hind - 5] = 0
        for x in range(W):                                             # close the belly with outline
            col = np.nonzero(p[oy + hy - 4:, x, 3])[0]
            if len(col): p[oy + hy - 4 + col[-1], x] = INK
        return p, (ox, oy)

    def legs(self, q, body, t, feet, bob, at):
        yc, hind, front, hy, _ = self.c['walk']; th, so, fth, fso = self.c['legs']; g = BASE - 3; ox, oy = pose('walk').o
        for hx, ph, bend in ((front - 5, 'ff', 1), (hind + 7, 'fh', -1)):
            dx, up = feet[ph]; h = at(ox + hx, oy + hy + 1); limb(q, h, (ox + hx + dx, g - 1 - up), fth, fso, 0, bend * (.6 + up / 4), keep_body=False)
        m = body[..., 3] > 0; q[m] = body[m]
        for hx, ph, bend in ((front, 'nf', 1), (hind, 'nh', -1)):
            dx, up = feet[ph]; h = at(ox + hx, oy + hy); limb(q, h, (ox + hx + dx, g - up), th, so, round(oy + yc - 1 + bob), bend * (.6 + up / 4))

    def walk(self, lids=None, n=16):
        body, _ = self.torso(lids); R = self.c['reach']
        def frame(t):
            bob = -0.9 * float(np.cos(2 * TAU * t))
            b = rig('walk', src=body, bob=0.8 * sin(2 * t, -.08), tilt=0.018 * sin(2 * t, .2), tail=6 * sin(t), curl=13 * sin(t, -.18))
            bp = warp_px(b.px, 0, np.floor(bob + 0.045 * sin(2 * t, .12) * (XX - CX) + .5)); q = np.zeros_like(bp)
            self.legs(q, bp, t, dict(nf=step(t, R, 4.5), nh=step(t + .25, R, 4.5), ff=step(t + .5, R, 4.5), fh=step(t + .75, R, 4.5)), bob, lambda x, y: (x, y + bob))
            k = int(round(bob)); return Frame(q, (b.head[0], b.head[1] + k), (b.neck[0], b.neck[1] + k), 0)
        return loop(n, frame)

    def run(self, n=12):
        body, _ = self.torso()
        def frame(t):
            ext = float(np.cos(TAU * (t - .30))); air = 2.5 + 3.0 * up01(2 * t, .10); pitch = 0.05 * float(np.cos(TAU * (t - .08)))
            b = rig('walk', src=body, bob=1.1 * sin(t, .1), tail=-9 + 5 * sin(t), curl=-8 + 12 * sin(t, -.2))
            sx = 0.07 * ext; bp = warp_px(b.px, sx * (XX - CX), -air - pitch * (XX - CX))
            at = lambda x, y: (x + sx * (x - CX), y - air - pitch * (x - CX))
            def foot(ph):
                c, s = float(np.cos(TAU * (t - ph))), float(np.sin(TAU * (t - ph)))
                return 11 * c, max(0.0, -s) * 4.5 + (air - 2.5) * .8 + max(0, abs(c) - .75) * 6
            q = np.zeros_like(bp); self.legs(q, bp, t, dict(nf=foot(.30), nh=foot(.84), ff=foot(.38), fh=foot(.92)), -air, at)
            h, k = at(*b.head), at(*b.neck); return Frame(q, (round(h[0]), round(h[1])), (round(k[0]), round(k[1])), 0)
        return loop(n, frame)

    # ------------------------------------------------------------ front and back views
    def tail_sprite(self):
        (x0, y0, x1, y1, _), extra = self.c['walktail']; k = B.KEY['walk']; m = np.zeros(k.shape[:2], bool)
        for a, b, c, d in ((x0, y0, x1, y1), *extra): m[max(0, b):d, max(0, a):c] = True
        t = np.where(m[..., None], k, 0).astype('uint8'); ys, xs = np.nonzero(t[..., 3]); return t[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

    def tail_at(self, t, x, y, amp=6, curl=14):
        s = self.tail_sprite()[:, ::-1]; h, w = s.shape[:2]; l = np.zeros((H, W, 4), 'uint8'); X, Y = int(x), int(y - h)
        l[Y:Y + h, X:X + w] = s; rx, ry = XX - (x + 3), YY - y; d = np.hypot(rx, ry)
        a = np.radians((amp * sin(t) + curl * sin(t, -.2) * np.clip(d / 26, 0, 1)) * np.clip(d / 6, 0, 1))
        return warp_px(l, rx - (np.cos(a) * rx + np.sin(a) * ry), ry - (-np.sin(a) * rx + np.cos(a) * ry))

    def front(self, lids=None, back=False, n=16):
        name = 'back' if back else 'sit'; base = pose(name); ox, oy = base.o
        src = base.px.copy() if back else self.face('sit', lids)
        cx, neck = CX, base.neck[1]; cut = min(neck + 13, BASE - 9); half = 13
        src[cut:] = 0; yy = slice(neck + 3, cut); src[yy, :cx - half] = 0; src[yy, cx + half + 1:] = 0
        for y in range(neck + 3, cut):
            xs = np.nonzero(src[y, :, 3])[0]
            if len(xs): src[y, xs[0]] = src[y, xs[-1]] = INK
        th, so, fth, fso = self.c['legs']; g = BASE - 3
        def frame(t):
            roll = sin(t); bob = -0.8 * float(np.cos(2 * TAU * t)); q = np.zeros_like(src)
            foot = lambda ph: 4.2 * float(np.sin(np.pi * (((t + ph) % 1) - .5) * 2)) if (t + ph) % 1 > .5 else 0.0
            tl = self.tail_at(t, cx + 6, cut + 1 if back else cut - 2)
            if not back: q = tl
            for hx, ph in ((cx - 10, 0.0), (cx + 10, .5)):
                limb(q, (hx + roll * .5, cut - 4 + bob), (hx, g - 2 - foot(ph)), fth, fso, 0, 0, (4.2, 3.4), keep_body=False)
            b = rig(name, src=src, bob=bob * .6, sway=1.1 * roll, tilt=.018 * roll)
            bp = warp_px(b.px, np.rint(.6 * roll), np.rint(bob * .5)); m = bp[..., 3] > 0; q[m] = bp[m]
            for hx, ph in ((cx - 5, .5), (cx + 5, 0.0)):
                limb(q, (hx + roll * .5, cut - 4 + bob), (hx, g - foot(ph)), th, so, cut - 1, 0, (4.4, 3.9))
            if back: m = tl[..., 3] > 0; q[m] = tl[m]
            return Frame(q, b.head, b.neck, 0)
        return loop(n, frame)

    # ------------------------------------------------------------ everything
    def build(self):
        A, c = {}, self.c
        def add(name, frames, fps, loop=True, **kw): A[name] = dict(frames=frames, fps=fps, loop=loop, **kw)
        def blinking(name, make, fps, **kw):
            for sfx, l in (('', None), ('_half', 'half'), ('_closed', 'closed')): add(name + sfx, make(l), fps, **kw)
            A[name]['blink'] = dict(half=name + '_half', closed=name + '_closed')
        tb = c['tailblob']; wag = lambda t, a=1.7: ((*tb, a * sin(t), -.6 * a * up01(t)),) if tb else ()
        ear = {n: (B.META[n][1][0] + 12, B.META[n][1][1] + 1) for n in B.META}; earl = {n: (B.META[n][1][0] - 12, B.META[n][1][1] + 2) for n in B.META}
        flick = lambda n, t, at, side=1: ((*(ear if side > 0 else earl)[n], 7, side * 1.6 * twitch(t, at), 1.4 * twitch(t, at)),)

        blinking('idle', lambda l: loop(32, lambda t: rig('idle', src=self.face('idle', l), bob=1.5 * up01(t), sway=.7 * sin(t, .1), tail=7 * sin(t), curl=15 * sin(t, -.2), blobs=wag(t) + flick('idle', t, .55))), 13)
        blinking('sit', lambda l: loop(32, lambda t: rig('sit', src=self.face('sit', l), bob=1.4 * up01(t), sway=.8 * sin(t), tilt=.02 * sin(t, .1), blobs=flick('sit', t, .3, -1))), 12)
        i0 = pose('idle'); add('blink', [Frame(self.face('idle', k), i0.head, i0.neck, 0) for k in ('half', 'closed', 'closed', 'half')], 16, loop=False)
        stride = round(2 * c['reach'] / B.STANCE)
        blinking('walk_right', self.walk, 21, stride=stride)
        mirror = lambda fr: [Frame(w.px[:, ::-1].copy(), (W - 1 - w.head[0], w.head[1]), (W - 1 - w.neck[0], w.neck[1]), -w.tilt) for w in fr]
        for s in ('', '_half', '_closed'): A['walk_left' + s] = {**A['walk_right' + s], 'frames': mirror(A['walk_right' + s]['frames']), 'facing': 'left'}
        A['walk_left']['blink'] = dict(half='walk_left_half', closed='walk_left_closed')
        blinking('walk_down', self.front, 18, stride=17, facing='none')
        add('walk_up', self.front(back=True), 18, stride=17, facing='none')
        add('run', self.run(), 22, stride=84)

        add('sleep', loop(28, lambda t: rig('sleep', blobs=((26, 4, 27, .5 * up01(t), -2.6 * up01(t)), (46, 16, 14, .8 * up01(t, .1), -.8 * up01(t, .1))))), 9)

        def jump(t):
            if t < .22 or t > .80:
                return rig('sit', squash=lerp_keys(t, [(0, 0), (.14, .17), (.22, -.04)]) if t < .22 else lerp_keys(t, [(.80, .20), (.92, -.03), (1, 0)]))
            u = (t - .22) / .58; h = 4 * u * (1 - u); return rig('jump', lift=13 * h, lean=.05 * (1 - 2 * u), squash=-.03 * abs(1 - 2 * u))
        add('jump', [jump(i / 21) for i in range(22)], 26, loop=False)

        def bow(t):
            k = lerp_keys(t, [(0, 0), (.35, 1), (.6, 1.08), (.75, 1), (1, 0)])
            def field(f):
                w = B.smooth((XX - CX + 12) / 30); return 2.5 * k * w, .17 * k * w * (BASE - YY)
            return rig('walk', extra=field, tail=6 * k, curl=10 * k)
        add('stretch', [bow(i / 23) for i in range(24)], 16, loop=False)

        ph, pw = B.KEY['play'].shape[:2]; ball = (pw - 8, ph - 8)
        def play(t):
            s = sin(2 * t); return rig('play', bob=1.4 * up01(2 * t), sway=1.6 * s, tilt=.03 * s, squash=.03 * sin(4 * t),
                blobs=((*ball, 12, 2.6 * sin(2 * t, .08), 0), (8, ph - 22, 10, -1.4 * sin(2 * t, -.1), 1.2 * sin(2 * t))))
        add('play', loop(40, play), 18)

        # grooming: eyes closed, one paw lifted to the mouth
        bl = pose('blink'); mx, my = bl.neck[0], bl.neck[1]
        def groom(t):
            f = rig('blink', bob=2.2 * up01(t), tilt=.04 * sin(t, .05), blobs=wag(t, 1.0)); lick = up01(t, .5); th, so, _, _ = c['legs']
            arm(f.px, (mx - 8, my + 14), (mx - 3, my + 2 - 2.6 * lick), th, so)
            return f
        add('groom', loop(18, groom), 15)

        # eating: head dips into the bowl from the reference
        bowl = np.array(Image.open(os.path.join(B.HERE, 'keyposes', 'eating.png')).convert('RGBA'))[31:, :32]; bowl[:5][(bowl[:5, :, 0].astype(int) - bowl[:5, :, 1]) > 70] = rgb(132, 84, 56); bowl[:4][bowl[:4, :, :3].astype(int).sum(-1) > 560] = 0; bh, bw = bowl.shape[:2]
        def eat(t):
            k = .5 + .5 * sin(t); f = rig('blink', bob=9 + 3.2 * k, squash=.05, sway=.6 * sin(3 * t), blobs=wag(t))
            x0, y0 = mx - bw // 2, BASE + 1 - bh; m = bowl[..., 3] > 0; f.px[y0:y0 + bh, x0:x0 + bw][m] = bowl[m]; return f
        add('eating', loop(18, eat), 16)

        def bounce(height, a, sway):
            hx, hy, hr = c['happytail']; out = 1 if hx > 20 else -1
            def fn(t):
                h = max(0.0, float(np.sin(TAU * t))) if t < .5 else 0.0; sq = .10 * float(np.sin(np.pi * (t - .5) * 2)) if t >= .5 else -.04 * float(np.sin(TAU * t))
                return rig('happy', lift=height * h, squash=sq, sway=sway * sin(t, .1), tilt=.03 * sin(t), blobs=((hx, hy, hr, out * a * sin(2 * t), -a * .7 * up01(2 * t)),))
            return fn
        add('happy', loop(18, bounce(6, 2.0, 1.0)), 24)
        add('excited', loop(16, bounce(9, 2.8, 2.4)), 25)
        add('sad', loop(28, lambda t: rig('sad', bob=2.0 * up01(t), sway=.6 * sin(t), blobs=((*earl['sad'], 8, -1, 1.5), (*ear['sad'], 8, 1, 1.5)))), 12)
        add('curious', loop(28, lambda t: rig('idle', bob=1.3 * up01(t), sway=1.8 * sin(t), tilt=.05 + .05 * sin(t, -.08), blobs=wag(t) + flick('idle', t, .35))), 13)
        add('confused', loop(28, lambda t: rig('idle', src=self.face('idle', None, 'half'), bob=1.2 * up01(t), sway=1.8 * sin(t), tilt=-.07 + .05 * sin(t), blobs=wag(t))), 13)

        gasp = self.face('idle', None, 'open')
        def shock(t):
            up = float(np.sin(np.pi * t / .3)) if t < .3 else 0; sq = -.07 * up if t < .3 else .11 * float(np.exp(-(t - .3) * 9) * np.cos((t - .3) * 26))
            return rig('idle', src=gasp, lift=6 * up, squash=sq, blobs=((*tb, -2.4 * min(1, t / .15), -1.5),) if tb else ())
        add('surprised', [shock(i / 25) for i in range(26)], 24, loop=False)

        say = 'closed half open open half closed half open half closed closed half open open open half half open half closed closed closed half half'.split(); n = len(say)
        level = [dict(open=1.0, half=.5, closed=0.0)[k] for k in say]; soft = [(level[i - 1] + 2 * level[i] + level[(i + 1) % n]) / 4 for i in range(n)]
        M = {k: self.face('idle', None, k) for k in ('open', 'half', 'closed')}
        add('talking', [rig('idle', src=M[say[i]], bob=1.2 - 2 * soft[i], sway=.9 * sin(i / n), tilt=-.03 * soft[i], tail=7 * sin(i / n), curl=14 * sin(i / n, -.2), blobs=wag(i / n)) for i in range(n)], 15)

        blinking('listening', lambda l: loop(26, lambda t: rig('sit', src=self.face('sit', l), bob=1.2 * up01(t), sway=1.4 + 1.0 * sin(t), tilt=.045 + .025 * sin(t, .1), blobs=flick('sit', t, .25) + flick('sit', t, .55, -1))), 14)
        ponder = self.face('sit', 'half')
        add('thinking', loop(30, lambda t: rig('sit', src=ponder, bob=1.2 * up01(2 * t), sway=1.7 * sin(t), tilt=-.05 + .035 * sin(t, -.05))), 13)

        jh, jw = B.KEY['jump'].shape[:2]
        add('dragged', loop(20, lambda t: rig('jump', lift=9, lean=.045 * sin(t), blobs=((12, jh - 6, 10, 2.0 * sin(t), 1.4 * sin(2 * t)), (jw - 8, jh - 18, 9, 1.6 * sin(t, .12), -1.4 * sin(2 * t)), (5, 18, 9, -1.8 * sin(t, .3), 1.2 * sin(2 * t))))), 19)
        add('petting', loop(22, lambda t: rig('blink', bob=2.0 + 1.6 * sin(2 * t), sway=2.2 * sin(t), tilt=.05 * sin(t, -.04), blobs=wag(t, 2.0) + ((*earl['blink'], 8, -1.4, 1.3), (*ear['blink'], 8, 1.4, 1.3)))), 17)

        cross = self.face('idle', 'half'); o = pose('idle').o
        for i, (x, y, w, h) in enumerate(c['eyes']['idle']):            # slanted brows
            for k in range(w + 1): cross[o[1] + y - 1 + int(round((k if i == 0 else w - k) * 3 / w)), o[0] + x + k] = INK
        add('angry', loop(20, lambda t: rig('idle', src=cross, bob=2.0 + .9 * sin(2 * t), sway=.5 * sin(3 * t), blobs=wag(2 * t, 2.4) + ((*earl['idle'], 8, -1.6, 1.8), (*ear['idle'], 8, 1.6, 1.8)))), 15)
        return A

    def grab(self):
        f = pose('jump'); return f.neck[0] - 12, f.head[1] + 13 - 9


if __name__ == '__main__':
    for cid in sys.argv[1:] or BREEDS:
        cat = Cat(cid); B.save(cat.build(), cid, cat.c['name'], cat.c['order'], cat.grab())

"""Step 2b: the other cats. Uses the same rig as MEO (build.py) on each breed's own key poses.

The reference has 10 poses per breed. The remaining animations (walking up/down, eating, grooming,
talking, being carried...) are built from those poses, so coat, face and proportions never change.
All coordinates below are pixels inside a key pose.
"""
import os, sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd
import build as B
import life
from legs import darker
from moves import standing, arm, chest, with_mouth, add_moves, Kit
from build import INK, rig, loop, twitch, sin, up01, lerp_keys, pose, Frame, TAU

B.H, B.BASE = 80, 78                      # some of these cats are taller than MEO
B.YY, B.XX = np.mgrid[0:B.H, 0:B.W].astype(float)
W, H, BASE, CX, XX, YY = B.W, B.H, B.BASE, B.CX, B.XX, B.YY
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
        walktail=((-3, 0, 13, 26, (9, 27)), ((13, 0, 16, 14),)), tailblob=(4, 40, 11), happytail=(48, 32, 12), reach=6, size=(6.6, 3.9), sock=5, gallop=8, fold=.7, clean=.72, stamp=True),
    'maine-coon': dict(name='เมนคูน', order=2,
        meta=dict(idle=(30, (33, 8), (33, 37)), blink=(28, (29, 8), (28, 33)), sit=(22, (22, 6), (23, 35)), walk=(30, (45, 8), (43, 35)), run=(27, (38, 9), (36, 31)),
                  sleep=(27, (20, 8), (20, 28)), jump=(26, (38, 6), (34, 28)), play=(25, (36, 6), (34, 25)), happy=(23, (21, 5), (22, 33)), sad=(23, (26, 5), (26, 31))),
        eyes=dict(idle=((27, 21, 7, 7), (41, 21, 6, 7)), sit=((13, 19, 8, 6), (27, 19, 7, 6)), walk=((47, 20, 6, 6),)), mouth=(38, 31), sitmouth=(24, 29),
        legs=(rgb(152, 122, 106), rgb(255, 246, 236), rgb(112, 86, 78), rgb(206, 180, 164)), fore=(rgb(255, 246, 236), rgb(206, 180, 164)), walk=(47, 11, 43, 43, (49, 41)), fur=(15, 30, 31, 45),
        walktail=((-3, 8, 14, 41, (11, 39)), ((14, 8, 18, 27), (-3, 41, 11, 44))), tailblob=(6, 45, 13), happytail=(42, 48, 9), reach=7),
    'british': dict(name='บริติชชอร์ตแฮร์', order=3,
        meta=dict(idle=(27, (32, 4), (31, 33)), blink=(28, (28, 6), (28, 32)), sit=(19, (19, 3), (19, 31)), walk=(29, (40, 4), (38, 31)), run=(26, (38, 5), (34, 28)),
                  sleep=(28, (20, 8), (20, 28)), jump=(26, (38, 5), (34, 28)), play=(23, (32, 5), (30, 26)), happy=(24, (18, 7), (21, 35)), sad=(20, (22, 6), (20, 32))),
        eyes=dict(idle=((26, 17, 5, 6), (40, 16, 5, 6)), sit=((13, 16, 6, 5), (26, 16, 5, 5)), walk=((38, 16, 5, 5), (49, 15, 4, 5))), mouth=(36, 26), sitmouth=(23, 24),
        legs=(rgb(176, 165, 174), rgb(186, 176, 184), rgb(122, 110, 124), rgb(128, 116, 130)), walk=(47, 9, 42, 42, (48, 38)), fur=(8, 27, 23, 43),
        chest=rgb(190, 180, 188), walktail=((-3, 5, 13, 24, (6, 26)), ((12, 5, 20, 19),)), tailblob=(4, 45, 11), happytail=(45, 42, 11), reach=7),
    'siamese': dict(name='วิเชียรมาศ', order=4,
        meta=dict(idle=(28, (33, 10), (32, 37)), blink=(26, (28, 8), (28, 34)), sit=(20, (22, 9), (20, 35)), walk=(31, (42, 10), (42, 37)), run=(25, (36, 9), (35, 30)),
                  sleep=(28, (22, 10), (22, 30)), jump=(26, (36, 8), (34, 32)), play=(23, (30, 9), (28, 30)), happy=(22, (20, 10), (24, 37)), sad=(26, (34, 8), (32, 30))),
        eyes=dict(idle=((22, 22, 10, 11), (41, 21, 8, 10)), sit=((14, 22, 8, 9), (31, 21, 6, 9)), walk=((35, 22, 7, 9), (50, 20, 6, 9))), mouth=(38, 33), sitmouth=(27, 31),
        legs=(rgb(236, 208, 184), rgb(112, 80, 72), rgb(150, 116, 102), rgb(84, 60, 58)), walk=(50, 9, 45, 46, (50, 40)), fur=(13, 32, 28, 45),
        chest=rgb(253, 238, 222), walktail=((-3, 14, 11, 36, (9, 36)), ()), idletail=(-3, 31, 11, 55, (11, 55)), tailblob=None, happytail=(4, 52, 8), reach=7),
    'orange': dict(name='แมวส้ม', order=5, clean=.70,
        meta=dict(idle=(30, (34, 7), (34, 35)), blink=(27, (28, 7), (28, 34)), sit=(23, (24, 7), (24, 34)), walk=(33, (48, 6), (45, 35)), run=(26, (40, 7), (36, 28)),
                  sleep=(27, (20, 8), (20, 26)), jump=(26, (36, 7), (34, 30)), play=(24, (32, 7), (30, 28)), happy=(22, (21, 7), (21, 38)), sad=(21, (24, 7), (22, 32))),
        eyes=dict(idle=((28, 19, 6, 7), (42, 18, 5, 7)), sit=((20, 19, 6, 7), (34, 17, 5, 7)), walk=((48, 19, 6, 7), (60, 19, 3, 6))), mouth=(38, 30), sitmouth=(30, 29),
        legs=(rgb(252, 178, 104), rgb(255, 242, 226), rgb(210, 126, 70), rgb(232, 196, 172)), fore=(rgb(255, 242, 226), rgb(232, 196, 172)), walk=(47, 11, 46, 43, (49, 40)), fur=(14, 26, 28, 38), stamp=True,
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
            for i in range(2 if big else 1): p[y + 1 + j, x + 1 + (w >= 8) + i] = WHITE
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


def c_(cat):
    """Leg colours. A pale chest runs on into the forelegs instead of stopping at a band of fur."""
    c = cat.c; fore = c.get('fore'); return c['legs'] if fore is None else (*c['legs'], *fore)


class Cat:
    toy = None      # a ball of yarn
    def __init__(self, cid):
        self.id, self.c = cid, BREEDS[cid]
        d = os.path.join(B.HERE, 'keyposes', cid)
        B.KEY.clear(); B.TAILS.clear(); B.TAIL_EXTRA.clear(); B.META.clear()
        for n, (cx, head, neck) in self.c['meta'].items():
            B.KEY[n] = np.array(Image.open(os.path.join(d, n + '.png')).convert('RGBA')); B.META[n] = (cx, head, neck, 0)
        if cid == 'siamese':
            import siamese
            for n in siamese.FACES:
                B.KEY[n], eyes, mouth = siamese.redraw(B.KEY[n], n)
                if n in self.c['eyes']: self.c['eyes'][n] = eyes
                if n in ('idle', 'sit'): self.c['mouth' if n == 'idle' else 'sitmouth'] = mouth
        else:
            for n, eyes in self.c['eyes'].items(): open_eyes(B.KEY[n], eyes, self.c.get('stamp', False))
        box, extra = self.c['walktail']; B.TAILS['walk'] = box; B.TAIL_EXTRA['walk'] = extra
        if 'idletail' in self.c: B.TAILS['idle'] = self.c['idletail']
        self.make_meo_poses()

    def face(self, name, lids=None, mouth=None):
        k = B.KEY[name].copy()
        if mouth: k = with_mouth(k, self.c['mouth' if name == 'idle' else 'sitmouth'], mouth)
        if lids: k = with_lids(k, self.c['eyes'][name], lids == 'closed')
        return self.place(name, k)

    def place(self, name, k):
        old = B.KEY[name]; B.KEY[name] = k; f = pose(name); B.KEY[name] = old
        return f.px

    # ------------------------------------------------------------ walking
    def side(self, lids=None):
        yc, hind, front, hy, (cx, cy) = self.c['walk']; ox, oy = pose('walk').o; p = self.face('walk', lids)
        p[oy + cy:, ox + cx:] = 0; p[(YY > oy + hy - 9) & (XX < ox + hind - 7 + (YY - oy - hy + 9) * .7)] = 0; B.arch(p, oy + yc, ox + hind, ox + front)
        nx, ny = self.c['meta']['walk'][2]; pale = self.c.get('chest', c_(self)[1]); z = hy - 2
        p = chest(p, (ox + front + self.c.get('bulge', 1), oy + (ny + hy) / 2 + 2), self.c.get('breast', (9, 9.5)), pale, oy + ny - 2, clean=self.c.get('clean', .84 if 'chest' in self.c else 0), hip=ox + front - 1)
        return p, [(ox + front - 1, oy + z), (ox + hind + 3, oy + z), (ox + front + 1, oy + z + 1), (ox + hind + 8, oy + z + 1)], oy + hy - 4

    def walk(self, lids=None):
        p, hips, zone = self.side(lids); return B.side_walk('walk', p, hips, c_(self), self.c.get('sock', 5), zone, self.c['reach'] + 1, self.c.get('size', (7.2, 3.9)), amp=6, curl=13)

    def run(self):
        p, hips, zone = self.side(); return B.side_run('walk', p, hips, c_(self), self.c.get('sock', 5), zone, self.c.get('size', (7.2, 3.8)), reach=self.c.get('gallop', 11), lift=self.c.get('fold', 1.0), base=-9)

    def tail_sprite(self):
        (x0, y0, x1, y1, _), extra = self.c['walktail']; k = B.KEY['walk']; m = np.zeros(k.shape[:2], bool)
        for a, b, c, d in ((x0, y0, x1, y1), *extra): m[max(0, b):d, max(0, a):c] = True
        t = np.where(m[..., None], k, 0).astype('uint8'); ys, xs = np.nonzero(t[..., 3]); return t[ys.min():ys.max() + 1, xs.min():xs.max() + 1]

    def front(self, lids=None):
        base = pose('sit'); src = self.face('sit', lids); neck, cut, half = base.neck[1], BASE - 9, 13
        src[cut:] = 0; yy = slice(neck + 3, cut); src[yy, :CX - half] = 0; src[yy, CX + half + 1:] = 0
        for y in range(neck + 3, cut):
            xs = np.nonzero(src[y, :, 3])[0]
            if len(xs): src[y, xs[0]] = src[y, xs[-1]] = INK
        return B.front_walk('sit', src, B.hanging_tail(self.tail_sprite()[:, ::-1], CX + 5, cut - 6, 6, 14), c_(self), self.c.get('sock', 5), cut, half)

    # ------------------------------------------------------------ everything
    def build(self):
        A, c = {}, self.c
        def add(name, frames, fps, loop=True, **kw): A[name] = dict(frames=frames, fps=fps, loop=loop, **kw)
        def blinking(name, make, fps, **kw):
            for sfx, l in (('', None), ('_half', 'half'), ('_closed', 'closed')): add(name + sfx, make(l), fps, **kw)
            A[name]['blink'] = dict(half=name + '_half', closed=name + '_closed')
        i0 = pose('idle'); add('blink', [Frame(self.face('idle', k), i0.head, i0.neck, 0) for k in ('half', 'closed', 'closed', 'half')], 16, loop=False)
        stride = B.stride(c['reach'] + 1)
        blinking('walk_right', self.walk, 36, stride=stride)
        mirror = lambda fr: [Frame(w.px[:, ::-1].copy(), (W - 1 - w.head[0], w.head[1]), (W - 1 - w.neck[0], w.neck[1]), -w.tilt) for w in fr]
        for s in ('', '_half', '_closed'): A['walk_left' + s] = {**A['walk_right' + s], 'frames': mirror(A['walk_right' + s]['frames']), 'facing': 'left'}
        A['walk_left']['blink'] = dict(half='walk_left_half', closed='walk_left_closed')
        blinking('walk_down', self.front, 27, stride=17, facing='none')
        add('walk_up', B.back_walk(3, self.back_up), 27, stride=17, facing='none')
        add('run', self.run(), 42, stride=84)

        bowl = np.array(Image.open(os.path.join(B.HERE, 'keyposes', 'eating.png')).convert('RGBA'))[31:, :32]; bowl[:5][(bowl[:5, :, 0].astype(int) - bowl[:5, :, 1]) > 70] = rgb(132, 84, 56); bowl[:4][bowl[:4, :, :3].astype(int).sum(-1) > 560] = 0
        kit = Kit('walk', self.side, self.face, c_(self), self.c.get('sock', 5), self.c.get('size', (7.2, 3.9)), self.c['reach'] + 1, (6, 13), bowl, self.toy)
        add_moves(add, kit)
        for n, m in life.add_life(add, self.actor(bowl, kit)).items(): A[n].update(m)
        return A

    def actor(self, bowl, kit):
        """Which artwork this breed uses for each motion, and where its ears, paws and tail are in it."""
        c = self.c; art = dict(petting='blink', curious='idle', confused='idle', surprised='idle', talking='idle', angry='idle', listening='sit', thinking='sit',
                               excited='happy', crouch='walk', air='jump', dragged='jump', stretch='walk')
        cross = self.face('idle', 'half'); o = pose('idle').o
        for i, (x, y, w, h) in enumerate(c['eyes']['idle']):            # slanted brows
            for k in range(w + 1): cross[o[1] + y - 1 + int(round((k if i == 0 else w - k) * 3 / w)), o[0] + x + k] = INK
        k = B.KEY['sad']; tear = (k[..., 3] > 0) & (k[..., 2].astype(int) > k[..., 0].astype(int) + (14 if self.id == 'siamese' else 3)) & (k[..., :3].astype(int).sum(-1) > 330)
        if self.id != 'british':
            for y, x in zip(*np.nonzero(tear)):                                             # cats do not cry
                near = [tuple(k[j, i]) for j in range(max(0, y - 5), min(k.shape[0], y + 6)) for i in range(max(0, x - 5), min(k.shape[1], x + 6)) if k[j, i, 3] and not tear[j, i] and k[j, i, :3].astype(int).sum() > 480 and k[j, i, 0] > k[j, i, 2]]
                if near: k[y, x] = max(set(near), key=near.count)
        bh, bw = bowl.shape[:2]; bl = pose('blink'); mx, my = bl.neck[0], bl.neck[1]
        jh, jw = B.KEY['jump'].shape[:2]
        def ear(role, side, back, down):
            if role == 'sleep': side = -1
            hx, hy = B.META[art.get(role, role)][1]; return [(hx + side * 12, hy + 1, 7, side * back, down)]
        wag_ = [0.0, 0.0]
        def tail(role, wag, tip):
            name = art.get(role, role); a = .10 * wag + .11 * tip; wag_[:] = [wag, tip]
            if role == 'eating': return {}, [(63, 26 + self.eat_up, 12, .14 * tip, 0)]
            if name == 'happy': hx, hy, hr = c['happytail']; s_ = 1 if hx > 20 else -1; return {}, [(hx, hy, hr, s_ * a, -.35 * abs(a))]
            if name == 'idle' and 'idletail' in c: return dict(tail=wag, tip=tip), []
            return {}, [(*c['tailblob'], a, -.4 * abs(a))] if name in ('idle', 'blink') and c['tailblob'] else []
        def paw(role, dx, dy): return [(28, 38, 8, dx, dy)] if role == 'sleep' else [(15, 41 + self.wash_up, 9, dx, dy)]
        def draw(role, lid, mouth, blobs=(), sleep=0.0, lick=0.0, dip=0.0, jaw=0.0, hang=None, rise=0.0, bow=None, **kw):
            if role == 'crouch': return standing(kit, tail=.6 * wag_[0], curl=.6 * wag_[1], low=kw['low'], back=kw['back'], nod=kw['nod'])
            name = art.get(role, role); src = None; blobs = list(blobs)
            if role == 'angry': src = cross
            elif name in ('idle', 'sit') and (lid or mouth not in (None,)): src = self.face(name, lid if lid in ('half', 'closed') else None, mouth)
            if role == 'sleep': blobs += [(26, 4, 27, .5 * sleep, -2.4 * sleep)]
            if role == 'eating': blobs += [(23, 12 + self.eat_up, 21, .5 * jaw, 2.0 * dip - .8), (23, 26 + self.eat_up, 7, 0, .7 * jaw)]
            if hang is not None:
                q = hang; kw = dict(lift=9, lean=.026 * sin(q)); blobs += [(12, jh - 6, 10, -1.1 * sin(q, -.12), .6 * up01(q)), (jw - 8, jh - 18, 9, -.9 * sin(q, -.18), .6 * up01(q, .1)), (5, 18, 9, -1.0 * sin(q, -.24), 0)]
            if role == 'air': kw['lift'] = 13 * rise
            if bow is not None:
                kw = dict(tail=6 * bow, curl=10 * bow)
                def field(f): w = B.smooth((XX - CX + 12) / 30); return 2.5 * bow * w, .17 * bow * w * (BASE - YY)
                kw['extra'] = field
            f = rig(name, src=src, blobs=blobs, **kw)
            if role in ('groom', 'eating'):                              # the outline stays closed around body and tail in every frame
                on = f.px[..., 3] > 0; rim = on & ~nd.binary_erosion(on) & (f.px[..., :3].astype(int).sum(-1) > 200)
                f.px[rim & ((YY >= f.neck[1]) if role == 'groom' else (XX >= CX + 6))] = INK
            if role == 'eating': m = bowl[..., 3] > 0; x0, y0 = self.bowl; f.px[y0:y0 + bh, x0:x0 + bw][m] = bowl[m]
            return f
        a = life.Cat(draw, ear, tail, paw); a.facing = dict(eating=dict(facing='left')); return a

    # ------------------------------------------------------------ washing and eating: MEO's body language
    # In the 'blink' pose: the mouth, and where the jaw meets the neck on the left and right.
    JAW = {'persian': ((34, 26), (10, 30), (47, 29)), 'maine-coon': ((33, 31), (11, 33), (50, 33)), 'british': ((34, 26), (13, 31), (47, 31)),
           'siamese': ((34, 32), (15, 33), (41, 33)), 'orange': ((34, 28), (13, 32), (45, 31))}
    # MEO's coat -> this coat: stripes, three tones of fur, shade and light of the white parts
    COAT = {'persian': ((226, 206, 198), (238, 220, 211), (246, 232, 222), (252, 242, 234), (236, 218, 208), (255, 249, 242)),
            'maine-coon': ((92, 72, 66), (132, 104, 92), (156, 124, 108), (178, 144, 126), (232, 206, 190), (255, 248, 240)),
            'british': ((146, 134, 148), (164, 152, 163), (176, 165, 174), (186, 176, 184), (182, 171, 180), (200, 190, 198)),
            'siamese': ((240, 214, 192), (247, 226, 206), (252, 234, 216), (254, 240, 226), (244, 220, 200), (254, 241, 228)),
            'orange': ((216, 132, 74), (240, 162, 92), (252, 180, 106), (255, 196, 128), (244, 218, 194), (255, 245, 230))}

    def recolour(self, art, dark=None):
        """Paints MEO's artwork with this coat, using colours the breed already has. dark: mask of the points (paws, tail) of a siamese."""
        own = B.KEY['blink']; own = np.unique(own[own[..., 3] > 0][:, :3].astype(int), axis=0)
        near = lambda c: np.array([*own[((own - np.array(c)) ** 2).sum(1).argmin()], 255], 'uint8')
        stripe, low, mid, high, shade, light = map(near, self.COAT[self.id]); lum = art[..., :3].astype(int).mean(-1); on = art[..., 3] > 0
        out = art.copy()
        for lo, hi, c in ((24, 88, stripe), (88, 112, low), (112, 136, mid), (136, 176, high), (176, 222, shade), (222, 256, light)): out[on & (lum >= lo) & (lum < hi)] = c
        if dark is not None:
            m = on & dark & (lum >= 24); out[m] = self.c['legs'][1]; out[m & (lum < 88)] = self.c['legs'][3]; out[m & (lum > 176) & (lum < 222)] = darker(self.c['legs'][1], .85)
        return out

    def turned_head(self, chin):
        """This cat's own head, eyes closed, looking the way MEO looks in these poses. Returns pixels, mouth and top of the head."""
        k = B.KEY['blink']; (mx, my), (lx, ly), (rx, ry) = self.JAW[self.id]; h, w = k.shape[:2]; y, x = np.mgrid[0:h, 0:w]
        u = np.clip((x - lx) / (rx - lx), 0, 1); jaw = ly + (ry - ly) * u + 3.4 * np.sqrt(np.clip(1 - (2 * u - 1) ** 2, 0, 1))
        m = (y <= jaw) & (k[..., 3] > 0) & ((x >= lx - 1) & (x <= rx + 1) | (y < min(ly, ry) - 1)); lab, _ = nd.label(m, np.ones((3, 3))); m = lab == lab[my - 4, mx]
        p = np.where(m[..., None], k, 0).astype('uint8'); edge = m & ~np.roll(m, -1, 0) & (y > ly - 3)
        if chin: p[edge] = INK
        else: p[edge & ((u < .16) | (u > .84))] = INK
        hx, hy = B.META['blink'][1]; return p[:, ::-1], (w - 1 - mx, my), (w - 1 - hx, hy)

    def head_from_behind(self, back):
        """The outline of this cat's head without a face: fur as on the back of MEO's head, ears seen from behind."""
        p, _, top = self.turned_head(False); (_, (lx, ly), (rx, _)) = self.JAW[self.id]; h, w = p.shape[:2]; lx, rx = w - 1 - rx, w - 1 - lx
        on = p[..., 3] > 0; lum = p[..., :3].astype(int).sum(-1); core = nd.binary_erosion(on, np.ones((3, 3)), iterations=2); keep = on & (lum < 330) & ~core
        fur = self.recolour(back); coat = near = fur[20, 20]; out = p.copy(); ear = self.c['legs'][3] if self.id == 'siamese' else darker(self.c['legs'][0], .9)
        point = nd.binary_opening((lum > 200) & (lum < 420) & on, np.ones((2, 2))) if self.id == 'siamese' else np.zeros(on.shape, bool)
        for y, x in zip(*np.nonzero(on & ~keep)):
            r, g_, b_ = p[y, x, :3].astype(int); pink = r > g_ + 45 and b_ > g_ - 12
            if y < top[1] + 1 or (y < 16 and (pink or point[y, x])): out[y, x] = ear; continue
            X = int(round(4 + (x - lx) / (rx - lx) * 31)); Y = 30 - (ly - y); Y = Y if Y < 22 else 43 - Y
            X, Y = min(max(X, 7), 33), min(max(Y, 10), 21); c = back[Y, X]; own_ear = Y < 18 and not 13 < X < 28      # MEO's ears stay out of it
            out[y, x] = fur[Y, X] if not own_ear and c[3] and c[:3].astype(int).sum() > 130 and int(c[0]) - int(c[1]) < 45 else coat
        out[on & ~nd.binary_erosion(on) & (out[..., :3].astype(int).sum(-1) > 260)] = INK
        return out, (int((lx + rx) / 2), ly), top

    def like_meo(self, name, art, centre, mouth, dark, over, chin, drop=lambda h, w: np.zeros((h, w), bool), own_head=None):
        """MEO's pose with this cat's coat and head. mouth: where the mouth belongs; over: parts that lie in front of the head; drop: MEO's own head."""
        TOP = 8; art = np.pad(art, ((TOP, 0), (3, 3), (0, 0))); h, w = art.shape[:2]; y, x = np.mgrid[0:h, 0:w]; y = y - TOP; x = x - 3
        body = self.recolour(art, dark(x, y) if self.id == 'siamese' else None); body[drop(x, y)] = 0
        bare = nd.binary_dilation(np.pad(body[..., 3] == 0, 1, constant_values=True))[1:-1, 1:-1] & (body[..., 3] > 0) & (y > 30); body[bare] = INK
        thin = nd.convolve((body[..., 3] > 0).astype(int), np.ones((3, 3), int), mode='constant') < 4; body[thin] = 0     # specks
        head, (mx, my), (tx, ty) = own_head or self.turned_head(chin); out = body.copy(); dx, dy = mouth[0] - mx, mouth[1] - my
        for j, i in zip(*np.nonzero(head[..., 3])):
            Y, X = j + dy + TOP, i + dx + 3
            if 0 <= Y < h and 0 <= X < w: out[Y, X] = head[j, i]
        front = over(x, y) & (art[..., 3] > 0); out[front] = body[front]
        top = np.nonzero(out[..., 3].any(1))[0][0]; out = out[top:]
        B.KEY[name] = out; B.META[name] = (centre + 3, (tx + dx + 3, ty + dy + TOP - top), (centre + 3, 34 + TOP - top), 0); return TOP - top

    def make_meo_poses(self):
        art = lambda n: np.array(Image.open(os.path.join(B.HERE, 'keyposes', n + '.png')).convert('RGBA'))
        # washing: the raised paw is a closed shape in MEO's drawing
        g = art('groom'); lab, _ = nd.label((g[..., 3] > 0) & (g[..., :3].astype(int).sum(-1) >= 150)); paw = lab == lab[40, 12]; ring = nd.binary_dilation(paw, np.ones((3, 3)), iterations=2)
        at = lambda m, x, y: m[np.clip(y, 0, m.shape[0] - 1), np.clip(x, 0, m.shape[1] - 1)]
        feet = lambda x, y: at(paw, x, y) & (y < 45 + (x * 5) % 2) | (y >= 50 + (x * 7) % 3 // 2) & ((x < 15) | (x > 15) & (x < 30) | (x > 31) & (x < 37) & (y > 51))
        up = self.like_meo('groom', g, 22, (17, 32), feet, lambda x, y: at(ring, x, y) & (y >= 34) & (x < 22), False, drop=lambda x, y: (y < 34) | (y < 36) & (x > 33) & (x > 40 - (y - 33)))
        k = B.KEY['groom']; k[33 + up, 17 + 3:21 + 3] = rgb(198, 98, 100); k[34 + up, 18 + 3:20 + 3] = PINK; self.wash_up = up
        e = art('eating'); e[:, :32][31:] = 0                                              # the bowl is drawn last, in front of the head
        points = lambda x, y: (x >= 57) | (x < 54) & (y >= 39 + (x * 7) % 3 // 2 + (x > 44))
        self.eat_up = self.like_meo('eating', e, 33, (16, 32), points, lambda x, y: np.zeros(x.shape, bool), True, drop=lambda x, y: (x < 36) & (y < 31))
        # walking away: the curve of the back lies in front of the head, the tail starts at the rump
        b = art('back'); rim = lambda x: np.interp(x, [8, 9, 11, 13, 15, 16, 19, 28, 30, 33, 34, 35, 36, 38, 39], [32, 31, 30, 28, 26, 24, 23, 23, 25, 26, 28, 29, 31, 34, 0])
        away = lambda x, y: (x >= 8) & (y >= rim(x)); socks = lambda x, y: (x >= 40) | (y >= 43 + (x * 7) % 3 // 2) & (x > 10) & (x < 30) & ((x > 20) | (y > 42))
        self.back_up = self.like_meo('back', b, 22, (20, 30), socks, away, False, drop=lambda x, y: ~away(x, y), own_head=self.head_from_behind(b))
        B.TAILS['back'] = (42, 26 + self.back_up, 63, 46 + self.back_up, (41, 42 + self.back_up))
        self.bowl = (pose('eating').o[0] + 3, pose('eating').o[1] + 31 + self.eat_up)

    def grab(self):
        f = pose('jump'); return f.neck[0] - 12, f.head[1] + 13 - 9


if __name__ == '__main__':
    for cid in sys.argv[1:] or BREEDS:
        cat = Cat(cid); A = cat.build(); B.save(A, cid, cat.c['name'], cat.c['order'], cat.grab(), cat.bowl)

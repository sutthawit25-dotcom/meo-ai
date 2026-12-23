"""Step 2d: the dogs. They move exactly like the cats (same rig, same legs); only the artwork and the happier tail differ.

Run:  python3 draw_dogs.py && python3 build_dogs.py [dog ...]
"""
import json, os, sys
import numpy as np
from scipy import ndimage as nd
import build as B
import build_breeds as C
import draw_dogs as D
import playing
from build import INK
from moves import fitted

rgb = D.rgb
INFO = json.load(open(os.path.join(B.HERE, 'keyposes', 'dogs.json')))
WAG = {'corgi': 1.3, 'dalmatian': 2.4, 'pomeranian': 1.4, 'golden': 2.4}
# tail boxes in the ginger cat's poses: x0, y0, x1, y1, where it joins the body, and further boxes
TAILS = {'idle': ((-20, 32, 15, 61, (15, 52)), ()), 'sit': ((-20, 33, 1, 62, (5, 51)), ((1, 34, 6, 44),)), 'happy': ((-20, 36, 9, 63, (10, 55)), ()),
         'blink': ((-20, 33, 1, 62, (5, 51)), ((1, 34, 6, 44),)), 'sad': ((-20, 31, 1, 62, (4, 45)), ()), 'walk': ((-20, -20, 13, 30, (13, 30)), ((13, -20, 23, 22),))}


def config(dog):
    """The ginger cat's measurements, moved to where the dog's artwork starts."""
    o, info, d = C.BREEDS['orange'], INFO[dog], D.DOGS[dog]; hi, base, low, line = d['fur']; light, shade = d['white']
    by = lambda n, p: (p[0] + info[n]['shift'][0], p[1] + info[n]['shift'][1]); box = lambda n, b: (*by(n, b[:2]), *by(n, b[2:4]))
    meta = {n: (cx + info[n]['shift'][0], by(n, h), by(n, k)) for n, (cx, h, k) in o['meta'].items() if n in info}
    yc, hind, front, hy, cut = o['walk']; (sx, sy) = info['walk']['shift']; tail_ = dict(TAILS); b0, more0 = TAILS['walk']; tail_['walk'] = (b0, ((13, -20, 21, 27),)) if dog == 'pomeranian' else TAILS['walk']; tail_ = {n: v for n, v in tail_.items() if dog != 'pomeranian' or n not in ('sit', 'blink')}; tail = {n: ((*box(n, b), by(n, b[4])), tuple(box(n, e) for e in more)) for n, (b, more) in tail_.items()}
    far = lambda c: tuple(int(v * .86) for v in c); white_legs = dog == 'dalmatian'
    legs = (rgb(base), rgb(light if not white_legs else base), rgb(far(base) if not white_legs else low), rgb(shade if not white_legs else low))
    pale = {'golden': (hi, low), 'dalmatian': (base, low)}.get(dog, (light, shade)); fore = (rgb(pale[0]), rgb(pale[1])) + ((rgb(d['spots']),) if 'spots' in d else ())
    if dog == 'golden': legs = (rgb(base), rgb(D.mix(hi, light, .5)), rgb(low), rgb(D.mix(low, hi, .45)))
    return dict(name=d['name'], order=d['order'], clean=o['clean'], meta=meta, eyes={n: tuple(map(tuple, info[n]['eyes'])) for n in ('idle', 'sit', 'walk')},
                mouth=tuple(info['idle']['mouth']), sitmouth=tuple(info['sit']['mouth']), legs=legs, fore=fore, chest=fore[0], bulge=2.4, breast=(9.6, 10.5), walk=(yc + sy, hind + sx, front + sx, hy + sy, by('walk', cut)),
                fur=box('walk', o['fur']), walktail=tail['walk'], idletail=tail['idle'][0], tailblob=(*by('blink', (0, 46)), 11), sittail=by('sit', (-2, 46)), happytail=(*by('happy', (4, 50)), 9),
                reach=6 if dog == 'corgi' else 7, size=(7.2, 4.1) if dog != 'dalmatian' else (6.8, 3.6), sock=4 if dog == 'corgi' else 5, gallop=9 if dog == 'corgi' else 11, fold=.5 if dog == 'corgi' else .85, tails=tail)


class Dog(C.Cat):
    toy = playing.TENNIS

    def __init__(self, dog):
        C.BREEDS[dog] = config(dog); super().__init__(dog)
        for n, (box, extra) in self.c['tails'].items(): B.TAILS[n] = box; B.TAIL_EXTRA[n] = extra

    # ---- a dog's own head, drawn for the pose instead of cut out of another one
    def turned_head(self, chin):
        cv = D.Canvas(64, 64); f = D.head(cv, self.id, (32, 34, 1.0, 4, -3.5), 'closed'); return cv.px, f['mouth'], (32, 20)

    def head_from_behind(self, back):
        cv = D.Canvas(64, 64); D.head(cv, self.id, (32, 34, 1.0, 0, 0), behind=True); return cv.px, (32, 45), (32, 20)

    def recolour(self, art, dark=None):
        d = D.DOGS[self.id]; hi, base, low, line = map(rgb, d['fur']); light, shade = map(rgb, d['white']); lum = art[..., :3].astype(int).mean(-1); on = art[..., 3] > 0; out = art.copy()
        for lo, up, c in ((24, 48, line), (48, 112, low), (112, 140, base), (140, 176, hi), (176, 222, shade), (222, 256, light)): out[on & (lum >= lo) & (lum < up)] = c
        fur = on & (lum >= 48) & (lum < 176); tone = nd.uniform_filter(np.where(fur, lum, 118).astype(float), 7); out[fur] = base; out[fur & (tone > 124)] = hi; out[fur & (tone < 96)] = low
        if 'spots' in d: D.spots(out, d['spots'], art.shape[0])
        return D.strands(out, self.id, seed=art.shape[1])

    def like_meo(self, name, art, *rest, **kw):
        """MEO's body without its tail; the dog's own tail goes behind (eating) or on top of the rump (walking away)."""
        art = art.copy(); y, x = np.mgrid[0:art.shape[0], 0:art.shape[1]]
        if name == 'eating': art[(x >= 56)] = 0
        if name == 'back': art[(x >= 39)] = 0
        up = super().like_meo(name, art, *rest, **kw); p = B.KEY[name]
        if name == 'groom': return up
        cx, head, neck, tilt = B.META[name]; left, right = 4, 26; p = np.pad(p, ((0, 0), (left, right), (0, 0))); p = D.rim(p) if name == 'eating' else p; cv = D.Canvas(p.shape[1], p.shape[0]); m = p[..., 3] > 0
        if name == 'eating': D.tail(cv, self.id, (54 + 3 + left, 27 + up, 48), .95); cv.px[m] = p[m]
        else: cv.px[m] = p[m]; D.tail(cv, self.id, (23 + 3 + left, 37 + up, 78), .9 if self.id != 'dalmatian' else 1.05, INK if self.id == 'dalmatian' else None)
        q = cv.px; w = np.nonzero(q[..., 3].any(0))[0][-1] + 1; B.KEY[name] = q[:, left:max(w, left + 40)]; B.META[name] = (cx, head, neck, tilt); return up

    def tail_sprite(self):
        t = super().tail_sprite(); lab, k = nd.label(t[..., 3] > 0, np.ones((3, 3))); n = np.bincount(lab.ravel(), minlength=k + 1); n[0] = 0
        return D.crop(np.where((lab == n.argmax())[..., None], t, 0).astype('uint8'))[0][:np.nonzero((lab == n.argmax()).any(1))[0][[0, -1]] @ np.array([-1, 1]) + 1]

    def make_meo_poses(self): super().make_meo_poses(); B.TAILS.pop('back', None)

    def build(self):
        A = super().build()
        for n, a in A.items():                                                          # a wagging tail may not leave the frame
            for f in a['frames']:                                                       # single pixels that came loose while turning
                on = f.px[..., 3] > 0; lab, k = nd.label(on, np.ones((3, 3))); size = np.bincount(lab.ravel(), minlength=k + 1); f.px[on & (size[lab] < 18)] = 0
            if any((f.px[:, :2, 3] > 0).any() or (f.px[:, -2:, 3] > 0).any() for f in a['frames']): a['frames'] = fitted(a['frames'])
        return A

    def actor(self, bowl, kit):
        a = super().actor(bowl, kit); cat_tail = a.tail; art = dict(petting='blink', listening='sit', thinking='sit', excited='happy')
        def tail(role, wag, tip):
            extra, blobs = cat_tail(role, wag, tip); k = .5 if role in ('angry', 'sad') else min(1.5, WAG[self.id]) if role in ('happy', 'excited') else WAG[self.id]; name = art.get(role, role)
            if name in self.c['tails'] or role in ('curious', 'confused', 'surprised', 'talking', 'angry'): return dict(tail=k * wag, tip=k * tip), []
            if name == 'sit' and not blobs: (x, y), r = self.c['sittail'], 11; blobs = [(x, y, r, .11 * wag + .1 * tip, -.3 * abs(.1 * wag))]
            return extra, [(x, y, r, k * dx, dy) for x, y, r, dx, dy in blobs]
        a.tail = tail; return a


if __name__ == '__main__':
    for dog in sys.argv[1:] or D.DOGS:
        d = Dog(dog); A = d.build(); B.save(A, dog, d.c['name'], d.c['order'], d.grab(), d.bowl, species='dog')
        out = os.path.join(B.HERE, '..', '..', 'assets', 'characters', dog); px = np.zeros((19, 19, 4), 'uint8'); playing.ball(px, 9, 9, .5, d.toy, r=8.6)      # menu picture
        D.Image.fromarray(px).save(os.path.join(out, 'fx', 'yarn.png')); m = json.load(open(os.path.join(out, 'manifest.json'))); m['fx']['yarn'].update(width=19, height=19)
        json.dump(m, open(os.path.join(out, 'manifest.json'), 'w'), ensure_ascii=False, indent=1)

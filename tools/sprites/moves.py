"""Everyday cat behaviours shared by every cat: standing, yawning, blinking slowly, looking around...

Only calm moves live here. They keep the legs of the original artwork, so nothing can break.

Works on any object with the small interface of `Kit` below, so MEO and the other breeds move alike.
"""
import numpy as np
from scipy import ndimage as nd
import build as B
from life import breath
from build import rig, loop, sin, up01, lerp_keys, ease, pose, warp_px, Frame
from legs import compose, Leg, INK, capsule, darker

rgb = lambda *c: np.array([*c, 255], 'uint8')
RED, PINK = rgb(176, 56, 64), rgb(236, 130, 130)


def with_mouth(p, at, kind):
    p = p.copy(); x, y = at
    if kind == 'half':
        p[y, x - 1:x + 2] = INK; p[y + 1, x - 1:x + 2] = RED; p[y + 2, x] = INK
    elif kind == 'open':
        p[y - 1, x - 2:x + 3] = INK; p[y:y + 3, x - 2:x + 3] = RED; p[y + 2, x - 1:x + 2] = PINK; p[y + 3, x - 1:x + 2] = INK
        for j in range(y, y + 3): p[j, x - 3] = p[j, x + 3] = INK
    elif kind == 'yawn':
        for j in range(-1, 8):
            w = (3, 4, 4, 4, 4, 4, 3, 2, 1)[j + 1]
            p[y + j, x - w:x + w + 1] = RED if j < 4 else PINK
            p[y + j, x - w - 1] = p[y + j, x + w + 1] = INK
        p[y - 2, x - 3:x + 4] = INK; p[y + 8, x - 1:x + 2] = INK
        for dx in (-3, 3): p[y - 1:y + 1, x + dx] = rgb(255, 252, 244)      # little fangs
    return p


def arm(px, a, b, upper, sock, r=4.0, elbow=0.0, sock_len=6.5):
    """A raised foreleg: thick at the shoulder, bent at the elbow, with a round paw. No outline where it leaves the body."""
    XX, YY = B.XX, B.YY; vx, vy = b[0] - a[0], b[1] - a[1]; L = max(1.0, float(np.hypot(vx, vy)))
    m = ((a[0] + b[0]) / 2 - vy / L * elbow, (a[1] + b[1]) / 2 + vx / L * elbow)
    d = np.minimum(capsule(XX, YY, a, m, r + 1.6, r), capsule(XX, YY, m, b, r, r - .5)); d = np.minimum(d, np.hypot(XX - b[0], YY - b[1]) - (r + .5))
    root = np.hypot(XX - a[0], YY - a[1]) < r + 1.8; body = px[..., 3] > 0; tip = np.hypot(XX - b[0], YY - b[1]) < sock_len
    px[(d <= 0) & (d > -1.1) & ~(root & body)] = INK
    core = d <= -1.1; px[core & ~(root & body)] = upper; px[core & tip] = sock
    ux, uy = vx / L, vy / L                                             # two toe lines
    for k in (-1.4, 1.4):
        x, y = b[0] + ux * 1.8 - uy * k, b[1] + uy * 1.8 + ux * k
        if core[int(round(y)), int(round(x))]: px[int(round(y)), int(round(x))] = darker(sock, .74)
    return px


def chest(p, centre, radii, colour, below, clean=0.0, hip=None):
    """Fills the breast between chin and forelegs, so the neck runs into the legs as in the reference.
    hip: column of the foreleg. The breast ends in a straight slope just in front of it, so it never bulges over the leg."""
    XX, YY = B.XX, B.YY; cx, cy = centre; rx, ry = radii
    d = np.hypot((XX - cx) / rx, (YY - cy) / ry); m = (d <= 1) & (YY > below)
    if hip is not None:
        u = np.clip((YY - below) / max(1.0, cy + ry - below), 0, 1); front = hip + 7.4 - 1.6 * u
        m &= XX <= front; p[(YY > below + 1) & (XX > front) & (XX > cx)] = 0          # also trims fur that already stood out
        m |= (XX > cx - 2) & (XX <= front) & (YY > below) & (YY <= cy + ry)
    clear = p[..., 3] == 0; line = (p[..., :3].astype(int).sum(-1) < 200) & (p[..., 3] > 0) & (YY > below + 2) & (XX > cx - 3)
    solid = (p[..., 3] > 0) | m; inner = nd.binary_erosion(np.pad(solid, 1), nd.generate_binary_structure(2, 1))[1:-1, 1:-1]
    p[m & (clear | line)] = colour
    p[m & ~inner & (clear | line)] = INK
    if not clean: return p
    lum = p[..., :3].astype(int).sum(-1); ref = int(np.array(colour[:3], int).sum())
    stain = m & inner & (lum < ref * clean) & (lum > 150); p[stain] = colour       # leftovers of the painted-over legs
    return p


class Kit:
    """side: name of the side key pose; make_side(lids) -> (torso, hips, zone); face(pose, lids, mouth) -> pixels."""
    def __init__(self, side, make_side, face, colours, sock, size, reach, tail, bowl, toy=None):
        import playing; self.toy = toy or playing.YARN
        self.side_name, self.make_side, self.face, self.colours, self.sock, self.size, self.reach, self.tail, self.bowl = side, make_side, face, colours, sock, size, reach, tail, bowl


SPACE = 3    # the side view stands a little right of centre, leaving room for the tail


def slid(k, p, **kw):
    """rig() on a side view that was moved right by SPACE."""
    cx, head, neck, tilt = B.META[k.side_name]; B.META[k.side_name] = (cx - SPACE, head, neck, tilt)
    f = rig(k.side_name, src=p, **kw); B.META[k.side_name] = (cx, head, neck, tilt); return f


def standing(k, tail=0.0, curl=0.0, breath=0.0, low=0.0, back=0.0, nod=0.0):
    """Side view, all four paws on the floor. low: how far the body sinks between the legs; back: weight shifted to the hind legs (pixels)."""
    p, hips, zone = k.make_side(None); p = warp_px(p, float(SPACE), 0.0); b = slid(k, p, breath=breath, tail=tail, curl=curl); px, (_, my) = B.steady(b, 0, 0, nod=nod); b = Frame(px, (b.head[0], b.head[1] + my), (b.neck[0], b.neck[1] + my), 0); g = B.BASE - 3; low = round(low); back = round(back)
    b = b.shift(-back, low) if low or back else b; b.px[B.BASE - 1:] = 0        # long belly fur rests on the floor
    L = [Leg((x + SPACE - back, y + low), (x + SPACE, g - (i > 1)), .4 + .42 * low, 0, hind=i % 2 == 1) for i, (x, y) in enumerate(hips)]
    return Frame(compose(b.px, L[:2], L[2:], k.colours, k.sock, zone + low, size=k.size), b.head, b.neck, 0)


def fitted(frames):
    """Slides a whole animation sideways when a tail or paw would leave the frame."""
    x = np.nonzero(sum((f.px[..., 3] > 0).any(0).astype(int) for f in frames))[0]; W = B.W
    d = max(0, 2 - x.min()) - max(0, x.max() - (W - 3))
    return [f.shift(d, 0) for f in frames] if d else frames


def add_moves(add_, k):
    add = lambda name, fr, fps, loop=True, **kw: add_(name, fitted(fr), fps, loop, **kw)
    BASE = B.BASE; F = k.face
    sit = pose('sit'); hx, hy = sit.head
    ear = lambda side, dx, dy: (hx - sit.o[0] + side * 12, hy - sit.o[1] + 2, 8, dx, dy)
    shut = F('sit', 'closed')

    # ---- standing about
    add('stand', loop(32, lambda t: standing(k, breath=breath(t), tail=k.tail[0] * .5 * sin(t), curl=k.tail[1] * .8 * sin(t, -.2))), 14)


    # ---- faces
    def yawn(t):
        o = lerp_keys(t, [(0, 0), (.28, 1), (.66, 1.05), (1, 0)]); m = 'yawn' if o > .7 else 'open' if o > .4 else 'half' if o > .12 else None
        return rig('idle', src=F('idle', 'closed' if o > .3 else 'half' if o > .1 else None, m), bob=-2.4 * o, tilt=-.05 * o, sway=-.8 * o)
    add('yawn', [yawn(i / 31) for i in range(32)], 15, loop=False)
    lid = lambda t: None if t < .12 or t > .92 else 'half' if t < .28 or t > .74 else 'closed'
    add('slow_blink', [rig('idle', src=F('idle', lid(i / 27)), breath=breath(i / 27)) for i in range(28)], 12, loop=False)
    def shake(t):
        e = float(np.sin(np.pi * t)) ** .5; v = sin(5 * t); w = sin(5 * t, -.12)
        return rig('sit', src=shut, sway=3.4 * v * e, tilt=.07 * v * e, bob=1.2 * e, blobs=(ear(-1, 2.0 * w * e, 0), ear(1, 2.0 * w * e, 0)))
    add('shake', [shake(i / 29) for i in range(30)], 30, loop=False)
    def sneeze(t):
        if t < .55: o = ease(t / .55); return rig('idle', src=F('idle', 'half' if o < .5 else 'closed', 'half' if o > .3 else None), bob=-2.6 * o, tilt=-.05 * o)
        u = (t - .55) / .45; j = float(np.exp(-u * 4.5)); return rig('idle', src=F('idle', 'closed' if u < .8 else None), bob=6 * j, squash=.09 * j, tilt=.07 * j, sway=1.8 * j)
    add('sneeze', [sneeze(i / 25) for i in range(26)], 20, loop=False)

    # ---- playing with a ball
    import playing
    add('play', playing.frames(k, k.toy), playing.FPS)

    # ---- drinking
    water = k.bowl.copy(); wet = (water[..., 3] > 0) & (np.arange(water.shape[0])[:, None] < 5) & (water[..., :3].astype(int).sum(-1) > 90); water[wet] = rgb(150, 206, 240)
    water[1, 8:14] = np.where(water[1, 8:14, 3:4] > 0, rgb(226, 244, 252), water[1, 8:14]); bh, bw = water.shape[:2]; bl = pose('blink')
    def drink(t):
        lap = up01(5 * t); f = rig('blink', bob=10.2 + .8 * lap, squash=.05); x0, y0 = bl.neck[0] - bw // 2, BASE + 1 - bh; m = water[..., 3] > 0
        f.px[y0:y0 + bh, x0:x0 + bw][m] = water[m]
        if lap > .5: f.px[y0:y0 + 3, bl.neck[0] - 1:bl.neck[0] + 2] = PINK
        return f
    add('drink', loop(24, drink), 16)

"""Playing with a ball, for every animal. Built from the side view and legs of the walk, so paws really step, reach and land.

One round: lies in wait with a wiggling rump, swats the ball away, stalks it, pounces on it, wrestles it and rolls it back.
Feet only change place while they are in the air.
"""
import numpy as np
import build as B
from build import lerp_keys, sin, smooth, warp_px, rig, Frame, TAU
from legs import compose, Leg, INK, shape

FRAMES, FPS, R = 80, 24, 7
LEFT = 12            # the animal stands this far left of its usual place, leaving room for the ball
FAR_X = 84           # where the ball stops
rgb = lambda *c: np.array([*c, 255], 'uint8')
YARN = dict(tones=(rgb(250, 160, 176), rgb(236, 112, 136), rgb(196, 74, 104)), line=rgb(176, 58, 90), kind='yarn')
TENNIS = dict(tones=(rgb(236, 246, 128), rgb(208, 226, 74), rgb(166, 186, 48)), line=rgb(252, 252, 240), kind='tennis')


def ball(px, x, y, turn, look, r=R, flat=0.0, ink=(70, 24, 40)):
    """A rolling ball centred on (x, y). turn: how far it has rolled, in radians. Light always comes from the top left."""
    XX, YY = B.XX[:px.shape[0], :px.shape[1]], B.YY[:px.shape[0], :px.shape[1]]; u, v = (XX - x) / (1 + flat), (YY - y) / (1 - flat); d = np.hypot(u, v); on = d <= r + .3
    hi, mid, low = look['tones']; shade = u * .5 + v * .85
    px[on] = mid; px[on & (shade < -2.6)] = hi; px[on & (shade > 3.0)] = low
    c, s = np.cos(turn), np.sin(turn); a, b = c * u + s * v, -s * u + c * v
    if look['kind'] == 'tennis': marks = (np.abs(np.hypot(a - 7.6, b) - 5.2) < .6) | (np.abs(np.hypot(a + 7.6, b) - 5.2) < .6)
    else: marks = (np.abs(np.hypot(a - 8, b + 2) - 7.4) < .5) | (np.abs(np.hypot(a - 8, b + 2) - 10.6) < .5) | (np.abs(np.hypot(a + 9, b + 3) - 6.6) < .5) | ((np.abs(a * .5 - b - 3.4) < .55) & (a < 2))
    px[on & marks & (d < r - .6)] = look['line']
    px[(d > r - .75) & on] = rgb(*ink); return on


def frames(k, look):
    """k: the Kit of an animal (see moves.py). A bulky one gets a slightly shorter pounce, so it stays inside the picture."""
    for far, left in ((f, l) for f in range(FAR_X, FAR_X - 9, -2) for l in (LEFT, LEFT - 3, LEFT - 6)):
        fr = play_round(k, look, far, left); on = sum((f.px[..., 3] > 0).any(0).astype(int) for f in fr) > 0; x = np.nonzero(on)[0]
        if x.min() > 0 and x.max() < B.W - 1: return fr
    raise ValueError(k.side_name + ': no room to play')


def play_round(k, look, FAR_X, LEFT):
    p, hips, zone = k.make_side(None); g, CX = B.BASE - 3, B.CX; name = k.side_name
    front = hips[0][0]; near_x = front - LEFT + 13                       # the ball under the chin, just in front of the paws
    HOP = FAR_X - near_x - 2                                             # the pounce ends with the ball right under the forepaws
    pop = lambda t, a, b, h: h * 4 * (t - a) / (b - a) * (b - t) / (b - a) if a < t < b else 0.0
    out = []
    for i in range(FRAMES):
        t = i / FRAMES; K = lambda *keys: lerp_keys(t, keys)
        # ---- the body
        bow = K((0, .75), (.10, 1), (.24, 1), (.33, .25), (.42, .55), (.55, 1.0), (.60, 0), (.67, .35), (.72, .5), (.80, .25), (.92, .5), (1, .75))
        gather = K((0, 0), (.40, 0), (.54, 1), (.585, 0), (1, 0))
        air = pop(t, .565, .67, 11) + pop(t, .79, .885, 5)
        X = K((0, 0), (.565, 0), (.67, HOP), (.795, HOP), (.88, 0), (1, 0))
        shiver = 1.25 * float(np.sin(TAU * t * 27)) * K((0, 0), (.04, 1), (.20, 1), (.25, 0), (.41, 0), (.46, 1), (.54, 1), (.57, 0), (1, 0))
        pitch = -.165 * bow + .10 * pop(t, .565, .63, 1) - .05 * pop(t, .63, .70, 1); low = 1.6 * bow + 2.0 * gather
        chew = K((0, 0), (.68, 0), (.71, 1), (.735, 0), (.76, 1), (.785, 0), (1, 0))
        look_up = K((0, 0), (.28, 0), (.34, 1), (.50, .6), (.58, 0), (1, 0))
        rump = smooth((CX - 2 - B.XX) / 18)
        b = rig(name, src=p, nod=1.0 * bow - 2.2 * look_up + 2.4 * chew, turn=1.2 * look_up, tail=5 + 5 * sin(9 * t) * (.4 + .6 * (1 - gather)), curl=6 * sin(9 * t, -.15), tip=9 * sin(9 * t, -.3))
        dy = lambda x: low - air - pitch * (x - CX); shake = lambda x: shiver * float(smooth(np.array((CX - 2 - x) / 18)))
        body = warp_px(b.px, np.floor(shiver * rump + .5), np.floor(low - air - pitch * (B.XX - CX) + .5)); body[g + 1:] = 0
        at = lambda x, y: (x + shake(x), y + dy(x))
        # ---- the ball
        rolls = K((0, 0), (.295, 0)) if t < .295 else 1 - (1 - min(1, (t - .295) / .20)) ** 2.4
        back = K((0, 0), (.79, 0), (.905, 1), (1, 1)); wob = 1.4 * chew
        bx = near_x + (FAR_X - near_x) * (rolls - back) + wob; h = pop(t, .295, .37, 6) + pop(t, .37, .42, 2.5) + 0
        hold = t > .655 and t < .94; flat = .12 * pop(t, .655, .70, 1)
        # ---- the paws: (reach, lift, fold)
        base = 3.0 * bow
        swat = K((0, 0), (.215, 0), (.265, -3), (.305, 10), (.335, 8), (.39, 0), (1, 0)); swat_up = K((0, 0), (.21, 0), (.265, 7), (.30, 4), (.335, 5), (.39, 0), (1, 0))
        stretch = K((0, 0), (.575, 0), (.62, 9), (.66, 5), (1, 5)) if t < .80 else 0.0
        paw = [base + swat, swat_up, .5 * (.22 < t < .29)]; other = [base + stretch * .8, 0, 0.0]
        if .575 < t < .66: paw = [stretch, 3.0, 0.0]; other = [stretch * .8, 1.5, 0.0]
        elif hold:                                                       # both paws on the ball; the near one rolls it back
            u = K((0, 1), (.90, 1), (.94, 0), (1, 0)); reach = bx - 4 - (front + X - LEFT)
            paw = [reach * u + base * (1 - u), (5.5 - 1.5 * chew) * u, 0.0]; other = [base + 3.5 * (t < .80), 0, 0.0]
        L = []
        for n, (hx, hy) in enumerate(hips):
            hind = n % 2 == 1; dx, lift, fold = [paw, None, other, None][n] if not hind else (-1.5 * bow + 1.2 * gather, 0.0, 0.0)
            up = max(lift, air + (lift if lift else 0)) if air else lift
            if hind and air: dx -= 5 * pop(t, .57, .665, 1); fold = .5 * min(1, air / 4)
            L.append(Leg(at(hx, hy), (hx + dx, g - up - (n > 1)), .5 + .32 * low + .10 * air, fold, hind=hind, reaching=n == 0 and lift > 1.5 and dx > 4))
        q = compose(body, L[:2], L[2:], k.colours, k.sock, zone + round(low - air) - 2, size=k.size)
        # ---- everything into the frame, ball in front, holding paw in front of the ball
        s = int(round(X)) - LEFT; q = warp_px(q, float(s), 0.0); keep = np.zeros(q.shape[:2], bool)
        if hold: keep = np.roll(shape(B.XX, B.YY, L[0], k.size) & (B.YY > L[0].foot[1] - 4), s, 1)
        paw_px = q.copy(); ball(q, bx, B.BASE - 1 - R - h + flat * R, (bx - near_x) / R, look, flat=flat)
        q[keep & (paw_px[..., 3] > 0)] = paw_px[keep & (paw_px[..., 3] > 0)]
        point = lambda pt: (pt[0] + s, int(round(pt[1] + dy(pt[0])))); out.append(Frame(q, point(b.head), point(b.neck), 0))
    return out

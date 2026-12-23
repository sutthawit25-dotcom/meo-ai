"""How a cat actually moves. One set of motions for every cat; the artwork of each pose stays as it was drawn.

Rules taken from watching real cats:
  - a resting cat is STILL. Only the ribs move, and the tip of the tail.
  - the head does not float. It snaps to a new direction, holds, then snaps back.
  - ears move on their own, one at a time, fast out and slow back.
  - work comes in bursts: lick lick lick pause, bite bite chew, jab wait jab.
  - nothing happens on a fixed beat, so small events are separate clips that the app plays now and then ("variants").
"""
import numpy as np
from build import loop, ease, up01, sin, twitch, lerp_keys

IN, HOLD, OUT = .40, .48, .90


def breath(t, n=1):
    """n breaths per loop: in, a short hold, slower out, rest."""
    return lerp_keys((t * n) % 1.0, [(0, 0), (IN, 1), (HOLD, 1), (OUT, 0), (1, 0)])


def snap(t, keys, speed=.05):
    """Holds each value until the next key, then goes there quickly. keys: [(time, value), ...], starting at time 0."""
    v = keys[0][1]
    for (_, a), (at, b) in zip(keys, keys[1:]):
        if t >= at: v = a + (b - a) * ease(min(1.0, (t - at) / speed))
    return v


def jab(t, at, out=.05, back=.16):
    """A quick strike: fast out, slower back."""
    u = t - at
    if u < 0 or u > out + back: return 0.0
    return ease(u / out) if u < out else 1 - ease((u - out) / back)


def beats(t, times, out=.05, back=.12): return sum(jab(t, a, out, back) for a in times)
def ring(t, at, hz, fade): return 0.0 if t < at else float(np.sin(2 * np.pi * hz * (t - at)) * np.exp(-(t - at) * fade))


class Cat:
    """draw(role, lids, mouth, **rig arguments) -> Frame. role is an animation name; the cat picks its own artwork for it.
    ear(role, side, dx, dy) and tail(role, angle, tip) -> rig arguments for that artwork."""
    def __init__(self, draw, ear, tail, paw): self.draw, self.ear, self.tail, self.paw = draw, ear, tail, paw

    def pose(self, role, t=0.0, lids=None, mouth=None, ears=(), wag=0.0, tip=0.0, blobs=(), **kw):
        b = list(blobs)
        for side, back, down in ears:
            if back or down: b += self.ear(role, side, back, down)
        extra, more = self.tail(role, wag, tip); b += more
        return self.draw(role, lids, mouth, blobs=b, **extra, **kw)


def add_life(add, cat):
    P = cat.pose
    def still(name, make, fps, n, variants=(), **kw):
        """A resting loop with its eyelid versions; `variants` start and end on the same frame as the loop itself."""
        for sfx, l in (('', None), ('_half', 'half'), ('_closed', 'closed')): add(name + sfx, loop(n, lambda t: make(t, l)), fps, **kw)
        extra = dict(blink=dict(half=name + '_half', closed=name + '_closed'))
        if variants: extra['variants'] = [name + '_' + v for v, _, _ in variants]
        for v, frames, fn in variants: add(f'{name}_{v}', [fn(i / frames) for i in range(frames)], fps, **kw)
        return extra
    flick = lambda t, at: jab(t, at, .035, .09)
    marks = {}

    # ------------------------------------------------ resting
    # The variants below last a whole number of breaths, so the ribs never miss one.
    rest = lambda role: lambda t, l=None: P(role, lids=l, breath=breath(t), tip=5 * sin(t))
    def ear_clip(role, side):
        return lambda t: P(role, breath=breath(t), tip=5 * sin(t), ears=[(side, 2.0 * (flick(t, .30) + flick(t, .46)), 1.7 * (flick(t, .30) + .8 * flick(t, .46)))])
    def glance(role, side):
        def fn(t):
            k = snap(t, [(0, 0), (.10, side), (.62, side * .8), (.80, 0)], .045)
            return P(role, breath=breath(t, 2), tip=5 * sin(2 * t), turn=3.0 * k, nod=-.6 * abs(k), tilt=.018 * k, ears=[(side, 1.2 * abs(k), .4 * abs(k))])
        return fn
    lash = lambda role: lambda t: P(role, breath=breath(t, 2), tip=5 * sin(2 * t) + 26 * (jab(t, .22, .07, .12) - .7 * jab(t, .44, .06, .16) + .4 * jab(t, .64, .06, .16)))
    marks['idle'] = still('idle', rest('idle'), 14, 34, (('ear', 34, ear_clip('idle', 1)), ('glance', 60, glance('idle', 1)), ('tail', 60, lash('idle'))))
    marks['sit'] = still('sit', rest('sit'), 14, 36, (('ear', 36, ear_clip('sit', -1)), ('glance', 60, glance('sit', -1))))
    marks['listening'] = still('listening', lambda t, l: P('listening', lids=l, breath=breath(t, 2), tip=8 * sin(t), turn=1.6 * snap(t, [(0, 0), (.30, 1), (.72, 0)]),
        ears=[(1, 1.8 * snap(t, [(0, 0), (.14, 1), (.34, 0)]), 0), (-1, 1.8 * snap(t, [(0, 0), (.52, 1), (.80, 0)]), .5 * snap(t, [(0, 0), (.52, 1), (.80, 0)]))]), 14, 56)

    # one breath every three seconds; the whole back rises, the head stays on the paws
    def asleep(t, twitching=0.0):
        b = breath(t); s = twitching * (flick(t, .34) + flick(t, .45)); return P('sleep', sleep=b, ears=[(1, 1.8 * s, 1.6 * s)], blobs=cat.paw('sleep', 1.4 * twitching * (jab(t, .60, .03, .06) + jab(t, .70, .03, .08)), 0))
    add('sleep', loop(36, asleep), 12, variants=['sleep_twitch']); add('sleep_twitch', [asleep(i / 36, 1.0) for i in range(36)], 12)

    # ------------------------------------------------ attention
    look = lambda t: snap(t, [(0, 0), (.06, -1), (.36, 1), (.68, .2), (.90, 0)], .04)
    add('curious', loop(56, lambda t: P('curious', breath=breath(t, 2), turn=2.6 * look(t), nod=-.8 * abs(look(t)), tilt=.045 * snap(t, [(0, 0), (.16, 1), (.36, -.4), (.68, 0)], .06), wag=3 * sin(t), tip=14 * sin(2 * t),
        ears=[(1, 1.6 * flick(t, .44), 1.0 * flick(t, .44)), (-1, 1.6 * flick(t, .20), .8 * flick(t, .20))])), 16)
    puzzled = lambda t: snap(t, [(0, 0), (.08, 1), (.50, -1), (.92, 0)], .055)
    add('confused', loop(56, lambda t: P('confused', mouth=None, breath=breath(t, 2), tilt=.085 * puzzled(t), turn=1.4 * puzzled(t), tip=12 * sin(2 * t))), 16)
    add('thinking', loop(56, lambda t: P('thinking', lids='half', breath=breath(t, 2), turn=-1.4 * snap(t, [(0, 0), (.20, 1), (.74, 0)], .08), nod=-1.0 * snap(t, [(0, 0), (.20, 1), (.74, 0)], .08), tip=16 * jab(t, .34, .06, .12) - 12 * jab(t, .56, .06, .14))), 14)
    around = lambda t: snap(t, [(0, 0), (.07, -1), (.24, -.7), (.40, 1), (.62, .7), (.86, 0)], .045)
    add('look_around', loop(60, lambda t: P('idle', breath=breath(t, 2), turn=3.4 * around(t), sway=.8 * around(t), nod=-.5 * abs(around(t)), tilt=.02 * around(t), tip=6 * sin(t), ears=[(1, 1.4 * max(0, around(t)), 0), (-1, 1.4 * max(0, -around(t)), 0)])), 16)

    # ------------------------------------------------ feelings
    # content: eyes closed, chin up, rubbing the air slowly, tail tip trembling. A happy cat does not bounce.
    add('happy', loop(40, lambda t: P('happy', breath=breath(t), turn=1.8 * sin(t), nod=-.9 * up01(2 * t), tilt=.03 * sin(t, -.06), sway=.6 * sin(t, -.04), wag=5 * sin(t), tip=5 * sin(10 * t) * up01(t))), 18)
    # too glad to sit still: treads on the spot, tail high and busy. The paws stay on the floor.
    def thrilled(t):
        tread = beats(t, (.04, .20, .56, .72), .06, .10)
        return P('excited', squash=.055 * tread, nod=-1.2 * (1 - tread), turn=1.8 * snap(t, [(0, 0), (.16, 1), (.52, -1), (.92, 0)], .07), tilt=.02 * snap(t, [(0, 0), (.16, 1), (.52, -1), (.92, 0)], .07), wag=10 * sin(2 * t), tip=18 * sin(2 * t, -.18))
    add('excited', loop(44, thrilled), 24)
    # unhappy: head hangs, ears out to the sides, now and then a sigh
    add('sad', loop(56, lambda t: P('sad', breath=1.0 * breath(t) + .9 * lerp_keys(t, [(0, 0), (.30, 1), (.40, 1), (.62, 0), (1, 0)]), nod=1.6 + 1.0 * lerp_keys(t, [(0, 0), (.30, -.8), (.62, .4), (1, 0)]), ears=[(1, 1.3, 1.7), (-1, 1.3, 1.7)], tip=5 * sin(t))), 14)
    # annoyed: low, tense and still, ears back, the tail whips
    add('angry', loop(48, lambda t: P('angry', lids='cross', breath=.8 * breath(t, 3), nod=1.0, ears=[(1, 1.6, 1.6), (-1, 1.6, 1.6)], wag=8 * beats(t, (.10, .62), .05, .14) - 8 * beats(t, (.24, .76), .05, .14), tip=30 * (beats(t, (.10, .62), .06, .12) - beats(t, (.24, .76), .06, .16)))), 18, **cat.facing.get('angry', {}))
    # a start: up on the toes in an instant, then frozen with the ears back
    def shock(t):
        up = float(np.sin(np.pi * t / .2)) if t < .2 else 0.0; low = 0 if t < .2 else ease((t - .2) / .16); back = min(1.0, t / .1)
        return P('surprised', mouth='open' if t < .55 else 'half' if t < .8 else None, lift=4 * up, squash=-.06 * up + .055 * low, sway=-1.6 * low, breath=.7 * breath(max(0.0, t - .4) / .6, 2), ears=[(1, 1.7 * back, 1.3 * back), (-1, 1.7 * back, 1.3 * back)], wag=-14 * back, tip=0.0)
    add('surprised', [shock(i / 31) for i in range(32)], 24, loop=False)
    # head pushed up into the hand, first one cheek, then the other
    rub = lambda t: lerp_keys(t, [(0, 0), (.22, 1), (.36, 1), (.66, -1), (.82, -1), (1, 0)])
    add('petting', loop(48, lambda t: P('petting', breath=.7 * breath(t), turn=2.6 * rub(t), sway=1.2 * rub(t), tilt=.055 * rub(t), nod=-1.6 * abs(rub(t)) + 1.0, ears=[(1, 1.2, 1.1), (-1, 1.2, 1.1)], wag=4 * sin(t), tip=12 * sin(t, -.15))), 18)

    # ------------------------------------------------ voice: one long meow and one short, not chatter
    def meow(t):
        o = lerp_keys(t, [(0, 0), (.06, 0), (.13, 1), (.34, .9), (.42, 0), (.62, 0), (.67, .8), (.74, .8), (.80, 0), (1, 0)])
        return P('talking', mouth='open' if o > .62 else 'half' if o > .15 else 'closed', breath=breath((t + .45) % 1), nod=-1.7 * o, tilt=-.018 * o, turn=.8 * snap(t, [(0, 0), (.50, 1), (.88, 0)], .06), tip=9 * sin(t), ears=[(1, .8 * o, .4 * o), (-1, .8 * o, .4 * o)])
    add('talking', loop(40, meow), 18)

    # ------------------------------------------------ busy
    LICKS = (.02, .13, .24, .35, .46)
    def groom(t):
        k = beats(t, LICKS, .045, .065); rest_ = snap(t, [(0, 0), (.62, 1), (.92, 0)], .07)
        return P('groom', breath=.6 * breath(t), nod=2.0 * k - 1.2 * rest_, turn=1.0 * rest_, tip=8 * sin(t), ears=[(1, 1.4 * flick(t, .72), 1.2 * flick(t, .72))], blobs=cat.paw('groom', 0, -1.5 * k), lick=k)
    add('groom', loop(48, groom), 18)
    # three bites, then the head comes up a little to chew
    def eat(t):
        bite = beats(t, (.02, .17, .32), .05, .09); chew = lerp_keys(t, [(0, 0), (.48, 0), (.56, 1), (.88, 1), (.98, 0), (1, 0)])
        return P('eating', dip=1.0 - .9 * chew + .45 * bite, jaw=chew * sin(6 * t), breath=.6 * breath(t), tip=8 * sin(t), wag=2 * sin(t), ears=[(1, 1.5 * flick(t, .64), 1.0 * flick(t, .64))])
    add('eating', loop(48, eat), 18, **cat.facing.get('eating', {}))
    # lying in wait, then quick strikes. Never the same gap twice.
    def play(t):
        second = t >= .5; u = (t % .5) * 2; hits = (.18, .30, .62) if not second else (.24, .56, .68); k = beats(u, hits, .035, .10); wind = beats(u, tuple(h - .09 for h in hits[::2]), .06, .04)
        return P('play', half=second, squash=.02 * wind, sway=1.2 * k - .8 * wind, nod=.8 * k, turn=1.0 * snap(u, [(0, 0), (.10, 1), (.80, 0)], .08), wag=7 * sin(u), tip=20 * sin(2 * u, -.1), toy=2.8 * k + 1.2 * ring(u, hits[-1] + .04, 3.0, 9), breath=.5 * breath(u))
    add('play', loop(60, play), 18)

    # ------------------------------------------------ carried by the scruff: goes limp, legs hang
    add('dragged', loop(40, lambda t: P('dragged', hang=t)), 18, **cat.facing.get('dragged', {}))

    # ------------------------------------------------ jump: aim, sink, go, reach, land on the forepaws, fold
    def jump(t):
        if t < .34:
            aim = ease(t / .20); go = ease((t - .29) / .05); shiver = .7 * float(np.sin(2 * np.pi * t / .068)) * (.10 < t < .28)
            return P('crouch', low=6 * aim * (1 - go), back=2.2 * aim * (1 - go) + shiver, nod=1.2 * aim * (1 - go), wag=-8 * aim, tip=14 * aim * sin(6 * t))
        if t > .72: v = (t - .72) / .28; return P('crouch', low=lerp_keys(v, [(0, 3), (.20, 6), (.38, 5), (1, 0)]), back=lerp_keys(v, [(0, -1), (.38, -1), (1, 0)]), nod=lerp_keys(v, [(0, 0), (.22, 1.4), (1, 0)]))
        u = (t - .34) / .38; return P('air', rise=4 * u * (1 - u), lean=.07 * (1 - 2 * u), squash=-.05 * abs(1 - 2 * u))
    from moves import fitted
    add('jump', fitted([jump(i / 31) for i in range(32)]), 27, loop=False)
    # forelegs slide out, a long hold with a shiver at the deepest point, slowly up again
    reach = lambda t: lerp_keys(t, [(0, 0), (.30, 1), (.62, 1.06), (1, 0)]) + (.03 * float(np.sin(t * 150)) if .40 < t < .60 else 0)
    add('stretch', [P('stretch', bow=reach(i / 43)) for i in range(44)], 18, loop=False)
    return marks

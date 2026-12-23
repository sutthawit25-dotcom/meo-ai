"""Chunky cat legs that grow out of the body.

A leg is a tapered blob: wide at the shoulder/hip, slim at the ankle, with a round paw. Near legs are merged
with the torso into one silhouette (corners filled in like fur), and only that joint silhouette is outlined,
so there is no seam between leg and belly. Far legs sit behind, darker, with their own outline.
"""
import numpy as np
from scipy import ndimage as nd

INK = np.array([10, 8, 8, 255], 'uint8')
DISK = np.hypot(*np.mgrid[-3:4, -3:4]) <= 3.2


def capsule(XX, YY, a, b, ra, rb):
    ex, ey = b[0] - a[0], b[1] - a[1]
    t = np.clip(((XX - a[0]) * ex + (YY - a[1]) * ey) / max(.01, ex * ex + ey * ey), 0, 1)
    return np.hypot(XX - a[0] - t * ex, YY - a[1] - t * ey) - (ra + (rb - ra) * t)


class Leg:
    """hip and foot in frame pixels. bend: how far the joints fold; pitch: 0 = flat paw, 1 = toes trailing; hind: joint order."""
    def __init__(self, hip, foot, bend=0.0, pitch=0.0, hind=False, reaching=False): self.hip, self.foot, self.bend, self.pitch, self.hind, self.reaching = hip, foot, bend, pitch, hind, reaching


def shape(XX, YY, leg, size, facing=1):
    """facing 1: paw points right (side view); 0: paw points at the viewer."""
    (hx, hy), (fx, fy), r = leg.hip, leg.foot, size; a = leg.pitch * 1.15
    ox, oy = 1.3 * facing, 2.0                                          # ankle -> middle of the paw, turned by the pitch
    px, py = ox * np.cos(a) - oy * np.sin(a), ox * np.sin(a) * .6 + oy * np.cos(a)
    ankle = (fx - px + 1.3 * facing, fy - py); side = 1 if leg.hind else -1
    knee = (hx + (ankle[0] - hx) * .42 + side * leg.bend, hy + (ankle[1] - hy) * .45)
    hock = (hx + (ankle[0] - hx) * .80 - side * leg.bend * .75, hy + (ankle[1] - hy) * .80)
    r0, r1 = r; rs = (r0, r0 * .62 + r1 * .38, r1 + .25, r1)
    d = np.full(XX.shape, 99.0)
    for p, q, ra, rb in zip((leg.hip, knee, hock), (knee, hock, ankle), rs, rs[1:]): d = np.minimum(d, capsule(XX, YY, p, q, ra, rb))
    cx, cy = ankle[0] + px, ankle[1] + py; u, v = XX - cx, YY - cy
    ru, rv = u * np.cos(a) + v * np.sin(a), -u * np.sin(a) + v * np.cos(a)
    paw = np.hypot(ru / (r1 + 1.0), rv / (r1 - .6)) - 1
    m = (d <= 0) | (paw <= 0)
    return m & (YY <= np.floor(fy + 2.5)) if leg.pitch < .25 else m & (YY <= np.floor(fy + 3.2))


def darker(c, k): return (np.array(c, float) * [k, k, k, 1]).astype('uint8')


def paint(px, m, leg, thigh, sock, XX, YY, sock_len, facing=1):
    """Fur to sock with an uneven, two-tone border, a shaded back edge and toe marks."""
    hip, foot = leg.hip, leg.foot
    mid = ((np.array(thigh, int) + np.array(sock, int)) // 2).astype('uint8')
    line = foot[1] - sock_len + ((XX.astype(int) * 7) % 3 == 0) * 1.0
    above, below = line - 1 - YY, YY - line
    if leg.reaching:                                                    # held out sideways: the sock ends at a distance from the paw, not at a height
        d = np.hypot(XX - foot[0], YY - foot[1]) - sock_len - 1.5; above, below = d - 1, -d
    px[m & (above > 0)] = thigh
    px[m & (above <= 0) & (below < 0)] = mid
    px[m & (below >= 0)] = sock
    inner = nd.binary_erosion(m)
    rim = inner & ~nd.binary_erosion(inner) & (XX < foot[0] - 1 + (hip[0] - foot[0]) * np.clip((foot[1] - YY) / max(1, foot[1] - hip[1]), 0, 1)) & (YY > hip[1] + 4)
    px[rim] = (px[rim] * np.array([.88, .85, .84, 1])).astype('uint8')
    if leg.pitch > .3: return                                           # no toe marks on a folded paw
    y = int(round(foot[1]))
    for x in ((int(round(foot[0] + 2.6)),) if facing else (int(round(foot[0] - 1.4)), int(round(foot[0] + 1.6)))):
        for yy in (y, y + 1):
            if 0 <= yy < px.shape[0] and inner[yy, x]: px[yy, x] = darker(sock, .72)


def freckles(px, m, leg, colour, XX, YY):
    """Spots that belong to the leg and move with it."""
    (hx, hy), (fx, fy) = leg.hip, leg.foot; k = 1 if leg.hind else -1
    for u, off, r in ((.42, 1.6 * k, 1.5), (.68, -1.2 * k, 1.2)):
        px[m & (np.hypot(XX - hx - (fx - hx) * u - off, YY - hy - (fy - hy) * u) <= r)] = colour


def tucked(torso, leg, m, XX, YY):
    """The breast slopes back to wherever the foreleg is right now, so nothing hangs out in front when the leg swings back."""
    (hx, hy), (fx, _) = leg.hip, leg.foot; dx = min(6.0, max(-9.0, fx - hx))
    head = np.nonzero((torso & (XX > hx + 9) & (XX < hx + 13)).any(1))[0]; chin = max(head[-1] if len(head) else 0, hy - 9)      # the head stays whole
    u = np.clip((YY - chin - 3) / 9, 0, 1); u = u * u * (3 - 2 * u)
    return torso & ~((YY > chin) & (XX > hx + 7.0 - u * (4.4 - .45 * dx)) & ~m)


SHOULDER = .72      # the foreleg is slimmer at the top than the thigh


def compose(body, near, far, colours, sock_len, zone, facing=1, size=(7.2, 3.9)):
    """body: torso without legs and without belly outline.  near/far: [Leg] with the foreleg first.
    colours: thigh, sock, far thigh, far sock, then optionally the forelegs (near, far) and the colour of spots.
    zone: row from which the silhouette may be redrawn (everything above keeps its original pixels)."""
    H, W = body.shape[:2]; YY, XX = np.mgrid[0:H, 0:W].astype(float)
    thigh, sock, fthigh, fsock = colours[:4]; front = colours[4] if len(colours) > 4 and facing else thigh   # some coats have pale forelegs
    farfront = colours[5] if len(colours) > 5 and facing else fthigh; dots = colours[6] if len(colours) > 6 and facing else None
    out = np.zeros_like(body)
    for leg in far:
        m = shape(XX, YY, leg, ((size[0] - 1.6) * (SHOULDER if facing and not leg.hind else 1), size[1] - .2), facing)
        paint(out, m, leg, fthigh if leg.hind else farfront, fsock, XX, YY, sock_len, facing)
        if dots is not None: freckles(out, m, leg, darker(dots, .9), XX, YY)
        out[m & ~nd.binary_erosion(m)] = INK
    torso = body[..., 3] > 0; legs = [shape(XX, YY, l, (size[0] * SHOULDER, size[1]) if facing and not l.hind else size, facing) for l in near]
    if facing: torso = tucked(torso, near[0], legs[0], XX, YY)
    union = torso.copy()
    for m in legs: union |= m
    soft = nd.binary_closing(np.pad(union, 6), DISK)[6:-6, 6:-6]
    union |= soft & (YY >= zone + 2) & (YY < zone + 8)                 # round off the armpits
    holes, n = nd.label(~union & nd.binary_fill_holes(union))            # specks between crossing legs
    for i in range(1, n + 1):
        if (holes == i).sum() < 22: union |= holes == i
    layer = np.zeros_like(body); layer[torso] = body[torso]
    fill = union & ~torso
    layer[fill] = thigh
    layer[fill & legs[0]] = front
    if facing: layer[fill & (XX > near[0].hip[0] - 2)] = front            # corners rounded off at the breast
    inside = nd.binary_erosion(union)
    ink = (layer[..., :3].astype(int).sum(-1) < 150) & torso
    layer[ink & inside & (YY >= zone)] = thigh
    layer[ink & inside & (YY >= zone) & legs[0]] = front                          # old outline swallowed by a leg
    for m, leg, top in zip(legs, near, (front, thigh)):
        paint(layer, m & (fill | (YY > leg.foot[1] - sock_len - 1)), leg, top, sock, XX, YY, sock_len, facing)
    if facing:                                                          # soft crease in front of the shoulder
        m = legs[0]; edge = m & ~np.roll(m, -1, 1) & inside & (YY >= zone + 7); layer[edge] = darker(front, .90)
    if facing:                                                          # a lifted paw stays readable in front of a chest of the same colour
        m, (fx, fy) = legs[0], near[0].foot
        if fy < H - 6: layer[m & ~nd.binary_erosion(m) & inside & (np.hypot(XX - fx, YY - fy) < 6.5)] = darker(front, .80)
    if dots is not None:
        for m, leg in zip(legs, near): freckles(layer, m & (YY >= zone), leg, dots, XX, YY)
    if facing:                                                          # crossing legs stay two legs
        cross = legs[0] & ~nd.binary_erosion(legs[0]) & nd.binary_dilation(legs[1]) & (YY >= zone + 7)
        layer[cross] = INK
    if front is not thigh and facing and dots is None:                  # the pale breast runs over the shoulder into the leg, without a band of fur between
        hx, hy = near[0].hip; over = torso & (XX > hx - 5) & (YY > hy - 6) & inside & (layer[..., :3].astype(int).sum(-1) < np.array(front[:3], int).sum() * .93)
        layer[over & (XX > hx - 5 + np.maximum(0, hy - YY))] = front
    layer[union & ~inside & ((YY >= zone) | ~torso | (facing > 0) & (YY > near[0].hip[1] - 10) & (XX > near[0].hip[0]))] = INK
    if facing:                                                          # a far leg almost hidden by the near one would only thicken the outline
        seen = (out[..., 3] > 0) & ~union; clear = nd.binary_dilation(nd.binary_opening(seen, np.ones((3, 3))), np.ones((3, 3))) & seen; out[seen & ~clear & (YY < min(l.foot[1] for l in far) - 3)] = 0      # paws always stay
    out[union] = layer[union]
    return out

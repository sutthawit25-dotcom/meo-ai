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


def shape(XX, YY, hip, foot, bend, size, facing=1):
    """facing 1: paw points right (side view); 0: paw points at the viewer."""
    hx, hy = hip; fx, fy = foot; r0, r1 = size
    ankle = (fx, fy - 2.0); knee = ((hx + fx) / 2 + bend, (hy + fy) / 2 - .5)
    d = np.minimum(capsule(XX, YY, hip, knee, r0, (r0 + r1) / 2 + .3), capsule(XX, YY, knee, ankle, (r0 + r1) / 2 + .3, r1))
    paw = np.hypot((XX - fx - 1.1 * facing) / (r1 + 1.0), (YY - fy + .2) / (r1 - .6)) - 1
    return ((d <= 0) | (paw <= 0)) & (YY <= round(fy) + 2)


def darker(c, k): return (np.array(c, float) * [k, k, k, 1]).astype('uint8')


def paint(px, m, hip, foot, thigh, sock, XX, YY, sock_len, facing=1):
    """Fur to sock with an uneven, two-tone border, a shaded back edge and toe marks."""
    mid = ((np.array(thigh, int) + np.array(sock, int)) // 2).astype('uint8')
    line = foot[1] - sock_len + ((XX.astype(int) * 7) % 3 == 0) * 1.0
    px[m & (YY < line - 1)] = thigh
    px[m & (YY >= line - 1) & (YY < line)] = mid
    px[m & (YY >= line)] = sock
    inner = nd.binary_erosion(m)
    rim = inner & ~nd.binary_erosion(inner) & (XX < foot[0] - 1 + (hip[0] - foot[0]) * np.clip((foot[1] - YY) / max(1, foot[1] - hip[1]), 0, 1)) & (YY > hip[1] + 4)
    px[rim] = (px[rim] * np.array([.88, .85, .84, 1])).astype('uint8')
    y = int(round(foot[1]))
    for x in ((int(round(foot[0] + 2.6)),) if facing else (int(round(foot[0] - 1.4)), int(round(foot[0] + 1.6)))):
        for yy in (y, y + 1):
            if 0 <= yy < px.shape[0] and inner[yy, x]: px[yy, x] = darker(sock, .72)


def compose(body, near, far, colours, sock_len, zone, facing=1, size=(7.2, 3.9)):
    """body: torso without legs and without belly outline.  near/far: [(hip, foot, bend)].
    zone: row from which the silhouette may be redrawn (everything above keeps its original pixels)."""
    H, W = body.shape[:2]; YY, XX = np.mgrid[0:H, 0:W].astype(float)
    thigh, sock, fthigh, fsock = colours[:4]; front = colours[4] if len(colours) > 4 and facing else thigh   # some coats have pale forelegs
    out = np.zeros_like(body)
    for hip, foot, bend in far:
        m = shape(XX, YY, hip, foot, bend, (size[0] - 1.6, size[1] - .2), facing)
        paint(out, m, hip, foot, fthigh, fsock, XX, YY, sock_len, facing)
        out[m & ~nd.binary_erosion(m)] = INK
    torso = body[..., 3] > 0; legs = [shape(XX, YY, *l, size, facing) for l in near]
    union = torso.copy()
    for m in legs: union |= m
    soft = nd.binary_closing(np.pad(union, 6), DISK)[6:-6, 6:-6]
    union |= soft & (YY >= zone + 2) & (YY < zone + 11)                 # round off the armpits
    holes, n = nd.label(~union & nd.binary_fill_holes(union))            # specks between crossing legs
    for i in range(1, n + 1):
        if (holes == i).sum() < 22: union |= holes == i
    layer = np.zeros_like(body); layer[torso] = body[torso]
    fill = union & ~torso
    layer[fill] = thigh
    layer[fill & legs[0]] = front
    inside = nd.binary_erosion(union)
    ink = (layer[..., :3].astype(int).sum(-1) < 150) & torso
    layer[ink & inside & (YY >= zone)] = thigh
    layer[ink & inside & (YY >= zone) & legs[0]] = front                          # old outline swallowed by a leg
    for m, (hip, foot, bend), top in zip(legs, near, (front, thigh)):
        paint(layer, m & (fill | (YY > foot[1] - sock_len - 1)), hip, foot, top, sock, XX, YY, sock_len, facing)
    if facing:                                                          # soft crease in front of the shoulder
        m = legs[0]; edge = m & ~np.roll(m, -1, 1) & inside & (YY >= zone + 1)
        layer[edge] = darker(front, .74)
    layer[union & ~inside & ((YY >= zone) | ~torso)] = INK
    out[union] = layer[union]
    return out

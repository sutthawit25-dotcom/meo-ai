"""Step 1: reference.png -> clean, true-grid key poses that share one palette.

The reference is drawn with "fake" pixels ~2.8 image px wide. Each pose is
resampled to one real pixel per cell, snapped to a palette shared by every
pose (so fur colour cannot drift between animations), and its baked-in ground
shadow is removed (the app draws the shadow itself).
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
PITCH = 2.8
COLORS = 28
ACCENT = [COLORS, COLORS + 1, COLORS + 2]  # iris yellows and eye highlight

# name: (x0, y0, x1, y1) in reference.png
POSES = {
    'idle': (55, 58, 200, 240), 'blink': (298, 58, 448, 240),
    'walk1': (482, 72, 672, 240), 'walk2': (674, 72, 828, 240), 'walk3': (832, 68, 1004, 240),
    'run1': (1024, 66, 1232, 215), 'run2': (1250, 78, 1505, 226),
    'sit': (62, 310, 204, 492), 'sleep': (256, 362, 484, 495),
    'jump1': (530, 300, 732, 440), 'jump2': (745, 348, 932, 492),
    'play1': (958, 340, 1124, 494), 'play2': (1146, 338, 1314, 496), 'groom': (1362, 328, 1492, 492),
    'happy': (22, 550, 194, 718), 'sad': (264, 560, 392, 718), 'curious': (462, 555, 612, 718),
    'surprised': (684, 555, 830, 718), 'eating': (900, 584, 1104, 722), 'listening': (1126, 555, 1290, 720),
    'thinking': (1360, 562, 1494, 722), 'talking': (18, 776, 176, 940), 'back': (276, 788, 440, 940),
    'dragged': (486, 806, 668, 940), 'alert': (738, 780, 884, 940), 'angry': (965, 795, 1142, 935),
    'confused': (1158, 778, 1304, 938), 'excited': (1360, 772, 1512, 946),
}
FX = {
    'heart': (130, 958, 192, 1014), 'heart_broken': (218, 958, 284, 1014), 'zzz': (308, 960, 358, 1008),
    'exclaim': (398, 955, 430, 1016), 'question': (460, 952, 508, 1016), 'note': (550, 954, 602, 1014),
    'yarn': (656, 954, 730, 1016), 'fish': (758, 960, 854, 1012), 'bowl': (892, 958, 980, 1014),
    'sparkle': (1136, 954, 1180, 998), 'thought': (1468, 552, 1530, 610), 'anger': (1052, 788, 1090, 822),
}

ref = Image.open(os.path.join(HERE, 'reference.png')).convert('RGBA')
A = np.array(ref)
LUM = A[..., :3].astype(int).sum(2) / 3


def build_palette():
    px = []
    for n, (x0, y0, x1, y1) in POSES.items():
        c = A[y0:y1, x0:x1]; px.append(c[c[..., 3] > 250][:, :3])
    px = np.concatenate(px)
    px = px[np.random.default_rng(1).permutation(len(px))[:200000]]
    im = Image.fromarray(px.reshape(-1, 400, 3).astype('uint8'))
    q = im.quantize(COLORS, method=Image.Quantize.MAXCOVERAGE).convert('RGB')
    q = im.quantize(COLORS, kmeans=12).getpalette()[:COLORS * 3]
    # small but important accents that k-means would average away
    accents = [(238, 196, 104), (250, 222, 140), (255, 255, 250), (92, 58, 42), (132, 84, 56), (86, 130, 196), (52, 78, 130)]
    return np.concatenate([np.array(q).reshape(-1, 3), np.array(accents)])


def cat_mask(box):
    """Largest blob, minus everything reachable from outside without crossing the outline."""
    x0, y0, x1, y1 = box
    a = A[y0:y1, x0:x1]; lum = LUM[y0:y1, x0:x1]
    solid = a[..., 3] > 140
    ink = solid & (lum < 78)
    ink = nd.binary_closing(np.pad(ink, 4), iterations=1)[4:-4, 4:-4]
    lab, _ = nd.label(~np.pad(ink, 1))
    inside = (lab != lab[0, 0])[1:-1, 1:-1]
    lab, n = nd.label(inside, np.ones((3, 3)))
    big = np.argmax(nd.sum(inside, lab, range(1, n + 1))) + 1
    return lab == big


def resample(box, mask, pal):
    """Each output pixel = most frequent palette colour in its cell (ink wins ties)."""
    x0, y0, x1, y1 = box
    a = A[y0:y1, x0:x1, :3].astype(int)
    idx = ((a[:, :, None] - pal[None, None]) ** 2 * [2, 4, 3]).sum(-1).argmin(-1)
    h, w = mask.shape
    # anchor the grid at the feet so every pose shares a ground line
    ys, xs = np.nonzero(mask); bot = ys.max() + 1; left = xs.min()
    H = int(np.ceil((bot - ys.min()) / PITCH)); W = int(np.ceil((xs.max() + 1 - left) / PITCH))
    out = np.zeros((H, W, 4), 'uint8')
    dark = pal.sum(1) < 180
    for r in range(H):
        ya = max(0, int(round(bot - (H - r) * PITCH))); yb = int(round(bot - (H - r - 1) * PITCH))
        for c in range(W):
            xa = int(round(left + c * PITCH)); xb = min(w, int(round(left + (c + 1) * PITCH)))
            m = mask[ya:yb, xa:xb]
            if m.size == 0 or m.mean() < 0.5: continue
            v = np.bincount(idx[ya:yb, xa:xb][m], minlength=len(pal)).astype(float)
            v[dark] *= 1.15
            if len(pal) > COLORS: v[ACCENT] *= 1.9
            out[r, c] = (*pal[v.argmax()], 255)
    return out


def main():
    os.makedirs(os.path.join(HERE, 'keyposes'), exist_ok=True)
    pal = build_palette()
    out = {}
    for n, b in POSES.items():
        m = cat_mask(b)
        if n == 'dragged':  # drop the human hand: the user's cursor is the hand
            yy, xx = np.mgrid[0:m.shape[0], 0:m.shape[1]]
            m &= ~((xx + b[0] > 630) & (yy + b[1] < 835))
            m = nd.binary_opening(m, iterations=3)
        o = resample(b, m, pal)
        lab, k = nd.label(o[..., 3] > 0, np.ones((3, 3)))
        for i in range(1, k + 1):
            if (lab == i).sum() < 40: o[lab == i] = 0
        out[n] = o
    for n, b in FX.items():
        a = A[b[1]:b[3], b[0]:b[2]]
        px = a[a[..., 3] > 200][:, :3]
        q = Image.fromarray(px[None]).quantize(8, kmeans=8); fp = np.array(q.getpalette()[:24]).reshape(-1, 3)
        out['fx_' + n] = resample(b, a[..., 3] > 170, fp)
    for n, o in out.items():
        Image.fromarray(o).save(os.path.join(HERE, 'keyposes', n + '.png'))
    Image.fromarray(pal[None].astype('uint8')).save(os.path.join(HERE, 'palette.png'))
    # contact sheet
    S = 3; cw, ch = 92 * S, 76 * S; cols = 7
    sh = Image.new('RGBA', (cw * cols, ch * -(-len(out) // cols)), (110, 170, 200, 255)); d = ImageDraw.Draw(sh)
    for i, (n, o) in enumerate(out.items()):
        im = Image.fromarray(o); im = im.resize((im.width * S, im.height * S), 0)
        x, y = i % cols * cw, i // cols * ch
        sh.alpha_composite(im, (x + 4, y + ch - 4 - im.height)); d.text((x + 2, y), f'{n} {o.shape[1]}x{o.shape[0]}', fill='black')
    sh.save(sys.argv[1] if len(sys.argv) > 1 else '/tmp/contact.png')

if __name__ == '__main__':
    main()

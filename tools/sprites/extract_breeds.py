"""Step 1b: reference-breeds.png -> key poses for the other cats (10 poses each).

Same idea as extract.py: one real pixel per cell, one palette per cat, baked shadows removed.
"""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
import extract

HERE = os.path.dirname(os.path.abspath(__file__))
extract.PITCH = 2.5
COLUMNS = ['idle', 'blink', 'walk', 'run', 'sit', 'sleep', 'jump', 'play', 'happy', 'sad']
ROWS = {'persian': 176, 'maine-coon': 358, 'british': 548, 'siamese': 735, 'orange': 925}
CENTRES = [232, 370, 525, 665, 787, 925, 1055, 1190, 1328, 1460]
# iris and highlight colours that averaging would lose
ACCENTS = {
    'persian': [(222, 160, 60), (255, 255, 250), (214, 72, 88)], 'maine-coon': [(236, 178, 62), (255, 255, 250), (92, 58, 42)],
    'british': [(255, 255, 250), (240, 240, 244), (70, 60, 72)], 'siamese': [(74, 128, 196), (132, 182, 232), (255, 255, 250)],
    'orange': [(255, 255, 250), (222, 120, 46), (112, 60, 40)],
}


def main(out='/tmp/breeds.png'):
    ref = np.array(Image.open(os.path.join(HERE, 'reference-breeds.png')).convert('RGB'))
    lum = ref.astype(int).sum(2) / 3
    ink = nd.binary_closing(lum < 92, iterations=1)
    # Outside = paper white or lilac shadow reached from the corner without crossing ink. Cream fur is warmer than paper.
    r, g, b_ = (ref[..., i].astype(int) for i in range(3))
    paper = (lum > 232) & (r - b_ < 7)
    shadow = (b_ >= r - 3) & (b_ > g) & (lum > 120) & (lum < 236)
    lab, _ = nd.label(~ink & (paper | shadow)); inside = lab != lab[0, 0]
    inside = nd.binary_opening(inside, iterations=1)
    lab, n = nd.label(inside, np.ones((3, 3)))
    area = nd.sum(inside, lab, range(1, n + 1)); com = nd.center_of_mass(inside, lab, range(1, n + 1))
    extract.A = np.dstack([ref, np.full(ref.shape[:2], 255, 'uint8')])
    S, tiles = 3, []
    for breed, cy in ROWS.items():
        parts = {}
        for name, cx in zip(COLUMNS, CENTRES):
            k = max((i for i in range(n) if abs(com[i][0] - cy) < 80 and abs(com[i][1] - cx) < 60), key=lambda i: area[i]) + 1
            parts[name] = lab == k
        px = np.concatenate([ref[m] for m in parts.values()])
        px = px[np.random.default_rng(1).permutation(len(px))[:60000]]; px = px[:len(px) // 300 * 300].reshape(-1, 300, 3)
        q = Image.fromarray(px).quantize(24, kmeans=12).getpalette()[:72]
        pal = np.concatenate([np.array(q).reshape(-1, 3), np.array(ACCENTS[breed])])
        extract.COLORS = 24; extract.ACCENT = [24, 25, 26]
        d = os.path.join(HERE, 'keyposes', breed); os.makedirs(d, exist_ok=True)
        for name, m in parts.items():
            ys, xs = np.nonzero(m); b = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)
            o = extract.resample(b, m[b[1]:b[3], b[0]:b[2]], pal)
            l2, c = nd.label(o[..., 3] > 0, np.ones((3, 3)))
            for i in range(1, c + 1):
                if (l2 == i).sum() < 40: o[l2 == i] = 0
            Image.fromarray(o).save(os.path.join(d, name + '.png')); tiles.append((breed, name, o))
    sh = Image.new('RGBA', (66 * S * 10, 66 * S * 5), (110, 170, 200, 255)); dr = ImageDraw.Draw(sh)
    for i, (b, nme, o) in enumerate(tiles):
        im = Image.fromarray(o); im = im.resize((im.width * S, im.height * S), 0)
        x, y = i % 10 * 66 * S, i // 10 * 66 * S
        sh.alpha_composite(im, (x + 2, y + 66 * S - im.height - 2)); dr.text((x + 2, y), f'{b} {nme} {o.shape[1]}x{o.shape[0]}', fill='black')
    sh.save(out)

if __name__ == '__main__': main(*sys.argv[1:])

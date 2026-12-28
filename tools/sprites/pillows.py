"""Pillows to sleep on, reduced from reference-pillows.png to the pixel size of the animals. Run after accessories.py."""
import json
import os

import numpy as np
from PIL import Image
from scipy import ndimage as nd

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, '../../assets/accessories')
INK = (26, 16, 18)
GREEN = np.array([152, 192, 167])
# Place in the reference (row, column): id, name, width in pixels, how high the animal lies on it.
PILLOWS = {(0, 0): ('pillow-cream', 'หมอนกลมสีครีม', 90, 13), (0, 1): ('pillow-velvet', 'หมอนกำมะหยี่แดง', 94, 14),
           (1, 0): ('pillow-paws', 'หมอนลายอุ้งเท้า', 90, 13), (2, 1): ('pillow-leaf', 'หมอนใบไม้', 90, 13)}

px = np.array(Image.open(os.path.join(HERE, 'reference-pillows.png')).convert('RGB')).astype(int)
lab, _ = nd.label(np.abs(px - GREEN).sum(-1) < 34)
size = np.bincount(lab.ravel())
background = np.isin(lab, [i for i in range(1, len(size)) if size[i] > 3000])
solid = nd.binary_opening(~background, np.ones((5, 5)))
lab, _ = nd.label(solid)
index = [i for i in json.load(open(os.path.join(OUT, 'index.json'))) if not i.startswith('pillow-')]
for n, box in enumerate(nd.find_objects(lab)):
    inside = lab[box] == n + 1
    if inside.sum() < 20000: continue
    spot = (int((box[0].start + box[0].stop) / 2 // 456), int((box[1].start + box[1].stop) / 2 // 500))
    if spot not in PILLOWS: continue
    key, name, W, lift = PILLOWS[spot]
    h, w = inside.shape
    H = round(h * W / w)
    out = np.zeros((H + 2, W + 2, 4), 'uint8')  # one empty pixel all round
    for y in range(H):
        for x in range(W):
            cell = slice(y * h // H, (y + 1) * h // H), slice(x * w // W, (x + 1) * w // W)
            if inside[cell].mean() >= .5: out[y + 1, x + 1] = (*np.median(px[box][cell][inside[cell]], 0), 255)
    on = out[..., 3] > 0
    out[..., :3] = np.array(Image.fromarray(out[..., :3]).quantize(16, dither=0).convert('RGB'))
    out[on & ~nd.binary_erosion(on), :3] = INK  # the same dark outline as the animals
    out[~on] = 0
    d = os.path.join(OUT, key)
    os.makedirs(d, exist_ok=True)
    Image.fromarray(out).save(os.path.join(d, 'image.png'))
    order = 40 + list(PILLOWS).index(spot)
    json.dump(dict(id=key, name=name, order=order, image='image.png', anchor='bed', origin=dict(x=(W + 2) // 2, y=H + 1), lift=lift),
              open(os.path.join(d, 'accessory.json'), 'w'), ensure_ascii=False, indent=1)
index += [v[0] for v in PILLOWS.values()]
json.dump(index, open(os.path.join(OUT, 'index.json'), 'w'), indent=1)
print(index[-4:])

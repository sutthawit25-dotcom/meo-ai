"""Draws the starter accessories. Each letter is one pixel."""
import json, os
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'assets', 'accessories')
PAL = {'.': (0, 0, 0, 0), 'K': (10, 8, 8, 255), 'R': (214, 72, 72, 255), 'r': (168, 44, 56, 255), 'P': (244, 128, 120, 255),
       'Y': (250, 206, 96, 255), 'y': (214, 150, 52, 255), 'W': (255, 250, 240, 255), 'B': (112, 160, 222, 255), 'b': (78, 118, 186, 255)}
ART = {
 'bell-bow': dict(name='โบว์กระดิ่ง', anchor='neck', origin=(8, 3), hideIn=['walk_up', 'sleep', 'dragged'], art='''
.KKK.......KKK.
KRPRKK...KKRPRK
KRRRRRKKKRRRRRK
KrRRrRKYKRrRRrK
KrrrKKYYYKKrrrK
.KKK.KYyyK.KKK.
......KKK......'''),
 'party-hat': dict(name='หมวกปาร์ตี้', anchor='head', origin=(7, 14), hideIn=['walk_up', 'dragged'], art='''
......KKK......
.....KYWYK.....
.....KYYYK.....
......KBK......
.....KBBbK.....
.....KWBbK.....
....KBBWbbK....
....KBBBWbK....
...KWBBBbWbK...
...KBWBBBbbK...
..KBBBWBBbbbK..
..KBBBBWBBWbK..
.KKKBBBBWKKKKK.
...KKKKKKKK....'''),
}
for k, a in ART.items():
    rows = a.pop('art').strip('\n').split('\n'); w = max(map(len, rows))
    im = Image.new('RGBA', (w, len(rows)))
    for y, r in enumerate(rows):
        for x, c in enumerate(r): im.putpixel((x, y), PAL[c])
    d = os.path.join(OUT, k); os.makedirs(d, exist_ok=True); im.save(os.path.join(d, 'image.png'))
    ox, oy = a.pop('origin')
    json.dump(dict(id=k, image='image.png', origin=dict(x=ox, y=oy), **a), open(os.path.join(d, 'accessory.json'), 'w'), ensure_ascii=False, indent=1)

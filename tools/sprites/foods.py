"""Draws what goes into the bowl. The cat, the bowl and the eating animation stay exactly as they are."""
import os
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); OUT = os.path.join(HERE, '..', '..', 'assets', 'foods')
INK = (10, 8, 8)
PAL = {'K': INK, 'W': (255, 252, 244), 'w': (226, 214, 204), 'C': (255, 236, 200), 'c': (238, 204, 150), 'B': (128, 176, 214), 'b': (74, 116, 168), 'S': (206, 224, 236),
       'O': (250, 148, 100), 'o': (226, 104, 72), 'P': (240, 176, 160), 'p': (206, 128, 118), 'T': (232, 172, 96), 't': (190, 118, 58), 'M': (208, 224, 240), 'D': (132, 84, 56), 'd': (96, 58, 42), 'L': (204, 104, 100)}
X, RIM = 7, 4                                   # left column of the pictures, and the bowl row their last line rests on
ART = {
 'kibble': '''
......DD..DD......
...DDDdDDDDdDDD...
..DDDDDDdDDDDDdD..
.DdDDDDDDDDdDDDDD.''',
 'mackerel': '''
...............b..
....bbbbbbb...bb..
..bbBbBbBbBbbbBb..
.bKBBBBBBBBBBBbb..
.SSSSSSSSSSSSS.bb.
WWWwWWWWwWWWWwWWb.
WwWWWWwWWWWwWWWWWw''',
 'tuna': '''
.....PPPP..PP.....
...PPPpPPPPPpPP...
..PPpPPPPpPPPPPP..
.PPPPPPpPPPPPpPPP.
.PpPPPPPPPpPPPPpP.''',
 'chicken': '''
.............WW...
....TTTTT....WWW..
..TTTTTTTTT.WW.W..
.TTCTTTTTTTTW.....
.TTTTTTTTTTt......
TtTTTTTTTttTTtTT..
TTTtTTTtTTTTTTtTT.''',
 'shrimp': '''
...OOOO....OOOO...
..OWOWOO..OWOWOO..
.OO...WO.OO...WO..
.O..o.OO.O..o.OO..
OOooOOOOOOooOOOOO.
OOOoOOOOoOOOOoOOO.''',
 'salmon': '''
....OOOOOO........
...OWOOWOOOOOOO...
..OWOOWOOWOOWOOO..
.OWOOWOOWOOWOOWOo.
.oooooooooooooooo.''',
 'puree': '''
.......CC.........
......CCCc........
....CCCCCCCc......
...CCcccCCCCCc....
..CCCCCCCcccCCCc..
.CCcccCCCCCCCCCcc.''',
 'milk': '''
..MWWWWWWWWWWWWM..
.WWWWWWWWWWWWWWWW.
.MWWWWWWWWWWWWWWM.''',
}
bowl = np.array(Image.open(os.path.join(HERE, 'keyposes', 'eating.png')).convert('RGBA'))[31:, :32]
bowl[:RIM + 1][:, :] *= (bowl[:RIM + 1, :, 2:3].astype(int) - bowl[:RIM + 1, :, 0:1] > 25)   # keep only the blue rim
bowl[:, 30:] = 0; TOP = 6                                                                 # rows of headroom above the bowl
os.makedirs(OUT, exist_ok=True)
for name, art in ART.items():
    rows = art.strip('\n').split('\n'); a = np.zeros((TOP + RIM + 1, 32, 4), 'uint8')
    for y, r in enumerate(rows):
        for x, c in enumerate(r):
            if c != '.': a[TOP + RIM + 1 - len(rows) + y, X + x] = (*PAL[c], 255)
    full = np.pad(a[..., 3] > 0, 1); near = full[:-2, 1:-1] | full[2:, 1:-1] | full[1:-1, :-2] | full[1:-1, 2:]
    a[near & (a[..., 3] == 0)] = (*INK, 255)
    a[-3:, 8:24][a[-3:, 8:24, 3] == 0] = (*INK, 255)                                      # never let the drawn kibble show through
    Image.fromarray(a).save(os.path.join(OUT, name + '.png'))
    icon = np.zeros((TOP + bowl.shape[0], 32, 4), 'uint8'); icon[TOP:] = bowl; m = a[..., 3] > 0; icon[:a.shape[0]][m] = a[m]
    Image.fromarray(icon).save(os.path.join(OUT, name + '-icon.png'))
print(len(ART), 'foods')

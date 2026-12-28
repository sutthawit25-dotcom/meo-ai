import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { characterManifestSchema, REQUIRED_ANIMATIONS, viewOf } from '@shared/character';
import { listCharacters, loadCharacter } from '../electron/main/characterLoader';
import { DEFAULT_SETTINGS } from '@shared/settings';
import { assets, readMeo } from './helpers';

/** Minimal decoder for 8-bit RGBA PNGs, enough to inspect our own sheets. */
function decode(file: string) {
  const b = readFileSync(file);
  const width = b.readUInt32BE(16);
  const height = b.readUInt32BE(20);
  expect([b[24], b[25]], `${file} must be 8-bit RGBA`).toEqual([8, 6]);
  const parts: Buffer[] = [];
  for (let o = 8; o < b.length;) {
    const len = b.readUInt32BE(o);
    if (b.toString('latin1', o + 4, o + 8) === 'IDAT') parts.push(b.subarray(o + 8, o + 8 + len));
    o += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const px = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const type = raw[y * (stride + 1)]!;
    for (let i = 0; i < stride; i++) {
      const a = i >= 4 ? px[y * stride + i - 4]! : 0;
      const up = y > 0 ? px[(y - 1) * stride + i]! : 0;
      const c = y > 0 && i >= 4 ? px[(y - 1) * stride + i - 4]! : 0;
      const pa = Math.abs(up - c), pb = Math.abs(a - c), pc = Math.abs(a + up - 2 * c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      px[y * stride + i] = raw[y * (stride + 1) + 1 + i]! + [0, a, up, (a + up) >> 1, paeth][type]!;
    }
  }
  return { width, height, px };
}

const ids = readdirSync(join(assets, 'characters'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);

describe('which side of a hat is shown', () => {
  it('follows the way the head is drawn, eyelid sheets included', () => {
    expect(['idle', 'groom', 'walk_down', 'look_around'].map(viewOf)).toEqual([undefined, undefined, undefined, undefined]);
    expect(['walk_right', 'walk_left_half', 'run', 'stand', 'jump'].map(viewOf)).toEqual(['side', 'side', 'side', 'side', 'side']);
    expect(viewOf('walk_up')).toBe('back');
  });
});

describe('cat picker', () => {
  it('lists every cat once, MEO first, and the web list matches', () => {
    const list = listCharacters(assets);
    expect(list.map((c) => c.id)).toEqual(['meo', 'persian', 'maine-coon', 'british', 'siamese', 'orange', 'corgi', 'dalmatian', 'pomeranian', 'golden']);
    expect(list.filter((c) => loadCharacter(assets, c.id).manifest.species === 'dog').map((c) => c.id)).toEqual(['corgi', 'dalmatian', 'pomeranian', 'golden']);
    const web = JSON.parse(readFileSync(join(assets, 'characters/index.json'), 'utf8')) as { id: string; name: string }[];
    expect(web.map(({ id, name }) => ({ id, name }))).toEqual(list.map(({ id, name }) => ({ id, name })));
  });
});

describe.each(ids)('%s sprite sheets', (id) => {
  const m = loadCharacter(assets, id).manifest;
  const dir = join(assets, 'characters', id);

  it('has exactly the same animations as MEO', () => {
    expect(Object.keys(m.animations).sort()).toEqual(Object.keys(readMeo().animations).sort());
  });

  it('has every required animation', () => {
    for (const name of REQUIRED_ANIMATIONS) expect(m.animations).toHaveProperty(name);
  });

  it('uses equal frames, hard transparent edges, no overflow and one shared palette', () => {
    const colours = new Set<number>();
    for (const [name, a] of Object.entries(m.animations)) {
      const { width, height, px } = decode(join(dir, a.sheet));
      expect([width, height], name).toEqual([m.frame.width * a.frames, m.frame.height]);
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const o = (y * width + x) * 4;
        const alpha = px[o + 3]!;
        if (alpha === 0) continue;
        if (alpha !== 255) throw new Error(`${name}: soft pixel at ${x},${y}`);
        const fx = x % m.frame.width;
        if (y === 0 || y === height - 1 || fx === 0 || fx === m.frame.width - 1) throw new Error(`${name}: touches the frame edge at ${x},${y}`);
        colours.add(px.readUIntBE(o, 3));
      }
    }
    // Fur palette + shaded legs + food bowl. Blending or resampling by mistake would give hundreds.
    expect(colours.size).toBeLessThanOrEqual(80);
  });

  it('has eyelids and variants that fit their loop', () => {
    for (const [name, a] of Object.entries(m.animations)) {
      for (const v of a.variants ?? []) {
        expect(m.animations, name).toHaveProperty(v);
        expect(m.animations[v]!.fps).toBe(a.fps);
        const strip = (n: string) => { const s = m.animations[n]!; const img = decode(join(dir, s.sheet)); return Buffer.concat(Array.from({ length: img.height }, (_, y) => img.px.subarray(y * img.width * 4, y * img.width * 4 + m.frame.width * 4))); };
        expect(strip(v).equals(strip(name)), `${v} starts on the first frame of ${name}`).toBe(true);
      }
      if (a.blink) for (const lid of Object.values(a.blink)) expect(m.animations[lid]!.frames).toBe(a.frames);
    }
  });

  it('loads through the real loader, accessories included', () => {
    const b = loadCharacter(assets, id);
    expect(Object.keys(b.images).length).toBeGreaterThanOrEqual(22);
    expect(b.accessories.map((a) => a.def.id)).toEqual(JSON.parse(readFileSync(join(assets, 'accessories/index.json'), 'utf8')));
    for (const { def, views } of b.accessories) expect(Object.keys(views), def.id).toEqual(Object.keys(def.views));
    expect(b.accessories.find((a) => a.def.id === 'cap')!.views).toMatchObject({ side: expect.stringContaining('data:image/png'), back: expect.stringContaining('data:image/png') });
    for (const slot of ['head', 'neck']) expect(b.accessories.filter((a) => a.def.anchor === slot).length).toBeGreaterThan(8);
    expect(existsSync(join(assets, 'icons/icon.ico'))).toBe(true);
  });

  it('lies inside every pillow, and the pillow fits the window', () => {
    const b = loadCharacter(assets, id);
    const beds = b.accessories.filter((a) => a.def.anchor === 'bed').map((a) => a.def);
    expect(beds).toHaveLength(4);
    expect(beds.map((d) => d.id)).toContain(DEFAULT_SETTINGS.bed);
    const { width: fw, height: fh } = m.frame;
    for (const bed of beds) {
      const pillow = decode(join(assets, 'accessories', bed.id, bed.image));
      expect(pillow.width, bed.id).toBeLessThanOrEqual(fw);
      for (const name of ['sleep', ...(m.animations['sleep']!.variants ?? [])]) {
        const sheet = decode(join(dir, m.animations[name]!.sheet));
        for (let f = 0; f < m.animations[name]!.frames; f++) {
          // The lowest row of the body rests on the pillow from end to end: nothing hangs in the air beside or under it.
          for (let x = 0; x < fw; x++) {
            let y = fh - 1;
            while (y >= m.origin.y - 6 && !sheet.px[(y * sheet.width + f * fw + x) * 4 + 3]) y--;
            if (y < m.origin.y - 6) continue;
            const px = x - m.origin.x + bed.origin.x;
            const py = y + 1 - m.origin.y - bed.lift + bed.origin.y;
            if (!pillow.px[(py * pillow.width + px) * 4 + 3]) throw new Error(`${bed.id} ${name} ${f}: in the air at ${x},${y}`);
          }
        }
      }
    }
  });

  it('rejects broken manifests and paths outside the character folder', () => {
    const bad = structuredClone(m) as unknown as { animations: Record<string, { sheet: string }> };
    bad.animations['idle']!.sheet = '../../secret.png';
    expect(characterManifestSchema.safeParse(bad).success).toBe(false);
    const missing = structuredClone(m);
    delete missing.animations['sleep'];
    expect(characterManifestSchema.safeParse(missing).success).toBe(false);
  });
});

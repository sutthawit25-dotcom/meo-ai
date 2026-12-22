import { existsSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { characterManifestSchema, REQUIRED_ANIMATIONS } from '@shared/character';
import { loadCharacter } from '../electron/main/characterLoader';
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

describe('MEO sprite sheets', () => {
  const m = readMeo();
  const dir = join(assets, 'characters/meo');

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
    expect(colours.size).toBeLessThanOrEqual(48);
  });

  it('loads through the real loader, accessories included', () => {
    const b = loadCharacter(assets, 'meo');
    expect(Object.keys(b.images).length).toBeGreaterThanOrEqual(22);
    expect(b.accessories.map((a) => a.def.id).sort()).toEqual(['bell-bow', 'party-hat']);
    expect(existsSync(join(assets, 'icons/icon.ico'))).toBe(true);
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

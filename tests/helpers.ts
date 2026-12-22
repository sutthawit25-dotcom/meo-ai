import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { characterManifestSchema } from '@shared/character';

export function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const assets = resolve('assets');
export const readMeo = () => characterManifestSchema.parse(JSON.parse(readFileSync(resolve(assets, 'characters/meo/manifest.json'), 'utf8')));

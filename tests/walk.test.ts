import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadCharacter } from '../electron/main/characterLoader';
import { assets } from './helpers';

const ids = readdirSync(join(assets, 'characters'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);

describe.each(ids)('%s gait', (id) => {
  const { animations } = loadCharacter(assets, id).manifest;
  it('has enough frames that a step never jumps more than a pixel, and a stride for every walk', () => {
    for (const name of ['walk_left', 'walk_right', 'walk_up', 'walk_down']) {
      const a = animations[name]!;
      expect(a.stride! / a.frames).toBeLessThanOrEqual(1);
    }
    expect(animations['run']!.stride).toBeDefined();
  });
});

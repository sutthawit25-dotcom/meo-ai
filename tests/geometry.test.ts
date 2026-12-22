import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cleanName, DEFAULT_SETTINGS, NAME_MAX, parseSettings } from '@shared/settings';
import { footArea, pickTarget } from '@services/pet/roam';
import { footFromGrab, groundSpeed, windowGeometry } from '@services/pet/windowGeometry';
import { SettingsStore } from '../electron/main/settingsStore';
import { readMeo, seeded } from './helpers';

const m = readMeo();
const workArea = { x: -1920, y: 40, width: 1920, height: 1040 };

describe('geometry', () => {
  it('keeps the roaming area inside monitors with negative coordinates', () => {
    const a = footArea(workArea, { halfWidth: 96, height: 140 }, 'bottom');
    expect(a.x).toBe(-1824);
    expect(a.x + a.width).toBe(-96);
    expect(a.y + a.height).toBe(1080);
    const rng = seeded(4);
    for (let i = 0; i < 500; i++) {
      const t = pickTarget({ x: 5000, y: -900 }, a, [50, 900], 0.5, rng);
      expect(t.x).toBeGreaterThanOrEqual(a.x);
      expect(t.x).toBeLessThanOrEqual(a.x + a.width);
      expect(t.y).toBeGreaterThanOrEqual(a.y);
      expect(t.y).toBeLessThanOrEqual(a.y + a.height);
    }
  });

  it('moves the bubble under the cat near the top of the screen', () => {
    expect(windowGeometry(m, 2, { x: 900, y: 1080 }, workArea).ui).toBe('above');
    const top = windowGeometry(m, 2, { x: 900, y: 200 }, workArea);
    expect(top.ui).toBe('below');
    expect(top.foot.y).toBeLessThan(top.height);
  });

  it('keeps bubbles and buttons on screen beside the edges', () => {
    expect(windowGeometry(m, 2, { x: -900, y: 1080 }, workArea).clip).toEqual({ left: 0, right: 0 });
    const g = windowGeometry(m, 2, { x: -70, y: 1080 }, workArea);
    expect(g.clip.left).toBe(0);
    expect(-70 - g.foot.x + g.width - g.clip.right).toBeLessThanOrEqual(0);
    expect(windowGeometry(m, 2, { x: -1850, y: 1080 }, workArea).clip.left).toBeGreaterThan(0);
  });

  it('holds the cat by the same spot in both directions', () => {
    const c = { x: 500, y: 500 };
    const l = footFromGrab(m, 2, c, 'left');
    const r = footFromGrab(m, 2, c, 'right');
    expect(l.x - c.x).toBe(-(r.x - c.x));
    expect(l.y).toBe(r.y);
  });

  it('matches walking speed to the drawn stride', () => {
    const w = m.animations['walk_right']!;
    expect(groundSpeed(m, 'walk_right', 2)).toBeCloseTo((w.stride! * w.fps * 2) / w.frames);
    expect(groundSpeed(m, 'run', 2)).toBeGreaterThan(groundSpeed(m, 'walk_right', 2) * 2);
  });
});

describe('settings', () => {
  it('repairs only the damaged fields', () => {
    expect(parseSettings({ scale: 'big', locked: true, roam: 'moon' })).toEqual({ ...DEFAULT_SETTINGS, locked: true });
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ accessory: 'party-hat' })).toEqual({ ...DEFAULT_SETTINGS, hat: 'party-hat' });
  });

  it('cleans names without cutting Thai letters apart', () => {
    expect(cleanName('  โม  จิ\n')).toBe('โม จิ');
    expect(cleanName('   ')).toBe('');
    const long = cleanName('น้ำ'.repeat(40));
    expect([...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(long)]).toHaveLength(NAME_MAX);
    expect(long.endsWith('น้ำ') || long.endsWith('น้')).toBe(true);
  });

  it('survives a restart and a corrupt file', () => {
    const file = join(mkdtempSync(join(tmpdir(), 'meo-')), 'sub', 'settings.json');
    const a = new SettingsStore(file);
    a.set({ scale: 3, position: { x: 12, y: 34 } });
    a.flush();
    expect(new SettingsStore(file).get()).toMatchObject({ scale: 3, position: { x: 12, y: 34 } });
    expect(JSON.parse(readFileSync(file, 'utf8')).scale).toBe(3);
    writeFileSync(file, '{oops');
    expect(new SettingsStore(file).get()).toEqual(DEFAULT_SETTINGS);
  });
});

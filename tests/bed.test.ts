import { describe, expect, it } from 'vitest';
import { parseSettings } from '@shared/settings';
import { Bed } from '../src/renderer/pet/bed';

const FRAME = 1 / 60;

describe('pillow', () => {
  it('rises evenly under a pet that falls asleep, then stops asking for frames', () => {
    const bed = new Bed();
    expect(bed.active).toBe(false);
    let last = 0;
    for (let i = 0; i < 60; i++) {
      bed.update(FRAME, true);
      const lift = bed.lift(13);
      expect(Number.isInteger(lift)).toBe(true);
      expect(lift - last).toBeGreaterThanOrEqual(0);
      expect(lift - last).toBeLessThanOrEqual(3); // no jump
      last = lift;
    }
    expect([last, bed.height, bed.active]).toEqual([13, 1, false]);
    for (let i = 0; i < 60; i++) bed.update(FRAME, false);
    expect([bed.lift(13), bed.height, bed.active]).toEqual([0, 0, false]);
  });

  it('is gone at once when the pet is picked up', () => {
    const bed = new Bed();
    for (let i = 0; i < 60; i++) bed.update(FRAME, true);
    bed.drop();
    expect([bed.height, bed.active]).toEqual([0, false]);
  });

  it('is there for people who update, and stays away once turned off', () => {
    expect(parseSettings({ hat: 'cap' }).bed).toBe('pillow-cream');
    expect(parseSettings({ bed: null }).bed).toBeNull();
  });
});

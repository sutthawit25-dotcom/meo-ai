import { describe, expect, it } from 'vitest';
import { SoftBody } from '../src/renderer/pet/softBody';

const run = (b: SoftBody, seconds: number, lean = 0, speed = 0, dt = 1 / 60) => { for (let t = 0; t < seconds; t += dt) b.update(dt, lean, speed); };

describe('SoftBody', () => {
  it('dips, rises without wobbling, then comes to rest so rendering can stop', () => {
    const b = new SoftBody();
    b.dip();
    run(b, 0.065);
    expect(b.stretch).toBeLessThan(0.98);
    b.release();
    let peak = 0;
    for (let i = 0; i < 60; i++) { b.update(1 / 60, 0, 0); peak = Math.max(peak, b.stretch); }
    expect(peak).toBeGreaterThan(0.998);
    expect(peak).toBeLessThan(1.02);
    run(b, 1);
    expect(b.active).toBe(false);
  });

  it('swings when carried, within limits, even at very low frame rates', () => {
    const b = new SoftBody();
    run(b, 0.6, 0, 9000, 0.05);
    expect(b.swing).toBeGreaterThan(0.2);
    expect(b.swing).toBeLessThan(0.8);
    run(b, 4);
    expect(b.active).toBe(false);
  });
});

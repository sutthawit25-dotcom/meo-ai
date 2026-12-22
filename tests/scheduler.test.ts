import { describe, expect, it } from 'vitest';
import { AUTONOMOUS_ACTIVITIES } from '@services/pet/activities';
import { ActivityScheduler } from '@services/pet/scheduler';
import { seeded } from './helpers';

const find = (id: string) => AUTONOMOUS_ACTIVITIES.find((a) => a.id === id)!;

describe('ActivityScheduler', () => {
  it('never repeats an activity and respects cooldowns', () => {
    const s = new ActivityScheduler(AUTONOMOUS_ACTIVITIES, seeded(3));
    const endedAt = new Map<string, number>();
    let now = 0;
    let last = '';
    for (let i = 0; i < 3000; i++) {
      const a = s.next(now);
      expect(a.id).not.toBe(last);
      const before = endedAt.get(a.id);
      if (before !== undefined) expect(now - before).toBeGreaterThanOrEqual(find(a.id).cooldownMs);
      last = a.id;
      now += 6000;
      s.finished(a.id, now);
      endedAt.set(a.id, now);
    }
    expect(endedAt.size).toBe(AUTONOMOUS_ACTIVITIES.length);
  });

  it('follows the weights', () => {
    const list = [{ ...find('stand'), id: 'a', weight: 9, cooldownMs: 0 }, { ...find('stand'), id: 'b', weight: 1, cooldownMs: 0 }, { ...find('stand'), id: 'c', weight: 0, cooldownMs: 0 }];
    let a = 0;
    const rng = seeded(1);
    for (let i = 0; i < 2000; i++) if (new ActivityScheduler(list, rng).next(0).id === 'a') a++;
    expect(a / 2000).toBeGreaterThan(0.87);
    expect(a / 2000).toBeLessThan(0.93);
  });

  it('still returns something when everything is cooling down', () => {
    const s = new ActivityScheduler([find('stand')]);
    s.finished('stand', 1000);
    expect(s.next(1000).id).toBe('stand');
  });
});

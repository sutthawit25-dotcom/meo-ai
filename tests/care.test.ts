import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { favouriteOf, FOOD_IDS, foodFiles, FOODS } from '@shared/foods';
import type { PetView } from '@shared/pet';
import { Priority } from '@shared/pet';
import { parseSettings } from '@shared/settings';
import { AUTONOMOUS_ACTIVITIES } from '@services/pet/activities';
import { PetBrain } from '@services/pet/brain';
import { elapse, moodOf, PetCare } from '@services/pet/care';
import { listCharacters } from '../electron/main/characterLoader';
import { assets, seeded } from './helpers';

const HOUR = 3_600_000;
const at = 1_000_000;
const good = { food: 80, energy: 80, fun: 80, at };

describe('needs', () => {
  it('sink slowly while awake', () => {
    let c = good;
    for (let t = at; t < at + HOUR; t += 1000) c = elapse(c, t + 1000, false);
    expect(c.food).toBeCloseTo(80 - 100 / 7, 0);
    expect(c.energy).toBeLessThan(80);
    expect(c.fun).toBeGreaterThan(55);
  });

  it('never get bad while the computer is off, however long', () => {
    const c = elapse(good, at + 1000 * HOUR, false);
    expect(c).toMatchObject({ food: 40, fun: 40, energy: 100 });
    expect(moodOf(c)).not.toBe('hungry');
    expect(elapse({ ...good, food: 10 }, at + 1000 * HOUR, false).food).toBe(10); // and never get better by themselves
  });

  it('cope with a clock that was set back', () => {
    expect(elapse(good, at - 5 * HOUR, false)).toEqual({ ...good, at: at - 5 * HOUR });
  });

  it('wait while the cat is paused', () => {
    const care = new PetCare({ meo: good }, 'meo', at);
    for (let t = at; t < at + 8 * HOUR; t += 60_000) care.tick(t, false, true);
    expect(care.view()).toMatchObject({ food: 80, energy: 80, fun: 80 });
  });

  it('are met by feeding, playing and sleeping, and never overflow', () => {
    const care = new PetCare({ meo: { food: 10, energy: 50, fun: 10, at } }, 'meo', at);
    expect(care.view().mood).toBe('hungry');
    care.fed('mackerel');
    expect(care.view().mood).toBe('calm');
    care.did('play');
    expect(care.view().fun).toBeGreaterThan(50);
    for (let i = 0; i < 9; i++) care.fed('mackerel');
    expect(care.view().food).toBe(100);
    expect(care.full).toBe(true);
    for (let t = at; t <= at + 180_000; t += 1000) care.tick(t, true);
    expect(care.view().energy).toBe(100);
  });

  it('belong to each cat separately and survive a restart', () => {
    const care = new PetCare({}, 'meo', at);
    care.fed('kibble');
    care.select('orange', at);
    expect(care.view().food).toBe(75);
    const saved = parseSettings(JSON.parse(JSON.stringify({ care: care.dump() }))).care;
    expect(new PetCare(saved, 'meo', at).view().food).toBe(100);
    expect(parseSettings({ care: { meo: { food: 'x' } }, scale: 3 })).toMatchObject({ care: {}, scale: 3 });
  });

  it('are asked for politely: not at once, then with long pauses', () => {
    const care = new PetCare({ meo: { ...good, food: 5 } }, 'meo', at);
    expect(care.need(at)).toBeNull();
    let asked = 0;
    for (let t = at; t < at + HOUR; t += 5000) if (care.need(t)) asked++;
    expect(asked).toBeGreaterThan(5);
    expect(asked).toBeLessThanOrEqual(10);
  });
});

describe('a tired or hungry cat', () => {
  const live = (state: { food: number; energy: number; fun: number }, minutes: number) => {
    const care = new PetCare({ meo: { ...state, at: 0 } }, 'meo', 0);
    let now = 0;
    const views: PetView[] = [];
    const brain = new PetBrain({ x: 500, y: 500 }, {
      area: () => ({ x: 0, y: 400, width: 1500, height: 100 }), speed: () => 80, canMove: () => true, canSpeak: () => true, name: () => 'โมจิ',
      need: () => care.need(now), weigh: (a) => care.weigh(a),
    }, 0, (v) => views.push(v), seeded(3));
    for (; now < minutes * 60_000; now += 100) { brain.tick(now); care.tick(now, brain.view.state === 'SLEEPING'); }
    return { care, views, brain, now };
  };

  it('goes to sleep by itself and wakes up rested', () => {
    const { care, views } = live({ food: 90, energy: 10, fun: 90 }, 8);
    expect(views.some((v) => v.state === 'SLEEPING')).toBe(true);
    expect(care.view().energy).toBeGreaterThan(50);
  });

  it('asks for food in words, still moves about, and eats when fed', () => {
    const { views, brain, now } = live({ food: 5, energy: 90, fun: 90 }, 15);
    expect(views.filter((v) => v.state === 'SAD').length).toBeGreaterThan(0);
    expect(views.filter((v) => v.state === 'SAD').length).toBeLessThanOrEqual(3);
    expect(views.some((v) => v.moving)).toBe(true);
    expect(brain.feed('tuna', false, false, now)).toBe(true);
  });

  it('naps more often than a rested one', () => {
    const nap = AUTONOMOUS_ACTIVITIES.find((a) => a.id === 'nap')!;
    const weigh = (energy: number) => new PetCare({ meo: { ...good, energy } }, 'meo', at).weigh(nap);
    expect(weigh(30)).toBeGreaterThan(weigh(95));
    expect(Priority.NEEDS).toBeGreaterThan(Priority.USER);
  });
});

describe('foods', () => {
  it('all have pictures, and every cat has a different favourite', () => {
    for (const id of FOOD_IDS) for (const f of Object.values(foodFiles(id))) expect(existsSync(join(assets, f)), f).toBe(true);
    const best = listCharacters(assets).map((c) => favouriteOf(c.id));
    expect(new Set(best).size).toBe(best.length);
    for (const id of best) expect(FOODS).toHaveProperty(id);
  });
});

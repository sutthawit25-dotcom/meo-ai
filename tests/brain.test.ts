import { beforeEach, describe, expect, it } from 'vitest';
import { inDogWords } from '../src/services/pet/activities';
import type { PetView, Rect } from '@shared/pet';
import { Priority } from '@shared/pet';
import { PetBrain, type BrainWorld } from '@services/pet/brain';
import { readMeo, seeded } from './helpers';

const area: Rect = { x: 100, y: 500, width: 1500, height: 200 };
let locked = false;
let speech = true;
const world: BrainWorld = { area: () => area, speed: (a) => (a === 'run' ? 320 : 80), canMove: () => !locked, canSpeak: () => speech, name: () => 'โมจิ' };

function make(seed = 1) {
  const views: PetView[] = [];
  const brain = new PetBrain({ x: 800, y: 700 }, world, 0, (v) => views.push(v), seeded(seed));
  let now = 0;
  const run = (ms: number, step = 50, each?: () => void) => {
    for (const end = now + ms; now < end;) { now += step; brain.tick(now); each?.(); }
  };
  return { brain, views, run, now: () => now };
}

beforeEach(() => { locked = false; speech = true; });

describe('PetBrain', () => {
  it('lives on its own: varied activities, always inside its area, for an hour', () => {
    const { brain, views, run } = make();
    const manifest = readMeo();
    let moved = 0;
    let last = brain.position;
    run(3_600_000, 50, () => {
      const p = brain.position;
      moved += Math.hypot(p.x - last.x, p.y - last.y);
      last = p;
      expect(p.x).toBeGreaterThanOrEqual(area.x);
      expect(p.x).toBeLessThanOrEqual(area.x + area.width);
      expect(p.y).toBeGreaterThanOrEqual(area.y);
      expect(p.y).toBeLessThanOrEqual(area.y + area.height);
    });
    expect(moved).toBeGreaterThan(10_000);
    const states = new Set(views.map((v) => v.state));
    for (const s of ['IDLE', 'WALKING', 'RUNNING', 'SITTING', 'SLEEPING', 'PLAYING', 'EXPLORING', 'CURIOUS', 'HAPPY', 'GROOMING', 'EATING', 'JUMPING', 'TALKING']) expect(states).toContain(s);
    for (const v of views) expect(manifest.animations).toHaveProperty(v.animation);
    expect(new Set(views.map((v) => v.animation))).toContain('walk_up');
  });

  it('walks in the direction it faces', () => {
    const { brain, run } = make(5);
    let last = brain.position;
    let animation = brain.view.animation;
    run(600_000, 50, () => {
      const p = brain.position;
      const dx = p.x - last.x;
      last = p;
      // Judge the move by what was shown while it happened, not by the step that starts after it.
      if (animation === 'walk_left') expect(dx).toBeLessThanOrEqual(0);
      if (animation === 'walk_right') expect(dx).toBeGreaterThanOrEqual(0);
      animation = brain.view.animation;
    });
  });

  it('lets the user interrupt anything, but nothing below interrupts the user', () => {
    const { brain, run, now } = make();
    run(20_000);
    expect(brain.feed('tuna', false, false, now())).toBe(true);
    expect(brain.view.state).toBe('EATING');
    const lower = { id: 'x', priority: Priority.ASSISTANT, weight: 0, cooldownMs: 0, steps: [{ kind: 'anim', state: 'THINKING', animation: 'thinking', ms: [10, 10] }] } as const;
    expect(brain.request(lower, now())).toBe(false);
    expect(brain.view.state).toBe('EATING');
    expect(brain.act('play', now())).toBe(true);
  });

  it('extends petting while the hand keeps moving instead of restarting', () => {
    const { brain, run, now } = make();
    brain.act('pet', now());
    const { seq } = brain.view;
    for (let i = 0; i < 5; i++) { run(1000); brain.act('pet', now()); }
    expect(brain.view.state).toBe('PETTED');
    expect(brain.view.seq).toBe(seq);
    run(4000);
    expect(brain.view.state).not.toBe('PETTED');
  });

  it('does nothing by itself while dragged or paused', () => {
    const { brain, run, now } = make();
    brain.startDrag();
    run(60_000);
    expect(brain.view.state).toBe('DRAGGED');
    brain.moveTo({ x: 300, y: 550 });
    brain.endDrag(now());
    expect(brain.view.state).toBe('SURPRISED');
    brain.setPaused(true, now());
    const { seq } = brain.view;
    run(60_000);
    expect(brain.act('play', now())).toBe(false);
    expect(brain.view.seq).toBe(seq);
    expect(brain.position).toEqual({ x: 300, y: 550 });
    brain.setPaused(false, now());
    run(120_000);
    expect(brain.view.seq).toBeGreaterThan(seq + 5);
  });

  it('stays paused when dropped while paused', () => {
    const { brain, now } = make();
    brain.setPaused(true, now());
    brain.startDrag();
    brain.endDrag(now());
    expect(brain.view).toMatchObject({ paused: true, moving: false, animation: 'sit' });
  });

  it('never moves when locked, but keeps living', () => {
    const { brain, views, run, now } = make();
    run(20_000);
    locked = true;
    brain.interruptMove(now());
    const p = brain.position;
    const from = views.length;
    run(1_200_000);
    expect(brain.position).toEqual(p);
    expect(views.slice(from).some((v) => v.moving)).toBe(false);
    expect(new Set(views.slice(from).map((v) => v.state)).size).toBeGreaterThan(5);
  });

  it('shows the served food only while eating', () => {
    const { brain, views, run, now } = make();
    brain.feed('salmon', true, false, now());
    expect(brain.view).toMatchObject({ animation: 'eating', food: 'salmon' });
    run(30_000);
    expect(views.some((v) => v.say?.includes('แซลมอน'))).toBe(true);
    for (const v of views) if (v.animation !== 'eating') expect(v.food).toBeNull();
    brain.feed('milk', false, false, now());
    brain.startDrag();
    expect(brain.view.food).toBeNull();
  });

  it('is not woken by news, only by an answer the owner is waiting for', () => {
    const { brain, now } = make();
    brain.act('sleep', now());
    expect(brain.announce('มีเวอร์ชันใหม่', false, now())).toBe(false);
    expect(brain.announce('โหลดเสร็จแล้ว', true, now())).toBe(true);
    expect(brain.view.say).toBe('โหลดเสร็จแล้ว');
  });

  it('waits while the owner reaches for it, then walks again', () => {
    const { brain, run, now } = make();
    for (let i = 0; i < 3000 && !brain.view.moving; i++) run(100);
    expect(brain.view.moving).toBe(true);
    brain.stay(5000, now());
    const held = brain.position;
    expect(brain.view.moving).toBe(false);
    run(4900);
    expect(brain.position).toEqual(held);
    for (let i = 0; i < 3000 && !brain.view.moving; i++) run(100);
    expect(brain.view.moving).toBe(true);
  });

  it('still obeys a call while waiting, and stops even that when the menu opens', () => {
    const { brain, now } = make();
    brain.stay(60_000, now());
    expect(brain.call({ x: 40, y: 480 }, now())).toBe(true);
    expect(brain.view.moving).toBe(true);
    brain.stay(2000, now()); // a passing hand does not cancel an order
    expect(brain.view.moving).toBe(true);
    brain.stay(2000, now(), true);
    expect(brain.view.moving).toBe(false);
  });

  it('uses its name when it speaks', () => {
    const { brain, now } = make();
    expect(brain.view.say).toContain('โมจิ');
    brain.named(now());
    expect(brain.view.say).toContain('โมจิ');
    expect(brain.view.say).not.toContain('{name}');
  });

  it('stays quiet when speech is off', () => {
    speech = false;
    const { brain, views, run, now } = make();
    brain.act('pet', now());
    run(1_800_000);
    expect(views.every((v) => v.say === null)).toBe(true);
  });

  it('comes when called and does not teleport after a stall', () => {
    const { brain, run, now } = make();
    brain.call({ x: 200, y: 600 }, now());
    const x = brain.position.x;
    brain.tick(now() + 60_000);
    expect(x - brain.position.x).toBeLessThan(40);
    const { brain: b2, run: r2 } = make();
    b2.call({ x: 200, y: 600 }, 0);
    r2(4000);
    expect(b2.position).toEqual({ x: 200, y: 600 });
    void run;
  });

  it('eases into and out of a walk', () => {
    const { brain, run, now } = make();
    brain.call({ x: 200, y: 700 }, now());
    const steps: number[] = [];
    let x = brain.position.x;
    run(4000, 16, () => { steps.push(x - brain.position.x); x = brain.position.x; });
    const moving = steps.filter((d) => d > 0);
    const top = Math.max(...moving);
    expect(moving[0]!).toBeLessThan(top * 0.4);
    expect(moving.at(-2)!).toBeLessThan(top * 0.6);
    expect(brain.position.x).toBe(200);
  });

  it('copes with a display smaller than the cat', () => {
    const tiny = new PetBrain({ x: 0, y: 0 }, { ...world, area: () => ({ x: 0, y: 0, width: 0, height: 0 }) }, 0, () => {}, seeded(2));
    for (let t = 0; t < 600_000; t += 100) tiny.tick(t);
    expect(tiny.position).toEqual({ x: 0, y: 0 });
  });
});

describe('dogs', () => {
  it('say the same things in their own words', () => {
    expect(inDogWords('เหมียว! MEO เองนะ')).toBe('โฮ่ง! MEO เองนะ');
    expect(inDogWords('เมี้ยว!')).toBe('บ๊อก!');
    expect(inDogWords('มาหาแล้ว~')).toBe('มาหาแล้ว~');
  });
});

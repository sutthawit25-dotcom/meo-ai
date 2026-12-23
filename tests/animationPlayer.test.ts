import { describe, expect, it } from 'vitest';
import { AnimationPlayer } from '../src/renderer/pet/animationPlayer';
import { readMeo } from './helpers';

const manifest = readMeo();

describe('AnimationPlayer', () => {
  it('plays each animation at its own frame rate and loops', () => {
    const p = new AnimationPlayer(manifest);
    p.play('walk_right', 0);
    const { fps, frames } = manifest.animations['walk_right']!;
    for (let i = 0; i < frames * 2; i++) expect(p.sample((i * 1000) / fps + 1)).toMatchObject({ animation: 'walk_right', frame: i % frames });
  });

  it.each(['walk_right', 'run', 'walk_down'])('ties %s to the ground, not to the clock', (name) => {
    const p = new AnimationPlayer(manifest);
    const { stride, frames } = manifest.animations[name]!;
    p.play(name, 0);
    p.sample(1000);
    p.travel = 0;
    expect(p.sample(1001).frame).toBe(0);
    expect(p.sample(3000).frame).toBe(0); // not moving: legs do not move either
    p.travel = stride! / 2;
    expect(p.sample(3001).frame).toBe(frames / 2);
    p.travel = stride! * 3 + 0.01;
    expect(p.sample(3002).frame).toBe(0);
  });

  it('inserts bridge frames, e.g. turning around through the front view', () => {
    const p = new AnimationPlayer(manifest);
    p.play('walk_right', 0);
    p.play('walk_left', 1000);
    expect(p.sample(1010).animation).toBe('walk_down');
    expect(p.sample(1200).animation).toBe('walk_left');
    p.play('sleep', 2000);
    expect(p.sample(2010).animation).toBe('stretch');
    expect(p.sample(2600).animation).toBe('sleep');
  });

  it('holds the last frame of one-shot animations', () => {
    const p = new AnimationPlayer(manifest);
    p.play('jump', 0);
    expect(p.sample(60_000)).toEqual({ animation: 'jump', frame: manifest.animations['jump']!.frames - 1, nextAt: Infinity });
  });

  it('does not restart a loop that is already playing', () => {
    const p = new AnimationPlayer(manifest);
    p.play('sit', 0);
    const before = p.sample(600);
    p.play('sit', 600);
    expect(p.sample(600)).toEqual(before);
  });

  it('blinks at any time without disturbing the motion underneath', () => {
    const p = new AnimationPlayer(manifest, () => 0);
    p.play('walk_right', 0);
    const { fps, frames } = manifest.animations['walk_right']!;
    const seen = new Set<string>();
    for (let t = 1; t < 5000; t += 7) {
      const s = p.sample(t);
      seen.add(s.animation);
      expect(s.frame).toBe(Math.floor((t * fps) / 1000 + 1e-6) % frames);
      expect(s.nextAt).toBeGreaterThan(t);
    }
    expect([...seen].sort()).toEqual(['walk_right', 'walk_right_closed', 'walk_right_half']);
  });

  it('adds small events to rest at uneven times, and joins them without a jump', () => {
    let seed = 7;
    const rng = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const p = new AnimationPlayer(manifest, rng);
    p.play('idle', 0);
    const starts: number[] = [];
    let last = p.sample(0);
    for (let t = 5; t < 180_000; t += 5) {
      const s = p.sample(t);
      const base = (n: string) => n.replace(/_(half|closed)$/, '');
      if (base(s.animation) !== base(last.animation)) {
        expect(s.frame).toBe(0);
        expect(last.frame).toBe(manifest.animations[last.animation]!.frames - 1);
        if (base(s.animation) !== 'idle') starts.push(t);
      }
      last = s;
    }
    expect(starts.length).toBeGreaterThan(8);
    const gaps = new Set(starts.slice(1).map((t, i) => Math.round((t - starts[i]!) / 100)));
    expect(gaps.size).toBeGreaterThan(4);
  });

  it('survives a long sleep and unknown names', () => {
    const p = new AnimationPlayer(manifest);
    p.play('nope', 0);
    const s = p.sample(86_400_000);
    expect(s.animation).toMatch(/^idle/);
    expect(s.nextAt).toBeGreaterThan(86_400_000);
  });
});

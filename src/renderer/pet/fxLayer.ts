import { Container, Graphics, Sprite } from 'pixi.js';
import type { FxName } from '@shared/pet';
import type { CharacterSheets } from './characterSheets';

interface Particle { sprite: Sprite; born: number; life: number; x: number; y: number; vx: number; vy: number }

/** Particles rise from the head; the others are a sign that pops up beside it. */
const FLOATING: Partial<Record<FxName, { every: number; life: number; max: number; shrink?: number }>> = {
  heart: { every: 480, life: 1300, max: 4, shrink: 0.5 },
  zzz: { every: 1600, life: 2600, max: 2 },
  note: { every: 600, life: 1300, max: 3 },
  sparkle: { every: 260, life: 800, max: 5 },
};
const SIGN_MS = 1700;

/** Effects around the cat, in sprite pixels. Positions are rounded so they stay on the pixel grid. */
export class FxLayer {
  readonly view = new Container();
  private name: FxName | null = null;
  private since = 0;
  private lastSpawn = 0;
  private particles: Particle[] = [];
  private readonly sign = new Sprite();
  private readonly bug = new Graphics();

  constructor(private readonly sheets: CharacterSheets) {
    this.sign.anchor.set(0.5, 1);
    this.sign.visible = this.bug.visible = false;
    this.view.addChild(this.sign, this.bug);
  }

  get active(): boolean {
    return this.particles.length > 0 || this.bug.visible || this.sign.visible || (this.name !== null && this.name in FLOATING);
  }

  set(name: FxName | null, now: number): void {
    if (name === this.name) return;
    this.name = name;
    this.since = now;
    this.lastSpawn = -Infinity;
    this.sign.visible = false;
    for (const p of this.particles) p.sprite.destroy();
    this.particles = [];
  }

  /** head: anchor relative to the feet; dir: 1 when facing right. */
  update(now: number, head: { x: number; y: number }, dir: 1 | -1): void {
    const age = now - this.since;
    const floating = this.name ? FLOATING[this.name] : undefined;
    if (floating && now - this.lastSpawn >= floating.every && this.particles.length < floating.max) {
      this.spawn(now, head, dir, floating.life, floating.shrink ?? 1);
    }
    this.particles = this.particles.filter((p) => {
      const t = (now - p.born) / p.life;
      if (t >= 1) {
        p.sprite.destroy();
        return false;
      }
      p.sprite.position.set(Math.round(p.x + p.vx * t + Math.sin(t * 6) * 1.5), Math.round(p.y + p.vy * t));
      p.sprite.alpha = t < 0.7 ? 1 : t < 0.85 ? 0.66 : 0.33; // stepped, like a palette fade
      return true;
    });

    const texture = this.name === 'question' || this.name === 'exclaim' || this.name === 'thought' ? this.sheets.fx.get(this.name) : undefined;
    this.sign.visible = texture !== undefined && age < (this.name === 'thought' ? Infinity : SIGN_MS);
    if (texture && this.sign.visible) {
      this.sign.texture = texture;
      const pop = age < 90 ? 3 : age < 180 ? -2 : 0;
      this.sign.position.set(Math.round(head.x + dir * 23), Math.round(head.y + 6 + pop));
    }

    this.bug.visible = this.name === 'bug';
    if (this.bug.visible) this.drawBug(now, head, dir);
  }

  private spawn(now: number, head: { x: number; y: number }, dir: 1 | -1, life: number, scale: number): void {
    const texture = this.name ? this.sheets.fx.get(this.name) : undefined;
    if (!texture) return;
    const sprite = new Sprite(texture);
    sprite.anchor.set(0.5);
    sprite.scale.set(scale);
    this.view.addChild(sprite);
    const spread = this.name === 'zzz' ? 0 : (Math.random() < 0.5 ? -1 : 1) * (18 + Math.random() * 12); // beside the head, clear of the bubble
    this.particles.push({ sprite, born: now, life, x: head.x + (this.name === 'zzz' ? dir * 12 : spread), y: head.y + (this.name === 'sparkle' ? 14 : 8), vx: dir * 5, vy: -20 });
    this.lastSpawn = now;
  }

  private drawBug(now: number, head: { x: number; y: number }, dir: 1 | -1): void {
    const x = Math.round(head.x + dir * (26 + Math.sin(now / 210) * 5));
    const y = Math.round(head.y + 6 + Math.sin(now / 130) * 6);
    const up = Math.floor(now / 70) % 2 === 0;
    this.bug.clear()
      .rect(x, y, 2, 3).fill(0x3a2a22)
      .rect(x - 2, y + (up ? -2 : 1), 2, 2).rect(x + 2, y + (up ? -2 : 1), 2, 2).fill(0x8fc4ee);
  }
}

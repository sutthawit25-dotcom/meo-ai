import type { CharacterManifest } from '@shared/character';

export interface FrameRef { animation: string; frame: number }
interface Clip { animation: string; frames: number[]; fps: number; loop: boolean }

/** Chance that a resting loop is followed by one of its variants. */
const VARIANT_CHANCE = 0.4;
const BLINK_EVERY_MS: readonly [number, number] = [2200, 5600];
const LID_HALF_MS = 45;
const LID_CLOSED_MS = 85;
const BLINK_MS = LID_HALF_MS * 2 + LID_CLOSED_MS;

/**
 * Turns "play this animation" into "show this frame now". Handles per-animation frame rates, the short
 * bridge frames between animations, and blinking. Has no Pixi or DOM dependency.
 */
export class AnimationPlayer {
  private clip: Clip;
  private startedAt = 0;
  private queued: Clip | null = null;
  private name = 'idle';
  private blinkAt = Infinity;

  constructor(private readonly manifest: CharacterManifest, private readonly rng: () => number = Math.random) {
    this.clip = this.full('idle');
  }

  /** Ground covered in sprite pixels while walking; null when standing. Walk cycles follow the ground, not the clock. */
  travel: number | null = null;

  get animation(): string { return this.name; }

  play(name: string, now: number): void {
    const next = this.manifest.animations[name] ? name : 'idle';
    const same = next === this.name;
    if (same && this.full(next).loop) return; // keep looping without a visible restart
    const bridge = same ? undefined : this.manifest.bridges.find((b) => (b.from === this.name || b.from === '*') && (b.to === next || b.to === '*'));
    this.name = next;
    if (bridge) {
      this.start({ animation: bridge.via, frames: bridge.frames, fps: bridge.fps, loop: false }, now);
      this.queued = this.full(next);
    } else {
      this.start(this.full(next), now);
      this.queued = null;
    }
    if (!Number.isFinite(this.blinkAt)) this.blinkAt = this.nextBlink(now);
  }

  /** Current frame, plus the time at which it will change (Infinity when it holds). */
  sample(now: number): FrameRef & { nextAt: number } {
    let guard = 8;
    while (guard-- > 0) {
      const end = this.startedAt + (this.clip.frames.length * 1000) / this.clip.fps;
      if (now >= end && this.queued) {
        this.start(this.queued, end);
        this.queued = null;
      } else break;
    }
    this.vary(now);
    const { frames, fps, loop, animation } = this.clip;
    const { stride } = this.manifest.animations[animation]!;
    if (stride !== undefined && this.travel !== null && loop) {
      // The paw that touches the ground stays where it is, also while speeding up and slowing down.
      const frame = Math.floor((this.travel / stride) * frames.length + 1e-6) % frames.length;
      const sheets = this.manifest.animations[animation]!.blink;
      const lids = this.lids(now);
      return { animation: sheets && lids.state !== 'open' ? sheets[lids.state] : animation, frame, nextAt: now };
    }
    const step = Math.max(0, Math.floor(((now - this.startedAt) * fps) / 1000 + 1e-6));
    const last = frames.length - 1;
    const index = loop ? step % frames.length : Math.min(step, last);
    const holds = !loop && step >= last && !this.queued;
    const frameAt = holds ? Infinity : this.startedAt + ((step + 1) * 1000) / fps;
    const lids = this.lids(now);
    const sheets = this.manifest.animations[animation]!.blink;
    const shown = sheets && lids.state !== 'open' ? sheets[lids.state] : animation;
    return { animation: shown, frame: frames[index]!, nextAt: Math.min(frameAt, sheets ? lids.changesAt : Infinity) };
  }

  /** At the end of each round of a resting loop, decides what the next round is. */
  private vary(now: number): void {
    const variants = this.manifest.animations[this.name]!.variants;
    if (!variants?.length || this.queued) return;
    const length = (this.clip.frames.length * 1000) / this.clip.fps;
    const rounds = Math.floor((now - this.startedAt) / length + 1e-6);
    if (rounds < 1) return;
    const plain = this.clip.animation === this.name; // never two events in a row
    const next = plain && this.rng() < VARIANT_CHANCE ? variants[Math.floor(this.rng() * variants.length) % variants.length]! : this.name;
    this.start(this.full(next), this.startedAt + rounds * length);
  }

  /** Eyes open and close on their own clock; the body keeps moving underneath. */
  private lids(now: number): { state: 'open' | 'half' | 'closed'; changesAt: number } {
    if (now >= this.blinkAt + BLINK_MS) this.blinkAt = this.nextBlink(now);
    const t = now - this.blinkAt;
    if (t < 0) return { state: 'open', changesAt: this.blinkAt };
    if (t < LID_HALF_MS) return { state: 'half', changesAt: this.blinkAt + LID_HALF_MS };
    if (t < LID_HALF_MS + LID_CLOSED_MS) return { state: 'closed', changesAt: this.blinkAt + LID_HALF_MS + LID_CLOSED_MS };
    return { state: 'half', changesAt: this.blinkAt + BLINK_MS };
  }

  private start(clip: Clip, now: number): void { this.clip = clip; this.startedAt = now; }

  private full(name: string): Clip {
    const a = this.manifest.animations[name]!;
    return { animation: name, frames: Array.from({ length: a.frames }, (_, i) => i), fps: a.fps, loop: a.loop };
  }

  private nextBlink(now: number): number {
    const [min, max] = BLINK_EVERY_MS;
    return now + min + this.rng() * (max - min);
  }
}

import type { Activity } from './activities';

export type Random = () => number;
export const between = (rng: Random, [min, max]: readonly [number, number]): number => min + rng() * (max - min);
export const pick = <T>(rng: Random, items: readonly T[]): T | undefined => items[Math.floor(rng() * items.length)];

/** Weighted random choice with per-activity cooldowns; never repeats the previous activity. */
export class ActivityScheduler {
  private readonly readyAt = new Map<string, number>();
  private last: string | null = null;

  constructor(private readonly activities: readonly Activity[], private readonly rng: Random = Math.random) {
    if (activities.length === 0) throw new Error('ActivityScheduler needs at least one activity');
  }

  next(now: number, allowed: (a: Activity) => boolean = () => true, weigh: (a: Activity) => number = () => 1): Activity {
    const usable = this.activities.filter((a) => allowed(a) && weigh(a) > 0);
    const pool = usable.length > 0 ? usable : this.activities.slice(0, 1);
    let ready = pool.filter((a) => a.id !== this.last && now >= (this.readyAt.get(a.id) ?? 0));
    if (ready.length === 0) {
      // Everything is cooling down: take whichever becomes ready first.
      ready = [pool.reduce((a, b) => ((this.readyAt.get(b.id) ?? 0) < (this.readyAt.get(a.id) ?? 0) ? b : a))];
    }
    let roll = this.rng() * ready.reduce((sum, a) => sum + a.weight * weigh(a), 0);
    const chosen = ready.find((a) => (roll -= a.weight * weigh(a)) < 0) ?? ready[ready.length - 1]!;
    this.last = chosen.id;
    return chosen;
  }

  /** The cooldown starts when an activity ends, so long ones are not immediately ready again. */
  finished(id: string, now: number): void {
    const activity = this.activities.find((a) => a.id === id);
    if (activity) this.readyAt.set(id, now + activity.cooldownMs);
  }
}

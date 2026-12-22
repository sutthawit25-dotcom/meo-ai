import type { CareView, Mood, UserAction } from '@shared/pet';
import { FOODS, favouriteOf, type FoodId } from '@shared/foods';
import type { CareState } from '@shared/settings';
import { closer, NEED_ACTIVITIES, type Activity } from './activities';
import { bondView, KindnessMeter, type Kindness } from './bond';

const MIN = 60_000;
const HOUR = 60 * MIN;
/** Time for a full bar to run empty while the cat is awake and on screen. */
const LASTS = { food: 7 * HOUR, energy: 6 * HOUR, fun: 5 * HOUR };
const FULL_SLEEP = 3 * MIN;
/** A longer gap means the computer or the app was off. */
const AWAY = 2 * MIN;
/** Nobody comes back to a miserable cat: time away never pulls a bar below this. */
const AWAY_FLOOR = 40;
const LOW = 25;
const REMIND_EVERY = 6 * MIN;

const clamp = (v: number): number => Math.min(100, Math.max(0, v));
const START = { food: 75, energy: 90, fun: 70, bond: 0 };
/** How gladly the cat comes to see its owner, by friendship level. */
const VISITS = [0, 0.5, 1, 1.6, 2.2];

export function elapse(c: CareState, now: number, asleep: boolean): CareState {
  const ms = now - c.at;
  if (ms <= 0) return { ...c, at: now }; // the clock was set back
  const away = ms > AWAY;
  const drain = (key: 'food' | 'fun'): number => {
    const next = c[key] - (ms / LASTS[key]) * 100;
    return clamp(away ? Math.max(next, Math.min(c[key], AWAY_FLOOR)) : asleep && key === 'fun' ? c[key] : next);
  };
  const rested = away ? (ms / HOUR) * 100 : asleep ? (ms / FULL_SLEEP) * 100 : (-ms / LASTS.energy) * 100;
  return { ...c, food: drain('food'), fun: drain('fun'), energy: clamp(c.energy + rested), at: now };
}

export function moodOf({ food, energy, fun }: Pick<CareState, 'food' | 'energy' | 'fun'>): Mood {
  if (food < LOW) return 'hungry';
  if (energy < LOW) return 'sleepy';
  if (fun < LOW) return 'bored';
  return food + energy + fun > 195 ? 'happy' : 'calm';
}

/** Hunger, energy and fun of every cat. Gentle on purpose: a neglected cat only asks, it never falls ill or leaves. */
export class PetCare {
  private readonly cats: Record<string, CareState>;
  private readonly kindness = new KindnessMeter();
  private remindAt = 0;
  private celebrate = false;

  constructor(saved: Record<string, CareState>, private id: string, now: number) {
    this.cats = { ...saved };
    this.select(id, now);
  }

  /** The other cats rest meanwhile and count as away. */
  select(id: string, now: number): void {
    this.id = id;
    this.celebrate = false;
    this.cats[id] = elapse(this.cats[id] ?? { ...START, at: now }, now, false);
    this.remindAt = now + MIN; // say hello before asking for anything
  }

  /** `frozen`: the owner paused the cat, so its needs wait too. */
  tick(now: number, asleep: boolean, frozen = false): void {
    const c = this.cats[this.id]!;
    if (frozen) this.cats[this.id] = { ...c, at: now };
    else if (Math.abs(now - c.at) >= 1000) this.cats[this.id] = elapse(c, now, asleep);
  }

  fed(food: FoodId, now: number): void {
    const best = food === favouriteOf(this.id);
    if (!this.full) this.closer('food', now);
    this.add({ food: FOODS[food].fill, fun: FOODS[food].fun + (best ? 12 : 0) });
  }

  did(action: UserAction, now: number): void {
    if (action === 'play' || action === 'pet') this.closer(action, now);
    if (action === 'play') this.add({ fun: 35, energy: -6 });
    else if (action === 'pet') this.add({ fun: 10 });
    else if (action === 'poke' || action === 'jump') this.add({ fun: 3 });
  }

  /** What the cat would like to do about its most pressing need, now and then. */
  need(now: number): Activity | null {
    if (this.celebrate) {
      this.celebrate = false;
      return closer(this.view().bond.label);
    }
    const mood = this.view().mood;
    if (mood === 'sleepy') return NEED_ACTIVITIES.sleepy; // helps itself
    if ((mood !== 'hungry' && mood !== 'bored') || now < this.remindAt) return null;
    this.remindAt = now + REMIND_EVERY;
    return NEED_ACTIVITIES[mood];
  }

  /** Tired cats run less and nap more; a cheerful one plays more. */
  weigh({ id }: Activity): number {
    const { energy, fun, bond } = this.cats[this.id]!;
    if (id === 'visit') return VISITS[bondView(bond).level]!;
    if (['zoomies', 'chase_bug', 'hop', 'yarn'].includes(id)) return energy < 45 ? 0.3 : fun > 70 ? 1.4 : 1;
    if (id === 'nap' || id === 'yawn') return energy < 45 ? 3 : energy > 85 ? 0.4 : 1;
    return 1;
  }

  get full(): boolean { return this.cats[this.id]!.food >= 90; }

  /** Rounded, so the overlay is not told about every fraction. */
  view(): CareView {
    const c = this.cats[this.id]!;
    const round = (v: number): number => Math.round(v / 5) * 5;
    return { food: round(c.food), energy: round(c.energy), fun: round(c.fun), mood: moodOf(c), bond: bondView(c.bond) };
  }

  dump(): Record<string, CareState> { return { ...this.cats }; }

  private closer(kind: Kindness, now: number): void {
    const c = this.cats[this.id]!;
    const bond = c.bond + this.kindness.earn(this.id, kind, now);
    if (bondView(bond).level > bondView(c.bond).level) this.celebrate = true;
    this.cats[this.id] = { ...c, bond };
  }

  private add(gain: Partial<Record<'food' | 'energy' | 'fun', number>>): void {
    const c = this.cats[this.id]!;
    this.cats[this.id] = { ...c, food: clamp(c.food + (gain.food ?? 0)), energy: clamp(c.energy + (gain.energy ?? 0)), fun: clamp(c.fun + (gain.fun ?? 0)) };
  }
}

import type { Facing, PetView, UserAction, Vec, Rect } from '@shared/pet';
import { Priority } from '@shared/pet';
import type { FoodId } from '@shared/foods';
import type { Species } from '@shared/character';
import { announce, AUTONOMOUS_ACTIVITIES, callTo, feed, inDogWords, USER_ACTIVITIES, type Activity, type Step } from './activities';
import { clampTo, pickTarget } from './roam';
import { ActivityScheduler, between, pick, type Random } from './scheduler';

export interface BrainWorld {
  /** Area the feet may roam from this position. */
  area(from: Vec): Rect;
  /** Movement speed in screen units per second for an animation. */
  speed(animation: string): number;
  canMove(): boolean;
  canSpeak(): boolean;
  species?: () => Species;
  /** Fills {name} in what the cat says. */
  name(): string;
  /** Where the owner's cursor is, for a cat that wants company. */
  owner?(): Vec | null;
  /** Something the cat needs now; asked for whenever it is free to choose. */
  need?(): Activity | null;
  /** Makes an activity more or less likely, e.g. when tired. */
  weigh?(activity: Activity): number;
}

interface Running { activity: Activity; index: number; endsAt: number; target: Vec | null }

const RAMP_S = 0.28; // time to reach full speed, and to slow down again
const MIN_PACE = 0.22;
const SET_OFF_MS = 130; // stands still while the overlay changes pose, so it never slides along sitting
const MAX_STEP_MS = 100; // after a stall, never teleport further than one long frame

/**
 * Decides what the cat does. Pure logic: no Electron, no network, no AI.
 * The caller owns the clock and calls tick(); the brain reports changes through onChange.
 */
export class PetBrain {
  private readonly scheduler: ActivityScheduler;
  private run: Running;
  private lastTick: number;
  private dragging = false;
  private heldUntil = -Infinity;
  private pace = 0;
  private setOffAt = 0;
  private origin: Vec = { x: 0, y: 0 };
  private current: PetView;

  constructor(
    private pos: Vec,
    private readonly world: BrainWorld,
    now: number,
    private readonly onChange: (view: PetView) => void = () => {},
    private readonly rng: Random = Math.random,
  ) {
    this.scheduler = new ActivityScheduler(AUTONOMOUS_ACTIVITIES, rng);
    this.lastTick = now;
    this.current = { state: 'IDLE', animation: 'idle', facing: 'right', fx: null, say: null, food: null, moving: false, paused: false, seq: 0 };
    this.run = this.begin(USER_ACTIVITIES.greet, now);
  }

  get view(): PetView { return this.current; }
  get position(): Vec { return { ...this.pos }; }
  /** Ground covered since the current walk began, measured in the whole units the window really moves by. */
  get travelled(): number {
    return Math.hypot(Math.round(this.pos.x) - Math.round(this.origin.x), Math.round(this.pos.y) - Math.round(this.origin.y));
  }
  get activityId(): string { return this.dragging ? 'user_drag' : this.run.activity.id; }

  /** Starts an activity unless something more important is running. */
  request(activity: Activity, now: number): boolean {
    if (this.dragging || this.current.paused || activity.priority > this.run.activity.priority) return false;
    this.scheduler.finished(this.run.activity.id, now);
    this.run = this.begin(activity, now);
    return true;
  }

  act(action: UserAction, now: number): boolean {
    if (action === 'poke') return this.request(this.rng() < 0.4 ? USER_ACTIVITIES.poke_surprised : USER_ACTIVITIES.poke_happy, now);
    if (action === 'pet' && this.run.activity.id === 'user_pet' && this.run.index === 0) {
      this.run.endsAt = now + 1600; // keep purring while the hand keeps moving
      return true;
    }
    return this.request(USER_ACTIVITIES[action], now);
  }

  feed(food: FoodId, favourite: boolean, full: boolean, now: number): boolean { return this.request(feed(food, favourite, full), now); }
  announce(text: string, asked: boolean, now: number): boolean { return this.request(announce(text, asked), now); }
  /** Reacts to being given a name. */
  named(now: number): boolean { return this.request(USER_ACTIVITIES.named, now); }
  greet(now: number): boolean { return this.request(USER_ACTIVITIES.greet, now); }

  call(to: Vec, now: number): boolean {
    return this.world.canMove() && this.request(callTo(to), now);
  }

  startDrag(): void {
    if (this.dragging) return;
    this.dragging = true;
    this.update({ state: 'DRAGGED', animation: 'dragged', fx: null, say: null, moving: true });
  }

  endDrag(now: number): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.lastTick = now;
    if (this.current.paused) this.freeze();
    else this.run = this.begin(USER_ACTIVITIES.dropped, now);
  }

  /** Used while dragging, on reset and when displays change. */
  moveTo(p: Vec): void { this.pos = { ...p }; }

  setPaused(paused: boolean, now: number): void {
    if (paused === this.current.paused) return;
    this.lastTick = now;
    this.current = { ...this.current, paused };
    if (this.dragging) return this.update({});
    if (paused) this.freeze();
    else this.run = this.begin(USER_ACTIVITIES.wake, now);
  }

  /**
   * The owner is reaching for the cat: it stops walking off for a while, but goes on breathing, looking and grooming.
   * `firm` also ends a walk the owner asked for, such as when the menu opens. Calling again extends it.
   */
  stay(ms: number, now: number, firm = false): void {
    this.heldUntil = Math.max(this.heldUntil, now + ms);
    if (firm || this.run.activity.priority > Priority.USER) this.interruptMove(now);
  }

  /** Free to walk again. */
  release(): void { this.heldUntil = -Infinity; }

  /** Drops the current walk, e.g. after the position was locked. */
  interruptMove(now: number): void {
    if (this.run.target) this.advance(now);
  }

  tick(now: number): void {
    const dt = Math.min(Math.max(now - this.lastTick, 0), MAX_STEP_MS);
    this.lastTick = now;
    if (this.current.paused || this.dragging) return;
    const { target } = this.run;
    if (!target) {
      if (now >= this.run.endsAt) this.advance(now);
      return;
    }
    if (now < this.setOffAt) return;
    const dx = target.x - this.pos.x;
    const dy = target.y - this.pos.y;
    const left = Math.hypot(dx, dy);
    const speed = this.world.speed(this.current.animation);
    // Ease in and out instead of starting and stopping dead.
    const braking = Math.max(MIN_PACE, Math.sqrt((2 * left) / (speed * RAMP_S)));
    this.pace = Math.min(1, braking, this.pace + dt / 1000 / RAMP_S);
    const travel = (speed * Math.max(MIN_PACE, this.pace) * dt) / 1000;
    if (left <= travel || left < 0.5) {
      this.pos = { ...target };
      this.advance(now);
    } else {
      this.pos = { x: this.pos.x + (dx / left) * travel, y: this.pos.y + (dy / left) * travel };
    }
  }

  private freeze(): void {
    this.update({ state: 'SITTING', animation: 'sit', fx: null, say: null, moving: false });
  }

  private begin(activity: Activity, now: number): Running {
    this.run = { activity, index: -1, endsAt: now, target: null };
    this.advance(now);
    return this.run;
  }

  private advance(now: number): void {
    const { activity } = this.run;
    for (let index = this.run.index + 1; index < activity.steps.length; index++) {
      if (this.enter(activity, index, activity.steps[index]!, now)) return;
    }
    this.scheduler.finished(activity.id, now);
    const next = this.world.need?.()
      ?? this.scheduler.next(now, (a) => this.possible(a, now), (a) => this.world.weigh?.(a) ?? 1);
    this.begin(next, now);
  }

  private possible(activity: Activity, now: number): boolean {
    if ((!this.world.canMove() || now < this.heldUntil) && activity.steps.some((s) => s.kind === 'move')) return false;
    return !activity.steps.some((s) => s.kind === 'move' && s.to === 'owner') || Boolean(this.world.owner?.());
  }

  /** Returns false when the step has nothing to do and should be skipped. */
  private enter(activity: Activity, index: number, step: Step, now: number): boolean {
    if (step.kind === 'anim') {
      this.run = { activity, index, endsAt: now + between(this.rng, step.ms), target: null };
      const words = step.say && this.world.canSpeak() ? pick(this.rng, step.say) : null;
      const say = words ? (this.world.species?.() === 'dog' ? inDogWords(words) : words).replaceAll('{name}', this.world.name()) : null;
      this.update({ state: step.state, animation: step.animation, fx: step.fx ?? null, say, food: step.food ?? null, moving: false });
      return true;
    }
    if (!this.world.canMove() || (now < this.heldUntil && activity.priority > Priority.USER)) return false;
    const area = this.world.area(this.pos);
    const to = step.to === 'owner' ? this.world.owner?.() : step.to;
    if (step.to === 'owner' && !to) return false;
    const target = to ? clampTo(to, area) : pickTarget(this.pos, area, step.distance, step.vertical ?? 0, this.rng);
    const dx = target.x - this.pos.x;
    const dy = target.y - this.pos.y;
    if (Math.hypot(dx, dy) < 12) return false;
    this.run = { activity, index, endsAt: Infinity, target };
    this.setOffAt = now + SET_OFF_MS;
    this.pace = 0;
    this.origin = { ...this.pos };
    const facing: Facing = Math.abs(dx) < 1 ? this.current.facing : dx < 0 ? 'left' : 'right';
    const vertical = Math.abs(dy) > Math.abs(dx) * 1.2;
    const animation = vertical ? (dy < 0 ? 'walk_up' : 'walk_down') : step.gait === 'run' ? 'run' : `walk_${facing}`;
    this.update({ state: step.state, animation, facing, fx: step.fx ?? null, say: null, moving: true });
    return true;
  }

  private update(patch: Partial<PetView>): void {
    this.current = { ...this.current, food: null, ...patch, seq: this.current.seq + 1 };
    this.onChange(this.current);
  }
}

export { Priority };

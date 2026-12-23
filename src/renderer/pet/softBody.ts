class Spring {
  velocity = 0;
  constructor(public value: number, private readonly stiffness: number, private readonly damping: number) {}
  step(target: number, dt: number): void {
    // Small fixed steps keep the spring stable after a slow frame.
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.velocity += (this.stiffness * (target - this.value) - this.damping * this.velocity) * h;
      this.value += this.velocity * h;
    }
  }
  settled(target: number): boolean { return Math.abs(this.value - target) < 0.002 && Math.abs(this.velocity) < 0.02; }
}

const DIP = 0.93;
const MAX_SWING = 0.42;

/** Springs that give the whole cat weight: squash and stretch, leaning into a run, swinging when carried. */
export class SoftBody {
  private readonly height = new Spring(1, 420, 36);
  private readonly tiltX = new Spring(0, 120, 17);
  private readonly pendulum = new Spring(0, 60, 5.5);
  private dipping = false;
  private targetLean = 0;
  private targetSwing = 0;
  private speed = 0;

  get stretch(): number { return Math.min(1.15, Math.max(0.8, this.height.value)); }
  get lean(): number { return this.tiltX.value; }
  get swing(): number { return this.pendulum.value; }

  get active(): boolean {
    return this.dipping || !this.height.settled(1) || !this.tiltX.settled(this.targetLean) || !this.pendulum.settled(this.targetSwing);
  }

  dip(): void { this.dipping = true; }
  release(): void { this.dipping = false; }
  /** Sudden change of height, e.g. when grabbed. */
  kick(amount: number): void { this.dipping = false; this.height.value += amount; }

  /** carrySpeed: horizontal speed in px/s while held, otherwise 0. */
  update(dt: number, lean: number, carrySpeed: number): void {
    this.targetLean = lean;
    this.speed += (carrySpeed - this.speed) * Math.min(1, dt * 14);
    this.targetSwing = Math.max(-MAX_SWING, Math.min(MAX_SWING, this.speed / 2200));
    this.height.step(this.dipping ? DIP : 1, dt);
    this.tiltX.step(lean, dt);
    this.pendulum.step(this.targetSwing, dt);
  }
}

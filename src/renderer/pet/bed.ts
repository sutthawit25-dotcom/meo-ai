const RISE_MS = 180;

/** The pillow comes and goes under a sleeping pet. One number moves both, so the pet never leaves its pillow. */
export class Bed {
  private level = 0;
  private wanted = false;

  get active(): boolean { return this.level !== (this.wanted ? 1 : 0); }
  /** 0 = away, 1 = all there. */
  get height(): number { return this.level * this.level * (3 - 2 * this.level); }

  /** dt in seconds. */
  update(dt: number, wanted: boolean): void {
    this.wanted = wanted;
    const step = (dt * 1000) / RISE_MS;
    this.level = wanted ? Math.min(1, this.level + step) : Math.max(0, this.level - step);
  }

  /** Picked up: nothing stays behind under the feet. */
  drop(): void { this.level = 0; this.wanted = false; }

  /** How far the pet is above the ground, in whole sprite pixels. */
  lift(full: number): number { return Math.round(full * this.height); }
}

import 'pixi.js/unsafe-eval'; // lets Pixi run under a CSP without eval
import { Application, Container, Graphics, Sprite } from 'pixi.js';
import { isHidden, viewOf, type CharacterBundle } from '@shared/character';
import type { OverlayLayout } from '@shared/ipc';
import type { PetView } from '@shared/pet';
import { AnimationPlayer, type FrameRef } from './animationPlayer';
import { Bed } from './bed';
import { CharacterSheets } from './characterSheets';
import { FxLayer } from './fxLayer';
import { SoftBody } from './softBody';

const HIT_RADIUS = 5;
/** A walking cat is harder to hit, so more of what surrounds it counts. */
const HIT_RADIUS_MOVING = 9;
/** It stays easy to hit for a moment after stopping: the hand is still on its way to where the cat was. */
const SETTLE_MS = 2000;
const MIN_SLEEP_MS = 12;
/** The graphics card may come back by itself after a reset, but not always. */
const LOST_MS = 2500;
const FX_FRAME_MS = 55;
const DIP_MS = 55;
const FOOD_TOP = 6; // rows of a food picture above the bowl, see tools/sprites/foods.py

/** Draws the cat. Renders at display rate only while something moves; otherwise sleeps until the next frame is due. */
export class PetStage {
  private readonly cat = new Container();
  private readonly body = new Container();
  private readonly sprite = new Sprite();
  private readonly outfit = { head: new Sprite(), neck: new Sprite() };
  private readonly worn = { head: '', neck: '' };
  private readonly pillow = new Sprite();
  private readonly bed = new Bed();
  private readonly food = new Sprite();
  private readonly shadow = new Graphics();
  private readonly fx: FxLayer;
  private readonly player: AnimationPlayer;
  private readonly soft = new SoftBody();
  private pending: { animation: string; at: number } | null = null;
  private lastFrameAt = 0;
  private stoppedAt = -Infinity;
  private lastX = 0;
  private travel = 0;
  private shown: FrameRef = { animation: 'idle', frame: 0 };
  private mirrored = false;
  private pixel = 1;
  private raf = 0;
  private timer = 0;

  private constructor(
    private readonly app: Application,
    private readonly bundle: CharacterBundle,
    private readonly sheets: CharacterSheets,
    private layout: OverlayLayout,
    private view: PetView,
    private readonly onMotionFrame: () => void,
    private readonly windowX: () => number,
  ) {
    this.fx = new FxLayer(sheets);
    this.player = new AnimationPlayer(bundle.manifest);
    this.sprite.pivot.set(bundle.manifest.origin.x, bundle.manifest.origin.y);
    this.body.addChild(this.sprite, this.food, this.outfit.neck, this.outfit.head);
    this.cat.addChild(this.shadow, this.pillow, this.body, this.fx.view);
    app.stage.addChild(this.cat);
    this.setLayout(layout);
    this.setView(view);
  }

  static async create(host: HTMLElement, bundle: CharacterBundle, layout: OverlayLayout, view: PetView, onMotionFrame: () => void, windowX: () => number, plain: boolean, onLost: () => void): Promise<PetStage> {
    const app = new Application();
    await app.init({
      resizeTo: window, backgroundAlpha: 0, antialias: false, preference: plain ? 'canvas' : 'webgl', powerPreference: 'low-power',
      resolution: window.devicePixelRatio, autoDensity: true, autoStart: false, sharedTicker: false,
    });
    host.appendChild(app.canvas);
    let lost = 0;
    app.canvas.addEventListener('webglcontextlost', () => { lost = window.setTimeout(onLost, LOST_MS); });
    app.canvas.addEventListener('webglcontextrestored', () => clearTimeout(lost));
    return new PetStage(app, bundle, await CharacterSheets.load(bundle), layout, view, onMotionFrame, windowX);
  }

  setLayout(layout: OverlayLayout): void {
    this.layout = layout;
    const dpr = window.devicePixelRatio;
    if (this.app.renderer.resolution !== dpr) this.app.renderer.resolution = dpr;
    this.app.resize();
    // One sprite pixel covers a whole number of physical pixels, so it stays sharp at 125% or 150% scaling.
    this.pixel = Math.max(1, Math.round(layout.scale * dpr)) / dpr;
    this.cat.scale.set(this.pixel);
    this.cat.position.set(layout.foot.x, layout.foot.y);
    this.wake();
  }

  /** Distance walked in screen units. */
  setTravel(distance: number): void { this.travel = distance; }

  setView(view: PetView): void {
    const now = performance.now();
    if (view.seq !== this.view.seq) this.travel = 0;
    if (this.view.moving && !view.moving) this.stoppedAt = now;
    this.view = view;
    if (view.animation === this.player.animation) {
      this.pending = null;
      this.player.play(view.animation, now);
    } else if (view.animation === 'dragged') {
      this.pending = null; // must feel instant under the hand
      this.player.play('dragged', now);
      this.bed.drop();
      this.soft.kick(-0.1);
    } else {
      // Dip first, swap the pose at the lowest point, then spring back up: no hard cut.
      this.pending = { animation: view.animation, at: now + DIP_MS };
      this.soft.dip();
    }
    this.fx.set(view.fx, now);
    this.wake();
  }

  get paused(): boolean { return this.view.paused; }

  /** Point in window CSS pixels -> which part of the cat is there. */
  hitTest(x: number, y: number): 'head' | 'body' | null {
    const { origin, animations } = this.bundle.manifest;
    const dx = (x - this.layout.foot.x) / this.pixel;
    const px = origin.x + (this.mirrored ? -dx : dx);
    const py = origin.y + (y - this.layout.foot.y) / this.pixel;
    const { animation, frame } = this.shown;
    // Lying on a pillow the pet is drawn higher, and the pillow itself counts as well.
    const bed = this.bedDef();
    const lift = bed ? this.bed.lift(bed.lift) : 0;
    const by = py + lift;
    const radius = this.view.moving || performance.now() - this.stoppedAt < SETTLE_MS ? HIT_RADIUS_MOVING : HIT_RADIUS;
    for (const slot of ['head', 'neck'] as const) {
      const { visible, pivot, position, scale } = this.outfit[slot];
      if (visible && this.sheets.worn(this.worn[slot], (px - origin.x - position.x) * scale.x + pivot.x, by - origin.y - position.y + pivot.y, radius)) return slot === 'head' ? 'head' : 'body';
    }
    // The middle always counts: the window already takes the mouse there, see coreArea().
    const core = Math.abs(dx) <= 13 && py <= origin.y && origin.y - py <= 40;
    if (!core && !this.sheets.solid(animation, frame, px, by, radius)) {
      return bed && lift > 0 && this.sheets.worn(bed.id, dx + bed.origin.x, py - origin.y + bed.origin.y, 1) ? 'body' : null;
    }
    const [, neckY] = animations[animation]!.anchors[frame]!.neck;
    return by < neckY ? 'head' : 'body';
  }

  destroy(): void {
    cancelAnimationFrame(this.raf);
    clearTimeout(this.timer);
    this.app.destroy({ removeView: true }, { children: true, texture: true });
  }

  private wake(): void {
    clearTimeout(this.timer);
    cancelAnimationFrame(this.raf);
    this.raf = requestAnimationFrame(this.loop);
  }

  private readonly requestFrame = (): void => { this.raf = requestAnimationFrame(this.loop); };

  private readonly loop = (now: number): void => {
    const dt = Math.min(50, Math.max(0, now - this.lastFrameAt)) / 1000;
    this.lastFrameAt = now;
    if (this.pending && now >= this.pending.at) {
      this.player.play(this.pending.animation, now);
      this.pending = null;
      this.soft.release();
    }
    this.moveBody(dt);
    this.player.travel = this.view.moving && this.view.state !== 'DRAGGED' ? this.travel / this.pixel : null;
    const next = this.player.sample(now);
    this.draw(next, now);
    if (this.view.moving && !this.view.paused) {
      this.onMotionFrame();
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    if (this.pending || this.soft.active || this.bed.active) {
      this.raf = requestAnimationFrame(this.loop);
      return;
    }
    // Effects step across whole sprite pixels, so a lower rate looks the same and costs far less.
    const nextAt = this.fx.active ? Math.min(next.nextAt, now + FX_FRAME_MS) : next.nextAt;
    if (Number.isFinite(nextAt)) this.timer = window.setTimeout(this.requestFrame, Math.max(MIN_SLEEP_MS, nextAt - now - 8));
  };

  private draw(ref: FrameRef, now: number): void {
    const { manifest } = this.bundle;
    const def = manifest.animations[ref.animation]!;
    this.shown = ref;
    this.sprite.texture = this.sheets.texture(ref.animation, ref.frame);
    const drawn = def.facing ?? manifest.facing;
    this.mirrored = drawn !== 'none' && drawn !== this.view.facing;

    const lift = this.drawBed();
    this.poseBody(lift);

    const anchors = def.anchors[ref.frame]!;
    this.drawFood(ref.animation);
    this.drawOutfit(ref.animation, anchors);
    this.drawShadow(ref, lift);
    const dir = this.view.facing === 'right' ? 1 : -1;
    this.fx.update(now, { x: (anchors.head[0] - manifest.origin.x) * (this.mirrored ? -1 : 1), y: anchors.head[1] - manifest.origin.y - lift }, dir);
    this.app.renderer.render(this.app.stage);
  }

  private moveBody(dt: number): void {
    const x = this.windowX();
    const velocity = dt > 0 ? (x - this.lastX) / dt : 0;
    this.lastX = x;
    const dir = this.view.facing === 'right' ? 1 : -1;
    const held = this.player.animation === 'dragged';
    const lean = held || !this.view.moving ? 0 : this.player.animation === 'run' ? 0.09 * dir : this.player.animation.startsWith('walk_') ? 0.025 * dir : 0;
    this.soft.update(dt, lean, held ? velocity : 0);
    this.bed.update(dt, this.view.animation === 'sleep' && this.bedDef() !== undefined);
  }

  /** Whole-body squash, lean and swing, on top of the drawn frames. */
  private poseBody(lift: number): void {
    const { stretch, lean, swing } = this.soft;
    const side = this.mirrored ? -1 : 1;
    this.body.scale.set(side * (1 - (stretch - 1) * 0.6), stretch);
    this.body.skew.x = -lean;
    this.body.rotation = 0;
    this.body.position.set(0, -lift);
    if (this.player.animation !== 'dragged' || swing === 0) return;
    // Swing around the point where the cursor holds the scruff.
    const { grab, origin } = this.bundle.manifest;
    const gx = (grab.x - origin.x) * side;
    const gy = grab.y - origin.y;
    const c = Math.cos(swing);
    const s = Math.sin(swing);
    this.body.skew.x = 0;
    this.body.rotation = swing;
    this.body.position.set(gx - (c * gx - s * gy), gy - (s * gx + c * gy));
  }

  private bedDef() { return this.bundle.accessories.find((a) => a.def.id === this.layout.bed && a.def.anchor === 'bed')?.def; }

  /** The pillow under a sleeping pet: a still picture, so no pose ever has to fit it. Returns how high the pet lies. */
  private drawBed(): number {
    const def = this.bedDef();
    this.pillow.visible = def !== undefined && this.bed.height > 0.15; // thinner than that it is only a line
    if (!def || !this.pillow.visible) return 0;
    this.pillow.texture = this.sheets.accessories.get(def.id)!;
    this.pillow.pivot.set(def.origin.x, def.origin.y);
    this.pillow.scale.y = this.bed.height;
    return this.bed.lift(def.lift);
  }

  /** Covers the kibble drawn in the bowl with what was actually served. */
  private drawFood(animation: string): void {
    const { food } = this.view;
    this.food.visible = animation === 'eating' && food !== null;
    if (!food || !this.food.visible) return;
    const { origin, bowl } = this.bundle.manifest;
    this.food.texture = this.sheets.foods.get(food)!;
    this.food.position.set(bowl.x - origin.x, bowl.y - FOOD_TOP - origin.y);
  }

  private drawOutfit(animation: string, anchors: { head: [number, number]; neck: [number, number] }): void {
    const { origin } = this.bundle.manifest;
    for (const [slot, id] of [['head', this.layout.hat], ['neck', this.layout.neck]] as const) {
      const sprite = this.outfit[slot];
      const def = this.bundle.accessories.find((a) => a.def.id === id && a.def.anchor === slot)?.def;
      sprite.visible = def !== undefined && !isHidden(def, animation);
      if (!def || !sprite.visible) continue;
      const [x, y] = anchors[slot];
      const view = viewOf(animation);
      const other = view && def.views[view];
      this.worn[slot] = other ? `${def.id}/${view}` : def.id;
      sprite.texture = this.sheets.accessories.get(this.worn[slot])!;
      const pivot = other ? other.origin : def.origin;
      sprite.pivot.set(pivot.x, pivot.y);
      // Side pictures look right; some sheets, such as walk_left, are drawn looking left.
      sprite.scale.x = other && this.bundle.manifest.animations[animation]!.facing === 'left' ? -1 : 1;
      sprite.position.set(x - origin.x, y - origin.y);
    }
  }

  private drawShadow({ animation, frame }: FrameRef, lift: number): void {
    this.shadow.visible = animation !== 'dragged';
    const half = lift > 0 ? 38 : Math.max(8, 24 - Math.round(this.sheets.lift(animation, frame) * 0.6));
    this.shadow.clear()
      .rect(-half + 4, -3, half * 2 - 8, 1).rect(-half, -2, half * 2, 2).rect(-half + 3, 0, half * 2 - 6, 1)
      .fill({ color: 0x2b2030, alpha: 0.22 });
  }
}

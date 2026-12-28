import { screen, type BrowserWindow, type Rectangle } from 'electron';
import { nounOf, type CharacterManifest } from '@shared/character';
import { IPC, type OverlayLayout, type UpdateNote } from '@shared/ipc';
import { favouriteOf, type FoodId } from '@shared/foods';
import type { PetView, UserAction, Vec } from '@shared/pet';
import { PetCare } from '@services/pet/care';
import { PetBrain } from '@services/pet/brain';
import { clampTo, contains, distanceTo, footArea } from '@services/pet/roam';
import { footFromGrab, groundSpeed, coreArea, noticeArea, windowGeometry } from '@services/pet/windowGeometry';
import { now } from './clock';
import type { SettingsStore } from './settingsStore';

const IDLE_TICK_MS = 100;
/** The cursor is looked at often while it is close to the cat, and seldom while it is far away. */
const CURSOR_NEAR_MS = 15;
const CURSOR_FAR_MS = 30;
const NEAR = 160;
/** Suspended, but someone is moving the mouse: the computer is clearly in use again. */
const WAKE_CHECK_MS = 1000;
/** How long the cat waits after the hand last moved beside it, and at most while its menu is open. */
const NOTICE_MS = 2000;
const MENU_MS = 15_000;
const CARE_SAVE_MS = 60_000;
const HOP_CHANCE = 0.12;

/** Connects the brain to a real window: position, displays, cursor and mouse pass-through. */
export class PetController {
  readonly brain: PetBrain;
  private readonly care: PetCare;
  private careSavedAt = now();
  private tickTimer: NodeJS.Timeout | null = null;
  private cursorTimer: NodeJS.Timeout | null = null;
  /** null: unknown, so the next request always reaches the window. */
  private interactive: boolean | null = false;
  private dragging = false;
  private suspended = false;
  /** Out of the way while something fills the screen. */
  private aside = false;
  private updateNote: UpdateNote | null = null;
  private wakeTimer: NodeJS.Timeout | null = null;
  private cursorInside = false;
  /** The cursor is on the middle of the cat, which needs no answer from the overlay. */
  private onCore = false;
  private cursor: Vec = { x: 0, y: 0 };
  private layoutKey = '';
  private boundsKey = '';

  constructor(private readonly win: BrowserWindow, private manifest: CharacterManifest, private readonly settings: SettingsStore, private readonly note: (text: string) => void = () => undefined) {
    const start = this.restorePosition();
    this.care = new PetCare(settings.get().care, manifest.id, now());
    this.brain = new PetBrain(start, {
      area: (from) => this.roamArea(from),
      speed: (animation) => groundSpeed(this.manifest, animation, this.settings.get().scale),
      canMove: () => !this.settings.get().locked,
      canSpeak: () => this.settings.get().speech,
      name: () => this.name(),
      species: () => this.manifest.species,
      owner: () => this.ownerNearby(),
      need: () => this.care.need(now()),
      weigh: (activity) => this.care.weigh(activity),
    }, now(), (view) => this.send(IPC.view, view));
    if (settings.get().paused) this.brain.setPaused(true, now());
    settings.onChange((next, prev) => {
      if (next.character === prev.character && next.names[next.character] !== prev.names[prev.character]) this.brain.named(now());
      if (next.locked && !prev.locked) this.brain.interruptMove(now());
      if (next.paused !== prev.paused) this.brain.setPaused(next.paused, now());
      if (next.scale !== prev.scale || next.roam !== prev.roam) this.keepOnScreen();
      if (next.clickThrough && !prev.clickThrough) this.setInteractive(false);
      this.applyWindow();
      if (next.visible !== prev.visible) this.applyVisibility();
    });
    for (const event of ['display-added', 'display-removed', 'display-metrics-changed'] as const) {
      screen.on(event as 'display-added', this.onDisplaysChanged);
    }
  }

  /** The cursor is over the pet's window. */
  get handNear(): boolean { return this.cursorInside; }
  /** For the diary. */
  get mouseState(): string { return `interactive ${String(this.interactive)} core ${this.onCore} dragging ${this.dragging}`; }

  get view(): PetView { return this.brain.view; }

  start(): void {
    this.applyWindow();
    this.updateTimers();
  }

  dispose(): void {
    this.stopTimers();
    if (this.wakeTimer) clearInterval(this.wakeTimer);
    for (const event of ['display-added', 'display-removed', 'display-metrics-changed'] as const) {
      screen.off(event as 'display-added', this.onDisplaysChanged);
    }
    this.savePosition();
    this.saveCare();
  }

  /** On screen right now: wanted by the owner, and nothing full screen in front. */
  get shown(): boolean { return this.settings.get().visible && !this.aside; }

  /** Hides or shows the window to match. */
  setAside(aside: boolean): void {
    if (aside === this.aside) return;
    this.aside = aside;
    if (aside) this.endDrag();
    this.applyVisibility();
  }

  applyVisibility(): void {
    if (this.win.isDestroyed()) return;
    if (this.shown) {
      this.boundsKey = '';
      this.interactive = null;
      this.onCore = this.cursorInside = false;
      this.applyWindow();
      this.setInteractive(false);
      this.win.showInactive();
      this.win.webContents.setBackgroundThrottling(false);
      this.note('shown');
    } else {
      // Hidden without this, Chromium does not notice that it was hidden and never shows its inner window again, the one that takes the mouse:
      // the cat is back and can be stroked, but Windows swallows every press.
      this.win.webContents.setBackgroundThrottling(true);
      this.win.hide();
      this.note('hidden');
    }
    this.updateTimers();
  }

  suspend(): void {
    this.suspended = true;
    this.endDrag();
    this.updateTimers();
    this.savePosition();
    // Windows does not always tell when the computer is unlocked. Without this the cat would stay frozen.
    if (this.wakeTimer) clearInterval(this.wakeTimer);
    let last = screen.getCursorScreenPoint();
    this.wakeTimer = setInterval(() => {
      const c = screen.getCursorScreenPoint();
      if (c.x !== last.x || c.y !== last.y) this.resume();
      last = c;
    }, WAKE_CHECK_MS);
  }

  resume(): void {
    if (this.wakeTimer) clearInterval(this.wakeTimer);
    this.wakeTimer = null;
    if (!this.suspended) return;
    this.suspended = false;
    this.boundsKey = '';
    this.interactive = null;
    this.cursorInside = this.onCore = false;
    this.keepOnScreen();
    this.updateTimers();
    this.onResume();
  }

  /** Set by the app: brings the window itself back in order. */
  onResume: () => void = () => undefined;

  /** The overlay should be alive and drawing right now. */
  get awake(): boolean { return this.shown && !this.suspended; }

  /** Driven by the overlay at display rate while moving, and by a slow timer otherwise. */
  tick = (): void => {
    if (this.win.isDestroyed() || this.suspended || !this.shown) return;
    if (this.dragging) this.followCursor();
    else {
      this.brain.tick(now());
      this.care.tick(now(), this.brain.view.state === 'SLEEPING', this.brain.view.paused);
      if (now() - this.careSavedAt > CARE_SAVE_MS) this.saveCare();
      if (this.brain.view.moving) this.send(IPC.travel, this.brain.travelled);
    }
    this.applyWindow();
  };

  layout(): OverlayLayout {
    const { scale, clickThrough, hat, neck, bed } = this.settings.get();
    const g = this.geometry();
    return { scale, foot: g.foot, ui: g.ui, clip: g.clip, clickThrough, name: this.name(), care: this.care.view(), hat, neck, bed, update: this.updateNote };
  }

  act(action: UserAction): void {
    const before = this.brain.activityId;
    if (!this.brain.act(action, now())) return;
    if (action === 'pet' && before === 'user_pet') return; // one long stroke counts once
    this.care.did(action, now());
    this.applyWindow();
  }

  feed(food: FoodId): void {
    if (!this.brain.feed(food, food === favouriteOf(this.manifest.id), this.care.full, now())) return;
    this.care.fed(food, now());
    this.saveCare();
    this.applyWindow();
  }

  noteUpdate(note: UpdateNote | null): void {
    this.updateNote = note;
    this.applyWindow();
  }

  /** Lets the cat pass on a message from the app. */
  announce(text: string, asked = false): void { this.brain.announce(text, asked, now()); }

  get noun(): string { return nounOf(this.manifest.species); }

  name(): string { return this.settings.get().names[this.manifest.id] ?? this.manifest.name; }

  /** Swaps the cat in place; the new one keeps the position and says hello. */
  setCharacter(manifest: CharacterManifest): void {
    this.endDrag();
    this.brain.release();
    this.setInteractive(false);
    this.manifest = manifest;
    this.care.select(manifest.id, now());
    this.keepOnScreen();
    this.brain.greet(now());
    this.send(IPC.character, null);
  }

  callToCursor(): void {
    const c = screen.getCursorScreenPoint();
    const area = this.areaOf(screen.getDisplayNearestPoint(c).workArea);
    const to = clampTo(c, area);
    if (contains(screen.getDisplayNearestPoint(this.brain.position).bounds, to)) this.brain.call(to, now());
    else {
      this.brain.moveTo(to);
      this.act('poke');
    }
    this.applyWindow();
  }

  /** The owner cannot find the cat: forget every reason to stay away and stand on the main screen. */
  rescue(): void {
    this.endDrag();
    this.resume();
    this.aside = false;
    this.settings.set({ visible: true, clickThrough: false });
    this.resetPosition();
    this.applyVisibility();
  }

  resetPosition(): void {
    const { workArea } = screen.getPrimaryDisplay();
    this.brain.interruptMove(now());
    this.brain.moveTo(this.defaultPosition(workArea));
    this.applyWindow();
    this.savePosition();
  }

  setInteractive(on: boolean): void {
    const value = (on || this.onCore) && !this.settings.get().clickThrough;
    if (value === this.interactive || this.win.isDestroyed()) return;
    this.interactive = value;
    // Never with `forward`: that puts MEO in the path of every mouse movement of the whole computer.
    this.win.setIgnoreMouseEvents(!value);
  }

  /** The quick menu opened or closed. It hangs above the cat, so the cat must not carry it away. */
  attend(on: boolean): void {
    if (on) this.brain.stay(MENU_MS, now(), true);
    else this.brain.release();
    this.applyWindow();
  }

  startDrag(): void {
    if (this.settings.get().clickThrough) return;
    this.dragging = true;
    this.brain.startDrag();
    this.tick();
  }

  endDrag(): void {
    if (!this.dragging) return;
    this.dragging = false;
    const p = this.brain.position;
    // Dropping is allowed anywhere on a display, not only inside the roaming band.
    this.brain.moveTo(clampTo(p, footArea(screen.getDisplayNearestPoint(p).workArea, this.sprite(), 'full')));
    this.brain.endDrag(now());
    this.applyWindow();
    this.savePosition();
  }

  savePosition(): void {
    const p = this.brain.position;
    this.settings.set({ position: { x: Math.round(p.x), y: Math.round(p.y) } });
  }

  private saveCare(): void {
    this.careSavedAt = now();
    this.settings.set({ care: this.care.dump() });
  }

  /** Beside the cursor, on the cat's own display only. */
  private ownerNearby(): Vec | null {
    const c = screen.getCursorScreenPoint();
    const here = screen.getDisplayNearestPoint(this.brain.position);
    if (screen.getDisplayNearestPoint(c).id !== here.id) return null;
    const side = this.brain.position.x < c.x ? -1 : 1; // stops short of the cursor instead of under it
    return { x: c.x + side * this.sprite().halfWidth, y: this.brain.position.y };
  }

  private sprite(): { halfWidth: number; height: number } {
    const { scale } = this.settings.get();
    return { halfWidth: (this.manifest.frame.width * scale) / 2, height: this.manifest.origin.y * scale };
  }

  private areaOf(workArea: Rectangle, roam = this.settings.get().roam) { return footArea(workArea, this.sprite(), roam); }

  private roamArea(from: Vec) {
    const here = screen.getDisplayNearestPoint(from);
    const others = this.settings.get().crossDisplays ? screen.getAllDisplays().filter((d) => d.id !== here.id) : [];
    if (others.length > 0 && Math.random() < HOP_CHANCE) {
      return this.areaOf(others[Math.floor(Math.random() * others.length)]!.workArea);
    }
    return this.areaOf(here.workArea);
  }

  private defaultPosition(workArea: Rectangle): Vec {
    const a = this.areaOf(workArea);
    return { x: a.x + a.width * 0.75, y: a.y + a.height };
  }

  private restorePosition(): Vec {
    const saved = this.settings.get().position;
    if (!saved) return this.defaultPosition(screen.getPrimaryDisplay().workArea);
    const { workArea } = screen.getDisplayNearestPoint(saved);
    // A monitor that is gone would leave the cat far away: go home instead.
    if (distanceTo(workArea, saved) > 200) return this.defaultPosition(screen.getPrimaryDisplay().workArea);
    return clampTo(saved, this.areaOf(workArea, 'full'));
  }

  private keepOnScreen(): void {
    const p = this.brain.position;
    this.brain.interruptMove(now());
    this.brain.moveTo(clampTo(p, this.areaOf(screen.getDisplayNearestPoint(p).workArea, 'full')));
    this.applyWindow();
  }

  private readonly onDisplaysChanged = (): void => {
    if (this.win.isDestroyed()) return;
    this.boundsKey = ''; // the system may have moved the window by itself
    this.keepOnScreen();
  };

  private followCursor(): void {
    const { scale } = this.settings.get();
    this.brain.moveTo(footFromGrab(this.manifest, scale, screen.getCursorScreenPoint(), this.brain.view.facing));
  }

  private geometry() {
    const p = this.brain.position;
    return windowGeometry(this.manifest, this.settings.get().scale, p, screen.getDisplayNearestPoint(p).workArea);
  }

  private applyWindow(): void {
    if (this.win.isDestroyed()) return;
    const p = this.brain.position;
    const g = this.geometry();
    // Always pass the full size: setPosition alone lets the window drift in size on scaled Windows displays.
    const bounds = { x: Math.round(p.x) - g.foot.x, y: Math.round(p.y) - g.foot.y, width: g.width, height: g.height };
    const boundsKey = Object.values(bounds).join();
    if (boundsKey !== this.boundsKey) {
      this.boundsKey = boundsKey;
      this.win.setBounds(bounds);
    }
    const layout = this.layout();
    const layoutKey = JSON.stringify(layout);
    if (layoutKey !== this.layoutKey) {
      this.layoutKey = layoutKey;
      this.send(IPC.layout, layout);
    }
  }

  /** The window lets the mouse through until the cursor is on the cat, so the cursor is followed from here. */
  private readonly pollCursor = (): void => {
    if (this.win.isDestroyed()) return;
    this.cursorTimer = setTimeout(this.pollCursor, this.lookAtCursor() ? CURSOR_NEAR_MS : CURSOR_FAR_MS);
  };

  /** Returns whether the cursor is anywhere near. */
  private lookAtCursor(): boolean {
    if (this.dragging || this.settings.get().clickThrough) return false;
    const c = screen.getCursorScreenPoint();
    const b = this.win.getBounds();
    const inside = contains(b, c);
    this.notice(c);
    if (inside && !this.cursorInside) this.interactive = null;
    // Decided right here: on a slow computer the overlay may be too busy drawing to answer before the click.
    const core = inside && contains(coreArea(this.manifest, this.settings.get().scale, this.brain.position), c);
    if (core !== this.onCore || (core && !this.interactive)) {
      this.onCore = core;
      if (core) this.setInteractive(true);
    }
    if (inside) this.send(IPC.cursor, { x: c.x - b.x, y: c.y - b.y });
    else if (this.cursorInside) {
      this.send(IPC.cursor, null);
      this.setInteractive(false);
    }
    this.cursorInside = inside;
    return contains({ x: b.x - NEAR, y: b.y - NEAR, width: b.width + NEAR * 2, height: b.height + NEAR * 2 }, c);
  }

  /** A hand moving towards a walking cat makes it stop, so it can be clicked. A resting cursor does not. */
  private notice(c: Vec): void {
    const still = c.x === this.cursor.x && c.y === this.cursor.y;
    this.cursor = c;
    if (still) return;
    const near = noticeArea(this.manifest, this.settings.get().scale, this.brain.position, this.brain.view);
    if (contains(near, c)) this.brain.stay(NOTICE_MS, now());
  }

  private updateTimers(): void {
    this.stopTimers();
    if (this.suspended || !this.shown) return;
    this.tickTimer = setInterval(this.tick, IDLE_TICK_MS);
    this.pollCursor();
  }

  private stopTimers(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.cursorTimer) clearTimeout(this.cursorTimer);
    this.tickTimer = this.cursorTimer = null;
  }

  private send(channel: string, payload: unknown): void {
    if (!this.win.isDestroyed() && !this.win.webContents.isDestroyed()) this.win.webContents.send(channel, payload);
  }
}

import { screen, type BrowserWindow, type Rectangle } from 'electron';
import type { CharacterManifest } from '@shared/character';
import { IPC, type OverlayLayout, type UpdateNote } from '@shared/ipc';
import { favouriteOf, type FoodId } from '@shared/foods';
import type { PetView, UserAction, Vec } from '@shared/pet';
import { PetCare } from '@services/pet/care';
import { PetBrain } from '@services/pet/brain';
import { clampTo, contains, distanceTo, footArea } from '@services/pet/roam';
import { footFromGrab, groundSpeed, noticeArea, windowGeometry } from '@services/pet/windowGeometry';
import type { SettingsStore } from './settingsStore';

const IDLE_TICK_MS = 100;
const CURSOR_POLL_MS = 40;
/** How long the cat waits after the hand last moved beside it, and at most while its menu is open. */
const NOTICE_MS = 2000;
const MENU_MS = 15_000;
const CARE_SAVE_MS = 60_000;
const HOP_CHANCE = 0.12;

/** Connects the brain to a real window: position, displays, cursor and mouse pass-through. */
export class PetController {
  readonly brain: PetBrain;
  private readonly care: PetCare;
  private careSavedAt = Date.now();
  private tickTimer: NodeJS.Timeout | null = null;
  private cursorTimer: NodeJS.Timeout | null = null;
  /** null: unknown, so the next request always reaches the window. */
  private interactive: boolean | null = false;
  private dragging = false;
  private suspended = false;
  /** Out of the way while something fills the screen. */
  private aside = false;
  private updateNote: UpdateNote | null = null;
  private cursorInside = false;
  private cursor: Vec = { x: 0, y: 0 };
  private layoutKey = '';
  private boundsKey = '';

  constructor(private readonly win: BrowserWindow, private manifest: CharacterManifest, private readonly settings: SettingsStore) {
    const start = this.restorePosition();
    this.care = new PetCare(settings.get().care, manifest.id, Date.now());
    this.brain = new PetBrain(start, {
      area: (from) => this.roamArea(from),
      speed: (animation) => groundSpeed(this.manifest, animation, this.settings.get().scale),
      canMove: () => !this.settings.get().locked,
      canSpeak: () => this.settings.get().speech,
      name: () => this.name(),
      owner: () => this.ownerNearby(),
      need: () => this.care.need(Date.now()),
      weigh: (activity) => this.care.weigh(activity),
    }, Date.now(), (view) => this.send(IPC.view, view));
    if (settings.get().paused) this.brain.setPaused(true, Date.now());
    settings.onChange((next, prev) => {
      if (next.character === prev.character && next.names[next.character] !== prev.names[prev.character]) this.brain.named(Date.now());
      if (next.locked && !prev.locked) this.brain.interruptMove(Date.now());
      if (next.paused !== prev.paused) this.brain.setPaused(next.paused, Date.now());
      if (next.scale !== prev.scale || next.roam !== prev.roam) this.keepOnScreen();
      if (next.clickThrough && !prev.clickThrough) this.setInteractive(false);
      this.applyWindow();
      if (next.visible !== prev.visible) this.applyVisibility();
    });
    for (const event of ['display-added', 'display-removed', 'display-metrics-changed'] as const) {
      screen.on(event as 'display-added', this.onDisplaysChanged);
    }
  }

  get view(): PetView { return this.brain.view; }

  start(): void {
    this.applyWindow();
    this.updateTimers();
  }

  dispose(): void {
    this.stopTimers();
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
      this.applyWindow();
      this.setInteractive(false);
      this.win.showInactive();
    } else this.win.hide();
    this.updateTimers();
  }

  suspend(): void { this.suspended = true; this.endDrag(); this.updateTimers(); this.savePosition(); }
  resume(): void { this.suspended = false; this.keepOnScreen(); this.updateTimers(); }

  /** Driven by the overlay at display rate while moving, and by a slow timer otherwise. */
  tick = (): void => {
    if (this.win.isDestroyed() || this.suspended || !this.shown) return;
    if (this.dragging) this.followCursor();
    else {
      this.brain.tick(Date.now());
      this.care.tick(Date.now(), this.brain.view.state === 'SLEEPING', this.brain.view.paused);
      if (Date.now() - this.careSavedAt > CARE_SAVE_MS) this.saveCare();
      if (this.brain.view.moving) this.send(IPC.travel, this.brain.travelled);
    }
    this.applyWindow();
  };

  layout(): OverlayLayout {
    const { scale, clickThrough, hat, neck } = this.settings.get();
    const g = this.geometry();
    return { scale, foot: g.foot, ui: g.ui, clip: g.clip, clickThrough, name: this.name(), care: this.care.view(), hat, neck, update: this.updateNote };
  }

  act(action: UserAction): void {
    const before = this.brain.activityId;
    if (!this.brain.act(action, Date.now())) return;
    if (action === 'pet' && before === 'user_pet') return; // one long stroke counts once
    this.care.did(action, Date.now());
    this.applyWindow();
  }

  feed(food: FoodId): void {
    if (!this.brain.feed(food, food === favouriteOf(this.manifest.id), this.care.full, Date.now())) return;
    this.care.fed(food, Date.now());
    this.saveCare();
    this.applyWindow();
  }

  noteUpdate(note: UpdateNote | null): void {
    this.updateNote = note;
    this.applyWindow();
  }

  /** Lets the cat pass on a message from the app. */
  announce(text: string, asked = false): void { this.brain.announce(text, asked, Date.now()); }

  name(): string { return this.settings.get().names[this.manifest.id] ?? this.manifest.name; }

  /** Swaps the cat in place; the new one keeps the position and says hello. */
  setCharacter(manifest: CharacterManifest): void {
    this.endDrag();
    this.brain.release();
    this.setInteractive(false);
    this.manifest = manifest;
    this.care.select(manifest.id, Date.now());
    this.keepOnScreen();
    this.brain.greet(Date.now());
    this.send(IPC.character, null);
  }

  callToCursor(): void {
    const c = screen.getCursorScreenPoint();
    const area = this.areaOf(screen.getDisplayNearestPoint(c).workArea);
    const to = clampTo(c, area);
    if (contains(screen.getDisplayNearestPoint(this.brain.position).bounds, to)) this.brain.call(to, Date.now());
    else {
      this.brain.moveTo(to);
      this.act('poke');
    }
    this.applyWindow();
  }

  /** The owner cannot find the cat: forget every reason to stay away and stand on the main screen. */
  rescue(): void {
    this.endDrag();
    this.suspended = this.aside = false;
    this.settings.set({ visible: true });
    this.resetPosition();
    this.applyVisibility();
  }

  resetPosition(): void {
    const { workArea } = screen.getPrimaryDisplay();
    this.brain.interruptMove(Date.now());
    this.brain.moveTo(this.defaultPosition(workArea));
    this.applyWindow();
    this.savePosition();
  }

  setInteractive(on: boolean): void {
    const value = on && !this.settings.get().clickThrough;
    if (value === this.interactive || this.win.isDestroyed()) return;
    this.interactive = value;
    this.win.setIgnoreMouseEvents(!value, { forward: true });
  }

  /** The quick menu opened or closed. It hangs above the cat, so the cat must not carry it away. */
  attend(on: boolean): void {
    if (on) this.brain.stay(MENU_MS, Date.now(), true);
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
    this.brain.endDrag(Date.now());
    this.applyWindow();
    this.savePosition();
  }

  savePosition(): void {
    const p = this.brain.position;
    this.settings.set({ position: { x: Math.round(p.x), y: Math.round(p.y) } });
  }

  private saveCare(): void {
    this.careSavedAt = Date.now();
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
    this.brain.interruptMove(Date.now());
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

  /**
   * Forwarded mouse events only arrive when the mouse itself moves. The cat also walks under a resting
   * cursor, and Linux forwards nothing, so the cursor is checked from here as well.
   */
  private readonly pollCursor = (): void => {
    if (this.win.isDestroyed() || this.dragging || this.settings.get().clickThrough) return;
    const c = screen.getCursorScreenPoint();
    const b = this.win.getBounds();
    const inside = contains(b, c);
    this.notice(c);
    if (inside && !this.cursorInside) this.interactive = null;
    if (inside) this.send(IPC.cursor, { x: c.x - b.x, y: c.y - b.y });
    else if (this.cursorInside) {
      this.send(IPC.cursor, null);
      this.setInteractive(false);
    }
    this.cursorInside = inside;
  };

  /** A hand moving towards a walking cat makes it stop, so it can be clicked. A resting cursor does not. */
  private notice(c: Vec): void {
    const still = c.x === this.cursor.x && c.y === this.cursor.y;
    this.cursor = c;
    if (still) return;
    const near = noticeArea(this.manifest, this.settings.get().scale, this.brain.position, this.brain.view);
    if (contains(near, c)) this.brain.stay(NOTICE_MS, Date.now());
  }

  private updateTimers(): void {
    this.stopTimers();
    if (this.suspended || !this.shown) return;
    this.tickTimer = setInterval(this.tick, IDLE_TICK_MS);
    this.cursorTimer = setInterval(this.pollCursor, CURSOR_POLL_MS);
  }

  private stopTimers(): void {
    if (this.tickTimer) clearInterval(this.tickTimer);
    if (this.cursorTimer) clearInterval(this.cursorTimer);
    this.tickTimer = this.cursorTimer = null;
  }

  private send(channel: string, payload: unknown): void {
    if (!this.win.isDestroyed() && !this.win.webContents.isDestroyed()) this.win.webContents.send(channel, payload);
  }
}

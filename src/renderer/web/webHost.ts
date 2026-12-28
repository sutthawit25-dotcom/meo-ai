import { accessorySchema, characterManifestSchema, type CharacterBundle, type CharacterInfo } from '@shared/character';
import { z } from 'zod';
import { FOOD_IDS, favouriteOf, foodFiles, type FoodId } from '@shared/foods';
import type { CareState } from '@shared/settings';
import { PetCare } from '@services/pet/care';
import type { MeoPetApi, OverlayLayout, Wear } from '@shared/ipc';
import type { PetView, Rect, UserAction, Vec } from '@shared/pet';
import { PetBrain } from '@services/pet/brain';
import { clampTo, contains, footArea } from '@services/pet/roam';
import { footFromGrab, groundSpeed, noticeArea, windowGeometry } from '@services/pet/windowGeometry';

async function json(url: string): Promise<unknown> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

export async function loadCharacterList(base: string): Promise<CharacterInfo[]> {
  const list = z.array(z.object({ id: z.string(), name: z.string(), icon: z.string() })).parse(await json(`${base}characters/index.json`));
  return list.map((c) => ({ ...c, icon: `${base}characters/${c.icon}` }));
}

export async function loadBundle(base: string, id: string): Promise<CharacterBundle> {
  const dir = `${base}characters/${id}/`;
  const manifest = characterManifestSchema.parse(await json(`${dir}manifest.json`));
  const files = [manifest.icon, ...Object.values(manifest.animations).map((a) => a.sheet), ...Object.values(manifest.fx).map((f) => f.file)];
  const ids = z.array(z.string()).parse(await json(`${base}accessories/index.json`));
  const accessories = await Promise.all(ids.map(async (id) => {
    const def = accessorySchema.parse(await json(`${base}accessories/${id}/accessory.json`));
    const url = (image: string): string => `${base}accessories/${id}/${image}`;
    return { def, image: url(def.image), views: Object.fromEntries(Object.entries(def.views).map(([view, { image }]) => [view, url(image)])) };
  }));
  const foods = Object.fromEntries(FOOD_IDS.map((food) => {
    const { bowl, icon } = foodFiles(food);
    return [food, { bowl: base + bowl, icon: base + icon }];
  })) as CharacterBundle['foods'];
  return { manifest, foods, images: Object.fromEntries(files.map((f) => [f, dir + f])), accessories };
}

/** Plays the part of Electron's main process: an iframe is the pet's window and the page is the desktop. */
export class WebHost {
  readonly api: MeoPetApi;
  private readonly brain: PetBrain;
  private readonly care: PetCare;
  private readonly views = new Set<(v: PetView) => void>();
  private readonly layouts = new Set<(l: OverlayLayout) => void>();
  private readonly cursors = new Set<(p: Vec | null) => void>();
  private readonly travels = new Set<(d: number) => void>();
  private readonly swaps = new Set<() => void>();
  private cursor: Vec = { x: -1, y: -1 };
  private dragging = false;
  private left = 0;
  private layoutKey = '';
  names: Record<string, string> = {};
  readonly outfit: Record<Wear['slot'], string | null> = { head: null, neck: null, bed: null };

  constructor(private readonly frame: HTMLIFrameElement, private bundle: CharacterBundle, private readonly characters: CharacterInfo[], private readonly onSelect: (id: string) => void, private readonly onAskName: () => void, private readonly onWear: (choice: Wear) => void, private readonly scale: number, private readonly ground: () => number, touch: boolean, care: Record<string, CareState>) {
    this.care = new PetCare(care, bundle.manifest.id, Date.now());
    const area = this.area('bottom');
    this.brain = new PetBrain({ x: area.x + area.width * 0.6, y: area.y + area.height }, {
      area: () => this.area('bottom'),
      speed: (a) => groundSpeed(this.bundle.manifest, a, scale),
      canMove: () => true,
      canSpeak: () => true,
      name: () => this.name(),
      species: () => this.bundle.manifest.species,
      owner: () => (this.cursor.x < 0 ? null : { x: this.cursor.x + (this.brain.position.x < this.cursor.x ? -48 : 48) * this.scale, y: this.brain.position.y }),
      need: () => this.care.need(Date.now()),
      weigh: (activity) => this.care.weigh(activity),
    }, performance.now(), (v) => this.views.forEach((fn) => fn(v)));

    const subscribe = <T>(set: Set<T>) => (fn: T) => { set.add(fn); return () => { set.delete(fn); }; };
    this.api = {
      init: () => Promise.resolve({ bundle: this.bundle, characters: this.characters, layout: this.layout(), view: this.brain.view }),
      onView: subscribe(this.views), onLayout: subscribe(this.layouts), onCursor: subscribe(this.cursors), onTravel: subscribe(this.travels),
      frame: () => this.tick(),
      setInteractive: (on) => { frame.style.pointerEvents = on || touch ? 'auto' : 'none'; },
      action: (a) => this.act(a),
      feed: (food) => this.feed(food),
      drag: (phase) => (phase === 'start' ? this.startDrag() : this.endDrag()),
      attend: (on) => { if (on) this.brain.stay(15_000, performance.now(), true); else this.brain.release(); this.place(); },
      resume: () => this.brain.setPaused(false, performance.now()),
      onCharacter: subscribe(this.swaps), selectCharacter: (id) => this.onSelect(id),
      askName: () => this.onAskName(),
      wear: (choice) => this.onWear(choice),
      openMenu: () => { document.querySelector<HTMLElement>('#call')?.focus(); },
      update: () => undefined, // the page is always the newest version
      trace: () => undefined,
      log: (m) => console.error('[pet]', m),
      windowX: () => this.left,
    };
    frame.style.pointerEvents = touch ? 'auto' : 'none';
    window.addEventListener('pointermove', (e) => this.trackCursor(e.clientX, e.clientY));
    window.addEventListener('resize', () => { this.brain.interruptMove(performance.now()); this.brain.moveTo(clampTo(this.brain.position, this.area('full'))); this.place(); });
    setInterval(() => this.poll(), 60);
    this.place();
  }

  /** The iframe swallows mouse events while it is interactive, so its own events are followed too. */
  watchFrame(): void {
    this.frame.contentWindow?.addEventListener('pointermove', (e) => {
      const b = this.frame.getBoundingClientRect();
      this.trackCursor(e.clientX + b.left, e.clientY + b.top);
    }, true);
  }

  careOfAll(): Record<string, CareState> { return this.care.dump(); }

  private act(action: UserAction): void {
    const before = this.brain.activityId;
    if (!this.brain.act(action, performance.now()) || (action === 'pet' && before === 'user_pet')) return;
    this.care.did(action, Date.now());
    this.place();
  }

  private feed(food: FoodId): void {
    if (!this.brain.feed(food, food === favouriteOf(this.bundle.manifest.id), this.care.full, performance.now())) return;
    this.care.fed(food, Date.now());
    this.place();
  }

  call(): void {
    const { x, y, width, height } = this.area('bottom');
    this.brain.call({ x: x + width / 2, y: y + height }, performance.now());
  }

  setCharacter(bundle: CharacterBundle): void {
    this.endDrag();
    this.brain.release();
    this.bundle = bundle;
    this.care.select(bundle.manifest.id, Date.now());
    this.brain.moveTo(clampTo(this.brain.position, this.area('full')));
    this.brain.greet(performance.now());
    this.place();
    this.swaps.forEach((fn) => fn());
  }

  private name(): string { return this.names[this.bundle.manifest.id] ?? this.bundle.manifest.name; }

  setName(name: string): void {
    const { [this.bundle.manifest.id]: _old, ...rest } = this.names;
    this.names = name ? { ...rest, [this.bundle.manifest.id]: name } : rest;
    this.place();
    this.brain.named(performance.now());
  }

  wear({ slot, id }: Wear): void { this.outfit[slot] = id; this.place(); }

  private trackCursor(x: number, y: number): void {
    this.cursor = { x, y };
    if (this.dragging) return this.tick();
    // A hand moving towards a walking cat makes it stop, so it can be clicked.
    if (contains(noticeArea(this.bundle.manifest, this.scale, this.brain.position, this.brain.view), this.cursor)) this.brain.stay(2000, performance.now());
  }

  private poll(): void {
    this.tick();
    if (this.dragging) return;
    const b = this.frame.getBoundingClientRect();
    if (contains(b, this.cursor)) this.cursors.forEach((fn) => fn({ x: this.cursor.x - b.left, y: this.cursor.y - b.top }));
    else this.api.setInteractive(false);
  }

  private tick(): void {
    if (this.dragging) this.brain.moveTo(footFromGrab(this.bundle.manifest, this.scale, this.cursor, this.brain.view.facing));
    else {
      this.brain.tick(performance.now());
      this.care.tick(Date.now(), this.brain.view.state === 'SLEEPING');
      if (this.brain.view.moving) this.travels.forEach((fn) => fn(this.brain.travelled));
    }
    this.place();
  }

  private startDrag(): void { this.dragging = true; this.brain.startDrag(); this.tick(); }
  private endDrag(): void {
    if (!this.dragging) return;
    this.dragging = false;
    this.brain.moveTo(clampTo(this.brain.position, this.area('full')));
    this.brain.endDrag(performance.now());
    this.place();
  }

  private desk(): Rect { return { x: 0, y: 0, width: document.documentElement.clientWidth, height: this.ground() }; }
  private area(roam: 'bottom' | 'full'): Rect {
    const { frame, origin } = this.bundle.manifest;
    const a = footArea(this.desk(), { halfWidth: (frame.width * this.scale) / 2, height: origin.y * this.scale }, roam);
    if (roam === 'full') return a;
    const height = Math.min(a.height, 70);
    return { ...a, y: a.y + a.height - height, height };
  }

  private geometry() { return windowGeometry(this.bundle.manifest, this.scale, this.brain.position, this.desk()); }
  private layout(): OverlayLayout {
    const g = this.geometry();
    return { scale: this.scale, foot: g.foot, ui: g.ui, clip: g.clip, clickThrough: false, name: this.name(), care: this.care.view(), hat: this.outfit.head, neck: this.outfit.neck, bed: this.outfit.bed, update: null };
  }

  private place(): void {
    const p = this.brain.position;
    const g = this.geometry();
    this.left = Math.round(p.x) - g.foot.x;
    const { style } = this.frame;
    style.width = `${g.width}px`;
    style.height = `${g.height}px`;
    style.transform = `translate(${this.left}px, ${Math.round(p.y) - g.foot.y}px)`;
    const layout = this.layout();
    const key = JSON.stringify(layout);
    if (key !== this.layoutKey) {
      this.layoutKey = key;
      this.layouts.forEach((fn) => fn(layout));
    }
  }
}

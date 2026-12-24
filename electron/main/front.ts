import type { BrowserWindow } from 'electron';
import type { Native } from './native';
import { keepOnTop } from './petWindow';
import { now } from './clock';

const EVERY_MS = 150;
/** Without the Windows module nobody can tell what is in front, so the cat simply steps forward this often. */
const BLIND_MS = 1500;
/** A window that cannot be passed (the Start menu), or a program that also insists on being first: no wrestling. */
const REST_MS = 2000;
const TUSSLE_MS = 3000;
const TUSSLES = 6;

/**
 * Keeps the cat in front of every ordinary program. Asking Windows for "always on top" once is not enough: other programs may ask for it too,
 * and on some computers a clicked window ends up in front although Windows still calls the cat topmost.
 */
export class FrontKeeper {
  private timer: NodeJS.Timeout | null = null;
  private restUntil = 0;
  private raises: number[] = [];
  private told = '';

  constructor(private readonly win: BrowserWindow, private readonly native: Native | null, private readonly wanted: () => boolean, private readonly note: (text: string) => void) {}

  start(): void {
    if (process.platform !== 'win32' || this.timer) return;
    this.timer = setInterval(this.look, this.native ? EVERY_MS : BLIND_MS);
  }

  dispose(): void { if (this.timer) clearInterval(this.timer); }

  private readonly look = (): void => {
    if (this.win.isDestroyed() || !this.wanted()) return;
    if (!this.native) return keepOnTop(this.win);
    const time = now();
    if (time < this.restUntil) return;
    const cover = this.native.raise();
    if (!cover) return;
    const what = `front: ${cover.className || 'no window'}${cover.coverOnTop ? ' (topmost)' : ''} was before the cat${cover.petWasOnTop ? '' : ', which had lost its place'}${cover.cleared ? '' : ', and stays there'}`;
    if (what !== this.told) this.note(what);
    this.told = what;
    this.raises = [...this.raises.filter((t) => time - t < TUSSLE_MS), time];
    if (cover.cleared && this.raises.length < TUSSLES) return;
    this.raises = [];
    this.restUntil = time + REST_MS;
  };
}

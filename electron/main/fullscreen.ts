import type { BrowserWindow } from 'electron';
import { looksFullscreen } from '@services/desktop/fullscreen';
import type { Native } from './native';

const EVERY_MS = 1000;
interface Events {
  /** A game, film or presentation started or stopped filling the screen the cat is on. */
  onFullscreen: (active: boolean) => void;
  /** The window was visible but could not take presses of the mouse; that has just been put right. */
  onDeaf: () => void;
  /** Windows took the cat out of the "always on top" group, so it is behind other windows now. */
  onSunk: () => void;
}

/** Watches what is in front of the cat. Windows only. */
export class DesktopWatcher {
  static readonly supported = process.platform === 'win32';
  private timer: NodeJS.Timeout | null = null;
  private hiding = false;
  private active = false;
  private agree = 0;

  constructor(private readonly win: BrowserWindow, private readonly native: Native | null, private readonly events: Events) {}

  start(): void {
    if (!DesktopWatcher.supported || this.timer) return;
    this.timer = setInterval(this.look, EVERY_MS);
  }

  /** Whether full screen programs matter at all. */
  hideInFullscreen(on: boolean): void {
    this.hiding = on;
    if (!on) this.report(false);
  }

  dispose(): void { if (this.timer) clearInterval(this.timer); }

  private readonly look = (): void => {
    if (this.win.isDestroyed()) return;
    const facts = this.native?.front() ?? null;
    if (facts && !facts.petOnTop) this.events.onSunk();
    if (this.native?.heal()) this.events.onDeaf();
    if (!this.hiding) return;
    const now = looksFullscreen(facts);
    // Two looks in a row must agree, so a passing splash screen does not make the cat blink.
    this.agree = now === this.active ? 0 : this.agree + 1;
    if (this.agree >= 2) this.report(now);
  };

  private report(active: boolean): void {
    this.agree = 0;
    if (active === this.active) return;
    this.active = active;
    this.events.onFullscreen(active);
  }
}

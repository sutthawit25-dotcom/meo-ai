import { createRequire } from 'node:module';
import type { BrowserWindow } from 'electron';
import { looksFullscreen, type ForegroundInfo } from '@services/desktop/fullscreen';

const EVERY_MS = 1000;
type Facts = ForegroundInfo & { petOnTop: boolean };
type Probe = () => Facts | null;

/** Reads a few facts about the window in front from Windows: its size, class and style. Never its title or contents. */
export function createProbe(file: string, petHandle: Buffer): Probe {
  const look = createRequire(import.meta.url)(file) as (pet: Buffer) => [...number[], string] | undefined;
  if (typeof look !== 'function') throw new Error('foreground.node does not fit this version of Electron');
  return () => {
    const facts = look(petHandle);
    if (!facts) return null;
    const [l, t, r, b, sl, st, sr, sb, same, style, maximised, onTop, className] = facts as [number, number, number, number, number, number, number, number, number, number, number, number, string];
    return {
      window: { left: l, top: t, right: r, bottom: b }, screen: { left: sl, top: st, right: sr, bottom: sb },
      sameScreen: same === 1, className, style, maximised: maximised === 1, petOnTop: onTop === 1,
    };
  };
}

interface Events {
  /** A game, film or presentation started or stopped filling the screen the cat is on. */
  onFullscreen: (active: boolean) => void;
  /** Windows took the cat out of the "always on top" group, so it is behind other windows now. */
  onSunk: () => void;
}

/** Watches what is in front of the cat. Windows only. */
export class DesktopWatcher {
  static readonly supported = process.platform === 'win32';
  private timer: NodeJS.Timeout | null = null;
  private probe: Probe | null = null;
  private hiding = false;
  private active = false;
  private agree = 0;

  constructor(private readonly win: BrowserWindow, private readonly module: string, private readonly events: Events) {}

  start(): void {
    if (!DesktopWatcher.supported || this.timer) return;
    try {
      this.probe = createProbe(this.module, this.win.getNativeWindowHandle());
    } catch (error) {
      console.error('[desktop] not available:', error);
    }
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
    const facts = this.probe?.() ?? null;
    if (facts && !facts.petOnTop) this.events.onSunk();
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

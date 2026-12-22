import { createRequire } from 'node:module';
import type { BrowserWindow } from 'electron';
import { looksFullscreen, type ForegroundInfo } from '@services/desktop/fullscreen';

const EVERY_MS = 1000;
type Probe = () => ForegroundInfo | null;

/** Reads a few facts about the window in front from Windows: its size, class and style. Never its title or contents. */
export function createProbe(file: string, petHandle: Buffer): Probe {
  const look = createRequire(import.meta.url)(file) as (pet: Buffer) => [...number[], string] | undefined;
  if (typeof look !== 'function') throw new Error('foreground.node does not fit this version of Electron');
  return () => {
    const facts = look(petHandle);
    if (!facts) return null;
    const [l, t, r, b, sl, st, sr, sb, same, style, maximised, className] = facts as [number, number, number, number, number, number, number, number, number, number, number, string];
    return { window: { left: l, top: t, right: r, bottom: b }, screen: { left: sl, top: st, right: sr, bottom: sb }, sameScreen: same === 1, className, style, maximised: maximised === 1 };
  };
}

/** Tells when a game, film or presentation fills the screen the cat is on. Windows only. */
export class FullscreenWatcher {
  static readonly supported = process.platform === 'win32';
  private timer: NodeJS.Timeout | null = null;
  private probe: Probe | null = null;
  private active = false;
  private agree = 0;

  constructor(private readonly win: BrowserWindow, private readonly module: string, private readonly onChange: (active: boolean) => void) {}

  setEnabled(on: boolean): void {
    if (!FullscreenWatcher.supported) return;
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (!on) return this.report(false);
    try {
      this.probe ??= createProbe(this.module, this.win.getNativeWindowHandle());
      this.timer ??= setInterval(this.look, EVERY_MS);
    } catch (error) {
      console.error('[fullscreen] not available:', error);
    }
  }

  dispose(): void { if (this.timer) clearInterval(this.timer); }

  private readonly look = (): void => {
    if (this.win.isDestroyed() || !this.probe) return;
    const now = looksFullscreen(this.probe());
    // Two looks in a row must agree, so a passing splash screen does not make the cat blink.
    this.agree = now === this.active ? 0 : this.agree + 1;
    if (this.agree >= 2) this.report(now);
  };

  private report(active: boolean): void {
    this.agree = 0;
    if (active === this.active) return;
    this.active = active;
    this.onChange(active);
  }
}

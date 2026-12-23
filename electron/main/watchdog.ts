import { screen, type BrowserWindow } from 'electron';

const EVERY_MS = 4000;
const ANSWER_MS = 3500;
/** This many silent rounds in a row mean the overlay hangs rather than being slow. */
const PATIENCE = 2;

/** Notices when the overlay no longer draws (a hang, or a graphics driver that stopped) and has it restarted. */
export class Watchdog {
  private readonly timer: NodeJS.Timeout;
  private silent = 0;
  private busy = false;
  private cursor = '';

  /** `watching`: whether the overlay is supposed to be drawing at all. */
  constructor(private readonly win: BrowserWindow, private readonly watching: () => boolean, private readonly restart: () => void) {
    this.timer = setInterval(() => void this.look(), EVERY_MS);
  }

  dispose(): void { clearInterval(this.timer); }

  private async look(): Promise<void> {
    if (this.busy || this.win.isDestroyed()) return;
    const c = screen.getCursorScreenPoint();
    const cursor = `${c.x},${c.y}`;
    // With the monitor off nothing is drawn, and nobody is there to miss it.
    const someone = cursor !== this.cursor;
    this.cursor = cursor;
    if (!this.watching() || !someone || this.win.webContents.isLoading()) return;
    this.busy = true;
    const answer = this.win.webContents.executeJavaScript('new Promise((r) => requestAnimationFrame(() => r(true)))').catch(() => false);
    const drew = await Promise.race([answer, new Promise<boolean>((r) => { setTimeout(() => r(false), ANSWER_MS); })]);
    this.busy = false;
    this.silent = drew || !this.watching() ? 0 : this.silent + 1;
    if (this.silent < PATIENCE) return;
    this.silent = 0;
    this.restart();
  }
}

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import electronUpdater from 'electron-updater';

export type UpdateState =
  | { kind: 'idle' | 'checking' | 'latest' | 'failed' }
  | { kind: 'available' | 'ready'; version: string }
  | { kind: 'downloading'; version: string; percent: number };

const FIRST_CHECK_MS = 60_000;
const EVERY_MS = 6 * 3_600_000;

/**
 * Looks for a newer release on GitHub. Nothing is downloaded or installed until the owner asks for it.
 * Files are checked against the SHA-512 in the release before they are opened.
 */
export class Updater {
  state: UpdateState = { kind: 'idle' };
  private quiet = false;
  private readonly timers: NodeJS.Timeout[] = [];

  constructor(private readonly allowed: () => boolean, private readonly onState: (state: UpdateState) => void) {
    if (!Updater.supported()) return;
    const { autoUpdater } = electronUpdater;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    if (!app.isPackaged) autoUpdater.forceDevUpdateConfig = true;
    autoUpdater.on('update-available', ({ version }) => this.set({ kind: 'available', version }));
    autoUpdater.on('update-not-available', () => this.set({ kind: 'latest' }));
    autoUpdater.on('download-progress', ({ percent }) => {
      const { state } = this;
      if (state.kind === 'downloading' && Math.floor(percent / 10) > Math.floor(state.percent / 10)) this.set({ ...state, percent: Math.round(percent) });
    });
    autoUpdater.on('update-downloaded', ({ version }) => this.set({ kind: 'ready', version }));
    autoUpdater.on('error', (error) => {
      console.warn('[update]', error.message);
      this.set({ kind: 'failed' });
    });
    this.timers.push(setTimeout(this.auto, FIRST_CHECK_MS), setInterval(this.auto, EVERY_MS));
  }

  /** Installed Windows app, or a developer who placed a dev-app-update.yml in the project. */
  static supported(): boolean {
    return app.isPackaged ? process.platform === 'win32' : existsSync(join(app.getAppPath(), 'dev-app-update.yml'));
  }

  /** `quiet`: nobody asked, so being offline is not worth a message. */
  async check(quiet = false): Promise<void> {
    this.quiet = quiet;
    if (!Updater.supported() || !['idle', 'latest', 'failed', 'available'].includes(this.state.kind)) return;
    this.set({ kind: 'checking' });
    // Failures arrive through the 'error' event as well.
    await electronUpdater.autoUpdater.checkForUpdates().catch(() => this.set({ kind: 'failed' }));
  }

  async download(): Promise<void> {
    if (this.state.kind !== 'available') return;
    this.set({ kind: 'downloading', version: this.state.version, percent: 0 });
    await electronUpdater.autoUpdater.downloadUpdate().catch(() => this.set({ kind: 'failed' }));
  }

  /** Closes MEO, installs into the same folder and opens it again. */
  install(): void {
    if (this.state.kind === 'ready') electronUpdater.autoUpdater.quitAndInstall(true, true);
  }

  dispose(): void { this.timers.forEach((t) => clearTimeout(t)); }

  private readonly auto = (): void => { if (this.allowed()) void this.check(true); };

  private set(next: UpdateState): void {
    const state: UpdateState = next.kind === 'failed' && this.quiet && this.state.kind === 'checking' ? { kind: 'idle' } : next;
    if (state.kind === this.state.kind && (state.kind === 'failed' || state.kind === 'idle')) return;
    if (next.kind === 'failed' && this.state.kind === 'idle') return; // the same failure, reported twice
    this.state = state;
    this.onState(state);
  }
}

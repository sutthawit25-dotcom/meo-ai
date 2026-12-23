import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { app } from 'electron';
import electronUpdater from 'electron-updater';
import type { UpdateNote } from '@shared/ipc';

export type UpdateState =
  | { kind: 'idle' | 'checking' | 'latest' | 'failed' }
  | { kind: 'available' | 'ready'; version: string }
  | { kind: 'downloading'; version: string; percent: number };

const FIRST_CHECK_MS = 15_000;
const EVERY_MS = 6 * 3_600_000;
/** Time to read what the cat says before the app closes itself. */
const GOODBYE_MS = 3000;

/**
 * Looks for a newer release on GitHub. Nothing is downloaded or installed until the owner asks for it;
 * asking once is enough for everything: check, download, install and reopen.
 * Files are checked against the SHA-512 in the release before they are opened.
 */
export class Updater {
  state: UpdateState = { kind: 'idle' };
  /** The owner pressed update: carry on to the end without asking again. */
  wanted = false;
  private quiet = false;
  private readonly timers: NodeJS.Timeout[] = [];

  constructor(private readonly allowed: () => boolean, private readonly onState: (state: UpdateState, wanted: boolean) => void) {
    if (!Updater.supported()) return;
    const { autoUpdater } = electronUpdater;
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = true;
    if (!app.isPackaged) autoUpdater.forceDevUpdateConfig = true;
    autoUpdater.on('update-available', ({ version }) => {
      this.set({ kind: 'available', version });
      if (this.wanted) void this.download();
    });
    autoUpdater.on('update-not-available', () => this.set({ kind: 'latest' }));
    autoUpdater.on('download-progress', ({ percent }) => {
      const { state } = this;
      if (state.kind === 'downloading' && Math.floor(percent / 5) > Math.floor(state.percent / 5)) this.set({ ...state, percent: Math.round(percent) });
    });
    autoUpdater.on('update-downloaded', ({ version }) => {
      this.set({ kind: 'ready', version });
      if (this.wanted) this.timers.push(setTimeout(() => this.install(), GOODBYE_MS));
    });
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

  /** What the button on the cat says, or null when there is nothing new. */
  get note(): UpdateNote | null {
    const { state } = this;
    switch (state.kind) {
      case 'available': return { label: `อัปเดตเป็น ${state.version}`, busy: false };
      case 'downloading': return { label: `กำลังโหลด ${state.percent}%`, busy: true };
      case 'ready': return this.wanted ? { label: 'กำลังติดตั้ง…', busy: true } : { label: `ติดตั้ง ${state.version}`, busy: false };
      case 'failed': return { label: 'ลองอัปเดตอีกครั้ง', busy: false };
      default: return null;
    }
  }

  /** One press does it all, from whatever point the last attempt reached. */
  async update(): Promise<void> {
    if (!Updater.supported()) return;
    this.wanted = true;
    this.quiet = false;
    if (this.state.kind === 'ready') this.install();
    else if (this.state.kind === 'available') await this.download();
    else await this.check();
  }

  dispose(): void { this.timers.forEach((t) => clearTimeout(t)); }

  /** `quiet`: nobody asked, so being offline is not worth a message. */
  private async check(quiet = false): Promise<void> {
    if (!Updater.supported() || !['idle', 'latest', 'failed', 'available'].includes(this.state.kind)) return;
    this.quiet = quiet;
    this.set({ kind: 'checking' });
    // Failures arrive through the 'error' event as well.
    await electronUpdater.autoUpdater.checkForUpdates().catch(() => this.set({ kind: 'failed' }));
  }

  private async download(): Promise<void> {
    if (this.state.kind !== 'available') return;
    this.set({ kind: 'downloading', version: this.state.version, percent: 0 });
    await electronUpdater.autoUpdater.downloadUpdate().catch(() => this.set({ kind: 'failed' }));
  }

  /** Closes MEO, installs into the same folder and opens it again. */
  private install(): void {
    if (this.state.kind === 'ready') electronUpdater.autoUpdater.quitAndInstall(true, true);
  }

  private readonly auto = (): void => { if (this.allowed()) void this.check(true); };

  private set(next: UpdateState): void {
    const state: UpdateState = next.kind === 'failed' && this.quiet && this.state.kind === 'checking' ? { kind: 'idle' } : next;
    if (state.kind === this.state.kind && (state.kind === 'failed' || state.kind === 'idle')) return;
    if (next.kind === 'failed' && this.state.kind === 'idle') return; // the same failure, reported twice
    const { wanted } = this;
    if (state.kind === 'latest' || state.kind === 'failed') this.wanted = false;
    this.state = state;
    this.onState(state, wanted);
  }
}

import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { parseSettings, type Settings } from '@shared/settings';

type Listener = (next: Settings, prev: Settings) => void;

/** Small JSON store. Writes are debounced and atomic (temp file + rename). */
export class SettingsStore {
  private data: Settings;
  private timer: NodeJS.Timeout | null = null;
  private readonly listeners = new Set<Listener>();

  constructor(private readonly file: string) {
    this.data = parseSettings(this.read());
  }

  get(): Settings { return this.data; }

  set(patch: Partial<Settings>): void {
    const prev = this.data;
    this.data = parseSettings({ ...prev, ...patch });
    this.timer ??= setTimeout(() => this.flush(), 400);
    for (const fn of this.listeners) fn(this.data, prev);
  }

  onChange(fn: Listener): void { this.listeners.add(fn); }

  flush(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    try {
      mkdirSync(dirname(this.file), { recursive: true });
      const tmp = `${this.file}.tmp`;
      writeFileSync(tmp, JSON.stringify(this.data, null, 2));
      renameSync(tmp, this.file);
    } catch (error) {
      console.error('[settings] could not save:', error);
    }
  }

  private read(): unknown {
    try {
      return JSON.parse(readFileSync(this.file, 'utf8'));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.warn('[settings] unreadable, using defaults:', error);
      return {};
    }
  }
}

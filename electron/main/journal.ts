import { appendFileSync, renameSync, statSync } from 'node:fs';
import { inspect } from 'node:util';

const MAX_BYTES = 400_000;
const MAX_PENDING = 2000;
const WRITE_MS = 1000;

/** A short diary next to the settings (meo.log), for finding out what went wrong on a computer we cannot see. Never leaves the computer. */
export class Journal {
  private pending: string[] = [];
  private timer: NodeJS.Timeout | null = null;
  private size = 0;

  constructor(private readonly file: string) {
    try { this.size = statSync(file).size; } catch { /* the first time */ }
  }

  note = (text: string): void => {
    if (this.pending.length < MAX_PENDING) this.pending.push(`${new Date().toISOString().slice(5, 23)} ${text}`);
    this.timer ??= setTimeout(this.flush, WRITE_MS);
  };

  flush = (): void => {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    if (this.pending.length === 0) return;
    const text = `${this.pending.join('\n')}\n`;
    this.pending = [];
    try {
      if (this.size > MAX_BYTES) {
        renameSync(this.file, `${this.file}.old`);
        this.size = 0;
      }
      appendFileSync(this.file, text);
      this.size += Buffer.byteLength(text);
    } catch { /* a full or read-only disk must not stop the cat */ }
  };

  /** Everything the program complains about ends up here as well. */
  followConsole(): void {
    for (const level of ['warn', 'error'] as const) {
      const print = console[level].bind(console);
      console[level] = (...parts: unknown[]) => {
        print(...parts);
        this.note(`${level}: ${parts.map((p) => (typeof p === 'string' ? p : inspect(p))).join(' ')}`);
      };
    }
  }
}

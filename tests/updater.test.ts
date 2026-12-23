import { EventEmitter } from 'node:events';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const fake = vi.hoisted(() => ({ current: null as unknown }));
vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => '.' } }));
vi.mock('node:fs', async (original) => ({ ...(await original<typeof import('node:fs')>()), existsSync: () => true }));
vi.mock('electron-updater', () => ({ default: { get autoUpdater() { return fake.current; } } }));
import { Updater } from '../electron/main/updater';

class Backend extends EventEmitter {
  checkForUpdates = vi.fn(async () => { this.emit('update-available', { version: '9.9.9' }); });
  downloadUpdate = vi.fn(async () => { this.emit('download-progress', { percent: 52 }); this.emit('update-downloaded', { version: '9.9.9' }); });
  quitAndInstall = vi.fn();
}

describe('one press updates everything', () => {
  let backend: Backend;
  let seen: string[];
  let updater: Updater;
  beforeEach(() => {
    vi.useFakeTimers();
    fake.current = backend = new Backend();
    seen = [];
    updater = new Updater(() => true, (s) => seen.push(s.kind));
  });

  it('checks, downloads, says goodbye, then installs and reopens', async () => {
    await updater.update();
    await vi.advanceTimersByTimeAsync(0);
    expect(seen).toEqual(['checking', 'available', 'downloading', 'downloading', 'ready']);
    expect(updater.note).toEqual({ label: 'กำลังติดตั้ง…', busy: true });
    expect(backend.quitAndInstall).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(4000);
    expect(backend.quitAndInstall).toHaveBeenCalledExactlyOnceWith(true, true);
  });

  it('only offers the update when the check was automatic', async () => {
    await vi.advanceTimersByTimeAsync(60_000);
    expect(updater.state).toEqual({ kind: 'available', version: '9.9.9' });
    expect(updater.note).toEqual({ label: 'อัปเดตเป็น 9.9.9', busy: false });
    expect(backend.downloadUpdate).not.toHaveBeenCalled();
    await updater.update();
    await vi.advanceTimersByTimeAsync(4000);
    expect(backend.quitAndInstall).toHaveBeenCalledOnce();
  });

  it('a failed download can be pressed again and does not restart by itself later', async () => {
    backend.downloadUpdate.mockRejectedValueOnce(new Error('offline'));
    await updater.update();
    await vi.advanceTimersByTimeAsync(0);
    expect(updater.state.kind).toBe('failed');
    expect(updater.wanted).toBe(false);
    await updater.update();
    await vi.advanceTimersByTimeAsync(4000);
    expect(backend.quitAndInstall).toHaveBeenCalledOnce();
  });
});

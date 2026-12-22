import { join } from 'node:path';
import { BrowserWindow, ipcMain } from 'electron';
import { z } from 'zod';
import { IPC, type NameInit } from '@shared/ipc';
import { loadPage } from './petWindow';

/**
 * A small ordinary window for typing a name. The pet itself never takes keyboard focus,
 * so text input (and the Thai keyboard) needs a window of its own.
 */
export class NameWindow {
  private win: BrowserWindow | null = null;

  constructor(private readonly current: () => NameInit, save: (name: string) => void) {
    const mine = (sender: unknown): boolean => this.win !== null && !this.win.isDestroyed() && sender === this.win.webContents;
    ipcMain.handle(IPC.nameInit, (event) => {
      if (!mine(event.sender)) throw new Error('untrusted sender');
      return this.current();
    });
    ipcMain.on(IPC.nameSave, (event, raw: unknown) => {
      if (!mine(event.sender)) return;
      const name = z.string().max(200).nullable().safeParse(raw);
      if (!name.success) return;
      if (name.data !== null) save(name.data);
      this.win?.close();
    });
  }

  open(): void {
    this.win?.close(); // always start from the cat that is on screen now
    const win = new BrowserWindow({
      width: 340, height: 210, useContentSize: true, show: false, title: 'ตั้งชื่อแมว', backgroundColor: '#fff6e6',
      resizable: false, maximizable: false, minimizable: false, fullscreenable: false, alwaysOnTop: true, autoHideMenuBar: true,
      webPreferences: { preload: join(import.meta.dirname, '../preload/index.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
    });
    this.win = win;
    win.removeMenu();
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    win.webContents.on('will-navigate', (event) => event.preventDefault());
    win.once('ready-to-show', () => win.show());
    win.on('closed', () => { if (this.win === win) this.win = null; });
    loadPage(win, 'name').catch((error: unknown) => console.error('[name]', error));
  }
}

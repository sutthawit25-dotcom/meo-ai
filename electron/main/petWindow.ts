import { join } from 'node:path';
import { BrowserWindow } from 'electron';

/**
 * Never Electron's default level: on Windows that one is tied to the taskbar, and whenever the taskbar itself is not on top
 * (after a full screen program, or with another taskbar program) the cat silently ends up behind every window.
 */
export function keepOnTop(win: BrowserWindow, on: boolean): void {
  if (on) win.setAlwaysOnTop(true, 'pop-up-menu');
  else win.setAlwaysOnTop(false);
}

/** Transparent, frameless, never focused, not in the taskbar, ignores the mouse until told otherwise. */
export function createPetWindow(alwaysOnTop: boolean): BrowserWindow {
  const win = new BrowserWindow({
    width: 240, height: 256, show: false,
    title: 'MEO',
    transparent: true, backgroundColor: '#00000000',
    frame: false, thickFrame: false, hasShadow: false, roundedCorners: false,
    resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    focusable: false, skipTaskbar: true,
    webPreferences: {
      preload: join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      backgroundThrottling: false,
      spellcheck: false, // would download dictionaries
    },
  });
  keepOnTop(win, alwaysOnTop);
  win.setIgnoreMouseEvents(true, { forward: true });
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => event.preventDefault());
  return win;
}

export async function loadPage(win: BrowserWindow, page: 'pet' | 'name'): Promise<void> {
  const devUrl = process.env['ELECTRON_RENDERER_URL'];
  if (devUrl) await win.loadURL(`${devUrl}/${page}/index.html`);
  else await win.loadFile(join(import.meta.dirname, `../renderer/${page}/index.html`));
}

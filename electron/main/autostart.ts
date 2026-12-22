import { app } from 'electron';

/** Same name as in build/installer.nsh, which removes the entry on uninstall. */
const NAME = 'MEO AI';
export const canAutostart = (): boolean => app.isPackaged && (process.platform === 'win32' || process.platform === 'darwin');

/** Adds MEO to the programs Windows opens at sign-in, or takes it out. */
export function setAutostart(on: boolean): void {
  if (!canAutostart()) return;
  try {
    // Left alone when it already matches: writing again would undo a choice made in Task Manager.
    if (app.getLoginItemSettings({ name: NAME } as Electron.LoginItemSettingsOptions).openAtLogin !== on) app.setLoginItemSettings({ openAtLogin: on, name: NAME });
  } catch (error) {
    console.error('[autostart]', error);
  }
}

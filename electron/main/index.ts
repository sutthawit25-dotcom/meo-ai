import { join } from 'node:path';
import { app, dialog, powerMonitor, session } from 'electron';
import { listCharacters, loadCharacter } from './characterLoader';
import { registerPetIpc } from './ipc';
import { PetController } from './petController';
import { createPetWindow, loadPetPage } from './petWindow';
import { SettingsStore } from './settingsStore';
import { PetTray } from './tray';

const assetsRoot = app.isPackaged ? join(process.resourcesPath, 'assets') : join(app.getAppPath(), 'assets');
const MAX_CRASH_RELOADS = 3;

async function main(): Promise<void> {
  const settings = new SettingsStore(join(app.getPath('userData'), 'settings.json'));
  const characters = listCharacters(assetsRoot);
  if (!characters.some((c) => c.id === settings.get().character)) settings.set({ character: characters[0]?.id ?? 'meo' });
  let bundle = loadCharacter(assetsRoot, settings.get().character);
  session.defaultSession.setSpellCheckerEnabled(false); // MEO makes no network requests
  const win = createPetWindow(settings.get().alwaysOnTop);
  const controller = new PetController(win, bundle.manifest, settings);
  const icon = join(assetsRoot, 'icons', process.platform === 'win32' ? 'icon.ico' : 'tray.png');
  const tray = new PetTray(icon, settings, controller, bundle.accessories, characters);
  registerPetIpc({ win, controller, bundle: () => bundle, characters, select: (character) => settings.set({ character }),
    wear: ({ slot, id }) => {
      if (id === null || bundle.accessories.some((a) => a.def.id === id && a.def.anchor === slot)) settings.set(slot === 'head' ? { hat: id } : { neck: id });
    }, openMenu: () => tray.popup() });

  settings.onChange((next, prev) => {
    if (next.character !== prev.character) {
      try {
        bundle = loadCharacter(assetsRoot, next.character);
        controller.setCharacter(bundle.manifest);
      } catch (error) {
        console.error('[character]', error);
        settings.set({ character: prev.character });
      }
    }
    if (next.visible !== prev.visible) {
      if (next.visible) win.showInactive();
      else win.hide();
    }
    if (next.alwaysOnTop !== prev.alwaysOnTop) win.setAlwaysOnTop(next.alwaysOnTop);
  });

  let crashes = 0;
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[overlay] renderer gone:', details.reason);
    if (details.reason !== 'clean-exit' && ++crashes <= MAX_CRASH_RELOADS) void loadPetPage(win);
  });

  powerMonitor.on('suspend', () => controller.suspend());
  powerMonitor.on('lock-screen', () => controller.suspend());
  powerMonitor.on('resume', () => controller.resume());
  powerMonitor.on('unlock-screen', () => controller.resume());

  app.on('second-instance', () => {
    settings.set({ visible: true });
    controller.callToCursor();
  });
  app.on('before-quit', () => {
    controller.dispose();
    settings.flush();
  });

  await loadPetPage(win);
  controller.start();
  if (settings.get().visible) win.showInactive();
}

app.commandLine.appendSwitch('disable-component-update'); // no background downloads
app.setAppUserModelId('ai.meo.desktopcat');
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(main).catch((error: unknown) => {
    console.error(error);
    dialog.showErrorBox('MEO AI เปิดไม่สำเร็จ', error instanceof Error ? error.message : String(error));
    app.exit(1);
  });
}

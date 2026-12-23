import { join } from 'node:path';
import { app, dialog, powerMonitor, session } from 'electron';
import { listCharacters, loadCharacter } from './characterLoader';
import { registerPetIpc } from './ipc';
import { PetController } from './petController';
import { cleanName } from '@shared/settings';
import { NameWindow } from './nameWindow';
import { createPetWindow, loadPage } from './petWindow';
import { SettingsStore } from './settingsStore';
import { PetTray } from './tray';
import { FullscreenWatcher } from './fullscreen';
import { setAutostart } from './autostart';
import { Updater } from './updater';

const assetsRoot = app.isPackaged ? join(process.resourcesPath, 'assets') : join(app.getAppPath(), 'assets');
const MAX_CRASH_RELOADS = 3;

async function main(): Promise<void> {
  const settings = new SettingsStore(join(app.getPath('userData'), 'settings.json'));
  const characters = listCharacters(assetsRoot);
  if (!characters.some((c) => c.id === settings.get().character)) settings.set({ character: characters[0]?.id ?? 'meo' });
  let bundle = loadCharacter(assetsRoot, settings.get().character);
  session.defaultSession.setSpellCheckerEnabled(false); // would download dictionaries
  const win = createPetWindow(settings.get().alwaysOnTop);
  const controller = new PetController(win, bundle.manifest, settings);
  const naming = new NameWindow(() => {
    const { character, names } = settings.get();
    const cat = characters.find((c) => c.id === character)!;
    return { breed: cat.name, name: names[character] ?? '', icon: cat.icon };
  }, (raw) => {
    const { character, names } = settings.get();
    const { [character]: _old, ...rest } = names;
    const name = cleanName(raw);
    settings.set({ names: name ? { ...rest, [character]: name } : rest });
  });
  const updater = new Updater(() => settings.get().checkUpdates, (state) => {
    tray.refresh();
    if (state.kind === 'available') controller.announce(`มีเวอร์ชัน ${state.version} แล้ว คลิกขวาที่ตัวฉันแล้วกด ⋮ นะ`);
    if (state.kind === 'ready') controller.announce('โหลดเสร็จแล้ว คลิกขวาแล้วกด ⋮ เพื่อติดตั้งนะ', true);
  });
  const icon = join(assetsRoot, 'icons', process.platform === 'win32' ? 'icon.ico' : 'tray.png');
  const tray = new PetTray(icon, settings, controller, () => naming.open(), updater);
  setAutostart(settings.get().startWithComputer);
  registerPetIpc({ win, controller, bundle: () => bundle, characters, select: (character) => settings.set({ character }),
    wear: ({ slot, id }) => {
      if (id === null || bundle.accessories.some((a) => a.def.id === id && a.def.anchor === slot)) settings.set(slot === 'head' ? { hat: id } : { neck: id });
    }, askName: () => naming.open(), resume: () => settings.set({ paused: false }), openMenu: () => tray.popup() });

  const fullscreen = new FullscreenWatcher(win, join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'native/foreground.node'), (active) => controller.setAside(active));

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
    if (next.startWithComputer !== prev.startWithComputer) setAutostart(next.startWithComputer);
    if (next.hideInFullscreen !== prev.hideInFullscreen) fullscreen.setEnabled(next.hideInFullscreen);
    if (next.alwaysOnTop !== prev.alwaysOnTop) win.setAlwaysOnTop(next.alwaysOnTop);
  });

  let crashes = 0;
  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[overlay] renderer gone:', details.reason);
    if (details.reason !== 'clean-exit' && ++crashes <= MAX_CRASH_RELOADS) void loadPage(win, 'pet');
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
    fullscreen.dispose();
    updater.dispose();
    controller.dispose();
    settings.flush();
  });

  await loadPage(win, 'pet');
  controller.start();
  controller.applyVisibility();
  fullscreen.setEnabled(settings.get().hideInFullscreen);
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

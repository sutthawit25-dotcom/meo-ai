import { join } from 'node:path';
import { app, dialog, powerMonitor, screen, session, type BrowserWindow } from 'electron';
import { listCharacters, loadCharacter } from './characterLoader';
import { registerPetIpc } from './ipc';
import { PetController } from './petController';
import { cleanName } from '@shared/settings';
import { NameWindow } from './nameWindow';
import { createPetWindow, keepOnTop, loadPage } from './petWindow';
import { SettingsStore } from './settingsStore';
import { PetTray } from './tray';
import { DesktopWatcher } from './fullscreen';
import { setAutostart } from './autostart';
import { Updater } from './updater';
import { Watchdog } from './watchdog';
import { Journal } from './journal';
import { Native } from './native';
import { followMouse } from './mouseDiary';

const assetsRoot = app.isPackaged ? join(process.resourcesPath, 'assets') : join(app.getAppPath(), 'assets');
const MAX_CRASH_RELOADS = 3;
/** After that many crashes in a row there is a pause before trying again, but never an end to trying. */
const CRASH_PAUSE_MS = 60_000;

/** Windows only; everything else works without it. */
function loadNative(win: BrowserWindow): Native | null {
  if (!DesktopWatcher.supported) return null;
  try {
    return new Native(join(app.isPackaged ? process.resourcesPath : app.getAppPath(), 'native/foreground.node'), win.getNativeWindowHandle());
  } catch (error) {
    console.error('[desktop] not available:', error);
    return null;
  }
}

async function main(settings: SettingsStore, journal: Journal): Promise<void> {
  const characters = listCharacters(assetsRoot);
  if (!characters.some((c) => c.id === settings.get().character)) settings.set({ character: characters[0]?.id ?? 'meo' });
  let bundle = loadCharacter(assetsRoot, settings.get().character);
  session.defaultSession.setSpellCheckerEnabled(false); // would download dictionaries
  const win = createPetWindow(settings.get().alwaysOnTop);
  const native = loadNative(win);
  const controller = new PetController(win, bundle.manifest, settings, journal.note);
  followMouse(win, native, controller, journal.note);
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
  let crashes = 0;
  const updater = new Updater(() => settings.get().checkUpdates, (state, wanted) => {
    tray.refresh();
    controller.noteUpdate(updater.note);
    if (state.kind === 'available' && !wanted) controller.announce(`มีเวอร์ชัน ${state.version} แล้ว คลิกขวาที่ตัวฉันแล้วกดอัปเดตได้เลย`);
    if (state.kind === 'downloading' && state.percent === 0) controller.announce('กำลังโหลดให้นะ เสร็จแล้วฉันจะเปิดใหม่เอง', true);
    if (state.kind === 'ready' && wanted) controller.announce('ขอไปเปลี่ยนชุดแป๊บนะ เดี๋ยวกลับมา', true);
    if (state.kind === 'latest' && wanted) controller.announce('ฉันเป็นเวอร์ชันล่าสุดแล้ว', true);
    if (state.kind === 'failed' && wanted) controller.announce('อัปเดตไม่สำเร็จ ลองกดอีกทีนะ', true);
  });
  /** Brings the cat back whatever went wrong: hidden, off screen, behind other windows, or no longer drawn. */
  const rescue = (): void => {
    crashes = 0;
    controller.rescue();
    keepOnTop(win, settings.get().alwaysOnTop);
    win.moveTop();
    void loadPage(win, 'pet').catch((error: unknown) => console.error('[overlay]', error));
  };
  const icon = join(assetsRoot, 'icons', process.platform === 'win32' ? 'icon.ico' : 'tray.png');
  const tray = new PetTray(icon, settings, controller, () => naming.open(), updater, rescue);
  setAutostart(settings.get().startWithComputer);
  registerPetIpc({ win, controller, bundle: () => bundle, characters, select: (character) => settings.set({ character }),
    wear: ({ slot, id }) => {
      if (id === null || bundle.accessories.some((a) => a.def.id === id && a.def.anchor === slot)) settings.set(slot === 'head' ? { hat: id } : { neck: id });
    }, askName: () => naming.open(), resume: () => settings.set({ paused: false }), update: () => void updater.update(), openMenu: () => tray.popup(), trace: (what) => journal.note(`page: ${what}`) });

  const desktop = new DesktopWatcher(win, native, {
    onFullscreen: (active) => controller.setAside(active),
    onDeaf: () => journal.note('the inner window was hidden, shown again'),
    onSunk: () => { if (settings.get().alwaysOnTop) keepOnTop(win, true); },
  });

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
    if (next.hideInFullscreen !== prev.hideInFullscreen) desktop.hideInFullscreen(next.hideInFullscreen);
    if (next.alwaysOnTop !== prev.alwaysOnTop) keepOnTop(win, next.alwaysOnTop);
    if (next.softwareDrawing !== prev.softwareDrawing) {
      app.relaunch(); // can only be chosen before the first window
      app.quit();
    }
  });

  win.webContents.on('render-process-gone', (_event, details) => {
    console.error('[overlay] renderer gone:', details.reason);
    if (details.reason === 'clean-exit') return;
    const reload = (): void => { if (!win.isDestroyed()) void loadPage(win, 'pet').catch((error: unknown) => console.error('[overlay]', error)); };
    if (++crashes <= MAX_CRASH_RELOADS) reload();
    else setTimeout(() => { crashes = 0; reload(); }, CRASH_PAUSE_MS);
  });

  const watchdog = new Watchdog(win, () => controller.awake, () => {
    console.error('[overlay] stopped drawing, starting it again');
    win.webContents.forcefullyCrashRenderer(); // a hanging page cannot simply be reloaded; see render-process-gone
  });
  controller.onResume = () => {
    keepOnTop(win, settings.get().alwaysOnTop);
    win.webContents.invalidate();
  };

  powerMonitor.on('suspend', () => controller.suspend());
  powerMonitor.on('lock-screen', () => controller.suspend());
  powerMonitor.on('resume', () => controller.resume());
  powerMonitor.on('unlock-screen', () => controller.resume());

  app.on('second-instance', () => {
    rescue(); // opened again because it was nowhere to be seen
  });
  app.on('before-quit', () => {
    watchdog.dispose();
    desktop.dispose();
    updater.dispose();
    controller.dispose();
    settings.flush();
    journal.flush();
  });

  journal.note(`start ${app.getVersion()} windows ${process.getSystemVersion()} displays ${JSON.stringify(screen.getAllDisplays().map((d) => ({ ...d.bounds, scale: d.scaleFactor })))}`);
  for (const event of ['suspend', 'resume', 'lock-screen', 'unlock-screen'] as const) powerMonitor.on(event as 'suspend', () => journal.note(event));
  await loadPage(win, 'pet');
  controller.start();
  controller.applyVisibility();
  desktop.start();
  desktop.hideInFullscreen(settings.get().hideInFullscreen);
}

app.commandLine.appendSwitch('disable-component-update'); // no background downloads
// Windows may report the little see-through window as covered, and Chromium then stops drawing it.
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.setAppUserModelId('ai.meo.desktopcat');
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  const journal = new Journal(join(app.getPath('userData'), 'meo.log'));
  journal.followConsole();
  const settings = new SettingsStore(join(app.getPath('userData'), 'settings.json'));
  if (settings.get().softwareDrawing) app.disableHardwareAcceleration();
  app.on('window-all-closed', () => app.quit());
  app.whenReady().then(() => main(settings, journal)).catch((error: unknown) => {
    console.error(error);
    dialog.showErrorBox('MEO AI เปิดไม่สำเร็จ', error instanceof Error ? error.message : String(error));
    app.exit(1);
  });
}

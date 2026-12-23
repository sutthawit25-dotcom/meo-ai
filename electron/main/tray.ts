import { app, Menu, nativeImage, Tray, type MenuItemConstructorOptions } from 'electron';
import { PET_SCALES, type Settings } from '@shared/settings';
import { favouriteOf, FOOD_IDS, FOODS } from '@shared/foods';
import { DesktopWatcher } from './fullscreen';
import { canAutostart } from './autostart';
import { Updater } from './updater';
import type { PetController } from './petController';
import type { SettingsStore } from './settingsStore';

type BooleanKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

export class PetTray {
  private readonly tray: Tray;

  constructor(icon: string, private readonly settings: SettingsStore, private readonly controller: PetController, private readonly askName: () => void, private readonly updater: Updater, private readonly rescue: () => void) {
    this.tray = new Tray(nativeImage.createFromPath(icon));
    this.tray.setToolTip('MEO AI – Your Little Desktop Cat');
    // Whoever goes looking for the cat here cannot see it: always bring it back, never hide it.
    this.tray.on('double-click', rescue);
    settings.onChange((next, prev) => {
      const { position: _a, care: _c, ...n } = next;
      const { position: _b, care: _d, ...p } = prev;
      if (JSON.stringify(n) !== JSON.stringify(p)) this.refresh();
    });
    this.refresh();
  }

  popup(): void { this.menu().popup(); }
  refresh(): void { this.tray.setContextMenu(this.menu()); }

  /** At the top of the menu, only while there is something to do. */
  private updateItems(): MenuItemConstructorOptions[] {
    const { updater } = this;
    const { state } = updater;
    const item = (label: string, click?: () => void): MenuItemConstructorOptions[] => [{ label, enabled: click !== undefined, ...(click ? { click } : {}) }, { type: 'separator' }];
    switch (state.kind) {
      case 'available': return item(`อัปเดตเป็นเวอร์ชัน ${state.version} (กดครั้งเดียว ที่เหลือทำเอง)`, () => void updater.update());
      case 'downloading': return item(`กำลังโหลดเวอร์ชัน ${state.version}… ${state.percent}%`);
      case 'ready': return updater.wanted ? item('กำลังติดตั้ง…') : item(`ติดตั้ง ${state.version} แล้วเปิดใหม่`, () => void updater.update());
      case 'failed': return item('อัปเดตไม่สำเร็จ ลองอีกครั้ง', () => void updater.update());
      default: return [];
    }
  }

  private checkItem(): MenuItemConstructorOptions {
    const { kind } = this.updater.state;
    if (kind === 'checking') return { label: 'กำลังเช็กอัปเดต…', enabled: false };
    return { label: kind === 'latest' ? `เวอร์ชัน ${app.getVersion()} ใหม่ล่าสุดแล้ว (เช็กอีกครั้ง)` : 'อัปเดตตอนนี้', click: () => void this.updater.update() };
  }

  private menu(): Menu {
    const s = this.settings.get();
    const set = (patch: Partial<Settings>) => () => this.settings.set(patch);
    const toggle = (label: string, key: BooleanKey): MenuItemConstructorOptions => ({ label, type: 'checkbox', checked: s[key], click: set({ [key]: !s[key] }) });
    const can = s.visible && !s.paused;
    const pet = this.controller.noun;
    const settings: MenuItemConstructorOptions[] = [
      { label: `ขนาด${pet}`, submenu: PET_SCALES.map((v) => ({ label: `${v}x`, type: 'radio' as const, checked: s.scale === v, click: set({ scale: v }) })) },
      { label: 'พื้นที่เดิน', submenu: [
        { label: 'ด้านล่างของจอ', type: 'radio', checked: s.roam === 'bottom', click: set({ roam: 'bottom' }) },
        { label: 'ทั้งจอ', type: 'radio', checked: s.roam === 'full', click: set({ roam: 'full' }) },
      ] },
      toggle('เดินข้ามจอได้', 'crossDisplays'),
      toggle('ล็อกตำแหน่ง', 'locked'),
      { label: 'กลับตำแหน่งเริ่มต้น', click: () => this.controller.resetPosition() },
      { type: 'separator' },
      toggle('อยู่บนสุดเสมอ', 'alwaysOnTop'),
      ...(DesktopWatcher.supported ? [toggle('ซ่อนเองตอนเต็มจอ', 'hideInFullscreen')] : []),
      toggle(`โหมดไม่ใช้การ์ดจอ (เมื่อไม่เห็น${pet})`, 'softwareDrawing'),
      toggle(`คลิกทะลุตัว${pet}`, 'clickThrough'),
      toggle(`ให้${pet}พูดได้`, 'speech'),
      ...(canAutostart() ? [toggle('เปิดเองเมื่อเปิดคอม', 'startWithComputer')] : []),
      ...(Updater.supported() ? [{ type: 'separator' } as const, toggle('เช็กอัปเดตให้อัตโนมัติ', 'checkUpdates'), this.checkItem()] : []),
    ];
    return Menu.buildFromTemplate([
      ...this.updateItems(),
      { label: `${s.visible ? 'ซ่อน' : 'แสดง'}${pet}`, click: set({ visible: !s.visible }) },
      { label: `หา${pet}ไม่เจอ? เรียกกลับมา`, click: this.rescue },
      { label: s.paused ? `ให้${pet}เล่นต่อ` : `พัก${pet}ไว้ก่อน`, click: set({ paused: !s.paused }) },
      { label: 'เรียกมาหาเมาส์', enabled: can && !s.locked, click: () => this.controller.callToCursor() },
      { type: 'separator' },
      { label: `เล่นกับ${pet}`, enabled: can, submenu: [
        { label: 'ลูบหัว', click: () => this.controller.act('pet') },
        { label: 'ให้อาหาร', submenu: FOOD_IDS.map((id) => ({ label: id === favouriteOf(s.character) ? `${FOODS[id].name} ♥` : FOODS[id].name, click: () => this.controller.feed(id) })) },
        { label: pet === 'หมา' ? 'เล่นลูกบอล' : 'เล่นไหมพรม', click: () => this.controller.act('play') },
        { label: 'กระโดด', click: () => this.controller.act('jump') },
        { label: 'ให้นอน', click: () => this.controller.act('sleep') },
        { label: 'ปลุก', click: () => this.controller.act('wake') },
      ] },
      { label: `ตั้งชื่อ${pet} (${this.controller.name()})…`, click: () => this.askName() },
      { label: 'ตั้งค่า', submenu: settings },
      { type: 'separator' },
      { label: 'ออกจาก MEO AI', click: () => app.quit() },
    ]);
  }
}

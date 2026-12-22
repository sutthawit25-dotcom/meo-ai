import { app, Menu, nativeImage, Tray, type MenuItemConstructorOptions } from 'electron';
import type { CharacterBundle, CharacterInfo } from '@shared/character';
import { PET_SCALES, type Settings } from '@shared/settings';
import { favouriteOf, FOOD_IDS, FOODS } from '@shared/foods';
import { canAutostart } from './autostart';
import { Updater } from './updater';
import type { PetController } from './petController';
import type { SettingsStore } from './settingsStore';

type BooleanKey = { [K in keyof Settings]: Settings[K] extends boolean ? K : never }[keyof Settings];

export class PetTray {
  private readonly tray: Tray;

  constructor(icon: string, private readonly settings: SettingsStore, private readonly controller: PetController, private readonly accessories: CharacterBundle['accessories'], private readonly characters: CharacterInfo[], private readonly askName: () => void, private readonly updater: Updater) {
    this.tray = new Tray(nativeImage.createFromPath(icon));
    this.tray.setToolTip('MEO AI – Your Little Desktop Cat');
    this.tray.on('double-click', () => settings.set({ visible: !settings.get().visible }));
    settings.onChange((next, prev) => {
      const { position: _a, care: _c, ...n } = next;
      const { position: _b, care: _d, ...p } = prev;
      if (JSON.stringify(n) !== JSON.stringify(p)) this.refresh();
    });
    this.refresh();
  }

  popup(): void { this.menu().popup(); }
  refresh(): void { this.tray.setContextMenu(this.menu()); }

  private updateItems(): MenuItemConstructorOptions[] {
    if (!Updater.supported()) return [];
    const { updater } = this;
    const { state } = updater;
    const item = (label: string, click?: () => void): MenuItemConstructorOptions[] => [{ label, enabled: click !== undefined, ...(click ? { click } : {}) }, { type: 'separator' }];
    const check = (): void => void updater.check();
    switch (state.kind) {
      case 'available': return item(`อัปเดตเป็นเวอร์ชัน ${state.version}`, () => void updater.download());
      case 'downloading': return item(`กำลังโหลดเวอร์ชัน ${state.version}… ${state.percent}%`);
      case 'ready': return item(`ติดตั้ง ${state.version} แล้วเปิดใหม่`, () => updater.install());
      case 'checking': return item('กำลังเช็กอัปเดต…');
      case 'latest': return item(`เวอร์ชัน ${app.getVersion()} ใหม่ล่าสุดแล้ว (เช็กอีกครั้ง)`, check);
      case 'failed': return item('อัปเดตไม่สำเร็จ ลองอีกครั้ง', check);
      default: return item('เช็กอัปเดต', check);
    }
  }

  private menu(): Menu {
    const s = this.settings.get();
    const set = (patch: Partial<Settings>) => () => this.settings.set(patch);
    const toggle = (label: string, key: BooleanKey): MenuItemConstructorOptions => ({ label, type: 'checkbox', checked: s[key], click: set({ [key]: !s[key] }) });
    const can = s.visible && !s.paused;
    const wardrobe = (anchor: 'head' | 'neck', key: 'hat' | 'neck'): MenuItemConstructorOptions[] => [
      { label: 'ไม่ใส่', type: 'radio', checked: s[key] === null, click: set({ [key]: null }) },
      ...this.accessories.filter(({ def }) => def.anchor === anchor).map(({ def }) => ({ label: def.name, type: 'radio' as const, checked: s[key] === def.id, click: set({ [key]: def.id }) })),
    ];
    return Menu.buildFromTemplate([
      ...this.updateItems(),
      { label: s.visible ? 'ซ่อนแมว' : 'แสดงแมว', click: set({ visible: !s.visible }) },
      { label: s.paused ? 'ให้แมวเล่นต่อ' : 'พักแมวไว้ก่อน', click: set({ paused: !s.paused }) },
      { type: 'separator' },
      { label: 'เลือกแมว', submenu: this.characters.map(({ id, name, icon }) => ({
        label: s.names[id] ? `${s.names[id]} (${name})` : name, type: 'radio' as const, checked: s.character === id, icon: nativeImage.createFromDataURL(icon).resize({ height: 20 }), click: set({ character: id }),
      })) },
      { label: `ตั้งชื่อแมว (${this.controller.name()})…`, click: () => this.askName() },
      { label: 'เล่นกับแมว', enabled: can, submenu: [
        { label: 'ลูบหัว', click: () => this.controller.act('pet') },
        { label: 'ให้อาหาร', submenu: FOOD_IDS.map((id) => ({ label: id === favouriteOf(s.character) ? `${FOODS[id].name} ♥` : FOODS[id].name, click: () => this.controller.feed(id) })) },
        { label: 'เล่นไหมพรม', click: () => this.controller.act('play') },
        { label: 'กระโดด', click: () => this.controller.act('jump') },
        { label: 'ให้นอน', click: () => this.controller.act('sleep') },
        { label: 'ปลุก', click: () => this.controller.act('wake') },
      ] },
      { label: 'เรียกมาหาเมาส์', enabled: can && !s.locked, click: () => this.controller.callToCursor() },
      { type: 'separator' },
      toggle('ล็อกตำแหน่ง', 'locked'),
      toggle('อยู่บนสุดเสมอ', 'alwaysOnTop'),
      toggle('คลิกทะลุตัวแมว', 'clickThrough'),
      toggle('ให้แมวพูดได้', 'speech'),
      toggle('เดินข้ามจอได้', 'crossDisplays'),
      { label: 'พื้นที่เดิน', submenu: [
        { label: 'ด้านล่างของจอ', type: 'radio', checked: s.roam === 'bottom', click: set({ roam: 'bottom' }) },
        { label: 'ทั้งจอ', type: 'radio', checked: s.roam === 'full', click: set({ roam: 'full' }) },
      ] },
      { label: 'ขนาดแมว', submenu: PET_SCALES.map((v) => ({ label: `${v}x`, type: 'radio' as const, checked: s.scale === v, click: set({ scale: v }) })) },
      { label: 'หมวก', submenu: wardrobe('head', 'hat') },
      { label: 'ของที่คอ', submenu: wardrobe('neck', 'neck') },
      ...(canAutostart() ? [toggle('เปิดเองเมื่อเปิดคอม', 'startWithComputer')] : []),
      ...(Updater.supported() ? [toggle('เช็กอัปเดตให้อัตโนมัติ', 'checkUpdates')] : []),
      { label: 'กลับตำแหน่งเริ่มต้น', click: () => this.controller.resetPosition() },
      { type: 'separator' },
      { label: 'ออกจาก MEO AI', click: () => app.quit() },
    ]);
  }
}

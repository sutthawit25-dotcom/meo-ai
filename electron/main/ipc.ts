import { ipcMain, type BrowserWindow, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron';
import { z } from 'zod';
import type { CharacterBundle, CharacterInfo } from '@shared/character';
import { actionSchema, dragSchema, foodSchema, IPC, wearSchema, type Wear, type PetInit } from '@shared/ipc';
import type { PetController } from './petController';

interface Deps { win: BrowserWindow; controller: PetController; bundle: () => CharacterBundle; characters: CharacterInfo[]; select: (id: string) => void; wear: (choice: Wear) => void; askName: () => void; resume: () => void; update: () => void; openMenu: () => void; trace: (what: string) => void }

/** All renderer input is checked: right window, right shape. */
export function registerPetIpc({ win, controller, bundle, characters, select, wear, askName, resume, update, openMenu, trace }: Deps): void {
  const trusted = (e: IpcMainEvent | IpcMainInvokeEvent): boolean => !win.isDestroyed() && e.sender === win.webContents;
  const on = <T>(channel: string, schema: z.ZodType<T>, fn: (value: T) => void): void => {
    ipcMain.on(channel, (event, raw: unknown) => {
      if (!trusted(event)) return;
      const value = schema.safeParse(raw);
      if (value.success) fn(value.data);
      else console.warn(`[ipc] rejected ${channel}`);
    });
  };

  ipcMain.handle(IPC.init, (event): PetInit => {
    if (!trusted(event)) throw new Error('untrusted sender');
    return { bundle: bundle(), characters, layout: controller.layout(), view: controller.view };
  });
  on(IPC.frame, z.undefined(), () => controller.tick());
  on(IPC.interactive, z.boolean(), (v) => controller.setInteractive(v));
  on(IPC.action, actionSchema, (a) => controller.act(a));
  on(IPC.feed, foodSchema, (food) => controller.feed(food));
  on(IPC.drag, dragSchema, (p) => (p === 'start' ? controller.startDrag() : controller.endDrag()));
  on(IPC.attend, z.boolean(), (v) => controller.attend(v));
  on(IPC.resume, z.undefined(), resume);
  on(IPC.update, z.undefined(), update);
  on(IPC.select, z.enum(characters.map((c) => c.id)), select);
  on(IPC.wear, wearSchema, wear);
  on(IPC.askName, z.undefined(), askName);
  on(IPC.menu, z.undefined(), openMenu);
  on(IPC.log, z.string().max(2000), (m) => console.error('[overlay]', m));
  on(IPC.trace, z.string().max(400), trace);
}

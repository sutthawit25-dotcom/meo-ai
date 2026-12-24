import type { BrowserWindow } from 'electron';
import type { Native } from './native';
import type { PetController } from './petController';

const EVERY_MS = 15;
/** The messages by which Windows tells a window about the mouse. */
const MESSAGES: Record<number, string> = {
  0x0021: 'MOUSEACTIVATE', 0x00a1: 'NCLBUTTONDOWN', 0x00a2: 'NCLBUTTONUP', 0x0201: 'LBUTTONDOWN', 0x0202: 'LBUTTONUP', 0x0204: 'RBUTTONDOWN', 0x0205: 'RBUTTONUP',
  0x0207: 'MBUTTONDOWN', 0x020b: 'XBUTTONDOWN', 0x0215: 'CAPTURECHANGED', 0x001f: 'CANCELMODE', 0x0246: 'POINTERDOWN', 0x0247: 'POINTERUP', 0x024c: 'POINTERCAPTURECHANGED', 0x0240: 'TOUCH',
};

/** Writes down every press on the pet, once as the hardware reports it and once as the window receives it. */
export function followMouse(win: BrowserWindow, native: Native | null, controller: PetController, note: (text: string) => void): void {
  if (!native) return;
  for (const [id, name] of Object.entries(MESSAGES)) win.hookWindowMessage(Number(id), (w) => note(`window: ${name} ${w.readUInt32LE(0).toString(16)}`));
  let last = 0;
  const timer = setInterval(() => {
    if (win.isDestroyed()) return clearInterval(timer);
    if (!controller.handNear && last === 0) return;
    const hand = controller.handNear ? native.hand() : null;
    const buttons = hand?.buttons ?? 0;
    if (hand && buttons !== last) note(`hand: buttons ${buttons}${hand.swapped ? ' swapped' : ''} ${hand.onPet ? 'on pet' : 'NOT on pet'} (${hand.className}) ${controller.mouseState}`);
    last = buttons;
  }, EVERY_MS);
}

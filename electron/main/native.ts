import { createRequire } from 'node:module';
import type { ForegroundInfo } from '@services/desktop/fullscreen';

export type FrontFacts = ForegroundInfo & { petOnTop: boolean };

/** What the mouse is doing according to Windows itself. */
export interface HandFacts {
  /** 1 left, 2 right, 4 wheel, 8 and 16 the side buttons. */
  buttons: number;
  swapped: boolean;
  /** A click right now would reach the pet, and otherwise the kind of window that gets it. */
  onPet: boolean;
  className: string;
}

interface Module { look(pet: Buffer): [...number[], string] | undefined; mouse(pet: Buffer): [number, number, number, string] | undefined; heal(pet: Buffer): number | undefined }

/** native/foreground.node: a few facts from Windows. Never the title or contents of a window. */
export class Native {
  private readonly module: Module;

  constructor(file: string, private readonly pet: Buffer) {
    this.module = createRequire(import.meta.url)(file) as Module;
    if (typeof this.module.look !== 'function' || typeof this.module.mouse !== 'function' || typeof this.module.heal !== 'function') throw new Error('foreground.node does not fit this version of Electron');
  }

  front(): FrontFacts | null {
    const facts = this.module.look(this.pet);
    if (!facts) return null;
    const [l, t, r, b, sl, st, sr, sb, same, style, maximised, onTop, className] = facts as [number, number, number, number, number, number, number, number, number, number, number, number, string];
    return {
      window: { left: l, top: t, right: r, bottom: b }, screen: { left: sl, top: st, right: sr, bottom: sb },
      sameScreen: same === 1, className, style, maximised: maximised === 1, petOnTop: onTop === 1,
    };
  }

  /** Chromium takes the mouse with a window inside the pet's window. Shows it again if it was left hidden; true if that was needed. */
  heal(): boolean { return this.module.heal(this.pet) === 1; }

  hand(): HandFacts | null {
    const facts = this.module.mouse(this.pet);
    if (!facts) return null;
    const [buttons, swapped, onPet, className] = facts;
    return { buttons, swapped: swapped === 1, onPet: onPet === 1, className };
  }
}

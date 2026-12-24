import { createRequire } from 'node:module';
import type { ForegroundInfo } from '@services/desktop/fullscreen';

/** What the mouse is doing according to Windows itself. */
export interface HandFacts {
  /** 1 left, 2 right, 4 wheel, 8 and 16 the side buttons. */
  buttons: number;
  swapped: boolean;
  /** A click right now would reach the pet, and otherwise the kind of window that gets it. */
  onPet: boolean;
  className: string;
}

/** What was in front of the pet. */
export interface Cover { cleared: boolean; petWasOnTop: boolean; coverOnTop: boolean; className: string }

interface Module { look(pet: Buffer): [...number[], string] | undefined; mouse(pet: Buffer): [number, number, number, string] | undefined; heal(pet: Buffer): number | undefined; raise(pet: Buffer): [number, number, number, string] | undefined }

/** native/foreground.node: a few facts from Windows. Never the title or contents of a window. */
export class Native {
  private readonly module: Module;

  constructor(file: string, private readonly pet: Buffer) {
    this.module = createRequire(import.meta.url)(file) as Module;
    if (typeof this.module.look !== 'function' || typeof this.module.mouse !== 'function' || typeof this.module.heal !== 'function' || typeof this.module.raise !== 'function') throw new Error('foreground.node does not fit this version of Electron');
  }

  front(): ForegroundInfo | null {
    const facts = this.module.look(this.pet);
    if (!facts) return null;
    const [l, t, r, b, sl, st, sr, sb, same, style, maximised, className] = facts as [number, number, number, number, number, number, number, number, number, number, number, string];
    return {
      window: { left: l, top: t, right: r, bottom: b }, screen: { left: sl, top: st, right: sr, bottom: sb },
      sameScreen: same === 1, className, style, maximised: maximised === 1,
    };
  }

  /** Puts the pet in front of every other window. null when nothing was in front of it. */
  raise(): Cover | null {
    const facts = this.module.raise(this.pet);
    if (!facts) return null;
    const [cleared, petWasOnTop, coverOnTop, className] = facts;
    return { cleared: cleared === 1, petWasOnTop: petWasOnTop === 1, coverOnTop: coverOnTop === 1, className };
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

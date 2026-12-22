export const PET_STATES = [
  'IDLE', 'WALKING', 'RUNNING', 'SITTING', 'SLEEPING', 'PLAYING', 'EXPLORING', 'CURIOUS', 'HAPPY', 'SAD', 'GROOMING',
  'EATING', 'TALKING', 'LISTENING', 'THINKING', 'WORKING', 'JUMPING', 'SURPRISED', 'PETTED', 'DRAGGED',
] as const;
export type PetState = (typeof PET_STATES)[number];

/** Lower number wins. */
export const Priority = { USER: 1, ASSISTANT: 2, NEEDS: 3, AUTONOMOUS: 4 } as const;
export type Priority = (typeof Priority)[keyof typeof Priority];

export type Facing = 'left' | 'right';
export type FxName = 'zzz' | 'heart' | 'question' | 'exclaim' | 'note' | 'sparkle' | 'thought' | 'bug';

export interface Vec { x: number; y: number }
export interface Rect extends Vec { width: number; height: number }

/** Everything the overlay needs to draw the pet. Sent only when something changes. */
export interface PetView {
  state: PetState;
  animation: string;
  facing: Facing;
  fx: FxName | null;
  say: string | null;
  /** The window is moving, so the overlay should drive ticks at display rate. */
  moving: boolean;
  paused: boolean;
  /** Bumped on every step, so the same animation can be restarted. */
  seq: number;
}

export type UserAction = 'pet' | 'poke' | 'feed' | 'play' | 'sleep' | 'wake' | 'jump';

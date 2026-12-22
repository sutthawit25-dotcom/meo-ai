import type { FoodId } from './foods';

export const PET_STATES = [
  'IDLE', 'WALKING', 'RUNNING', 'SITTING', 'SLEEPING', 'PLAYING', 'EXPLORING', 'CURIOUS', 'HAPPY', 'SAD', 'GROOMING',
  'EATING', 'TALKING', 'LISTENING', 'THINKING', 'WORKING', 'JUMPING', 'SURPRISED', 'PETTED', 'DRAGGED',
] as const;
export type PetState = (typeof PET_STATES)[number];

/** Lower number wins. */
export const Priority = { USER: 1, ASSISTANT: 2, NEEDS: 3, AUTONOMOUS: 4 } as const;
export type Priority = (typeof Priority)[keyof typeof Priority];

export const MOOD_LABEL = { happy: 'อารมณ์ดี', calm: 'สบายๆ', hungry: 'หิวแล้ว', sleepy: 'ง่วงนอน', bored: 'เบื่อๆ' } as const;
export type Mood = keyof typeof MOOD_LABEL;
export interface CareView { food: number; energy: number; fun: number; mood: Mood; bond: { level: number; label: string; progress: number } }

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
  /** What is in the bowl while eating. */
  food: FoodId | null;
  /** The window is moving, so the overlay should drive ticks at display rate. */
  moving: boolean;
  paused: boolean;
  /** Bumped on every step, so the same animation can be restarted. */
  seq: number;
}

export type UserAction = 'pet' | 'poke' | 'play' | 'sleep' | 'wake' | 'jump';

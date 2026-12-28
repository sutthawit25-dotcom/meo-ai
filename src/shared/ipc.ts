import { z } from 'zod';
import type { CharacterBundle, CharacterInfo } from './character';
import { FOOD_IDS, type FoodId } from './foods';
import type { CareView, PetView } from './pet';

export const IPC = {
  init: 'pet:init',
  view: 'pet:view',
  layout: 'pet:layout',
  cursor: 'pet:cursor',
  travel: 'pet:travel',
  frame: 'pet:frame',
  interactive: 'pet:interactive',
  action: 'pet:action',
  feed: 'pet:feed',
  drag: 'pet:drag',
  attend: 'pet:attend',
  resume: 'pet:resume',
  menu: 'pet:menu',
  update: 'pet:update',
  log: 'pet:log',
  trace: 'pet:trace',
  character: 'pet:character',
  select: 'pet:select',
  wear: 'pet:wear',
  askName: 'pet:ask-name',
  nameInit: 'name:init',
  nameSave: 'name:save',
} as const;

export const actionSchema = z.enum(['pet', 'poke', 'play', 'sleep', 'wake', 'jump']);
export const foodSchema = z.enum(FOOD_IDS);
export const dragSchema = z.enum(['start', 'end']);

export const wearSchema = z.object({ slot: z.enum(['head', 'neck', 'bed']), id: z.string().regex(/^[\w-]+$/).nullable() });
export type Wear = z.infer<typeof wearSchema>;

export interface OverlayLayout {
  scale: number;
  /** Foot point inside the window, in CSS pixels. */
  foot: { x: number; y: number };
  /** Side of the cat on which bubbles and buttons fit on screen. */
  ui: 'above' | 'below';
  /** How much of the window hangs over the left and right screen edges; bubbles and buttons stay clear of it. */
  clip: { left: number; right: number };
  clickThrough: boolean;
  /** What the owner calls this cat. */
  name: string;
  care: CareView;
  hat: string | null;
  neck: string | null;
  bed: string | null;
  /** A newer version is waiting or on its way. */
  update: UpdateNote | null;
}

export interface UpdateNote { label: string; busy: boolean }

export interface PetInit { bundle: CharacterBundle; characters: CharacterInfo[]; layout: OverlayLayout; view: PetView }

export interface NameInit { breed: string; name: string; icon: string }
export interface MeoNameApi { init(): Promise<NameInit>; save(name: string | null): void }

export interface MeoPetApi {
  init(): Promise<PetInit>;
  onView(fn: (view: PetView) => void): () => void;
  onLayout(fn: (layout: OverlayLayout) => void): () => void;
  onCursor(fn: (p: { x: number; y: number } | null) => void): () => void;
  /** Ground covered by the current walk, in screen units. Sent just before each move of the window. */
  onTravel(fn: (distance: number) => void): () => void;
  frame(): void;
  setInteractive(on: boolean): void;
  action(action: z.infer<typeof actionSchema>): void;
  feed(food: FoodId): void;
  drag(phase: z.infer<typeof dragSchema>): void;
  /** The quick menu is open (send again to extend) or closed: the cat waits meanwhile. */
  attend(on: boolean): void;
  /** Ends the pause chosen in the menu. */
  resume(): void;
  openMenu(): void;
  /** Downloads, installs and reopens, all by itself. */
  update(): void;
  selectCharacter(id: string): void;
  wear(choice: Wear): void;
  /** Opens the naming window. */
  askName(): void;
  /** Another cat was chosen: call init() again. */
  onCharacter(fn: () => void): () => void;
  /** One line for the diary. */
  trace(what: string): void;
  log(message: string): void;
  /** Horizontal screen position of the pet's window, used to feel how fast it is carried. */
  windowX(): number;
}

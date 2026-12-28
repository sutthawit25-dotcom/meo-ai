import { z } from 'zod';
import type { FoodId } from './foods';

/** Schema of assets/characters/<id>/manifest.json. New characters only need to satisfy this. */
const point = z.object({ x: z.number(), y: z.number() });
const file = z.string().regex(/^[\w-]+(\/[\w-]+)*\.png$/, 'must be a relative .png path');

const frameAnchors = z.object({
  head: z.tuple([z.number(), z.number()]),
  neck: z.tuple([z.number(), z.number()]),
  tilt: z.number(),
});

const animation = z
  .object({
    sheet: file,
    frames: z.number().int().min(1).max(84),
    fps: z.number().positive().max(60),
    loop: z.boolean(),
    /** Ground covered by one full cycle, in sprite pixels. Drives movement speed so feet do not slide. */
    stride: z.number().positive().optional(),
    /** 'none' = never mirrored (front/back views). Defaults to the character's facing. */
    facing: z.enum(['left', 'right', 'none']).optional(),
    /** Same motion with half and fully closed eyes, so a blink can happen at any frame. */
    blink: z.object({ half: z.string(), closed: z.string() }).optional(),
    /** Other loops that start and end on the same frame as this one (an ear, a glance). Played now and then, never on a beat. */
    variants: z.array(z.string()).optional(),
    anchors: z.array(frameAnchors),
  })
  .refine((a) => a.anchors.length === a.frames, 'anchors must have one entry per frame');

const bridge = z.object({
  from: z.string(),
  to: z.string(),
  via: z.string(),
  frames: z.array(z.number().int().min(0)).min(1),
  fps: z.number().positive(),
});

export const REQUIRED_ANIMATIONS = [
  'idle', 'blink', 'walk_left', 'walk_right', 'walk_up', 'walk_down', 'run', 'sit', 'sleep', 'jump', 'play',
  'groom', 'eating', 'happy', 'sad', 'curious', 'surprised', 'talking', 'listening', 'thinking', 'dragged', 'petting',
] as const;

export const characterManifestSchema = z
  .object({
    id: z.string().regex(/^[\w-]+$/),
    name: z.string().min(1),
    species: z.enum(['cat', 'dog']).default('cat'),
    version: z.number().int(),
    /** Position in the cat picker. */
    order: z.number().default(100),
    /** Small face shown in the cat picker. */
    icon: file,
    frame: z.object({ width: z.number().int().positive(), height: z.number().int().positive() }),
    /** Where the feet stand inside a frame. */
    origin: point,
    /** Where a dragging cursor holds the character inside a frame. */
    grab: point,
    /** Top left of the food bowl in 'eating', where it stands still. */
    bowl: point,
    facing: z.enum(['left', 'right']),
    animations: z.record(z.string(), animation),
    /** Short in-between frames played when switching animations. '*' matches anything. */
    bridges: z.array(bridge),
    fx: z.record(z.string(), z.object({ file, width: z.number(), height: z.number() })),
  })
  .superRefine((m, ctx) => {
    for (const name of REQUIRED_ANIMATIONS) {
      if (!m.animations[name]) ctx.addIssue({ code: 'custom', message: `missing animation "${name}"` });
    }
    for (const [name, a] of Object.entries(m.animations)) {
      for (const lid of a.blink ? [a.blink.half, a.blink.closed] : []) {
        if (m.animations[lid]?.frames !== a.frames) ctx.addIssue({ code: 'custom', message: `blink sheet "${lid}" must match "${name}" frame for frame` });
      }
    }
    for (const b of m.bridges) {
      const via = m.animations[b.via];
      if (!via || b.frames.some((f) => f >= via.frames)) {
        ctx.addIssue({ code: 'custom', message: `bridge ${b.from}>${b.to} uses frames that do not exist` });
      }
    }
  });

export type CharacterManifest = z.infer<typeof characterManifestSchema>;
export type Species = CharacterManifest['species'];
/** What to call it in menus. */
export const nounOf = (species: Species): string => (species === 'dog' ? 'หมา' : 'แมว');
export type AnimationDef = CharacterManifest['animations'][string];

/** assets/accessories/<id>/accessory.json: drawn on an anchor, so animations never change. */
const accessoryView = z.object({ image: file, origin: point });

export const accessorySchema = z.object({
  id: z.string().regex(/^[\w-]+$/),
  name: z.string().min(1),
  order: z.number().default(100),
  image: file,
  /** 'bed' lies on the ground under a sleeping pet and is not worn. */
  anchor: z.enum(['head', 'neck', 'bed']),
  /** Pixel inside the image that is placed on the anchor. */
  origin: point,
  /** How high the pet lies on a 'bed', in sprite pixels. */
  lift: z.number().int().min(0).max(24).default(0),
  hideIn: z.array(z.string()).default([]),
  /** Other sides of things that are not the same all round. 'side' is drawn facing right. */
  views: z.object({ side: accessoryView, back: accessoryView }).partial().default({}),
});
export type Accessory = z.infer<typeof accessorySchema>;
export type AccessoryView = 'side' | 'back';

const SIDE = ['walk_left', 'walk_right', 'run', 'stand', 'jump', 'stretch', 'play'];
const inFamily = (animation: string, names: readonly string[]): boolean => names.some((n) => animation === n || animation.startsWith(`${n}_`));
/** Which side of the head an animation shows; undefined is the front. Eyelid sheets such as walk_right_half count too. */
export const viewOf = (animation: string): AccessoryView | undefined => (inFamily(animation, SIDE) ? 'side' : inFamily(animation, ['walk_up']) ? 'back' : undefined);
export const isHidden = (def: Accessory, animation: string): boolean => inFamily(animation, def.hideIn);

/** One entry of the cat picker. */
export interface CharacterInfo { id: string; name: string; icon: string }

export interface CharacterBundle {
  manifest: CharacterManifest;
  /** Relative file name -> data URL. */
  images: Record<string, string>;
  accessories: { def: Accessory; image: string; views: Partial<Record<AccessoryView, string>> }[];
  /** Pictures of each food: inside the bowl, and for menus. */
  foods: Record<FoodId, { bowl: string; icon: string }>;
}

import { z } from 'zod';

const level = z.number().min(0).max(100);
/** 0 = needs it badly, 100 = could not be better. `at` is wall-clock time of the last update. */
export const careSchema = z.object({ food: level, energy: level, fun: level, at: z.number(), /** Friendship points; saves from 0.7 have none. */ bond: z.number().min(0).default(0) });
export type CareState = z.infer<typeof careSchema>;

export const DEFAULT_BED = 'pillow-cream';
export const PET_SCALES = [1, 1.5, 2, 3, 4] as const;

export const NAME_MAX = 16;
/** Trims and drops characters that would break the bubble; empty means "use the breed name". */
export function cleanName(raw: string): string {
  const text = raw.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim();
  // Count what a reader sees as one letter: Thai vowels and tone marks belong to their consonant.
  const letters = [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(text)].map((x) => x.segment);
  return letters.slice(0, NAME_MAX).join('').trim();
}

export const settingsSchema = z.object({
  character: z.string().default('meo'),
  /** Names given by the owner, per cat. */
  names: z.record(z.string(), z.string()).default({}),
  /** Hunger, energy and fun, per cat. */
  care: z.record(z.string(), careSchema).default({}),
  hat: z.string().nullable().default(null),
  neck: z.string().nullable().default(null),
  /** Pillow to sleep on; null = the bare floor. */
  bed: z.string().nullable().default(DEFAULT_BED),
  scale: z.number().min(1).max(4).default(2),
  visible: z.boolean().default(true),
  paused: z.boolean().default(false),
  locked: z.boolean().default(false),
  /** true = the whole pet ignores the mouse, even its body. */
  clickThrough: z.boolean().default(false),
  speech: z.boolean().default(true),
  hideInFullscreen: z.boolean().default(true),
  startWithComputer: z.boolean().default(false),
  /** Draws without the graphics card, for computers where the cat stays invisible. Needs a restart. */
  softwareDrawing: z.boolean().default(false),
  checkUpdates: z.boolean().default(true),
  roam: z.enum(['bottom', 'full']).default('bottom'),
  crossDisplays: z.boolean().default(false),
  position: z.object({ x: z.number(), y: z.number() }).nullable().default(null),
});
export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = settingsSchema.parse({});

/** Bad values fall back one field at a time, so a damaged file never costs all settings. */
export function parseSettings(raw: unknown): Settings {
  const input = typeof raw === 'object' && raw !== null ? { ...(raw as Record<string, unknown>) } : {};
  // 0.2 and 0.3 had a single accessory.
  if (input['accessory'] === 'party-hat') input['hat'] ??= 'party-hat';
  if (input['accessory'] === 'bell-bow') input['neck'] ??= 'bell-bow';
  const out: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(settingsSchema.shape)) {
    const result = field.safeParse(input[key]);
    if (result.success) out[key] = result.data;
  }
  return settingsSchema.parse(out);
}

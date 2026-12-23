import type { CharacterManifest } from '@shared/character';
import type { OverlayLayout } from '@shared/ipc';
import type { Facing, Rect, Vec } from '@shared/pet';

/** Room for the speech bubble and quick actions, in DIP. */
export const UI_HEIGHT = 168;
const MIN_WIDTH = 288;
const SIDE = 16;
const BELOW_FEET = 24; // lets the paws swing below the ground line while carried

export interface WindowGeometry { width: number; height: number; foot: Vec; ui: OverlayLayout['ui']; clip: OverlayLayout['clip'] }

/** Window size and foot point. The UI strip moves under the cat when there is no room above it. */
export function windowGeometry(m: CharacterManifest, scale: number, at: Vec, workArea: Rect): WindowGeometry {
  const spriteW = m.frame.width * scale;
  const spriteH = m.frame.height * scale;
  const width = Math.ceil(Math.max(MIN_WIDTH, spriteW + SIDE * 2));
  const height = Math.ceil(spriteH + UI_HEIGHT) + BELOW_FEET;
  const above = at.y - m.origin.y * scale - UI_HEIGHT >= workArea.y;
  const footInWindow = m.origin.y * scale + (above ? UI_HEIGHT : 0);
  const footX = Math.round(width / 2);
  const left = Math.round(at.x) - footX;
  // Steps of 8 keep the overlay from laying out again on every pixel the cat walks.
  const over = (px: number): number => Math.min(footX, Math.ceil(Math.max(0, px) / 8) * 8);
  const clip = { left: over(workArea.x - left), right: over(left + width - workArea.x - workArea.width) };
  return { width, height, clip, foot: { x: footX, y: Math.round(footInWindow) }, ui: above ? 'above' : 'below' };
}

/** Where the feet are while the cursor holds the scruff. */
export function footFromGrab(m: CharacterManifest, scale: number, cursor: Vec, facing: Facing): Vec {
  const mirrored = (m.animations['dragged']?.facing ?? m.facing) !== facing;
  const gx = (m.grab.x - m.origin.x) * scale;
  return { x: cursor.x - (mirrored ? -gx : gx), y: cursor.y - (m.grab.y - m.origin.y) * scale };
}

/** Screen units per second that match the stride drawn in the sprite sheet. */
export function groundSpeed(m: CharacterManifest, animation: string, scale: number): number {
  const a = m.animations[animation];
  return a?.stride ? (a.stride * a.fps * scale) / a.frames : 40 * scale;
}

const REACH = 24;
/** A hand aims at where the cat was about this long ago, so a running cat has to notice it from further away. */
const HAND_LAG_S = 0.6;

/** A cursor moving inside this area is a hand on its way to the cat. */
export function noticeArea(m: CharacterManifest, scale: number, p: { x: number; y: number }, view: { moving: boolean; animation: string }) {
  const half = (m.frame.width * scale) / 2 + (view.moving ? groundSpeed(m, view.animation, scale) * HAND_LAG_S : 0);
  const height = m.origin.y * scale;
  return { x: p.x - half, y: p.y - height, width: half * 2, height: height + REACH };
}

/** The middle of the body, in sprite pixels. Every pose covers it, so a click there is always meant for the cat. */
const CORE = { halfWidth: 13, height: 40 };
export function coreArea(m: CharacterManifest, scale: number, p: { x: number; y: number }) {
  const height = Math.min(CORE.height, m.origin.y) * scale;
  return { x: p.x - CORE.halfWidth * scale, y: p.y - height, width: CORE.halfWidth * 2 * scale, height };
}

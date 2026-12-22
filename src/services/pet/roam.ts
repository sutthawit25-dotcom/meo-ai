import type { Rect, Vec } from '@shared/pet';
import { between, type Random } from './scheduler';

export const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), Math.max(lo, hi));
export const clampTo = (p: Vec, r: Rect): Vec => ({ x: clamp(p.x, r.x, r.x + r.width), y: clamp(p.y, r.y, r.y + r.height) });
export const contains = (r: Rect, p: Vec): boolean => p.x >= r.x && p.x < r.x + r.width && p.y >= r.y && p.y < r.y + r.height;

/** Area the cat's feet may stand on inside one display's work area. */
export function footArea(workArea: Rect, sprite: { halfWidth: number; height: number }, roam: 'bottom' | 'full'): Rect {
  const width = Math.max(0, workArea.width - sprite.halfWidth * 2);
  const top = workArea.y + Math.min(sprite.height, workArea.height);
  const bottom = workArea.y + workArea.height;
  const y = roam === 'full' ? top : Math.max(top, bottom - workArea.height * 0.25);
  return { x: workArea.x + sprite.halfWidth, y, width, height: Math.max(0, bottom - y) };
}

/** Distance from p to the nearest point of r (0 when inside). */
export function distanceTo(r: Rect, p: Vec): number {
  const c = clampTo(p, r);
  return Math.hypot(c.x - p.x, c.y - p.y);
}

/** Picks a destination, turning around when the edge in the chosen direction is too close. */
export function pickTarget(from: Vec, area: Rect, distance: readonly [number, number], vertical: number, rng: Random): Vec {
  const start = clampTo(from, area);
  const d = between(rng, distance);
  const alongY = rng() < vertical && area.height > 24;
  const axis = alongY ? 'y' : 'x';
  const lo = area[axis];
  const hi = lo + (alongY ? area.height : area.width);
  let dir = rng() < 0.5 ? -1 : 1;
  const room = dir < 0 ? start[axis] - lo : hi - start[axis];
  if (room < Math.min(d, (hi - lo) / 2) * 0.6) dir = -dir;
  return { ...start, [axis]: clamp(start[axis] + dir * d, lo, hi) };
}

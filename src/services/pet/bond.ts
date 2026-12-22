/** How close the cat and its owner are. Points only ever go up. */
export const BOND_LEVELS = [
  { from: 0, label: 'เพิ่งรู้จัก' },
  { from: 20, label: 'คุ้นเคยกัน' },
  { from: 80, label: 'เพื่อนกัน' },
  { from: 220, label: 'เพื่อนซี้' },
  { from: 500, label: 'ครอบครัว' },
] as const;

export function bondView(points: number): { level: number; label: string; progress: number } {
  const level = BOND_LEVELS.findLastIndex((l) => points >= l.from);
  const here = BOND_LEVELS[level]!;
  const next = BOND_LEVELS[level + 1];
  return { level, label: here.label, progress: next ? Math.floor(((points - here.from) / (next.from - here.from)) * 20) * 5 : 100 };
}

const EVERY = 5 * 60_000;
const POINTS = { food: 3, play: 3, pet: 2 } as const;
export type Kindness = keyof typeof POINTS;

/** Each kindness counts once every five minutes, so clicking fast does not buy friendship. */
export class KindnessMeter {
  private readonly last = new Map<string, number>();
  earn(cat: string, kind: Kindness, now: number): number {
    const key = `${cat}/${kind}`;
    const before = this.last.get(key);
    if (before !== undefined && Math.abs(now - before) < EVERY) return 0;
    this.last.set(key, now);
    return POINTS[kind];
  }
}

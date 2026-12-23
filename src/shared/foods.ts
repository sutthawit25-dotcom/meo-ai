/** What the owner can put in the bowl. Pictures: assets/foods/<id>.png and <id>-icon.png. */
export const FOODS = {
  kibble: { name: 'อาหารเม็ด', fill: 45, fun: 0 },
  mackerel: { name: 'ข้าวปลาทู', fill: 55, fun: 4 },
  tuna: { name: 'ทูน่า', fill: 40, fun: 6 },
  chicken: { name: 'น่องไก่', fill: 50, fun: 5 },
  shrimp: { name: 'กุ้ง', fill: 30, fun: 8 },
  salmon: { name: 'แซลมอน', fill: 40, fun: 8 },
  puree: { name: 'ขนมเลีย', fill: 15, fun: 15 },
  milk: { name: 'นมแพะ', fill: 20, fun: 6 },
} as const satisfies Record<string, { name: string; fill: number; fun: number }>;

export type FoodId = keyof typeof FOODS;
export const FOOD_IDS = Object.keys(FOODS) as [FoodId, ...FoodId[]];

const FAVOURITES: Record<string, FoodId> = { meo: 'mackerel', persian: 'salmon', 'maine-coon': 'chicken', british: 'puree', siamese: 'shrimp', orange: 'tuna',
  corgi: 'chicken', dalmatian: 'kibble', pomeranian: 'milk', golden: 'salmon' };
/** Everyone has one food they like best; an animal added later likes the lickable treat. */
export const favouriteOf = (character: string): FoodId => FAVOURITES[character] ?? 'puree';

/** Pictures the overlay needs, relative to assets/. */
export const foodFiles = (id: FoodId): { bowl: string; icon: string } => ({ bowl: `foods/${id}.png`, icon: `foods/${id}-icon.png` });

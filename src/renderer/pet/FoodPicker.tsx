import type { CharacterBundle } from '@shared/character';
import { favouriteOf, FOOD_IDS, FOODS, type FoodId } from '@shared/foods';

/** The menu. A heart marks what this cat likes best. */
export function FoodPicker({ bundle, onFeed }: { bundle: CharacterBundle; onFeed: (food: FoodId) => void }) {
  const best = favouriteOf(bundle.manifest.id);
  return (
    <div data-hit role="group" aria-label="ให้อาหาร" className="flex max-w-[259px] flex-wrap justify-center gap-[7px] p-1">
      {FOOD_IDS.map((id) => (
        <button key={id} type="button" title={id === best ? `${FOODS[id].name} (ของโปรด)` : FOODS[id].name} onClick={() => onFeed(id)} className="pixel-box relative flex h-11 w-14 cursor-pointer flex-col items-center justify-center gap-0.5 text-[9px] leading-none font-medium whitespace-nowrap">
          <img src={bundle.foods[id].icon} alt="" draggable={false} className="pixel-img h-[23px] w-8" />
          {FOODS[id].name}
          {id === best && <img src={bundle.images[bundle.manifest.fx['heart']!.file]} alt="" className="pixel-img absolute top-0 right-0 w-3" />}
        </button>
      ))}
    </div>
  );
}

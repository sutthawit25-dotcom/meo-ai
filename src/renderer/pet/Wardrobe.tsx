import { useState } from 'react';
import type { CharacterBundle } from '@shared/character';
import type { Wear } from '@shared/ipc';

interface Props { accessories: CharacterBundle['accessories']; hat: string | null; neck: string | null; bed: string | null; onWear: (choice: Wear) => void }

const TABS = [['head', 'หมวก'], ['neck', 'คอ'], ['bed', 'หมอน']] as const;

/** One hat and one neck piece can be worn together. The pillow is for sleeping. */
export function Wardrobe({ accessories, hat, neck, bed, onWear }: Props) {
  const [slot, setSlot] = useState<Wear['slot']>('head');
  const worn = { head: hat, neck, bed }[slot];
  const items = accessories.filter((a) => a.def.anchor === slot);
  const cell = 'pixel-box flex h-[30px] w-9 cursor-pointer items-center justify-center text-xs font-bold';
  return (
    <div data-hit role="group" aria-label="แต่งตัว" className="flex flex-col items-center gap-[7px] p-1">
      <div className="flex gap-[7px]">
        {TABS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={slot === id} onClick={() => setSlot(id)} className={`pixel-box h-5 w-16 cursor-pointer text-[11px] leading-none font-medium ${slot === id ? 'pixel-box-on' : ''}`}>{label}</button>
        ))}
      </div>
      <div className="flex max-w-[251px] flex-wrap justify-center gap-[7px]">
        <button type="button" title="ไม่ใส่" aria-label="ไม่ใส่" aria-pressed={worn === null} onClick={() => onWear({ slot, id: null })} className={`${cell} ${worn === null ? 'pixel-box-on' : ''}`}>✕</button>
        {items.map(({ def, image }) => (
          <button key={def.id} type="button" title={def.name} aria-label={def.name} aria-pressed={worn === def.id} onClick={() => onWear({ slot, id: def.id })} className={`${cell} ${worn === def.id ? 'pixel-box-on' : ''}`}>
            <img src={image} alt="" draggable={false} className="pixel-img h-[26px] w-8 object-contain" />
          </button>
        ))}
      </div>
    </div>
  );
}

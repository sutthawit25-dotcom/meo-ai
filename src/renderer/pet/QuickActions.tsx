import type { CharacterBundle } from '@shared/character';
import { Bond, Meters } from './Meters';
import type { CareView, PetState, UserAction } from '@shared/pet';
import type { UpdateNote } from '@shared/ipc';

interface Props { care: CareView; update: UpdateNote | null; onUpdate: () => void; onFood: () => void; name: string; onName: () => void; bundle: CharacterBundle; state: PetState; onAction: (a: UserAction) => void; onPickCat: () => void; onDress: () => void; onMore: () => void }

export function QuickActions({ care, update, onUpdate, onFood, name, onName, bundle, state, onAction, onPickCat, onDress, onMore }: Props) {
  const asleep = state === 'SLEEPING';
  const hat = bundle.accessories.find((a) => a.def.anchor === 'head');
  const items: { action: UserAction | 'feed'; label: string; icon: string }[] = [
    { action: 'feed', label: 'อาหาร', icon: 'fish' },
    { action: 'play', label: 'เล่น', icon: 'yarn' },
    asleep ? { action: 'wake', label: 'ปลุก', icon: 'exclaim' } : { action: 'sleep', label: 'นอน', icon: 'zzz' },
  ];
  return (
    <div data-hit className="flex flex-col items-center gap-[7px] p-1">
      {update && <button type="button" disabled={update.busy} onClick={onUpdate} className="pixel-box pixel-box-on cursor-pointer px-3 py-0.5 text-[12px] leading-snug font-medium disabled:cursor-default">{update.label}</button>}
      <div className="flex flex-wrap justify-center gap-[9px]">
      <button type="button" title="ตั้งชื่อ" onClick={onName} className="pixel-box max-w-[120px] cursor-pointer truncate px-3 py-0.5 text-[12px] leading-snug font-medium">{name} ✎</button>
      <Bond bond={care.bond} bundle={bundle} />
      </div>
      <Meters care={care} bundle={bundle} />
      <div className="flex flex-wrap justify-center gap-[9px]">
      {items.map(({ action, label, icon }) => {
        const file = bundle.manifest.fx[icon]?.file;
        return (
          <button key={action} type="button" onClick={() => (action === 'feed' ? onFood() : onAction(action))} className="pixel-box flex h-11 w-8 cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] leading-none font-medium">
            {file && <img src={bundle.images[file]} alt="" draggable={false} className="pixel-img h-5 max-w-8 object-contain" />}
            {label}
          </button>
        );
      })}
      <button type="button" onClick={onPickCat} className="pixel-box flex h-11 w-8 cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] leading-none font-medium">
        <img src={bundle.images[bundle.manifest.icon]} alt="" draggable={false} className="pixel-img h-5 max-w-8 object-contain" />
        เปลี่ยน
      </button>
      <button type="button" onClick={onDress} className="pixel-box flex h-11 w-8 cursor-pointer flex-col items-center justify-center gap-0.5 text-[10px] leading-none font-medium">
        {hat && <img src={hat.image} alt="" draggable={false} className="pixel-img h-5 max-w-8 object-contain" />}
        แต่งตัว
      </button>
      <button type="button" onClick={onMore} aria-label="เมนูเพิ่มเติม" className="pixel-box h-11 w-5 cursor-pointer text-base leading-none font-bold">⋮</button>
      </div>
    </div>
  );
}

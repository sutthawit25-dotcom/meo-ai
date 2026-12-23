import type { CharacterInfo } from '@shared/character';

interface Props { characters: CharacterInfo[]; current: string; onPick: (id: string) => void }

export function CatPicker({ characters, current, onPick }: Props) {
  return (
    <div data-hit role="group" aria-label="เลือกแมวหรือหมา" className="grid grid-cols-4 gap-[7px] p-1">
      {characters.map(({ id, name, icon }) => (
        <button
          key={id} type="button" title={name} aria-label={name} aria-pressed={id === current} onClick={() => onPick(id)}
          className={`pixel-box flex h-[42px] w-14 cursor-pointer items-end justify-center overflow-hidden ${id === current ? 'pixel-box-on' : ''}`}
        >
          <img src={icon} alt="" draggable={false} className="pixel-img h-10 w-11" />
        </button>
      ))}
    </div>
  );
}

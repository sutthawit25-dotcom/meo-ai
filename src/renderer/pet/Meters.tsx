import type { CharacterBundle } from '@shared/character';
import { MOOD_LABEL, type CareView } from '@shared/pet';

const BARS = [['food', 'ความอิ่ม', 'fish'], ['energy', 'พลัง', 'zzz'], ['fun', 'ความสนุก', 'yarn']] as const;

/** The three needs and the mood they add up to. */
export function Meters({ care, bundle }: { care: CareView; bundle: CharacterBundle }) {
  return (
    <div className="pixel-box flex items-center gap-2 px-2 py-0.5">
      <span className="text-[10px] leading-tight font-medium">{MOOD_LABEL[care.mood]}</span>
      {BARS.map(([key, label, icon]) => (
        <span key={key} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={care[key]} title={`${label} ${care[key]}%`} className="flex items-center gap-1">
          <img src={bundle.images[bundle.manifest.fx[icon]!.file]} alt="" draggable={false} className="pixel-img h-3 w-3.5 object-contain" />
          <span className="block h-1.5 w-6 bg-[#dccbb4]"><span className={`block h-full ${care[key] < 25 ? 'bg-[#de4a4a]' : 'bg-[#6fae62]'}`} style={{ width: `${care[key]}%` }} /></span>
        </span>
      ))}
    </div>
  );
}

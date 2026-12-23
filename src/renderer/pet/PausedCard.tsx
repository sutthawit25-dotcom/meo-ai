/** Shown instead of the quick buttons while the cat is paused, because it would not react to any of them. */
export function PausedCard({ name, onResume, onMore }: { name: string; onResume: () => void; onMore: () => void }) {
  return (
    <div data-hit className="flex flex-col items-center gap-[9px] p-1">
      <div className="pixel-box max-w-[184px] px-3 py-1 text-center text-[12px] leading-snug font-medium">{name} พักอยู่</div>
      <div className="flex gap-[9px]">
        <button type="button" onClick={onResume} className="pixel-box pixel-box-on cursor-pointer px-3 py-1 text-[12px] font-medium">ให้เล่นต่อ</button>
        <button type="button" onClick={onMore} aria-label="เมนูเพิ่มเติม" className="pixel-box w-6 cursor-pointer text-base leading-none font-bold">⋮</button>
      </div>
    </div>
  );
}

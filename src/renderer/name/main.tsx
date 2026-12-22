import { useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import type { MeoNameApi, NameInit } from '@shared/ipc';
import '../pet/styles.css';

const api = (window as unknown as { meoName: MeoNameApi }).meoName;

function NameForm({ init }: { init: NameInit }) {
  const [name, setName] = useState(init.name);
  const submit = (e: FormEvent): void => {
    e.preventDefault();
    api.save(name);
  };
  return (
    <form onSubmit={submit} onKeyDown={(e) => { if (e.key === 'Escape') api.save(null); }} className="font-pet flex h-full flex-col justify-between bg-cream p-5 text-ink">
      <div className="flex items-center gap-4">
        <img src={init.icon} alt="" className="pixel-img h-20 w-[88px]" />
        <label className="flex min-w-0 flex-1 flex-col gap-2 text-sm font-medium">
          {init.breed} ตัวนี้ชื่ออะไรดี?
          <input
            autoFocus value={name} maxLength={40} placeholder={init.breed} onChange={(e) => setName(e.target.value)} onFocus={(e) => e.target.select()}
            className="border-3 border-ink bg-white px-2 py-1 text-base outline-orange"
          />
        </label>
      </div>
      <p className="text-xs">เว้นว่างไว้ถ้าอยากใช้ชื่อพันธุ์</p>
      <div className="flex justify-end gap-4 px-1 pb-1">
        <button type="button" onClick={() => api.save(null)} className="pixel-box cursor-pointer px-4 py-1 text-sm font-medium">ยกเลิก</button>
        <button type="submit" className="pixel-box pixel-box-on cursor-pointer px-4 py-1 text-sm font-medium">ตั้งชื่อ</button>
      </div>
    </form>
  );
}

const init = await api.init();
createRoot(document.getElementById('root')!).render(<NameForm init={init} />);

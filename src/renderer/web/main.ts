import '../pet/api';
import { loadBundle, WebHost } from './webHost';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const status = $('status');

async function start(): Promise<void> {
  const base = new URL('./', location.href).href;
  const bundle = await loadBundle(base);
  const frame = $<HTMLIFrameElement>('pet');
  const touch = matchMedia('(pointer: coarse)').matches;
  const scale = innerWidth < 640 ? 1.5 : 2;
  const host = new WebHost(frame, bundle, scale, () => innerHeight - 12, touch);
  window.meo = host.api;
  frame.addEventListener('load', () => host.watchFrame());
  frame.src = './pet/index.html';
  status.textContent = '';

  $('call').addEventListener('click', () => host.call());
  const outfits = [null, ...bundle.accessories.map((a) => a.def)];
  let worn = 0;
  $('outfit').addEventListener('click', () => {
    worn = (worn + 1) % outfits.length;
    const next = outfits[worn];
    host.setAccessory(next?.id ?? null);
    status.textContent = next ? `ใส่${next.name}แล้ว` : 'ถอดเครื่องแต่งตัวแล้ว';
  });
}

start().catch((error: unknown) => {
  console.error(error);
  status.textContent = 'ปลุก MEO ไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้ง';
});

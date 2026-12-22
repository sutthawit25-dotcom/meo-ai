import '../pet/api';
import { loadBundle, loadCharacterList, WebHost } from './webHost';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const status = $('status');
const KEY = 'meo-cat';

const remembered = (): string | null => { try { return localStorage.getItem(KEY); } catch { return null; } };
const remember = (id: string): void => { try { localStorage.setItem(KEY, id); } catch { /* private mode: just forget */ } };

async function start(): Promise<void> {
  const base = new URL('./', location.href).href;
  const cats = await loadCharacterList(base);
  const saved = remembered();
  let current = cats.find((c) => c.id === saved)?.id ?? cats[0]!.id;
  let wanted = current;
  const bundle = await loadBundle(base, current);

  const buttons = new Map(cats.map(({ id, name, icon }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button cat';
    const img = document.createElement('img');
    img.src = icon;
    img.alt = '';
    button.append(img, name);
    button.addEventListener('click', () => void choose(id));
    $('cats').append(button);
    return [id, button] as const;
  }));
  const mark = (): void => buttons.forEach((b, id) => b.setAttribute('aria-pressed', String(id === current)));

  const choose = async (id: string): Promise<void> => {
    wanted = id;
    if (id === current) return;
    status.textContent = 'กำลังพาแมวมา…';
    try {
      const next = await loadBundle(base, id);
      if (wanted !== id) return; // another cat was clicked meanwhile
      current = id;
      host.setCharacter(next);
      remember(id);
      status.textContent = '';
      mark();
    } catch (error) {
      console.error(error);
      status.textContent = 'พาแมวตัวนี้มาไม่สำเร็จ ลองอีกครั้ง';
    }
  };

  const frame = $<HTMLIFrameElement>('pet');
  const touch = matchMedia('(pointer: coarse)').matches;
  const host = new WebHost(frame, bundle, cats, (id) => void choose(id), innerWidth < 640 ? 1.5 : 2, () => innerHeight - 12, touch);
  window.meo = host.api;
  frame.addEventListener('load', () => host.watchFrame());
  frame.src = './pet/index.html';
  mark();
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
  status.textContent = 'พาแมวมาไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้ง';
});

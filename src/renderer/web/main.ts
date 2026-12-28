import type { Wear } from '@shared/ipc';
import { careSchema, cleanName, DEFAULT_BED, type CareState } from '@shared/settings';
import { z } from 'zod';
import '../pet/api';
import { loadBundle, loadCharacterList, WebHost } from './webHost';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const status = $('status');
const KEY = 'meo-cat';
const NAMES = 'meo-names';
const CARE = 'meo-care';
const SLOTS = { head: 'meo-hat', neck: 'meo-neck', bed: 'meo-bed' } as const;

const remembered = (key: string): string | null => { try { return localStorage.getItem(key); } catch { return null; } };
const remember = (key: string, value: string): void => { try { localStorage.setItem(key, value); } catch { /* private mode: just forget */ } };

const savedCare = (): Record<string, CareState> => {
  try { return z.record(z.string(), careSchema).parse(JSON.parse(remembered(CARE) ?? '{}')); } catch { return {}; }
};

async function start(): Promise<void> {
  const base = new URL('./', location.href).href;
  const cats = await loadCharacterList(base);
  const saved = remembered(KEY);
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
  const nameBox = $<HTMLInputElement>('name');
  const mark = (): void => {
    buttons.forEach((b, id) => {
      b.setAttribute('aria-pressed', String(id === current));
      b.lastChild!.textContent = host.names[id] ?? cats.find((c) => c.id === id)!.name;
    });
    nameBox.value = host.names[current] ?? '';
    nameBox.placeholder = cats.find((c) => c.id === current)!.name;
  };

  const choose = async (id: string): Promise<void> => {
    wanted = id;
    if (id === current) return;
    status.textContent = 'กำลังพามา…';
    try {
      const next = await loadBundle(base, id);
      if (wanted !== id) return; // another cat was clicked meanwhile
      current = id;
      host.setCharacter(next);
      remember(KEY, id);
      status.textContent = '';
      mark();
    } catch (error) {
      console.error(error);
      status.textContent = 'พาตัวนี้มาไม่สำเร็จ ลองอีกครั้ง';
    }
  };

  const frame = $<HTMLIFrameElement>('pet');
  const touch = matchMedia('(pointer: coarse)').matches;
  const host = new WebHost(frame, bundle, cats, (id) => void choose(id), () => $<HTMLInputElement>('name').focus(), (choice) => wear(choice), innerWidth < 640 ? 1.5 : 2, () => innerHeight - 12, touch, savedCare());
  const keepCare = (): void => remember(CARE, JSON.stringify(host.careOfAll()));
  setInterval(keepCare, 30_000);
  addEventListener('pagehide', keepCare);
  try { host.names = z.record(z.string(), z.string()).parse(JSON.parse(remembered(NAMES) ?? '{}')); } catch { /* start without names */ }
  $('naming').addEventListener('submit', (e) => {
    e.preventDefault();
    host.setName(cleanName(nameBox.value));
    remember(NAMES, JSON.stringify(host.names));
    nameBox.blur();
    mark();
  });
  window.meo = host.api;
  frame.addEventListener('load', () => host.watchFrame());
  frame.src = './pet/index.html';
  mark();
  status.textContent = '';

  $('call').addEventListener('click', () => host.call());
  const wardrobe = new Map<string, HTMLButtonElement>();
  const wear = ({ slot, id }: Wear): void => {
    host.wear({ slot, id });
    remember(SLOTS[slot], id ?? '');
    wardrobe.forEach((b, key) => { if (key.startsWith(`${slot}:`)) b.setAttribute('aria-pressed', String(key === `${slot}:${id ?? ''}`)); });
  };
  for (const slot of ['head', 'neck', 'bed'] as const) {
    const items = bundle.accessories.filter((a) => a.def.anchor === slot);
    for (const item of [null, ...items]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'button item';
      button.title = item?.def.name ?? 'ไม่ใส่';
      button.setAttribute('aria-label', button.title);
      if (item) {
        const img = document.createElement('img');
        img.src = item.image;
        img.alt = '';
        button.append(img);
      } else button.textContent = '✕';
      button.addEventListener('click', () => wear({ slot, id: item?.def.id ?? null }));
      wardrobe.set(`${slot}:${item?.def.id ?? ''}`, button);
      $(`wear-${slot}`).append(button);
    }
    const worn = remembered(SLOTS[slot]) ?? (slot === 'bed' ? DEFAULT_BED : null);
    wear({ slot, id: items.find((a) => a.def.id === worn)?.def.id ?? null });
  }
}

start().catch((error: unknown) => {
  console.error(error);
  status.textContent = 'พามาไม่สำเร็จ ลองรีเฟรชหน้านี้อีกครั้ง';
});

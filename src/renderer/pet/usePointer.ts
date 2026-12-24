import { useEffect, type RefObject } from 'react';
import type { MeoPetApi } from '@shared/ipc';
import type { PetStage } from './petStage';

const DRAG_THRESHOLD = 5;
const RUB_REVERSALS = 3;
const RUB_WINDOW_MS = 1400;

interface Options { api: MeoPetApi; stage: PetStage | null; host: RefObject<HTMLElement | null>; onMenu: () => void }

/** Click, drag, rub and right-click on the cat, plus mouse pass-through everywhere else. */
export function usePointer({ api, stage, host, onMenu }: Options): void {
  useEffect(() => {
    if (!stage) return;
    let press: { x: number; y: number; part: 'head' | 'body'; button: number; dragging: boolean } | null = null;
    let menuAt = -Infinity;
    let rub = { x: 0, dir: 0, turns: [] as number[] };

    const overUi = (x: number, y: number): boolean => document.elementFromPoint(x, y)?.closest('[data-hit]') != null;
    const updateHover = (x: number, y: number): void => {
      if (press) return;
      const ui = overUi(x, y);
      const cat = !ui && stage.hitTest(x, y) !== null;
      api.setInteractive(ui || cat);
      if (host.current) host.current.style.cursor = cat ? 'grab' : 'default';
    };

    /** Stroking the head back and forth without pressing a button counts as petting. */
    const trackRub = (e: PointerEvent): void => {
      if (stage.hitTest(e.clientX, e.clientY) !== 'head') return;
      const dx = e.screenX - rub.x;
      if (Math.abs(dx) < 6) return;
      const dir = Math.sign(dx);
      const now = performance.now();
      if (rub.dir !== 0 && dir !== rub.dir) rub.turns.push(now);
      rub.turns = rub.turns.filter((t) => now - t < RUB_WINDOW_MS);
      rub = { x: e.screenX, dir, turns: rub.turns };
      if (rub.turns.length >= RUB_REVERSALS) {
        rub.turns = rub.turns.slice(-1);
        api.action('pet');
      }
    };

    const release = (clicked: boolean): void => {
      const ended = press;
      press = null;
      if (!ended) return;
      if (ended.dragging) api.drag('end');
      else if (ended.button !== 0) return;
      else if (clicked && stage.paused) onMenu(); // it cannot react, so say why
      else if (clicked) api.action(ended.part === 'head' ? 'pet' : 'poke');
    };
    const down = (e: PointerEvent): void => {
      if ((e.button !== 0 && e.button !== 2) || overUi(e.clientX, e.clientY)) return;
      const part = stage.hitTest(e.clientX, e.clientY);
      if (!part) return;
      document.documentElement.setPointerCapture(e.pointerId);
      press = { x: e.screenX, y: e.screenY, part, button: e.button, dragging: false };
      // Opened on the way down: by the time the button is up, the cat may have walked on.
      if (e.button === 2) {
        menuAt = performance.now();
        onMenu();
      }
    };
    const move = (e: PointerEvent): void => {
      if (press && e.buttons === 0) release(false); // the button was released where we could not see it
      if (!press) {
        updateHover(e.clientX, e.clientY);
        trackRub(e);
      } else if (press.button === 0 && !press.dragging && Math.hypot(e.screenX - press.x, e.screenY - press.y) > DRAG_THRESHOLD) {
        press.dragging = true;
        api.drag('start');
      }
    };
    const up = (e: PointerEvent): void => { if (e.button === press?.button) release(true); };
    const cancel = (): void => release(false);
    const context = (e: MouseEvent): void => {
      e.preventDefault();
      // Long press on a touch screen; a mouse has already been handled.
      if (performance.now() - menuAt > 1500 && stage.hitTest(e.clientX, e.clientY)) onMenu();
    };

    window.addEventListener('pointerdown', down);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', cancel);
    window.addEventListener('contextmenu', context);
    window.addEventListener('lostpointercapture', cancel);
    let traced = '';
    const trace = (e: Event): void => {
      const p = e as PointerEvent;
      const line = `${e.type} ${p.button}/${p.buttons} ${p.pointerType ?? ''}`;
      if (line !== traced) api.trace(`${line} at ${Math.round(p.clientX)},${Math.round(p.clientY)} part ${stage.hitTest(p.clientX, p.clientY)} ui ${overUi(p.clientX, p.clientY)} press ${press ? `${press.button}${press.dragging ? ' dragging' : ''}` : 'none'}`);
      traced = line;
    };
    const TRACED = ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'gotpointercapture', 'lostpointercapture', 'mousedown', 'mouseup', 'contextmenu'];
    for (const type of TRACED) window.addEventListener(type, trace, true);
    const offCursor = api.onCursor((p) => {
      if (p) updateHover(p.x, p.y);
      else if (press && !press.dragging) press = null; // left without ever letting go, as far as we were told
    });
    return () => {
      release(false);
      for (const type of TRACED) window.removeEventListener(type, trace, true);
      window.removeEventListener('pointerdown', down);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', cancel);
      window.removeEventListener('contextmenu', context);
      window.removeEventListener('lostpointercapture', cancel);
      offCursor();
    };
  }, [api, stage, host, onMenu]);
}

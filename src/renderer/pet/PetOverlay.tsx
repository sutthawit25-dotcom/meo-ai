import { useCallback, useEffect, useRef, useState } from 'react';
import type { OverlayLayout, PetInit } from '@shared/ipc';
import type { PetView, UserAction } from '@shared/pet';
import { PetStage } from './petStage';
import { QuickActions } from './QuickActions';
import { SpeechBubble } from './SpeechBubble';
import { petApi } from './api';
import { usePointer } from './usePointer';

const MENU_MS = 6000;

export function PetOverlay({ init }: { init: PetInit }) {
  const api = petApi();
  const host = useRef<HTMLDivElement>(null);
  const [stage, setStage] = useState<PetStage | null>(null);
  const [view, setView] = useState<PetView>(init.view);
  const [layout, setLayout] = useState<OverlayLayout>(init.layout);
  const [menu, setMenu] = useState(0); // 0 = closed, otherwise the time it was opened

  useEffect(() => {
    let live = true;
    let created: PetStage | null = null;
    let latestView = init.view;
    let latestLayout = init.layout;
    const offView = api.onView((v) => { latestView = v; setView(v); created?.setView(v); });
    const offLayout = api.onLayout((l) => { latestLayout = l; setLayout(l); created?.setLayout(l); });
    const onResize = (): void => created?.setLayout(latestLayout); // also fires when the display scaling changes
    window.addEventListener('resize', onResize);
    PetStage.create(host.current!, init.bundle, init.layout, init.view, api.frame, api.windowX).then((s) => {
      if (!live) return s.destroy();
      created = s;
      s.setLayout(latestLayout);
      s.setView(latestView);
      setStage(s);
    }).catch((error: unknown) => api.log(String(error)));
    return () => {
      live = false;
      offView();
      offLayout();
      window.removeEventListener('resize', onResize);
      created?.destroy();
    };
  }, [api, init]);

  const toggleMenu = useCallback(() => setMenu((m) => (m ? 0 : Date.now())), []);
  usePointer({ api, stage, host, onMenu: toggleMenu });

  const dragged = view.state === 'DRAGGED';
  useEffect(() => { if (dragged) setMenu(0); }, [dragged]);
  useEffect(() => {
    if (!menu) return;
    const timer = setTimeout(() => setMenu(0), MENU_MS);
    return () => clearTimeout(timer);
  }, [menu]);

  const act = (action: UserAction): void => { api.action(action); setMenu(0); };
  const below = layout.ui === 'below';
  const spriteTop = layout.foot.y - init.bundle.manifest.origin.y * layout.scale;

  return (
    <div ref={host} className="font-pet relative h-full w-full">
      <div
        className={`pointer-events-none absolute inset-x-0 z-10 flex justify-center ${below ? 'items-start' : 'items-end'}`}
        style={below ? { top: layout.foot.y + 10, bottom: 0 } : { top: 0, height: Math.max(0, spriteTop + 2) }}
      >
        {menu && !view.paused ? (
          <div className="pointer-events-auto"><QuickActions bundle={init.bundle} state={view.state} onAction={act} onMore={() => { setMenu(0); api.openMenu(); }} /></div>
        ) : view.say ? <SpeechBubble text={view.say} /> : null}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import type { OverlayLayout, PetInit } from '@shared/ipc';
import type { PetView, UserAction } from '@shared/pet';
import { PetStage } from './petStage';
import { QuickActions } from './QuickActions';
import { SpeechBubble } from './SpeechBubble';
import { Wardrobe } from './Wardrobe';
import { FoodPicker } from './FoodPicker';
import { PausedCard } from './PausedCard';
import { CatPicker } from './CatPicker';
import { petApi } from './api';
import { usePointer } from './usePointer';

const MENU_MS = 8000;

interface Props { init: PetInit; plain: boolean; onLost: () => void }

/** `plain`: draw without the graphics card. */
export function PetOverlay({ init, plain, onLost }: Props) {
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
    const offTravel = api.onTravel((d) => created?.setTravel(d));
    const onResize = (): void => created?.setLayout(latestLayout); // also fires when the display scaling changes
    window.addEventListener('resize', onResize);
    PetStage.create(host.current!, init.bundle, init.layout, init.view, api.frame, api.windowX, plain, () => { if (live) onLost(); }).then((s) => {
      if (!live) return s.destroy();
      created = s;
      s.setLayout(latestLayout);
      s.setView(latestView);
      setStage(s);
    }).catch((error: unknown) => {
      api.log(String(error));
      if (live && !plain) onLost();
    });
    return () => {
      live = false;
      offView();
      offLayout();
      offTravel();
      window.removeEventListener('resize', onResize);
      created?.destroy();
    };
  }, [api, init, plain, onLost]);

  const [panel, setPanel] = useState<'actions' | 'foods' | 'cats' | 'wardrobe'>('actions');
  const show = (next: typeof panel): void => { setPanel(next); setMenu(Date.now()); };
  const toggleMenu = useCallback(() => { setPanel('actions'); setMenu((m) => (m ? 0 : Date.now())); }, []);
  usePointer({ api, stage, host, onMenu: toggleMenu });

  const dragged = view.state === 'DRAGGED';
  useEffect(() => { if (dragged) setMenu(0); }, [dragged]);
  useEffect(() => {
    api.attend(menu > 0);
    if (!menu) return;
    const timer = setTimeout(() => setMenu(0), MENU_MS);
    return () => clearTimeout(timer);
  }, [api, menu]);
  /** The menu stays for as long as the hand is on it. */
  const keepOpen = (): void => setMenu((m) => (m && Date.now() - m > 1000 ? Date.now() : m));

  const act = (action: UserAction): void => { api.action(action); setMenu(0); };
  const below = layout.ui === 'below';
  // Just above the ears of this cat (with room for a hop), whatever the frame size.
  const { origin, animations } = init.bundle.manifest;
  const spriteTop = layout.foot.y - Math.min(origin.y, origin.y - animations['idle']!.anchors[0]!.head[1] + 18) * layout.scale;

  return (
    <div ref={host} className="font-pet relative h-full w-full">
      <div
        className={`pointer-events-none absolute inset-x-0 z-10 flex justify-center ${below ? 'items-start' : 'items-end'}`}
        style={{ paddingLeft: layout.clip.left, paddingRight: layout.clip.right, ...(below ? { top: layout.foot.y + 10, bottom: 0 } : { top: 0, height: Math.max(0, spriteTop + 2) }) }}
      >
        {menu ? (
          <div className="pointer-events-auto" onPointerMove={keepOpen}>{view.paused
            ? <PausedCard name={layout.name} onResume={() => { setMenu(0); api.resume(); }} onMore={() => { setMenu(0); api.openMenu(); }} />
            : panel === 'cats'
            ? <CatPicker characters={init.characters} current={init.bundle.manifest.id} onPick={(id) => { setMenu(0); api.selectCharacter(id); }} />
            : panel === 'wardrobe'
              ? <Wardrobe accessories={init.bundle.accessories} hat={layout.hat} neck={layout.neck} bed={layout.bed} onWear={(choice) => { setMenu(Date.now()); api.wear(choice); }} />
            : panel === 'foods'
              ? <FoodPicker bundle={init.bundle} onFeed={(food) => { setMenu(0); api.feed(food); }} />
            : <QuickActions care={layout.care} update={layout.update} onUpdate={() => { setMenu(0); api.update(); }} onFood={() => show('foods')} name={layout.name} onName={() => { setMenu(0); api.askName(); }} bundle={init.bundle} state={view.state} onAction={act} onPickCat={() => show('cats')} onDress={() => show('wardrobe')} onMore={() => { setMenu(0); api.openMenu(); }} />}</div>
        ) : view.say ? <SpeechBubble text={view.say} /> : null}
      </div>
    </div>
  );
}

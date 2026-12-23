import { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PetInit } from '@shared/ipc';
import { petApi } from './api';
import { PetOverlay } from './PetOverlay';
import './styles.css';

const api = petApi();
window.addEventListener('error', (e) => api.log(e.message));
window.addEventListener('unhandledrejection', (e) => api.log(String(e.reason)));

/** Remounts the overlay whenever another cat is chosen or the graphics card is lost. */
function App({ first }: { first: PetInit }) {
  const [init, setInit] = useState(first);
  const [plain, setPlain] = useState(false);
  const refresh = useCallback(() => { api.init().then(setInit).catch((e: unknown) => api.log(String(e))); }, []);
  useEffect(() => api.onCharacter(refresh), [refresh]);
  /** The graphics card gave up: carry on without it rather than leaving an invisible cat. */
  const onLost = useCallback(() => {
    api.log('graphics lost, drawing without the graphics card');
    api.init().then((next) => { setInit(next); setPlain(true); }).catch((e: unknown) => api.log(String(e)));
  }, []);
  return <PetOverlay key={`${init.bundle.manifest.id}/${plain}`} init={init} plain={plain} onLost={onLost} />;
}

const init = await api.init();
createRoot(document.getElementById('root')!).render(<App first={init} />);

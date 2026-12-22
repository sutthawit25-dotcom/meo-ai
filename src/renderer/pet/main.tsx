import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import type { PetInit } from '@shared/ipc';
import { petApi } from './api';
import { PetOverlay } from './PetOverlay';
import './styles.css';

const api = petApi();
window.addEventListener('error', (e) => api.log(e.message));
window.addEventListener('unhandledrejection', (e) => api.log(String(e.reason)));

/** Remounts the overlay whenever another cat is chosen. */
function App({ first }: { first: PetInit }) {
  const [init, setInit] = useState(first);
  useEffect(() => api.onCharacter(() => {
    api.init().then(setInit).catch((e: unknown) => api.log(String(e)));
  }), []);
  return <PetOverlay key={init.bundle.manifest.id} init={init} />;
}

const init = await api.init();
createRoot(document.getElementById('root')!).render(<App first={init} />);

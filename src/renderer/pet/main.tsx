import { createRoot } from 'react-dom/client';
import { petApi } from './api';
import { PetOverlay } from './PetOverlay';
import './styles.css';

const api = petApi();
window.addEventListener('error', (e) => api.log(e.message));
window.addEventListener('unhandledrejection', (e) => api.log(String(e.reason)));

const init = await api.init();
createRoot(document.getElementById('root')!).render(<PetOverlay init={init} />);

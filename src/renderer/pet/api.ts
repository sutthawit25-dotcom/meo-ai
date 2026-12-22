import type { MeoPetApi } from '@shared/ipc';

declare global {
  interface Window { meo?: MeoPetApi }
}

/** Electron's preload provides the API; on the web page the surrounding page does. */
export function petApi(): MeoPetApi {
  const api = window.meo ?? (window.parent !== window ? (window.parent as Window).meo : undefined);
  if (!api) throw new Error('MEO API is not available');
  return api;
}

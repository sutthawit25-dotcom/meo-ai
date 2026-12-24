import { contextBridge, ipcRenderer, type IpcRendererEvent } from 'electron';
import type { MeoNameApi, MeoPetApi } from '@shared/ipc';

// Types only from @shared/ipc: importing its schemas would pull zod into the preload.
const listen = <T>(channel: string) => (fn: (value: T) => void) => {
  const handler = (_event: IpcRendererEvent, value: T): void => fn(value);
  ipcRenderer.on(channel, handler);
  return () => { ipcRenderer.off(channel, handler); };
};

const api: MeoPetApi = {
  init: () => ipcRenderer.invoke('pet:init'),
  onView: listen('pet:view'),
  onLayout: listen('pet:layout'),
  onCursor: listen('pet:cursor'),
  onTravel: listen('pet:travel'),
  frame: () => ipcRenderer.send('pet:frame'),
  setInteractive: (on) => ipcRenderer.send('pet:interactive', on),
  action: (action) => ipcRenderer.send('pet:action', action),
  feed: (food) => ipcRenderer.send('pet:feed', food),
  drag: (phase) => ipcRenderer.send('pet:drag', phase),
  attend: (on) => ipcRenderer.send('pet:attend', on),
  resume: () => ipcRenderer.send('pet:resume'),
  selectCharacter: (id) => ipcRenderer.send('pet:select', id),
  wear: (choice) => ipcRenderer.send('pet:wear', choice),
  askName: () => ipcRenderer.send('pet:ask-name'),
  onCharacter: listen('pet:character'),
  update: () => ipcRenderer.send('pet:update'),
  openMenu: () => ipcRenderer.send('pet:menu'),
  windowX: () => window.screenX,
  trace: (what) => ipcRenderer.send('pet:trace', what),
  log: (message) => ipcRenderer.send('pet:log', message),
};

const naming: MeoNameApi = {
  init: () => ipcRenderer.invoke('name:init'),
  save: (name) => ipcRenderer.send('name:save', name),
};

contextBridge.exposeInMainWorld('meo', api);
contextBridge.exposeInMainWorld('meoName', naming);

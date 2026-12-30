import { contextBridge, ipcRenderer } from 'electron';
import type { AppState, Command } from './contracts';
const view = process.argv.find(a => a.startsWith('--view='))?.slice(7) ?? 'studio';
contextBridge.exposeInMainWorld('desktop', Object.freeze({ view, invoke: (command: Command) => ipcRenderer.invoke('command', command),
  onDraftCheck: (check: (destination?: import('../domain/preset').Preset) => Promise<boolean>) => {
    if (view !== 'studio') return () => {};
    const listener = async (_event: unknown, id: number, destination?: import('../domain/preset').Preset) => {
      let allowed = false;
      try { allowed = await check(destination); }
      finally { ipcRenderer.send('draft-answer', id, allowed); }
    };
    ipcRenderer.on('check-draft', listener);
    ipcRenderer.send('draft-ready');
    return () => ipcRenderer.removeListener('check-draft', listener);
  },
  onQuickHidden: (callback: () => void) => { const listener = () => callback(); ipcRenderer.on('quick-hidden', listener); return () => ipcRenderer.removeListener('quick-hidden', listener); },
  subscribe: (callback: (state: AppState) => void) => { const listener = (_event: unknown, state: AppState) => callback(state); ipcRenderer.on('state', listener); return () => ipcRenderer.removeListener('state', listener); } }));

import { contextBridge, ipcRenderer } from 'electron';
import type { Command, DeviceSnapshot } from './contracts';
contextBridge.exposeInMainWorld('hardware', { receive: (callback: (id: number, command: Command) => void) => ipcRenderer.on('hardware-command', (_event, id, command) => callback(id, command)), reply: (id: number, result: unknown) => ipcRenderer.send('hardware-result', id, result), state: (connection: string, model: string | null, snapshot?: DeviceSnapshot) => ipcRenderer.send('hardware-state', { connection, model, snapshot }) });

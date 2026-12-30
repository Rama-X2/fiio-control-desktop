import type { Preset } from '../domain/preset';
import type { Settings } from '../domain/settings';
import type { ConnectionState } from '../hardware/session';
export interface DeviceSnapshot { slot: number; preset: Preset }
export interface AppState { applyingProfile?: number; unconfirmedProfile?: number; workspacePreset?: Preset; workspaceRevision?: number; workspaceLive?: boolean; profileNumber?: number; attachedPreset?: Preset; slot?: number; openPresetId?: string; network?: 'checking' | 'online' | 'offline' | 'unreachable'; presets: Preset[]; settings: Settings; connection: ConnectionState; model: string | null; activePreset: string | null; eq: boolean | null; busy: boolean; account: { name: string; status: string }; dataMode: string; globalGain?: number; hotkeyConflicts?: string[]; osdSequence?: number; osd?: string }
export interface Command { type: string; value?: unknown }
export interface Reply { ok: boolean; error?: string; state: AppState; value?: unknown }
export interface DesktopBridge { invoke(command: Command): Promise<Reply>; subscribe(callback: (state: AppState) => void): () => void; onQuickHidden(callback: () => void): () => void; onDraftCheck(callback: (destination?: Preset) => Promise<boolean>): () => void; view: string }
declare global { interface Window { desktop: DesktopBridge; hardware: { receive(callback: (id: number, command: Command) => void): void; reply(id: number, result: unknown): void; state(connection: ConnectionState, model: string | null, snapshot?: DeviceSnapshot): void } } }

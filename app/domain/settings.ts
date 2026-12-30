import { finite, record } from './preset';
export const accents = ['#d32d4f', '#6558dc', '#307abf', '#178266', '#b67b18', '#c34d80'] as const;
export interface Appearance { theme: 'dark' | 'light'; accent: string; wallpaper: string | null; blur: number }
export interface Settings { version: 1; locale: 'en' | 'id'; studio: Appearance; quick: Appearance; followStudio: boolean; startMinimized: boolean; startup: boolean; hotkeys: Record<string, string>; favorites: string[]; hiddenQuickPresets: string[]; removedFactoryPresets: string[] }
export function defaultSettings(): Settings { return { version: 1, locale: 'en', followStudio: true, studio: { theme: 'light', accent: accents[0], wallpaper: null, blur: 12 }, quick: { theme: 'light', accent: accents[0], wallpaper: null, blur: 12 }, startMinimized: false, startup: false, hotkeys: {}, favorites: [], hiddenQuickPresets: [], removedFactoryPresets: [] }; }
export function validateSettings(input: unknown): Settings {
  const v = record(input); const d = defaultSettings();
  if (v.version !== 1 || !['en', 'id'].includes(v.locale as string) || typeof v.startMinimized !== 'boolean' || typeof v.startup !== 'boolean') throw new Error('invalid-settings');
  const appearance = (value: unknown): Appearance => { const a = record(value); if (!['dark', 'light'].includes(a.theme as string) || (typeof a.accent !== 'string' || !/^#[a-f0-9]{6}$/i.test(a.accent)) || (a.wallpaper !== null && (typeof a.wallpaper !== 'string' || !/^[a-f0-9]{64}\.(png|jpg|webp)$/.test(a.wallpaper)))) throw new Error('invalid-appearance'); return { theme: a.theme as Appearance['theme'], accent: a.accent as string, wallpaper: a.wallpaper as string | null, blur: finite(a.blur, 0, 40) }; };
  const removed = v.removedFactoryPresets ?? [];
  if (!Array.isArray(removed) || removed.length > 11000 || removed.some(id => typeof id !== 'string' || !/^builtin-[a-zA-Z0-9_-]{1,72}$/.test(id))) throw new Error('invalid-removed-presets');
  const hidden = v.hiddenQuickPresets ?? [];
  if (!Array.isArray(hidden) || hidden.length > 11000 || hidden.some(id => typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id))) throw new Error('invalid-hidden-presets');
  const hotkeys = record(v.hotkeys); if (Object.keys(hotkeys).length > 30 || Object.values(hotkeys).some(x => typeof x !== 'string' || x.length > 80)) throw new Error('invalid-hotkeys');
  if (!Array.isArray(v.favorites) || v.favorites.length > 9 || v.favorites.some(x => typeof x !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(x))) throw new Error('invalid-favorites');
  return { ...d, removedFactoryPresets:[...new Set<string>(removed)], hiddenQuickPresets:[...new Set<string>(hidden)], followStudio: v.followStudio !== false, locale: v.locale as Settings['locale'], studio: appearance(v.studio), quick: appearance(v.quick), startMinimized: v.startMinimized, startup: v.startup, hotkeys: { ...hotkeys } as Record<string, string>, favorites: [...v.favorites] as string[] };
}

export function accentText(color: string): string {
  const [r, g, b] = [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16) / 255)
    .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
  return .2126 * r! + .7152 * g! + .0722 * b! > .179 ? '#101116' : '#ffffff';
}

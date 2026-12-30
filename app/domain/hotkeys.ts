export const defaultHotkeys: Record<string, string> = {
  ...Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`favorite.${i + 1}`, `Control+Alt+${i + 1}`])),
  'preset.next': 'Control+Alt+Right', 'preset.previous': 'Control+Alt+Left',
  'eq.toggle': 'Control+Alt+E', 'dac.mute': 'Control+Alt+M',
  'dac.gain-up': 'Control+Alt+Up', 'dac.gain-down': 'Control+Alt+Down',
  'dac.volume-up': 'Control+Alt+Shift+Up', 'dac.volume-down': 'Control+Alt+Shift+Down',
  'window.quick': 'Control+Alt+Q', 'window.studio': 'Control+Alt+S',
};
export interface ShortcutRegistry { register(accelerator: string, callback: () => void): boolean; unregisterAll(): void }
export function registerHotkeys(api: ShortcutRegistry, configured: Record<string, string>, invoke: (command: string) => void): string[] {
  api.unregisterAll(); const failed: string[] = []; const used = new Set<string>();
  for (const [command, accelerator] of Object.entries({ ...defaultHotkeys, ...configured })) {
    if (!Object.hasOwn(defaultHotkeys, command) || !accelerator) continue;
    const normalized = accelerator.toLowerCase().replaceAll('ctrl', 'control');
    if (used.has(normalized)) { failed.push(command); continue; } used.add(normalized);
    try { if (!api.register(accelerator, () => invoke(command))) failed.push(command); } catch { failed.push(command); }
  }
  return failed;
}

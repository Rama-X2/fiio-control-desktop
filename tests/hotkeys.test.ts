import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHotkeys } from '../app/domain/hotkeys';
test('hotkey registration reports conflicts and dispatches the same command identifiers', () => {
  const callbacks = new Map<string, () => void>(); const commands: string[] = [];
  const failed = registerHotkeys({ unregisterAll: () => callbacks.clear(), register: (key, callback) => { if (key === 'Control+Alt+M') return false; callbacks.set(key, callback); return true; } }, { 'favorite.2': 'Control+Alt+1' }, command => commands.push(command));
  assert.ok(failed.includes('favorite.2')); assert.ok(failed.includes('dac.mute')); callbacks.get('Control+Alt+1')!(); assert.deepEqual(commands, ['favorite.1']); assert.ok(callbacks.has('Control+Alt+Q'));
});

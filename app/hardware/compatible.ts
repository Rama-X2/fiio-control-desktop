import { validatePreset, type Preset } from '../domain/preset';
import { ja11, simulatorEntry } from './registry';

export function canApplyPreset(p: Preset, model: string | null): boolean {
  const caps = (model === ja11.model ? ja11 : model === simulatorEntry.model ? simulatorEntry : undefined)?.capabilities;
  if (!caps || p.bands.length !== caps.bandCount || p.bands.some(b => !b.enabled)) return false;
  try { validatePreset(p,caps); return true; } catch { return false; }
}

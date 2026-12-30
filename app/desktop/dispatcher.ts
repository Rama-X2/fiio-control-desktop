import { loadLibrary } from '../domain/builtins';
import { canApplyPreset } from '../hardware/compatible';
import { localProfileId, newLocalProfile, newPreset, record, samePresetEdits, validatePreset, type Preset } from '../domain/preset';
import { validateSettings } from '../domain/settings';
import type { Repository } from './repository';
import type { AppState, Command, Reply } from './contracts';
import { randomUUID } from 'node:crypto';
export class CommandDispatcher {
  private tail = Promise.resolve();
  constructor(readonly state: AppState, private repository: Repository, private hardware: (command: Command) => Promise<unknown>, private changed: () => void, private extension: (command: Command) => Promise<unknown> = async () => { throw new Error('unsupported-command'); }) {}
  dispatch(input: unknown): Promise<Reply> {
    let command: Command;
    try { const c = record(input); if (typeof c.type !== 'string' || c.type.length > 60 || JSON.stringify(c).length > 2000000) throw new Error('invalid-command'); command = { type: c.type, value: c.value }; } catch { return Promise.resolve({ ok: false, error: 'invalid-command', state: this.state }); }
    if (command.type === 'state') return Promise.resolve({ ok: true, state: this.state });
    const result = this.tail.then(async (): Promise<Reply> => {
      // Publishing the old settings before the save finishes briefly restores
      // the previous wallpaper or checkbox in both renderers.
      const appearanceCommand = ['settings.save','wallpaper.set','wallpaper.read','workspace.draft'].includes(command.type);
      if (!appearanceCommand) { this.state.busy = true; this.changed(); }
      const initialDevice = this.state.attachedPreset;
      try {
        let value: unknown;
        switch (command.type) {
          case 'workspace.profile': {
            if (typeof command.value !== 'number') throw new Error('invalid-profile');
            localProfileId(command.value);
            this.state.profileNumber = command.value;
            break;
          }
          case 'workspace.switch-profile':
          case 'workspace.load-profile': {
            if (typeof command.value !== 'number') throw new Error('invalid-profile');
            const id = localProfileId(command.value);
            let profile = this.state.presets.find(p => p.id === id);
            const readyJa11 = this.state.connection === 'ready' && this.state.model === 'JadeAudio JA11';
            const applyOnSelect = readyJa11 && command.type === 'workspace.switch-profile';
            const session = this.state.attachedPreset;
            this.state.unconfirmedProfile = undefined;
            if (applyOnSelect) {
              this.state.applyingProfile = command.value;
              this.changed();
            }
            if (readyJa11 && !this.state.presets.some(p => p.id === localProfileId(1)) && (applyOnSelect || command.value === 1)) {
              const original = await this.readLocalUser1(applyOnSelect);
              if (original) {
                if (applyOnSelect) await this.savePreset(original);
                if (command.value === 1) profile = original;
              } else if (applyOnSelect) throw new Error('readback-failed');
            }
            profile ??= newLocalProfile(command.value);
            if (applyOnSelect) {
              if (!canApplyPreset(profile, this.state.model)) throw new Error('unsupported-band-layout');
              if (this.state.connection !== 'ready' || this.state.attachedPreset !== session) throw new Error('device-not-ready');
              await this.apply(profile);
              break;
            }
            this.replaceWorkspace(profile, false);
            break;
          }
          case 'workspace.draft': {
            const draft = record(command.value);
            if (draft.revision !== this.state.workspaceRevision) break;
            const preset = validatePreset(draft.preset);
            const profile = /^ja11-local-user-([1-5])$/.exec(preset.id);
            if (profile) {
              if (preset.id !== this.state.workspacePreset?.id) throw new Error('invalid-profile');
              if (!canApplyPreset(preset, 'JadeAudio JA11')) throw new Error('unsupported-band-layout');
              await this.savePreset(preset);
            }
            if (draft.revision === this.state.workspaceRevision) {
              if (this.state.activePreset === preset.id && !samePresetEdits(preset, this.state.workspacePreset)) this.state.activePreset = null;
              this.state.workspacePreset = preset;
              this.state.workspaceLive = draft.live === true;
            }
            break;
          }
          case 'workspace.load': {
            const preset = this.state.presets.find(p => p.id === command.value);
            if (!preset) throw new Error('preset-missing');
            this.replaceWorkspace(preset, false);
            break;
          }
          case 'preset.create': {
            const preset = validatePreset(command.value);
            preset.id = randomUUID();
            preset.source = 'local';
            preset.updatedAt = new Date().toISOString();
            await this.savePreset(preset);
            this.replaceWorkspace(preset,false);
            value = preset;
            break;
          }
          case 'quick.list-visible':
          case 'quick.factory-visible': {
            const {id,visible} = record(command.value);
            if (typeof visible !== 'boolean') throw new Error('invalid-preset');
            const hidden = new Set(this.state.settings.hiddenQuickPresets);
            if (command.type === 'quick.list-visible' && id === undefined) {
              hidden.clear();
              if (!visible) for (const preset of this.state.presets) hidden.add(preset.id);
            } else {
              if (typeof id !== 'string' || !this.state.presets.some(p=>p.id===id)) throw new Error('invalid-preset');
              if (visible) hidden.delete(id); else hidden.add(id);
            }
            const settings = {...this.state.settings, hiddenQuickPresets:[...hidden]};
            await this.repository.settings.write(settings);
            this.state.settings = settings;
            break;
          }
          case 'wallpaper.set': {
            const {target,id} = record(command.value);
            if (target !== 'studio' && target !== 'quick') throw new Error('invalid-appearance');
            const settings = validateSettings({...this.state.settings, [target]:{...this.state.settings[target], wallpaper:id}});
            await this.repository.settings.write(settings);
            this.state.settings = settings;
            break;
          }
          case 'preset.save': { const preset = validatePreset(command.value); if (preset.id.startsWith('builtin-')) { preset.id = randomUUID(); preset.source = 'local'; } await this.savePreset(preset); value = preset; break; }
          case 'preset.restore-factory': {
            const settings = {...this.state.settings, removedFactoryPresets: []};
            await this.repository.settings.write(settings);
            this.state.settings = settings;
            this.state.presets = loadLibrary(this.state.presets, []);
            break;
          }
          case 'preset.remove-factory':
          case 'preset.delete': {
            const removed = this.state.presets.filter(p => command.type === 'preset.remove-factory'
              ? p.id.startsWith('builtin-') : p.id === command.value);
            if (!removed.length) throw new Error('preset-missing');
            const ids = new Set(removed.map(p => p.id));
            const factoryIds = removed.filter(p => p.id.startsWith('builtin-')).map(p => p.id);
            const previous = this.state.settings;
            const settings = {...previous,
              removedFactoryPresets: [...new Set([...previous.removedFactoryPresets, ...factoryIds])],
              favorites: previous.favorites.filter(id => !ids.has(id)),
              hiddenQuickPresets: previous.hiddenQuickPresets.filter(id => !ids.has(id))};
            await this.repository.settings.write(settings);
            this.state.settings = settings;
            const next = this.state.presets.filter(p => !ids.has(p.id));
            if (!factoryIds.length) await this.repository.presets.write(next.filter(p => !p.id.startsWith('builtin-')));
            this.state.presets = next;
            if (this.state.activePreset && ids.has(this.state.activePreset)) this.state.activePreset = null;
            if (this.state.workspacePreset && ids.has(this.state.workspacePreset.id)) {
              const draft = newPreset();
              if (this.state.model === 'JadeAudio JA11') { draft.model = this.state.model; draft.bands = newLocalProfile(1).bands; }
              this.replaceWorkspace(draft,false);
            }
            break;
          }
          case 'settings.save': {
            const settings = validateSettings(command.value);
            // These fields have dedicated commands. A queued theme or shortcut
            // change may still contain the values from before a wallpaper clear.
            settings.studio.wallpaper = this.state.settings.studio.wallpaper;
            settings.quick.wallpaper = this.state.settings.quick.wallpaper;
            settings.removedFactoryPresets = this.state.settings.removedFactoryPresets;
            settings.hiddenQuickPresets = this.state.settings.hiddenQuickPresets;
            await this.repository.settings.write(settings);
            this.state.settings = settings;
            value = await this.extension({ type: 'settings.changed' });
            break;
          }
          case 'preset.apply': { await this.apply(command.value); break; }
          case 'device.preview': {
            const preview = record(command.value);
            if ('revision' in preview && preview.revision !== this.state.workspaceRevision) break;
            await this.ready();
            const session = this.state.attachedPreset;
            const preset = validatePreset(await this.hardware(command));
            this.checkSession(session);
            this.state.globalGain = preset.preamp; this.state.eq = true; this.state.slot = 3;
            const intended = validatePreset(preview.preset);
            this.state.activePreset = samePresetEdits(intended, this.state.workspacePreset) ? intended.id : null;
            this.state.unconfirmedProfile = undefined;
            break;
          }
          case 'preset.next': case 'preset.previous': {
            const compatible = this.state.presets.filter(p => canApplyPreset(p,this.state.model)).map(p=>p.id);
            const favorites = this.state.settings.favorites.filter(id=>compatible.includes(id));
            const list = favorites.length ? favorites : compatible; if (!list.length) throw new Error('preset-missing');
            const current = list.indexOf(this.state.activePreset ?? ''); const index = current < 0 ? 0 : (current + (command.type === 'preset.next' ? 1 : -1) + list.length) % list.length; await this.apply(list[index]); break;
          }
          case 'eq.toggle': await this.ready(); this.state.eq = await this.hardware(command) as boolean;
            if (this.state.model === 'JadeAudio JA11') {
              this.state.slot = await this.hardware({type:'device.slot'}) as number;
              if (this.state.eq) await this.syncDeviceWorkspace();
            }
            break;
          case 'device.read-preset': {
            value=await this.hardware(command);
            this.state.globalGain=validatePreset(value).preamp;
            if (this.state.model === 'JadeAudio JA11') this.state.eq = (this.state.slot = await this.hardware({type:'device.slot'}) as number) !== 4;
            break;
          }
          case 'device.slot': case 'device.select-slot':
            value=await this.hardware(command);
            this.state.slot=value as number; this.state.eq=value!==4; if (command.type === 'device.select-slot') {
              this.state.activePreset=null;
              if (value !== 4 && this.state.model === 'JadeAudio JA11') await this.syncDeviceWorkspace();
            }
            break;
           case 'device.simulator': case 'device.disconnect': case 'device.scan': value = await this.hardware(command); break;
          case 'dac.gain-up': case 'dac.gain-down': await this.ready(); this.state.globalGain = await this.hardware(command) as number; this.state.activePreset=null; if(this.state.model==='JadeAudio JA11') {
              this.state.slot=3; this.state.eq=true; await this.syncDeviceWorkspace();
            } else if (this.state.workspacePreset && this.state.workspaceLive) {
              this.replaceWorkspace({...this.state.workspacePreset,preamp:this.state.globalGain}, true);
            }
            break;
          case 'dac.mute': case 'dac.volume-up': case 'dac.volume-down': await this.ready(); throw new Error('capability-unavailable');
          default: if (/^favorite\.[1-9]$/.test(command.type)) { await this.apply(this.state.settings.favorites[Number(command.type.split('.')[1]) - 1]); } else value = await this.extension(command);
        }
        return { ok: true, state: this.state, value };
      } catch (error) {
        if (this.state.applyingProfile !== undefined && this.state.connection === 'ready' && this.state.attachedPreset === initialDevice) {
          this.state.unconfirmedProfile = this.state.applyingProfile;
        }
        return { ok: false, error: error instanceof Error && /^[a-z][a-z0-9-]{0,60}$/.test(error.message) ? error.message : 'operation-failed', state: this.state };
      } finally {
        this.state.applyingProfile = undefined;
        this.state.busy = false;
        if (command.type !== 'wallpaper.read') this.changed();
      }
    });
    this.tail = result.then(() => {}, () => {}); return result;
  }
  private async savePreset(preset: Preset) {
    const next = [...this.state.presets.filter(p => p.id !== preset.id), preset];
    await this.repository.presets.write(next.filter(p => !p.id.startsWith('builtin-')));
    this.state.presets = next;
  }
  private async readLocalUser1(includeInactive: boolean) {
    const attached = this.state.attachedPreset;
    const result = await this.hardware({type:'device.read-active-user1',value:includeInactive});
    if (this.state.connection !== 'ready' || this.state.attachedPreset !== attached) throw new Error('device-not-ready');
    if (result === null) return null;
    const preset = validatePreset(result);
    if (!canApplyPreset(preset, this.state.model)) throw new Error('readback-failed');
    return {...newLocalProfile(1), preamp:preset.preamp, bands:preset.bands};
  }
  private replaceWorkspace(preset: Preset, live: boolean) {
    this.state.unconfirmedProfile = undefined;
    this.state.workspacePreset = preset;
    this.state.workspaceLive = live;
    this.state.workspaceRevision = (this.state.workspaceRevision ?? 0) + 1;
    const profile = /^ja11-local-user-([1-5])$/.exec(preset.id);
    if (profile) this.state.profileNumber = Number(profile[1]);
  }
  private async syncDeviceWorkspace() {
    const session = this.state.attachedPreset;
    const preset = validatePreset(await this.hardware({type:'device.read-preset'}));
    this.checkSession(session);
    this.state.globalGain = preset.preamp;
    this.replaceWorkspace(preset,true);
  }
  private async ready(): Promise<void> { if (this.state.connection !== 'ready') throw new Error('device-not-ready'); }
  private checkSession(attached: AppState['attachedPreset']) {
    if (this.state.connection !== 'ready' || this.state.attachedPreset !== attached) throw new Error('device-not-ready');
  }
  private async apply(id: unknown): Promise<void> {
    const preset = typeof id === 'object' && id ? validatePreset(id) : this.state.presets.find(p => p.id === id);
    if (!preset) throw new Error('preset-missing');
    await this.ready();
    const session = this.state.attachedPreset;
    this.state.activePreset = null;
    await this.hardware({ type: 'preset.apply', value: preset });
    this.checkSession(session);
    if (this.state.model === 'JadeAudio JA11') this.state.slot = 3;
    this.replaceWorkspace(preset,true);
    this.state.activePreset = preset.id;
    this.state.globalGain = preset.preamp;
    this.state.eq = true;
  }
}

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick, watch } from 'vue';
import type { AppState, Command } from '../desktop/contracts';
import { newPreset, localProfileId, samePresetEdits, validatePreset, filterTypes } from '../domain/preset';
import { accents, accentText, defaultSettings } from '../domain/settings';
import { canApplyPreset } from '../hardware/compatible';
import { ja11, registry } from '../hardware/registry';
import modelTypes from '../cloud/model-types.json';
import QuickControl from './QuickControl.vue';
import ProfileFeedback from './ProfileFeedback.vue';
import AutoEq from './AutoEq.vue';
import PresetLibrary from './PresetLibrary.vue';
import ResponsePlot from './ResponsePlot.vue';
import type { Preset } from '../domain/preset';
import { safePreamp } from '../domain/biquad';
import { defaultHotkeys } from '../domain/hotkeys';
import catalogueArt from './catalogue-art.json';
import { en, id, type TextKey } from './locales';
const state = ref<AppState>({ presets: [], settings: defaultSettings(), connection: 'absent', model: null, activePreset: null, eq: null, busy: false, account: { name: 'User', status: 'signed-out' }, dataMode: 'installed' });
const page = ref<TextKey>('studio'); const editor = ref(newPreset()); const message = ref(''); const query = ref(''); const wallpaper = ref('');
const navIcons:Record<string,string>={studio:'\uE9E9',devices:'\uE7F4',presets:'\uE8F1',autoeq:'\uE9D9',account:'\uE77B',settings:'\uE713'};
const exportFormat = ref('json');
const selectedBand = ref(0);
const bankSize = 5;
const bankStart = computed(() => Math.floor(selectedBand.value / bankSize) * bankSize);
const bank = computed(() => editor.value.bands.slice(bankStart.value, bankStart.value + bankSize));
const localProfileEditor = computed(() => /^ja11-local-user-[1-5]$/.test(editor.value.id));
const fiveBandEditor = computed(() => realJa11.value || localProfileEditor.value);
function removeBand(index: number) {
  editor.value.bands.splice(index, 1);
  selectedBand.value = Math.min(index, editor.value.bands.length - 1);
}
function addBand() {
  editor.value.bands.push({ frequency: 1000, gain: 0, q: 1, type: 'peak', enabled: true });
  selectedBand.value = editor.value.bands.length - 1;
}
const snapshot = (p: Preset): Preset => JSON.parse(JSON.stringify(p));
const baseline = ref(snapshot(editor.value));
const unsavedImport = ref(false);
const storedProfile = computed(() => localProfileEditor.value ? state.value.presets.find(p => p.id === editor.value.id) : undefined);
const dirty = computed(() => unsavedImport.value || !samePresetEdits(editor.value, storedProfile.value ?? baseline.value));
let savingProfile: Promise<void> | undefined;
let asking = false;
async function protectDraft(destination?: Preset) {
  await nextTick();
  if (savingProfile) await savingProfile;
  if (asking) return false;
  if (!dirty.value || destination && samePresetEdits(editor.value,destination)) return true;
  asking = true;
  try {
    const reply = await window.desktop.invoke({type:'studio.draft-choice'});
    if (reply.value === 1) return true;
    if (reply.value === 0) return await save();
    return false;
  } finally { asking = false; }
}
async function choosePreset(p: Preset, fresh = false) {
  if (!await protectDraft()) return false;
  openPreset(p);
  unsavedImport.value = fresh;
  return true;
}
let userTouched = false;
let linked = false;
let editVersion = 0;
let pendingField: number | 'all' | undefined;
let liveTimer: ReturnType<typeof setTimeout> | undefined;
let transmitting = false;
function cancelPreview() {
  editVersion++; clearTimeout(liveTimer); liveTimer=undefined; pendingField=undefined; linked=false;
}
function queuePreview(field: number | 'all') {
  if (!realJa11.value) return;
  pendingField = pendingField === undefined || pendingField === field ? field : 'all';
  if (!transmitting && !liveTimer) liveTimer=setTimeout(sendPreview, 40);
}
async function sendPreview() {
  liveTimer=undefined;
  if (pendingField === undefined || !realJa11.value || (page.value !== 'studio' && !localProfileEditor.value)) return;
  const version=editVersion;
  const part=linked ? pendingField : 'all';
  pendingField=undefined; transmitting=true;
  try {
    const reply=await invoke({type:'device.preview', value:{preset:snapshot(editor.value),part,revision:state.value.workspaceRevision}});
    if (editVersion === version) {
      linked=reply.ok;
      if (reply.ok) message.value='';
    }
  } finally {
    transmitting=false;
    if (pendingField !== undefined) queuePreview(pendingField);
  }
}
function openPreset(p:Preset, fromDevice=false) {
  cancelPreview(); linked=fromDevice;
  userTouched=!fromDevice; editor.value=snapshot(p); baseline.value=snapshot(p); unsavedImport.value=false; selectedBand.value=0; page.value='studio';
}
function moveBand(index:number, frequency:number, gain:number) {
  userTouched=true;
  const band=editor.value.bands[index]; if(band) { band.frequency=frequency; band.gain=gain; queuePreview(index); }
}
const slot=ref<number|null>(null);
const slotNames=['vocal','classic','bass','USER1','bypass'] as const;
let slotGeneration=0;
async function syncSlot(value?:number) {
  const generation=++slotGeneration;
  const r=await invoke({type:value===undefined?'device.slot':'device.select-slot',value});
  if(generation===slotGeneration && realJa11.value && r.ok) {
    slot.value=r.value as number;
    message.value='';

  } else if (generation===slotGeneration && realJa11.value && value!==undefined) {
    const actual=await window.desktop.invoke({type:'device.slot'});
    if(actual.ok && generation===slotGeneration) slot.value=actual.value as number;
  }
}
async function importFile(value?: unknown) { const reply = await invoke({ type: 'preset.import', value }); if (reply.ok && reply.value) { const result = reply.value as any; if (!await choosePreset(result.preset,true)) return; if (result.approximate) message.value = `${t('approximate')} / RMS ${result.rmsAfter.toFixed(3)} dB`; } }
async function drop(event: DragEvent) { event.preventDefault(); const file = event.dataTransfer?.files[0]; if (!file || file.size > 2000000) return; const text = await file.text(); await importFile({ text, format: file.name.endsWith('.json') ? 'json' : file.name.endsWith('.peace') ? 'peace' : /GraphicEQ:/i.test(text) ? 'wavelet' : /^Filter\s/im.test(text) ? 'apo' : 'squiglink' }); }
const login = ref({ mode: 'password', username: '', password: '', captcha: '' }); const captchaImage = ref(''); const pictureCode = ref('');
const cloudUploadId = ref(''); const cloudDeleteItem = ref<Record<string, any> | null>(null); const outbox = ref<any[]>([]); const firmwareModel = ref(Object.keys(modelTypes).find(key => /JA11/i.test(key)) ?? 'FIIO KA17'); const firmwareInfo = ref('');
const cloudKind = ref('official'); const cloudPage = ref(1); const cloudRecords = ref<Record<string, any>[]>([]);
async function loadCloud(cached: boolean) { const reply = await invoke({ type: 'cloud.list', value: { operation: cloudKind.value, page: cloudPage.value, cached } }); if (reply.ok) { const data = reply.value as any; cloudRecords.value = Array.isArray(data) ? data : data?.records ?? []; } }
async function signIn() { try { await invoke({ type: 'auth.login', value: login.value }); } finally { login.value.password = ''; login.value.captcha = ''; captchaImage.value = ''; } }
const quick = window.desktop.view === 'quick'; const osd = window.desktop.view === 'osd';
const t = (key: TextKey) => (state.value.settings.locale === 'id' ? id : en)[key];
const appearance = computed(() => quick && !state.value.settings.followStudio ? state.value.settings.quick : state.value.settings.studio);
const hotkeyValues = computed(() => ({ ...defaultHotkeys, ...state.value.settings.hotkeys }));
const accountStatus = computed(() => t(({ 'signed-out': 'signedOut', 'authenticated-online': 'onlineSession', 'cached-session-offline': 'offlineSession', 'reauthentication-required': 'expiredSession' } as Record<string, TextKey>)[state.value.account.status] ?? 'signedOut'));
function favorite(id: string) { const ids = state.value.settings.favorites; if (ids.includes(id)) state.value.settings.favorites = ids.filter(x => x !== id); else if (ids.length < 9) ids.push(id); void settings(); }
const models = computed(() => registry.filter(d => d.model.toLowerCase().includes(query.value.toLowerCase())));
function deviceImage(model: string) {
  const key = model.replace(/^(fiio|jadeaudio|snowsky)\s+/i, '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const photo = catalogueArt[key as keyof typeof catalogueArt];
  return photo ? './devices/' + photo.file : './device-fallback.svg';
}
watch(firmwareModel, () => { firmwareInfo.value = ''; });
async function checkFirmware() {
  const model = firmwareModel.value;
  firmwareInfo.value = '';
  const r = await invoke({ type: 'firmware.check', value: model });
  if (!r.ok || model !== firmwareModel.value) return;
  const result = r.value as { data?: { firmwareVersion?: string }; cached: boolean };
  const version = result.data?.firmwareVersion;
  firmwareInfo.value = version ? t('latestFirmware') + ' ' + version + (result.cached ? ' · ' + t('cachedPage') : '') : t('unavailable');
}

const networkText = computed(() => t(({ online: 'online', offline: 'offlineNet', unreachable: 'unreachable', checking: 'checking' } as const)[state.value.network ?? 'checking']));
function checkNetwork(event?: Event) { void window.desktop.invoke({ type: 'network.check', value: event?.type === 'offline' || !navigator.onLine ? 'offline' : 'check' }); }
watch([page, () => state.value.network], ([view, network]) => { if (view === 'account') void loadCloud(network !== 'online'); });
const accentInk = computed(() => accentText(appearance.value.accent));
const connected = computed(() => state.value.connection === 'ready');
const realJa11 = computed(() => connected.value && state.value.model === 'JadeAudio JA11');
// A new revision means another command selected a preset or read a hardware change.
watch(() => state.value.workspaceRevision, () => {
  if (quick || osd || !state.value.workspacePreset) return;
  const keepDraft = dirty.value && samePresetEdits(editor.value,state.value.workspacePreset);
  cancelPreview();
  editor.value = snapshot(state.value.workspacePreset);
  linked = !!state.value.workspaceLive;
  userTouched = !!state.value.workspaceRevision && !linked;
  if (!keepDraft) { baseline.value = snapshot(editor.value); unsavedImport.value=false; }
  selectedBand.value = 0;
});
let draftTimer: ReturnType<typeof setTimeout> | undefined;
watch(editor, () => {
  if (quick || osd) return;
  clearTimeout(draftTimer);
  const revision = state.value.workspaceRevision;
  if (revision === undefined) return;
  const draft = snapshot(editor.value);
  try { validatePreset(draft); } catch { return; } // Number inputs can be empty during typing.
  if (JSON.stringify(draft) === JSON.stringify(state.value.workspacePreset)) return;
  const publish = async () => {
    const result = await window.desktop.invoke({type:'workspace.draft',value:{preset:draft,revision,live:linked}});
    if (!result.ok) message.value=t(result.error === 'unsupported-band-layout' ? 'jaLayout' : 'error');
  };
  if (localProfileEditor.value) savingProfile = publish().catch(() => { message.value=t('error'); });
  else draftTimer = setTimeout(publish, 35);
}, {deep:true});
watch(() => state.value.attachedPreset?.id, () => {
  if (quick || osd) return;
  if (linked && !dirty.value) userTouched=false;
  if (dirty.value) userTouched=true;
  cancelPreview();
  const preset = state.value.attachedPreset;
  if (preset && !userTouched) {
    editor.value = snapshot(preset);
    baseline.value = snapshot(preset); unsavedImport.value=false;
    linked = true;
    selectedBand.value = 0;
  }
});
watch(() => state.value.slot, value => { slot.value = value ?? null; });
const canWrite = computed(() => connected.value && (realJa11.value || state.value.model === 'Protocol simulator'));
const deviceStatus = computed(() => {
  switch (state.value.connection) {
    case 'ready': return t(realJa11.value ? 'liveEq' : 'ready');
    case 'failed': return t('probeFailed');
    case 'ambiguous': return t('ambiguous');
    case 'discovered': case 'opening': case 'probing': return t('probing');
    default: return t('deviceHint');
  }
});
async function readDevice() {
  if (!await protectDraft()) return;
  const version=editVersion, before=JSON.stringify(editor.value);
  const result = await invoke({ type: 'device.read-preset' });
  if (result.ok && realJa11.value && version===editVersion && JSON.stringify(editor.value)===before) {
    openPreset(result.value as Preset,true); message.value = '';
  }
}
async function invoke(command: Command) {
  const reply = await window.desktop.invoke(JSON.parse(JSON.stringify(command))); state.value = reply.state;
  if (quick && reply.ok && /^(workspace\.switch-profile|preset\.(apply|create|delete)|device\.select-slot|dac\.|eq\.toggle)/.test(command.type)) message.value = '';
  if (!reply.ok && reply.error !== 'draft-cancelled') message.value = t(reply.error === 'device-not-ready' ? 'notReady' : reply.error === 'capability-unavailable' ? 'unsupported' : reply.error === 'unsupported-band-layout' || reply.error === 'unsupported-filter' || (reply.error==='invalid-preset' && realJa11.value) ? 'jaLayout' : reply.error === 'restore-unconfirmed' ? 'restoreFailed' : ['device-timeout','readback-failed','hardware-timeout'].includes(reply.error ?? '') ? 'verifyFailed' : reply.error?.startsWith('invalid') ? 'invalid' : 'error');
  return reply;
}
async function save() { if (localProfileEditor.value && !canApplyPreset(editor.value,ja11.model)) { message.value=t('jaLayout'); return false; } const saving = snapshot(editor.value);
  saving.updatedAt = new Date().toISOString();
  const reply = await invoke({type:'preset.save', value:saving});
  if (reply.ok && samePresetEdits(editor.value,saving)) {
    const saved = reply.value as Preset;
    editor.value = snapshot(saved);
    baseline.value = snapshot(saved);
    unsavedImport.value=false;
    message.value=t('saved');
    return true;
  }
  return false; }
const applyTarget = ref<Preset>();
const applyDialog = ref<HTMLDialogElement>();
function requestApply(preset: Preset) {
  if (!realJa11.value) { void invoke({type:'preset.apply',value:preset}); return; }
  applyTarget.value=snapshot(preset); applyDialog.value?.showModal();
}
async function confirmApply() {
  const p=applyTarget.value;
  applyDialog.value?.close();
  if (!p || !realJa11.value) return;
  const reply=await invoke({type:'preset.apply',value:p});
  if(reply.ok) { if(!quick) page.value='studio'; message.value=t('userApplied'); }
}
const profileNumber = computed(() => state.value.profileNumber ?? 1);
const profileId = computed(() => localProfileId(profileNumber.value));
const copyTarget = ref(1);
async function storeProfile() {
  const p = {...snapshot(editor.value), id:localProfileId(copyTarget.value), model:ja11.model, source:'local', updatedAt:new Date().toISOString()};
  const reply = await invoke({type:'preset.save', value:p});
  if (reply.ok) message.value=t('saved') + ' · USER' + copyTarget.value;
}
async function switchProfile(n: number) {
  const reply = await invoke({type:'workspace.switch-profile',value:n});
  if (reply.ok) message.value = '';
}
async function switchStudioProfile(event: Event) {
  const select = event.target as HTMLSelectElement;
  const number = Number(select.value);
  select.value = String(localProfileEditor.value ? profileNumber.value : 0);
  await switchProfile(number);
}
async function editProfile() {
  if (editor.value.id === profileId.value) { page.value='studio'; return; }
  const reply = await invoke({type:'workspace.load-profile',value:profileNumber.value});
  if (reply.ok) page.value='studio';
}
async function createPreset() {
  if (!await protectDraft()) return;
  const p=newPreset();
  if (realJa11.value) { p.model=ja11.model; p.bands=[60,250,1000,4000,12000].map(frequency=>({frequency,gain:0,q:1,type:'peak',enabled:true})); }
  openPreset(p);
}
async function revertEditor() { if (await protectDraft()) { openPreset(baseline.value); queuePreview('all'); } }
const minDb=computed(()=>fiveBandEditor.value ? -12 : -24);
const dbTicks=computed(()=>fiveBandEditor.value ? ['+12','+6','0','−6','−12'] : ['+12','0','−12','−24']);
async function settings() { await invoke({ type: 'settings.save', value: state.value.settings }); }
async function chooseWallpaper(target: 'studio' | 'quick') { const result = await invoke({ type: 'wallpaper.select' }); if (result.ok && typeof result.value === 'string') { await invoke({type:'wallpaper.set',value:{target,id:result.value}}); } }
watch(() => appearance.value.wallpaper, async (value, _, onCleanup) => {
  let current = true;
  onCleanup(() => { current = false; });
  wallpaper.value = '';
  if (!value) return;
  const reply = await window.desktop.invoke({type:'wallpaper.read',value});
  if (current && appearance.value.wallpaper === value && reply.ok && typeof reply.value === 'string') wallpaper.value = reply.value;
}, {flush:'sync'});
watch(page, view => { message.value = ''; if(view !== 'studio' && !localProfileEditor.value) cancelPreview();  });
let unsubscribe: (() => void) | undefined;
let unsubscribeDraft: (() => void) | undefined;
onMounted(async () => { if (!quick && !osd) unsubscribeDraft=window.desktop.onDraftCheck(protectDraft); window.addEventListener('online', checkNetwork); window.addEventListener('offline', checkNetwork); unsubscribe = window.desktop.subscribe(next => {
    state.value = next;
    const preset = next.openPresetId && (next.openPresetId === next.workspacePreset?.id ? next.workspacePreset : next.presets.find(p => p.id === next.openPresetId));
    if (preset && !quick && !osd) { if (preset.id !== editor.value.id || !dirty.value && !samePresetEdits(editor.value,preset)) openPreset(preset); else page.value='studio'; }
  }); await invoke({ type: 'state' }); document.addEventListener('contextmenu', preventMenu); });
onUnmounted(() => { unsubscribeDraft?.(); clearTimeout(draftTimer); cancelPreview(); window.removeEventListener('online', checkNetwork); window.removeEventListener('offline', checkNetwork); unsubscribe?.(); document.removeEventListener('contextmenu', preventMenu); });
function preventMenu(e: Event) { if (!(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) e.preventDefault(); }

</script>
<template>
  <div v-if="osd" :key="state.osdSequence" class="osd-shell"><small>FiiO CONTROL</small><strong>{{ state.osd }}</strong></div>
  <div v-else class="shell" :class="[{ quick }, appearance.theme]" :style="{ '--accent': appearance.accent, '--accent-ink': accentInk }">
    <div v-if="wallpaper" class="wallpaper" :style="{ backgroundImage: `url(${wallpaper})`, filter: `blur(${appearance.blur}px)` }"></div>
    <div v-if="!quick" class="app-chrome"><div class="app-wordmark">FiiO <span>CONTROL</span></div><span class="chrome-model">{{ state.model || t('absent') }}</span><button class="net-status" :class="{available:state.network==='online'}" :title="t('retryNet')" @click="checkNetwork"><i></i>{{ networkText }}</button></div>
    <aside v-if="!quick" class="sidebar">
      <nav><button v-for="item in (['studio','devices','presets','autoeq','account','settings'] as TextKey[])" :key="item" :title="t(item)" :aria-label="t(item)" :class="{ selected: page === item }" @click="page = item"><i class="nav-glyph" aria-hidden="true">{{ navIcons[item] }}</i><span>{{ t(item) }}</span></button></nav>
      <div class="sidebar-bottom"><div class="rail-device"><img v-if="realJa11" :src="deviceImage(state.model!)" alt=""><strong>{{ state.model || t('absent') }}</strong></div><span class="status-dot" :class="{ online: connected }"></span>{{ t(connected ? 'usbReady' : 'usbAbsent') }}<p><a class="project-link" href="https://github.com/Rama-X2" @click.prevent="invoke({type:'support.author'})">Rama-X2 · GitHub</a></p></div>
    </aside>
    <main :key="page" tabindex="0" @dragover.prevent @drop="drop">
      <header v-if="!quick"><div><h1>{{ t(quick ? 'quick' : page) }}</h1></div><div class="window-tools"><label v-if="page==='studio'" class="studio-profile">{{ t('localBank') }}<select :value="localProfileEditor ? profileNumber : 0" :disabled="state.busy" @change="switchStudioProfile"><option disabled :value="0">{{ t('chooseProfile') }}</option><option v-for="n in 5" :key="n" :value="n">USER{{ n }}</option></select></label><button v-if="realJa11 && !quick && page==='studio'" :disabled="state.busy" @click="readDevice">{{ t('liveRead') }}</button><button v-if="!quick" class="ghost" @click="invoke({ type: 'window.quick' })">{{ t('quick') }}</button></div></header>
      <section v-if="!quick && page==='devices'" class="device-strip"><div class="device-icon"><img v-if="realJa11" :src="deviceImage(state.model!)" alt=""><svg v-else viewBox="0 0 40 40" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="11" y="5" width="18" height="30" rx="5"/><path d="M16 12h8M16 17h8M17 29h6"/></svg></div><div><strong>{{ state.model || t('absent') }}</strong><p>{{ deviceStatus }}</p></div><button v-if="realJa11 && !quick" class="primary" :disabled="state.busy" @click="readDevice">{{ t('liveRead') }}</button></section>
      <div v-if="message && !quick" class="notice" role="status">{{ message }}<button class="ghost" @click="message = ''">×</button></div>
      <dialog ref="applyDialog" class="apply-dialog"><form method="dialog"><h2>{{ t('apply') }}</h2><p>{{ applyTarget?.name }}</p><label>{{ t('destination') }}<select><option>USER1</option></select></label><div class="actions"><button>{{ t('cancel') }}</button><button type="button" class="primary" @click="confirmApply">{{ t('confirmApply') }}</button></div></form></dialog>
      <QuickControl v-if="quick" :state="state" :invoke="invoke" :t="t" :art="deviceImage(state.model || '')" :message="message" @apply="requestApply"/>
      <template v-else-if="page === 'studio'">
        <section class="studio-console" @input="userTouched=true">
          <div class="console-toolbar"><label>{{ t('workingPreset') }}<input v-model="editor.name" maxlength="120"></label><small class="draft-status" role="status" v-if="dirty || storedProfile">{{ t(dirty?'draftUnsaved':'profileSaved') }}</small><button @click="importFile()">{{ t('import') }}</button><button @click="createPreset">{{ t('newPreset') }}</button><button @click="revertEditor">{{ t('resetEditor') }}</button><button class="primary" @click="save">{{ t('save') }}</button></div>
          <div class="scope-layout"><div class="master-strip"><label>{{ t('master') }}<input class="master-fader" v-model.number="editor.preamp" type="range" :min="minDb" max="12" step=".1" @input="queuePreview(5)"><span class="master-ticks" aria-hidden="true"><span v-for="d in dbTicks" :key="d">{{ d }}</span></span></label><div><input v-model.number="editor.preamp" @change="queuePreview(5)" type="number" :min="minDb" max="12" step=".1" :aria-label="t('preamp')"> dB</div></div>
          <div class="scope-pane"><div class="section-title"><h2>{{ t('response') }}</h2><ProfileFeedback :state="state" :t="t"/><span>{{ localProfileEditor ? t('localProfiles') : realJa11 ? t('liveTarget') : 'PEQ' }} · {{ editor.bands.length }} {{ t('bands') }}</span></div><ResponsePlot :label="t('response')" :preset="editor" :filter-only="fiveBandEditor" :range="fiveBandEditor ? 12 : 24" editable :selected="selectedBand" @select="selectedBand=$event" @change="moveBand"/></div></div>
          <div class="rack-header"><h2>{{ t('mixer') }}</h2>
            <div v-if="editor.bands.length > bankSize" class="bank-switch">
              <button :aria-label="t('previous')" :disabled="bankStart===0" @click="selectedBand=bankStart-bankSize"><span class="control-chevron previous" aria-hidden="true"></span></button>
              <span>{{ bankStart + 1 }}–{{ bankStart + bank.length }} / {{ editor.bands.length }}</span>
              <button :aria-label="t('next')" :disabled="bankStart+bankSize>=editor.bands.length" @click="selectedBand=bankStart+bankSize"><span class="control-chevron next" aria-hidden="true"></span></button>
            </div><label>{{ t('devices') }}<select v-model="editor.model"><option :value="null">{{ t('anyModel') }}</option><option v-for="(_, model) in modelTypes" :value="model">{{ model }}</option></select></label></div>
          <div class="compact-band-tabs" :aria-label="t('mixer')">
            <button v-for="(_, offset) in bank" :key="bankStart+offset" :aria-pressed="selectedBand===bankStart+offset" @click="selectedBand=bankStart+offset">{{ String(bankStart+offset+1).padStart(2,'0') }}</button>
          </div>
          <div class="bands">
            <div v-for="(band, offset) in bank" :key="bankStart+offset" class="band" :class="{ active:bankStart+offset===selectedBand }" @focusin="selectedBand=bankStart+offset" @pointerdown="selectedBand=bankStart+offset">
              <div class="band-head">
                <span class="band-number">{{ String(bankStart+offset+1).padStart(2,'0') }}</span>
                <input v-if="!fiveBandEditor" type="checkbox" v-model="band.enabled" :aria-label="t('enabled')" :title="t('enabled')">
                <button v-if="!fiveBandEditor" class="band-remove" :aria-label="t('remove')" :title="t('remove')" :disabled="editor.bands.length===1" @click="removeBand(bankStart+offset)">×</button>
              </div>
              <div class="fader-well"><input class="gain-slider" v-model.number="band.gain" :aria-label="t('gain')" type="range" :min="minDb" max="12" step=".1" @input="queuePreview(bankStart+offset)">
                <div aria-hidden="true" class="fader-scale"><span v-for="d in dbTicks" :key="d">{{ d }}</span></div>
              </div>
              <div class="band-fields" @change="queuePreview(bankStart+offset)">
                <label>dB<input v-model.number="band.gain" type="number" :min="minDb" max="12" step=".1"></label>
                <label>Hz<input v-model.number="band.frequency" type="number" min="20" max="20000"></label>
                <label>Q<input v-model.number="band.q" type="number" min=".1" max="128" step=".01"></label>
                <select v-model="band.type" :aria-label="t('filter')"><option v-for="type in (fiveBandEditor ? ja11.capabilities!.filters : filterTypes)" :value="type">{{ t(type) }}</option></select>
              </div>
            </div>
          </div>
          <div class="actions"><button v-if="!fiveBandEditor" :disabled="editor.bands.length >= 31" @click="addBand">{{ t('addBand') }}</button><button @click="() => { try { editor.preamp = Math.max(minDb, safePreamp(editor)); queuePreview(5); } catch { message = t('invalid'); } }">{{ t('antiClip') }}</button><span class="spacer"></span><button class="primary" :disabled="!canWrite || state.busy" :title="t('hardwareOnly')" @click="requestApply(editor)">{{ t('apply') }}</button><select v-model="exportFormat" class="format-select" :aria-label="t('export')"><option value="json">FiiO JSON</option><option value="apo">Equalizer APO</option><option value="peace">Peace</option><option value="wavelet">Wavelet</option><option value="squiglink">Squiglink</option></select><button @click="invoke({ type: 'preset.export', value: { preset: editor, format: exportFormat } })">{{ t('export') }}</button></div>
        </section>
      </template>
      <template v-else-if="page === 'devices'">
        <section v-if="realJa11" class="panel scene-panel"><div class="section-title"><h2>{{ t('scenes') }}</h2><button :disabled="state.busy" @click="syncSlot()">{{ t('refresh') }}</button></div><div class="scene-bank"><button v-for="(name,i) in slotNames" :key="i" :disabled="state.busy" :aria-pressed="slot===i" @click="syncSlot(i)">{{ name==='USER1'?name:t(name) }}</button></div></section>
        <section class="panel scene-panel local-profiles">
          <div class="section-title"><h2>{{ t('localProfiles') }}</h2><small>{{ t('profilesTarget') }}</small></div>
          <div class="scene-bank profile-cards"><button v-for="n in 5" :key="n" :aria-label="'USER'+n" :disabled="state.busy" :aria-pressed="profileNumber===n" @click="switchProfile(n)"><strong>USER{{ n }}</strong><small>{{ state.presets.find(p=>p.id===localProfileId(n))?.name || (n===1 && realJa11 && slot===3 ? t('dacCurve') : t('emptyProfile')) }}</small></button></div>
          <div class="profile-actions"><button :disabled="state.busy" @click="editProfile">{{ t('editInStudio') }} · USER{{ profileNumber }}</button>
            <div class="profile-copy"><label>{{ t('copyStudioTo') }}<select v-model="copyTarget"><option v-for="n in 5" :key="n" :value="n">USER{{ n }}</option></select></label><button :disabled="state.busy || !canApplyPreset(editor,ja11.model)" @click="storeProfile">{{ t('save') }}</button></div>
          </div>
        </section>
        <section class="panel device-tools"><h2>{{ t('tools') }}</h2><div class="actions"><button @click="invoke({type:'support.controls'})">{{ t('officialWorkspace') }}</button><button class="primary" :disabled="state.busy" @click="invoke({ type: 'device.scan' }).then(r => { if (r.ok) message = t('scanned') })">{{ t('liveScan') }}</button><button @click="invoke({ type: 'device.simulator' })">{{ t('connectSimulator') }}</button><button :disabled="!connected" @click="invoke({ type: 'device.disconnect' })">{{ t('disconnect') }}</button></div>
        <div class="device-maintenance"><h3>{{ t('maintenance') }}</h3><div class="actions"><select :aria-label="t('devices')" v-model="firmwareModel" class="format-select"><option v-for="(_, model) in modelTypes" :value="model">{{ model }}</option></select><button :disabled="state.busy" @click="checkFirmware">{{ t('firmware') }}</button><button @click="invoke({type:'support.firmware',value:firmwareModel})">{{ t('updaterPage') }}</button><button @click="invoke({type:'support.driver'})">{{ t('driverPage') }}</button><span role="status">{{ firmwareInfo }}</span></div></div></section>
        <div class="section-title"><h2>{{ t('catalog') }}</h2><input v-model="query" :placeholder="t('search')"></div><div class="device-grid"><article v-for="device in models" class="panel"><img class="device-art" :src="deviceImage(device.model)" :alt="device.model" loading="lazy" @error="event => { (event.target as HTMLImageElement).src = './device-fallback.svg'; }"><h3>{{ device.model }}</h3><small v-if="deviceImage(device.model)==='./device-fallback.svg'" class="muted">{{ t('photoPending') }}</small><p class="muted">{{ t(device.model === 'JadeAudio JA11' ? 'detected' : 'unverified') }}</p></article></div>
      </template>
      <template v-else-if="page === 'presets'">
        <PresetLibrary :state="state" :invoke="invoke" :t="t" :can-write="canWrite" @open="p => choosePreset(p)" @apply="requestApply" @favorite="favorite"/>
      </template>
      <template v-else-if="page === 'settings'">
        <section v-for="target in (['studio','quick'] as const)" class="panel"><h2>{{ t(target === 'studio' ? 'studioTheme' : 'quickTheme') }}</h2><label v-if="target==='quick'" class="appearance-follow"><input type="checkbox" v-model="state.settings.followStudio" @change="settings()"> {{ t('followStudio') }}</label><template v-if="target==='studio' || !state.settings.followStudio"><div class="actions"><button v-for="theme in (['dark','light'] as const)" :class="{ selected: state.settings[target].theme === theme }" @click="state.settings[target].theme = theme; settings()">{{ t(theme) }}</button><label class="custom-color appearance-accent">{{ t('customColor') }}<input type="color" v-model="state.settings[target].accent" @change="settings"></label><button v-for="accent in accents" class="swatch" :aria-label="`${t('accent')} ${accent}`" :style="{ background: accent }" :class="{ chosen: state.settings[target].accent === accent }" @click="state.settings[target].accent = accent; settings()"></button></div><div class="actions"><button @click="chooseWallpaper(target)">{{ t('wallpaper') }}</button><button :disabled="!state.settings[target].wallpaper" @click="invoke({type:'wallpaper.set',value:{target,id:null}})">{{ t('clearWallpaper') }}</button><label>{{ t('blur') }}<input v-model.number="state.settings[target].blur" type="range" min="0" max="40" @change="settings"></label></div></template></section>
        <section class="panel"><h2>{{ t('hotkeys') }}</h2><div class="hotkey-grid"><label v-for="(accelerator, command) in hotkeyValues">{{ command }}<input :value="accelerator" @change="event => { state.settings.hotkeys[command] = (event.target as HTMLInputElement).value; settings(); }"></label></div><p v-if="state.hotkeyConflicts?.length" class="muted">{{ t('conflicts') }}: {{ state.hotkeyConflicts.join(', ') }}</p><div class="actions"><label class="check"><input v-model="state.settings.startup" type="checkbox" @change="settings">{{ t('startup') }}</label><label class="check"><input v-model="state.settings.startMinimized" type="checkbox" @change="settings">{{ t('startMinimized') }}</label><button @click="invoke({ type: 'shortcuts.create' })">{{ t('createShortcuts') }}</button></div></section>
        <section class="panel"><label class="language-field">{{ t('language') }}<select v-model="state.settings.locale" @change="settings"><option value="en">English</option><option value="id">Bahasa Indonesia</option></select></label></section>
        <section class="panel about"><h2>{{ t('about') }}</h2><p>{{ t('author') }}</p><p><a class="project-link" href="https://github.com/Rama-X2/fiio-control-desktop" @click.prevent="invoke({type:'support.repository'})">{{ t('repository') }}</a></p><p>{{ t('license') }}</p><p>{{ t('shareBuild') }}</p><p>{{ t('data') }}: {{ state.dataMode }}</p></section>
      </template>
      <template v-else-if="page === 'account'">
        <section class="panel"><img class="avatar" :src="'./avatar.svg'" :alt="t('user')"><h2>{{ state.account.name }}</h2><p class="muted">{{ t('loginHint') }}</p>
          <template v-if="state.account.status === 'signed-out' || state.account.status === 'reauthentication-required'"><div class="actions"><button @click="login.mode = 'password'">{{ t('password') }}</button><button @click="login.mode = 'mobile'">{{ t('mobile') }}</button></div><div class="login-grid"><label>{{ t(login.mode === 'mobile' ? 'mobile' : 'username') }}<input v-model="login.username" autocomplete="username"></label><label v-if="login.mode === 'password'">{{ t('password') }}<input v-model="login.password" type="password" autocomplete="current-password"></label><button :disabled="state.busy" @click="invoke({ type: 'auth.captcha' }).then(r => { if(r.ok) captchaImage = (r.value as any).image })">{{ t('loadCaptcha') }}</button><img v-if="captchaImage" :src="captchaImage" :alt="t('captcha')" class="captcha-image"><label v-if="login.mode === 'mobile'">{{ t('captcha') }}<input v-model="pictureCode"></label><button v-if="login.mode === 'mobile'" :disabled="!captchaImage || state.busy" @click="invoke({ type: 'auth.sms', value: { phone: login.username, captcha: pictureCode } })">{{ t('sendSms') }}</button><label>{{ t(login.mode === 'mobile' ? 'sms' : 'captcha') }}<input v-model="login.captcha" autocomplete="one-time-code"></label><button class="primary" :disabled="state.busy || !captchaImage" @click="signIn">{{ t('login') }}</button></div></template>
          <div v-else class="actions"><span>{{ accountStatus }}</span><button @click="invoke({ type: 'auth.verify' })">{{ t('verify') }}</button><button @click="invoke({ type: 'auth.logout' }); cloudRecords = []">{{ t('logout') }}</button></div>
        </section>
        <section v-if="cloudDeleteItem" class="panel"><h3>{{ t('confirmDelete') }}</h3><p>{{ cloudDeleteItem.styleName }}</p><div class="actions"><button @click="invoke({ type: 'cloud.delete', value: { item: cloudDeleteItem } }).then(() => { cloudDeleteItem = null; loadCloud(false); })">{{ t('cloudDelete') }}</button><button @click="cloudDeleteItem = null">{{ t('cancel') }}</button></div></section>
        <section v-if="outbox.length" class="panel"><h3>{{ t('outbox') }}</h3><p v-for="item in outbox">{{ item.operation }}: {{ t(item.status === 'reconcile-required' ? 'reconcile' : item.status) }}</p></section>
        <section class="panel"><div class="section-title"><h2>{{ t('cloud') }}</h2><button :disabled="state.busy" @click="loadCloud(false)">{{ t('refresh') }}</button></div><div class="actions"><select class="cloud-kind" :aria-label="t('cloud')" v-model="cloudKind" @change="cloudPage = 1; loadCloud(state.network !== 'online')"><option value="official">{{ t('official') }}</option><option value="community">{{ t('community') }}</option><option value="personal">{{ t('personal') }}</option></select></div><p v-if="!cloudRecords.length" class="muted">{{ t('cloudEmpty') }}</p><article v-for="item in cloudRecords" class="preset-row"><div><h3>{{ item.styleName }}</h3></div><button @click="invoke({ type: 'cloud.download', value: item })">{{ t('download') }}</button><button v-if="cloudKind === 'personal'" :disabled="!cloudUploadId" @click="invoke({ type: 'cloud.update', value: { item, presetId: cloudUploadId } })">{{ t('cloudUpdate') }}</button><button v-if="cloudKind === 'personal'" @click="cloudDeleteItem = item">{{ t('cloudDelete') }}</button></article><div class="actions"><button :disabled="cloudPage <= 1" @click="cloudPage--; loadCloud(state.network !== 'online')">{{ t('previous') }}</button><span>{{ cloudPage }}</span><button @click="cloudPage++; loadCloud(state.network !== 'online')">{{ t('next') }}</button></div><div v-if="state.account.status === 'authenticated-online'" class="actions"><select v-model="cloudUploadId"><option v-for="p in state.presets" :value="p.id">{{ p.name }}</option></select><button @click="invoke({ type: 'cloud.upload', value: cloudUploadId }).then(() => invoke({ type: 'cloud.outbox' })).then(r => { if(r.ok) outbox = r.value as any[]; })">{{ t('upload') }}</button></div></section>
      </template>
      <AutoEq v-else-if="page === 'autoeq'" :model="connected?state.model:null" @apply="requestApply" :invoke="invoke" :t="t" @use="async result => { if (!await choosePreset(result.preset,true)) return; message = `${t('approximate')} / RMS ${result.rmsAfter.toFixed(3)} dB`; }"/>
      <footer v-if="state.busy" role="status">{{ t('busy') }}</footer>
    </main>
  </div>
</template>

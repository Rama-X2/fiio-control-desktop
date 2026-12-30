<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { AppState, Command, Reply } from '../desktop/contracts';
import type { Preset } from '../domain/preset';
import { fromOfficial } from '../cloud/preset-map';
import type { TextKey } from './locales';
import ResponsePlot from './ResponsePlot.vue';
const props = defineProps<{state:AppState; canWrite:boolean; invoke:(c:Command)=>Promise<Reply>; t:(key:TextKey)=>string}>();
const emit=defineEmits<{open:[Preset]; apply:[Preset]; favorite:[string]}>();
type Source = 'local'|'community'|'official';
interface Card { key:string; title:string; author:string; description?:string; code?:string; preset?:Preset; raw?:Record<string,unknown> }
const source=ref<Source>('local'), query=ref(''), term=ref(''), page=ref(1);
const currentDeviceOnly=ref(false), onlyMine=ref(false);
const deleteDialog=ref<HTMLDialogElement>(), pendingDelete=ref<Card|'all'>();
const factoryRemoval=computed(()=>pendingDelete.value==='all' || pendingDelete.value?.key.startsWith('builtin-'));
async function deleteLocal() {
  if (!pendingDelete.value) return;
  const reply=await props.invoke(pendingDelete.value==='all' ? {type:'preset.remove-factory'} : {type:'preset.delete',value:pendingDelete.value.key});
  if (reply.ok) deleteDialog.value?.close();
}
const cards=ref<Card[]>([]), busy=ref(false), total=ref(0);
const status = ref<TextKey>();
let generation=0;
const local=computed<Card[]>(()=>props.state.presets.filter(p=>(!onlyMine.value || !p.id.startsWith('builtin-')) && p.name.toLowerCase().includes(query.value.trim().toLowerCase())).map(p=>({key:p.id,title:p.name,author:p.model??props.t('anyModel'),preset:p})));
const visible=computed(()=>source.value==='local'?local.value:cards.value);
function card(raw:Record<string,unknown>,index:number):Card {
  let preset:Preset|undefined;
  try {preset=fromOfficial(raw);} catch { /* metadata-only entry */ }
  return {key:String(raw.id??index),title:String(raw.styleName??''),author:String(raw.peqUserName??''),description:String(raw.description??''),code:String(raw.shareCode??''),preset,raw};
}
async function refresh(force = false) {
  const id = ++generation;
  cards.value = []; total.value = 0; status.value = undefined;
  busy.value = source.value !== 'local';
  if (!busy.value) return;
  const operation = term.value ? (source.value === 'community' ? 'search' : 'officialSearch') : source.value;
  const model = source.value === 'official' || currentDeviceOnly.value ? props.state.model : undefined;
  const payload = { operation, search: term.value, page: page.value, model: model ?? undefined };
  const read = (fromCache: boolean) => window.desktop.invoke({type: 'cloud.list', value: {...payload, cached: fromCache}});
  let fromCache = !force && (props.state.network === 'offline' || props.state.network === 'unreachable');
  let failed = false;
  try {
    let reply = await read(fromCache);
    if (id !== generation) return;
    if (!reply.ok && !fromCache) {
      failed = true;
      fromCache = true;
      reply = await read(true);
    }
    if (id !== generation) return;
    if (!reply.ok || reply.value == null) {
      status.value = failed ? 'presetServiceError' : 'noCachedPage';
      return;
    }
    const data = reply.value as {records?:Record<string,unknown>[];totalRow?:number;totalRows?:number}|Record<string,unknown>[];
    const records = Array.isArray(data) ? data.slice((page.value-1)*20,page.value*20) : data.records ?? [];
    total.value = Array.isArray(data) ? data.length : Number(data.totalRow ?? data.totalRows ?? ((page.value-1)*20+records.length));
    cards.value = records.map(card);
    if (fromCache) status.value = 'cachedPage';
  } catch {
    if (id === generation) status.value = 'presetServiceError';
  } finally { if (id === generation) busy.value = false; }
}
function select(value:Source) {source.value=value;query.value='';term.value='';page.value=1;}
function search() {
  term.value=query.value.trim();
  if (source.value==='local') { source.value='community'; page.value=1; }
  else if(page.value===1) void refresh(); else page.value=1;
}
watch([source,page,currentDeviceOnly,()=>props.state.network,()=>props.state.model],()=>refresh());
</script>
<template>
  <div class="library-bar"><div class="segments" :aria-label="t('presets')"><button v-for="s in (['local','community','official'] as const)" :key="s" :aria-pressed="source===s" @click="select(s)">{{ t(s==='local'?'localPresets':s==='community'?'handpicked':'official') }}</button></div>
    <form class="library-search" @submit.prevent="search"><select v-if="source==='community' && state.model" v-model="currentDeviceOnly" :aria-label="t('devices')" @change="page=1"><option :value="false">{{ t('allDevices') }}</option><option :value="true">{{ state.model }}</option></select><input type="search" v-model="query" :placeholder="t('findPreset')" :aria-label="t('findPreset')"><button>{{ t(source==='local'?'searchPublic':'find') }}</button></form>
  </div>
  <div v-if="source==='local'" class="library-management"><label class="personal-filter"><input type="checkbox" v-model="onlyMine">{{ t('onlyMine') }}</label>
    <div class="actions">
      <button v-if="state.presets.some(p=>p.id.startsWith('builtin-'))" @click="pendingDelete='all'; deleteDialog?.showModal()">{{ t('removeDefaults') }}</button>
      <button v-if="state.settings.removedFactoryPresets.length" @click="invoke({type:'preset.restore-factory'}); onlyMine=false">{{ t('restoreDefaults') }} ({{ state.settings.removedFactoryPresets.length }})</button>
    </div>
  </div>
  <dialog ref="deleteDialog" class="delete-preset" aria-labelledby="delete-local-heading" @close="pendingDelete=undefined">
    <h2 id="delete-local-heading">{{ t(pendingDelete==='all'?'removeDefaults':factoryRemoval?'removeLibrary':'deleteLocal') }}</h2><strong v-if="pendingDelete && pendingDelete!=='all'">{{ pendingDelete.title }}</strong>
    <p>{{ t(factoryRemoval?'factoryRemovalHint':'deleteHint') }}</p><div class="actions"><button autofocus @click="deleteDialog?.close()">{{ t('cancel') }}</button><button class="primary" :disabled="state.busy" @click="deleteLocal">{{ t('delete') }}</button></div>
  </dialog>
  <p v-if="busy" role="status">{{ t('busy') }}</p>
  <p v-else-if="status" role="status" :class="visible.length?'muted':'empty'">{{ t(status) }}</p>
  <p v-else-if="!visible.length" class="empty">{{ t('noMatches') }}</p>
  <div class="catalogue-cards">
    <article v-for="entry in visible" :key="entry.key" class="sound-card">
      <div class="sound-head"><h3>{{ entry.title }}</h3><span>{{ entry.author }}</span></div>
      <ResponsePlot v-if="entry.preset" compact :label="entry.title" :preset="entry.preset"/>
      <p v-if="entry.description" class="description">{{ entry.description }}</p>
      <div v-if="entry.preset" class="sound-spec">{{ entry.preset.bands.length }} {{ t('bands') }} <span>·</span> {{ t('preamp') }} {{ entry.preset.preamp }} dB</div>
      <input v-if="entry.code" readonly :value="entry.code" :aria-label="t('shareCode')" @focus="($event.target as HTMLInputElement).select()">
      <div class="sound-actions"><button v-if="entry.preset" class="primary" :disabled="!canWrite || state.busy" @click="emit('apply',entry.preset)">{{ t('apply') }}</button><button v-if="entry.preset" @click="emit('open',entry.preset)">{{ t('openEditor') }}</button>
        <button v-if="entry.raw && entry.preset" @click="invoke({type:'cloud.download',value:entry.raw})">{{ t('download') }}</button>
        <template v-if="source==='local'"><button :aria-pressed="state.settings.favorites.includes(entry.key)" @click="emit('favorite',entry.key)">{{ t('favorite') }}</button>
        <button @click="pendingDelete=entry; deleteDialog?.showModal()">{{ t(entry.key.startsWith('builtin-')?'removeLibrary':'delete') }}</button></template>
      </div>
    </article>
  </div>
  <div v-if="source!=='local'" class="actions"><button :disabled="busy||page<=1" @click="page--">{{ t('previous') }}</button><span>{{ page }}</span><button :disabled="busy||page*20>=total" @click="page++">{{ t('next') }}</button><button :disabled="busy" @click="refresh(true)">{{ t('refresh') }}</button></div>
</template>

<style scoped>
.library-management{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:14px}.personal-filter{flex-direction:row;align-items:center;width:fit-content;margin:0;gap:7px}
.delete-preset{width:min(370px,90vw);padding:20px;border:1px solid var(--line);border-radius:10px;background:var(--panel);color:var(--text)}
.delete-preset::backdrop{background:#15171c66}.delete-preset strong{overflow-wrap:anywhere}
.delete-preset .actions{justify-content:flex-end}.sound-head h3{min-height:2.6em;line-height:1.3}
</style>

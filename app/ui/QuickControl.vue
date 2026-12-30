<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue';
import { canApplyPreset } from '../hardware/compatible';
import { localProfileId, newLocalProfile, type Preset } from '../domain/preset';
import type { AppState, Command, Reply } from '../desktop/contracts';
import type { TextKey } from './locales';
import ProfileFeedback from './ProfileFeedback.vue';
import ResponsePlot from './ResponsePlot.vue';
const props=defineProps<{state:AppState;t:(key:TextKey)=>string;invoke:(c:Command)=>Promise<Reply>;art:string;message:string}>();
const emit=defineEmits<{apply:[Preset]}>();
const connected=computed(()=>props.state.connection==='ready');
const ja=computed(()=>connected.value && props.state.model==='JadeAudio JA11');
const available=computed(()=>props.state.presets.filter(p=>!connected.value || canApplyPreset(p,props.state.model)).sort((a,b)=>Number(props.state.settings.favorites.includes(b.id))-Number(props.state.settings.favorites.includes(a.id))));
const search=ref(''), picker=ref<HTMLDialogElement>(), field=ref<HTMLInputElement>();
const selected=computed(()=>props.state.workspacePreset);
const filterOnly=computed(()=>ja.value || /^ja11-local-user-[1-5]$/.test(selected.value?.id ?? ''));
const profileNumbers=[1,2,3,4,5];
const profileFor=(n:number)=>props.state.presets.find(p=>p.id===localProfileId(n));
const compatible=computed(()=>!!selected.value && canApplyPreset(selected.value,props.state.model));
const mode = ref<'browse'|'create'|'delete'>('browse');
const showHidden = ref(false);
const name = ref('');
const source = ref<'studio'|'flat'>('studio');
const template = ref<Preset>();
const removing = ref<Preset>();
const feedback = ref('');
const pending = ref(false);
const nameField = ref<HTMLInputElement>();
const groups = computed(() => {
  const matches = available.value.filter(p=>p.name.toLocaleLowerCase().includes(search.value.trim().toLocaleLowerCase()));
  const hidden = props.state.settings.hiddenQuickPresets;
  return [
    {title:'mine' as const, presets:matches.filter(p=>!p.id.startsWith('builtin-') && !hidden.includes(p.id))},
    {title:'factory' as const, presets:matches.filter(p=>p.id.startsWith('builtin-') && !hidden.includes(p.id))},
    {title:'hiddenQuick' as const, presets:showHidden.value ? matches.filter(p=>hidden.includes(p.id)) : []},
  ].filter(group=>group.presets.length);
});
async function browse(){
  mode.value='browse'; feedback.value=''; search.value=''; showHidden.value=false;
  if (!picker.value?.open) picker.value?.showModal();
  await nextTick(); field.value?.focus();
}
async function create(){
  template.value=selected.value;
  source.value=template.value ? 'studio' : 'flat';
  mode.value='create'; feedback.value=''; name.value='';
  if (!picker.value?.open) picker.value?.showModal();
  await nextTick(); nameField.value?.focus();
}
async function submitNew(){
  if (pending.value || !name.value.trim()) return;
  const base=source.value==='studio' && template.value ? template.value : newLocalProfile(1);
  pending.value=true;
  try {
    const reply=await props.invoke({type:'preset.create',value:{...base,name:name.value.trim()}});
    if (reply.ok) picker.value?.close(); else if (reply.error!=='draft-cancelled') feedback.value=props.t('error');
  } finally { pending.value=false; }
}
function confirmDelete(p:Preset){ removing.value=p; feedback.value=''; mode.value='delete'; }
async function deleteSelected(){
  if (!removing.value || pending.value) return;
  pending.value=true;
  try {
    const reply=await props.invoke({type:'preset.delete',value:removing.value.id});
    if (reply.ok) { mode.value='browse'; removing.value=undefined; await nextTick(); field.value?.focus(); }
    else feedback.value=props.t('error');
  } finally { pending.value=false; }
}
async function visibility(p:Preset | undefined,visible:boolean){
  const reply=await props.invoke({type:'quick.list-visible',value:{id:p?.id,visible}});
  if (reply.ok && !p) { showHidden.value=false; search.value=''; }
  feedback.value=reply.ok ? '' : props.t('error');
}
async function select(p:Preset){
  const reply = await props.invoke({type:'workspace.load', value:p.id});
  if (reply.ok) picker.value?.close();
  else if (reply.error!=='draft-cancelled') feedback.value=props.t('error');
}
function profileLabel(id:string){
  const number = profileNumbers.find(n=>localProfileId(n)===id);
  return number ? 'USER'+number+' · ' : '';
}
function dismiss() { void window.desktop.invoke({type:'window.dismiss-quick'}); }
function escape(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.repeat || document.querySelector('dialog[open]')) return;
  event.preventDefault();
  dismiss();
}
let unsubscribeHidden: (() => void) | undefined;
onMounted(() => {
  window.addEventListener('keydown', escape);
  unsubscribeHidden = window.desktop.onQuickHidden(() => {
    document.querySelectorAll<HTMLDialogElement>('dialog[open]').forEach(dialog => dialog.close());
  });
});
onUnmounted(() => {
  window.removeEventListener('keydown', escape);
  unsubscribeHidden?.();
});
const scenes=['vocal','classic','bass','USER1','bypass'] as const;
async function switchSlot(slot:number) {
  await props.invoke({type:'device.select-slot',value:slot});
}

</script>
<template>
  <div class="qdesk">
    <header class="qheader">
      <div class="qidentity"><div class="qdevice"><img :src="art" alt=""></div><div><h1>{{ t('quick') }}</h1><span><i class="signal" :class="{online:connected}"></i>{{ state.model || t('absent') }}</span></div></div>
      <div class="qtools">
        <button v-if="connected" role="switch" :aria-label="t('eq')" :aria-checked="!!state.eq" :disabled="state.busy || state.eq==null && ja" class="eq-switch" @click="invoke({type:'eq.toggle'})">EQ <i></i></button>
        <button type="button" class="qclose" :aria-label="t('close')" :title="t('close')+' (Esc)'" @click="dismiss"><i aria-hidden="true"></i></button>
      </div>
    </header>
    <div class="qbody">
      <section class="qpreset">
        <div class="scope-title"><div><h2>{{ t('studioPreview') }}</h2><button class="qtrigger" :aria-label="t('choosePreset')" aria-haspopup="dialog" @click="browse"><strong>{{ selected?.name || t('choosePreset') }}</strong><span class="control-chevron" aria-hidden="true"></span></button></div><button class="qadd" @click="create"><span aria-hidden="true">+</span>{{ t('addQuick') }}</button></div>
        <div v-if="selected" class="qpreview"><ResponsePlot compact :preset="selected" :label="t('response')" :filter-only="filterOnly" :range="filterOnly ? 12 : 24"/><div class="qaxis"><span>20 Hz</span><span>1 kHz</span><span>20 kHz</span></div></div>
        <div v-if="selected" class="scope-meta"><span>{{ selected.bands.length }} {{ t('bands') }}</span><span>{{ t('preamp') }} <strong>{{ selected.preamp }} dB</strong></span></div>
      </section>
      <section class="qprofiles"><div class="scope-title"><h2>{{ t('localBank') }}</h2><ProfileFeedback :state="state" :t="t"/></div><div class="profile-grid">
        <button v-for="n in profileNumbers" :key="n" :aria-pressed="(state.profileNumber ?? 1)===n" :disabled="state.busy" :aria-label="'USER'+n" :title="profileFor(n)?.name || t('emptyProfile')" @click="invoke({type:'workspace.switch-profile',value:n})"><i :class="{stored:profileFor(n)}"></i>USER{{ n }}</button>
      </div><small v-if="ja" class="bank-hint">{{ t('profilesTarget') }}</small></section>
      <section v-if="ja" class="qslots"><h2>{{ t('scenes') }}</h2><div><button v-for="(s,i) in scenes" :key="s" :aria-pressed="state.slot===i" :disabled="state.busy" @click="switchSlot(i)">{{ s==='USER1'?s:t(s) }}</button></div></section>
    <div v-if="connected" class="qgain"><strong>{{ t('hardwareGain') }}</strong><div><button :disabled="state.busy || state.globalGain==null || state.globalGain <= (ja?-12:-24)" :aria-label="t('lessGain')" @click="invoke({type:'dac.gain-down'})">−</button><output>{{ state.globalGain ?? '—' }} dB</output><button :disabled="state.busy || (state.globalGain ?? 0)>=12" :aria-label="t('moreGain')" @click="invoke({type:'dac.gain-up'})">+</button></div></div>
    <p role="status" class="qstatus">{{ state.busy ? t('busy') : message && message!==t('userApplied') ? message : selected && state.activePreset===selected.id && state.workspaceLive && state.eq ? t('applied')+' · '+selected.name : '' }}</p>
    </div>
    <footer class="qfooter"><button class="full" :disabled="!selected" @click="invoke({type:'window.edit-preset',value:selected?.id})">{{ t('editInStudio') }}</button><button v-if="connected" class="primary" :disabled="state.busy || !compatible" @click="selected && emit('apply',selected)">{{ ja?t('applyUser'):t('apply') }}</button></footer>
    <dialog ref="picker" class="qpicker" :class="{'library-view':mode==='browse'}" aria-labelledby="quick-library-heading">
      <div class="qpickhead"><h2 id="quick-library-heading">{{ t(mode==='browse'?'presets':mode==='create'?'addQuick':removing?.id.startsWith('builtin-')?'removeLibrary':'deleteLocal') }}</h2>
        <button class="qclose" @click="picker?.close()" :aria-label="t('close')"><i aria-hidden="true"></i></button>
      </div>
      <template v-if="mode==='browse'">
        <div class="qsearch"><input ref="field" type="search" v-model="search" :placeholder="t('presetSearch')" :aria-label="t('presetSearch')"><button @click="create">{{ t('addQuick') }}</button></div>
        <div class="qoptions">
          <section v-for="group in groups" :key="group.title"><h3>{{ t(group.title) }}</h3>
            <div class="qrow" v-for="p in group.presets" :key="p.id">
              <button class="qchoice" :aria-pressed="p.id===selected?.id" :disabled="group.title==='hiddenQuick'" @click="select(p)"><strong>{{ p.name }}</strong><small>{{ profileLabel(p.id) }}{{ p.bands.length }} {{ t('bands') }} · {{ p.preamp }} dB</small></button>
              <button v-if="group.title==='mine'" class="qrow-action" :aria-label="t('delete')+' '+p.name" @click="confirmDelete(p)">{{ t('delete') }}</button>
              <button v-else class="qrow-action" @click="visibility(p,group.title==='hiddenQuick')">{{ t(group.title==='hiddenQuick'?'showQuick':'hideQuick') }}</button>
              <button v-if="p.id.startsWith('builtin-')" class="qrow-action" :aria-label="t('removeLibrary')+' '+p.name" @click="confirmDelete(p)">{{ t('delete') }}</button>
            </div>
          </section>
          <p v-if="!groups.length">{{ t(!search && state.settings.hiddenQuickPresets.length ? 'emptyQuick' : 'noMatches') }}</p>
        </div>
        <div class="qlist-footer">
          <button v-if="state.presets.some(p=>!state.settings.hiddenQuickPresets.includes(p.id))" @click="visibility(undefined,false)">{{ t('clearQuick') }}</button>
          <button v-if="state.settings.hiddenQuickPresets.length" @click="visibility(undefined,true)">{{ t('restoreQuick') }}</button>
          <label v-if="state.settings.hiddenQuickPresets.length" class="qhidden"><input v-model="showHidden" type="checkbox">{{ t('hiddenQuick') }} ({{ state.settings.hiddenQuickPresets.length }})</label>
        </div>
      </template>
      <form v-else-if="mode==='create'" class="qform" @submit.prevent="submitNew">
        <label>{{ t('name') }}<input ref="nameField" v-model="name" maxlength="120" required></label>
        <label>{{ t('startFrom') }}<select v-model="source"><option v-if="template" value="studio">{{ t('copyEq') }} · {{ template.name }}</option><option value="flat">{{ t('blankEq') }}</option></select></label>
        <div class="qdialog-actions"><button type="button" @click="browse">{{ t('cancel') }}</button><button class="primary" :disabled="pending || !name.trim()">{{ t('save') }}</button></div>
      </form>
      <template v-else>
        <strong class="qdelete-name">{{ removing?.name }}</strong><p>{{ t(removing?.id.startsWith('builtin-')?'factoryRemovalHint':'deleteHint') }}</p>
        <div class="qdialog-actions"><button @click="browse">{{ t('cancel') }}</button><button class="primary" :disabled="pending" @click="deleteSelected">{{ t('delete') }}</button></div>
      </template>
      <p v-if="feedback" role="status">{{ feedback }}</p>
    </dialog>
  </div>
</template>
<style scoped>
.qdesk{display:grid;grid-template-rows:auto minmax(0,1fr) auto;height:100%;gap:10px;color:var(--text);font-variant-numeric:tabular-nums}
.qdesk h1,.qdesk h2,.qdesk p{margin:0}.qdesk h2{font-size:12px;line-height:1.4;font-weight:650;color:var(--muted)}
.qheader,.qidentity,.qtools,.qgain,.qgain>div,.qpickhead,.qfooter,.scope-title,.scope-meta,.qaxis{display:flex;align-items:center;justify-content:space-between;gap:9px}
.qdesk .qheader{margin:0;padding:0 0 10px;border-bottom:1px solid var(--line)}
.qidentity{min-width:0;justify-content:flex-start}.qidentity h1{font-size:20px;line-height:1.25;letter-spacing:-.03em}.qidentity span{display:flex;gap:6px;align-items:center;color:var(--muted);font-size:12px}
.qdevice{width:42px;height:42px;display:grid;place-items:center;background:var(--panel);border:1px solid var(--line);border-radius:10px}.qdevice img{max-width:30px;height:34px;object-fit:contain}
.signal,.profile-grid i{border-radius:50%;width:6px;height:6px;background:var(--muted)}.signal.online{background:#23885d}
.qdesk .qclose{position:relative;display:grid;place-items:center;width:32px;height:32px;min-height:32px;padding:0;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--muted)}
.qclose i,.qclose i:after{width:14px;height:1.6px;background:currentColor;display:block;border-radius:1px}.qclose i{transform:rotate(45deg)}.qclose i:after{content:'';transform:rotate(90deg)}
.qdesk .qclose:hover{background:var(--raised);border-color:var(--line);color:var(--text)}
.eq-switch{display:flex;align-items:center;gap:7px;padding:4px 8px}.eq-switch i{width:24px;height:14px;border-radius:9px;background:var(--muted);position:relative}.eq-switch i:after{content:'';position:absolute;left:2px;top:2px;width:10px;height:10px;border-radius:50%;background:white}.eq-switch[aria-checked=true] i{background:var(--accent)}.eq-switch[aria-checked=true] i:after{left:12px}
.qbody{display:flex;flex-direction:column;gap:12px;overflow:auto;scrollbar-width:thin;min-height:0;padding:2px}.qbody>*{flex-shrink:0}
.qpreset{border:1px solid var(--line);border-radius:11px;overflow:hidden;background:var(--panel)}
.scope-title{align-items:flex-start;padding:10px 12px 8px}.scope-title>div{min-width:0}.scope-title>span{font-size:11px;color:var(--muted);white-space:nowrap;padding-top:2px}
.qdesk .qtrigger{display:flex;align-items:center;gap:8px;width:100%;min-height:25px;padding:0;background:transparent;border:0;text-align:left;color:var(--text)}.qtrigger strong{font-size:17px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qpreview{padding:0 12px}.qpreview :deep(.mini){height:54px;min-height:0;margin:0}.qaxis{color:var(--muted);font-size:10px;padding:2px 0 5px}.scope-meta{border-top:1px solid var(--line);padding:5px 12px;font-size:12px;background:color-mix(in srgb,var(--accent) 4%,var(--panel))}
.profile-grid,.qslots>div{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-top:5px}.profile-grid button,.qslots button{padding:5px 2px;min-height:31px;font-size:12px}
.profile-grid button{display:flex;align-items:center;justify-content:center;gap:5px}.profile-grid i{width:5px;height:5px;background:transparent;box-shadow:inset 0 0 0 1px currentColor;opacity:.5}.profile-grid .stored{background:currentColor;opacity:1}
.profile-grid button[aria-pressed=true],.qslots button[aria-pressed=true],.qoptions button[aria-pressed=true]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--panel));font-weight:650}
.qgain{font-size:13px}.qgain>div{gap:2px;border:1px solid var(--line);border-radius:7px;background:var(--panel)}.qgain button{border:0;background:transparent;width:32px}.qgain output{text-align:center;min-width:48px}
.qstatus{font-size:12px;color:var(--muted)}.qstatus:empty{display:none}.qdesk .qfooter{margin:0;border-top:1px solid var(--line);padding-top:8px}.qfooter button{flex:1;min-width:0}
.scope-meta strong{margin-left:5px;color:var(--text)}
.qdesk .qadd{display:inline-flex;align-items:center;gap:5px;flex:none;padding:4px 9px;color:var(--accent);font-size:12px;font-weight:600}
.qadd span{font-size:16px;line-height:1}
.qprofiles,.qslots{border-top:1px solid var(--line);padding-top:8px}
.profile-grid button,.qslots button{border-radius:6px}
.qpicker{width:calc(100% - 24px);max-height:calc(100% - 24px);margin:auto;padding:16px;color:var(--text);background:var(--panel);border:1px solid var(--line);border-radius:12px}
.qpicker[open],.qform{display:flex;flex-direction:column;gap:12px;min-height:0}
.qpicker::backdrop{background:#11152055}
.qpicker.library-view{inset:0;margin:0;width:100%;height:100%;max-width:100%;max-height:100%;border:0;border-radius:0}
.library-view .qpickhead{padding-bottom:8px;border-bottom:1px solid var(--line)}
.library-view .qoptions{flex:1}
.qoptions::-webkit-scrollbar{width:4px}.qoptions::-webkit-scrollbar-thumb{background:var(--line);border-radius:4px}
.qdesk .qpickhead h2{font-size:17px;color:var(--text)}
.qsearch,.qdialog-actions,.qhidden{display:flex;align-items:center;gap:8px}
.qsearch input{flex:1;min-width:0}.qsearch button,.qrow-action{flex-shrink:0}
.qoptions{overflow:auto;scrollbar-width:thin;scrollbar-color:var(--line) transparent;min-height:0}
.qoptions h3{font-size:12px;color:var(--muted);margin:4px 0 7px}.qoptions section+section{margin-top:14px}
.qrow{display:flex;align-items:center;border-bottom:1px solid var(--line);gap:6px;padding:2px 1px}
.qdesk .qchoice{flex:1;min-width:0;display:grid;gap:2px;text-align:left;background:transparent;border:1px solid transparent;padding:6px 8px}
.qchoice strong,.qdelete-name{overflow-wrap:anywhere}.qchoice small{color:var(--muted);font-size:11px}
.qdesk .qchoice:hover,.qdesk .qchoice[aria-pressed=true]{background:var(--raised);border-color:var(--line)}
.qdesk .qrow-action{border:0;background:transparent;color:var(--muted);font-size:12px}
.qdesk .qrow-action:hover{background:var(--raised);color:var(--text)}
.qdialog-actions{justify-content:flex-end;border-top:1px solid var(--line);padding-top:10px}
.qlist-footer{display:flex;align-items:center;flex-wrap:wrap;gap:7px;border-top:1px solid var(--line);padding-top:8px}.qlist-footer button{padding:5px 9px}.qlist-footer .qhidden{margin-left:auto}.qhidden{flex-direction:row}.qform label{gap:4px}
</style>

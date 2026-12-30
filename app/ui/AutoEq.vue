<script setup lang="ts">
import { ref, watch, computed } from 'vue';
import ResponsePlot from './ResponsePlot.vue';
import { interpolate, validateCurve, type Curve } from '../domain/curves';
import { logGrid, response, safePreamp } from '../domain/biquad';
import { neutralShape, shapedTarget, standardTuning, type FitResult } from '../domain/optimizer';
import { validatePreset, type Preset } from '../domain/preset';
import { canApplyPreset } from '../hardware/compatible';
import type { Command, Reply } from '../desktop/contracts';
import type { TextKey } from './locales';
const props = defineProps<{model:string|null; invoke:(command:Command)=>Promise<Reply>; t:(key:TextKey)=>string}>();
const emit = defineEmits<{ use:[FitResult]; apply:[Preset] }>();
interface Item { id:number; productName?:string; config?:string; source?:string; label?:string }
const measurements=ref<Item[]>([]), targets=ref<Item[]>([]);
const measurementSearch=ref(''), targetSearch=ref('');
const measurementId=ref<number>(), targetId=ref<number>();
const measured=ref<Curve>([]), target=ref<Curve>([]);
const bands=ref(5), maxGain=ref(12), headroom=ref(1), busy=ref(false), result=ref<FitResult>();
const display = (m:Item) => m.label ?? [m.productName,m.config,m.source].filter(Boolean).join(' / ');
function search(items:Item[], query:string, selected?:number) {
  const matches=items.filter(i=>display(i).toLowerCase().includes(query.toLowerCase())).slice(0,120);
  const current=items.find(i=>i.id===selected);
  if(current && !matches.includes(current)) matches.unshift(current);
  return matches;
}
const measurementOptions=computed(()=>search(measurements.value,measurementSearch.value,measurementId.value));
const targetOptions=computed(()=>search(targets.value,targetSearch.value,targetId.value));
async function load() {
  for (const [kind,items] of [['measurement',measurements],['target',targets]] as const) {
    const reply=await props.invoke({type:'curves.list',value:kind});
    if(reply.ok) items.value=reply.value as Item[];
  }
}
void load();
const sourceFiles=ref<{measurement?:{name:string;curve:Curve};target?:{name:string;curve:Curve}}>({});
const feedback=ref<TextKey>();
async function importCurve(kind:'measurement'|'target',event:Event) {
  const el=event.target as HTMLInputElement,file=el.files?.[0]; el.value='';
  if (!file) return;
  try {
    if(file.size>1500000) throw Error();
    const points:Curve=[];
    for(const line of (await file.text()).split(/\r?\n/)) {
      const row=line.trim();
      if(!row || /^[#*;]/.test(row) || /^(freq(?:uency)?|hz)[,;\s]/i.test(row)) continue;
      const columns=row.split(/[,;\s]+/);
      if(columns.length<2) throw Error();
      points.push([Number(columns[0]),Number(columns[1])]);
    }
    const curve=validateCurve(points);
    if(curve[0]![0]>1000 || curve.at(-1)![0]<1000) throw Error();
    sourceFiles.value[kind]={name:file.name,curve};
    (kind==='measurement'?measurementId:targetId).value=-1;
    (kind==='measurement'?measured:target).value=curve; feedback.value=undefined;
  } catch { feedback.value='invalid'; }
}
const devicePreset=ref<Preset>();
async function readDevice(){
  const model=props.model, reply=await props.invoke({type:'device.read-preset'});
  if(reply.ok && props.model===model) devicePreset.value=reply.value as Preset;
}
watch(()=>props.model,()=>{devicePreset.value=undefined;});
const tuning=ref({...standardTuning});
const edited=ref(false);
const headroomValid=ref(true);
const validResult=computed(()=>{
  if (!result.value || !headroomValid.value) return false;
  try {validatePreset(result.value.preset);return true;} catch {return false;}
});
function updateFilters() {
  if(!result.value) return;
  edited.value=true; feedback.value=undefined; headroomValid.value=false;
  try {
    const preset=validatePreset(result.value.preset);
    result.value.preset.preamp=safePreamp({...preset,preamp:0},headroom.value);
    headroomValid.value=true;
  } catch {feedback.value='invalid';}
}
async function saveResult(){
  if(!result.value) return;
  const r=await props.invoke({type:'preset.save',value:result.value.preset});
  if(r.ok) feedback.value='saved';
}

for (const [kind,id,curve] of [['measurement',measurementId,measured],['target',targetId,target]] as const) {
  watch(id,async (value,_,onCleanup)=>{
    let current=true; onCleanup(()=>{current=false;}); if(value===-1 && sourceFiles.value[kind]) {curve.value=sourceFiles.value[kind]!.curve;return;} curve.value=[];
    if(value===undefined) return;
    const r=await props.invoke({type:'curves.preview',value:{kind,id:value}});
    if(current && r.ok) { try { curve.value=validateCurve(r.value); } catch { curve.value=[]; } }
  });
}
const shape=ref({...neutralShape});
function reset(){bands.value=5;maxGain.value=12;headroom.value=1;tuning.value={...standardTuning};feedback.value=undefined;shape.value={...neutralShape};result.value=undefined;}
function randomPair(){measurementId.value=measurements.value[Math.floor(Math.random()*measurements.value.length)]?.id;targetId.value=targets.value[Math.floor(Math.random()*targets.value.length)]?.id;}
const parameters=computed(()=>({measurementId:measurementId.value,targetId:targetId.value,bands:bands.value,maxGain:maxGain.value,headroom:headroom.value,shape:{...shape.value},tuning:{...tuning.value},measurement:measurementId.value===-1?sourceFiles.value.measurement?.curve:undefined,target:targetId.value===-1?sourceFiles.value.target?.curve:undefined}));
watch(parameters,()=>{result.value=undefined;edited.value=false;feedback.value=undefined;},{flush:'sync'});
const series=computed(()=>{
  const lines=[];
  function normalized(curve:Curve):Curve {
    if(!curve.length) return [];
    const anchor=interpolate(curve,Math.max(curve[0]![0],Math.min(1000,curve.at(-1)![0])));
    const lo=Math.max(20,curve[0]![0]), hi=Math.min(20000,curve.at(-1)![0]);
    return logGrid(256,lo,hi).map(f=>[f,interpolate(curve,Math.min(hi,Math.max(lo,f)))-anchor]);
  }
  const raw=normalized(measured.value);
  let goal:Curve=[];
  try {goal=normalized(target.value.length ? shapedTarget(target.value,shape.value) : []);} catch { /* incomplete numeric input */ }
  if(raw.length) lines.push({label:props.t('measurements'),color:'#56b6e9',points:raw});
  if(goal.length) lines.push({label:props.t('targets'),color:'#c5a858',points:goal});
  if(result.value && validResult.value && raw.length) {
    const preset=result.value.preset;
    lines.push({label:props.t('correction'),color:'#9382ba',points:raw.map(([f])=>[f,response(preset.bands,f)] as [number,number])});
    lines.push({label:props.t('equalized'),color:'var(--trace)',points:raw.map(([f,db])=>[f,db+response(preset.bands,f)] as [number,number])});
  }
  if(devicePreset.value) lines.push({label:props.t('deviceCurve'),color:'#289485',points:logGrid(256).map(f=>[f,response(devicePreset.value!.bands,f)] as [number,number])});
  return lines;
});
async function fit() {
  const params=parameters.value; feedback.value=undefined; busy.value=true; result.value=undefined; headroomValid.value=true;
  try { const r=await props.invoke({type:'curves.fit',value:params}); if(r.ok && parameters.value===params) result.value=r.value as FitResult; }
  finally {busy.value=false;}
}
</script>
<template>
  <section class="autoeq-desk auto-workspace">
    <div class="auto-layout">
      <div class="auto-controls"><div class="section-title"><h2>{{ t('curveSetup') }}</h2><button class="ghost" @click="randomPair" :disabled="!measurements.length || !targets.length">{{ t('randomPair') }}</button></div>
        <div class="curve-choice" v-for="kind in (['measurement','target'] as const)" :key="kind">
          <div class="choice-title"><strong>{{ t(kind==='measurement'?'measurements':'targets') }}</strong><label class="file-choice">{{ t('importCurve') }}<input type="file" accept=".csv,.txt,.tsv" :aria-label="t('importCurve')+' '+kind" @change="importCurve(kind,$event)"></label></div>
          <template v-if="kind==='measurement'"><input type="search" v-model="measurementSearch" :aria-label="t('measurements')" :placeholder="t('searchCurves')"><select v-model="measurementId" :aria-label="t('chooseMeasurement')"><option disabled :value="undefined">{{ t('chooseMeasurement') }}</option><option v-if="sourceFiles.measurement" :value="-1">{{ sourceFiles.measurement.name }}</option><option v-for="m in measurementOptions" :key="m.id" :value="m.id">{{ display(m) }}</option></select></template>
          <template v-else><input type="search" v-model="targetSearch" :aria-label="t('targets')" :placeholder="t('searchCurves')"><select v-model="targetId" :aria-label="t('chooseTarget')"><option disabled :value="undefined">{{ t('chooseTarget') }}</option><option v-if="sourceFiles.target" :value="-1">{{ sourceFiles.target.name }}</option><option v-for="m in targetOptions" :key="m.id" :value="m.id">{{ display(m) }}</option></select></template>
        </div>
        <h3>{{ t('fitControls') }}</h3>
        <div class="fit-params"><label>{{ t('bandCount') }}<input v-model.number="bands" type="number" min="1" max="31"></label><label>{{ t('maxBoost') }}<input v-model.number="maxGain" type="number" min="0" max="12" step=".5"></label><label>{{ t('headroom') }}<input v-model.number="headroom" type="number" min="0" max="12" step=".5"></label></div>
        <div class="auto-actions"><button class="primary" :disabled="!measured.length || !target.length || busy || tuning.transitionEnd<=tuning.transitionStart" @click="fit">{{ t(busy?'busy':'fit') }}</button><button @click="reset">{{ t('resetFit') }}</button></div>
      </div>
      <div class="auto-graph"><div class="section-title"><h2>{{ t('response') }}</h2><button v-if="model==='JadeAudio JA11'" @click="readDevice">{{ t('liveRead') }}</button></div>
        <ResponsePlot :label="t('response')" :series="series" :range="30"/><p v-if="!series.length">{{ t('fitHelp') }}</p>
        <small>{{ measurements.length }} {{ t('measurements') }} / {{ targets.length }} {{ t('targets') }}</small>
      </div>
    </div>
    <details open class="auto-tuning"><summary>{{ t('shapeTarget') }}</summary>
      <div class="tune-grid"><label v-for="item in ([['bassGain','bassBoost',-12,12,.1],['bassHz','bassHz',20,1000,1],['bassQ','bassQ',.1,10,.01],['trebleGain','trebleBoost',-12,12,.1],['trebleHz','trebleHz',1000,20000,1],['trebleQ','trebleQ',.1,10,.01],['tilt','tilt',-6,6,.1]] as const)" :key="item[0]">{{ t(item[1]) }}<input type="number" v-model.number="shape[item[0]]" :min="item[2]" :max="item[3]" :step="item[4]"></label>
        <label v-for="item in ([['smoothing','smooth',0,4,.01],['trebleSmoothing','trebleSmooth',0,4,.01],['trebleMultiplier','trebleFactor',0,4,.1],['maxSlope','slopeLimit',.1,100,.1],['transitionStart','transitionLo',20,19999,10],['transitionEnd','transitionHi',21,20000,10]] as const)" :key="item[0]">{{ t(item[1]) }}<input v-model.number="tuning[item[0]]" type="number" :min="item[2]" :max="item[3]" :step="item[4]"></label>
      </div>
    </details>
    <div v-if="result" class="auto-output"><div class="fit-summary"><div><h2>{{ t('fittedBands') }}</h2><p>{{ edited?t('editedCurve'):'RMS '+result.rmsBefore.toFixed(2)+' → '+result.rmsAfter.toFixed(2)+' dB' }} · {{ t('preamp') }} {{ result.preset.preamp }} dB</p></div><div class="sound-actions"><button :disabled="!validResult" @click="saveResult">{{ t('save') }}</button><button :disabled="!validResult" @click="emit('use',result)">{{ t('openEditor') }}</button><button v-if="validResult && canApplyPreset(result.preset,model)" class="primary" @click="emit('apply',result.preset)">{{ t('apply') }}</button></div></div>
      <div class="fit-filters"><fieldset v-for="(b,i) in result.preset.bands" :key="i"><legend>{{ t('filter') }} {{ i+1 }}</legend><input type="range" min="-12" max="12" step=".1" v-model.number="b.gain" :aria-label="t('gain')+' '+(i+1)" @input="updateFilters">
        <div><label>dB<input type="number" min="-12" max="12" step=".1" v-model.number="b.gain" @change="updateFilters"></label><label>Hz<input type="number" min="20" max="20000" v-model.number="b.frequency" @change="updateFilters"></label><label>Q<input type="number" min=".1" max="128" step=".01" v-model.number="b.q" @change="updateFilters"></label></div><select v-model="b.type" @change="updateFilters" :aria-label="t('filter')+' '+(i+1)"><option v-for="type in (['peak','lowShelf','highShelf'] as const)" :value="type">{{ t(type) }}</option></select>
      </fieldset></div>
    </div><p v-if="feedback" role="status">{{ t(feedback) }}</p>
  </section>
</template>
<style scoped>
.auto-workspace{padding:clamp(12px,1.4vw,22px)}.auto-layout{display:grid;grid-template-columns:minmax(260px,.8fr) minmax(0,1.7fr);gap:clamp(14px,2vw,30px);align-items:stretch}.auto-controls{display:grid;gap:10px;align-content:start}.auto-workspace h2,.auto-workspace h3,.auto-workspace p{margin:0}.auto-workspace h2{font-size:17px}.auto-workspace h3,.choice-title strong{font-size:14px}.section-title,.choice-title,.auto-actions,.fit-summary{display:flex;align-items:center;justify-content:space-between;gap:8px}.section-title{margin:0}.curve-choice{display:grid;gap:4px;min-width:0}.curve-choice select,.curve-choice input,.tune-grid input,.fit-filters input{width:100%;min-width:0}.file-choice{position:relative;overflow:hidden;cursor:pointer;color:var(--text);text-decoration:underline;font-size:12px}.file-choice:focus-within{outline:2px solid var(--accent)}.file-choice input{position:absolute;inset:0;opacity:0;cursor:pointer}.fit-params,.tune-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:end;gap:8px}.auto-actions button:first-child{flex:1}.auto-graph{display:flex;flex-direction:column;justify-content:center;gap:10px;min-width:0;padding:12px;background:var(--panel)}.auto-graph .section-title{margin-bottom:auto}.auto-graph small,.auto-graph p,.fit-summary p{color:var(--muted);font-size:12px}.auto-graph small{text-align:right;margin-top:auto}.auto-tuning,.auto-output{border-top:1px solid var(--line);margin-top:16px;padding-top:12px}.auto-tuning summary{font-weight:650;cursor:pointer}.tune-grid{grid-template-columns:repeat(auto-fit,minmax(135px,1fr));margin-top:10px}.tune-grid label,.fit-filters label,.fit-params label{display:grid;gap:4px;font-size:12px;color:var(--muted);min-width:0}.fit-summary{margin:0;padding:0;border:0;flex-wrap:wrap}.fit-filters{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:12px}.fit-filters fieldset{min-width:0;border:1px solid var(--line);border-radius:6px;padding:8px}.fit-filters legend{padding:0 4px;font-weight:600}.fit-filters fieldset>div{display:grid;grid-template-columns:1fr 1.2fr 1fr;gap:4px}.fit-filters select{margin-top:6px;width:100%}.fit-filters input{padding-inline:4px}
@media(max-width:1000px){.auto-layout{grid-template-columns:minmax(205px,.75fr) minmax(0,1fr);gap:10px}.tune-grid{grid-template-columns:repeat(4,minmax(0,1fr))}.auto-controls .section-title{flex-wrap:wrap}.auto-graph{padding:8px}}
.auto-workspace .fit-params label{justify-content:stretch}
.auto-workspace .fit-params input{width:100%}
.tune-grid{grid-template-columns:repeat(7,minmax(0,1fr))}
.auto-graph :deep(.instrument-plot){grid-template-rows:clamp(160px,26vh,290px) 22px auto}
@media(max-width:1380px){.tune-grid{grid-template-columns:repeat(5,minmax(0,1fr))}}
@media(max-width:1000px){.tune-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
</style>

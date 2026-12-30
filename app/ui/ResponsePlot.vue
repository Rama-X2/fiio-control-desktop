<script setup lang="ts">
import { computed, ref } from 'vue';
import type { Curve } from '../domain/curves';
import { logGrid, response } from '../domain/biquad';
import type { Preset } from '../domain/preset';
const props = defineProps<{
  label: string; preset?: Preset; series?: { label: string; points: Curve; color: string }[];
  compact?: boolean; editable?: boolean; selected?: number; range?: number; filterOnly?: boolean;
}>();
const emit = defineEmits<{ select: [number]; change: [index: number, frequency: number, gain: number] }>();
const field = ref<HTMLElement>();
const drag = ref<number>();
const domain = computed(() => props.range ?? 24);
const offset = computed(() => props.filterOnly ? 0 : props.preset?.preamp ?? 0);
const ticks = [20,50,100,200,500,1000,2000,5000,10000,20000];
const x = (frequency: number) => Math.log10(frequency / 20) / 3 * 100;
const y = (db: number) => 50 - db / domain.value * 50;
const traces = computed(() => {
  try {
    const lines = props.series ?? (props.preset ? [{label:props.label, color:'var(--trace)', points:logGrid(props.compact ? 80 : 256).map(f => [f,response(props.preset!.bands,f)+offset.value] as [number,number])}] : []);
    return lines.map(line => ({ ...line, path:line.points.filter(([f,db]) => f >= 20 && f <= 20000 && Number.isFinite(db)).map(([f,db],i) => (i ? 'L':'M') + x(f).toFixed(3) + ' ' + y(db).toFixed(3)).join(' ') }));
  } catch { return []; }
});
function start(event: PointerEvent, index: number) {
  if (event.button !== 0) return;
  drag.value = index; emit('select',index);
  (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
}
function move(event: PointerEvent) {
  if (drag.value === undefined || !field.value || !props.preset) return;
  const box = field.value.getBoundingClientRect();
  const fx = Math.min(1,Math.max(0,(event.clientX-box.left)/box.width));
  const gain = (0.5-(event.clientY-box.top)/box.height)*2*domain.value - offset.value;
  emit('change',drag.value,Math.round(20*1000**fx),Math.min(12,Math.max(props.filterOnly ? -12 : -24,Math.round(gain*10)/10)));
}
</script>
<template>
  <div class="instrument-plot" :class="{mini:compact}" :aria-label="label">
    <div v-if="!compact" class="level-scale"><span v-for="n in [1,.5,0,-.5,-1]" :key="n">{{ n * domain }} dB</span></div>
    <div ref="field" class="plot-field">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" :aria-label="label">
        <path v-for="f in ticks" :key="f" :d="`M${x(f)},0V100`" class="ruling"/>
        <path v-for="level in [0,25,50,75,100]" :key="level" :d="`M0,${level}H100`" class="ruling" :class="{zero:level===50}"/>
        <path v-for="trace in traces" :key="trace.label" :d="trace.path" fill="none" :stroke="trace.color" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
      </svg>
      <template v-if="editable && preset">
        <button v-for="(band,i) in preset.bands" :key="i" class="plot-handle" :class="{chosen:i===selected, bypass:!band.enabled}"
          :style="{left:x(band.frequency)+'%',top:Math.max(0, Math.min(100,y(band.gain + offset)))+'%'}"
          :aria-label="`${i+1} · ${band.frequency} Hz · ${band.gain} dB`" :title="`${band.frequency} Hz / ${band.gain} dB`"
          @focus="emit('select',i)" @click="emit('select',i)" @pointerdown="start($event,i)" @pointermove="move" @lostpointercapture="drag=undefined">{{ i+1 }}</button>
      </template>
    </div>
    <div v-if="!compact" class="freq-scale"><span v-for="f in ticks" :key="f" :style="{left:x(f)+'%'}">{{ f>=1000 ? f/1000+'k' : f }}</span></div>
    <div v-if="series?.length && !compact" class="trace-key"><span v-for="line in series" :key="line.label"><i :style="{background:line.color}"></i>{{ line.label }}</span></div>
  </div>
</template>

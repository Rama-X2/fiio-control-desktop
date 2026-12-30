<script setup lang="ts">
import { computed } from 'vue';
import type { AppState } from '../desktop/contracts';
import type { TextKey } from './locales';
const props = defineProps<{state:AppState; t:(key:TextKey)=>string}>();
const feedback = computed(() => {
  const s = props.state;
  if (s.connection !== 'ready' || s.model !== 'JadeAudio JA11') return;
  if (s.applyingProfile) return {label:'applyingToDac' as const, profile:s.applyingProfile};
  if (s.unconfirmedProfile) return {label:'unconfirmedDac' as const, profile:s.unconfirmedProfile};
  const profile = /^ja11-local-user-([1-5])$/.exec(s.activePreset ?? '');
  if (profile && s.slot === 3 && s.eq) return {label:'activeOnDac' as const,profile:profile[1]};
});
</script>
<template>
  <span class="profile-feedback" role="status" aria-live="polite"><template v-if="feedback">{{ t(feedback.label) }} · USER{{ feedback.profile }}</template></span>
</template>
<style scoped>
.profile-feedback:empty { display:none }
.profile-feedback { font-size:.82rem; font-weight:600 }
</style>

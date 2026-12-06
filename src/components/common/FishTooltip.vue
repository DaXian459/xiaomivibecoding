<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue';
import { clamp } from '@/engine/tankMotion';
import { speciesTraitsText, useAquariumStore } from '@/stores/useAquariumStore';

const store = useAquariumStore();
const tooltipRef = ref<HTMLDivElement | null>(null);
const coords = ref({ left: 12, top: 12 });

const species = computed(() => store.tooltip.species);

function reposition() {
  const el = tooltipRef.value;
  if (!el || !store.tooltip.visible) return;
  const gap = 12;
  const width = el.offsetWidth || 272;
  const height = el.offsetHeight || 110;
  const { clientX, clientY } = store.tooltip;
  const x =
    clientX + gap + width <= window.innerWidth - gap
      ? clientX + gap
      : clientX - gap - width;
  const y =
    clientY + gap + height <= window.innerHeight - gap
      ? clientY + gap
      : clientY - gap - height;
  coords.value = {
    left: clamp(x, gap, Math.max(gap, window.innerWidth - width - gap)),
    top: clamp(y, gap, Math.max(gap, window.innerHeight - height - gap)),
  };
}

watch(
  () => [store.tooltip.visible, store.tooltip.clientX, store.tooltip.clientY, store.tooltip.species?.id],
  async () => {
    if (store.tooltip.visible) {
      await nextTick();
      reposition();
    }
  },
);
</script>

<template>
  <div
    id="fish-tooltip"
    ref="tooltipRef"
    class="fish-tooltip"
    aria-hidden="true"
    :hidden="!store.tooltip.visible || !species"
    :style="{ left: `${coords.left}px`, top: `${coords.top}px` }"
  >
    <strong>{{ species?.name }}</strong>
    <p>{{ species ? `习性 · ${species.habits}` : '' }}</p>
    <p>{{ species ? `特点 · ${speciesTraitsText(species)}` : '' }}</p>
  </div>
</template>

<style scoped>
.fish-tooltip {
  position: fixed;
  z-index: 30;
  width: 17.5rem;
  max-width: calc(100vw - 24px);
  padding: 0.72rem 0.88rem;
  border: 1px solid rgba(114, 224, 204, 0.42);
  border-radius: var(--radius-md);
  background: rgba(11, 32, 43, 0.92);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  color: #def5f2;
  font-size: 0.84rem;
  line-height: 1.5;
  box-shadow: 0 12px 32px rgba(2, 10, 16, 0.65);
  pointer-events: none;
}

.fish-tooltip strong {
  color: var(--accent-mint);
  font-size: 0.92rem;
}

.fish-tooltip p {
  margin-top: 0.3rem;
}
</style>

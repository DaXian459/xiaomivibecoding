<script setup lang="ts">
import { ref } from 'vue';
import type { SpeciesProfile } from '@/domain/types';
import { speciesTraitsText, useAquariumStore } from '@/stores/useAquariumStore';

const props = defineProps<{
  species: SpeciesProfile;
  photoCategory?: string;
  videoFile?: string;
}>();

const store = useAquariumStore();
const detailsRef = ref<HTMLDetailsElement | null>(null);

defineExpose({
  get isOpen() {
    return Boolean(detailsRef.value?.open);
  },
});
</script>

<template>
  <details
    ref="detailsRef"
    class="fish-traits"
    @toggle="detailsRef?.open && store.hideTooltip()"
  >
    <summary>习性与特点</summary>
    <p>习性 · {{ props.species.habits }}</p>
    <p>特点 · {{ speciesTraitsText(props.species) }}</p>
    <div v-if="photoCategory" class="catalog-media">
      <small>图片参考 · Wikimedia Commons Category:{{ photoCategory }}</small>
      <small v-if="videoFile">视频参考 · Wikimedia Commons File:{{ videoFile }}</small>
    </div>
  </details>
</template>

<style scoped>
.fish-traits {
  margin-top: 0.28rem;
  color: var(--text-secondary);
  font-size: 0.8125rem;
  line-height: 1.52;
}

.fish-traits summary {
  color: var(--accent-mint);
  font-size: 0.8125rem;
  min-height: 36px;
}

.fish-traits p {
  margin-top: 0.25rem;
}

.catalog-media {
  display: flex;
  flex-wrap: wrap;
  gap: 0.22rem 0.85rem;
  margin-top: 0.42rem;
  color: var(--text-muted);
}
</style>

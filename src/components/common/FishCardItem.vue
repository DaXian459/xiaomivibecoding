<script setup lang="ts">
import { computed, ref } from 'vue';
import { AquariumEconomy as economy } from '@/domain/economy';
import { HABIT_NAMES, SPECIES_BY_ID } from '@/domain/speciesData';
import type { FishRecord } from '@/domain/types';
import {
  atlas,
  formatStat,
  signedStat,
  useAquariumStore,
} from '@/stores/useAquariumStore';
import FishCanvasIcon from './FishCanvasIcon.vue';
import FishTraitsDetails from './FishTraitsDetails.vue';

const props = defineProps<{
  fish: FishRecord;
  active: boolean;
}>();

const store = useAquariumStore();
const traitsRef = ref<InstanceType<typeof FishTraitsDetails> | null>(null);

const species = computed(() => SPECIES_BY_ID.get(props.fish.species)!);
const glowPalette = computed(() =>
  props.fish.glow && props.fish.glowColor ? atlas.glowPalettes[props.fish.glowColor] : null,
);

const stageLabel = computed(() => {
  const counts = store.snapshot.value.counts;
  if (props.active && props.fish.adult && economy.schooling(props.fish.species, counts)) {
    return '成鱼 · 群游 ×1.4';
  }
  return props.fish.adult ? '成鱼' : '幼鱼';
});

const salePrice = computed(() => economy.salePrice(props.fish, species.value.price));

const transferDisabled = computed(() => {
  const s = store.snapshot.value;
  return props.active
    ? s.reserve.length >= s.tankCount * economy.tankSize
    : s.fish.length >= s.capacity;
});

const transferLabel = computed(() => {
  if (transferDisabled.value) {
    return props.active ? '需购买小鱼缸' : '展位已满';
  }
  const delta = store.projectedTransferDelta(props.fish, props.active);
  return `${props.active ? '转为候展' : '调回展出'} · ${signedStat(delta)} / 分钟`;
});

function onPointerMove(event: PointerEvent) {
  if (event.pointerType === 'mouse' && !event.buttons) {
    store.showTooltip(traitsRef.value?.isOpen ? null : species.value, event.clientX, event.clientY);
  }
}
</script>

<template>
  <li
    class="fish-card"
    :style="glowPalette ? { '--fish-glow': glowPalette.light } : undefined"
    @pointermove="onPointerMove"
    @pointerleave="store.clearHover()"
  >
    <div class="fish-card-header">
      <FishCanvasIcon
        :species="species"
        :variant="fish.id"
        :color-variant="fish.colorVariant ?? 0"
        :glow-color="fish.glowColor"
      />
      <div class="fish-title-wrap">
        <div class="fish-title-line">
          <h3>{{ species.name }}</h3>
          <span class="fish-id-tag">#{{ fish.id }}</span>
        </div>
        <small class="species-class">
          {{ (species.large ? '大型 · ' : '') + HABIT_NAMES[species.group] }}
        </small>
      </div>
      <span v-if="glowPalette" class="fish-glow-badge">发光 · {{ glowPalette.name }}</span>
      <span class="fish-life" :class="{ 'is-schooling': stageLabel.includes('群游') }">
        {{ stageLabel }}
      </span>
    </div>

    <div v-show="active || !fish.adult" class="fish-stats">
      <div class="fish-stat">
        <div class="fish-stat-label">
          <span>成长</span>
          <span class="fish-stat-value">{{ formatStat(fish.growth) }}</span>
        </div>
        <div class="meter-track" aria-hidden="true">
          <div class="meter-fill meter-growth" :style="{ width: `${fish.growth}%` }" />
        </div>
      </div>

      <div v-show="active" class="fish-stat">
        <div class="fish-stat-label">
          <span>饥饿</span>
          <span class="fish-stat-value">{{ formatStat(fish.hunger) }}</span>
        </div>
        <div class="meter-track" aria-hidden="true">
          <div class="meter-fill meter-hunger" :style="{ width: `${fish.hunger}%` }" />
        </div>
      </div>

      <div v-show="active" class="fish-stat">
        <div class="fish-stat-label">
          <span>健康</span>
          <span class="fish-stat-value">{{ formatStat(fish.health) }}</span>
        </div>
        <div class="meter-track" aria-hidden="true">
          <div class="meter-fill meter-health" :style="{ width: `${fish.health}%` }" />
        </div>
      </div>
    </div>

    <FishTraitsDetails ref="traitsRef" :species="species" />

    <button
      v-show="fish.adult && !store.saleModeOpen.value"
      type="button"
      class="buy-button transfer"
      :disabled="transferDisabled"
      :aria-label="`${species.name} #${fish.id}，${transferLabel}`"
      @click="store.transferFish(fish.id)"
    >
      {{ transferLabel }}
    </button>

    <label v-show="store.saleModeOpen.value" class="sale-choice">
      <input
        type="checkbox"
        :checked="store.saleSelection.has(fish.id)"
        :aria-label="`出售${species.name} #${fish.id}，${salePrice} 金币`"
        @change="store.toggleFishSaleSelection(fish.id, ($event.target as HTMLInputElement).checked)"
      />
      <span>出售 · {{ salePrice }} 金币</span>
    </label>
  </li>
</template>

<style scoped>
.fish-card {
  padding: 0.68rem 0.78rem;
  border: 1px solid rgba(110, 184, 196, 0.2);
  border-radius: var(--radius-md);
  background: var(--glass-inset);
  transition: border-color 0.2s ease, background 0.2s ease;
}

.fish-card:hover {
  border-color: rgba(110, 220, 200, 0.38);
  background: rgba(14, 34, 46, 0.78);
}

.fish-card-header {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.52rem;
  margin-bottom: 0.35rem;
}

.fish-title-wrap {
  min-width: 0;
  flex: 1 1 auto;
}

.fish-title-line {
  display: flex;
  align-items: baseline;
  gap: 0.35rem;
}

.fish-id-tag {
  color: var(--text-muted);
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
}

.fish-title-wrap .species-class {
  margin: 0.08rem 0 0;
}

.fish-life {
  margin-left: auto;
  padding: 0.12rem 0.48rem;
  border-radius: 999px;
  background: rgba(25, 58, 70, 0.65);
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-weight: 600;
}

.fish-life.is-schooling {
  background: rgba(45, 130, 112, 0.42);
  border: 1px solid rgba(92, 225, 198, 0.36);
  color: #cffef1;
}

.fish-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.55rem;
  margin: 0.42rem 0 0.2rem;
}

.fish-stat {
  min-width: 0;
}

.fish-stat-label {
  display: flex;
  justify-content: space-between;
  gap: 0.18rem;
  color: var(--text-secondary);
  font-size: 0.78rem;
  font-variant-numeric: tabular-nums;
}

.fish-stat-value {
  color: var(--text-primary);
  font-weight: 620;
}

.meter-track {
  height: 0.32rem;
  margin-top: 0.22rem;
  overflow: hidden;
  border-radius: 999px;
  background: rgba(34, 64, 78, 0.72);
}

.meter-fill {
  height: 100%;
  border-radius: inherit;
  transition: width 0.25s ease;
}

.meter-growth {
  background: linear-gradient(90deg, #5ec9f2, #9be6ff);
}

.meter-hunger {
  background: linear-gradient(90deg, #e5a34b, #fbd07c);
}

.meter-health {
  background: linear-gradient(90deg, #43d3a6, #89f7cf);
}

.transfer {
  margin-top: 0.45rem;
  width: 100%;
}

.sale-choice {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  min-height: 44px;
  margin-top: 0.35rem;
  padding: 0.2rem 0.45rem;
  border-radius: var(--radius-sm);
  background: rgba(246, 197, 111, 0.08);
  color: var(--accent-gold);
  font-size: 0.86rem;
  font-weight: 620;
  cursor: pointer;
}

.sale-choice input {
  width: 1.05rem;
  height: 1.05rem;
  accent-color: var(--accent-mint);
}
</style>

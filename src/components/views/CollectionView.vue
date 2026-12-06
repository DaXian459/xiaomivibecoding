<script setup lang="ts">
import { computed } from 'vue';
import {
  HABIT_NAMES,
  PHOTO_CATEGORIES,
  SPECIES,
  SPECIES_VIDEOS,
} from '@/domain/speciesData';
import type { FreshwaterSpecies, HabitGroup } from '@/domain/types';
import { matchesSpeciesFilter, useAquariumStore } from '@/stores/useAquariumStore';
import FishCanvasIcon from '../common/FishCanvasIcon.vue';
import FishTraitsDetails from '../common/FishTraitsDetails.vue';
import RosterFilterBar from '../common/RosterFilterBar.vue';

const store = useAquariumStore();
const s = computed(() => store.snapshot.value);

const collectedSet = computed(() => new Set(s.value.catalog));

const visibleSpeciesCount = computed(
  () =>
    SPECIES.filter((sp) => matchesSpeciesFilter(store.filters.catalog, sp, undefined, false)).length,
);

const groups = computed(() => {
  return (Object.entries(HABIT_NAMES) as Array<[HabitGroup, string]>).map(([groupKey, groupName]) => {
    const allInGroup = SPECIES.filter((sp) => sp.group === groupKey);
    const visibleCount = allInGroup.filter((sp) =>
      matchesSpeciesFilter(store.filters.catalog, sp, undefined, false),
    ).length;
    return {
      key: groupKey,
      name: groupName,
      allInGroup,
      visibleCount,
    };
  });
});

function onCardPointerMove(event: PointerEvent, species: FreshwaterSpecies, cardEl: HTMLElement) {
  if (event.pointerType === 'mouse' && !event.buttons) {
    const openDetails = cardEl.querySelector('details')?.open;
    store.showTooltip(openDetails ? null : species, event.clientX, event.clientY);
  }
}
</script>

<template>
  <section id="collection" class="glass-panel catalog-panel" data-view aria-labelledby="catalog-title">
    <div class="panel-heading">
      <h2 id="catalog-title">鱼种育成图鉴</h2>
      <div class="catalog-progress">
        <progress
          id="catalog-progress"
          aria-label="已育成鱼种"
          :max="SPECIES.length"
          :value="s.catalog.length"
        />
        <span id="catalog-count" class="capacity">{{ s.catalog.length }} / {{ SPECIES.length }}</span>
      </div>
    </div>

    <RosterFilterBar area="catalog" :visible-count="visibleSpeciesCount" />

    <div id="catalog-list">
      <section
        v-for="group in groups"
        v-show="group.visibleCount > 0"
        :key="group.key"
        class="catalog-group"
      >
        <h3>{{ group.name }} · {{ group.visibleCount }} 种</h3>
        <ul class="catalog-list">
          <li
            v-for="species in group.allInGroup"
            v-show="matchesSpeciesFilter(store.filters.catalog, species, undefined, false)"
            :key="species.id"
            :class="{ collected: collectedSet.has(species.id) }"
            @pointermove="onCardPointerMove($event, species, $event.currentTarget as HTMLElement)"
            @pointerleave="store.clearHover()"
          >
            <FishCanvasIcon :species="species" :variant="2" />
            <div class="catalog-card-meta">
              <strong>{{ species.name }}</strong>
              <small class="species-class">
                {{ (species.large ? '大型 · ' : '') + HABIT_NAMES[species.group] }}
              </small>
              <small class="collect-status">
                {{ collectedSet.has(species.id) ? '已育成' : '待育成' }}
              </small>
            </div>
            <FishTraitsDetails
              class="catalog-traits"
              :species="species"
              :photo-category="PHOTO_CATEGORIES[species.id]"
              :video-file="SPECIES_VIDEOS[species.id]"
            />
          </li>
        </ul>
      </section>
    </div>
  </section>
</template>

<style scoped>
.catalog-progress {
  display: flex;
  align-items: center;
  gap: 0.65rem;
}

.catalog-progress progress {
  width: clamp(4.5rem, 14vw, 11rem);
  height: 0.55rem;
  accent-color: var(--accent-mint);
}

.catalog-group {
  margin-top: 1.25rem;
}

.catalog-group > h3 {
  margin-bottom: 0.58rem;
  color: #d6f7ee;
}

.catalog-list {
  list-style: none;
  padding: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 14.5rem), 1fr));
  align-items: start;
  gap: 0.75rem;
}

.catalog-list li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 0.25rem 0.68rem;
  padding: 0.82rem;
  border: 1px solid rgba(108, 178, 190, 0.2);
  border-radius: var(--radius-md);
  background: var(--glass-inset);
  color: var(--text-secondary);
  transition: border-color 0.2s ease, transform 0.18s ease;
}

.catalog-list li:hover {
  border-color: rgba(114, 214, 200, 0.36);
}

.catalog-list li :deep(.fish-icon) {
  width: 4.1rem;
  height: 2.85rem;
}

.catalog-list li:not(.collected) :deep(.fish-icon) {
  filter: saturate(0.68) brightness(0.92);
}

.catalog-list li.collected {
  border-color: rgba(92, 225, 198, 0.48);
  background: linear-gradient(145deg, rgba(20, 56, 58, 0.62), rgba(10, 26, 36, 0.78));
}

.catalog-card-meta strong {
  color: var(--text-primary);
  font-size: 0.98rem;
}

.collect-status {
  display: block;
  margin-top: 0.18rem;
  font-size: 0.78rem;
}

.catalog-list li.collected .collect-status {
  color: var(--accent-mint);
  font-weight: 700;
}

.catalog-traits {
  grid-column: 1 / -1;
}
</style>

<script setup lang="ts">
import { computed } from 'vue';
import { AquariumEconomy as economy } from '@/domain/economy';
import { SPECIES_BY_ID } from '@/domain/speciesData';
import type { FishRecord } from '@/domain/types';
import { matchesSpeciesFilter, useAquariumStore } from '@/stores/useAquariumStore';
import FishCardItem from '../common/FishCardItem.vue';
import RosterFilterBar from '../common/RosterFilterBar.vue';
import SaleControlBar from '../common/SaleControlBar.vue';

const store = useAquariumStore();
const s = computed(() => store.snapshot.value);

const visibleReserveCount = computed(
  () =>
    s.value.reserve.filter((fish) =>
      matchesSpeciesFilter(store.filters.reserve, SPECIES_BY_ID.get(fish.species)!, fish, true),
    ).length,
);

const holdingTanks = computed(() => {
  const list: Array<{
    number: number;
    allResidents: FishRecord[];
    visibleResidents: FishRecord[];
    breedingRows: string[];
  }> = [];
  for (let i = 1; i <= s.value.tankCount; i++) {
    const allResidents = s.value.tanks.get(i) || [];
    const visibleResidents = allResidents.filter((fish) =>
      matchesSpeciesFilter(store.filters.reserve, SPECIES_BY_ID.get(fish.species)!, fish, true),
    );
    list.push({
      number: i,
      allResidents,
      visibleResidents,
      breedingRows: store.computeBreedingRows(i, allResidents),
    });
  }
  return list;
});

function goToShop(event: MouseEvent) {
  event.preventDefault();
  store.selectSidebarTab('shop');
  store.navigateTo('aquarium');
}
</script>

<template>
  <section id="reserve" class="glass-panel reserve-view" data-view aria-labelledby="reserve-title">
    <div class="panel-heading">
      <div class="reserve-title-wrap">
        <h2 id="reserve-title">候展繁育区</h2>
        <span class="capacity">
          <span id="reserve-count">{{ s.reserve.length }}</span> 条
        </span>
      </div>
      <a id="reserve-shop" href="#aquarium" class="btn-glass shop-jump-link" @click="goToShop">
        前往商店购置小鱼缸 →
      </a>
    </div>

    <p class="panel-detail">
      候展小缸内的同种成鱼可以自动配对繁育，幼鱼会在原缸长大。随时调回主缸即可赚取展览收入。
    </p>
    <p v-show="store.reserveFeedback.value" id="reserve-feedback" class="reserve-feedback" role="status">
      {{ store.reserveFeedback.value }}
    </p>

    <RosterFilterBar area="reserve" :visible-count="visibleReserveCount" />
    <SaleControlBar v-if="store.currentView.value === 'reserve'" pool-key="reserve" />

    <div v-if="!s.tankCount" class="empty-reserve">
      <p>当前尚未购置候展小鱼缸（每缸 {{ economy.tankPrice }} 金币，可容纳 {{ economy.tankSize }} 条鱼）。</p>
      <button
        type="button"
        class="buy-button btn-primary"
        :disabled="!s.canBuyHoldingTank"
        @click="store.buyHoldingTank()"
      >
        直接购买 1 号小鱼缸 · {{ economy.tankPrice }} 金币
      </button>
    </div>

    <div id="reserve-list" class="reserve-grid">
      <section
        v-for="tank in holdingTanks"
        :key="tank.number"
        class="holding-tank"
      >
        <div class="holding-tank-head">
          <h3>小鱼缸 {{ tank.number }} · {{ tank.allResidents.length }} / {{ economy.tankSize }}</h3>
        </div>

        <ul class="breeding-list" aria-label="本缸繁育">
          <li v-for="(line, idx) in tank.breedingRows" :key="idx">{{ line }}</li>
        </ul>

        <ul class="tank-fish-list">
          <FishCardItem
            v-for="fish in tank.visibleResidents"
            :key="fish.id"
            :fish="fish"
            :active="false"
          />
        </ul>

        <p v-if="!tank.allResidents.length" class="panel-detail empty-tank-hint">
          空置中 · 可从主缸将成鱼转入本缸候展或配对繁育
        </p>
      </section>
    </div>
  </section>
</template>

<style scoped>
.reserve-title-wrap {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.shop-jump-link {
  text-decoration: none;
  font-size: 0.84rem;
}

.reserve-feedback {
  margin-top: 0.45rem;
  color: var(--accent-mint);
  font-size: 0.84rem;
}

.empty-reserve {
  margin-top: 1rem;
  padding: 1.5rem;
  border-radius: var(--radius-md);
  border: 1px dashed rgba(114, 198, 206, 0.34);
  background: var(--glass-inset);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  color: var(--text-secondary);
  font-size: 0.9rem;
}

.reserve-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 19.5rem), 1fr));
  gap: 1rem;
  margin-top: 0.85rem;
}

.holding-tank {
  padding: 0.95rem;
  border: 1px solid rgba(110, 190, 202, 0.24);
  border-radius: var(--radius-md);
  background: var(--glass-inset);
}

.holding-tank-head {
  margin-bottom: 0.45rem;
}

.breeding-list {
  display: grid;
  gap: 0.25rem;
  margin: 0.35rem 0 0.55rem;
  padding: 0;
  list-style: none;
  font-size: 0.82rem;
  color: var(--accent-mint);
  font-variant-numeric: tabular-nums;
}

.breeding-list:empty {
  display: none;
}

.tank-fish-list {
  display: grid;
  gap: 0.55rem;
  list-style: none;
  padding: 0;
}

.empty-tank-hint {
  padding: 0.6rem 0.2rem 0.2rem;
  color: var(--text-muted);
}
</style>

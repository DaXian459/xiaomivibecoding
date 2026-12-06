<script setup lang="ts">
import { computed, ref } from 'vue';
import { AquariumEconomy as economy } from '@/domain/economy';
import { HABIT_NAMES, SPECIES, SPECIES_BY_ID } from '@/domain/speciesData';
import type { FreshwaterSpecies } from '@/domain/types';
import {
  matchesSpeciesFilter,
  signedStat,
  useAquariumStore,
} from '@/stores/useAquariumStore';
import FishCanvasIcon from '../common/FishCanvasIcon.vue';
import FishCardItem from '../common/FishCardItem.vue';
import FishTraitsDetails from '../common/FishTraitsDetails.vue';
import RosterFilterBar from '../common/RosterFilterBar.vue';
import SaleControlBar from '../common/SaleControlBar.vue';

const store = useAquariumStore();
const fishTabRef = ref<HTMLButtonElement | null>(null);
const shopTabRef = ref<HTMLButtonElement | null>(null);

const s = computed(() => store.snapshot.value);

const visibleMainFish = computed(() =>
  s.value.fish.filter((fish) =>
    matchesSpeciesFilter(store.filters.fish, SPECIES_BY_ID.get(fish.species)!, fish, true),
  ),
);

const visibleShopSpecies = computed(() =>
  SPECIES.filter((species) => matchesSpeciesFilter(store.filters.shop, species, undefined, false)),
);

const mainBreedingRows = computed(() => store.computeBreedingRows(0, s.value.fish));

const capacityUpgradeText = computed(() => {
  const { price, nextCapacity } = s.value.capacityInvestment;
  if (!nextCapacity || price === undefined) return `容量上限 ${economy.maxCapacity} 条`;
  let detail = `${s.value.capacity} → ${nextCapacity} 条 · 最高 ${economy.maxCapacity} 条`;
  if (s.value.coins < price) detail += ` · 还差 ${price - s.value.coins} 金币`;
  return detail;
});

const capacityButtonText = computed(() => {
  const { price, blocked } = s.value.capacityInvestment;
  return blocked || `扩容 · ${price} 金币`;
});

function onTabKeydown(event: KeyboardEvent, current: 'fish' | 'shop') {
  let next: 'fish' | 'shop' | null = null;
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    next = current === 'fish' ? 'shop' : 'fish';
  } else if (event.key === 'Home') {
    next = 'fish';
  } else if (event.key === 'End') {
    next = 'shop';
  }
  if (!next) return;
  event.preventDefault();
  store.selectSidebarTab(next);
  if (next === 'fish') fishTabRef.value?.focus();
  else shopTabRef.value?.focus();
}

function shopDetailText(species: FreshwaterSpecies): string {
  const { nowDelta, adultDelta, restriction } = store.projectedBuyRates(species);
  return `即时 ${signedStat(nowDelta)} · 成年 ${signedStat(adultDelta)} / 分钟${restriction ? ` · ${restriction}` : ''}`;
}

function onShopCardPointerMove(event: PointerEvent, species: FreshwaterSpecies, cardEl: HTMLElement) {
  if (event.pointerType === 'mouse' && !event.buttons) {
    const openDetails = cardEl.querySelector('details')?.open;
    store.showTooltip(openDetails ? null : species, event.clientX, event.clientY);
  }
}
</script>

<template>
  <aside class="sidebar" aria-label="鱼群和商店">
    <div class="glass-panel sidebar-panel">
      <div class="sidebar-tabs" role="tablist" aria-label="展馆管理">
        <button
          id="fish-tab"
          ref="fishTabRef"
          type="button"
          role="tab"
          :aria-selected="store.sidebarTab.value === 'fish'"
          aria-controls="fish-panel"
          aria-labelledby="fish-tab-name"
          aria-describedby="capacity"
          :tabindex="store.sidebarTab.value === 'fish' ? 0 : -1"
          @click="store.selectSidebarTab('fish')"
          @keydown="onTabKeydown($event, 'fish')"
        >
          <span id="fish-tab-name">鱼群</span>
          <span id="capacity" class="capacity">{{ s.fish.length }} / {{ s.capacity }}</span>
        </button>

        <button
          id="shop-tab"
          ref="shopTabRef"
          type="button"
          role="tab"
          :aria-selected="store.sidebarTab.value === 'shop'"
          aria-controls="shop-panel"
          aria-labelledby="shop-tab-name"
          aria-describedby="shop-variety"
          :tabindex="store.sidebarTab.value === 'shop' ? 0 : -1"
          @click="store.selectSidebarTab('shop')"
          @keydown="onTabKeydown($event, 'shop')"
        >
          <span id="shop-tab-name">商店</span>
          <span id="shop-variety" class="capacity">{{ SPECIES.length }} 种</span>
        </button>
      </div>

      <!-- Fish Roster Tab Panel -->
      <div
        id="fish-panel"
        role="tabpanel"
        aria-labelledby="fish-tab"
        tabindex="0"
        :hidden="store.sidebarTab.value !== 'fish'"
      >
        <RosterFilterBar area="fish" :visible-count="visibleMainFish.length" />
        <SaleControlBar v-if="store.currentView.value === 'aquarium'" pool-key="fish" />

        <ul id="fish-list" class="fish-list">
          <FishCardItem
            v-for="fish in visibleMainFish"
            :key="fish.id"
            :fish="fish"
            :active="true"
          />
        </ul>

        <section class="breeding-panel" aria-label="主缸繁育">
          <div class="breeding-header">
            <h3>自动繁育</h3>
            <details class="breeding-rules">
              <summary>繁育规则</summary>
              <div class="breeding-rules-body">
                <p class="panel-detail">同缸 2 条同种成鱼每 5 分钟繁育一胎，少于 2 条时进度清零。</p>
                <p class="panel-detail">小缸无空位时继续待产；开启发光筛选后，普通幼鱼不占位，本轮繁育结束。</p>
              </div>
            </details>
          </div>
          <div class="nursery-options">
            <label>
              <input
                id="auto-nursery"
                type="checkbox"
                :checked="s.autoNursery"
                @change="store.setNurseryOption('autoNursery', ($event.target as HTMLInputElement).checked)"
              />
              主缸满时，幼鱼自动进入候展小缸
            </label>
            <label>
              <input
                id="nursery-glow-only"
                type="checkbox"
                :checked="s.nurseryGlowOnly"
                :disabled="!s.autoNursery"
                @change="store.setNurseryOption('nurseryGlowOnly', ($event.target as HTMLInputElement).checked)"
              />
              转入时只保留发光幼鱼
            </label>
          </div>
          <ul id="main-breeding" class="breeding-list">
            <li v-for="(line, idx) in mainBreedingRows" :key="idx">{{ line }}</li>
          </ul>
        </section>
      </div>

      <!-- Shop Tab Panel -->
      <div
        id="shop-panel"
        role="tabpanel"
        aria-labelledby="shop-tab"
        :hidden="store.sidebarTab.value !== 'shop'"
      >
        <div class="upgrade-card">
          <div>
            <strong>主鱼缸扩容</strong>
            <p id="capacity-upgrade-detail" class="panel-detail">{{ capacityUpgradeText }}</p>
          </div>
          <button
            id="upgrade-capacity"
            type="button"
            class="buy-button"
            aria-describedby="capacity-upgrade-detail"
            :disabled="Boolean(s.capacityInvestment.blocked) || (s.capacityInvestment.price !== undefined && s.coins < s.capacityInvestment.price)"
            @click="store.investUpgrade('capacity')"
          >
            {{ capacityButtonText }}
          </button>
        </div>

        <div class="upgrade-card">
          <div>
            <strong>候展小鱼缸</strong>
            <p class="panel-detail">每缸 5 个位置，可转入成鱼并在原缸繁育。</p>
          </div>
          <button
            id="buy-tank"
            type="button"
            class="buy-button"
            :disabled="!s.canBuyHoldingTank"
            @click="store.buyHoldingTank()"
          >
            购买 · {{ economy.tankPrice }} 金币
          </button>
        </div>

        <RosterFilterBar area="shop" :visible-count="visibleShopSpecies.length" />

        <ul id="shop-list" class="shop-list" tabindex="0" aria-label="可选鱼种">
          <li
            v-for="species in SPECIES"
            v-show="matchesSpeciesFilter(store.filters.shop, species, undefined, false)"
            :key="species.id"
            class="shop-card"
            @pointermove="onShopCardPointerMove($event, species, $event.currentTarget as HTMLElement)"
            @pointerleave="store.clearHover()"
          >
            <FishCanvasIcon :species="species" :variant="2" />
            <div class="shop-info">
              <h3>{{ species.name }}</h3>
              <small class="species-class">
                {{ (species.large ? '大型 · ' : '') + HABIT_NAMES[species.group] }}
              </small>
              <p :id="`shop-${species.id}-detail`" class="shop-detail">
                {{ shopDetailText(species) }}
              </p>
            </div>
            <button
              type="button"
              class="buy-button"
              :aria-label="`购买${species.name}，${species.price} 金币`"
              :aria-describedby="`shop-${species.id}-detail`"
              :disabled="Boolean(store.projectedBuyRates(species).restriction)"
              @click="store.buyFish(species)"
            >
              <span>购买</span>
              <span class="price">
                <span class="coin" aria-hidden="true" />
                <span>{{ species.price }}</span>
              </span>
            </button>
            <FishTraitsDetails class="shop-traits" :species="species" />
          </li>
        </ul>
      </div>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  display: grid;
  gap: 1rem;
  min-width: 0;
}

@media (min-width: 961px) {
  .sidebar {
    position: sticky;
    top: 1.15rem;
    align-self: start;
  }

  .sidebar-panel {
    display: flex;
    flex-direction: column;
    max-height: calc(100dvh - 2.3rem);
    overflow: hidden;
  }

  .sidebar-tabs {
    flex: none;
  }

  #fish-panel,
  #shop-panel {
    flex: 1 1 auto;
    min-height: 0;
    overflow-y: auto;
    padding-right: 0.22rem;
    scrollbar-width: thin;
    scrollbar-color: rgba(110, 214, 195, 0.28) transparent;
  }

  .fish-list,
  .shop-list {
    max-height: none;
    overflow-y: visible;
    padding-right: 0;
  }
}

.sidebar-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.32rem;
  margin-bottom: 0.78rem;
  padding: 0.26rem;
  border-radius: var(--radius-md);
  background: var(--glass-inset);
  border: 1px solid var(--border-subtle);
}

.sidebar-tabs button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.48rem;
  min-height: 44px;
  border: 1px solid transparent;
  border-radius: 0.56rem;
  background: transparent;
  color: var(--text-secondary);
  font-weight: 680;
  cursor: pointer;
  transition: all 0.18s ease;
}

.sidebar-tabs button:hover {
  color: var(--text-primary);
}

.sidebar-tabs button[aria-selected="true"] {
  background: linear-gradient(180deg, rgba(40, 96, 90, 0.75), rgba(24, 62, 66, 0.85));
  border-color: rgba(92, 225, 198, 0.42);
  color: #defff4;
  box-shadow: inset 0 -2px 0 var(--accent-mint);
}

.fish-list,
.shop-list {
  display: grid;
  gap: 0.55rem;
  list-style: none;
  padding: 0;
}

.fish-list {
  max-height: 23rem;
  overflow-y: auto;
  padding-right: 0.15rem;
}

.shop-list {
  max-height: 28rem;
  overflow-y: auto;
  padding-right: 0.15rem;
}

.breeding-panel {
  margin-top: 0.72rem;
  padding: 0.65rem 0.78rem;
  border-radius: var(--radius-md);
  border-left: 3px solid var(--accent-mint);
  background: var(--glass-inset);
}

.breeding-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.35rem 0.6rem;
}

.breeding-rules {
  font-size: 0.78rem;
  color: var(--text-secondary);
}

.breeding-rules[open] {
  flex-basis: 100%;
}

.breeding-rules summary {
  cursor: pointer;
  color: var(--accent-mint);
  font-weight: 600;
  list-style: none;
  user-select: none;
}

.breeding-rules summary::-webkit-details-marker {
  display: none;
}

.breeding-rules summary::before {
  content: '? ';
  opacity: 0.85;
}

.breeding-rules-body {
  margin-top: 0.35rem;
  padding-top: 0.35rem;
  border-top: 1px dashed var(--border-subtle);
  display: grid;
  gap: 0.22rem;
}

.breeding-panel p {
  margin-top: 0;
}

.nursery-options {
  display: grid;
  margin-block: 0.32rem;
}

.nursery-options label {
  display: flex;
  align-items: center;
  gap: 0.48rem;
  min-height: 2.35rem;
  font-size: 0.84rem;
  cursor: pointer;
}

.nursery-options input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--accent-mint);
}

.nursery-options label:has(:disabled) {
  color: var(--text-muted);
  cursor: not-allowed;
}

.breeding-list {
  display: grid;
  gap: 0.28rem;
  max-height: 9rem;
  overflow-y: auto;
  margin-top: 0.45rem;
  padding: 0;
  list-style: none;
  font-size: 0.84rem;
  color: var(--accent-mint);
  font-variant-numeric: tabular-nums;
}

.breeding-list:empty {
  display: none;
}

.upgrade-card {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.65rem;
  padding: 0.65rem 0.75rem;
  border-radius: var(--radius-md);
  border: 1px solid rgba(110, 184, 196, 0.22);
  background: var(--glass-inset);
}

.upgrade-card + .upgrade-card {
  margin-top: 0.48rem;
}

.shop-card {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.55rem;
  padding: 0.6rem 0.68rem;
  border: 1px solid rgba(110, 184, 196, 0.2);
  border-radius: var(--radius-md);
  background: var(--glass-inset);
  transition: border-color 0.18s ease, background 0.18s ease;
}

.shop-card:hover {
  border-color: rgba(110, 220, 200, 0.36);
  background: rgba(14, 34, 46, 0.78);
}

.shop-card :deep(.fish-icon) {
  width: 2.9rem;
  height: 2.5rem;
}

.shop-info {
  min-width: 0;
}

.shop-detail {
  color: var(--text-secondary);
  font-size: 0.8125rem;
  line-height: 1.38;
}

.shop-traits {
  grid-column: 1 / -1;
}

.shop-list .buy-button:disabled {
  pointer-events: none;
}

@media (max-width: 900px) {
  .fish-list,
  .shop-list {
    max-height: none;
  }
}
</style>

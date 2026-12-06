<script setup lang="ts">
import { computed, ref } from 'vue';
import { HABIT_NAMES } from '@/domain/speciesData';
import { isFilterActive, useAquariumStore } from '@/stores/useAquariumStore';

const props = defineProps<{
  area: 'fish' | 'reserve' | 'shop' | 'catalog';
  visibleCount: number;
}>();

const store = useAquariumStore();
const searchInputRef = ref<HTMLInputElement | null>(null);

const ownedList = computed(() => props.area === 'fish' || props.area === 'reserve');
const filter = computed(() => store.filters[props.area]);
const active = computed(() => isFilterActive(filter.value, ownedList.value));

const countLabel = computed(() => {
  if (!props.visibleCount) return '暂无符合条件的鱼';
  return `${props.visibleCount}${ownedList.value ? ' 条' : ' 种'}`;
});

function handleReset() {
  store.resetFilter(props.area);
  searchInputRef.value?.focus();
}
</script>

<template>
  <div
    :id="`${area}-filter`"
    class="species-filter"
    :class="{ 'roster-filter': ownedList }"
  >
    <template v-if="ownedList">
      <input
        ref="searchInputRef"
        v-model="filter.search"
        type="search"
        placeholder="搜索鱼种或 #编号"
        aria-label="搜索鱼种或编号"
        @input="store.bumpUi()"
      />
      <span class="filter-count" role="status">{{ countLabel }}</span>
      <details class="roster-options">
        <summary>筛选条件</summary>
        <div class="roster-fields">
          <label>
            习性
            <select v-model="filter.habit" @change="store.bumpUi()">
              <option value="all">全部习性</option>
              <option v-for="(label, key) in HABIT_NAMES" :key="key" :value="key">
                {{ label }}
              </option>
            </select>
          </label>
          <label>
            阶段
            <select v-model="filter.stage" @change="store.bumpUi()">
              <option value="all">全部阶段</option>
              <option value="adult">成鱼</option>
              <option value="young">幼鱼</option>
            </select>
          </label>
          <label>
            外观
            <select v-model="filter.glow" @change="store.bumpUi()">
              <option value="all">全部外观</option>
              <option value="glow">发光</option>
              <option value="plain">普通</option>
            </select>
          </label>
          <label>
            <input v-model="filter.largeOnly" type="checkbox" @change="store.bumpUi()" />
            仅大型鱼
          </label>
        </div>
      </details>
      <button
        v-show="active"
        type="button"
        class="btn-glass debug-toggle reset-btn"
        @click="handleReset"
      >
        清除筛选
      </button>
    </template>

    <template v-else>
      <label>
        习性
        <select v-model="filter.habit" @change="store.bumpUi()">
          <option value="all">全部习性</option>
          <option v-for="(label, key) in HABIT_NAMES" :key="key" :value="key">
            {{ label }}
          </option>
        </select>
      </label>
      <label>
        <input v-model="filter.largeOnly" type="checkbox" @change="store.bumpUi()" />
        仅大型鱼
      </label>
      <span class="filter-count" role="status">{{ countLabel }}</span>
    </template>
  </div>
</template>

<style scoped>
.species-filter.roster-filter {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 0.32rem 0.55rem;
}

.roster-filter input[type="search"] {
  grid-column: 1 / -1;
  width: 100%;
  min-height: 42px;
  padding: 0.42rem 0.72rem;
}

.roster-filter .filter-count {
  grid-column: 2;
  grid-row: 2;
  align-self: center;
  line-height: 40px;
}

.roster-options {
  grid-column: 1 / -1;
  grid-row: 2;
}

.roster-options summary {
  width: fit-content;
  color: var(--accent-mint);
  min-height: 40px;
}

.roster-fields {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem 0.75rem;
  padding-top: 0.25rem;
}

.reset-btn {
  grid-column: 1 / -1;
  justify-self: start;
  min-height: 38px;
  padding: 0.28rem 0.65rem;
  font-size: 0.8125rem;
}
</style>

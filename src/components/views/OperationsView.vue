<script setup lang="ts">
import { computed } from 'vue';
import { AquariumEconomy as economy } from '@/domain/economy';
import { SPECIES_BY_ID } from '@/domain/speciesData';
import { speciesSummary, useAquariumStore } from '@/stores/useAquariumStore';

const store = useAquariumStore();
const s = computed(() => store.snapshot.value);

const equipmentItems = computed(() => {
  const hallDesc =
    s.value.hall === 0
      ? '一级 · 离线经营延长至 8 小时'
      : s.value.hall === 1
        ? '二级 · 全缸展览收入增加 25%'
        : '全缸收入 ×1.25 · 离线上限 8 小时';

  const defs = [
    {
      key: 'feeder' as const,
      title: '定量喂食器',
      detail: '饥饿达到 55 时自动喂食，离线也生效。',
    },
    {
      key: 'filter' as const,
      title: '循环过滤器',
      detail: '自然下降的水质和清洁度维持在 65%，残饵仍会污染水质。',
    },
    {
      key: 'hall' as const,
      title: '展厅改造',
      detail: hallDesc,
    },
  ];

  return defs.map((item) => {
    const quote = store.getInvestmentRow(item.key);
    const btnText = quote.blocked || `${quote.price} 金币`;
    return {
      ...item,
      quote,
      btnText,
      disabled: Boolean(quote.blocked) || (quote.price !== undefined && s.value.coins < quote.price),
    };
  });
});

const exhibitThemes = computed(() => {
  const counts = s.value.counts;
  const schoolLineup = s.value.exhibits.school;
  const bottomLineup = s.value.exhibits.bottom;
  const bestSchool = Math.max(...economy.schoolSpecies.map((id) => counts[id] || 0));
  const schoolSpeciesList = economy.schoolSpecies.map((id) => SPECIES_BY_ID.get(id)!.name).join('、');

  return [
    {
      key: 'school',
      title: '群游主题展',
      complete: Boolean(schoolLineup),
      status: schoolLineup
        ? '已完成 · 离线上限已延长'
        : `首育 ${Math.min(s.value.catalog.length, 3)}/3 种 · 同种群游成鱼 ${Math.min(bestSchool, 3)}/3 条`,
      detail: schoolLineup
        ? `首次阵容 · ${speciesSummary(schoolLineup.map((f) => f.species))}`
        : `${schoolSpeciesList}。完成后离线经营延长至 2 小时。`,
    },
    {
      key: 'bottom',
      title: '溪底主题展',
      complete: Boolean(bottomLineup),
      status: bottomLineup
        ? '已完成 · 溪底展已登记'
        : `首育 ${Math.min(s.value.catalog.length, 5)}/5 种 · 底栖成鱼 ${Number(Boolean(counts.panda)) + Number(Boolean(counts.oto))}/2 种`,
      detail: bottomLineup
        ? `首次阵容 · ${speciesSummary(bottomLineup.map((f) => f.species))}`
        : '同时展出成年熊猫鼠鱼和小精灵鱼。完成两个主题展即可改造展厅。',
    },
  ];
});

const completedExhibitsCount = computed(
  () => Object.values(s.value.exhibits).filter(Boolean).length,
);
</script>

<template>
  <div id="operations" class="operations-grid" data-view>
    <dl class="glass-panel operations-summary" aria-label="经营收益">
      <div class="summary-stat">
        <dt>每分钟展览收入</dt>
        <dd class="gold-text">
          <span id="operations-rate">{{ s.currentRate.toFixed(1) }}</span>
          <small> 金币 / 分</small>
        </dd>
      </div>
      <div class="summary-stat">
        <dt>金币余额</dt>
        <dd id="operations-coins" class="gold-text">{{ s.coins }}</dd>
      </div>
    </dl>

    <section class="glass-panel" aria-labelledby="equipment-heading">
      <div class="panel-heading">
        <h2 id="equipment-heading">展馆自动化设备</h2>
        <span id="offline-limit" class="capacity">{{ s.offlineLimitText }}</span>
      </div>
      <div id="investments" class="investment-list">
        <div
          v-for="item in equipmentItems"
          :key="item.key"
          class="investment"
        >
          <div>
            <h3>{{ item.title }}</h3>
            <p class="panel-detail">{{ item.detail }}</p>
          </div>
          <button
            type="button"
            class="buy-button"
            :disabled="item.disabled"
            :aria-label="`${item.title}，${item.btnText}`"
            @click="store.investUpgrade(item.key, item.title)"
          >
            {{ item.btnText }}
          </button>
        </div>
      </div>
    </section>

    <section class="glass-panel" aria-labelledby="exhibits-heading">
      <div class="panel-heading">
        <h2 id="exhibits-heading">主题特展评定</h2>
        <span id="exhibit-count" class="capacity">{{ completedExhibitsCount }} / 2</span>
      </div>
      <div id="theme-list" class="theme-list">
        <article
          v-for="theme in exhibitThemes"
          :key="theme.key"
          class="theme-card"
          :class="{ complete: theme.complete }"
        >
          <h3>{{ theme.title }}</h3>
          <p class="theme-status">{{ theme.status }}</p>
          <p class="panel-detail">{{ theme.detail }}</p>
        </article>
      </div>
    </section>
  </div>
</template>

<style scoped>
.operations-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
  align-items: start;
  gap: 1rem;
}

.operations-summary {
  grid-column: 1 / -1;
  display: flex;
  flex-wrap: wrap;
  gap: 1.5rem;
  padding: 1.1rem 1.35rem;
}

.summary-stat dt {
  color: var(--text-secondary);
  font-size: 0.85rem;
}

.summary-stat dd {
  margin-top: 0.35rem;
  font-size: 1.95rem;
  font-weight: 760;
  font-variant-numeric: tabular-nums;
}

.summary-stat small {
  font-size: 0.9rem;
  font-weight: 550;
  color: var(--text-secondary);
}

.gold-text {
  color: var(--accent-gold);
}

.investment-list {
  display: grid;
}

.investment {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.85rem;
  padding: 0.78rem 0;
}

.investment + .investment {
  border-top: 1px solid var(--border-subtle);
}

.investment:first-child {
  padding-top: 0;
}

.investment:last-child {
  padding-bottom: 0;
}

.investment .panel-detail {
  margin-top: 0.22rem;
}

.theme-list {
  display: grid;
  gap: 0.75rem;
}

.theme-card {
  padding: 0.9rem;
  border-radius: var(--radius-md);
  border: 1px solid rgba(110, 186, 198, 0.2);
  background: var(--glass-inset);
}

.theme-card.complete {
  border-color: rgba(92, 225, 198, 0.45);
  box-shadow: inset 3px 0 0 var(--accent-mint);
  background: linear-gradient(135deg, rgba(24, 68, 66, 0.55), rgba(10, 28, 38, 0.75));
}

.theme-status {
  margin-top: 0.32rem;
  color: var(--accent-mint);
  font-size: 0.86rem;
  font-weight: 650;
}

.theme-card .panel-detail {
  margin-top: 0.25rem;
}
</style>

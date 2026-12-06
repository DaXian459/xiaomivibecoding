<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useAquariumStore } from '@/stores/useAquariumStore';
import { useVisualPrefs } from '@/stores/useVisualPrefs';
import DebugDrawer from './DebugDrawer.vue';

const store = useAquariumStore();
const { reducedMotion } = useVisualPrefs();
const s = computed(() => store.snapshot.value);

const displayedCoins = ref(s.value.coins);
const coinDelta = ref<{ text: string; positive: boolean; key: number } | null>(null);
let coinRaf = 0;
let coinDeltaTimer: ReturnType<typeof setTimeout> | null = null;
let coinDeltaSeq = 0;

watch(
  () => s.value.coins,
  (next, prev) => {
    const diff = next - prev;
    if (!diff) return;
    if (Math.abs(diff) >= 2) {
      coinDelta.value = {
        text: diff > 0 ? `+${diff}` : `${diff}`,
        positive: diff > 0,
        key: ++coinDeltaSeq,
      };
      if (coinDeltaTimer) clearTimeout(coinDeltaTimer);
      coinDeltaTimer = setTimeout(() => {
        coinDelta.value = null;
        coinDeltaTimer = null;
      }, 1100);
    }
    cancelAnimationFrame(coinRaf);
    if (reducedMotion.value || Math.abs(diff) <= 1) {
      displayedCoins.value = next;
      return;
    }
    const startVal = displayedCoins.value;
    const startTime = performance.now();
    const duration = 240;
    const tick = (now: number) => {
      const p = Math.min(1, (now - startTime) / duration);
      const ease = 1 - (1 - p) ** 3;
      displayedCoins.value = Math.round(startVal + (next - startVal) * ease);
      if (p < 1) coinRaf = requestAnimationFrame(tick);
      else displayedCoins.value = next;
    };
    coinRaf = requestAnimationFrame(tick);
  },
);

onBeforeUnmount(() => {
  cancelAnimationFrame(coinRaf);
  if (coinDeltaTimer) clearTimeout(coinDeltaTimer);
});

const allowDebug = !__AQUARIUM_RELEASE__;
</script>

<template>
  <section class="care glass-panel" aria-labelledby="care-title">
    <div class="care-heading">
      <div class="care-title-group">
        <h2 id="care-title">生态照料台</h2>
        <span id="care-bonus" class="capacity">
          {{ s.goodCount }} / {{ s.fish.length }} 条享受加成
        </span>
      </div>
      <p id="care-reasons" class="panel-detail care-reasons">{{ s.careReasonText }}</p>
      <button
        v-if="allowDebug"
        id="debug-toggle"
        type="button"
        class="btn-glass debug-toggle"
        aria-controls="debug-panel"
        :aria-expanded="store.debugUi.active"
        @click="store.toggleDebug()"
      >
        {{ store.debugUi.active ? '退出调试' : '调试模式' }}
      </button>
    </div>

    <div class="care-tools">
      <dl class="tank-stats" aria-label="鱼缸状态">
        <div class="stat stat-coins">
          <dt><span class="coin" aria-hidden="true" />金币</dt>
          <dd id="coins">{{ displayedCoins }}</dd>
          <span
            v-if="coinDelta"
            :key="coinDelta.key"
            class="coin-delta"
            :class="{ positive: coinDelta.positive, negative: !coinDelta.positive }"
            aria-hidden="true"
          >
            {{ coinDelta.text }}
          </span>
        </div>

        <div class="stat stat-income">
          <dt>每分钟收入</dt>
          <dd id="income-rate">{{ s.currentRate.toFixed(1) }}</dd>
        </div>

        <div class="stat stat-water">
          <dt><span class="water-drop" aria-hidden="true" />水质</dt>
          <dd>
            <span id="water">{{ s.water.toFixed(1) }}</span><small>%</small>
          </dd>
          <div class="stat-micro-bar" aria-hidden="true">
            <span :style="{ width: `${s.water}%` }" />
          </div>
        </div>

        <div class="stat stat-clean">
          <dt><span class="sparkle" aria-hidden="true">✦</span>清洁度</dt>
          <dd>
            <span id="cleanliness">{{ s.clean.toFixed(1) }}</span><small>%</small>
          </dd>
          <div class="stat-micro-bar clean-bar" aria-hidden="true">
            <span :style="{ width: `${s.clean}%` }" />
          </div>
        </div>
      </dl>

      <div class="care-controls">
        <button
          id="feed"
          type="button"
          class="care-btn feed-btn"
          aria-describedby="feed-detail"
          :disabled="Boolean(s.careRestrictions.feed)"
          @click="store.performCare('feed')"
        >
          <span class="action-icon food-icon" aria-hidden="true" />
          <span class="action-label">
            投喂
            <small id="feed-detail">{{ s.careRestrictions.feed || '3 粒鱼食' }}</small>
          </span>
        </button>

        <button
          id="change-water"
          type="button"
          class="care-btn"
          aria-describedby="water-detail"
          :disabled="Boolean(s.careRestrictions.water)"
          @click="store.performCare('water')"
        >
          <span class="action-icon water-icon" aria-hidden="true">
            <span class="water-drop" />
          </span>
          <span class="action-label">
            换水
            <small id="water-detail">{{ s.careRestrictions.water || '补满水质' }}</small>
          </span>
        </button>

        <button
          id="clean"
          type="button"
          class="care-btn"
          aria-describedby="clean-detail"
          :disabled="Boolean(s.careRestrictions.clean)"
          @click="store.performCare('clean')"
        >
          <span class="action-icon clean-icon" aria-hidden="true">✦</span>
          <span class="action-label">
            清洁
            <small id="clean-detail">{{ s.careRestrictions.clean || '清除污渍' }}</small>
          </span>
        </button>
      </div>
    </div>

    <div class="care-footer">
      <p id="feedback" class="feedback" role="status">{{ store.feedbackMessage.value }}</p>
    </div>
    <p
      id="storage-notice"
      class="storage-notice"
      role="status"
      :hidden="!store.storageMessage.value"
    >
      {{ store.storageMessage.value }}
    </p>

    <DebugDrawer v-if="allowDebug" />
  </section>
</template>

<style scoped>
.care {
  grid-column: 1 / -1;
  padding: 0.75rem 0.95rem;
}

.care-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.35rem 0.75rem;
  margin-bottom: 0.55rem;
}

.care-title-group {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.care-reasons {
  flex: 1 1 15rem;
  font-size: 0.8125rem;
}

.debug-toggle {
  margin-left: auto;
  min-height: 38px;
  padding: 0.25rem 0.65rem;
  font-size: 0.8rem;
  color: var(--text-secondary);
}

.care-tools {
  display: grid;
  grid-template-columns: 1.15fr 1fr;
  gap: 0.75rem;
  align-items: stretch;
}

.tank-stats {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  align-items: center;
  padding: 0.45rem 0.25rem;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  background: var(--glass-inset);
}

.stat {
  padding: 0.15rem 0.6rem;
  min-width: 0;
}

.stat + .stat {
  border-left: 1px solid var(--border-subtle);
}

.stat dt {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  font-size: 0.78rem;
  color: var(--text-secondary);
  white-space: nowrap;
}

.stat dd {
  margin-top: 0.18rem;
  font-size: 1.32rem;
  font-weight: 740;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
  white-space: nowrap;
}

.stat small {
  margin-left: 0.08em;
  font-size: 0.75rem;
  font-weight: 500;
}

.stat-coins {
  position: relative;
}

.coin-delta {
  position: absolute;
  top: 0.2rem;
  right: 0.45rem;
  font-size: 0.75rem;
  font-weight: 760;
  font-variant-numeric: tabular-nums;
  pointer-events: none;
  animation: coin-float 1.05s cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.coin-delta.positive {
  color: #88ffd2;
  text-shadow: 0 1px 8px rgba(80, 235, 190, 0.55);
}

.coin-delta.negative {
  color: #ffb894;
  text-shadow: 0 1px 8px rgba(255, 150, 110, 0.45);
}

@keyframes coin-float {
  0% {
    opacity: 0;
    transform: translateY(6px) scale(0.92);
  }
  18% {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
  100% {
    opacity: 0;
    transform: translateY(-16px) scale(0.98);
  }
}

.stat-coins dd,
.stat-income dd {
  color: var(--accent-gold);
}

.stat-water dd {
  color: var(--accent-aqua);
}

.stat-clean dd {
  color: var(--accent-mint);
}

.stat-micro-bar {
  height: 3px;
  margin-top: 0.28rem;
  border-radius: 999px;
  background: rgba(45, 82, 98, 0.55);
  overflow: hidden;
}

.stat-micro-bar span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #4fc3f7, #9be7ff);
  transition: width 0.3s ease;
}

.stat-micro-bar.clean-bar span {
  background: linear-gradient(90deg, #3ad8b2, #9bfce0);
}

.care-controls {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.55rem;
}

.care-btn {
  display: flex;
  align-items: center;
  gap: 0.58rem;
  min-height: 48px;
  padding: 0.45rem 0.68rem;
  border: 1px solid rgba(94, 174, 184, 0.34);
  border-radius: var(--radius-md);
  background: linear-gradient(180deg, rgba(25, 60, 72, 0.85), rgba(16, 40, 50, 0.9));
  box-shadow: inset 0 1px 0 rgba(220, 255, 248, 0.10);
  color: var(--text-primary);
  text-align: start;
  cursor: pointer;
  touch-action: manipulation;
  transition: transform 0.14s ease, border-color 0.18s ease, background 0.18s ease;
}

.care-btn:hover:enabled {
  border-color: var(--accent-mint);
  background: linear-gradient(180deg, rgba(34, 82, 86, 0.92), rgba(22, 56, 62, 0.95));
}

.care-btn:active:enabled {
  transform: scale(0.98);
}

.care-btn:disabled {
  background: rgba(14, 32, 42, 0.55);
  border-color: rgba(74, 110, 122, 0.22);
  color: var(--text-muted);
  cursor: not-allowed;
}

.feed-btn:enabled {
  border-color: rgba(110, 242, 212, 0.72);
  background: linear-gradient(135deg, #5be3c5, #32b5a2);
  color: #062523;
  box-shadow: 0 6px 18px rgba(48, 200, 174, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.45);
}

.feed-btn:hover:enabled {
  background: linear-gradient(135deg, #70ecd1, #3bc4b0);
}

.feed-btn:enabled .action-label small {
  color: #12403c;
}

.action-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 2rem;
  height: 2rem;
  border-radius: 0.52rem;
}

.food-icon {
  background:
    url("/assets/fish-food.svg") 25% 28% / 35% auto no-repeat,
    url("/assets/fish-food.svg") 78% 50% / 29% auto no-repeat,
    url("/assets/fish-food.svg") 41% 80% / 33% auto no-repeat rgba(42, 36, 26, 0.78);
}

.water-icon {
  background: rgba(28, 76, 92, 0.85);
}

.water-icon .water-drop {
  width: 0.76rem;
  height: 0.76rem;
}

.clean-icon {
  background: rgba(28, 78, 68, 0.85);
  color: var(--accent-mint);
  font-size: 1.12rem;
}

.action-label {
  font-size: 0.92rem;
  font-weight: 700;
  line-height: 1.2;
}

.action-label small {
  display: block;
  margin-top: 0.18rem;
  color: var(--text-secondary);
  font-size: 0.76rem;
  font-weight: 500;
}

.care-footer {
  margin-top: 0.42rem;
}

.feedback {
  color: var(--text-secondary);
  font-size: 0.8125rem;
}

.storage-notice {
  margin-top: 0.3rem;
  color: var(--accent-gold);
  font-size: 0.8125rem;
}

@media (max-width: 960px) {
  .care-tools {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .care {
    padding: 0.62rem 0.72rem;
  }
  .care-heading {
    margin-bottom: 0.45rem;
  }
  .care-heading h2 {
    display: none;
  }
  .care-controls {
    order: -1;
  }
  .care-tools {
    gap: 0.55rem;
  }
}

@media (max-width: 600px) {
  .care-reasons {
    order: 1;
    flex-basis: 100%;
  }
  .tank-stats .stat {
    padding-inline: 0.28rem;
  }
  .tank-stats dt {
    gap: 0.18rem;
    font-size: clamp(10px, 2.8vw, 12px);
  }
  .tank-stats dd {
    font-size: clamp(13px, 3.8vw, 18px);
  }
  .care-btn .action-icon {
    display: none;
  }
  .care-btn {
    justify-content: center;
    text-align: center;
    padding-inline: 0.25rem;
  }
}
</style>

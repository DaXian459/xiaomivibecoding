<script setup lang="ts">
import { FOOD_LIMIT } from '@/domain/saveValidator';
import { useAquariumStore } from '@/stores/useAquariumStore';

const store = useAquariumStore();
</script>

<template>
  <section
    id="debug-panel"
    class="debug-panel"
    aria-label="调试模式"
    :hidden="!store.debugUi.active"
  >
    <p class="debug-note">调试使用临时隔离副本，随时退出即可无损恢复正常游玩进度。</p>
    <dl class="debug-stats">
      <div>
        <dt>模拟时间</dt>
        <dd id="debug-time">{{ store.snapshot.value.simSeconds }} 秒</dd>
      </div>
      <div>
        <dt>缸内鱼食</dt>
        <dd id="debug-food">{{ store.snapshot.value.foodCount }} / {{ FOOD_LIMIT }}</dd>
      </div>
      <div>
        <dt>成鱼数</dt>
        <dd id="debug-adults">{{ store.snapshot.value.adultsCount }}</dd>
      </div>
    </dl>

    <div class="debug-actions">
      <button id="debug-pause" type="button" class="btn-glass" @click="store.debugTogglePause()">
        {{ store.debugUi.paused ? '继续模拟' : '暂停模拟' }}
      </button>
      <button
        id="debug-step"
        type="button"
        class="btn-glass"
        :disabled="!store.debugUi.paused"
        @click="store.debugStepSecond()"
      >
        前进 1 秒
      </button>
      <label class="debug-speed" for="debug-speed">
        模拟速度
        <select
          id="debug-speed"
          :value="String(store.debugUi.speed)"
          @change="store.debugSetSpeed(Number(($event.target as HTMLSelectElement).value))"
        >
          <option value="1">1×</option>
          <option value="5">5×</option>
          <option value="20">20×</option>
        </select>
      </label>
    </div>

    <div class="debug-actions">
      <button id="debug-coins" type="button" class="btn-glass" @click="store.debugAddCoins()">
        金币 +100
      </button>
      <button
        id="debug-growth"
        type="button"
        class="btn-glass"
        :disabled="store.snapshot.value.allAdult"
        @click="store.debugNearAdult()"
      >
        让幼鱼接近长成
      </button>
      <button id="debug-dirty" type="button" class="btn-glass" @click="store.debugMakeDirty()">
        水质、清洁度设为 25%
      </button>
      <label class="debug-glow">
        <input
          id="debug-force-glow"
          type="checkbox"
          :checked="store.debugUi.forceGlow"
          @change="store.debugSetForceGlow(($event.target as HTMLInputElement).checked)"
        />
        新生幼鱼必定发光
      </label>
    </div>
  </section>
</template>

<style scoped>
.debug-panel {
  margin-top: 0.7rem;
  padding-top: 0.8rem;
  border-top: 1px solid var(--border-subtle);
}

.debug-note {
  color: var(--accent-gold);
  font-size: 0.8125rem;
}

.debug-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.45rem;
  margin-top: 0.55rem;
}

.debug-stats > div {
  padding: 0.42rem 0.6rem;
  border-radius: var(--radius-sm);
  background: var(--glass-inset);
  border: 1px solid var(--border-subtle);
}

.debug-stats dt {
  color: var(--text-secondary);
  font-size: 0.76rem;
}

.debug-stats dd {
  margin-top: 0.14rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.debug-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.45rem;
  margin-top: 0.55rem;
}

.debug-speed {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  color: var(--text-secondary);
  font-size: 0.84rem;
}

.debug-speed select {
  min-height: 44px;
  padding: 0 0.5rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: var(--glass-inset);
}

.debug-glow {
  display: inline-flex;
  align-items: center;
  gap: 0.42rem;
  min-height: 44px;
  font-size: 0.84rem;
  cursor: pointer;
}

.debug-glow input {
  width: 1rem;
  height: 1rem;
  accent-color: var(--accent-mint);
}
</style>

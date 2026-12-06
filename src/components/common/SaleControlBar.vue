<script setup lang="ts">
import { computed, ref } from 'vue';
import { useAquariumStore } from '@/stores/useAquariumStore';

const props = defineProps<{
  poolKey: 'fish' | 'reserve';
}>();

const store = useAquariumStore();
const toggleBtnRef = ref<HTMLButtonElement | null>(null);

const summary = computed(() => store.getSaleSummary(props.poolKey));

function handleSell() {
  const sold = store.confirmSale();
  if (!sold) return;
  requestAnimationFrame(() => {
    if (toggleBtnRef.value && !toggleBtnRef.value.disabled) {
      toggleBtnRef.value.focus();
    } else {
      const fallback = document.getElementById(
        props.poolKey === 'reserve' ? 'reserve-shop' : 'fish-tab',
      );
      fallback?.focus();
    }
  });
}
</script>

<template>
  <div id="sale-controls" class="sale-controls">
    <div class="sale-bar">
      <button
        id="sale-toggle"
        ref="toggleBtnRef"
        type="button"
        class="buy-button"
        :disabled="summary.toggleDisabled"
        :aria-expanded="store.saleModeOpen.value"
        aria-controls="sale-order"
        @click="store.setSaleMode(!store.saleModeOpen.value)"
      >
        {{ store.saleModeOpen.value ? '取消出售' : '出售鱼群' }}
      </button>
      <span id="sale-receipt" class="panel-detail" role="status">
        {{ store.saleReceipt.value }}
      </span>
    </div>

    <div id="sale-order" :hidden="!store.saleModeOpen.value" class="sale-order-box">
      <p class="panel-detail">勾选要出售的鱼。幼鱼按商店半价取整，成鱼按原价出售。</p>
      <div class="sale-bar">
        <button
          id="select-sale-pool"
          type="button"
          class="buy-button"
          :disabled="!summary.pool.length"
          @click="store.toggleSelectAllSale(props.poolKey)"
        >
          {{ summary.selectButtonText }}
        </button>
        <button
          id="sell-selected"
          type="button"
          class="buy-button btn-primary"
          aria-describedby="sale-preview"
          :disabled="Boolean(summary.offer.blocked)"
          @click="handleSell"
        >
          确认出售
        </button>
      </div>
      <p id="sale-preview" class="panel-detail sale-preview" aria-live="polite">
        {{ summary.previewText }}
      </p>
    </div>
  </div>
</template>

<style scoped>
.sale-controls {
  margin-bottom: 0.55rem;
}

.sale-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.sale-order-box {
  margin-top: 0.5rem;
  padding: 0.72rem;
  border-radius: var(--radius-md);
  border: 1px solid rgba(246, 197, 111, 0.28);
  background: rgba(14, 32, 43, 0.78);
}

.sale-order-box .sale-bar {
  margin-top: 0.5rem;
}

.sale-preview {
  margin-top: 0.45rem;
  color: #f3d79e;
}
</style>

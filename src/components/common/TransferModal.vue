<script setup lang="ts">
import { ref, watch } from 'vue';
import { useAquariumStore } from '@/stores/useAquariumStore';

const store = useAquariumStore();
const dialogRef = ref<HTMLDialogElement | null>(null);

watch(
  () => store.transferModal.open,
  (isOpen) => {
    const dlg = dialogRef.value;
    if (!dlg) return;
    if (isOpen && !dlg.open) dlg.showModal();
    else if (!isOpen && dlg.open) dlg.close();
  },
);

function handleClose() {
  store.transferModal.open = false;
}
</script>

<template>
  <dialog
    id="transfer-dialog"
    ref="dialogRef"
    aria-labelledby="transfer-title"
    class="transfer-dialog"
    @close="handleClose"
  >
    <form id="transfer-form" class="transfer-form" @submit.prevent="store.confirmTransferModal()">
      <h2 id="transfer-title">为{{ store.transferModal.speciesName }}选择小缸</h2>
      <label for="transfer-tank" class="panel-detail">目标鱼缸</label>
      <select
        id="transfer-tank"
        v-model.number="store.transferModal.selectedTank"
        required
      >
        <option
          v-for="choice in store.transferModal.choices"
          :key="choice.tank"
          :value="choice.tank"
        >
          {{ choice.label }}
        </option>
      </select>
      <div class="dialog-actions">
        <button
          type="submit"
          class="buy-button btn-primary"
          :disabled="!store.transferModal.choices.length"
        >
          确认转入
        </button>
        <button
          id="transfer-cancel"
          type="button"
          class="buy-button"
          @click="handleClose"
        >
          取消
        </button>
      </div>
    </form>
  </dialog>
</template>

<style scoped>
.transfer-dialog {
  width: min(28rem, 92vw);
  border: 1px solid var(--border-bright);
  border-radius: var(--radius-lg);
  padding: 1.25rem;
  color: var(--text-primary);
  background: var(--glass-panel-strong);
  backdrop-filter: blur(20px);
  box-shadow: var(--shadow-glass);
}

.transfer-dialog::backdrop {
  background: rgba(3, 10, 16, 0.72);
  backdrop-filter: blur(4px);
}

.transfer-form {
  display: grid;
  gap: 0.72rem;
}

.transfer-form select {
  width: 100%;
  min-height: 44px;
  padding: 0 0.65rem;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(114, 188, 196, 0.35);
  background: rgba(10, 26, 36, 0.9);
}

.dialog-actions {
  display: flex;
  gap: 0.55rem;
  margin-top: 0.35rem;
}
</style>

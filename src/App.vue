<script setup lang="ts">
import { onBeforeUnmount, onMounted, watchEffect } from 'vue';
import AquariumStage from './components/aquarium/AquariumStage.vue';
import CareHudBar from './components/aquarium/CareHudBar.vue';
import SidebarDock from './components/aquarium/SidebarDock.vue';
import FishTooltip from './components/common/FishTooltip.vue';
import TransferModal from './components/common/TransferModal.vue';
import NavigationRail from './components/layout/NavigationRail.vue';
import CollectionView from './components/views/CollectionView.vue';
import MarineView from './components/views/MarineView.vue';
import OperationsView from './components/views/OperationsView.vue';
import ReserveView from './components/views/ReserveView.vue';
import { bindAudioLifecycle } from './services/audioService';
import { useAquariumStore } from './stores/useAquariumStore';
import { useVisualPrefs } from './stores/useVisualPrefs';

const store = useAquariumStore();
const { lightingPreset, zenMode } = useVisualPrefs();

watchEffect(() => {
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.lighting = lightingPreset.value;
  }
});

function onWindowPointerDown() {
  store.clearHover();
}

onMounted(() => {
  bindAudioLifecycle();
  store.initLifecycle();
  window.addEventListener('pointerdown', onWindowPointerDown, true);
});

onBeforeUnmount(() => {
  window.removeEventListener('pointerdown', onWindowPointerDown, true);
});
</script>

<template>
  <div class="gallery-shell">
    <NavigationRail />

    <main class="page">
      <!-- Primary Freshwater Exhibition View -->
      <div
        id="aquarium"
        class="dashboard"
        :class="{ 'zen-mode': zenMode }"
        data-view
        :hidden="store.currentView.value !== 'aquarium'"
      >
        <CareHudBar />
        <AquariumStage />
        <SidebarDock v-show="!zenMode" />
      </div>

      <!-- Coral Reef Marine View -->
      <MarineView :hidden="store.currentView.value !== 'marine'" />

      <!-- Exhibition Operations & Equipment View -->
      <OperationsView :hidden="store.currentView.value !== 'operations'" />

      <!-- Holding Tanks & Breeding Nursery View -->
      <ReserveView :hidden="store.currentView.value !== 'reserve'" />

      <!-- 66-Species Compendium View -->
      <CollectionView :hidden="store.currentView.value !== 'collection'" />
    </main>
  </div>

  <TransferModal />
  <FishTooltip />
</template>

<style scoped>
.gallery-shell {
  --rail-width: 13.75rem;
  display: grid;
  grid-template-columns: var(--rail-width) minmax(0, 1fr);
  min-height: 100vh;
  min-height: 100dvh;
}

.page {
  width: 100%;
  min-width: 0;
  max-width: 98rem;
  margin-inline: auto;
  padding: 1.35rem clamp(1rem, 2.4vw, 2.4rem) 2.5rem;
}

.dashboard {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(19.5rem, 1fr);
  align-items: start;
  gap: clamp(1rem, 2vw, 1.4rem);
}

.dashboard.zen-mode {
  grid-template-columns: minmax(0, 1fr);
  max-width: 74rem;
  margin-inline: auto;
}

@media (761px <= width <= 1120px) {
  .gallery-shell {
    --rail-width: 11.2rem;
  }
}

@media (max-width: 960px) {
  .dashboard {
    grid-template-columns: minmax(0, 1fr);
  }
}

@media (max-width: 760px) {
  .gallery-shell {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto minmax(0, 1fr);
  }

  .page {
    padding: 0.35rem 0.85rem calc(var(--mobile-dock-height) + var(--safe-bottom) + 1.25rem);
  }

  .dashboard {
    gap: 0.72rem;
  }

  .dashboard :deep(.aquarium) {
    order: -1;
  }

  .dashboard :deep(.care) {
    order: 0;
  }

  .dashboard :deep(.sidebar) {
    order: 1;
  }
}
</style>

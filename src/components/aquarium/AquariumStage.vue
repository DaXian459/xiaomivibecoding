<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { TANK_HEIGHT, TANK_WIDTH } from '@/domain/saveValidator';
import { SPECIES_BY_ID } from '@/domain/speciesData';
import type { LightingPreset } from '@/domain/types';
import { LIGHTING_THEMES } from '@/engine/canvasUtils';
import { findSwimmerAtPoint } from '@/engine/tankRenderer';
import { speciesSummary, useAquariumStore } from '@/stores/useAquariumStore';
import { useVisualPrefs } from '@/stores/useVisualPrefs';

const store = useAquariumStore();
const { lightingPreset, zenMode, setLighting, toggleZenMode } = useVisualPrefs();

const canvasRef = ref<HTMLCanvasElement | null>(null);
let resizeObserver: ResizeObserver | null = null;
let tap: { id: number; x: number; y: number } | null = null;

const schoolTagText = computed(() => {
  const schools = store.snapshot.value.visibleSchools;
  return schools.length ? `同种成群 · ${speciesSummary(schools)}` : '';
});

const lightingPresets = Object.values(LIGHTING_THEMES);

function cancelTap() {
  tap = null;
}

function movedTooFar(event: PointerEvent): boolean {
  if (!tap) return true;
  return Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8;
}

function onPointerDown(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || !canvasRef.value) return;
  tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try {
    canvasRef.value.setPointerCapture(event.pointerId);
  } catch {
    // Synthetic events in headless tests may not have active pointerId
  }
}

function onPointerMove(event: PointerEvent) {
  if (tap?.id === event.pointerId && movedTooFar(event)) cancelTap();
  if (event.pointerType === 'mouse' && !event.buttons && canvasRef.value) {
    const rect = canvasRef.value.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * TANK_WIDTH) / rect.width;
    const y = ((event.clientY - rect.top) * TANK_HEIGHT) / rect.height;
    const hovered = findSwimmerAtPoint(store.snapshot.value.fish, SPECIES_BY_ID, x, y);
    store.setTankPointer(canvasRef.value, x, y, event.clientX, event.clientY, hovered);
  }
}

function onPointerUp(event: PointerEvent) {
  if (tap?.id !== event.pointerId || !canvasRef.value) return;
  const moved = movedTooFar(event);
  cancelTap();
  const rect = canvasRef.value.getBoundingClientRect();
  const normX = (event.clientX - rect.left) / rect.width;
  const normY = (event.clientY - rect.top) / rect.height;
  if (!moved && normX >= 0 && normX <= 1 && normY >= 0 && normY <= 1) {
    store.performCare('feed', normX * TANK_WIDTH, normY * TANK_HEIGHT);
  }
}

function onGlobalCancel() {
  cancelTap();
}

onMounted(() => {
  const el = canvasRef.value;
  if (!el) return;
  const rect = el.getBoundingClientRect();
  store.bindFreshwaterCanvas(el, rect.width || 960, rect.height || 600);
  if (typeof ResizeObserver === 'function') {
    resizeObserver = new ResizeObserver(([entry]) => {
      store.updateFreshwaterSize(entry.contentRect.width, entry.contentRect.height);
    });
    resizeObserver.observe(el);
  }
  window.addEventListener('scroll', onGlobalCancel, { capture: true, passive: true });
  window.addEventListener('blur', onGlobalCancel);
});

onBeforeUnmount(() => {
  resizeObserver?.disconnect();
  store.bindFreshwaterCanvas(null);
  window.removeEventListener('scroll', onGlobalCancel, { capture: true });
  window.removeEventListener('blur', onGlobalCancel);
});
</script>

<template>
  <section class="aquarium" aria-label="观赏鱼缸">
    <div class="tank">
      <canvas
        id="tank"
        ref="canvasRef"
        width="960"
        height="600"
        role="img"
        aria-label="鱼缸动画，移动鼠标可引导附近的鱼，点击或轻触可投喂"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="cancelTap(); store.clearHover()"
        @lostpointercapture="cancelTap()"
        @pointerleave="store.clearHover()"
        @contextmenu="cancelTap()"
        @wheel.passive="cancelTap()"
      >
        浏览器需要支持 Canvas 才能显示鱼缸。
      </canvas>

      <!-- Floating Tank Stage Overlay Controls -->
      <div class="tank-stage-overlay">
        <transition name="celebration-fade">
          <div
            v-if="store.celebrationBanner.value"
            :key="store.celebrationBanner.value.id"
            class="celebration-toast"
            :class="{ glow: store.celebrationBanner.value.glow }"
            role="status"
            aria-live="polite"
          >
            {{ store.celebrationBanner.value.text }}
          </div>
        </transition>

        <span id="school-tag" class="tank-hint school-tag" :hidden="!schoolTagText">
          {{ schoolTagText }}
        </span>

        <button
          type="button"
          class="zen-toggle-btn"
          :aria-pressed="zenMode"
          :title="zenMode ? '退出全景观赏' : '全景沉浸观赏'"
          @click="toggleZenMode()"
        >
          {{ zenMode ? '展开管理栏' : '全景观赏' }}
        </button>
      </div>
    </div>

    <div class="tank-footer-bar">
      <p class="tank-caption">
        <span class="tank-mouse-hint">移动鼠标引导附近的鱼 · </span>点击或轻触鱼缸投喂
      </p>

      <div class="stage-lighting-pills" role="group" aria-label="快速切换灯光">
        <button
          v-for="preset in lightingPresets"
          :key="preset.id"
          type="button"
          class="stage-light-pill"
          :class="{ active: lightingPreset === preset.id }"
          @click="setLighting(preset.id as LightingPreset)"
        >
          {{ preset.label }}
        </button>
      </div>
    </div>

    <details
      id="return-report"
      class="glass-panel return-report"
      :hidden="!store.returnReport.open"
      :open="store.returnReport.open"
    >
      <summary>离开展馆期间</summary>
      <p id="return-results">{{ store.returnReport.resultsText }}</p>
      <p id="return-next" class="panel-detail">{{ store.returnReport.nextStepText }}</p>
    </details>
  </section>
</template>

<style scoped>
.aquarium {
  display: grid;
  gap: 0.75rem;
  min-width: 0;
}

@media (min-width: 961px) {
  .aquarium {
    position: sticky;
    top: 1.15rem;
    align-self: start;
  }
}

.tank-stage-overlay {
  position: absolute;
  inset: 0;
  z-index: 4;
  pointer-events: none;
}

.celebration-toast {
  position: absolute;
  top: 0.85rem;
  left: 50%;
  transform: translateX(-50%);
  padding: 0.42rem 0.95rem;
  border-radius: 999px;
  border: 1px solid rgba(132, 248, 214, 0.55);
  background: linear-gradient(135deg, rgba(10, 44, 52, 0.86), rgba(16, 62, 68, 0.82));
  backdrop-filter: blur(12px);
  color: #e4fff6;
  font-size: 0.82rem;
  font-weight: 660;
  white-space: nowrap;
  box-shadow: 0 6px 22px rgba(0, 0, 0, 0.35), 0 0 18px rgba(102, 240, 206, 0.25);
}

.celebration-toast.glow {
  border-color: rgba(160, 232, 255, 0.78);
  background: linear-gradient(135deg, rgba(18, 34, 72, 0.88), rgba(32, 64, 98, 0.86));
  color: #eefaff;
  box-shadow: 0 6px 26px rgba(0, 0, 0, 0.42), 0 0 26px rgba(122, 215, 255, 0.45);
}

.celebration-fade-enter-active,
.celebration-fade-leave-active {
  transition: opacity 0.32s ease, transform 0.32s cubic-bezier(0.22, 1, 0.36, 1);
}

.celebration-fade-enter-from,
.celebration-fade-leave-to {
  opacity: 0;
  transform: translate(-50%, -10px) scale(0.96);
}

.tank-hint {
  position: absolute;
  bottom: 0.85rem;
  left: 0.9rem;
  padding: 0.36rem 0.72rem;
  border: 1px solid rgba(92, 225, 198, 0.55);
  border-radius: 999px;
  background: rgba(8, 36, 42, 0.82);
  backdrop-filter: blur(10px);
  color: #cfffe6;
  font-size: 0.8125rem;
  font-weight: 650;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}

.zen-toggle-btn {
  pointer-events: auto;
  position: absolute;
  top: 0.8rem;
  right: 0.85rem;
  min-height: 36px;
  padding: 0.25rem 0.72rem;
  border-radius: 999px;
  border: 1px solid rgba(168, 240, 232, 0.32);
  background: rgba(8, 28, 38, 0.62);
  backdrop-filter: blur(10px);
  color: #defaf4;
  font-size: 0.76rem;
  font-weight: 620;
  cursor: pointer;
  opacity: 0.85;
  transition: opacity 0.18s ease, border-color 0.18s ease, background 0.18s ease;
}

.zen-toggle-btn:hover {
  opacity: 1;
  border-color: var(--accent-mint);
  background: rgba(16, 52, 62, 0.82);
}

.tank-footer-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  padding-inline: 0.2rem;
}

.tank-caption {
  color: var(--text-muted);
  font-size: 0.8rem;
}

.tank-mouse-hint {
  display: none;
}

@media (hover: hover) and (pointer: fine) {
  .tank-mouse-hint {
    display: inline;
  }
}

.stage-lighting-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 0.32rem;
}

.stage-light-pill {
  min-height: 32px;
  padding: 0.18rem 0.58rem;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: rgba(12, 30, 42, 0.62);
  color: var(--text-secondary);
  font-size: 0.74rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.16s ease;
}

.stage-light-pill:hover {
  color: var(--text-primary);
  border-color: rgba(120, 224, 206, 0.4);
}

.stage-light-pill.active {
  border-color: var(--accent-mint);
  background: rgba(38, 98, 94, 0.68);
  color: #e6fff8;
}

.return-report {
  border-color: rgba(92, 225, 198, 0.38);
  background: linear-gradient(145deg, rgba(16, 44, 54, 0.84), rgba(11, 29, 40, 0.88));
}

.return-report > p {
  margin-top: 0.42rem;
}

@media (max-width: 760px) {
  .zen-toggle-btn,
  .stage-lighting-pills {
    display: none;
  }
}
</style>

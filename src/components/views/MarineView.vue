<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { MARINE_SPECIES, MARINE_SPECIES_BY_ID } from '@/domain/speciesData';
import type { SpeciesProfile } from '@/domain/types';
import { MARINE_HEIGHT, MARINE_PELLET_LIMIT, MARINE_WIDTH } from '@/engine/marineEngine';
import { findSwimmerAtPoint } from '@/engine/tankRenderer';
import { marineEngine, useAquariumStore } from '@/stores/useAquariumStore';
import FishCanvasIcon from '../common/FishCanvasIcon.vue';
import FishTraitsDetails from '../common/FishTraitsDetails.vue';

const store = useAquariumStore();
const canvasRef = ref<HTMLCanvasElement | null>(null);
let tap: { id: number; x: number; y: number } | null = null;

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
    // Ignore synthetic pointer capture error
  }
}

function onPointerMove(event: PointerEvent) {
  if (tap?.id === event.pointerId && movedTooFar(event)) cancelTap();
  if (event.pointerType === 'mouse' && !event.buttons && canvasRef.value) {
    const rect = canvasRef.value.getBoundingClientRect();
    const x = ((event.clientX - rect.left) * MARINE_WIDTH) / rect.width;
    const y = ((event.clientY - rect.top) * MARINE_HEIGHT) / rect.height;
    const hovered = findSwimmerAtPoint(marineEngine.fish, MARINE_SPECIES_BY_ID, x, y);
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
    store.feedMarine(normX, normY);
  }
}

function onCardHover(event: PointerEvent, species: SpeciesProfile, cardEl: HTMLElement) {
  if (event.pointerType === 'mouse' && !event.buttons) {
    const openDetails = cardEl.querySelector('details')?.open;
    store.showTooltip(openDetails ? null : species, event.clientX, event.clientY);
  }
}

onMounted(() => {
  store.bindMarineCanvas(canvasRef.value);
});

onBeforeUnmount(() => {
  store.bindMarineCanvas(null);
});
</script>

<template>
  <section id="marine" class="marine-dashboard" data-view aria-labelledby="marine-title">
    <section class="care glass-panel" aria-labelledby="marine-title">
      <div class="panel-heading">
        <div class="marine-heading-group">
          <h2 id="marine-title">海洋珊瑚礁展厅</h2>
          <span class="capacity reef-badge">热带珊瑚生态</span>
        </div>
      </div>

      <div class="marine-care-tools">
        <dl class="marine-stats" aria-label="海水缸状态">
          <div class="stat">
            <dt>海水鱼</dt>
            <dd id="marine-fish-count">{{ marineEngine.fish.length }}</dd>
          </div>
          <div class="stat">
            <dt>鱼种</dt>
            <dd id="marine-species-count">{{ MARINE_SPECIES.length }}</dd>
          </div>
          <div class="stat">
            <dt>缸内鱼食</dt>
            <dd id="marine-food-count">{{ store.marineUi.foodCount }} / {{ MARINE_PELLET_LIMIT }}</dd>
          </div>
        </dl>

        <div class="marine-controls">
          <button
            id="marine-feed"
            type="button"
            class="buy-button btn-primary marine-feed-btn"
            aria-describedby="marine-feed-detail"
            :disabled="!store.marineUi.canFeed"
            @click="store.feedMarine()"
          >
            <span>投喂海水鱼</span>
            <small id="marine-feed-detail">· 3 粒鱼食</small>
          </button>
        </div>
      </div>

      <div class="care-footer">
        <p id="marine-feedback" class="panel-detail" role="status">{{ store.marineUi.feedback }}</p>
      </div>
    </section>

    <section class="aquarium" aria-label="海洋珊瑚礁观赏区">
      <div class="tank marine-tank">
        <img class="marine-scenery" src="/assets/marine/reef-backdrop.svg" alt="" aria-hidden="true" />
        <img class="marine-scenery marine-light" src="/assets/marine/reef-light.svg" alt="" aria-hidden="true" />
        <img class="marine-scenery" src="/assets/marine/reef-midground.svg" alt="" aria-hidden="true" />
        <img class="marine-seafan" src="/assets/marine/sea-fan.svg" alt="" aria-hidden="true" />
        <img class="marine-anemone" src="/assets/marine/anemone.svg" alt="" aria-hidden="true" />
        <img class="marine-anemone marine-anemone-right" src="/assets/marine/anemone.svg" alt="" aria-hidden="true" />

        <canvas
          id="marine-canvas"
          ref="canvasRef"
          width="960"
          height="600"
          role="img"
          aria-label="海洋珊瑚礁与游动的海水鱼，移动鼠标可引导附近的鱼，点击或轻触可投喂"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="cancelTap(); store.clearHover()"
          @lostpointercapture="cancelTap()"
          @pointerleave="store.clearHover()"
          @contextmenu="cancelTap()"
          @wheel.passive="cancelTap()"
        >
          浏览器需要支持 Canvas 才能显示海洋珊瑚缸。
        </canvas>

        <picture class="marine-scenery" aria-hidden="true">
          <source media="(prefers-reduced-motion: no-preference)" srcset="/assets/marine/reef-foreground.svg#flow" />
          <img src="/assets/marine/reef-foreground.svg" alt="" />
        </picture>
      </div>
      <p class="tank-caption">
        <span class="tank-mouse-hint">移动鼠标引导附近的鱼 · </span>点击或轻触珊瑚缸投喂
      </p>
    </section>

    <aside class="sidebar" aria-labelledby="marine-fish-title">
      <section class="glass-panel">
        <div class="panel-heading">
          <h2 id="marine-fish-title">海水鱼群档案</h2>
          <span class="capacity">{{ MARINE_SPECIES.length }} 种常驻</span>
        </div>
        <ul id="marine-list" class="marine-roster">
          <li
            v-for="species in MARINE_SPECIES"
            :key="species.id"
            class="marine-fish-card"
            @pointermove="onCardHover($event, species, $event.currentTarget as HTMLElement)"
            @pointerleave="store.clearHover()"
          >
            <div class="marine-card-head">
              <FishCanvasIcon :species="species" :variant="2" />
              <div>
                <h3>{{ species.name }}</h3>
                <small class="species-class">珊瑚礁共生鱼种</small>
              </div>
            </div>
            <FishTraitsDetails :species="species" />
          </li>
        </ul>
      </section>
    </aside>
  </section>
</template>

<style scoped>
.marine-dashboard {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(18.5rem, 1fr);
  align-items: start;
  gap: clamp(1rem, 2vw, 1.4rem);
}

.care {
  grid-column: 1 / -1;
  padding: 0.78rem 0.95rem;
}

.marine-heading-group {
  display: flex;
  align-items: center;
  gap: 0.55rem;
}

.reef-badge {
  border-color: rgba(127, 216, 247, 0.36);
  color: var(--accent-aqua);
}

.marine-care-tools {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 0.75rem;
  align-items: center;
}

.marine-stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  padding: 0.45rem 0.25rem;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--glass-inset);
}

.marine-stats .stat {
  padding: 0.15rem 0.65rem;
}

.marine-stats .stat + .stat {
  border-left: 1px solid var(--border-subtle);
}

.marine-stats dt {
  color: var(--text-secondary);
  font-size: 0.78rem;
}

.marine-stats dd {
  margin-top: 0.16rem;
  font-size: 1.28rem;
  font-weight: 720;
  color: var(--accent-aqua);
  font-variant-numeric: tabular-nums;
}

.marine-feed-btn {
  width: 100%;
  min-height: 48px;
}

.marine-feed-btn small {
  font-weight: 550;
  opacity: 0.85;
}

.care-footer {
  margin-top: 0.4rem;
}

.marine-tank {
  background: #0c4864;
  border-color: rgba(114, 198, 230, 0.44);
  box-shadow: 0 22px 56px rgba(2, 8, 16, 0.65), 0 0 64px rgba(56, 168, 224, 0.24);
}

#marine-canvas {
  position: relative;
  z-index: 1;
}

.marine-scenery,
.marine-anemone,
.marine-seafan {
  position: absolute;
  display: block;
  pointer-events: none;
}

.marine-scenery {
  inset: 0;
  width: 100%;
  height: 100%;
}

.marine-scenery > img {
  display: block;
  width: 100%;
  height: 100%;
}

.marine-seafan {
  left: 76%;
  bottom: 14%;
  width: 18%;
  transform-origin: 48% 96%;
}

.marine-light {
  transform-origin: center top;
}

.marine-anemone {
  bottom: 10%;
  left: 28.5%;
  width: 13%;
  transform-origin: center bottom;
}

.marine-anemone-right {
  bottom: 11%;
  left: 64.4%;
  width: 8.3%;
}

@media (prefers-reduced-motion: no-preference) {
  .marine-anemone {
    animation: marine-current 4s ease-in-out infinite alternate;
  }
  .marine-anemone-right {
    animation-delay: -2s;
  }
  .marine-seafan {
    animation: marine-fan-current 6s ease-in-out infinite alternate;
  }
  .marine-light {
    animation: marine-glimmer 8s ease-in-out infinite alternate;
  }
}

@keyframes marine-current {
  from { transform: skewX(-7deg); }
  to { transform: skewX(7deg); }
}

@keyframes marine-fan-current {
  from { transform: skewX(-4deg) rotate(-2deg); }
  to { transform: skewX(4deg) rotate(2deg); }
}

@keyframes marine-glimmer {
  from { transform: translateX(-1%) scaleX(1.03); opacity: 0.72; }
  to { transform: translateX(1%) scaleX(1.03); opacity: 1; }
}

.tank-caption {
  margin-top: 0.45rem;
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

.marine-roster {
  display: grid;
  gap: 0.6rem;
  list-style: none;
  padding: 0;
}

.marine-fish-card {
  padding: 0.72rem;
  border-radius: var(--radius-md);
  border: 1px solid rgba(114, 198, 230, 0.22);
  background: var(--glass-inset);
}

.marine-card-head {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}

@media (max-width: 960px) {
  .marine-dashboard,
  .marine-care-tools {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>

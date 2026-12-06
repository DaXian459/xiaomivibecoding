<script setup lang="ts">
import { computed } from 'vue';
import { SPECIES } from '@/domain/speciesData';
import type { LightingPreset, ViewId } from '@/domain/types';
import { LIGHTING_THEMES } from '@/engine/canvasUtils';
import {
  audioPrefs,
  isSoundEnabled,
  setEffectsVolume,
  setMusicVolume,
  toggleSound,
} from '@/services/audioService';
import { useAquariumStore } from '@/stores/useAquariumStore';
import { useVisualPrefs } from '@/stores/useVisualPrefs';

const store = useAquariumStore();
const { lightingPreset, setLighting, cycleLighting } = useVisualPrefs();

const navItems = computed<
  Array<{ id: ViewId; label: string; shortLabel: string; badge?: string }>
>(() => {
  const s = store.snapshot.value;
  return [
    { id: 'aquarium', label: '观赏鱼缸', shortLabel: '鱼缸', badge: `${s.fish.length}/${s.capacity}` },
    { id: 'marine', label: '珊瑚礁馆', shortLabel: '珊瑚馆', badge: '海景' },
    { id: 'reserve', label: '候展区', shortLabel: '候展', badge: s.reserve.length ? `${s.reserve.length}` : undefined },
    { id: 'operations', label: '展馆经营', shortLabel: '经营' },
    { id: 'collection', label: '育成图鉴', shortLabel: '图鉴', badge: `${s.catalog.length}/${SPECIES.length}` },
  ];
});

const currentTitle = computed(
  () => navItems.value.find((item) => item.id === store.currentView.value)?.label ?? '观赏鱼缸',
);

const lightingList = Object.values(LIGHTING_THEMES);

function onNavClick(event: MouseEvent, view: ViewId) {
  event.preventDefault();
  store.navigateTo(view);
}
</script>

<template>
  <!-- Mobile Host-Safe Header (sits safely below Xiaomi Browser 64~76px top host overlay) -->
  <header class="gallery-mobile-bar">
    <div class="mobile-brand-group">
      <img class="brand-mark" src="/assets/pixel-fish.svg" width="28" height="28" alt="" />
      <h1 id="gallery-mobile-title">{{ currentTitle }}</h1>
    </div>

    <div class="mobile-quick-actions">
      <button
        v-if="store.currentView.value === 'aquarium'"
        type="button"
        class="mobile-pill-btn"
        :title="`切换灯光（当前：${LIGHTING_THEMES[lightingPreset].label}）`"
        @click="cycleLighting()"
      >
        <span class="light-dot" :data-preset="lightingPreset" aria-hidden="true" />
        <span>{{ LIGHTING_THEMES[lightingPreset].label }}</span>
      </button>

      <button
        id="sound-toggle"
        type="button"
        class="sound-btn"
        aria-label="声音"
        :aria-pressed="isSoundEnabled"
        :title="isSoundEnabled ? '关闭声音' : '开启声音'"
        @click="toggleSound()"
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <path d="M3 9h4l5-4v14l-5-4H3z" />
          <path v-if="isSoundEnabled" class="volume-on" d="M15 8q4 4 0 8m3-11q7 7 0 14" />
          <path v-else class="volume-off" d="m16 9 6 6m0-6-6 6" />
        </svg>
      </button>
    </div>
  </header>

  <!-- Desktop Glass Sidebar Rail + Mobile Floating Bottom Glass Dock -->
  <nav id="gallery-nav" class="gallery-nav" aria-label="展馆导航">
    <a class="gallery-brand" href="#aquarium" @click="onNavClick($event, 'aquarium')">
      <img class="brand-mark" src="/assets/pixel-fish.svg" width="38" height="38" alt="" />
      <div class="brand-copy">
        <span class="brand-name">我的鱼缸</span>
        <small class="brand-sub">生态水族展馆</small>
      </div>
    </a>

    <div class="gallery-links">
      <a
        v-for="item in navItems"
        :key="item.id"
        :href="`#${item.id}`"
        :aria-current="store.currentView.value === item.id ? 'page' : undefined"
        @click="onNavClick($event, item.id)"
      >
        <!-- Aquarium icon -->
        <svg v-if="item.id === 'aquarium'" aria-hidden="true" viewBox="0 0 24 24">
          <path d="M2 5h20M4 5v13l2 2h12l2-2V5M5 10q3-2 7 0t7 0" />
        </svg>
        <!-- Marine Reef icon -->
        <svg v-else-if="item.id === 'marine'" aria-hidden="true" viewBox="0 0 24 24">
          <path d="M12 20v-7m0 0c-3 0-5-2.5-5-5.5M12 13c3 0 5-2.5 5-5.5M8 20h8M5 16c-1.5-1-2-3-1.5-4.8M19 16c1.5-1 2-3 1.5-4.8" />
        </svg>
        <!-- Reserve icon -->
        <svg v-else-if="item.id === 'reserve'" aria-hidden="true" viewBox="0 0 24 24">
          <path d="M3 4h18v13H3zM3 10h18M12 4v13M6 20h12" />
        </svg>
        <!-- Operations icon -->
        <svg v-else-if="item.id === 'operations'" aria-hidden="true" viewBox="0 0 24 24">
          <path d="M3 20h18M5 16v-4h3v4m3 0V8h3v8m3 0V4h3v12" />
        </svg>
        <!-- Collection icon -->
        <svg v-else aria-hidden="true" viewBox="0 0 24 24">
          <path d="M12 6C9 4 6 4 3 5v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-3-1-6-1-9 1zm0 0v13" />
        </svg>
        <span class="nav-label-desktop">{{ item.label }}</span>
        <span class="nav-label-mobile">{{ item.shortLabel }}</span>
        <span v-if="item.badge" class="nav-badge">{{ item.badge }}</span>
      </a>
    </div>

    <!-- Desktop Ambient Lighting & Audio Controls -->
    <div class="rail-extras">
      <div class="rail-section">
        <span class="rail-caption">造景光效</span>
        <div class="lighting-grid" role="group" aria-label="鱼缸灯光预设">
          <button
            v-for="preset in lightingList"
            :key="preset.id"
            type="button"
            class="lighting-chip"
            :class="{ active: lightingPreset === preset.id }"
            :aria-pressed="lightingPreset === preset.id"
            @click="setLighting(preset.id as LightingPreset)"
          >
            <span class="light-dot" :data-preset="preset.id" aria-hidden="true" />
            <span>{{ preset.label }}</span>
          </button>
        </div>
      </div>

      <details class="sound-mixer">
        <summary>音效混音台</summary>
        <div class="mixer-controls">
          <label class="volume-row">
            <span>环境音乐 {{ audioPrefs.musicVolume }}%</span>
            <input
              type="range"
              min="0"
              max="100"
              :value="audioPrefs.musicVolume"
              @input="setMusicVolume(Number(($event.target as HTMLInputElement).value))"
            />
          </label>
          <label class="volume-row">
            <span>交互音效 {{ audioPrefs.effectsVolume }}%</span>
            <input
              type="range"
              min="0"
              max="100"
              :value="audioPrefs.effectsVolume"
              @input="setEffectsVolume(Number(($event.target as HTMLInputElement).value))"
            />
          </label>
        </div>
      </details>
    </div>
  </nav>
</template>

<style scoped>
.brand-mark {
  flex: none;
  image-rendering: pixelated;
  filter: drop-shadow(0 2px 8px rgba(92, 225, 198, 0.3));
}

.gallery-mobile-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.mobile-brand-group,
.mobile-quick-actions {
  display: flex;
  align-items: center;
  gap: 0.55rem;
  min-width: 0;
}

.gallery-mobile-bar h1 {
  font-size: 1.06rem;
  font-weight: 740;
  color: #dcfff3;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sound-btn {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  padding: 9px;
  color: var(--accent-mint);
  background: var(--glass-panel);
  backdrop-filter: blur(14px);
  border: 1px solid var(--border-subtle);
  border-radius: 50%;
  box-shadow: var(--specular-top);
  cursor: pointer;
  transition: border-color 0.2s ease, background 0.2s ease, transform 0.15s ease;
}

.sound-btn:hover {
  border-color: var(--accent-mint);
  background: var(--glass-hover);
}

.sound-btn svg {
  width: 21px;
  height: 21px;
}

.mobile-pill-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.38rem;
  min-height: 40px;
  padding: 0.28rem 0.68rem;
  border-radius: 999px;
  border: 1px solid var(--border-subtle);
  background: var(--glass-panel);
  backdrop-filter: blur(12px);
  font-size: 0.78rem;
  font-weight: 620;
  color: var(--text-primary);
  cursor: pointer;
}

.light-dot {
  width: 0.55rem;
  height: 0.55rem;
  border-radius: 50%;
  flex: none;
  background: #6bf0d2;
  box-shadow: 0 0 8px currentColor;
}
.light-dot[data-preset="daylight"] { background: #7df5dc; color: #7df5dc; }
.light-dot[data-preset="planted"] { background: #3cf09e; color: #3cf09e; }
.light-dot[data-preset="sunset"] { background: #ffb357; color: #ffb357; }
.light-dot[data-preset="moonlight"] { background: #6ea8ff; color: #6ea8ff; }

/* Desktop Rail (> 760px) */
@media (min-width: 761px) {
  .gallery-mobile-bar {
    position: fixed;
    top: 1.45rem;
    left: 10.35rem;
    right: auto;
    z-index: 15;
    pointer-events: none;
  }
  .sound-btn {
    width: 40px;
    height: 40px;
    padding: 8px;
  }
  .mobile-brand-group,
  .mobile-pill-btn {
    display: none;
  }
  .mobile-quick-actions {
    pointer-events: auto;
  }

  .gallery-nav {
    position: sticky;
    top: 0;
    align-self: start;
    display: flex;
    flex-direction: column;
    height: 100vh;
    height: 100dvh;
    padding: 1.5rem 0.9rem;
    background: rgba(10, 25, 36, 0.76);
    backdrop-filter: blur(20px) saturate(140%);
    border-right: 1px solid var(--border-subtle);
    overflow-y: auto;
  }

  .gallery-brand {
    display: flex;
    align-items: center;
    gap: 0.7rem;
    padding: 0.25rem 0.45rem 1.35rem;
    text-decoration: none;
    color: inherit;
    border-bottom: 1px solid var(--border-subtle);
  }

  .brand-copy {
    display: flex;
    flex-direction: column;
  }

  .brand-name {
    font-size: 1.18rem;
    font-weight: 760;
    letter-spacing: 0.02em;
    background: linear-gradient(120deg, #eafff9, #7ae8d2);
    -webkit-background-clip: text;
    background-clip: text;
    color: transparent;
  }

  .brand-sub {
    color: var(--text-muted);
    font-size: 0.72rem;
    margin-top: 0.08rem;
  }

  .gallery-links {
    display: grid;
    gap: 0.38rem;
    padding-top: 1.15rem;
  }

  .gallery-links a {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    min-height: 46px;
    padding: 0.52rem 0.75rem;
    border-radius: var(--radius-md);
    border: 1px solid transparent;
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 0.92rem;
    font-weight: 600;
    transition: background 0.18s ease, color 0.18s ease, border-color 0.18s ease;
  }

  .gallery-links svg {
    flex: none;
    width: 1.22rem;
    height: 1.22rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.7;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .gallery-links a:hover {
    background: rgba(28, 66, 76, 0.45);
    color: var(--text-primary);
  }

  .gallery-links a[aria-current="page"] {
    color: #dcfff4;
    background: linear-gradient(90deg, rgba(45, 118, 110, 0.56), rgba(24, 62, 70, 0.42));
    border-color: rgba(92, 225, 198, 0.34);
    box-shadow: inset 3px 0 0 var(--accent-mint);
    font-weight: 700;
  }

  .nav-label-mobile {
    display: none;
  }

  .nav-badge {
    margin-left: auto;
    padding: 0.08rem 0.42rem;
    border-radius: 999px;
    background: rgba(14, 38, 48, 0.75);
    color: var(--accent-mint);
    font-size: 0.72rem;
    font-variant-numeric: tabular-nums;
  }

  .rail-extras {
    margin-top: auto;
    padding-top: 1.2rem;
    display: grid;
    gap: 0.85rem;
  }

  .rail-section {
    padding: 0.7rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-subtle);
    background: var(--glass-inset);
  }

  .rail-caption {
    display: block;
    font-size: 0.75rem;
    color: var(--text-muted);
    margin-bottom: 0.48rem;
    font-weight: 600;
  }

  .lighting-grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.35rem;
  }

  .lighting-chip {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    min-height: 36px;
    padding: 0.25rem 0.45rem;
    border-radius: var(--radius-sm);
    border: 1px solid transparent;
    background: rgba(18, 42, 54, 0.65);
    font-size: 0.75rem;
    color: var(--text-secondary);
    cursor: pointer;
    transition: all 0.16s ease;
  }

  .lighting-chip:hover {
    color: var(--text-primary);
    background: rgba(28, 62, 74, 0.75);
  }

  .lighting-chip.active {
    border-color: rgba(110, 232, 206, 0.45);
    background: rgba(34, 84, 84, 0.68);
    color: #e4fff7;
    font-weight: 650;
  }

  .sound-mixer {
    padding: 0.35rem 0.65rem;
    border-radius: var(--radius-md);
    border: 1px solid var(--border-subtle);
    background: var(--glass-inset);
    font-size: 0.8125rem;
  }

  .sound-mixer summary {
    color: var(--accent-mint);
    min-height: 38px;
  }

  .mixer-controls {
    display: grid;
    gap: 0.5rem;
    padding-bottom: 0.45rem;
  }

  .volume-row {
    display: grid;
    gap: 0.22rem;
    color: var(--text-secondary);
    font-size: 0.76rem;
  }

  .volume-row input[type="range"] {
    width: 100%;
    accent-color: var(--accent-mint);
  }
}

@media (761px <= width <= 1120px) {
  .gallery-mobile-bar {
    left: 8.1rem;
  }
  .brand-sub {
    display: none;
  }
}

/* Mobile Layout (<= 760px): Top host-safe title bar + Bottom Floating Glass Dock */
@media (max-width: 760px) {
  .gallery-mobile-bar {
    padding: calc(var(--host-top-safe) + 0.35rem) 0.95rem 0.55rem;
    background: linear-gradient(180deg, rgba(7, 19, 29, 0.92) 65%, rgba(7, 19, 29, 0));
  }

  .gallery-brand,
  .rail-extras,
  .nav-label-desktop,
  .nav-badge {
    display: none;
  }

  .gallery-nav {
    position: fixed;
    left: 0.65rem;
    right: 0.65rem;
    bottom: var(--safe-bottom);
    z-index: 20;
    padding: 0.32rem;
    border-radius: 1.15rem;
    border: 1px solid rgba(132, 224, 214, 0.28);
    background: rgba(10, 26, 37, 0.86);
    backdrop-filter: blur(20px) saturate(150%);
    -webkit-backdrop-filter: blur(20px) saturate(150%);
    box-shadow: 0 12px 32px rgba(0, 6, 12, 0.68), inset 0 1px 0 rgba(224, 255, 248, 0.14);
  }

  .gallery-links {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 0.2rem;
  }

  .gallery-links a {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.18rem;
    min-height: 48px;
    padding: 0.28rem 0.15rem;
    border-radius: 0.85rem;
    color: var(--text-secondary);
    text-decoration: none;
    font-size: 0.72rem;
    font-weight: 600;
    transition: background 0.16s ease, color 0.16s ease;
  }

  .gallery-links svg {
    width: 1.2rem;
    height: 1.2rem;
    fill: none;
    stroke: currentColor;
    stroke-width: 1.75;
    stroke-linecap: round;
    stroke-linejoin: round;
  }

  .gallery-links a[aria-current="page"] {
    color: #dcfff4;
    background: rgba(46, 124, 114, 0.52);
    box-shadow: inset 0 1px 0 rgba(164, 255, 234, 0.28);
    font-weight: 700;
  }
}
</style>

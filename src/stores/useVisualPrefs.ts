import { ref } from 'vue';
import type { LightingPreset } from '@/domain/types';
import { LIGHTING_THEMES } from '@/engine/canvasUtils';
import { playEffect } from '@/services/audioService';

const VISUAL_STORAGE_KEY = 'my-aquarium.visual';
const VALID_PRESETS = Object.keys(LIGHTING_THEMES) as LightingPreset[];

const lightingPreset = ref<LightingPreset>('daylight');
const zenMode = ref(false);
const reducedMotion = ref(false);

try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(VISUAL_STORAGE_KEY) : null;
  if (raw) {
    const parsed = JSON.parse(raw);
    if (VALID_PRESETS.includes(parsed?.lighting)) {
      lightingPreset.value = parsed.lighting;
    }
  }
} catch {
  // Ignore private browsing restrictions
}

if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
  const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  reducedMotion.value = mq.matches;
  mq.addEventListener('change', (e) => {
    reducedMotion.value = e.matches;
  });
}

export function useVisualPrefs() {
  function setLighting(preset: LightingPreset) {
    const changed = lightingPreset.value !== preset;
    lightingPreset.value = preset;
    if (changed) playEffect('light');
    try {
      localStorage.setItem(VISUAL_STORAGE_KEY, JSON.stringify({ lighting: preset }));
    } catch {
      // Ignore write failures
    }
  }

  function cycleLighting() {
    const idx = VALID_PRESETS.indexOf(lightingPreset.value);
    setLighting(VALID_PRESETS[(idx + 1) % VALID_PRESETS.length]);
  }

  function toggleZenMode() {
    zenMode.value = !zenMode.value;
    playEffect('ui');
  }

  return {
    lightingPreset,
    zenMode,
    reducedMotion,
    setLighting,
    cycleLighting,
    toggleZenMode,
  };
}

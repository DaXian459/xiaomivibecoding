import { computed, reactive } from 'vue';
import type { ViewId } from '@/domain/types';

export type SoundEffectName =
  | 'feed'
  | 'water'
  | 'clean'
  | 'buy'
  | 'sell'
  | 'transfer'
  | 'birth'
  | 'glow';

type MusicTheme = 'freshwater' | 'reef';

interface AudioPrefs {
  music: boolean;
  effects: boolean;
  muted: boolean;
  musicVolume: number;
  effectsVolume: number;
}

interface TrackEntry {
  player: HTMLAudioElement;
  level: number;
  pending: boolean;
}

const AUDIO_STORAGE_KEY = 'my-aquarium.audio';

const prefs = reactive<AudioPrefs>({
  music: false,
  effects: false,
  muted: false,
  musicVolume: 40,
  effectsVolume: 55,
});

try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(AUDIO_STORAGE_KEY) : null;
  if (raw) {
    const stored = JSON.parse(raw);
    if (typeof stored?.music === 'boolean') prefs.music = stored.music;
    if (typeof stored?.effects === 'boolean') prefs.effects = stored.effects;
    if (typeof stored?.muted === 'boolean') prefs.muted = stored.muted;
    if (typeof stored?.musicVolume === 'number' && Number.isFinite(stored.musicVolume)) {
      prefs.musicVolume = Math.max(0, Math.min(100, stored.musicVolume));
    }
    if (typeof stored?.effectsVolume === 'number' && Number.isFinite(stored.effectsVolume)) {
      prefs.effectsVolume = Math.max(0, Math.min(100, stored.effectsVolume));
    }
  }
} catch {
  // Ignore storage read issues in restricted/private contexts
}

const tracks = new Map<MusicTheme, TrackEntry>();
const activeEffects = new Set<HTMLAudioElement>();
let theme: MusicTheme =
  typeof location !== 'undefined' && location.hash === '#marine' ? 'reef' : 'freshwater';
let fadeFrame = 0;
let away = false;
let listenersBound = false;

function persistPrefs() {
  try {
    localStorage.setItem(
      AUDIO_STORAGE_KEY,
      JSON.stringify({
        music: prefs.music,
        effects: prefs.effects,
        muted: prefs.muted,
        musicVolume: prefs.musicVolume,
        effectsVolume: prefs.effectsVolume,
      }),
    );
  } catch {
    // Ignore write failure
  }
}

const isAudible = (): boolean =>
  typeof document !== 'undefined' && !away && !document.hidden && !prefs.muted;

export const isSoundEnabled = computed(() => !prefs.muted && (prefs.music || prefs.effects));

function getTrack(name: MusicTheme): TrackEntry {
  let entry = tracks.get(name);
  if (!entry) {
    const player = new Audio();
    player.preload = 'none';
    player.loop = true;
    player.src = `./assets/audio/${name}.ogg`;
    entry = { player, level: 0, pending: false };
    tracks.set(name, entry);
  }
  return entry;
}

function applyVolumes() {
  for (const { player, level } of tracks.values()) {
    player.volume = (level * prefs.musicVolume) / 100;
  }
  for (const player of activeEffects) {
    player.volume = prefs.effectsVolume / 100;
  }
}

function stopEffects() {
  for (const player of activeEffects) player.pause();
  activeEffects.clear();
}

export function syncMusic() {
  if (typeof window === 'undefined') return;
  cancelAnimationFrame(fadeFrame);
  if (!isAudible() || !prefs.music) {
    for (const entry of tracks.values()) {
      entry.player.pause();
      entry.level = 0;
    }
    return;
  }
  const selected = getTrack(theme);
  if (selected.player.paused && !selected.pending) {
    selected.player.volume = (selected.level * prefs.musicVolume) / 100;
    selected.pending = true;
    selected.player
      .play()
      .catch(() => {})
      .finally(() => {
        selected.pending = false;
      });
  }
  const start = performance.now();
  const initialLevels = [...tracks.values()].map((entry) => [entry, entry.level] as const);

  function fade(now: number) {
    const progress = Math.max(0, Math.min(1, (now - start) / 1500));
    for (const [entry, initial] of initialLevels) {
      const target = entry === selected ? 1 : 0;
      entry.level = initial + (target - initial) * progress;
      entry.player.volume = (entry.level * prefs.musicVolume) / 100;
      if (progress === 1 && !target) entry.player.pause();
    }
    if (progress < 1) fadeFrame = requestAnimationFrame(fade);
  }
  fade(start);
}

export function playEffect(name: SoundEffectName) {
  if (!isAudible() || !prefs.effects || !prefs.effectsVolume) return;
  if (activeEffects.size >= 4) {
    const oldest = activeEffects.values().next().value;
    if (oldest) {
      oldest.pause();
      activeEffects.delete(oldest);
    }
  }
  const player = new Audio(`./assets/audio/${name}.wav`);
  activeEffects.add(player);
  player.volume = prefs.effectsVolume / 100;
  const release = () => activeEffects.delete(player);
  player.addEventListener('ended', release, { once: true });
  player.play().catch(release);
}

export function toggleSound() {
  const turnOn = !isSoundEnabled.value;
  prefs.muted = !turnOn;
  if (turnOn) {
    prefs.music = true;
    prefs.effects = true;
    if (!prefs.musicVolume) prefs.musicVolume = 40;
    if (!prefs.effectsVolume) prefs.effectsVolume = 55;
  } else {
    stopEffects();
  }
  persistPrefs();
  syncMusic();
}

export function setMusicVolume(volume: number) {
  prefs.musicVolume = Math.max(0, Math.min(100, Math.round(volume)));
  prefs.music = prefs.musicVolume > 0;
  if (prefs.music) prefs.muted = false;
  applyVolumes();
  persistPrefs();
  syncMusic();
}

export function setEffectsVolume(volume: number) {
  prefs.effectsVolume = Math.max(0, Math.min(100, Math.round(volume)));
  prefs.effects = prefs.effectsVolume > 0;
  if (prefs.effects) prefs.muted = false;
  applyVolumes();
  persistPrefs();
}

export function visitAudioTheme(view: ViewId) {
  const next: MusicTheme | null =
    view === 'marine' ? 'reef' : view === 'aquarium' ? 'freshwater' : null;
  if (next && next !== theme) {
    theme = next;
    syncMusic();
  }
}

export function bindAudioLifecycle() {
  if (listenersBound || typeof window === 'undefined') return;
  listenersBound = true;

  const retryMusic = () => {
    if (isAudible() && prefs.music) {
      const current = tracks.get(theme);
      if (!current || current.player.paused) syncMusic();
    }
  };

  document.addEventListener('click', retryMusic, true);
  document.addEventListener('keydown', retryMusic, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopEffects();
    syncMusic();
  });
  window.addEventListener('pagehide', () => {
    away = true;
    stopEffects();
    syncMusic();
  });
  window.addEventListener('pageshow', () => {
    away = false;
    syncMusic();
  });
}

export const audioPrefs = prefs;

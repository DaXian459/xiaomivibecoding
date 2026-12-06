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
  | 'glow'
  | 'ui'
  | 'light'
  | 'nibble'
  | 'splash';

export interface PlayEffectOptions {
  /** Stereo pan in [-1, 1] (left to right), e.g. mapped from tank pointer X */
  pan?: number;
  /** Relative loudness multiplier (defaults to 1) */
  gain?: number;
  /** Base playbackRate multiplier (defaults to 1) */
  rate?: number;
}

type MusicTheme = 'freshwater' | 'reef';

interface AudioPrefs {
  music: boolean;
  effects: boolean;
  ambient: boolean;
  muted: boolean;
  musicVolume: number;
  effectsVolume: number;
  ambientVolume: number;
}

interface TrackEntry {
  player: HTMLAudioElement;
  level: number;
  pending: boolean;
}

interface EffectProfile {
  jitter: number;
  gain: number;
  minIntervalMs: number;
}

interface ActiveVoice {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

const AUDIO_STORAGE_KEY = 'my-aquarium.audio';
const MAX_POLYPHONY = 8;

const ALL_EFFECTS: ReadonlyArray<SoundEffectName> = [
  'feed',
  'water',
  'clean',
  'buy',
  'sell',
  'transfer',
  'birth',
  'glow',
  'ui',
  'light',
  'nibble',
  'splash',
];

const EFFECT_PROFILES: Record<SoundEffectName, EffectProfile> = {
  feed: { jitter: 0.065, gain: 0.96, minIntervalMs: 45 },
  water: { jitter: 0.025, gain: 1.0, minIntervalMs: 120 },
  clean: { jitter: 0.03, gain: 0.96, minIntervalMs: 120 },
  transfer: { jitter: 0.04, gain: 0.96, minIntervalMs: 80 },
  buy: { jitter: 0.025, gain: 0.96, minIntervalMs: 60 },
  sell: { jitter: 0.03, gain: 0.96, minIntervalMs: 60 },
  birth: { jitter: 0.015, gain: 1.0, minIntervalMs: 160 },
  glow: { jitter: 0.01, gain: 1.05, minIntervalMs: 200 },
  ui: { jitter: 0.04, gain: 0.72, minIntervalMs: 45 },
  light: { jitter: 0.02, gain: 0.85, minIntervalMs: 70 },
  nibble: { jitter: 0.08, gain: 0.48, minIntervalMs: 180 },
  splash: { jitter: 0.06, gain: 0.34, minIntervalMs: 900 },
};

const prefs = reactive<AudioPrefs>({
  music: false,
  effects: false,
  ambient: false,
  muted: false,
  musicVolume: 40,
  effectsVolume: 55,
  ambientVolume: 35,
});

try {
  const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(AUDIO_STORAGE_KEY) : null;
  if (raw) {
    const stored = JSON.parse(raw);
    if (typeof stored?.music === 'boolean') prefs.music = stored.music;
    if (typeof stored?.effects === 'boolean') prefs.effects = stored.effects;
    if (typeof stored?.ambient === 'boolean') prefs.ambient = stored.ambient;
    if (typeof stored?.muted === 'boolean') prefs.muted = stored.muted;
    if (typeof stored?.musicVolume === 'number' && Number.isFinite(stored.musicVolume)) {
      prefs.musicVolume = Math.max(0, Math.min(100, stored.musicVolume));
    }
    if (typeof stored?.effectsVolume === 'number' && Number.isFinite(stored.effectsVolume)) {
      prefs.effectsVolume = Math.max(0, Math.min(100, stored.effectsVolume));
    }
    if (typeof stored?.ambientVolume === 'number' && Number.isFinite(stored.ambientVolume)) {
      prefs.ambientVolume = Math.max(0, Math.min(100, stored.ambientVolume));
    }
  }
} catch {
  // Ignore storage read issues in restricted/private contexts
}

const tracks = new Map<MusicTheme, TrackEntry>();
const activeFallbackEffects = new Set<HTMLAudioElement>();
const activeVoices = new Set<ActiveVoice>();
const sfxBuffers = new Map<SoundEffectName, AudioBuffer>();
const sfxLoading = new Map<SoundEffectName, Promise<AudioBuffer | null>>();
const lastPlayedAt = new Map<SoundEffectName, number>();

let sfxContext: AudioContext | null = null;
let sfxMasterGain: GainNode | null = null;
let ambientMasterGain: GainNode | null = null;
let ambientStarted = false;
let webAudioUnavailable = false;
let preloaded = false;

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
        ambient: prefs.ambient,
        muted: prefs.muted,
        musicVolume: prefs.musicVolume,
        effectsVolume: prefs.effectsVolume,
        ambientVolume: prefs.ambientVolume,
      }),
    );
  } catch {
    // Ignore write failure
  }
}

const isAudible = (): boolean =>
  typeof document !== 'undefined' && !away && !document.hidden && !prefs.muted;

export const isSoundEnabled = computed(
  () => !prefs.muted && (prefs.music || prefs.effects || prefs.ambient),
);

function ensureSfxContext(): AudioContext | null {
  if (webAudioUnavailable || typeof window === 'undefined') return null;
  if (!sfxContext) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) {
      webAudioUnavailable = true;
      return null;
    }
    try {
      const ctx = new Ctor();
      const master = ctx.createGain();
      master.gain.value = prefs.effectsVolume / 100;
      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -10;
      limiter.knee.value = 12;
      limiter.ratio.value = 4;
      limiter.attack.value = 0.004;
      limiter.release.value = 0.12;
      master.connect(limiter);
      limiter.connect(ctx.destination);
      sfxContext = ctx;
      sfxMasterGain = master;
    } catch {
      webAudioUnavailable = true;
      return null;
    }
  }
  if (sfxContext.state === 'suspended') {
    sfxContext.resume().catch(() => {});
  }
  return sfxContext;
}

function loadSfxBuffer(name: SoundEffectName): Promise<AudioBuffer | null> {
  if (typeof location !== 'undefined' && location.protocol === 'file:') {
    return Promise.resolve(null);
  }
  const existing = sfxBuffers.get(name);
  if (existing) return Promise.resolve(existing);
  const inflight = sfxLoading.get(name);
  if (inflight) return inflight;

  const ctx = ensureSfxContext();
  if (!ctx || typeof fetch !== 'function') return Promise.resolve(null);

  const task = fetch(`./assets/audio/${name}.wav`)
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((raw) => (raw ? ctx.decodeAudioData(raw) : null))
    .then((decoded) => {
      if (decoded) sfxBuffers.set(name, decoded);
      return decoded;
    })
    .catch(() => null)
    .finally(() => {
      sfxLoading.delete(name);
    });

  sfxLoading.set(name, task);
  return task;
}

function preloadEffects() {
  if (preloaded || webAudioUnavailable || typeof window === 'undefined') return;
  if (!ensureSfxContext()) return;
  preloaded = true;
  for (const name of ALL_EFFECTS) {
    loadSfxBuffer(name);
  }
}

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
  const sfxVol = prefs.effectsVolume / 100;
  if (sfxMasterGain && sfxContext) {
    sfxMasterGain.gain.setTargetAtTime(sfxVol, sfxContext.currentTime, 0.015);
  }
  for (const player of activeFallbackEffects) {
    player.volume = sfxVol;
  }
}

function fadeOutVoice(voice: ActiveVoice, ctx: AudioContext, fadeSec = 0.025) {
  activeVoices.delete(voice);
  try {
    const now = ctx.currentTime;
    voice.gain.gain.cancelScheduledValues(now);
    voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
    voice.gain.gain.linearRampToValueAtTime(0.0001, now + fadeSec);
    voice.source.stop(now + fadeSec + 0.005);
  } catch {
    // Voice may already have stopped
  }
}

function stopEffects() {
  if (sfxContext) {
    for (const voice of [...activeVoices]) {
      fadeOutVoice(voice, sfxContext, 0.02);
    }
  }
  activeVoices.clear();
  for (const player of activeFallbackEffects) player.pause();
  activeFallbackEffects.clear();
}

function playFallbackHtmlAudio(name: SoundEffectName, profile: EffectProfile, options?: PlayEffectOptions) {
  if (activeFallbackEffects.size >= 4) {
    const oldest = activeFallbackEffects.values().next().value;
    if (oldest) {
      oldest.pause();
      activeFallbackEffects.delete(oldest);
    }
  }
  const player = new Audio(`./assets/audio/${name}.wav`);
  activeFallbackEffects.add(player);
  const gainMul = (options?.gain ?? 1) * profile.gain;
  player.volume = Math.max(0, Math.min(1, (prefs.effectsVolume / 100) * gainMul));
  const release = () => activeFallbackEffects.delete(player);
  player.addEventListener('ended', release, { once: true });
  player.play().catch(release);
}

function triggerWebAudioBuffer(
  ctx: AudioContext,
  buffer: AudioBuffer,
  profile: EffectProfile,
  options?: PlayEffectOptions,
) {
  if (!sfxMasterGain) return;
  if (activeVoices.size >= MAX_POLYPHONY) {
    const oldest = activeVoices.values().next().value;
    if (oldest) fadeOutVoice(oldest, ctx, 0.025);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const baseRate = options?.rate ?? 1;
  const jitter = (Math.random() * 2 - 1) * profile.jitter;
  source.playbackRate.value = Math.max(0.75, Math.min(1.35, baseRate * (1 + jitter)));

  const voiceGain = ctx.createGain();
  voiceGain.gain.value = Math.max(0, Math.min(1.4, (options?.gain ?? 1) * profile.gain));

  source.connect(voiceGain);

  if (typeof ctx.createStereoPanner === 'function') {
    const panner = ctx.createStereoPanner();
    const rawPan =
      typeof options?.pan === 'number' && Number.isFinite(options.pan)
        ? options.pan
        : (Math.random() * 2 - 1) * 0.08;
    panner.pan.value = Math.max(-0.75, Math.min(0.75, rawPan));
    voiceGain.connect(panner);
    panner.connect(sfxMasterGain);
  } else {
    voiceGain.connect(sfxMasterGain);
  }

  const voice: ActiveVoice = { source, gain: voiceGain };
  activeVoices.add(voice);
  source.onended = () => {
    activeVoices.delete(voice);
    source.disconnect();
    voiceGain.disconnect();
  };
  source.start(0);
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

export function playEffect(name: SoundEffectName, options?: PlayEffectOptions) {
  if (!isAudible() || !prefs.effects || !prefs.effectsVolume) return;
  const profile = EFFECT_PROFILES[name];
  const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
  const prev = lastPlayedAt.get(name) ?? -Infinity;
  if (now - prev < profile.minIntervalMs) return;
  lastPlayedAt.set(name, now);

  const ctx = ensureSfxContext();
  if (!ctx) {
    playFallbackHtmlAudio(name, profile, options);
    return;
  }

  const cached = sfxBuffers.get(name);
  if (cached) {
    triggerWebAudioBuffer(ctx, cached, profile, options);
    return;
  }

  loadSfxBuffer(name).then((decoded) => {
    if (!isAudible() || !prefs.effects || !prefs.effectsVolume) return;
    if (decoded && sfxContext) {
      triggerWebAudioBuffer(sfxContext, decoded, profile, options);
    } else {
      playFallbackHtmlAudio(name, profile, options);
    }
  });
}

function ensureAmbientBed(ctx: AudioContext) {
  if (ambientStarted) return;
  ambientStarted = true;
  try {
    const sr = ctx.sampleRate;
    const len = sr * 4;
    const buffer = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      // Pink-ish noise via Paul Kellet's 3-pole approximation for warm underwater texture
      let b0 = 0, b1 = 0, b2 = 0;
      let seed = ch === 0 ? 48271 : 69621;
      for (let i = 0; i < len; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        const white = seed / 2147483648 - 1;
        b0 = 0.99765 * b0 + white * 0.099046;
        b1 = 0.963 * b1 + white * 0.2965164;
        b2 = 0.57 * b2 + white * 1.0526913;
        data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.11;
      }
      // Crossfade last 0.2s into first 0.2s for 100% seamless looping
      const fade = Math.floor(sr * 0.2);
      for (let i = 0; i < fade; i++) {
        const t = i / fade;
        data[len - fade + i] = data[len - fade + i] * (1 - t) + data[i] * t;
      }
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const master = ctx.createGain();
    master.gain.value = 0.0001;

    // Layer 1: Warm submerged glass-tank depth hum
    const deepFilter = ctx.createBiquadFilter();
    deepFilter.type = 'lowpass';
    deepFilter.frequency.value = 230;
    deepFilter.Q.value = 0.7;
    const deepGain = ctx.createGain();
    deepGain.gain.value = 0.62;
    noise.connect(deepFilter);
    deepFilter.connect(deepGain);
    deepGain.connect(master);

    // Layer 2: Gentle LFO-modulated filtration current
    const flowFilter = ctx.createBiquadFilter();
    flowFilter.type = 'bandpass';
    flowFilter.frequency.value = 600;
    flowFilter.Q.value = 1.4;
    const flowLfo = ctx.createOscillator();
    flowLfo.type = 'sine';
    flowLfo.frequency.value = 0.11;
    const flowLfoGain = ctx.createGain();
    flowLfoGain.gain.value = 140;
    flowLfo.connect(flowLfoGain);
    flowLfoGain.connect(flowFilter.frequency);
    const flowGain = ctx.createGain();
    flowGain.gain.value = 0.34;
    noise.connect(flowFilter);
    flowFilter.connect(flowGain);
    flowGain.connect(master);

    // Layer 3: Delicate surface/aerator micro-bubble shimmer
    const shimmerFilter = ctx.createBiquadFilter();
    shimmerFilter.type = 'bandpass';
    shimmerFilter.frequency.value = 1850;
    shimmerFilter.Q.value = 2.4;
    const shimmerLfo = ctx.createOscillator();
    shimmerLfo.type = 'sine';
    shimmerLfo.frequency.value = 0.19;
    const shimmerLfoGain = ctx.createGain();
    shimmerLfoGain.gain.value = 0.045;
    const shimmerGain = ctx.createGain();
    shimmerGain.gain.value = 0.1;
    shimmerLfo.connect(shimmerLfoGain);
    shimmerLfoGain.connect(shimmerGain.gain);
    noise.connect(shimmerFilter);
    shimmerFilter.connect(shimmerGain);
    shimmerGain.connect(master);

    master.connect(ctx.destination);
    ambientMasterGain = master;
    noise.start(0);
    flowLfo.start(0);
    shimmerLfo.start(0);
  } catch {
    ambientStarted = false;
  }
}

export function syncAmbient() {
  if (typeof window === 'undefined') return;
  const active = isAudible() && prefs.ambient && prefs.ambientVolume > 0;
  if (!active) {
    if (ambientMasterGain && sfxContext) {
      ambientMasterGain.gain.setTargetAtTime(0.0001, sfxContext.currentTime, 0.16);
    }
    return;
  }
  const ctx = ensureSfxContext();
  if (!ctx) return;
  ensureAmbientBed(ctx);
  if (ambientMasterGain) {
    // Keep underwater bed silky and unobtrusive (~0.32 max gain)
    const target = (prefs.ambientVolume / 100) * 0.32;
    ambientMasterGain.gain.setTargetAtTime(Math.max(0.0001, target), ctx.currentTime, 0.25);
  }
}

export function toggleSound() {
  const turnOn = !isSoundEnabled.value;
  prefs.muted = !turnOn;
  if (turnOn) {
    prefs.music = true;
    prefs.effects = true;
    prefs.ambient = true;
    if (!prefs.musicVolume) prefs.musicVolume = 40;
    if (!prefs.effectsVolume) prefs.effectsVolume = 55;
    if (!prefs.ambientVolume) prefs.ambientVolume = 35;
    applyVolumes();
    preloadEffects();
    playEffect('ui', { gain: 0.9 });
  } else {
    stopEffects();
  }
  persistPrefs();
  syncMusic();
  syncAmbient();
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
  if (prefs.effects) {
    prefs.muted = false;
    preloadEffects();
  }
  applyVolumes();
  persistPrefs();
}

export function setAmbientVolume(volume: number) {
  prefs.ambientVolume = Math.max(0, Math.min(100, Math.round(volume)));
  prefs.ambient = prefs.ambientVolume > 0;
  if (prefs.ambient) prefs.muted = false;
  persistPrefs();
  syncAmbient();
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

  const unlockAudio = () => {
    if (isAudible() && prefs.effects) {
      preloadEffects();
    }
    if (isAudible() && prefs.ambient) {
      syncAmbient();
    }
    if (isAudible() && prefs.music) {
      const current = tracks.get(theme);
      if (!current || current.player.paused) syncMusic();
    }
  };

  document.addEventListener('click', unlockAudio, true);
  document.addEventListener('keydown', unlockAudio, true);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stopEffects();
    syncMusic();
    syncAmbient();
  });
  window.addEventListener('pagehide', () => {
    away = true;
    stopEffects();
    syncMusic();
    syncAmbient();
  });
  window.addEventListener('pageshow', () => {
    away = false;
    syncMusic();
    syncAmbient();
  });
}

export const audioPrefs = prefs;

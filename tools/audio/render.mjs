// Run with node tools/audio/render.mjs. Set FFMPEG to an executable if it is not on PATH.
// Vendored revisions (MIT licenses alongside each source):
// github.com/keithclark/ZzFXM cb07fa9ca36aefd67a0c8c656d2958b62f8ed9fe
// github.com/KilledByAPixel/ZzFX ac5a4727a44e5506a12f7340087e0b889cfd69dc
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

// The upstream module constructs a playback context at import. Rendering only uses buildSamples.
globalThis.AudioContext = class {};
const { ZZFX } = await import('./vendor/zzfx/synth.mjs');
const rate = ZZFX.sampleRate = 22050;
const sample = ZZFX.buildSamples.bind(ZZFX);
const tracker = vm.runInNewContext(readFileSync(new URL('./vendor/zzfxm/zzfxm.js', import.meta.url), 'utf8'),
  { zzfxR: rate, zzfxG: sample });
const out = new URL('../../public/assets/audio/', import.meta.url);
mkdirSync(out, { recursive: true });

function writeAudio(name, channels, peak, encode = false, sampleRate = rate) {
  const frames = channels[0].length;
  let maximum = 0;
  for (const ch of channels) for (const s of ch) maximum = Math.max(maximum, Math.abs(s));
  if (!(maximum > 0)) throw Error('Empty or invalid audio: ' + name);
  const pcm = Buffer.alloc(frames * channels.length * 2);
  for (let i = 0; i < frames; i++) for (let j = 0; j < channels.length; j++)
    pcm.writeInt16LE(Math.round(channels[j][i] * peak / maximum * 32767), 2 * (i * channels.length + j));
  const header = Buffer.alloc(44);
  header.write('RIFF'); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVEfmt ', 8);
  header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(channels.length, 22);
  header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(sampleRate * channels.length * 2, 28);
  header.writeUInt16LE(channels.length * 2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  const wav = Buffer.concat([header, pcm]);
  if (!encode) return writeFileSync(new URL(name + '.wav', out), wav);
  const result = spawnSync(process.env.FFMPEG || 'ffmpeg', ['-v','error','-y','-i','pipe:0','-c:a','libvorbis','-q:a','5',
    fileURLToPath(new URL(name + '.ogg', out))], { input: wav });
  if (result.status !== 0) throw result.error || Error(String(result.stderr));
}

// Each row is a bass note and three upper voices, in MIDI semitones.
const themes = [
  { name: 'freshwater', bpm: 72, chords: [[50,57,61,66],[47,54,57,62],[43,54,59,62],[45,52,59,61],
    [54,57,61,64],[43,55,59,64],[40,55,59,62],[45,55,59,64]], motif: [2,1,0,1,2,0,1,2] },
  { name: 'reef', bpm: 60, chords: [[41,55,60,64],[45,55,60,67],[43,53,58,62],[46,53,60,65],
    [38,53,57,60],[43,55,58,65],[48,55,62,65],[48,55,60,64]], motif: [0,2,1,2,1,0,2,1] }
];
function voice(volume, attack, sustain, release, shape, decay, level) {
  const p = [volume,0,16.3516,attack,sustain,release,shape];
  p[17] = level; p[18] = decay;
  return p;
}
for (const { name, bpm, chords, motif } of (process.argv.includes('--effects-only') ? [] : themes)) {
  const reef = name === 'reef';
  const instruments = [voice(.44,.12,.9,1.4,0,.4,.72),voice(.28,.25,1.25,1.3,0,.5,.7),
    voice(.38, reef ? .05 : .018, .12, reef ? 1.75 : .95, 0, .26, .45),voice(.09,.035,.12,.9,1,.22,.45)];
  const patterns = Array.from({length:24}, (_, bar) => {
    const part = Math.floor(bar / 8), chord = chords[bar % 8];
    const lanes = [[0,-.06],[1,-.35],[1,.34],[2,.12],[3,.36]].map(l => [...l,...Array(16).fill(0)]);
    lanes[0][2] = chord[0]; lanes[1][2] = chord[1]; lanes[2][reef?5:3] = chord[2];
    const lead = chord[1 + motif[(bar + part) % 8]] + 12;
    lanes[3][reef?6:4] = lead + .08;
    if ((bar + part) % 3 !== 2) lanes[3][12] = chord[1 + motif[(bar + 3) % 8]] + 12.25;
    if (bar % 2 === part % 2) lanes[4][reef?14:10] = chord[3] + (part === 1 ? 12 : 0) + .25;
    return lanes;
  });
  // Render the preceding bar first so held notes are already ringing at the loop point.
  const seq = patterns.map((_, i) => i);
  const channels = tracker(instruments, patterns, [23,...seq,0], bpm);
  const barFrames = 16 * Math.floor(rate * 60 / bpm / 4);
  const length = 24 * barFrames;
  const loop = channels.map(ch => Float32Array.from(ch.slice(barFrames,barFrames + length)));
  // Circular stereo reflections preserve the decay through the end of the file.
  const wet = loop.map((ch,k) => ch.map((s,i) => s + .17 * loop[1-k][(i+length-3801)%length] + .08 * ch[(i+length-6573)%length]));
  writeAudio(name,wet,.48,true);
}

// High-definition 44.1kHz stereo acoustic SFX synthesizer for serene aquatic UI feedback.
const SFX_RATE = 44100;

function createRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2147483648 - 1;
  };
}

function panGains(pan = 0) {
  const angle = (Math.max(-1, Math.min(1, pan)) + 1) * 0.25 * Math.PI;
  return [Math.cos(angle), Math.sin(angle)];
}

function makeStereo(durationSec) {
  const frames = Math.ceil(durationSec * SFX_RATE);
  return [new Float32Array(frames), new Float32Array(frames)];
}

// Minnaert resonant water bubble: smooth upward pitch glide with organic harmonic sheen.
function addBubble([L, R], start, duration, fStart, fEnd, gain, pan = 0, harmonic = 0.14) {
  const [gL, gR] = panGains(pan);
  const offset = Math.round(start * SFX_RATE);
  const frames = Math.floor(duration * SFX_RATE);
  const attackFrames = Math.max(1, Math.round(0.0035 * SFX_RATE));
  let phaseL = 0;
  let phaseR = 0;
  for (let i = 0; i < frames && offset + i < L.length; i++) {
    const u = i / frames;
    const freq = fStart * (fEnd / fStart) ** (1 - Math.exp(-4.2 * u));
    const attack = i < attackFrames ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attackFrames) : 1;
    const env = attack * Math.exp(-5.4 * u) * (1 - u * u);
    phaseL += (2 * Math.PI * freq) / SFX_RATE;
    phaseR += (2 * Math.PI * freq * 1.003) / SFX_RATE;
    const sL = Math.sin(phaseL) + harmonic * Math.sin(phaseL * 2.02) * Math.exp(-9 * u);
    const sR = Math.sin(phaseR) + harmonic * Math.sin(phaseR * 2.02) * Math.exp(-9 * u);
    L[offset + i] += gain * env * sL * gL;
    R[offset + i] += gain * env * sR * gR;
  }
}

// Time-varying resonant bandpass noise sweep (water pour, splash, glass squeegee, transfer glide).
function addNoiseSweep([L, R], start, duration, fStart, fEnd, q, gain, opts = {}) {
  const {
    panStart = 0,
    panEnd = panStart,
    seed = 1337,
    attackSec = 0.015,
    releasePower = 1.6,
    lfoHz = 0,
    lfoDepth = 0,
  } = opts;
  const rng = createRng(seed);
  const offset = Math.round(start * SFX_RATE);
  const frames = Math.floor(duration * SFX_RATE);
  const attackFrames = Math.max(1, Math.round(attackSec * SFX_RATE));
  // State-variable filter (Chamberlin) for stable time-varying resonant bandpass
  let lpL = 0, bpL = 0, lpR = 0, bpR = 0;
  const damp = 1 / Math.max(0.6, q);
  for (let i = 0; i < frames && offset + i < L.length; i++) {
    const u = i / frames;
    const t = i / SFX_RATE;
    const lfo = lfoHz ? 1 + lfoDepth * Math.sin(2 * Math.PI * lfoHz * t) : 1;
    const fc = Math.min(SFX_RATE * 0.32, Math.max(60, (fStart + (fEnd - fStart) * u) * lfo));
    const f = 2 * Math.sin((Math.PI * fc) / SFX_RATE);
    const inL = rng();
    const inR = rng() * 0.55 + inL * 0.45;
    const hpL = inL - lpL - damp * bpL;
    bpL += f * hpL;
    lpL += f * bpL;
    const hpR = inR - lpR - damp * bpR;
    bpR += f * hpR;
    lpR += f * bpR;
    const attack = i < attackFrames ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attackFrames) : 1;
    const release = Math.pow(1 - u, releasePower);
    const env = attack * release;
    const pan = panStart + (panEnd - panStart) * u;
    const [gL, gR] = panGains(pan);
    L[offset + i] += gain * env * bpL * gL;
    R[offset + i] += gain * env * bpR * gR;
  }
}

// Modal glass / celesta / marimba chime with stereo micro-detuning and soft attack.
function addTone([L, R], start, duration, hz, gain, pan = 0, opts = {}) {
  const {
    attackSec = 0.004,
    decay = 5.2,
    partials = [
      [1, 1.0, 1.0],
      [2.0, 0.24, 1.8],
      [2.756, 0.1, 2.7],
      [4.02, 0.045, 3.8],
    ],
    detune = 0.0022,
    pitchDrop = 0,
  } = opts;
  const [gL, gR] = panGains(pan);
  const offset = Math.round(start * SFX_RATE);
  const frames = Math.floor(duration * SFX_RATE);
  const attackFrames = Math.max(1, Math.round(attackSec * SFX_RATE));
  const phasesL = partials.map(() => 0);
  const phasesR = partials.map(() => 0);
  for (let i = 0; i < frames && offset + i < L.length; i++) {
    const u = i / frames;
    const attack = i < attackFrames ? 0.5 - 0.5 * Math.cos((Math.PI * i) / attackFrames) : 1;
    const baseEnv = attack * Math.exp(-decay * u) * (1 - u * u * u);
    const pitchMod = pitchDrop ? 1 + pitchDrop * Math.exp(-32 * u) : 1;
    let sumL = 0;
    let sumR = 0;
    for (let p = 0; p < partials.length; p++) {
      const [ratio, amp, dampMul] = partials[p];
      const f = hz * ratio * pitchMod;
      if (f > SFX_RATE * 0.44) continue;
      phasesL[p] += (2 * Math.PI * f * (1 - detune)) / SFX_RATE;
      phasesR[p] += (2 * Math.PI * f * (1 + detune)) / SFX_RATE;
      const pEnv = Math.exp(-decay * (dampMul - 1) * u);
      sumL += amp * pEnv * Math.sin(phasesL[p]);
      sumR += amp * pEnv * Math.sin(phasesR[p]);
    }
    L[offset + i] += gain * baseEnv * sumL * gL;
    R[offset + i] += gain * baseEnv * sumR * gR;
  }
}

// Smooth stereo early-reflections reverb with high-frequency damping for glass-gallery warmth.
function applyReverb([L, R], wet = 0.22, taps = [733, 1289, 2081, 3167, 4637]) {
  const len = L.length;
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  for (let i = 0; i < len; i++) {
    outL[i] = L[i];
    outR[i] = R[i];
  }
  let dampL = 0;
  let dampR = 0;
  for (let i = 0; i < len; i++) {
    let accL = 0;
    let accR = 0;
    for (let k = 0; k < taps.length; k++) {
      const d = taps[k];
      if (i >= d) {
        const g = Math.pow(0.66, k + 1);
        accL += (k % 2 === 0 ? L[i - d] : R[i - d]) * g;
        accR += (k % 2 === 0 ? R[i - d] : L[i - d]) * g;
      }
    }
    dampL += 0.34 * (accL - dampL);
    dampR += 0.34 * (accR - dampR);
    outL[i] += wet * dampL;
    outR[i] += wet * dampR;
  }
  // Smooth 10ms tail fade-out to guarantee zero clicks
  const fade = Math.min(len, Math.round(0.01 * SFX_RATE));
  for (let i = 0; i < fade; i++) {
    const g = 0.5 * (1 + Math.cos((Math.PI * i) / fade));
    outL[len - fade + i] *= g;
    outR[len - fade + i] *= g;
  }
  return [outL, outR];
}

function renderSfx(name, durationSec, peak, build, reverbWet = 0.2) {
  const stereo = makeStereo(durationSec);
  build(stereo);
  const polished = applyReverb(stereo, reverbWet);
  writeAudio(name, polished, peak, false, SFX_RATE);
}

const MARIMBA_PARTIALS = [
  [1, 1.0, 1.0],
  [2.0, 0.2, 2.2],
  [3.98, 0.08, 3.4],
];

const GLASS_PARTIALS = [
  [1, 1.0, 1.0],
  [2.0, 0.26, 1.5],
  [2.756, 0.12, 2.4],
  [4.02, 0.05, 3.5],
];

const CELESTA_PARTIALS = [
  [1, 1.0, 1.0],
  [2.0, 0.32, 1.45],
  [3.0, 0.12, 2.2],
  [4.01, 0.07, 3.0],
  [5.4, 0.03, 4.1],
];

const COIN_PARTIALS = [
  [1, 1.0, 1.0],
  [2.32, 0.35, 2.1],
  [3.86, 0.16, 3.2],
  [5.42, 0.08, 4.4],
];

// 1. Feed: 3 crisp water-surface pellet splashes + upward Minnaert droplet plips.
renderSfx('feed', 0.34, 0.34, (buf) => {
  const drops = [
    { t: 0.0, f0: 540, f1: 960, g: 0.95, pan: -0.22, seed: 101 },
    { t: 0.056, f0: 660, f1: 1140, g: 0.72, pan: 0.18, seed: 202 },
    { t: 0.118, f0: 590, f1: 1020, g: 0.52, pan: -0.04, seed: 303 },
  ];
  for (const d of drops) {
    addNoiseSweep(buf, d.t, 0.026, 2600, 1400, 1.8, d.g * 0.26, {
      panStart: d.pan,
      attackSec: 0.002,
      releasePower: 2.2,
      seed: d.seed,
    });
    addBubble(buf, d.t + 0.004, 0.082, d.f0, d.f1, d.g, d.pan, 0.16);
  }
}, 0.18);

// 2. Water change: refreshing dual-band water pour + rising bubbles + crisp aquatic tail.
renderSfx('water', 0.76, 0.34, (buf) => {
  addNoiseSweep(buf, 0.0, 0.58, 520, 1080, 1.4, 0.72, {
    panStart: -0.35,
    panEnd: 0.28,
    attackSec: 0.055,
    releasePower: 1.8,
    lfoHz: 7.5,
    lfoDepth: 0.16,
    seed: 411,
  });
  addNoiseSweep(buf, 0.04, 0.52, 1450, 2350, 1.9, 0.36, {
    panStart: 0.25,
    panEnd: -0.22,
    attackSec: 0.07,
    releasePower: 2.0,
    lfoHz: 11.2,
    lfoDepth: 0.12,
    seed: 512,
  });
  const bubbles = [
    [0.06, 0.09, 270, 480, 0.42, -0.3],
    [0.14, 0.085, 340, 610, 0.52, -0.1],
    [0.23, 0.09, 430, 760, 0.56, 0.12],
    [0.33, 0.08, 520, 910, 0.46, 0.26],
    [0.44, 0.075, 640, 1080, 0.34, 0.1],
  ];
  for (const [t, d, f0, f1, g, pan] of bubbles) addBubble(buf, t, d, f0, f1, g, pan, 0.12);
  addTone(buf, 0.36, 0.36, 1174.66, 0.14, 0.08, { attackSec: 0.02, decay: 5.5, partials: GLASS_PARTIALS });
}, 0.24);

// 3. Clean glass: two smooth squeegee wipes + sparkling crystal-clean chime.
renderSfx('clean', 0.58, 0.32, (buf) => {
  addNoiseSweep(buf, 0.0, 0.17, 1150, 2650, 3.2, 0.58, {
    panStart: -0.4,
    panEnd: 0.25,
    attackSec: 0.022,
    releasePower: 1.5,
    seed: 613,
  });
  addNoiseSweep(buf, 0.135, 0.175, 1450, 3150, 3.6, 0.52, {
    panStart: 0.35,
    panEnd: -0.25,
    attackSec: 0.02,
    releasePower: 1.7,
    seed: 714,
  });
  // Crystal clean sparkle chimes
  addTone(buf, 0.25, 0.28, 1760.0, 0.46, -0.14, { attackSec: 0.004, decay: 6.2, partials: GLASS_PARTIALS });
  addTone(buf, 0.315, 0.26, 2637.02, 0.38, 0.16, { attackSec: 0.004, decay: 6.5, partials: GLASS_PARTIALS });
}, 0.22);

// 4. Transfer fish: gentle water scoop glide + resonant immersion plop + tiny trailing bubbles.
renderSfx('transfer', 0.5, 0.34, (buf) => {
  addNoiseSweep(buf, 0.0, 0.22, 340, 960, 2.2, 0.56, {
    panStart: -0.38,
    panEnd: 0.18,
    attackSec: 0.025,
    releasePower: 1.6,
    seed: 815,
  });
  addBubble(buf, 0.12, 0.135, 250, 520, 0.88, 0.18, 0.18);
  addBubble(buf, 0.21, 0.085, 560, 940, 0.42, 0.32, 0.14);
  addBubble(buf, 0.275, 0.075, 740, 1210, 0.26, 0.12, 0.12);
}, 0.2);

// 5. Buy / Unlock: warm tactile marimba-glass ascending fifth (G5 -> D6 + subtle G6 sheen).
renderSfx('buy', 0.42, 0.36, (buf) => {
  addNoiseSweep(buf, 0.0, 0.016, 2200, 1400, 1.5, 0.16, { attackSec: 0.001, releasePower: 2.4, seed: 916 });
  addTone(buf, 0.0, 0.24, 783.99, 0.85, -0.14, {
    attackSec: 0.003,
    decay: 6.4,
    partials: MARIMBA_PARTIALS,
    pitchDrop: 0.012,
  });
  addTone(buf, 0.068, 0.32, 1174.66, 0.92, 0.14, {
    attackSec: 0.003,
    decay: 5.2,
    partials: GLASS_PARTIALS,
  });
  addTone(buf, 0.072, 0.28, 1567.98, 0.24, 0.0, {
    attackSec: 0.006,
    decay: 6.0,
    partials: GLASS_PARTIALS,
  });
}, 0.22);

// 6. Sell: crisp porcelain/coin clink + warm pleasant settlement (B5 -> E6 with E5 warmth).
renderSfx('sell', 0.44, 0.35, (buf) => {
  addTone(buf, 0.0, 0.16, 2093.0, 0.42, -0.18, {
    attackSec: 0.0015,
    decay: 9.5,
    partials: COIN_PARTIALS,
  });
  addTone(buf, 0.022, 0.26, 987.77, 0.68, -0.08, {
    attackSec: 0.003,
    decay: 6.0,
    partials: GLASS_PARTIALS,
  });
  addTone(buf, 0.082, 0.32, 1318.51, 0.82, 0.15, {
    attackSec: 0.003,
    decay: 5.0,
    partials: GLASS_PARTIALS,
  });
  addTone(buf, 0.082, 0.28, 659.25, 0.34, 0.0, {
    attackSec: 0.006,
    decay: 5.8,
    partials: MARIMBA_PARTIALS,
  });
}, 0.22);

// 7. Birth: soft bubble pop opening into a warm dreamy Dmaj9 celesta arpeggio.
renderSfx('birth', 0.92, 0.4, (buf) => {
  addBubble(buf, 0.0, 0.095, 420, 780, 0.45, -0.25, 0.14);
  const notes = [
    [0.03, 587.33, 0.68, -0.24],  // D5
    [0.105, 739.99, 0.64, -0.08], // F#5
    [0.18, 880.0, 0.72, 0.1],     // A5
    [0.265, 1318.51, 0.62, 0.24], // E6
  ];
  for (const [t, hz, g, pan] of notes) {
    addTone(buf, t, 0.62, hz, g, pan, {
      attackSec: 0.007,
      decay: 4.4,
      partials: CELESTA_PARTIALS,
      detune: 0.0028,
    });
  }
}, 0.3);

// 8. Glow (rare bioluminescent birth): ethereal crystalline glass-bell cascade + airy shimmer pad.
renderSfx('glow', 1.28, 0.42, (buf) => {
  // Warm subtle underwater pad swell
  addTone(buf, 0.0, 1.15, 293.66, 0.28, -0.18, { attackSec: 0.12, decay: 2.8, partials: [[1, 1, 1], [2, 0.2, 1.4]] });
  addTone(buf, 0.02, 1.15, 440.0, 0.24, 0.18, { attackSec: 0.14, decay: 2.9, partials: [[1, 1, 1], [2, 0.18, 1.4]] });
  const cascade = [
    [0.0, 587.33, 0.56, -0.32],   // D5
    [0.075, 880.0, 0.58, -0.18],  // A5
    [0.145, 1108.73, 0.56, -0.04],// C#6
    [0.215, 1318.51, 0.6, 0.12],  // E6
    [0.29, 1479.98, 0.58, 0.26],  // F#6
    [0.37, 1760.0, 0.54, 0.34],   // A6
    [0.455, 2349.32, 0.32, 0.0],  // D7 sparkle
  ];
  for (const [t, hz, g, pan] of cascade) {
    addTone(buf, t, 0.78, hz, g, pan, {
      attackSec: 0.006,
      decay: 3.8,
      partials: CELESTA_PARTIALS,
      detune: 0.0036,
    });
  }
}, 0.36);

// 9. UI tap: ultra-subtle, silky water-glass droplet for tab switches & toggles.
renderSfx('ui', 0.15, 0.2, (buf) => {
  addBubble(buf, 0.0, 0.055, 640, 860, 0.55, 0.0, 0.08);
  addTone(buf, 0.004, 0.11, 1318.51, 0.22, 0.04, {
    attackSec: 0.004,
    decay: 9.0,
    partials: GLASS_PARTIALS,
  });
}, 0.14);

// 10. Light switch: soft luminous glass-pad chime for aquarium lighting presets.
renderSfx('light', 0.28, 0.24, (buf) => {
  addTone(buf, 0.0, 0.24, 523.25, 0.45, -0.15, { attackSec: 0.014, decay: 6.2, partials: MARIMBA_PARTIALS });
  addTone(buf, 0.025, 0.23, 1046.5, 0.55, 0.12, { attackSec: 0.012, decay: 5.8, partials: GLASS_PARTIALS });
  addTone(buf, 0.05, 0.2, 1567.98, 0.28, 0.22, { attackSec: 0.012, decay: 6.4, partials: GLASS_PARTIALS });
}, 0.22);

// 11. Nibble: tiny soft aquatic bloop when a fish eats a pellet.
renderSfx('nibble', 0.14, 0.24, (buf) => {
  addBubble(buf, 0.0, 0.068, 460, 820, 0.85, 0.0, 0.12);
  addNoiseSweep(buf, 0.004, 0.024, 1900, 1200, 1.8, 0.16, {
    attackSec: 0.002,
    releasePower: 2.2,
    seed: 1017,
  });
}, 0.14);

// 12. Splash: ultra-soft surface kiss / sand-puff whisper for autonomous fish motion.
renderSfx('splash', 0.24, 0.22, (buf) => {
  addNoiseSweep(buf, 0.0, 0.16, 1350, 780, 1.6, 0.52, {
    panStart: -0.12,
    panEnd: 0.12,
    attackSec: 0.016,
    releasePower: 1.9,
    seed: 1118,
  });
  addBubble(buf, 0.022, 0.075, 360, 620, 0.34, 0.06, 0.1);
}, 0.18);

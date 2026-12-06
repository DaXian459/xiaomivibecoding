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

function writeAudio(name, channels, peak, encode = false) {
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
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * channels.length * 2, 28);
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

// Layer a damped resonance with filtered noise for contact, water and glass.
function cue(name, layers, peak) {
  const length = Math.max(...layers.map(([start, duration]) => start + duration));
  const mix = new Float32Array(Math.ceil(length * rate) + 1);
  let seed = 731;
  for (const [start, duration, hz, air, gain] of layers) {
    let noise = 0;
    const offset = Math.round(start * rate);
    const frames = Math.floor(duration * rate);
    for (let i = 0; i < frames; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      noise += .13 * (seed / 2147483648 - 1 - noise);
      const t = i / rate;
      const position = i / frames;
      const envelope = Math.sin(Math.PI * position) * Math.exp(-5 * position);
      const phase = 2 * Math.PI * hz * t;
      const ring = Math.sin(phase) + .23 * Math.sin(phase * 2.71) * Math.exp(-12 * position);
      mix[offset + i] += gain * envelope * ((1 - air) * ring + air * 3 * noise);
    }
  }
  writeAudio(name, [mix], peak);
}

// Feed scatters lightly across the surface. Water and cleaning have longer strokes.
cue('feed', [[0,.075,310,.64,1],[.047,.095,420,.73,.56],[.138,.055,365,.8,.31]], .20);
cue('water', [[0,.49,138,.98,1],[.085,.15,260,.72,.42],[.26,.21,195,.82,.58]], .23);
cue('clean', [[0,.22,220,1,1],[.17,.27,170,.99,.68]], .17);
cue('transfer', [[0,.26,135,.94,.8],[.12,.18,315,.6,1]], .21);
// Purchases and sales are single tactile taps with different weights.
cue('buy', [[0,.11,386,.29,1],[.002,.14,745,.32,.22]], .22);
cue('sell', [[0,.135,242,.44,1],[.003,.08,530,.32,.28]], .21);
// Rare events use overlapping glass resonances with a soft, airy tail.
cue('birth', [[0,.34,360,.34,1],[.024,.38,539,.24,.46]], .24);
cue('glow', [[0,.55,438,.37,1],[.032,.64,659,.19,.48],[.061,.71,982,.23,.21]], .24);

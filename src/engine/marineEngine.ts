import { stepsPerSecond } from '@/domain/economy';
import { MARINE_SPECIES_BY_ID } from '@/domain/speciesData';
import type { FoodPellet, LightingPreset, SwimmerState } from '@/domain/types';
import { playEffect } from '@/services/audioService';
import { ellipse, sceneryRandom } from './canvasUtils';
import type { FishAtlasManager } from './fishAtlas';
import { createMarineAquascape } from './marineAquascape';
import { createMotionRunner, recordDraw } from './motionRuntime';
import { clamp, createTankMotion, PELLETS_PER_FEED } from './tankMotion';

export const MARINE_WIDTH = 960;
export const MARINE_HEIGHT = 600;
export const MARINE_SEABED = 538;
export const MARINE_PELLET_LIMIT = 15;
const STEP_MS = 1000 / stepsPerSecond;
const FEED_INTERVAL = Math.round(stepsPerSecond * 0.85);

export function createMarineEngine(atlas: FishAtlasManager) {
  const motion = createTankMotion({
    width: MARINE_WIDTH,
    bed: MARINE_SEABED,
    speciesById: MARINE_SPECIES_BY_ID,
    stepsPerSecond,
    foodLife: 10 * stepsPerSecond,
  });

  const initialRoster = [
    { species: 'clown', x: 385, y: 409, growth: 77, angle: 0.2 },
    { species: 'clown', x: 428, y: 380, growth: 41, angle: Math.PI },
    { species: 'clown', x: 205, y: 436, growth: 20, angle: -0.1 },
    { species: 'blueTang', x: 745, y: 220, growth: 90, angle: Math.PI - 0.18 },
    { species: 'blueTang', x: 430, y: 275, growth: 40, angle: -0.09 },
    { species: 'yellowTang', x: 786, y: 354, growth: 78, angle: Math.PI },
  ] as const;

  const fish: SwimmerState[] = initialRoster.map((item, index) =>
    motion.addMotion(
      {
        ...item,
        id: index + 1,
        hunger: 30,
        health: 100,
        adult: item.growth >= 75,
      },
      0,
    ),
  );

  const state: { fish: SwimmerState[]; food: FoodPellet[]; tick: number } = {
    fish,
    food: [],
    tick: 0,
  };

  const rand = sceneryRandom(5231);
  const particles = Array.from({ length: 72 }, (_, idx) => ({
    x: rand(0, MARINE_WIDTH),
    y: rand(0, MARINE_HEIGHT),
    size: idx < 12 ? rand(1.9, 3.6) : rand(0.45, 1.45),
    speed: idx < 12 ? rand(2, 5.5) : rand(3, 12),
    bokeh: idx < 12,
  }));

  const ripples: Array<{ x: number; y: number; bornTime: number }> = [];
  const eatBursts: Array<{ x: number; y: number; bornTime: number }> = [];
  const swimRunner = createMotionRunner(motion, 'marine');
  let aquascape: ReturnType<typeof createMarineAquascape> | null = null;
  let lastFrame: number | null = null;
  let remainder = 0;
  let readyAt = 0;

  function canFeed(): boolean {
    return state.tick >= readyAt && state.food.length <= MARINE_PELLET_LIMIT - PELLETS_PER_FEED;
  }

  function feed(normX = 0.5, normY = 0.37): boolean {
    if (!canFeed()) return false;
    const px = clamp(normX * MARINE_WIDTH, 16, MARINE_WIDTH - 16);
    const py = clamp(normY * MARINE_HEIGHT, 16, MARINE_SEABED - 8);
    motion.dropFood(state, px, py);
    ripples.push({ x: px, y: py, bornTime: state.tick / stepsPerSecond });
    if (ripples.length > 6) ripples.shift();
    readyAt = state.tick + FEED_INTERVAL;
    return true;
  }

  function render(
    canvas: HTMLCanvasElement,
    timestamp: number,
    pointer: { x: number; y: number } | null,
    reducedMotion = false,
    lighting: LightingPreset = 'daylight',
  ) {
    const art = canvas.getContext('2d');
    if (!art || !canvas.clientWidth) return;
    if (!aquascape) aquascape = createMarineAquascape();
    if (lastFrame !== null) remainder += Math.min(50, timestamp - lastFrame);
    lastFrame = timestamp;
    while (remainder >= STEP_MS) {
      if (
        !swimRunner.advance(state, pointer, remainder < 2 * STEP_MS, ({ atePoints }) => {
          for (const pt of atePoints) {
            eatBursts.push({ x: pt.x, y: pt.y, bornTime: state.tick / stepsPerSecond });
            if (eatBursts.length > 10) eatBursts.shift();
            playEffect('nibble', { pan: (pt.x / MARINE_WIDTH - 0.5) * 1.1 });
          }
        })
      ) {
        break;
      }
      remainder -= STEP_MS;
    }

    recordDraw(() => {
      const time = state.tick / stepsPerSecond;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelsWide = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const pixelsHigh = Math.max(1, Math.round(canvas.clientHeight * dpr));
      const canvasScale = Math.max(pixelsWide / MARINE_WIDTH, pixelsHigh / MARINE_HEIGHT);
      if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
        canvas.width = pixelsWide;
        canvas.height = pixelsHigh;
      }
      art.setTransform(canvas.width / MARINE_WIDTH, 0, 0, canvas.height / MARINE_HEIGHT, 0, 0);
      art.clearRect(0, 0, MARINE_WIDTH, MARINE_HEIGHT);

      // 1. Backdrop ocean, tropical sun shafts, sand caustics, fish shadows, NSA live-rock arch & midground corals
      aquascape!.drawBackgroundLayers(art, time, fish, lighting, reducedMotion);

      // 2. Drifting marine plankton & bokeh motes
      for (const particle of particles) {
        const y = (particle.y + MARINE_HEIGHT - ((time * particle.speed) % MARINE_HEIGHT)) % MARINE_HEIGHT;
        const x = particle.x + Math.sin(time * 0.47 + particle.x) * 9;
        ellipse(
          art,
          x,
          y,
          particle.size,
          particle.size,
          particle.bokeh ? '#a6f6ff28' : '#c7f9ec58',
        );
      }

      for (const swimmer of fish) {
        const brightness = 1 - swimmer.y / MARINE_HEIGHT;
        const facing = swimmer.facing < 0 ? -1 : 1;
        const reflection = {
          center: 29 * Math.sin(time * 1.14 + swimmer.x * 0.051) * facing,
          strength: 0.25 + 0.41 * brightness,
        };
        atlas.drawSwimmingFish2D(
          art,
          swimmer,
          MARINE_SPECIES_BY_ID.get(swimmer.species)!,
          reflection,
          canvasScale,
          time,
          reducedMotion,
          1,
        );
      }

      // Interactive feeding rings
      for (let i = ripples.length - 1; i >= 0; i--) {
        const r = ripples[i];
        const age = time - r.bornTime;
        if (age > 0.9) {
          ripples.splice(i, 1);
          continue;
        }
        const p = age / 0.9;
        const rad = 8 + 32 * p ** 0.7;
        art.save();
        art.globalAlpha = (1 - p) ** 1.5 * 0.45;
        art.strokeStyle = '#bdf8ff';
        art.lineWidth = 1.3;
        art.beginPath();
        art.ellipse(r.x, r.y, rad, rad * 0.68, 0, 0, Math.PI * 2);
        art.stroke();
        art.restore();
      }

      // Eating micro-bubbles
      for (let i = eatBursts.length - 1; i >= 0; i--) {
        const eb = eatBursts[i];
        const age = time - eb.bornTime;
        if (age < 0 || age > 0.55) {
          if (age > 0.55) eatBursts.splice(i, 1);
          continue;
        }
        const p = age / 0.55;
        art.save();
        art.globalAlpha = (1 - p) ** 1.4 * 0.68;
        for (let b = 0; b < 3; b++) {
          const bx = eb.x + Math.sin(b * 2.1 + eb.bornTime * 7) * (3 + 8 * p);
          const by = eb.y - (5 + b * 4) * p - 12 * p * p;
          const r = (2.6 - b * 0.5) * (1 - p * 0.3);
          ellipse(art, bx, by, r, r, '#d6fbff');
        }
        art.restore();
      }

      atlas.drawPellets(art, state.food);

      // 4. Foreground framing rocks, corals (giant clam, brain coral, torch), bubbles & lighting mood
      aquascape!.drawForegroundLayers(art, time, lighting, reducedMotion);
    });
  }

  function pause() {
    swimRunner.cancel();
    lastFrame = null;
    remainder = 0;
  }

  return {
    fish,
    state,
    speciesById: MARINE_SPECIES_BY_ID,
    canFeed,
    feed,
    render,
    pause,
  };
}

export type MarineEngineInstance = ReturnType<typeof createMarineEngine>;

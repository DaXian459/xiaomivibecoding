import { MARINE_SPECIES_BY_ID } from '@/domain/speciesData';
import type { LightingPreset, SwimmerState } from '@/domain/types';
import { ellipse, makeLightingLayer, sceneryRandom, shape, tintSilhouette } from './canvasUtils';
import { clamp, fishScale } from './tankMotion';

export const REEF_WIDTH = 960;
export const REEF_HEIGHT = 600;
export const REEF_SEABED = 538;

type CoralSpriteId =
  | 'acroCyan'
  | 'acroRose'
  | 'montiPlate'
  | 'seaFan'
  | 'anemone'
  | 'torchCoral'
  | 'brainZoas'
  | 'clamSponge';

interface CoralTile {
  col: number;
  row: number;
  fluorescent: boolean;
}

interface CoralPlacement {
  sprite: CoralSpriteId;
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  swayAmp: number;
  swayFreq: number;
  phase: number;
  alpha?: number;
}

const TILE_SIZE = 256;
const ANCHOR_X = 128;
const ANCHOR_Y = 224;

const CORAL_TILES: Record<CoralSpriteId, CoralTile> = {
  acroCyan: { col: 0, row: 0, fluorescent: true },
  acroRose: { col: 1, row: 0, fluorescent: false },
  montiPlate: { col: 2, row: 0, fluorescent: false },
  seaFan: { col: 3, row: 0, fluorescent: false },
  anemone: { col: 0, row: 1, fluorescent: true },
  torchCoral: { col: 1, row: 1, fluorescent: true },
  brainZoas: { col: 2, row: 1, fluorescent: true },
  clamSponge: { col: 3, row: 1, fluorescent: true },
};

// Midground corals: anchored on the NSA live-rock arch & terraced bommie (behind swimming fish)
const MIDGROUND_CORALS: ReadonlyArray<CoralPlacement> = [
  // Left-Center Hero Reef Arch — high-light SPS crown
  { sprite: 'acroCyan', x: 146, y: 368, scaleX: 0.72, scaleY: 0.76, rotation: -0.14, swayAmp: 0.008, swayFreq: 0.9, phase: 0.2 },
  { sprite: 'acroRose', x: 244, y: 344, scaleX: 0.64, scaleY: 0.68, rotation: 0.08, swayAmp: 0.008, swayFreq: 0.85, phase: 1.4 },
  { sprite: 'montiPlate', x: 96, y: 414, scaleX: 0.76, scaleY: 0.72, rotation: -0.12, swayAmp: 0, swayFreq: 0, phase: 0 },
  { sprite: 'montiPlate', x: 308, y: 360, scaleX: 0.62, scaleY: 0.58, rotation: 0.1, swayAmp: 0, swayFreq: 0, phase: 0 },
  { sprite: 'acroCyan', x: 362, y: 392, scaleX: 0.48, scaleY: 0.52, rotation: 0.22, swayAmp: 0.008, swayFreq: 1.0, phase: 2.3 },

  // Left-Center Mid-light LPS & Clownfish Host Anemone
  { sprite: 'seaFan', x: 56, y: 482, scaleX: 0.72, scaleY: 0.78, rotation: -0.18, swayAmp: 0.052, swayFreq: 0.92, phase: 0.7 },
  { sprite: 'torchCoral', x: 188, y: 454, scaleX: 0.54, scaleY: 0.58, rotation: -0.06, swayAmp: 0.072, swayFreq: 1.25, phase: 1.8 },
  { sprite: 'anemone', x: 386, y: 474, scaleX: 0.66, scaleY: 0.64, rotation: 0.06, swayAmp: 0.055, swayFreq: 1.15, phase: 0.4 },
  { sprite: 'torchCoral', x: 432, y: 510, scaleX: 0.46, scaleY: 0.48, rotation: 0.16, swayAmp: 0.078, swayFreq: 1.32, phase: 3.1 },

  // Right Balancing Terraced Bommie
  { sprite: 'seaFan', x: 834, y: 408, scaleX: -0.82, scaleY: 0.88, rotation: 0.12, swayAmp: 0.058, swayFreq: 0.86, phase: 2.1 },
  { sprite: 'acroRose', x: 882, y: 422, scaleX: 0.62, scaleY: 0.68, rotation: 0.14, swayAmp: 0.008, swayFreq: 0.9, phase: 3.8 },
  { sprite: 'montiPlate', x: 766, y: 432, scaleX: -0.74, scaleY: 0.68, rotation: -0.08, swayAmp: 0, swayFreq: 0, phase: 0 },
  { sprite: 'acroCyan', x: 704, y: 468, scaleX: 0.52, scaleY: 0.56, rotation: -0.18, swayAmp: 0.008, swayFreq: 1.0, phase: 4.5 },
  { sprite: 'anemone', x: 786, y: 506, scaleX: -0.56, scaleY: 0.54, rotation: -0.06, swayAmp: 0.052, swayFreq: 1.18, phase: 2.9 },
  { sprite: 'torchCoral', x: 672, y: 516, scaleX: 0.46, scaleY: 0.5, rotation: -0.15, swayAmp: 0.075, swayFreq: 1.28, phase: 5.0 },
];

// Foreground framing corals & sandbed gems (drawn in front of fish for genuine 3D depth)
const FOREGROUND_CORALS: ReadonlyArray<CoralPlacement> = [
  { sprite: 'brainZoas', x: 138, y: 556, scaleX: 0.68, scaleY: 0.66, rotation: -0.04, swayAmp: 0, swayFreq: 0, phase: 0 },
  { sprite: 'acroRose', x: 36, y: 568, scaleX: 0.52, scaleY: 0.6, rotation: -0.2, swayAmp: 0.012, swayFreq: 1.0, phase: 1.1 },
  { sprite: 'clamSponge', x: 562, y: 560, scaleX: 0.62, scaleY: 0.6, rotation: 0.03, swayAmp: 0, swayFreq: 0, phase: 0 },
  { sprite: 'brainZoas', x: 846, y: 558, scaleX: -0.66, scaleY: 0.64, rotation: 0.05, swayAmp: 0, swayFreq: 0, phase: 0 },
  { sprite: 'montiPlate', x: 912, y: 518, scaleX: -0.58, scaleY: 0.54, rotation: 0.1, swayAmp: 0, swayFreq: 0, phase: 0 },
  { sprite: 'torchCoral', x: 930, y: 568, scaleX: 0.52, scaleY: 0.56, rotation: -0.12, swayAmp: 0.068, swayFreq: 1.22, phase: 0.9 },
];

interface MarineThemeStyle {
  rayColor: string;
  rayAlpha: number;
  causticAlpha: number;
  overlayColor: string;
  overlayMode: GlobalCompositeOperation;
  overlayAlpha: number;
  fluorBoost: number;
}

const MARINE_THEMES: Record<LightingPreset, MarineThemeStyle> = {
  daylight: {
    rayColor: '#d4fff8',
    rayAlpha: 0.62,
    causticAlpha: 0.22,
    overlayColor: '#d6fff8',
    overlayMode: 'soft-light',
    overlayAlpha: 0,
    fluorBoost: 0.14,
  },
  planted: {
    rayColor: '#9cffea',
    rayAlpha: 0.72,
    causticAlpha: 0.26,
    overlayColor: '#16d6c2',
    overlayMode: 'soft-light',
    overlayAlpha: 0.08,
    fluorBoost: 0.24,
  },
  sunset: {
    rayColor: '#ffd49b',
    rayAlpha: 0.68,
    causticAlpha: 0.2,
    overlayColor: '#ff9648',
    overlayMode: 'soft-light',
    overlayAlpha: 0.18,
    fluorBoost: 0.2,
  },
  moonlight: {
    rayColor: '#66a8ff',
    rayAlpha: 0.44,
    causticAlpha: 0.14,
    overlayColor: '#0b1846',
    overlayMode: 'multiply',
    overlayAlpha: 0.44,
    fluorBoost: 0.65,
  },
};

export function createMarineAquascape() {
  const WIDTH = REEF_WIDTH;
  const HEIGHT = REEF_HEIGHT;
  const SCALE = 2;

  let coralAtlas: HTMLCanvasElement | null = null;
  let coralFluorAtlas: HTMLCanvasElement | null = null;

  const spriteImage = new Image();
  spriteImage.addEventListener(
    'load',
    () => {
      const atlas = document.createElement('canvas');
      atlas.width = spriteImage.naturalWidth || 1024;
      atlas.height = spriteImage.naturalHeight || 512;
      atlas.getContext('2d')!.drawImage(spriteImage, 0, 0);
      coralAtlas = atlas;
      coralFluorAtlas = tintSilhouette(atlas, '#88fff5');
    },
    { once: true },
  );
  spriteImage.src = './assets/marine/coral-sprites.svg';

  const sandOutline = new Path2D();
  sandOutline.moveTo(0, 514);
  sandOutline.bezierCurveTo(160, 494, 300, 520, 430, 512);
  sandOutline.bezierCurveTo(515, 506, 560, 492, 650, 502);
  sandOutline.bezierCurveTo(750, 512, 855, 496, WIDTH, 508);
  sandOutline.lineTo(WIDTH, HEIGHT);
  sandOutline.lineTo(0, HEIGHT);
  sandOutline.closePath();

  // 1. Pre-rendered 2x Tropical Ocean Backdrop + Distant Reef + Aragonite Sand
  function makeBackdrop(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * SCALE;
    canvas.height = HEIGHT * SCALE;
    const art = canvas.getContext('2d')!;
    art.scale(SCALE, SCALE);
    const scatter = sceneryRandom(314159);

    // Clear pelagic ocean gradient
    const water = art.createLinearGradient(0, 0, 0, HEIGHT);
    water.addColorStop(0, '#44b3c8');
    water.addColorStop(0.2, '#1d789f');
    water.addColorStop(0.58, '#0f446e');
    water.addColorStop(1, '#092242');
    art.fillStyle = water;
    art.fillRect(0, 0, WIDTH, HEIGHT);

    // Top surface luminous meniscus
    const meniscus = art.createLinearGradient(0, 0, 0, 36);
    meniscus.addColorStop(0, '#e8fffc62');
    meniscus.addColorStop(0.5, '#9df0f224');
    meniscus.addColorStop(1, '#70d8e600');
    art.fillStyle = meniscus;
    art.fillRect(0, 0, WIDTH, 36);

    // Overhead tropical sun bloom
    const sunBloom = art.createRadialGradient(415, -18, 18, 430, 60, 540);
    sunBloom.addColorStop(0, '#d8fff88a');
    sunBloom.addColorStop(0.42, '#7ce0eb32');
    sunBloom.addColorStop(1, '#4ab8d400');
    art.fillStyle = sunBloom;
    art.fillRect(0, 0, WIDTH, HEIGHT);

    // Distant misty reef ridge silhouettes (atmospheric depth)
    const distant = art.createLinearGradient(0, 270, 0, 520);
    distant.addColorStop(0, '#2a648488');
    distant.addColorStop(0.55, '#194263aa');
    distant.addColorStop(1, '#0f2848cc');
    shape(art, distant, (p) => {
      p.moveTo(0, 325);
      p.bezierCurveTo(68, 292, 130, 336, 198, 355);
      p.bezierCurveTo(272, 375, 326, 430, 412, 466);
      p.bezierCurveTo(486, 495, 558, 488, 628, 444);
      p.bezierCurveTo(700, 398, 768, 354, 838, 324);
      p.bezierCurveTo(886, 304, 926, 290, WIDTH, 282);
      p.lineTo(WIDTH, 535);
      p.lineTo(0, 535);
    });

    // Subtle deep-water edge vignette
    const vignette = art.createRadialGradient(480, 260, 220, 480, 300, 640);
    vignette.addColorStop(0, '#071b3300');
    vignette.addColorStop(1, '#05152b70');
    art.fillStyle = vignette;
    art.fillRect(0, 0, WIDTH, HEIGHT);

    // Bright Aragonite Coral Sand Bed
    const sandGrad = art.createLinearGradient(0, 492, 0, HEIGHT);
    sandGrad.addColorStop(0, '#6a96a8');
    sandGrad.addColorStop(0.32, '#a7bab8');
    sandGrad.addColorStop(0.75, '#d5d0be');
    sandGrad.addColorStop(1, '#b6ae9b');
    art.fillStyle = sandGrad;
    art.fill(sandOutline);

    // Winding luminous white coral-sand channel through the center
    art.save();
    art.clip(sandOutline);
    const channel = new Path2D(
      'M472 504 C505 496 555 496 592 504 C582 522 622 536 675 552 C718 564 745 582 786 606 ' +
        'L218 606 C295 578 368 560 416 544 C452 532 465 518 472 504 Z',
    );
    const channelGrad = art.createLinearGradient(0, 498, 0, HEIGHT);
    channelGrad.addColorStop(0, '#9ac2c444');
    channelGrad.addColorStop(0.45, '#e5e0ca96');
    channelGrad.addColorStop(1, '#f4efdcad');
    art.fillStyle = channelGrad;
    art.fill(channel);

    // Fine speckled aragonite coral sand grains
    const sandTones = ['#f6f2e268', '#dcd5be66', '#6d829452', '#475c7364'];
    for (let i = 0; i < 1850; i++) {
      const x = scatter(0, WIDTH);
      const y = scatter(498, HEIGHT);
      const r = scatter(0.35, 1.85);
      ellipse(art, x, y, r, r * scatter(0.38, 0.72), sandTones[i % sandTones.length], scatter(-0.3, 0.3));
    }

    // Gentle sand ripples
    art.strokeStyle = '#f5f2df44';
    art.lineWidth = 1.4;
    art.lineCap = 'round';
    for (const [x, y, len] of [
      [392, 534, 68],
      [486, 522, 54],
      [442, 558, 96],
      [538, 574, 84],
      [338, 582, 76],
    ] as const) {
      art.beginPath();
      art.moveTo(x, y);
      art.quadraticCurveTo(x + len * 0.5, y - 5, x + len, y + 2);
      art.stroke();
    }
    art.restore();

    return canvas;
  }

  // Helper: Draw sculpted porous coralline-encrusted live rock
  function drawLiveRock(
    art: CanvasRenderingContext2D,
    scatter: (min: number, max: number) => number,
    pathData: string,
    bounds: { x: number; y: number; w: number; h: number },
    topHighlightPath?: string,
  ) {
    const rockPath = new Path2D(pathData);
    const grad = art.createLinearGradient(bounds.x, bounds.y, bounds.x + bounds.w * 0.28, bounds.y + bounds.h);
    grad.addColorStop(0, '#8ba3ad');
    grad.addColorStop(0.28, '#5f768c');
    grad.addColorStop(0.68, '#394c69');
    grad.addColorStop(1, '#1d2b46');
    art.fillStyle = grad;
    art.fill(rockPath);

    art.save();
    art.clip(rockPath);

    // Sunlit top rock face
    if (topHighlightPath) {
      art.fillStyle = '#b4c8c945';
      art.fill(new Path2D(topHighlightPath));
    }

    // Authentic coralline algae patina (muted plum, lavender-rose, deep burgundy)
    const coralline = ['#a4658c55', '#87517a4e', '#c28aa83c', '#5b39634c'];
    const patchCount = Math.min(48, Math.round((bounds.w * bounds.h) / 1400));
    for (let i = 0; i < patchCount; i++) {
      const px = bounds.x + scatter(0, bounds.w);
      const py = bounds.y + scatter(0, bounds.h * 0.78);
      const rx = scatter(7, 26);
      const ry = rx * scatter(0.38, 0.72);
      ellipse(art, px, py, rx, ry, coralline[i % coralline.length], scatter(-0.6, 0.6));
    }

    // Porous limestone pits & mineral flecks
    const pitCount = Math.min(180, Math.round((bounds.w * bounds.h) / 360));
    for (let i = 0; i < pitCount; i++) {
      const px = bounds.x + scatter(0, bounds.w);
      const py = bounds.y + scatter(0, bounds.h);
      const r = scatter(0.8, 3.6);
      ellipse(
        art,
        px,
        py,
        r,
        r * scatter(0.45, 0.85),
        i % 3 === 0 ? '#d8dfda34' : '#14213858',
        scatter(-0.5, 0.5),
      );
    }
    art.restore();

    art.strokeStyle = '#18284478';
    art.lineWidth = 1.25;
    art.stroke(rockPath);
  }

  // 2. Pre-rendered 2x NSA Live-Rock Arch (Left-Center) & Terraced Bommie (Right)
  function makeHardscape(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * SCALE;
    canvas.height = HEIGHT * SCALE;
    const art = canvas.getContext('2d')!;
    art.scale(SCALE, SCALE);
    const scatter = sceneryRandom(271828);

    // Contact shadows on white sand
    ellipse(art, 128, 526, 175, 22, '#0e243e52');
    ellipse(art, 412, 522, 68, 12, '#0e243e48');
    ellipse(art, 818, 522, 185, 22, '#0e243e52');

    // Left-Center NSA Sculpted Live Rock Arch with real negative-space swim-through cave!
    const archPath =
      'M-10 342 C24 334 52 346 82 340 C118 332 146 346 184 336 C224 324 268 320 314 334 ' +
      'C356 348 392 374 416 408 C436 436 452 468 468 504 C472 518 456 528 430 526 ' +
      'C402 524 380 518 366 502 C356 482 362 454 348 428 C332 400 298 386 258 390 ' +
      'C220 394 196 420 198 454 C200 482 216 502 222 522 C188 532 142 536 92 530 ' +
      'C48 525 18 534 -10 528 Z';
    const archHighlight =
      'M-10 342 C24 334 52 346 82 340 C118 332 146 346 184 336 C224 324 268 320 314 334 ' +
      'C356 348 392 374 416 408 C392 396 356 376 312 364 C264 352 218 358 176 368 ' +
      'C128 378 72 374 -10 382 Z';
    drawLiveRock(art, scatter, archPath, { x: 0, y: 318, w: 472, h: 220 }, archHighlight);

    // Inner cave underside shadow for dramatic 3D arch depth
    art.save();
    art.strokeStyle = '#0e1d3688';
    art.lineWidth = 8;
    art.lineCap = 'round';
    art.beginPath();
    art.moveTo(205, 444);
    art.bezierCurveTo(212, 404, 252, 386, 294, 392);
    art.bezierCurveTo(334, 398, 354, 424, 360, 466);
    art.stroke();
    art.restore();

    // Right Balancing Terraced Reef Bommie
    const bommiePath =
      'M970 374 C934 368 898 382 864 388 C824 395 790 408 756 422 C720 436 692 458 666 482 ' +
      'C646 500 634 514 646 526 C668 536 706 534 748 528 C796 522 848 534 902 528 ' +
      'C932 525 954 530 970 526 Z';
    const bommieHighlight =
      'M970 374 C934 368 898 382 864 388 C824 395 790 408 756 422 C720 436 692 458 666 482 ' +
      'C704 470 742 454 786 442 C832 430 886 418 970 408 Z';
    drawLiveRock(art, scatter, bommiePath, { x: 635, y: 368, w: 335, h: 170 }, bommieHighlight);

    return canvas;
  }

  // 3. Pre-rendered 2x Foreground Reef Framing Rocks & Sand-Channel Rubble
  function makeForeground(): HTMLCanvasElement {
    const canvas = document.createElement('canvas');
    canvas.width = WIDTH * SCALE;
    canvas.height = HEIGHT * SCALE;
    const art = canvas.getContext('2d')!;
    art.scale(SCALE, SCALE);
    const scatter = sceneryRandom(161803);

    // Bottom-left framing boulder
    drawLiveRock(
      art,
      scatter,
      'M-10 520 C24 516 64 528 104 532 C148 536 196 544 238 564 C256 572 264 588 254 606 L-10 606 Z',
      { x: 0, y: 514, w: 268, h: 92 },
    );

    // Bottom-right framing boulder
    drawLiveRock(
      art,
      scatter,
      'M970 506 C932 508 892 522 850 532 C806 542 762 552 728 570 C712 578 708 594 720 606 L970 606 Z',
      { x: 708, y: 504, w: 262, h: 102 },
    );

    // Small natural coral-rubble stones along the white sand channel
    for (const [cx, cy, rx, ry] of [
      [316, 562, 24, 9],
      [482, 578, 17, 7],
      [648, 566, 22, 8],
    ] as const) {
      ellipse(art, cx + 2, cy + 4, rx * 1.12, ry * 0.8, '#0c203848');
      ellipse(art, cx, cy, rx, ry, '#5e7387', -0.06);
      ellipse(art, cx - rx * 0.18, cy - ry * 0.25, rx * 0.62, ry * 0.45, '#9cb0b868', -0.08);
    }

    return canvas;
  }

  const backdrop = makeBackdrop();
  const hardscape = makeHardscape();
  const foreground = makeForeground();

  // Tropical sun shafts
  const shafts: ReadonlyArray<readonly [number, number, number, number]> = [
    [125, 118, 460, -0.27],
    [262, 152, 540, -0.19],
    [408, 176, 595, -0.09],
    [548, 140, 560, 0.06],
    [692, 128, 520, 0.17],
    [825, 108, 445, 0.26],
  ];

  function makeLightShaftCanvas(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = 96;
    c.height = 256;
    const art = c.getContext('2d')!;
    const across = art.createLinearGradient(0, 0, 96, 0);
    across.addColorStop(0, '#ffffff00');
    across.addColorStop(0.28, '#c8fff824');
    across.addColorStop(0.5, '#f0fffc90');
    across.addColorStop(0.74, '#c8fff828');
    across.addColorStop(1, '#ffffff00');
    art.fillStyle = across;
    art.fillRect(0, 0, 96, 256);
    art.globalCompositeOperation = 'destination-in';
    const down = art.createLinearGradient(0, 0, 0, 256);
    down.addColorStop(0, '#fff');
    down.addColorStop(0.4, '#ffffff88');
    down.addColorStop(0.78, '#ffffff20');
    down.addColorStop(1, '#ffffff00');
    art.fillStyle = down;
    art.fillRect(0, 0, 96, 256);
    return c;
  }

  const lightShaft = makeLightShaftCanvas();

  // Soft fish shadow sprite
  const fishShadow = makeLightingLayer(64, 64);
  const shGrad = fishShadow.createRadialGradient(32, 32, 2, 32, 32, 32);
  shGrad.addColorStop(0, '#0d2542b8');
  shGrad.addColorStop(0.55, '#0d254248');
  shGrad.addColorStop(1, '#0d254200');
  fishShadow.fillStyle = shGrad;
  fishShadow.fillRect(0, 0, 64, 64);

  // Rising micro-bubble streams from reef crevices
  const bubbleScatter = sceneryRandom(918273);
  const reefBubbles = [
    { ox: 204, oy: 452, count: 7, drift: 26 },
    { ox: 392, oy: 492, count: 6, drift: 18 },
    { ox: 744, oy: 472, count: 8, drift: -22 },
  ].flatMap(({ ox, oy, count, drift }, sIdx) =>
    Array.from({ length: count }, (_, i) => {
      const r = bubbleScatter(1.4, 3.6);
      const speed = 38 + r * 12 + bubbleScatter(-5, 6);
      const rise = (oy - 14) / speed;
      const cycle = rise + bubbleScatter(0.8, 2.4);
      return {
        x: ox + bubbleScatter(-8, 8),
        y: oy + bubbleScatter(-4, 4),
        r,
        rise,
        cycle,
        offset: (((i + bubbleScatter(0.1, 0.85)) / count + sIdx * 0.23) % 1) * cycle,
        drift: drift + bubbleScatter(-10, 10),
        wobble: bubbleScatter(2.0, 4.4),
        phase: bubbleScatter(0, Math.PI * 2),
      };
    }),
  );

  // Sand caustic mesh points
  interface CausticPt {
    x: number;
    y: number;
    rx: number;
    ry: number;
  }
  const causticPts = new Map<string, CausticPt>();
  const causticEdges: Array<[CausticPt, CausticPt, CausticPt]> = [];
  const getPt = (x: number, y: number): CausticPt => {
    const k = `${x},${y}`;
    if (!causticPts.has(k)) causticPts.set(k, { x, y, rx: x, ry: y });
    return causticPts.get(k)!;
  };
  for (let col = -1; col <= 15; col++) {
    for (let row = 0; row < 4; row++) {
      const x = col * 68;
      const y = 508 + row * 28 + (Math.abs(col) % 2) * 14;
      const corners: Array<[number, number]> = [
        [x - 22, y - 14],
        [x + 22, y - 14],
        [x + 44, y],
        [x + 22, y + 14],
      ];
      for (let e = 0; e < corners.length - 1; e++) {
        const [x1, y1] = corners[e];
        const [x2, y2] = corners[e + 1];
        causticEdges.push([getPt(x1, y1), getPt((x1 + x2) / 2, (y1 + y2) / 2), getPt(x2, y2)]);
      }
    }
  }

  function drawLightRays(ctx: CanvasRenderingContext2D, time: number, theme: MarineThemeStyle) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const [x, width, reach, angle] of shafts) {
      const ripple = Math.sin(time * 1.12 + x * 0.02);
      const swell = Math.sin(time * 0.68 - x * 0.011);
      ctx.save();
      ctx.translate(x + 10 * swell, -18);
      ctx.rotate(angle + 0.042 * ripple);
      ctx.globalAlpha = clamp(theme.rayAlpha * (0.55 + 0.2 * ripple + 0.14 * swell), 0, 1);
      ctx.drawImage(lightShaft, -width / 2, 0, width, reach);
      ctx.restore();
    }

    // Gentle dancing surface caustic ribbons
    ctx.strokeStyle = theme.rayColor;
    ctx.lineCap = 'round';
    for (let i = 0; i < 24; i++) {
      const row = Math.floor(i / 8);
      const sx = ((i * 127 + row * 41) % (WIDTH + 90)) - 45;
      const phase = time * (1.18 + row * 0.15) + i * 1.45;
      const len = 38 + ((i * 31) % 72);
      const sy = 14 + row * 11 + Math.sin(phase) * 2.8;
      ctx.globalAlpha = (1 - row * 0.22) * 0.22 * (0.62 + 0.38 * Math.cos(phase));
      ctx.lineWidth = row === 0 ? 1.7 : 1.0;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(sx + len * 0.5, sy + Math.sin(phase) * 3.5, sx + len, sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSandCaustics(ctx: CanvasRenderingContext2D, time: number, theme: MarineThemeStyle) {
    for (const pt of causticPts.values()) {
      const w = Math.sin(pt.x * 0.048 + pt.y * 0.12 + time * 1.15);
      const c = Math.sin(pt.x * 0.028 - pt.y * 0.15 - time * 0.88);
      pt.rx = pt.x + 16 * w + 10 * c;
      pt.ry = pt.y + 4.2 * c + 4.8 * Math.cos(pt.x * 0.032 + pt.y * 0.19 - time * 1.25);
    }
    ctx.save();
    ctx.clip(sandOutline);
    ctx.globalCompositeOperation = 'screen';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (const [s, b, e] of causticEdges) {
      ctx.moveTo(s.rx, s.ry);
      ctx.quadraticCurveTo(b.rx, b.ry, e.rx, e.ry);
    }
    ctx.strokeStyle = theme.rayColor;
    ctx.globalAlpha = theme.causticAlpha * 0.45;
    ctx.lineWidth = 5.5;
    ctx.stroke();
    ctx.globalAlpha = theme.causticAlpha;
    ctx.lineWidth = 1.35;
    ctx.stroke();
    ctx.restore();
  }

  function drawFishShadows(ctx: CanvasRenderingContext2D, fishList: ReadonlyArray<SwimmerState>) {
    ctx.save();
    ctx.clip(sandOutline);
    for (const fish of fishList) {
      const altitude = Math.max(0, REEF_SEABED - fish.y);
      const prox = clamp(1 - altitude / 220, 0, 1);
      if (prox <= 0.01) continue;
      const profile = MARINE_SPECIES_BY_ID.get(fish.species);
      if (!profile) continue;
      const size = fishScale(fish) * profile.size;
      const w = (48 + altitude * 0.24) * size;
      const h = 10 + altitude * 0.1;
      const x = fish.x + altitude * 0.22;
      ctx.globalAlpha = prox ** 1.45 * 0.46;
      ctx.drawImage(fishShadow.canvas, x - w / 2, 558 - h / 2, w, h);
    }
    ctx.restore();
  }

  function drawCoralList(
    ctx: CanvasRenderingContext2D,
    corals: ReadonlyArray<CoralPlacement>,
    time: number,
    reducedMotion: boolean,
    theme: MarineThemeStyle,
  ) {
    if (!coralAtlas) return;
    const t = reducedMotion ? 0 : time;
    for (const c of corals) {
      const tile = CORAL_TILES[c.sprite];
      const sway = c.swayAmp
        ? Math.sin(t * c.swayFreq + c.phase) * c.swayAmp +
          Math.sin(t * c.swayFreq * 0.55 - c.x * 0.008) * c.swayAmp * 0.35
        : 0;
      const sx = tile.col * TILE_SIZE;
      const sy = tile.row * TILE_SIZE;

      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(c.rotation);
      // Shear smoothly from the rock-attachment anchor for natural underwater current sway
      if (sway !== 0) ctx.transform(1, 0, sway, 1, 0, 0);
      ctx.scale(c.scaleX, c.scaleY);
      if (c.alpha !== undefined) ctx.globalAlpha = c.alpha;
      ctx.drawImage(coralAtlas, sx, sy, TILE_SIZE, TILE_SIZE, -ANCHOR_X, -ANCHOR_Y, TILE_SIZE, TILE_SIZE);

      // Subtle underwater shimmer or actinic moonlight fluorescence on LPS / Anemones / Clam
      if (coralFluorAtlas && tile.fluorescent && theme.fluorBoost > 0) {
        const pulse = 0.65 + 0.35 * Math.sin(t * 1.45 + c.phase + c.x * 0.015);
        ctx.globalCompositeOperation = 'screen';
        ctx.globalAlpha = theme.fluorBoost * pulse * (c.alpha ?? 1);
        ctx.drawImage(
          coralFluorAtlas,
          sx,
          sy,
          TILE_SIZE,
          TILE_SIZE,
          -ANCHOR_X,
          -ANCHOR_Y,
          TILE_SIZE,
          TILE_SIZE,
        );
      }
      ctx.restore();
    }
  }

  function drawReefBubbles(ctx: CanvasRenderingContext2D, time: number, reducedMotion: boolean) {
    if (reducedMotion) return;
    ctx.save();
    for (const b of reefBubbles) {
      const age = (time + b.offset) % b.cycle;
      if (age >= b.rise) continue;
      const p = age / b.rise;
      const x = b.x + b.drift * p + Math.sin(b.phase + age * b.wobble) * (2 + 9 * p);
      const y = b.y + (14 - b.y) * p;
      const r = b.r * (0.7 + 0.35 * p);
      ctx.globalAlpha = Math.sin(Math.min(1, p * 5) * (Math.PI / 2)) * (1 - p * 0.35) * 0.68;
      ctx.strokeStyle = '#d4fbff';
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#f2ffffaa';
      ctx.beginPath();
      ctx.arc(x - r * 0.32, y - r * 0.32, Math.max(0.55, r * 0.28), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawBackgroundLayers(
    ctx: CanvasRenderingContext2D,
    time: number,
    fishList: ReadonlyArray<SwimmerState>,
    lighting: LightingPreset,
    reducedMotion: boolean,
  ) {
    const theme = MARINE_THEMES[lighting];
    const animTime = reducedMotion ? time * 0.12 : time;
    ctx.drawImage(backdrop, 0, 0, WIDTH, HEIGHT);
    drawLightRays(ctx, animTime, theme);
    drawSandCaustics(ctx, animTime, theme);
    drawFishShadows(ctx, fishList);
    ctx.drawImage(hardscape, 0, 0, WIDTH, HEIGHT);
    drawCoralList(ctx, MIDGROUND_CORALS, time, reducedMotion, theme);
  }

  function drawForegroundLayers(
    ctx: CanvasRenderingContext2D,
    time: number,
    lighting: LightingPreset,
    reducedMotion: boolean,
  ) {
    const theme = MARINE_THEMES[lighting];
    ctx.drawImage(foreground, 0, 0, WIDTH, HEIGHT);
    drawCoralList(ctx, FOREGROUND_CORALS, time, reducedMotion, theme);
    drawReefBubbles(ctx, time, reducedMotion);

    if (theme.overlayAlpha > 0) {
      ctx.save();
      ctx.globalCompositeOperation = theme.overlayMode;
      ctx.globalAlpha = theme.overlayAlpha;
      ctx.fillStyle = theme.overlayColor;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.restore();
    }
  }

  return {
    drawBackgroundLayers,
    drawForegroundLayers,
  };
}

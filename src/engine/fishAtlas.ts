import { FISH_COLOR_TINTS } from '@/domain/saveValidator';
import type { FoodPellet, GlowColor, SpeciesProfile, SwimmerState } from '@/domain/types';
import { ellipse, makeLightingLayer, shape, type RenderTargetLike } from './canvasUtils';
import { clamp, fishScale } from './tankMotion';

export const FISH_TILE_SIZE = 192;
export const FISH_FRAME_SIZE = 80;
export const FISH_TILE_CENTER = FISH_FRAME_SIZE / 2;
export const FISH_TILE_SCALE = FISH_TILE_SIZE / FISH_FRAME_SIZE;

const FISH_LAYERS = { body: 0, tail: 1, fins: 2, pectoral: 3 } as const;
const FISH_HEAD_START = 13;
const FISH_BODY_EDGES = [-32, -23, -14, -5, 4, FISH_HEAD_START] as const;
const POSE_BOUNDS = { left: -76, top: -48, width: 120, height: 96 } as const;
const POSE_SCALES = [1, 1.5, 2, FISH_TILE_SCALE];
const ADULT_POSE_SCALES = [...POSE_SCALES, 3, 4, FISH_TILE_SCALE * 2];
const MAX_CACHED_COLOR_TEXTURES = 56;

export interface GlowPalette {
  id: GlowColor;
  name: string;
  back: string;
  flank: string;
  fin: string;
  light: string;
  core: string;
  bloom: HTMLCanvasElement;
}

export interface FishArtwork {
  texture: HTMLCanvasElement;
  x: number;
  y: number;
  tile: number;
}

export interface FishReflection {
  center: number;
  strength: number;
}

interface GlowMote {
  x: number;
  y: number;
  dx: number;
  rise: number;
  phase: number;
  start: number;
  life: number;
  radius: number;
  kind: number;
}

function createGlowPalette(
  id: GlowColor,
  name: string,
  back: string,
  flank: string,
  fin: string,
  light: string,
  core: string,
): GlowPalette {
  const art = makeLightingLayer(64, 64);
  const falloff = art.createRadialGradient(32, 32, 0, 32, 32, 32);
  falloff.addColorStop(0, core);
  falloff.addColorStop(0.17, `${light}cf`);
  falloff.addColorStop(0.46, `${flank}67`);
  falloff.addColorStop(1, `${flank}00`);
  art.fillStyle = falloff;
  art.fillRect(0, 0, 64, 64);
  return { id, name, back, flank, fin, light, core, bloom: art.canvas };
}

export function createFishAtlasManager(onTextureRelease?: (texture: HTMLCanvasElement) => void) {
  const poseLayers = new Map<number, CanvasRenderingContext2D>();
  const fishColorTextures = new Map<string, FishArtwork>();
  const effectTiles = new Map<string, HTMLCanvasElement>();
  const glowTrails = new WeakMap<SwimmerState, { step: number; motes: Array<GlowMote | undefined> }>();
  const readyCallbacks = new Set<() => void>();

  let cachedTextureUnits = 0;
  let fishTexture: HTMLCanvasElement | null = null;
  let adultAtlasRequested = false;
  let adultAtlas: HTMLCanvasElement | null = null;
  let adultAtlasFailed = false;

  const flankLight = makeLightingLayer(96, 64);
  const sheen = flankLight.createRadialGradient(48, 32, 0, 48, 32, 32);
  sheen.addColorStop(0, '#efffe496');
  sheen.addColorStop(0.42, '#dcf8e266');
  sheen.addColorStop(0.8, '#ccefe51f');
  sheen.addColorStop(1, '#ccefe500');
  flankLight.fillStyle = sheen;
  flankLight.fillRect(0, 0, 96, 64);

  const glowPalettes: Record<GlowColor, GlowPalette> = {
    jade: createGlowPalette('jade', '翡翠', '#227077', '#35c99a', '#6bb9a5', '#98ffe0', '#ecfff1'),
    amber: createGlowPalette('amber', '琥珀', '#ad472e', '#f1a934', '#da6840', '#ffcf70', '#fff4c2'),
    rose: createGlowPalette('rose', '蔷薇', '#934669', '#ed6e99', '#e49c76', '#ffadc1', '#fff0e5'),
    violet: createGlowPalette('violet', '紫晶', '#57488f', '#af78ec', '#7778cf', '#d6abff', '#f8eaff'),
    azure: createGlowPalette('azure', '钴蓝', '#344c9a', '#548fe9', '#4cbccc', '#94dcff', '#e3fbff'),
    pearl: createGlowPalette('pearl', '月白', '#7583aa', '#b4c7cb', '#d0a1b9', '#ffe4cd', '#fffaf3'),
  };

  function shadeFishAtlas(art: CanvasRenderingContext2D, tile = FISH_TILE_SIZE) {
    const strip = makeLightingLayer(1, tile);
    const gradient = strip.createLinearGradient(0, 0, 0, tile);
    gradient.addColorStop(0, '#e2ffc34b');
    gradient.addColorStop(0.4, '#e7ffd737');
    gradient.addColorStop(0.49, '#e6ffe208');
    gradient.addColorStop(0.57, '#23607c31');
    gradient.addColorStop(0.76, '#153b695f');
    gradient.addColorStop(1, '#263d6974');
    strip.fillStyle = gradient;
    strip.fillRect(0, 0, 1, tile);
    art.save();
    art.globalCompositeOperation = 'source-atop';
    for (let row = 0; row < art.canvas.height; row += tile) {
      art.drawImage(strip.canvas, 0, row, art.canvas.width, tile);
    }
    art.restore();
  }

  const fishImage = new Image();
  const pelletImage = new Image();
  pelletImage.src = './assets/fish-food.svg';

  fishImage.addEventListener(
    'load',
    () => {
      const layer = document.createElement('canvas');
      layer.width = fishImage.naturalWidth;
      layer.height = fishImage.naturalHeight;
      const art = layer.getContext('2d')!;
      art.drawImage(fishImage, 0, 0);
      shadeFishAtlas(art);
      fishTexture = layer;
      for (const cb of readyCallbacks) cb();
      readyCallbacks.clear();
    },
    { once: true },
  );
  fishImage.addEventListener(
    'error',
    () => {
      readyCallbacks.clear();
    },
    { once: true },
  );
  fishImage.src = './fish-sprites.svg';

  function requestAdultAtlas() {
    if (adultAtlasRequested) return;
    adultAtlasRequested = true;
    const image = new Image();
    image.onload = () => {
      const tile = FISH_TILE_SIZE * 2;
      const art = makeLightingLayer(8 * tile, 6 * tile);
      art.drawImage(image, 0, 0, art.canvas.width, art.canvas.height);
      shadeFishAtlas(art, tile);
      adultAtlas = art.canvas;
    };
    image.onerror = () => {
      adultAtlasFailed = true;
    };
    image.src = './fish-sprites.svg#large-adults';
  }

  function poseLayerFor(pixelScale: number, highDetail: boolean): CanvasRenderingContext2D {
    const levels = highDetail ? ADULT_POSE_SCALES : POSE_SCALES;
    const scale = levels.find((level) => level >= pixelScale) ?? levels[levels.length - 1];
    const cached = poseLayers.get(scale);
    if (cached) return cached;
    const art = makeLightingLayer(Math.ceil(POSE_BOUNDS.width * scale), Math.ceil(POSE_BOUNDS.height * scale));
    art.scale(art.canvas.width / POSE_BOUNDS.width, art.canvas.height / POSE_BOUNDS.height);
    art.translate(-POSE_BOUNDS.left, -POSE_BOUNDS.top);
    poseLayers.set(scale, art);
    return art;
  }

  function addLuminousMarkings(art: CanvasRenderingContext2D, palette: GlowPalette) {
    art.save();
    art.translate(FISH_TILE_SIZE / 2, FISH_TILE_SIZE / 2);
    art.scale(FISH_TILE_SCALE, FISH_TILE_SCALE);
    art.lineCap = 'round';
    art.beginPath();
    art.moveTo(-17, 1);
    art.bezierCurveTo(-11, 0.4, -5, -2.6, 2, -2.4);
    art.moveTo(5, -2.2);
    art.quadraticCurveTo(8, -2.1, 11, -1.1);
    for (const [width, color] of [
      [5, `${palette.flank}36`],
      [2.6, `${palette.light}9c`],
      [0.85, `${palette.core}db`],
    ] as const) {
      art.lineWidth = width;
      art.strokeStyle = color;
      art.stroke();
    }
    for (const [x, y, r] of [
      [-13, 2, 1],
      [-8, 0.7, 1.25],
      [-2, 0.15, 1.5],
      [4, 0.6, 1.8],
      [9, 1.4, 1.1],
    ] as const) {
      art.drawImage(palette.bloom, x - 2.6 * r, y - 2.6 * r, 5.2 * r, 5.2 * r);
      ellipse(art, x, y, r * 0.65, r * 0.44, palette.core);
    }
    art.translate(FISH_FRAME_SIZE, 0);
    for (const tip of [-7, 5]) {
      art.beginPath();
      art.moveTo(-3, tip * 0.15);
      art.quadraticCurveTo(-10, tip * 0.38, -18, tip);
      art.strokeStyle = `${palette.light}60`;
      art.lineWidth = 3;
      art.stroke();
      art.strokeStyle = `${palette.core}cc`;
      art.lineWidth = 0.9;
      art.stroke();
    }
    art.restore();
  }

  function fishArtwork(
    sprite: number,
    colorVariant = 0,
    palette?: GlowPalette,
    highDetail = false,
  ): FishArtwork | null {
    const tile = highDetail ? FISH_TILE_SIZE * 2 : FISH_TILE_SIZE;
    const texture = highDetail ? adultAtlas : fishTexture;
    if (!texture) return null;
    const column = highDetail ? sprite % 2 : 2 * Math.floor(sprite / 40) + (sprite % 2);
    const row = highDetail ? Math.floor((sprite - 58) / 2) : Math.floor((sprite % 40) / 2);
    const atlasX = column * 4 * tile;
    const atlasY = row * tile;
    if (!colorVariant && !palette) return { texture, x: atlasX, y: atlasY, tile };

    const key = [sprite, colorVariant, palette?.name || '', tile].join('/');
    let artwork = fishColorTextures.get(key);
    if (artwork) {
      fishColorTextures.delete(key);
    } else {
      const width = 4 * tile;
      const art = makeLightingLayer(width, tile);
      art.drawImage(texture, atlasX, atlasY, width, tile, 0, 0, width, tile);
      art.globalCompositeOperation = 'source-atop';
      const tint = FISH_COLOR_TINTS[colorVariant];
      if (tint) {
        art.fillStyle = tint;
        art.fillRect(0, 0, width, tile);
      }
      if (palette) {
        const pigment = art.createLinearGradient(0, tile * 0.36, 0, tile * 0.65);
        pigment.addColorStop(0, palette.back);
        pigment.addColorStop(0.52, palette.flank);
        pigment.addColorStop(1, palette.fin);
        art.globalCompositeOperation = 'color';
        art.fillStyle = pigment;
        art.fillRect(0, 0, tile, tile);
        art.fillStyle = palette.fin;
        art.fillRect(tile, 0, width - tile, tile);
        art.globalCompositeOperation = 'destination-in';
        art.drawImage(texture, atlasX, atlasY, width, tile, 0, 0, width, tile);
        art.globalCompositeOperation = 'source-atop';
        art.scale(tile / FISH_TILE_SIZE, tile / FISH_TILE_SIZE);
        addLuminousMarkings(art, palette);
      }
      artwork = { texture: art.canvas, x: 0, y: 0, tile };
      cachedTextureUnits += (tile / FISH_TILE_SIZE) ** 2;
      while (cachedTextureUnits > MAX_CACHED_COLOR_TEXTURES) {
        const oldest = fishColorTextures.keys().next().value;
        if (!oldest) break;
        const entry = fishColorTextures.get(oldest)!;
        cachedTextureUnits -= (entry.tile / FISH_TILE_SIZE) ** 2;
        onTextureRelease?.(entry.texture);
        fishColorTextures.delete(oldest);
      }
    }
    fishColorTextures.set(key, artwork);
    return artwork;
  }

  function drawFishTile(
    context: RenderTargetLike,
    artwork: FishArtwork,
    layer: number,
    left = -FISH_TILE_CENTER,
    top = -FISH_TILE_CENTER,
    right = FISH_TILE_CENTER,
    bottom = FISH_TILE_CENTER,
  ) {
    const width = right - left;
    const height = bottom - top;
    const scale = artwork.tile / FISH_FRAME_SIZE;
    const sourceX = layer * artwork.tile + (left + FISH_TILE_CENTER) * scale;
    const sourceY = (top + FISH_TILE_CENTER) * scale;
    const sourceWidth = width * scale;
    const sourceHeight = height * scale;
    context.drawImage(
      artwork.texture,
      artwork.x + sourceX,
      artwork.y + sourceY,
      sourceWidth,
      sourceHeight,
      left,
      top,
      width,
      height,
    );
  }

  function fishSpinePoint(x: number, pose: { phase: number; strength: number; tailRoot: number }) {
    const progress = clamp((FISH_HEAD_START - x) / (FISH_HEAD_START - pose.tailRoot), 0, 1);
    const wave = pose.phase - 2.05 * progress;
    const flex = pose.strength * progress ** 1.85;
    return { x: x + 0.24 * flex * Math.cos(wave + 0.42), y: flex * Math.sin(wave) };
  }

  function drawFishBody(
    context: RenderTargetLike,
    artwork: FishArtwork,
    pose: { phase: number; strength: number; tailRoot: number },
  ) {
    const overlap = 0.31;
    let left: number = FISH_BODY_EDGES[0];
    let start = fishSpinePoint(left, pose);
    for (let index = 1; index < FISH_BODY_EDGES.length; index++) {
      const right = FISH_BODY_EDGES[index];
      const end = fishSpinePoint(right, pose);
      const stretch = (end.x - start.x) / (right - left);
      const shear = (end.y - start.y) / (right - left);
      context.save();
      context.transform(stretch, shear, 0, 1, start.x - left * stretch, start.y - left * shear);
      drawFishTile(context, artwork, FISH_LAYERS.body, left - overlap, -25, right + overlap, 26);
      context.restore();
      left = right;
      start = end;
    }
    drawFishTile(context, artwork, FISH_LAYERS.body, FISH_HEAD_START - overlap, -25, 34, 26);
  }

  function drawBodyFin(
    context: RenderTargetLike,
    artwork: FishArtwork,
    pose: { phase: number; strength: number; tailRoot: number },
    dorsal: boolean,
  ) {
    const hingeX = dorsal ? -7 : -5;
    const hingeY = dorsal ? -5 : 5;
    const hinge = fishSpinePoint(hingeX, pose);
    const pulse = pose.phase * (dorsal ? 0.88 : 0.97) - (dorsal ? 0.62 : 1.81);
    const opening = Math.sin(pulse);
    context.save();
    context.translate(hinge.x, hinge.y + hingeY);
    context.rotate(Math.sin(pulse - 0.46) * (dorsal ? 0.075 : 0.069));
    context.scale(1 + 0.038 * opening, 1 + 0.14 * opening);
    context.translate(-hingeX, -hingeY);
    drawFishTile(
      context,
      artwork,
      FISH_LAYERS.fins,
      -32,
      dorsal ? -FISH_TILE_CENTER : 0,
      25,
      dorsal ? 0 : FISH_TILE_CENTER,
    );
    context.restore();
  }

  function drawPectoral(
    context: RenderTargetLike,
    artwork: FishArtwork,
    pose: { phase: number; strength: number; tailRoot: number } | null,
  ) {
    const hinge = pose ? fishSpinePoint(7, pose) : { x: 7, y: 0 };
    context.save();
    context.translate(hinge.x, hinge.y + 1.35);
    if (pose) {
      const paddle = pose.phase * 1.61 + 0.77;
      context.rotate(0.38 * Math.sin(paddle) - 0.08);
      context.scale(0.88 + 0.15 * Math.cos(paddle), 0.8 + 0.23 * Math.cos(paddle - 0.44));
    }
    drawFishTile(context, artwork, FISH_LAYERS.pectoral, -20, -4, 4, 14);
    context.restore();
  }

  function drawFishPose(
    context: RenderTargetLike,
    artwork: FishArtwork,
    species: SpeciesProfile,
    pose: { phase: number; strength: number; tailRoot: number } | null,
    beat: number,
  ) {
    context.save();
    if (pose) {
      const hinge = fishSpinePoint(species.tailRoot, pose);
      const front = fishSpinePoint(species.tailRoot + 2, pose);
      context.translate(hinge.x, hinge.y);
      context.rotate(Math.atan2(front.y - hinge.y, front.x - hinge.x) + beat * species.tailSwing);
    } else {
      context.translate(species.tailRoot, 0);
    }
    context.scale(1 - beat ** 2 * 0.16, 1 + beat ** 2 * 0.055);
    drawFishTile(context, artwork, FISH_LAYERS.tail);
    context.restore();
    if (pose) {
      drawBodyFin(context, artwork, pose, true);
      drawBodyFin(context, artwork, pose, false);
      drawFishBody(context, artwork, pose);
    } else {
      drawFishTile(context, artwork, FISH_LAYERS.fins);
      drawFishTile(context, artwork, FISH_LAYERS.body);
    }
    drawPectoral(context, artwork, pose);
  }

  function paintFish(
    context: CanvasRenderingContext2D,
    species: SpeciesProfile,
    variant: number,
    colorVariant = 0,
    phase: number | null = null,
    effort = 1,
    reflection: FishReflection | null = null,
    palette?: GlowPalette,
    emission = 0.8,
    pixelScale = 1,
    largeAdult = false,
  ) {
    if (largeAdult) requestAdultAtlas();
    if (!fishTexture || (largeAdult && !adultAtlas && !adultAtlasFailed)) return;
    const beat = phase === null ? 0 : Math.sin(phase - 2.45);
    if (palette) {
      context.save();
      context.globalCompositeOperation = 'screen';
      context.globalAlpha *= emission;
      context.drawImage(palette.bloom, -34, -17, 70, 34);
      context.drawImage(palette.bloom, species.tailRoot - 24, -14 + 2 * beat, 36, 28);
      context.restore();
    }
    const sprite = species.id === 'guppy' && variant % 2 === 1 ? 1 : species.sprite;
    const highDetail = largeAdult && adultAtlas !== null;
    const artwork = fishArtwork(sprite, colorVariant, palette, highDetail);
    if (!artwork) return;
    const pose = phase === null ? null : { phase, strength: species.flex * effort, tailRoot: species.tailRoot };
    if (pose && reflection) {
      const { left, top, width, height } = POSE_BOUNDS;
      const poseArt = poseLayerFor(highDetail ? Math.max(FISH_TILE_SCALE, pixelScale) : pixelScale, highDetail);
      poseArt.clearRect(left, top, width, height);
      drawFishPose(poseArt, artwork, species, pose, beat);
      poseArt.save();
      poseArt.globalCompositeOperation = 'source-atop';
      poseArt.globalAlpha = clamp(reflection.strength, 0, 1);
      poseArt.drawImage(flankLight.canvas, reflection.center - 48, -21, 96, 32);
      poseArt.restore();
      context.drawImage(poseArt.canvas, left, top, width, height);
      return;
    }
    drawFishPose(context, artwork, species, pose, beat);
  }

  function effectTile(name: string, paint: (art: CanvasRenderingContext2D) => void): HTMLCanvasElement {
    if (!effectTiles.has(name)) {
      const art = makeLightingLayer(64, 64);
      paint(art);
      effectTiles.set(name, art.canvas);
    }
    return effectTiles.get(name)!;
  }

  function drawGlowWake(
    context: RenderTargetLike,
    fish: SwimmerState,
    species: SpeciesProfile,
    size: number,
    time: number,
    palette: GlowPalette,
    isGpu = false,
    glowBoost = 1,
  ) {
    const interval = 0.4 + (fish.id % 7) * 0.022;
    const step = Math.floor(time / interval + fish.id * 0.618);
    let trail = glowTrails.get(fish);
    if (!trail) {
      trail = { step: -1, motes: Array(6) };
      glowTrails.set(fish, trail);
    }
    if (step !== trail.step) {
      trail.step = step;
      const phase = step * 2.39996 + fish.id;
      const distance = (species.tailRoot - 8) * size;
      trail.motes[step % 6] = {
        x: fish.x + distance * fish.facing * Math.cos(fish.pitch),
        y: fish.y + distance * Math.abs(fish.facing) * Math.sin(fish.pitch) + Math.sin(phase) * 3 * size,
        dx: -fish.facing * (4 + 3 * Math.cos(phase)),
        rise: 4.5 + 3 * Math.sin(phase),
        phase,
        start: time,
        life: 1.45 + 0.38 * Math.cos(phase * 1.27),
        radius: size * (1.2 + 0.38 * Math.sin(phase)),
        kind: step % 7,
      };
    }
    context.save();
    if (!isGpu) (context as CanvasRenderingContext2D).lineWidth = 0.72 * size;
    for (const mote of trail.motes) {
      if (!mote) continue;
      const age = time - mote.start;
      if (age < 0 || age >= mote.life) continue;
      const t = age / mote.life;
      const x = mote.x + mote.dx * age + Math.sin(mote.phase + age * 2) * age * 1.7;
      const y = mote.y - mote.rise * age;
      const r = mote.radius;
      context.globalAlpha = Math.min(1, Math.sin(t * Math.PI) ** 1.2 * 0.88 * glowBoost);
      context.drawImage(palette.bloom, x - r * 3.6, y - r * 3.6, r * 7.2, r * 7.2);
      if (isGpu) {
        if (mote.kind === 0) {
          const ray = r * (1.5 + 2.6 * Math.sin(t * Math.PI) ** 4);
          const star = effectTile(`glow-star-${palette.name}`, (art) => {
            shape(art, palette.core, (p) => {
              p.moveTo(32, 4);
              p.quadraticCurveTo(32, 32, 55, 32);
              p.quadraticCurveTo(32, 32, 32, 60);
              p.quadraticCurveTo(32, 32, 9, 32);
              p.quadraticCurveTo(32, 32, 32, 4);
            });
          });
          const half = ray * (32 / 28);
          context.drawImage(star, x - half, y - half, half * 2, half * 2);
        } else if (mote.kind === 3 || mote.kind === 5) {
          const arcR = r * (1 + 0.5 * t);
          const arc = effectTile(`glow-arc-${palette.name}`, (art) => {
            art.strokeStyle = palette.light;
            art.lineWidth = 4;
            art.lineCap = 'round';
            art.beginPath();
            art.arc(32, 32, 22, -0.9 * Math.PI, 0.68 * Math.PI);
            art.stroke();
          });
          const half = arcR * (32 / 22);
          context.drawImage(arc, x - half, y - half, half * 2, half * 2);
        } else {
          const dot = effectTile(`glow-dot-${palette.name}`, (art) => ellipse(art, 32, 32, 24, 20, palette.core));
          context.drawImage(dot, x - r, y - r, r * 2, r * 2);
        }
        continue;
      }
      const ctx2d = context as CanvasRenderingContext2D;
      if (mote.kind === 0) {
        const ray = r * (1.5 + 2.6 * Math.sin(t * Math.PI) ** 4);
        shape(ctx2d, palette.core, (p) => {
          p.moveTo(x, y - ray);
          p.quadraticCurveTo(x, y, x + ray * 0.82, y);
          p.quadraticCurveTo(x, y, x, y + ray);
          p.quadraticCurveTo(x, y, x - ray * 0.82, y);
          p.quadraticCurveTo(x, y, x, y - ray);
        });
      } else if (mote.kind === 3 || mote.kind === 5) {
        ctx2d.strokeStyle = palette.light;
        ctx2d.beginPath();
        ctx2d.arc(x, y, r * (1 + 0.5 * t), -0.9 * Math.PI, 0.68 * Math.PI);
        ctx2d.stroke();
      } else {
        ellipse(ctx2d, x, y, r * 0.73, r * 0.6, palette.core);
      }
    }
    context.restore();
  }

  function drawSwimmingFish2D(
    context: CanvasRenderingContext2D,
    fish: SwimmerState,
    species: SpeciesProfile,
    reflection: FishReflection | null,
    canvasScale: number,
    time = 0,
    reducedMotion = false,
    glowBoost = 1,
  ) {
    const facing = fish.facing < 0 ? -1 : 1;
    const size = fishScale(fish) * species.size;
    const palette = fish.glowColor ? glowPalettes[fish.glowColor] : undefined;
    let emission = 0.82 * glowBoost;
    if (palette && !reducedMotion) {
      drawGlowWake(context, fish, species, size, time, palette, false, glowBoost);
      emission += 0.1 * Math.sin(time * 1.1 + fish.id) + 0.04 * Math.sin(time * 0.67 + fish.id * 1.8);
    }
    context.save();
    context.translate(fish.x, fish.y);
    context.rotate(fish.pitch * facing);
    context.scale(Math.max(0.13, Math.abs(fish.facing)) * size * facing, size);
    paintFish(
      context,
      species,
      fish.id,
      fish.colorVariant ?? 0,
      fish.tail,
      fish.swimEffort,
      reflection,
      palette,
      emission,
      canvasScale * size,
      Boolean(species.large && fish.adult),
    );
    context.restore();
  }

  function drawPellets(context: RenderTargetLike, food: ReadonlyArray<FoodPellet>) {
    if (!pelletImage.complete || !pelletImage.naturalWidth) return;
    for (const pellet of food) {
      context.drawImage(pelletImage, pellet.x - 5, pellet.y - 4, 10, 8);
    }
  }

  function drawFishIcon(
    canvas: HTMLCanvasElement,
    species: SpeciesProfile,
    variant = 2,
    colorVariant = 0,
    glowColor?: GlowColor,
  ) {
    const render = () => {
      const art = canvas.getContext('2d');
      if (!art) return;
      art.resetTransform();
      art.clearRect(0, 0, canvas.width, canvas.height);
      art.translate(65, 43);
      art.scale(1.13, 1.05);
      paintFish(art, species, variant, colorVariant, null, 1, null, glowColor ? glowPalettes[glowColor] : undefined);
    };
    if (fishTexture) render();
    else readyCallbacks.add(render);
  }

  return {
    glowPalettes,
    effectTile,
    get isReady() {
      return fishTexture !== null;
    },
    get hasAdultAtlas() {
      return adultAtlas !== null;
    },
    requestAdultAtlas,
    fishArtwork,
    drawFishPose,
    drawGlowWake,
    drawSwimmingFish2D,
    drawPellets,
    drawFishIcon,
  };
}

export type FishAtlasManager = ReturnType<typeof createFishAtlasManager>;

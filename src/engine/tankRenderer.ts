import { stepsPerSecond } from '@/domain/economy';
import { TANK_BED, TANK_HEIGHT, TANK_WIDTH } from '@/domain/saveValidator';
import { SPECIES_BY_ID } from '@/domain/speciesData';
import type { GameState, LightingPreset, SpeciesProfile, SwimmerState } from '@/domain/types';
import { createAquascape, type FeedSplash, type WaterRay } from './aquascape';
import { ellipse, LIGHTING_THEMES, makeLightingLayer, type RenderTargetLike } from './canvasUtils';
import { FISH_TILE_CENTER, type FishAtlasManager } from './fishAtlas';
import { clamp, fishScale } from './tankMotion';
import { createWebGL2Renderer, type WebGLTankRenderer } from './webgl2Renderer';

export function createFreshwaterRenderer(atlas: FishAtlasManager) {
  let tankGpu: WebGLTankRenderer | null = null;
  let gpuAttempted = false;
  let boundCanvas: HTMLCanvasElement | null = null;
  let ctx2d: CanvasRenderingContext2D | null = null;
  let lastShadowSample = -1;
  let lastShadowPlants: HTMLCanvasElement | null = null;
  const splashes: FeedSplash[] = [];

  function drawGpuRipple(
    gpu: RenderTargetLike,
    x: number,
    y: number,
    size: number,
    progress: number,
    opacity: number,
  ) {
    const tile = atlas.effectTile('ripple', (art) => {
      art.strokeStyle = '#d2fff0';
      art.lineWidth = 2.2;
      art.beginPath();
      art.arc(32, 32, 29, 0, Math.PI * 2);
      art.stroke();
    });
    const radius = size * (1.02 + 3.5 * progress) + 3 * progress;
    gpu.globalAlpha = opacity * (1 - progress) ** 1.52;
    gpu.drawImage(tile, x - radius, y - radius * 0.23, radius * 2, radius * 0.46);
    gpu.globalAlpha = 1;
  }

  const env = createAquascape({
    drawGpuRipple,
    onPlantsLoaded({ prevScenery, prevHardscape, prevForeground }) {
      tankGpu?.release(prevScenery);
      tankGpu?.release(prevHardscape);
      tankGpu?.release(prevForeground);
      lastShadowPlants = null;
    },
  });

  const shadow = makeLightingLayer(TANK_WIDTH / 2, (TANK_HEIGHT - env.groundShadowTop) / 2);

  function updateProjectedShadows(
    slope: number,
    time: number,
    rays: ReadonlyArray<WaterRay>,
    fishList: ReadonlyArray<SwimmerState>,
  ) {
    shadow.resetTransform();
    shadow.clearRect(0, 0, shadow.canvas.width, shadow.canvas.height);
    shadow.scale(0.5, 0.5);
    shadow.translate(0, -env.groundShadowTop);
    shadow.save();
    shadow.clip(env.sandOutline);
    shadow.save();
    shadow.globalAlpha = 0.34;
    shadow.transform(1, 0, -slope, 0.09, slope * TANK_BED, 578 - 0.09 * TANK_BED);
    env.drawPlantFan(shadow, time, env.fernPlants, 0, rays, true);
    env.drawPlantFan(shadow, time, env.bucePlants, 0, rays, true);
    shadow.restore();
    shadow.globalCompositeOperation = 'source-in';
    shadow.fillStyle = '#142d42';
    shadow.fillRect(0, env.groundShadowTop, TANK_WIDTH, TANK_HEIGHT - env.groundShadowTop);
    shadow.globalCompositeOperation = 'source-over';
    for (const fish of fishList) {
      const altitude = Math.max(0, TANK_BED - fish.y);
      const proximity = clamp(1 - altitude / 183, 0, 1);
      if (proximity === 0) continue;
      const size = fishScale(fish) * SPECIES_BY_ID.get(fish.species)!.size;
      const width = (50 + altitude * 0.23) * size * Math.max(0.28, Math.abs(fish.facing));
      const depth = 11 + altitude * 0.12;
      const x = fish.x + slope * altitude;
      shadow.globalAlpha = proximity ** 1.55 * 0.56;
      shadow.drawImage(env.fishShadow.canvas, x - width / 2, 576 - depth / 2, width, depth);
    }
    shadow.restore();
  }

  function addFeedSplash(x: number, y: number, tick: number) {
    splashes.push({ x: clamp(x, 24, TANK_WIDTH - 24), y: clamp(y, 16, TANK_BED - 8), bornTime: tick / stepsPerSecond });
    if (splashes.length > 8) splashes.shift();
  }

  function drawSplashes(target: RenderTargetLike, time: number, transmission: number, isGpu: boolean) {
    for (let i = splashes.length - 1; i >= 0; i--) {
      const sp = splashes[i];
      const age = time - sp.bornTime;
      if (age < 0 || age > 0.95) {
        if (age > 0.95) splashes.splice(i, 1);
        continue;
      }
      const p = age / 0.95;
      const surfaceY = env.waterSurfaceY(sp.x, time);
      if (sp.y < 140) {
        if (isGpu) drawGpuRipple(target, sp.x, surfaceY, 5.2, p, 0.72 * transmission);
        else env.drawBubbleRipple2D(target as CanvasRenderingContext2D, sp.x, surfaceY, 5.2, p, 0.72 * transmission);
      }
      // Subtle underwater expanding ring + micro bubbles at drop point
      const ringRadius = 8 + 34 * p ** 0.65;
      if (isGpu) {
        const tile = atlas.effectTile('feed-ring', (art) => {
          art.strokeStyle = '#dcfff3';
          art.lineWidth = 2;
          art.beginPath();
          art.arc(32, 32, 27, 0, Math.PI * 2);
          art.stroke();
        });
        target.globalAlpha = (1 - p) ** 1.6 * 0.42 * transmission;
        target.drawImage(tile, sp.x - ringRadius, sp.y - ringRadius * 0.68, ringRadius * 2, ringRadius * 1.36);
        target.globalAlpha = 1;
      } else {
        const ctx = target as CanvasRenderingContext2D;
        ctx.save();
        ctx.globalAlpha = (1 - p) ** 1.6 * 0.42 * transmission;
        ctx.strokeStyle = '#dcfff3';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(sp.x, sp.y, ringRadius, ringRadius * 0.68, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawGpuTank(
    w: number,
    h: number,
    game: GameState,
    lighting: LightingPreset,
    reducedMotion: boolean,
  ): boolean {
    if (!tankGpu) return false;
    const gpu = tankGpu;
    const theme = LIGHTING_THEMES[lighting];
    const time = game.tick / stepsPerSecond;
    const transmission = 0.14 + 0.86 * (game.water / 100) ** 1.65;
    const lightTime = reducedMotion ? time * 0.12 : time;
    const plantTime = reducedMotion ? 0 : time;
    const slope = 0.32 + 0.045 * Math.sin(lightTime * 0.17);

    if (!gpu.begin(w, h, lightTime, transmission, slope, theme)) return false;
    const rays = env.waterRays(time);

    gpu.landscape(env.scenery, 1, 0, TANK_HEIGHT);

    // Volumetric soft Tyndall light beams in upper water column
    gpu.setBlend('screen');
    env.drawLightRays(gpu, rays, transmission * theme.rayBoost, 0.34);
    gpu.setBlend('normal');

    for (const stem of env.movingRotala) {
      const light = env.waterLightAt(stem.x + stem.lean, stem.y - stem.height * 0.67, rays);
      gpu.globalAlpha = 0.69 + 0.09 * transmission + 0.21 * light * transmission;
      env.drawRotala(gpu, stem, plantTime, false, true);
    }
    for (const stem of env.movingRotala) {
      const light = env.waterLightAt(stem.x + stem.lean, stem.y - stem.height * 0.67, rays);
      gpu.globalAlpha = 0.69 + 0.09 * transmission + 0.21 * light * transmission;
      env.drawRotala(gpu, stem, plantTime, true, false);
    }
    gpu.globalAlpha = 1;
    gpu.landscape(env.hardscape, 2, env.woodLayerTop, TANK_HEIGHT - env.woodLayerTop);
    env.drawAttachedPlants(gpu, plantTime, transmission, rays);
    gpu.globalAlpha = 1;
    gpu.landscape(env.foreground, 3, env.foregroundTop, TANK_HEIGHT - env.foregroundTop);

    const mote = atlas.effectTile('particle', (art) => ellipse(art, 32, 32, 28, 21, '#b4f0d9'));
    const bokehMote = atlas.effectTile('bokeh', (art) => {
      const g = art.createRadialGradient(32, 32, 2, 32, 32, 30);
      g.addColorStop(0, '#e8fff7a8');
      g.addColorStop(0.55, '#aef5e342');
      g.addColorStop(1, '#aef5e300');
      art.fillStyle = g;
      art.fillRect(0, 0, 64, 64);
    });

    for (const p of env.particles) {
      const x = (p.x + time * p.speed + Math.sin(time * 0.33 + p.phase) * 11 + TANK_WIDTH) % TANK_WIDTH;
      const y = p.y + Math.cos(time * 0.42 + p.phase) * (4 + p.speed);
      const baseAlpha = p.bokeh ? 0.08 + 0.1 * transmission : 0.13 + 0.17 * transmission;
      gpu.globalAlpha = baseAlpha * (0.64 + 0.36 * Math.sin(p.phase + time * 0.68));
      const tex = p.bokeh ? bokehMote : mote;
      gpu.drawImage(tex, x - p.radius, y - p.radius, 2 * p.radius, 2 * p.radius);
    }

    const shadowSample = Math.floor(game.tick / 3);
    const updateMask = shadowSample !== lastShadowSample || lastShadowPlants !== env.scenery;
    if (updateMask) {
      updateProjectedShadows(slope, reducedMotion ? 0 : (shadowSample * 3) / stepsPerSecond, rays, game.fish);
      lastShadowSample = shadowSample;
      lastShadowPlants = env.scenery;
    }
    gpu.globalAlpha = transmission;
    gpu.shadow(shadow.canvas, env.groundShadowTop, updateMask);
    gpu.globalAlpha = 1;

    env.drawBubbles(gpu, time, transmission, rays, false, true);

    for (const fish of game.fish) {
      if (fish.surfaceRipple) {
        const age = game.tick - fish.surfaceRipple.tick;
        if (age < 48) {
          drawGpuRipple(
            gpu,
            fish.surfaceRipple.x,
            env.waterSurfaceY(fish.surfaceRipple.x, time),
            3.2,
            age / 48,
            transmission,
          );
        }
      }
      if (fish.sandPuff) {
        const age = (game.tick - fish.sandPuff.tick) / 48;
        if (age < 1) {
          gpu.globalAlpha = (1 - age) * transmission * 0.42;
          for (let i = 0; i < 5; i++) {
            gpu.drawImage(
              mote,
              fish.sandPuff.x + Math.cos(i * 2.4 + fish.id) * (3 + 11 * age),
              fish.sandPuff.y - (3 + i) * age * 2,
              2.2,
              1.5,
            );
          }
          gpu.globalAlpha = 1;
        }
      }
    }

    if (atlas.isReady) {
      gpu.setBlend('screen');
      for (const fish of game.fish) {
        const palette = fish.glowColor ? atlas.glowPalettes[fish.glowColor] : undefined;
        if (!palette) continue;
        const species = SPECIES_BY_ID.get(fish.species)!;
        const size = fishScale(fish) * species.size;
        if (!reducedMotion) atlas.drawGlowWake(gpu, fish, species, size, time, palette, true, theme.glowBoost);
        gpu.save();
        const facing = fish.facing < 0 ? -1 : 1;
        gpu.translate(fish.x, fish.y);
        gpu.rotate(fish.pitch * facing);
        gpu.scale(Math.max(0.13, Math.abs(fish.facing)) * size * facing, size);
        gpu.globalAlpha = Math.min(1, 0.85 * theme.glowBoost);
        gpu.drawImage(palette.bloom, -38, -18, 74, 36);
        gpu.restore();
      }
      gpu.setBlend('normal');
      for (const fish of game.fish) {
        const species = SPECIES_BY_ID.get(fish.species)!;
        if (species.large && fish.adult) atlas.requestAdultAtlas();
        const size = fishScale(fish) * species.size;
        const palette = fish.glowColor ? atlas.glowPalettes[fish.glowColor] : undefined;
        const sprite = species.id === 'guppy' && fish.id % 2 ? 1 : species.sprite;
        const artwork = atlas.fishArtwork(
          sprite,
          fish.colorVariant ?? 0,
          palette,
          Boolean(species.large && fish.adult && atlas.hasAdultAtlas),
        );
        if (!artwork) continue;
        gpu.save();
        const facing = fish.facing < 0 ? -1 : 1;
        gpu.translate(fish.x, fish.y);
        gpu.rotate(fish.pitch * facing);
        gpu.scale(Math.max(0.13, Math.abs(fish.facing)) * size * facing, size);
        gpu.highlight = 0.92;
        atlas.drawFishPose(
          gpu,
          artwork,
          species,
          { phase: fish.tail, strength: species.flex * fish.swimEffort, tailRoot: species.tailRoot },
          Math.sin(fish.tail - 2.45),
        );
        gpu.restore();
      }
    }

    env.drawBubbles(gpu, time, transmission, rays, true, true);
    drawSplashes(gpu, time, transmission, true);
    atlas.drawPellets(gpu, game.food);

    const murk = (100 - game.water) / 100;
    if (murk > 0) {
      const tint = atlas.effectTile('water', (art) => {
        art.fillStyle = '#646c42';
        art.fillRect(0, 0, 64, 64);
      });
      gpu.globalAlpha = murk * 0.76;
      gpu.drawImage(tint, 0, 0, TANK_WIDTH, TANK_HEIGHT);
    }
    const dirt = (100 - game.clean) / 100;
    if (dirt > 0) {
      const stain = atlas.effectTile('stain', (art) => {
        const gradient = art.createRadialGradient(32, 32, 3, 32, 32, 32);
        gradient.addColorStop(0, '#3f4523ed');
        gradient.addColorStop(0.44, '#73723f76');
        gradient.addColorStop(1, '#73723f00');
        art.fillStyle = gradient;
        art.fillRect(0, 0, 64, 64);
      });
      gpu.globalAlpha = dirt * 0.92;
      for (const { x, y, radius } of env.stains.slice(0, Math.ceil(env.stains.length * dirt))) {
        gpu.drawImage(stain, x - radius, y - radius * 0.61, radius * 2, radius * 1.22);
      }
    }
    gpu.globalAlpha = 1;
    gpu.flush();
    return true;
  }

  function drawCanvas2DTank(
    ctx: CanvasRenderingContext2D,
    canvas: HTMLCanvasElement,
    pixelWidth: number,
    pixelHeight: number,
    game: GameState,
    lighting: LightingPreset,
    reducedMotion: boolean,
  ) {
    const theme = LIGHTING_THEMES[lighting];
    ctx.setTransform(canvas.width / TANK_WIDTH, 0, 0, canvas.height / TANK_HEIGHT, 0, 0);
    ctx.drawImage(env.scenery, 0, 0, TANK_WIDTH, TANK_HEIGHT);
    const time = game.tick / stepsPerSecond;
    const plantTime = reducedMotion ? 0 : time;
    const transmission = 0.14 + 0.86 * (game.water / 100) ** 1.65;
    const rays = env.waterRays(time);
    env.drawWaterLighting2D(ctx, time, transmission * theme.rayBoost, rays);
    ctx.save();
    ctx.lineCap = 'round';
    for (const stem of env.movingRotala) {
      const light = env.waterLightAt(stem.x + stem.lean, stem.y - stem.height * 0.67, rays);
      ctx.globalAlpha = 0.69 + 0.09 * transmission + 0.21 * light * transmission;
      env.drawRotala(ctx, stem, plantTime);
    }
    ctx.restore();
    ctx.drawImage(env.hardscape, 0, env.woodLayerTop, TANK_WIDTH, TANK_HEIGHT - env.woodLayerTop);
    env.drawAttachedPlants(ctx, plantTime, transmission, rays);
    ctx.drawImage(env.foreground, 0, env.foregroundTop, TANK_WIDTH, TANK_HEIGHT - env.foregroundTop);
    env.drawSandLighting2D(ctx, time, transmission * theme.rayBoost);
    env.drawGroundShadows2D(ctx, game.tick, game.fish, transmission, rays);
    env.drawWaterParticles2D(ctx, time, transmission);
    env.drawBubbles(ctx, time, transmission, rays, false, false);

    const canvasScale = Math.max(pixelWidth / TANK_WIDTH, pixelHeight / TANK_HEIGHT);
    for (const fish of game.fish) {
      const species = SPECIES_BY_ID.get(fish.species)!;
      const facing = fish.facing < 0 ? -1 : 1;
      const light = env.waterLightAt(fish.x, fish.y, rays);
      const phase = time * 1.19 + fish.x * 0.051 + fish.y * 0.126;
      const drift = 29 * Math.sin(phase) + 9 * Math.sin(time * 0.92 - fish.x * 0.034);
      const reflection = {
        center: drift * facing,
        strength: transmission * (0.22 + 0.63 * light + (1 - fish.y / TANK_HEIGHT) * 0.11),
      };
      ctx.save();
      if (fish.surfaceRipple) {
        const { x, tick } = fish.surfaceRipple;
        const age = game.tick - tick;
        if (age < 48) {
          env.drawBubbleRipple2D(
            ctx,
            x,
            env.waterSurfaceY(x, tick / stepsPerSecond),
            3.2,
            age / 48,
            0.76 * transmission,
          );
        }
      }
      if (fish.sandPuff) {
        const { x, y, tick } = fish.sandPuff;
        const age = game.tick - tick;
        if (age < 48) {
          const fade = age / 48;
          ctx.globalAlpha = (1 - fade) * transmission * 0.4;
          for (let mote = 0; mote < 5; mote++) {
            const p = mote * 2.4 + fish.id;
            ellipse(
              ctx,
              x + Math.cos(p) * (3 + 11 * fade),
              y - (3 + mote) * fade * 2,
              0.9 + 0.5 * Math.sin(p),
              0.7,
              '#d7c695',
            );
          }
        }
      }
      ctx.globalAlpha = 1;
      atlas.drawSwimmingFish2D(ctx, fish, species, reflection, canvasScale, time, reducedMotion, theme.glowBoost);
      ctx.restore();
    }

    env.drawBubbles(ctx, time, transmission, rays, true, false);
    drawSplashes(ctx, time, transmission, false);
    atlas.drawPellets(ctx, game.food);

    if (theme.canvasOverlayAlpha > 0) {
      ctx.save();
      ctx.globalCompositeOperation = lighting === 'moonlight' ? 'multiply' : 'soft-light';
      ctx.globalAlpha = theme.canvasOverlayAlpha;
      ctx.fillStyle = theme.canvasOverlay;
      ctx.fillRect(0, 0, TANK_WIDTH, TANK_HEIGHT);
      ctx.restore();
    }

    const murk = (100 - game.water) / 100;
    if (murk > 0) {
      ctx.globalAlpha = murk * 0.76;
      ctx.fillStyle = '#646c42';
      ctx.fillRect(0, 0, TANK_WIDTH, TANK_HEIGHT);
    }
    const dirt = (100 - game.clean) / 100;
    const visibleStains = Math.ceil(env.stains.length * dirt);
    if (visibleStains > 0) {
      ctx.globalAlpha = dirt * 0.92;
      for (let index = 0; index < visibleStains; index++) {
        const { x, y, radius } = env.stains[index];
        const stain = ctx.createRadialGradient(x, y, radius * 0.09, x, y, radius);
        stain.addColorStop(0, '#3f4523ed');
        stain.addColorStop(0.44, '#73723f76');
        stain.addColorStop(1, '#73723f00');
        ellipse(ctx, x, y, radius, radius * 0.61, stain, 0.38);
      }
    }
    ctx.globalAlpha = 1;
  }

  function attach(canvas: HTMLCanvasElement) {
    if (boundCanvas === canvas) return;
    boundCanvas = canvas;
    ctx2d = canvas.getContext('2d');
    gpuAttempted = false;
    tankGpu = null;
    lastShadowSample = -1;
    lastShadowPlants = null;
  }

  function render(
    canvas: HTMLCanvasElement,
    cssWidth: number,
    cssHeight: number,
    game: GameState,
    lighting: LightingPreset,
    reducedMotion: boolean,
  ) {
    if (boundCanvas !== canvas) attach(canvas);
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(cssWidth * ratio));
    const pixelHeight = Math.max(1, Math.round(cssHeight * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    if (!gpuAttempted) {
      gpuAttempted = true;
      try {
        tankGpu = createWebGL2Renderer(canvas);
      } catch (error) {
        console.warn('Freshwater Canvas fallback', error);
      }
    }
    if (tankGpu) {
      try {
        if (drawGpuTank(pixelWidth, pixelHeight, game, lighting, reducedMotion)) return;
      } catch (error) {
        tankGpu.fail(error);
      }
    }
    if (ctx2d) {
      drawCanvas2DTank(ctx2d, canvas, pixelWidth, pixelHeight, game, lighting, reducedMotion);
    }
  }

  function invalidateShadows() {
    lastShadowSample = -1;
    lastShadowPlants = null;
  }

  function releaseTexture(texture: HTMLCanvasElement) {
    tankGpu?.release(texture);
  }

  return {
    attach,
    render,
    addFeedSplash,
    invalidateShadows,
    releaseTexture,
  };
}

export function findSwimmerAtPoint(
  swimmers: ReadonlyArray<SwimmerState>,
  profiles: ReadonlyMap<string, SpeciesProfile>,
  x: number,
  y: number,
): SpeciesProfile | null {
  for (let index = swimmers.length - 1; index >= 0; index--) {
    const fish = swimmers[index];
    const species = profiles.get(fish.species);
    if (!species) continue;
    const size = fishScale(fish) * species.size;
    const angle = fish.pitch * (fish.facing < 0 ? -1 : 1);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const dx = x - fish.x;
    const dy = y - fish.y;
    const localX = dx * cos + dy * sin;
    const localY = -dx * sin + dy * cos;
    const radiusX = FISH_TILE_CENTER * size * Math.max(0.13, Math.abs(fish.facing)) + 3;
    const radiusY = 21 * size + 3;
    if ((localX / radiusX) ** 2 + (localY / radiusY) ** 2 <= 1) {
      return species;
    }
  }
  return null;
}

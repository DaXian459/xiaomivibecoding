import type { LightingPreset } from '@/domain/types';

export interface RenderTargetLike {
  globalAlpha: number;
  globalCompositeOperation?: GlobalCompositeOperation;
  highlight?: number;
  beginPath?: () => void;
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(x: number, y: number): void;
  rotate(angle: number): void;
  transform(a: number, b: number, c: number, d: number, e: number, f: number): void;
  setBlend?(mode: 'normal' | 'screen'): void;
  drawImage(image: CanvasImageSource, dx: number, dy: number, dw: number, dh: number): void;
  drawImage(
    image: CanvasImageSource,
    sx: number,
    sy: number,
    sw: number,
    sh: number,
    dx: number,
    dy: number,
    dw: number,
    dh: number,
  ): void;
}

export interface LightingThemeConfig {
  id: LightingPreset;
  label: string;
  subtitle: string;
  rayColor: readonly [number, number, number];
  causticColor: readonly [number, number, number];
  ambientTint: readonly [number, number, number];
  canvasOverlay: string;
  canvasOverlayAlpha: number;
  rayBoost: number;
  glowBoost: number;
  backdropGlow: string;
}

export const LIGHTING_THEMES: Record<LightingPreset, LightingThemeConfig> = {
  daylight: {
    id: 'daylight',
    label: '自然日光',
    subtitle: '清透溪流光感',
    rayColor: [0.16, 0.22, 0.15],
    causticColor: [0.22, 0.30, 0.20],
    ambientTint: [1.0, 1.02, 1.0],
    canvasOverlay: '#e2fff4',
    canvasOverlayAlpha: 0,
    rayBoost: 1.0,
    glowBoost: 0.92,
    backdropGlow: 'rgba(64, 196, 178, 0.22)',
  },
  planted: {
    id: 'planted',
    label: '翠绿造景',
    subtitle: '高显色水草灯',
    rayColor: [0.13, 0.26, 0.18],
    causticColor: [0.18, 0.34, 0.24],
    ambientTint: [0.96, 1.06, 1.01],
    canvasOverlay: '#1be3a8',
    canvasOverlayAlpha: 0.05,
    rayBoost: 1.15,
    glowBoost: 1.0,
    backdropGlow: 'rgba(52, 218, 158, 0.26)',
  },
  sunset: {
    id: 'sunset',
    label: '琥珀夕照',
    subtitle: '斜阳暖金光束',
    rayColor: [0.30, 0.19, 0.07],
    causticColor: [0.34, 0.22, 0.09],
    ambientTint: [1.08, 0.97, 0.86],
    canvasOverlay: '#ff9e44',
    canvasOverlayAlpha: 0.12,
    rayBoost: 1.12,
    glowBoost: 1.05,
    backdropGlow: 'rgba(244, 168, 76, 0.24)',
  },
  moonlight: {
    id: 'moonlight',
    label: '深海月光',
    subtitle: '静谧荧光夜色',
    rayColor: [0.08, 0.15, 0.30],
    causticColor: [0.11, 0.20, 0.36],
    ambientTint: [0.64, 0.76, 1.04],
    canvasOverlay: '#071733',
    canvasOverlayAlpha: 0.34,
    rayBoost: 0.78,
    glowBoost: 1.35,
    backdropGlow: 'rgba(84, 148, 245, 0.28)',
  },
};

export function makeLightingLayer(width: number, height: number): CanvasRenderingContext2D {
  const surface = document.createElement('canvas');
  surface.width = Math.max(1, Math.ceil(width));
  surface.height = Math.max(1, Math.ceil(height));
  return surface.getContext('2d')!;
}

export function tintSilhouette(texture: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const art = makeLightingLayer(texture.width, texture.height);
  art.drawImage(texture, 0, 0);
  art.globalCompositeOperation = 'source-in';
  art.fillStyle = color;
  art.fillRect(0, 0, texture.width, texture.height);
  return art.canvas;
}

export function sceneryRandom(seed: number) {
  let state = seed >>> 0;
  return (min: number, max: number): number => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return min + ((max - min) * state) / 2 ** 32;
  };
}

export function shape(
  context: CanvasRenderingContext2D,
  color: string | CanvasGradient,
  path: (ctx: CanvasRenderingContext2D) => void,
) {
  context.beginPath();
  path(context);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

export function ellipse(
  context: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string | CanvasGradient,
  rotation = 0,
) {
  context.fillStyle = color;
  context.beginPath();
  context.ellipse(x, y, rx, ry, rotation, 0, 2 * Math.PI);
  context.fill();
}

import { LIGHTING_THEMES, type LightingThemeConfig, type RenderTargetLike } from './canvasUtils';

const VERTEX_SHADER = `
  INPUT vec2 position, texCoord;
  INPUT vec2 appearance;
  VARYING vec2 uv, world, style;
  void main() {
    uv = texCoord;
    world = position;
    style = appearance;
    gl_Position = vec4(position * vec2(2.0 / 960.0, -2.0 / 600.0) + vec2(-1.0, 1.0), 0.0, 1.0);
  }
`;

// Enhanced multi-octave underwater caustics, volumetric Tyndall shafts, and mood lighting shader
const FRAGMENT_SHADER = `
  precision mediump float;
  OUTPUT
  uniform sampler2D atlas;
  uniform float clock, transmission, slope, layer;
  uniform vec3 rayTint, causticTint, ambientTint;
  VARYING vec2 uv, world, style;

  float causticWave(vec2 p, float t) {
    vec2 a = p * vec2(0.017, 0.031) + vec2(t * 0.075, -t * 0.048);
    vec2 b = p * vec2(0.023, -0.026) + vec2(-t * 0.062, t * 0.068);
    float w1 = sin(a.x * 6.28318 + sin(a.y * 6.28318 + t * 0.9));
    float w2 = cos(b.x * 6.28318 + sin(b.y * 6.28318 - t * 0.75));
    return pow(clamp(0.5 + 0.25 * (w1 + w2), 0.0, 1.0), 4.2);
  }

  void main() {
    vec4 c = SAMPLE(atlas, uv);
    float origin = (world.x - slope * world.y) / 960.0;
    float phase = 31.0 * origin + 1.35 * sin(11.0 * origin + clock * 0.44) + clock * 0.62;
    float phase2 = 19.0 * origin - 1.15 * cos(7.0 * origin - clock * 0.31) - clock * 0.39;
    float primaryRay = pow(0.5 + 0.5 * cos(phase), 4.6);
    float broadRay = pow(0.5 + 0.5 * cos(phase2), 3.0) * 0.45;
    float ray = clamp(primaryRay + broadRay, 0.0, 1.35);
    float depth = clamp(world.y / 600.0, 0.0, 1.0);

    // Subtle ambient mood grading on non-additive layers
    if (layer < 3.5) {
      c.rgb *= mix(vec3(1.0), ambientTint, 0.82);
    }

    float beamLight = layer > 0.5 ? ray * (1.0 - 0.58 * depth) : ray * style.y;
    c.rgb += rayTint * transmission * beamLight * c.a;

    // Subtle mid-ground rock/wood caustics
    if (layer > 0.5 && layer < 2.5 && depth > 0.48) {
      float rockCaustic = causticWave(world * 0.85, clock) * smoothstep(0.48, 0.88, depth);
      c.rgb += causticTint * (0.42 * transmission * rockCaustic) * c.a;
    }

    // Crisp foreground sand & substrate caustics
    if (layer > 2.5 && layer < 3.5) {
      float sandCaustic = causticWave(world * 1.15, clock * 1.15);
      float fineRipple = pow(0.5 + 0.5 * cos(phase * 3.8 + depth * 5.2), 7.5);
      c.rgb += causticTint * transmission * (0.78 * sandCaustic + 0.45 * ray * fineRipple) * c.a;
    }

    // Natural glass tank corner depth vignette on background water layer
    if (layer > 0.5 && layer < 1.5) {
      vec2 centered = (world - vec2(480.0, 285.0)) / vec2(520.0, 360.0);
      float vignette = clamp(1.0 - 0.16 * dot(centered, centered), 0.78, 1.0);
      c.rgb *= vignette;
    }

    FRAGMENT = c * style.x;
  }
`;

const CORNERS = [0, 1, 2, 2, 1, 3] as const;

export interface WebGLTankRenderer extends RenderTargetLike {
  globalAlpha: number;
  highlight: number;
  readonly surface: HTMLCanvasElement;
  flush(): void;
  fail(error?: unknown): void;
  setBlend(mode: 'normal' | 'screen'): void;
  release(image: CanvasImageSource | null | undefined): void;
  begin(
    w: number,
    h: number,
    time: number,
    transmission: number,
    slope?: number,
    theme?: LightingThemeConfig,
  ): boolean;
  shadow(image: HTMLCanvasElement, top: number, updated: boolean): void;
  landscape(image: HTMLCanvasElement, mode: number, top?: number, height?: number): void;
}

export function createWebGL2Renderer(target: HTMLCanvasElement): WebGLTankRenderer | null {
  if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('renderer') === '2d') {
    return null;
  }

  const surface = document.createElement('canvas');
  surface.className = 'tank-gl';
  surface.setAttribute('aria-hidden', 'true');
  const options: WebGLContextAttributes = { alpha: false, antialias: false, depth: false, stencil: false };
  const gl2 = surface.getContext('webgl2', options);
  const gl: WebGLRenderingContext | WebGL2RenderingContext | null = gl2 || surface.getContext('webgl', options);
  if (!gl) return null;

  let program: WebGLProgram | null = null;
  let buffer: WebGLBuffer | null = null;
  let uniforms: Record<string, WebGLUniformLocation | null> = {};
  let textures = new WeakMap<object, WebGLTexture>();
  let batchTexture: CanvasImageSource | null = null;
  let currentBlend: 'normal' | 'screen' = 'normal';
  let currentLayer = 0;
  let used = 0;
  let disabled = false;
  let matrix: [number, number, number, number, number, number] = [1, 0, 0, 1, 0, 0];
  const stack: Array<[[number, number, number, number, number, number], number, number]> = [];
  const vertices = new Float32Array(36 * 1536);

  function initialize() {
    if (!gl) return;
    program = gl.createProgram()!;
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX_SHADER],
      [gl.FRAGMENT_SHADER, FRAGMENT_SHADER],
    ] as const) {
      const shader = gl.createShader(type)!;
      const vertexStage = type === gl.VERTEX_SHADER;
      const header = gl2 ? '#version 300 es\n' : '';
      const vertexDefines = gl2
        ? '#define INPUT in\n#define VARYING out'
        : '#define INPUT attribute\n#define VARYING varying';
      const fragmentDefines = gl2
        ? '#define VARYING in\n#define OUTPUT out vec4 fragColor;\n#define FRAGMENT fragColor\n#define SAMPLE texture'
        : '#define VARYING varying\n#define OUTPUT\n#define FRAGMENT gl_FragColor\n#define SAMPLE texture2D';
      gl.shaderSource(shader, `${header}${vertexStage ? vertexDefines : fragmentDefines}\n${source}`);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        throw new Error(gl.getShaderInfoLog(shader) || 'Shader compilation failed');
      }
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(program) || 'Program link failed');
    }
    gl.useProgram(program);
    buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
    for (const [i, name] of ['position', 'texCoord', 'appearance'].entries()) {
      const location = gl.getAttribLocation(program, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 24, i * 8);
    }
    uniforms = Object.fromEntries(
      ['clock', 'transmission', 'slope', 'layer', 'rayTint', 'causticTint', 'ambientTint'].map((k) => [
        k,
        gl.getUniformLocation(program!, k),
      ]),
    );
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    textures = new WeakMap();
    batchTexture = null;
    currentBlend = 'normal';
    currentLayer = 0;
    used = 0;
    stack.length = 0;
    matrix = [1, 0, 0, 1, 0, 0];
  }

  function fail(error?: unknown) {
    disabled = true;
    surface.hidden = true;
    used = 0;
    batchTexture = null;
    if (gl && !gl.isContextLost()) {
      if (buffer) gl.deleteBuffer(buffer);
      if (program) gl.deleteProgram(program);
    }
    buffer = null;
    program = null;
    if (error) console.warn('Freshwater renderer switched to Canvas', error);
  }

  try {
    initialize();
  } catch (error) {
    fail(error);
    return null;
  }

  surface.dataset.renderer = gl2 ? 'webgl2' : 'webgl';
  surface.hidden = true;
  target.after(surface);

  surface.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    surface.hidden = true;
    batchTexture = null;
    used = 0;
  });

  surface.addEventListener('webglcontextrestored', () => {
    if (disabled) return;
    try {
      initialize();
    } catch (error) {
      fail(error);
    }
  });

  function flush() {
    if (!used || !gl) return;
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices.subarray(0, used));
    gl.drawArrays(gl.TRIANGLES, 0, used / 6);
    used = 0;
  }

  function useTexture(image: CanvasImageSource) {
    if (!gl || batchTexture === image) return;
    flush();
    const key = image as unknown as object;
    let texture = textures.get(key);
    if (!texture) {
      texture = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image as TexImageSource);
      if (gl.getError() !== gl.NO_ERROR) throw new Error('Texture upload failed');
      textures.set(key, texture);
    } else {
      gl.bindTexture(gl.TEXTURE_2D, texture);
    }
    batchTexture = image;
  }

  function setBlend(mode: 'normal' | 'screen') {
    if (!gl || currentBlend === mode) return;
    flush();
    currentBlend = mode;
    if (mode === 'screen') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
    else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  function setLayer(mode: number) {
    if (!gl || currentLayer === mode) return;
    flush();
    currentLayer = mode;
    gl.uniform1f(uniforms.layer, mode);
  }

  const api: WebGLTankRenderer = {
    globalAlpha: 1,
    highlight: 0,
    surface,
    flush,
    fail,
    setBlend,
    release(image) {
      if (!image || !gl) return;
      const key = image as unknown as object;
      const texture = textures.get(key);
      if (texture) {
        if (batchTexture === image) {
          flush();
          batchTexture = null;
        }
        if (!gl.isContextLost()) gl.deleteTexture(texture);
        textures.delete(key);
      }
    },
    begin(w, h, time, transmission, slope = 0.32, theme = LIGHTING_THEMES.daylight) {
      if (disabled || !gl || gl.isContextLost()) return false;
      if (surface.width !== w || surface.height !== h) {
        surface.width = w;
        surface.height = h;
      }
      matrix = [1, 0, 0, 1, 0, 0];
      stack.length = 0;
      api.globalAlpha = 1;
      api.highlight = 0;
      used = 0;
      if (currentBlend !== 'normal') {
        currentBlend = 'normal';
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      }
      if (currentLayer !== 0) {
        currentLayer = 0;
        gl.uniform1f(uniforms.layer, 0);
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uniforms.clock, time % (Math.PI * 40));
      gl.uniform1f(uniforms.transmission, transmission * theme.rayBoost);
      gl.uniform1f(uniforms.slope, slope);
      gl.uniform3fv(uniforms.rayTint, theme.rayColor);
      gl.uniform3fv(uniforms.causticTint, theme.causticColor);
      gl.uniform3fv(uniforms.ambientTint, theme.ambientTint);
      surface.hidden = false;
      return true;
    },
    shadow(image, top, updated) {
      if (!gl) return;
      const key = image as unknown as object;
      const existed = textures.has(key);
      setLayer(4);
      useTexture(image);
      if (updated && existed) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
      }
      api.drawImage(image, 0, top, 960, 600 - top);
      flush();
      setLayer(0);
    },
    landscape(image, mode, top = 0, height = image.height) {
      setLayer(mode);
      api.drawImage(image, 0, top, 960, height);
      flush();
      setLayer(0);
    },
    save() {
      stack.push([[...matrix], api.globalAlpha, api.highlight]);
    },
    restore() {
      const saved = stack.pop();
      if (saved) [matrix, api.globalAlpha, api.highlight] = saved;
    },
    transform(a, b, c, d, x, y) {
      const [m, n, p, q, e, f] = matrix;
      matrix = [
        m * a + p * b,
        n * a + q * b,
        m * c + p * d,
        n * c + q * d,
        m * x + p * y + e,
        n * x + q * y + f,
      ];
    },
    translate(x, y) {
      api.transform(1, 0, 0, 1, x, y);
    },
    scale(x, y) {
      api.transform(x, 0, 0, y, 0, 0);
    },
    rotate(angle) {
      const cosine = Math.cos(angle);
      const sine = Math.sin(angle);
      api.transform(cosine, sine, -sine, cosine, 0, 0);
    },
    drawImage(
      image: CanvasImageSource,
      sx: number,
      sy: number,
      sw: number,
      sh: number,
      dx?: number,
      dy?: number,
      dw?: number,
      dh?: number,
    ) {
      const anyImg = image as { naturalWidth?: number; width?: number; naturalHeight?: number; height?: number };
      const iw = anyImg.naturalWidth || anyImg.width || 0;
      const ih = anyImg.naturalHeight || anyImg.height || 0;
      if (!iw || !ih) return;
      let x = dx;
      let y = dy;
      let w = dw;
      let h = dh;
      let srcX = sx;
      let srcY = sy;
      let srcW = sw;
      let srcH = sh;
      if (x === undefined || y === undefined || w === undefined || h === undefined) {
        x = sx;
        y = sy;
        w = sw;
        h = sh;
        srcX = 0;
        srcY = 0;
        srcW = iw;
        srcH = ih;
      }
      useTexture(image);
      if (used + 36 > vertices.length) flush();
      const [a, b, c, d, e, f] = matrix;
      for (const corner of CORNERS) {
        const u = corner & 1;
        const v = corner >> 1;
        const px = x + u * w;
        const py = y + v * h;
        vertices[used++] = a * px + c * py + e;
        vertices[used++] = b * px + d * py + f;
        vertices[used++] = (srcX + srcW * u) / iw;
        vertices[used++] = (srcY + srcH * v) / ih;
        vertices[used++] = api.globalAlpha;
        vertices[used++] = api.highlight;
      }
    },
  };

  return api;
}

export const FreshwaterGL = { create: createWebGL2Renderer };

if (typeof window !== 'undefined') {
  (window as any).FreshwaterGL = FreshwaterGL;
}

'use strict';

// Lightweight WebGL2/WebGL1 textured-quad batcher for the freshwater tank.
const FreshwaterGL = (() => {
  const vertex = `
    INPUT vec2 position, texCoord;
    INPUT vec2 appearance;
    VARYING vec2 uv, world, style;
    void main() {
      uv = texCoord;
      world = position;
      style = appearance;
      gl_Position = vec4(position * vec2(2.0 / 960.0, -2.0 / 600.0) + vec2(-1.0, 1.0), 0.0, 1.0);
    }`;
  const fragment = `
    precision mediump float;
    OUTPUT
    uniform sampler2D atlas;
    uniform float clock, transmission, slope, layer;
    VARYING vec2 uv, world, style;
    void main() {
      vec4 c = SAMPLE(atlas, uv);
      float origin = (world.x - slope * world.y) / 960.0;
      float phase = 33.0 * origin + 1.3 * sin(11.0 * origin + clock * 0.45) + clock * 0.65;
      float ray = pow(0.5 + 0.5 * cos(phase), 5.0);
      float depth = clamp(world.y / 600.0, 0.0, 1.0);
      float light = layer > 0.5 ? ray * (1.0 - 0.65 * depth) : ray * style.y;
      if (layer > 2.5) {
        light += ray * pow(0.5 + 0.5 * cos(phase * 4.0 + depth * 5.0), 8.0);
      }
      c.rgb += vec3(0.14, 0.19, 0.12) * transmission * light * c.a;
      FRAGMENT = c * style.x;
    }`;

  const corners = [0, 1, 2, 2, 1, 3];

  function create(target) {
    if (new URLSearchParams(location.search).get('renderer') === '2d') return null;
    const surface = document.createElement('canvas');
    surface.className = 'tank-gl';
    surface.setAttribute('aria-hidden', 'true');
    const options = { alpha: false, antialias: false, depth: false, stencil: false };
    const gl2 = surface.getContext('webgl2', options);
    const gl = gl2 || surface.getContext('webgl', options);
    if (!gl) return null;

    let program = null;
    let buffer = null;
    let uniforms = null;
    let textures = new WeakMap();
    let batchTexture = null;
    let currentBlend = 'normal';
    let currentLayer = 0;
    let used = 0;
    let disabled = false;
    let matrix = [1, 0, 0, 1, 0, 0];
    const stack = [];
    // Six vertices per quad, six floats per vertex.
    const vertices = new Float32Array(36 * 1024);

    function initialize() {
      program = gl.createProgram();
      for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        const vertexStage = type === gl.VERTEX_SHADER;
        const header = gl2 ? '#version 300 es\n' : '';
        const vertexDefines = gl2 ? '#define INPUT in\n#define VARYING out' : '#define INPUT attribute\n#define VARYING varying';
        const fragmentDefines = gl2
          ? '#define VARYING in\n#define OUTPUT out vec4 fragColor;\n#define FRAGMENT fragColor\n#define SAMPLE texture'
          : '#define VARYING varying\n#define OUTPUT\n#define FRAGMENT gl_FragColor\n#define SAMPLE texture2D';
        gl.shaderSource(shader, header + (vertexStage ? vertexDefines : fragmentDefines) + '\n' + source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          throw Error(gl.getShaderInfoLog(shader) || 'Shader compilation failed');
        }
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw Error(gl.getProgramInfoLog(program) || 'Program link failed');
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
        ['clock', 'transmission', 'slope', 'layer'].map(k => [k, gl.getUniformLocation(program, k)])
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

    function fail(error) {
      disabled = true;
      surface.hidden = true;
      used = 0;
      batchTexture = null;
      if (!gl.isContextLost()) {
        if (buffer) gl.deleteBuffer(buffer);
        if (program) gl.deleteProgram(program);
      }
      buffer = null;
      program = null;
      console.warn('Freshwater renderer switched to Canvas', error);
    }

    try { initialize(); } catch (error) { fail(error); return null; }

    surface.dataset.renderer = gl2 ? 'webgl2' : 'webgl';
    surface.hidden = true;
    target.after(surface);

    surface.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      surface.hidden = true;
      batchTexture = null;
      used = 0;
    });
    surface.addEventListener('webglcontextrestored', () => {
      if (disabled) return;
      try { initialize(); } catch (error) { fail(error); }
    });

    function flush() {
      if (!used) return;
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices.subarray(0, used));
      gl.drawArrays(gl.TRIANGLES, 0, used / 6);
      used = 0;
    }

    function useTexture(image) {
      if (batchTexture === image) return;
      flush();
      let texture = textures.get(image);
      if (!texture) {
        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
        if (gl.getError() !== gl.NO_ERROR) throw Error('Texture upload failed');
        textures.set(image, texture);
      } else {
        gl.bindTexture(gl.TEXTURE_2D, texture);
      }
      batchTexture = image;
    }

    function setBlend(mode) {
      if (currentBlend === mode) return;
      flush();
      currentBlend = mode;
      if (mode === 'screen') gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_COLOR);
      else gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }

    const api = {
      globalAlpha: 1,
      highlight: 0,
      flush,
      fail,
      setBlend,
      release(image) {
        if (!image) return;
        const texture = textures.get(image);
        if (texture) {
          if (batchTexture === image) {
            flush();
            batchTexture = null;
          }
          if (!gl.isContextLost()) gl.deleteTexture(texture);
          textures.delete(image);
        }
      },
      begin(w, h, time, transmission, slope = 0.32) {
        if (disabled || gl.isContextLost()) return false;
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
        gl.uniform1f(uniforms.clock, time % (Math.PI * 20));
        gl.uniform1f(uniforms.transmission, transmission);
        gl.uniform1f(uniforms.slope, slope);
        surface.hidden = false;
        return true;
      },
      shadow(image, top, updated) {
        const existed = textures.has(image);
        useTexture(image);
        if (updated && existed) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, image);
        api.drawImage(image, 0, top, 960, 600 - top);
        flush();
      },
      landscape(image, mode, top = 0, height = image.height) {
        flush();
        currentLayer = mode;
        gl.uniform1f(uniforms.layer, mode);
        api.drawImage(image, 0, top, 960, height);
        flush();
        currentLayer = 0;
        gl.uniform1f(uniforms.layer, 0);
      },
      save() {
        stack.push([matrix, api.globalAlpha, api.highlight]);
      },
      restore() {
        if (stack.length) [matrix, api.globalAlpha, api.highlight] = stack.pop();
      },
      transform(a, b, c, d, x, y) {
        const [m, n, p, q, e, f] = matrix;
        matrix = [m * a + p * b, n * a + q * b, m * c + p * d, n * c + q * d, m * x + p * y + e, n * x + q * y + f];
      },
      translate(x, y) { api.transform(1, 0, 0, 1, x, y); },
      scale(x, y) { api.transform(x, 0, 0, y, 0, 0); },
      rotate(angle) {
        const cosine = Math.cos(angle), sine = Math.sin(angle);
        api.transform(cosine, sine, -sine, cosine, 0, 0);
      },
      drawImage(image, sx, sy, sw, sh, x, y, w, h) {
        const iw = image.naturalWidth || image.width;
        const ih = image.naturalHeight || image.height;
        if (!iw || !ih) return;
        if (x === undefined) {
          // The five-argument drawImage form uses the whole texture.
          [x, y, w, h] = [sx, sy, sw, sh];
          [sx, sy, sw, sh] = [0, 0, iw, ih];
        }
        useTexture(image);
        if (used + 36 > vertices.length) flush();
        const [a, b, c, d, e, f] = matrix;
        for (const corner of corners) {
          const u = corner & 1, v = corner >> 1;
          const px = x + u * w, py = y + v * h;
          vertices[used++] = a * px + c * py + e;
          vertices[used++] = b * px + d * py + f;
          vertices[used++] = (sx + sw * u) / iw;
          vertices[used++] = (sy + sh * v) / ih;
          vertices[used++] = api.globalAlpha;
          vertices[used++] = api.highlight;
        }
      },
    };
    return api;
  }

  return { create };
})();
window.FreshwaterGL = FreshwaterGL;

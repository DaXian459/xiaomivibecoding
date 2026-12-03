'use strict';

// Small textured-quad batch. Poses use the same affine transforms and atlas
// rectangles as the Canvas renderer, including the independently hinged fins.
const FreshwaterGL = (() => {
  const vertex = `
    INPUT vec2 position, texCoord;
    INPUT vec2 appearance;
    VARYING vec2 uv, style;
    void main() {
      uv = texCoord;
      style = appearance;
      gl_Position = vec4(position * vec2(2.0/960.0, -2.0/600.0) + vec2(-1.,1.), 0., 1.);
    }`;
  const fragment = `
    precision mediump float;
    OUTPUT
    uniform sampler2D atlas;
    uniform float scene, clock, transmission;
    VARYING vec2 uv, style;
    void main() {
      vec2 p = uv;
      if (scene > .5 && scene < 1.5) {
        p.x += sin(p.y * 14. + clock) * .0012 * sin(3.14159*p.y);
      }
      if (scene > 1.5 && scene < 2.5) {
        float flow = sin(13.*uv.x + clock*.7) + .35*sin(31.*uv.x-clock);
        p.x += .0028*flow*max(0.,1.-uv.y);
      }
      vec4 c = SAMPLE(atlas, p);
      if (scene > .5) {
        float wave = sin(22.*p.x - 7.*p.y + sin(9.*p.x+clock*.4)+clock*.5);
        float beam = pow(max(0.,wave), 5.)*(1.-p.y);
        float sand = scene > 2.5 ? p.y : 0.;
        float caustic = pow(max(0.,sin(73.*p.x+sin(clock*.5+38.*p.y)+clock*.8)),12.);
        c.rgb += transmission * vec3(.09,.11,.07)*(beam+sand*caustic*.6)*c.a;
      }
      c.rgb += vec3(.11,.15,.13)*style.y*c.a;
      FRAGMENT = c * style.x;
    }`;

  function create(target) {
    if (new URLSearchParams(location.search).get('renderer') === '2d') return null;
    const surface = document.createElement('canvas');
    surface.className = 'tank-gl';
    surface.setAttribute('aria-hidden', 'true');
    const options = { alpha: false, antialias: false, depth: false, stencil: false };
    const gl2 = surface.getContext('webgl2', options);
    const gl = gl2 || surface.getContext('webgl', options);
    if (!gl) return null;
    let program, buffer, uniforms, textures, batchTexture, used = 0;
    // Six vertices per quad, six floats per vertex.
    const vertices = new Float32Array(36 * 1024);
    const stack = [];
    let matrix = [1,0,0,1,0,0], disabled = false;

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
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      gl.useProgram(program);
      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
      for (const [i, name] of ['position','texCoord','appearance'].entries()) {
        const location = gl.getAttribLocation(program, name);
        gl.enableVertexAttribArray(location);
        gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 24, i*8);
      }
      uniforms = Object.fromEntries(['scene','clock','transmission'].map(k => [k, gl.getUniformLocation(program,k)]));
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      textures = new WeakMap();
      batchTexture = null;
      used = 0;
      stack.length = 0;
      matrix = [1, 0, 0, 1, 0, 0];
    }
    function fail(error) {
      if (gl.isContextLost()) return;
      console.warn('Freshwater WebGL renderer:', error);
      disabled = true;
      surface.hidden = true;
    }
    try { initialize(); } catch (error) { fail(error); return null; }
    surface.dataset.renderer = gl2 ? 'webgl2' : 'webgl';
    surface.hidden = true;
    target.after(surface);
    surface.addEventListener('webglcontextlost', event => {
      event.preventDefault();
      surface.hidden = true;
    });
    surface.addEventListener('webglcontextrestored', () => {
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
      } else gl.bindTexture(gl.TEXTURE_2D, texture);
      batchTexture = image;
    }
    const api = {
      globalAlpha: 1, highlight: 0, fail, flush,
      begin(width, height, time, transmission) {
        if (disabled || gl.isContextLost()) return false;
        if (surface.width !== width || surface.height !== height) {
          surface.width = width;
          surface.height = height;
        }
        api.globalAlpha = 1;
        api.highlight = 0;
        gl.viewport(0, 0, width, height);
        gl.uniform1f(uniforms.clock, time % (Math.PI*20));
        gl.uniform1f(uniforms.transmission, transmission);
        surface.hidden = false;
        return true;
      },
      landscape(image, mode, top = 0) {
        gl.uniform1f(uniforms.scene, mode);
        api.drawImage(image, 0, top, 960, image.height);
        flush();
        gl.uniform1f(uniforms.scene, 0);
      },
      save() { stack.push([matrix, api.globalAlpha, api.highlight]); },
      restore() { [matrix, api.globalAlpha, api.highlight] = stack.pop(); },
      transform(a, b, c, d, x, y) {
        const [m, n, p, q, e, f] = matrix;
        matrix = [m*a+p*b, n*a+q*b, m*c+p*d, n*c+q*d, m*x+p*y+e, n*x+q*y+f];
      },
      translate(x, y) { api.transform(1, 0, 0, 1, x, y); },
      scale(x, y) { api.transform(x, 0, 0, y, 0, 0); },
      rotate(angle) {
        const cosine = Math.cos(angle), sine = Math.sin(angle);
        api.transform(cosine, sine, -sine, cosine, 0, 0);
      },
      drawImage(image, sx, sy, sw, sh, x, y, w, h) {
        const iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height;
        if (x === undefined) {
          // The five-argument drawImage form uses the whole texture.
          [x, y, w, h] = [sx, sy, sw, sh];
          [sx, sy, sw, sh] = [0, 0, iw, ih];
        }
        useTexture(image);
        if (used + 36 > vertices.length) flush();
        const [a, b, c, d, e, f]=matrix;
        for (const corner of corners) {
          const u = corner & 1, v = corner >> 1;
          const px = x + u * w, py = y + v * h;
          vertices[used++] = a*px+c*py+e;
          vertices[used++] = b*px+d*py+f;
          vertices[used++] = (sx+sw*u)/iw;
          vertices[used++] = (sy+sh*v)/ih;
          vertices[used++] = api.globalAlpha;
          vertices[used++] = api.highlight;
        }
      },
    };
    return api;
  }
  const corners = [0, 1, 2, 2, 1, 3];
  return { create };
})();

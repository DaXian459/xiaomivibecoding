'use strict';

const AquariumScenery = (() => {
  function makeLightingLayer(width, height) {
    const surface = document.createElement('canvas');
    surface.width = width;
    surface.height = height;
    return surface.getContext('2d');
  }

  function tintSilhouette(texture, color) {
    // Preserve the SVG alpha once, so each frame can reuse the colored silhouette directly.
    const art = makeLightingLayer(texture.width, texture.height);
    art.drawImage(texture, 0, 0);
    art.globalCompositeOperation = 'source-in';
    art.fillStyle = color;
    art.fillRect(0, 0, texture.width, texture.height);
    return art.canvas;
  }

  function sceneryRandom(seed) {
    return (min, max) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return min + (max - min) * seed / 2 ** 32;
    };
  }

  function create({ WIDTH, HEIGHT, BED, STEPS_PER_SECOND, clamp, random, shape, ellipse, fishScale, speciesById, getContext, getGame, drawGpuRipple, onPlantsLoaded }) {
    const sandOutline = new Path2D();
    sandOutline.moveTo(0, 526);
    sandOutline.bezierCurveTo(170, 498, 282, 529, 394, 541);
    sandOutline.bezierCurveTo(503, 553, 590, 534, 693, 519);
    sandOutline.quadraticCurveTo(812, 501, WIDTH, 530);
    sandOutline.lineTo(WIDTH, HEIGHT);
    sandOutline.lineTo(0, HEIGHT);
    sandOutline.closePath();

    const lightShafts = [[60, 108, 430, -0.33], [171, 72, 502, -0.29], [250, 146, 563, -0.23],
      [349, 175, 612, -0.14], [434, 64, 535, -0.06], [517, 126, 539, 0.07],
      [619, 104, 575, 0.14], [749, 118, 484, 0.24], [880, 94, 404, 0.30]];

    function makeLightShaft() {
      const shaft = document.createElement('canvas');
      shaft.width = 96;
      shaft.height = 256;
      const art = shaft.getContext('2d');
      const across = art.createLinearGradient(0, 0, shaft.width, 0);
      across.addColorStop(0, '#d4ffd800');
      across.addColorStop(0.30, '#c4f6d420');
      across.addColorStop(0.52, '#efffdd95');
      across.addColorStop(0.72, '#c4f6d434');
      across.addColorStop(1, '#d4ffd800');
      art.fillStyle = across;
      art.fillRect(0, 0, shaft.width, shaft.height);
      art.globalCompositeOperation = 'destination-in';
      const down = art.createLinearGradient(0, 0, 0, shaft.height);
      down.addColorStop(0, '#fff');
      down.addColorStop(0.32, '#ffffff7f');
      down.addColorStop(0.72, '#ffffff20');
      down.addColorStop(1, '#ffffff00');
      art.fillStyle = down;
      art.fillRect(0, 0, shaft.width, shaft.height);
      return shaft;
    }

    const lightShaft = makeLightShaft();

    function waterRays(time) {
      return lightShafts.map(([x, width, reach, angle]) => {
        const ripple = Math.sin(time * 1.32 + x * 0.023);
        const swell = Math.sin(time * 0.77 - x * 0.010);
        const direction = angle + 0.048 * ripple;
        return { x: x + 9 * swell, width, reach, direction, power: 0.51 + 0.16 * ripple + 0.12 * swell,
          sine: Math.sin(direction), cosine: Math.cos(direction) };
      });
    }

    function drawLightRays(art, rays, transmission) {
      for (const { x, width, reach, direction, power } of rays) {
        art.save();
        art.translate(x, -16);
        art.rotate(direction);
        art.globalAlpha = Math.min(1, transmission * power);
        art.drawImage(lightShaft, -width / 2, 0, width, reach);
        art.restore();
      }
    }

    function waterLightAt(x, y, rays) {
      let light = 0;
      for (const ray of rays) {
        const dx = x - ray.x;
        const dy = y + 16;
        const across = dx * ray.cosine + dy * ray.sine;
        const aroundCenter = Math.max(0, 1 - 2 * Math.abs(across) / ray.width);
        const along = dy * ray.cosine - dx * ray.sine;
        light += ray.power * aroundCenter ** 2 * Math.max(0, 1 - along / ray.reach);
      }
      return clamp(light, 0, 1);
    }

    function waterSurfaceY(x, time) {
      return 15 + Math.sin(x * 0.018 + time) * 4;
    }

    function drawWaterLighting(time, transmission, rays) {
      const ctx = getContext();
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      drawLightRays(ctx, rays, transmission);

      ctx.strokeStyle = '#e2ffdd';
      ctx.lineCap = 'round';
      for (let index = 0; index < 40; index++) {
        const row = Math.floor(index / 10);
        const x = (index * 109 + row * 37) % (WIDTH + 110) - 55;
        const phase = time * (1.25 + row * 0.17) + index * 1.67;
        const length = 35 + index * 29 % 82;
        const rise = Math.sin(phase) * (3 + row);
        const y = waterSurfaceY(x, time) + (row - 1) * 11;
        ctx.globalAlpha = (1 - row * 0.16) * (0.09 + 0.14 * transmission) * (0.63 + 0.37 * Math.cos(phase));
        ctx.lineWidth = row === 0 ? 1.65 : 0.9;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.bezierCurveTo(x + length * 0.28, y + rise - 3, x + length * 0.64, y - rise + 3, x + length, y + rise * 0.44);
        ctx.stroke();
      }
      ctx.restore();
    }

    const sandLightEdges = [];
    const sandLightPoints = new Map();

    function sandLightPoint(x, y) {
      const key = `${x},${y}`;
      if (!sandLightPoints.has(key)) sandLightPoints.set(key, { x, y, refractedX: x, refractedY: y });
      return sandLightPoints.get(key);
    }

    // Draw each cell's top and right edges once, with vertices shared between cells.
    for (let column = -1; column <= 16; column++) {
      for (let row = 0; row < 4; row++) {
        const x = column * 66;
        const y = 532 + row * 28 + (Math.abs(column) % 2) * 14;
        const corners = [[x - 22, y - 14], [x + 22, y - 14], [x + 44, y], [x + 22, y + 14]];
        for (let edge = 0; edge < corners.length - 1; edge++) {
          const [x1, y1] = corners[edge];
          const [x2, y2] = corners[edge + 1];
          sandLightEdges.push([sandLightPoint(x1, y1), sandLightPoint((x1 + x2) / 2, (y1 + y2) / 2), sandLightPoint(x2, y2)]);
        }
      }
    }

    function drawSandLighting(time, transmission) {
      const ctx = getContext();
      for (const point of sandLightPoints.values()) {
        const { x, y } = point;
        const wave = Math.sin(x * 0.051 + y * 0.126 + time * 1.19);
        const cross = Math.sin(x * 0.029 - y * 0.16 - time * 0.92);
        point.refractedX = x + 17 * wave + 11 * cross;
        point.refractedY = y + 4.5 * cross + 5.3 * Math.cos(x * 0.034 + y * 0.21 - time * 1.34);
      }

      ctx.save();
      ctx.clip(sandOutline);
      ctx.globalCompositeOperation = 'screen';
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const [start, bend, end] of sandLightEdges) {
        ctx.moveTo(start.refractedX, start.refractedY);
        ctx.quadraticCurveTo(bend.refractedX, bend.refractedY, end.refractedX, end.refractedY);
      }
      ctx.strokeStyle = '#c6e8ad';
      ctx.globalAlpha = 0.074 * transmission;
      ctx.lineWidth = 6.5;
      ctx.stroke();
      ctx.strokeStyle = '#edffd2';
      ctx.globalAlpha = 0.14 * transmission;
      ctx.lineWidth = 1.45;
      ctx.stroke();
      ctx.restore();
    }

    const leafTileWidth = 256;
    const leafTileHeight = 160;
    const leafBaseX = 16;
    const leafBaseY = 80;
    const leafSpan = 224;
    const plantTiles = {
      buce: { column: 0, row: 0, color: '#527f72' },
      fern: { column: 1, row: 0, color: '#729458' },
      rotalaGreen: { column: 2, row: 0, top: 54, height: 52, color: '#8caa68' },
      rotalaHra: { column: 3, row: 0, top: 54, height: 52, color: '#bb8369' },
      buceYoung: { column: 0, row: 1, color: '#709d83' },
      fernYoung: { column: 1, row: 1, color: '#8eac70' },
      hydrocotyle: { column: 2, row: 1, color: '#95b779' },
      moss: { column: 3, row: 1, color: '#779952' },
    };
    const rotalaStyles = {
      green: { tile: plantTiles.rotalaGreen, stem: '#678e6a', flexibility: 0.115, lean: -6 },
      hra: { tile: plantTiles.rotalaHra, stem: '#98705c', flexibility: 0.147, lean: 20 },
    };
    let plantTexture = null;
    let plantReflectionTexture = null;
    let plantShadowTexture = null;
    const stemTiles = new Map();
    const leafFallbackTiles = new Map();

    function stemTile(color) {
      if (!stemTiles.has(color)) {
        const art = makeLightingLayer(8, 8);
        art.fillStyle = color;
        art.fillRect(0, 0, 8, 8);
        stemTiles.set(color, art.canvas);
      }
      return stemTiles.get(color);
    }

    function leafFallbackTile(color) {
      if (!leafFallbackTiles.has(color)) {
        const art = makeLightingLayer(leafSpan, 98);
        shape(art, color, (p) => {
          p.moveTo(0, 58);
          p.quadraticCurveTo(109, 0, leafSpan, 58);
          p.quadraticCurveTo(108, 98, 0, 58);
        });
        leafFallbackTiles.set(color, art.canvas);
      }
      return leafFallbackTiles.get(color);
    }

    function drawGpuRotalaStem(gpu, x, y, baseX, baseY, middleX, middleY, tipX, tipY, width, color) {
      const tile = stemTile(color);
      let px = x;
      let py = y;
      for (let seg = 1; seg <= 4; seg++) {
        const t = seg / 4;
        const r = 1 - t;
        const nx = r ** 3 * x + 3 * r ** 2 * t * baseX + 3 * r * t ** 2 * middleX + t ** 3 * tipX;
        const ny = r ** 3 * y + 3 * r ** 2 * t * baseY + 3 * r * t ** 2 * middleY + t ** 3 * tipY;
        const dx = nx - px;
        const dy = ny - py;
        const len = Math.hypot(dx, dy);
        if (len > 0.1) {
          gpu.save();
          gpu.translate(px, py);
          gpu.rotate(Math.atan2(dy, dx));
          gpu.drawImage(tile, 0, -width / 2, len + 0.5, width);
          gpu.restore();
        }
        px = nx;
        py = ny;
      }
    }

    function drawPlantSprite(art, tile, x, y, dx, dy, width, reflection = 0, shadow = false) {
      const axisX = dx / leafSpan;
      const axisY = dy / leafSpan;
      art.save();
      art.transform(axisX, axisY, -axisY * width, axisX * width, x, y);
      const texture = shadow ? plantShadowTexture : plantTexture;
      if (texture) {
        const top = tile.top ?? 0;
        const height = tile.height ?? leafTileHeight;
        const sourceX = tile.column * leafTileWidth;
        const sourceY = tile.row * leafTileHeight + top;
        if (!art.beginPath) {
          art.highlight = Math.max(art.highlight, 0.35 + reflection * 1.4);
          art.drawImage(texture, sourceX, sourceY, leafTileWidth, height, -leafBaseX, top - leafBaseY, leafTileWidth, height);
        } else {
          art.drawImage(texture, sourceX, sourceY, leafTileWidth, height, -leafBaseX, top - leafBaseY, leafTileWidth, height);
          if (reflection > 0.045) {
            art.globalAlpha *= reflection;
            art.drawImage(plantReflectionTexture, sourceX, sourceY, leafTileWidth, height,
              -leafBaseX, top - leafBaseY, leafTileWidth, height);
          }
        }
      } else if (!art.beginPath) {
        art.drawImage(leafFallbackTile(tile.color), 0, -58, leafSpan, 98);
      } else {
        shape(art, shadow ? '#142d42' : tile.color, (p) => {
          p.moveTo(0, 0);
          p.quadraticCurveTo(109, -58, leafSpan, 0);
          p.quadraticCurveTo(108, 40, 0, 0);
        });
      }
      art.restore();
    }

    function makeRotalaBeds(seed, beds) {
      const scatter = sceneryRandom(seed);
      return beds.flatMap(([center, bottom, spread, height, count, color]) => {
        const style = rotalaStyles[color];
        return Array.from({ length: count }, () => ({
          x: center + scatter(-spread, spread),
          y: bottom + scatter(-5, 4),
          height: height * scatter(0.58, 1),
          lean: style.lean + scatter(-27, 27),
          phase: scatter(0, Math.PI * 2),
          frequency: scatter(0.69, 1.16),
          style,
        }));
      });
    }

    const distantRotala = makeRotalaBeds(26201, [
      [43, 544, 71, 230, 15, 'green'], [162, 550, 68, 172, 10, 'green'], [282, 545, 70, 150, 10, 'green'],
      [365, 546, 28, 88, 4, 'green'], [632, 544, 38, 117, 7, 'green'], [752, 539, 57, 172, 11, 'green'],
      [861, 541, 66, 216, 16, 'hra'], [934, 548, 54, 191, 8, 'green'],
    ]);
    const movingRotala = makeRotalaBeds(19380, [
      [43, 542, 48, 220, 4, 'green'], [101, 548, 38, 157, 3, 'green'], [281, 548, 55, 148, 4, 'green'],
      [661, 546, 41, 115, 3, 'green'], [754, 545, 48, 175, 4, 'green'], [876, 542, 74, 219, 7, 'hra'],
    ]);

    function rotalaSway(x, strength, flow, time) {
      const shared = time * 0.8 - x * 0.009;
      return strength * (0.73 * Math.sin(flow - 0.98) + 0.27 * Math.sin(shared - 0.48));
    }

    function drawRotala(art, { x, y, height, lean, phase, frequency, style }, time, drawLeaves = true, drawStem = true) {
      const flow = time * frequency + phase;
      const strength = height * style.flexibility;
      const baseX = x + lean * 0.11 + strength * 0.19 * Math.sin(flow);
      const baseY = y - height * 0.34;
      const middleX = x + lean * 0.48 + strength * 0.53 * Math.sin(flow - 0.51);
      const middleY = y - height * 0.74;
      const sway = rotalaSway(x, strength, flow, time);
      const tipX = x + lean + sway;
      const tipY = y - height + sway ** 2 / height;
      if (drawStem) {
        const stemWidth = 0.74 + height * 0.0039;
        if (!art.beginPath) {
          drawGpuRotalaStem(art, x, y, baseX, baseY, middleX, middleY, tipX, tipY, stemWidth, style.stem);
        } else {
          art.strokeStyle = style.stem;
          art.lineWidth = stemWidth;
          art.beginPath();
          art.moveTo(x, y);
          art.bezierCurveTo(baseX, baseY, middleX, middleY, tipX, tipY);
          art.stroke();
        }
      }
      if (!drawLeaves) return;

      const nodeCount = Math.max(4, Math.round(height / 21));
      for (let node = 0; node < nodeCount; node++) {
        const offset = 0.15 + node * 0.82 / nodeCount;
        const root = 1 - offset;
        const leafX = root ** 3 * x + 3 * root ** 2 * offset * baseX + 3 * root * offset ** 2 * middleX + offset ** 3 * tipX;
        const leafY = root ** 3 * y + 3 * root ** 2 * offset * baseY + 3 * root * offset ** 2 * middleY + offset ** 3 * tipY;
        const length = (6 + height * 0.087) * (1 - offset * 0.52);
        for (const direction of [-1, 1]) {
          const flutter = Math.sin(flow * 1.36 - offset * 2.1 + direction * 0.81);
          const spread = direction * length * (0.76 + 0.22 * flutter) + sway * offset * 0.10;
          const lift = length * (0.39 + offset * 0.26 - direction * flutter * 0.11);
          drawPlantSprite(art, style.tile, leafX, leafY, spread, -lift, direction * (0.87 + 0.16 * flutter));
        }
      }
      drawPlantSprite(art, style.tile, tipX, tipY + 2, (tipX - middleX) * 0.12, -height * 0.063, 0.9);
    }

    const fernRoots = [[44, 537, 105, -0.32], [122, 456, 75, -0.47], [182, 517, 129, -0.13],
      [249, 414, 84, 0.18], [307, 536, 103, 0.26], [375, 547, 52, 0.13], [666, 537, 82, -0.20],
      [748, 519, 103, -0.24], [797, 476, 77, 0.26], [931, 537, 121, 0.22]];
    const buceRoots = [[32, 546, 51, -0.43], [80, 520, 46, 0.13], [159, 494, 44, -0.43],
      [203, 532, 57, 0.22], [255, 424, 36, -0.12], [302, 425, 38, 0.47], [334, 554, 45, 0.17],
      [605, 548, 41, -0.34], [715, 522, 56, 0.14], [774, 464, 42, 0.25], [835, 501, 57, 0.43],
      [889, 544, 62, 0.23], [947, 539, 47, 0.38]];
    const driftwoodMoss = [[102, 441, 29, 10, 0.44], [164, 486, 22, 14, -0.85], [204, 439, 23, 13, -0.55],
      [249, 424, 26, 11, -0.18], [253, 369, 19, 11, -1.02], [288, 427, 24, 9, 0.08], [330, 421, 17, 7, -0.43],
      [736, 435, 16, 9, 0.55], [777, 460, 24, 9, 0.51], [813, 473, 22, 10, 0.3], [861, 424, 15, 8, -0.72]];
    const fernPlants = { roots: fernRoots, mature: plantTiles.fern, young: plantTiles.fernYoung, typicalCount: 5, swing: 0.15 };
    const bucePlants = { roots: buceRoots, mature: plantTiles.buce, young: plantTiles.buceYoung, typicalCount: 7, swing: 0.075 };

    function drawPlantFan(art, time, { roots, mature, young, typicalCount, swing }, transmission, rays, shadow = false) {
      const opacity = art.globalAlpha;
      for (let plant = 0; plant < roots.length; plant++) {
        const [x, y, size, lean] = roots[plant];
        const phase = plant * 2.37;
        const flow = time * (0.86 + plant % 4 * 0.091) + phase;
        const count = typicalCount + (plant * 5 % 3 - 1) * 2;
        const rootSpread = mature === plantTiles.buce ? size * 0.42 : 7;
        const exposure = shadow ? 0 : waterLightAt(x + lean * size * 0.23, y - size * 0.45, rays);
        if (!shadow) art.globalAlpha = opacity * Math.min(1, 0.75 + (1 - y / HEIGHT) * 0.43 + exposure * 0.24);
        const leafStep = shadow ? 2 : 1;
        for (let leaf = 0; leaf < count; leaf += leafStep) {
          const position = leaf / (count - 1) - 0.5;
          const fan = position * 2.35;
          const sway = swing * (Math.sin(flow - leaf * 0.46) + 0.24 * Math.sin(time * 0.77 - x * 0.008));
          const angle = lean + fan + sway + 0.18 * Math.sin(phase + leaf * 2.2);
          const length = size * (0.68 + 0.33 * Math.cos(fan * 1.13) + 0.14 * Math.sin(phase + leaf * 1.73));
          const width = (position < 0 ? -1 : 1) * (0.91 + 0.15 * Math.sin(flow * 1.38 - leaf * 0.82));
          const dx = Math.sin(angle) * length;
          const wave = time * 1.19 + (x + dx * 0.45) * 0.051 + (y - length * 0.45) * 0.126;
          const glint = shadow ? 0 : transmission * (0.18 + 0.29 * exposure) * Math.max(0, Math.sin(wave)) ** 2;
          drawPlantSprite(art, Math.abs(position) < 0.13 ? young : mature, x + position * rootSpread, y + Math.abs(position) * 2.5,
            dx, -Math.cos(angle) * length, width, glint, shadow);
        }
      }
      art.globalAlpha = opacity;
    }

    function drawAttachedPlants(art, time, transmission, rays) {
      for (const [x, y, width, height, tilt] of driftwoodMoss) {
        const shift = Math.sin(time * 1.06 + x * 0.078);
        const direction = tilt < 0 ? -1 : 1;
        const glint = transmission * Math.max(0, shift) * (0.1 + 0.21 * waterLightAt(x, y, rays));
        drawPlantSprite(art, plantTiles.moss, x + direction * width * 0.22, y - 1,
          direction * height * (0.43 + shift * 0.14), height * (1.05 + shift * 0.12), direction * 1.15, glint);
      }
      drawPlantFan(art, time, fernPlants, transmission, rays);
      if (art.beginPath) {
        art.strokeStyle = '#577760';
        art.lineWidth = 2.1;
        for (const [x, y, size] of buceRoots) {
          art.beginPath();
          art.moveTo(x - size * 0.22, y + 3);
          art.quadraticCurveTo(x, y - 3, x + size * 0.24, y + 2);
          art.stroke();
        }
      }
      drawPlantFan(art, time, bucePlants, transmission, rays);
    }

    function drawSubstrate(art, scatter) {
      const soil = art.createLinearGradient(0, 507, 0, HEIGHT);
      soil.addColorStop(0, '#72816b');
      soil.addColorStop(0.46, '#4d6259');
      soil.addColorStop(1, '#2c4549');
      art.fillStyle = soil;
      art.fill(sandOutline);

      const sandPath = new Path2D('M501 523 C468 539 449 543 433 558 C415 574 460 588 411 608 ' +
        'L734 608 C644 585 572 581 527 565 C493 552 496 543 520 525 Z');
      const sand = art.createLinearGradient(0, 529, 0, HEIGHT);
      sand.addColorStop(0, '#c2bd95');
      sand.addColorStop(0.53, '#aaa27e');
      sand.addColorStop(1, '#807b61');

      art.save();
      art.clip(sandOutline);
      art.strokeStyle = '#87927a';
      art.lineWidth = 11;
      art.stroke(sandPath);
      art.fillStyle = sand;
      art.fill(sandPath);
      const sandColors = ['#ddd3a66b', '#f2deae58', '#635e4d85', '#554e41a0'];
      const soilColors = ['#8c9d819c', '#293d41a1', '#a9ab8390', '#334a51a8'];
      for (let index = 0; index < 2360; index++) {
        const x = scatter(0, WIDTH);
        const y = scatter(513, HEIGHT);
        const bright = art.isPointInPath(sandPath, x, y);
        const radius = scatter(0.34, bright ? 1.95 : 2.95);
        const palette = bright ? sandColors : soilColors;
        ellipse(art, x, y, radius, radius * scatter(0.42, 0.82), palette[index % palette.length], scatter(-0.5, 0.5));
      }
      for (const [x, y, length] of [[474, 552, 27], [497, 564, 41], [552, 581, 55], [471, 587, 35], [603, 588, 57]]) {
        art.strokeStyle = '#eee0b244';
        art.lineWidth = 1.2;
        art.beginPath();
        art.moveTo(x, y);
        art.quadraticCurveTo(x + length * 0.48, y - 4, x + length, y + 1.5);
        art.stroke();
      }
      art.restore();
    }

    const sceneScale = 2;

    function makeScenery() {
      const scene = document.createElement('canvas');
      scene.width = WIDTH * sceneScale;
      scene.height = HEIGHT * sceneScale;
      const art = scene.getContext('2d');
      art.scale(sceneScale, sceneScale);
      const scatter = sceneryRandom(67431);
      const water = art.createLinearGradient(0, 0, 0, HEIGHT);
      water.addColorStop(0, '#57a5a0');
      water.addColorStop(0.2, '#237681');
      water.addColorStop(0.67, '#164c60');
      water.addColorStop(1, '#153944');
      art.fillStyle = water;
      art.fillRect(0, 0, WIDTH, HEIGHT);

      const glow = art.createRadialGradient(365, 0, 12, 395, 40, 510);
      glow.addColorStop(0, '#daf9cf89');
      glow.addColorStop(0.48, '#9fe6ce32');
      glow.addColorStop(1, '#98e4be00');
      art.fillStyle = glow;
      art.fillRect(0, 0, WIDTH, HEIGHT);
      const shade = art.createRadialGradient(405, 120, 160, 450, 245, 620);
      shade.addColorStop(0, '#082d3800');
      shade.addColorStop(1, '#082d3880');
      art.fillStyle = shade;
      art.fillRect(0, 0, WIDTH, HEIGHT);
      art.save();
      art.globalAlpha = 0.36;
      for (const stem of distantRotala) drawRotala(art, stem, 0);
      art.restore();
      drawSubstrate(art, scatter);
      return scene;
    }

    function drawRock(art, scatter, x, y, halfWidth, height) {
      const outline = [[-1, -0.05], [-0.88, -0.49], [-0.59, -0.74], [-0.32, -1], [0.09, -0.9],
        [0.51, -0.79], [0.79, -0.42], [1, -0.03], [0.69, 0.08], [-0.63, 0.1]]
        .map(([px, py]) => [x + (px + scatter(-0.07, 0.07)) * halfWidth, y + (py + scatter(-0.09, 0.09)) * height]);
      const rock = new Path2D();
      rock.moveTo(...outline[0]);
      for (const point of outline.slice(1)) rock.lineTo(...point);
      rock.closePath();
      ellipse(art, x + halfWidth * 0.07, y + 2, halfWidth * 1.11, height * 0.25, '#18303980', 0.025);

      const stone = art.createLinearGradient(x - halfWidth * 0.4, y - height, x + halfWidth * 0.35, y);
      stone.addColorStop(0, '#959b8c');
      stone.addColorStop(0.42, '#697e7d');
      stone.addColorStop(0.76, '#4c6570');
      stone.addColorStop(1, '#344c56');
      art.fillStyle = stone;
      art.fill(rock);

      art.save();
      art.clip(rock);
      const ridge = [x + scatter(-0.31, 0.06) * halfWidth, y - 0.42 * height];
      const facets = ['#bfbe9e33', '#9daea236', '#78908241', '#a8b0a029', '#243f584a', '#203c5359'];
      for (let index = 0; index < facets.length; index++) {
        shape(art, facets[index], (p) => {
          p.moveTo(...ridge);
          p.lineTo(...outline[index + 1]);
          p.lineTo(...outline[index + 2]);
        });
      }
      const striationCount = Math.min(7, Math.ceil(height / 6));
      for (let index = 0; index < striationCount; index++) {
        const level = y - height * (0.18 + index * 0.097);
        art.strokeStyle = index % 2 ? '#d6cead5c' : '#223a4f63';
        art.lineWidth = scatter(0.38, 1.12);
        art.beginPath();
        art.moveTo(x - halfWidth * 1.1, level + height * 0.1);
        art.lineTo(x - halfWidth * 0.3, level - height * 0.12);
        art.lineTo(x + halfWidth * 0.23, level - height * 0.045);
        art.lineTo(x + halfWidth * 1.06, level - height * 0.31);
        art.stroke();
      }
      for (let index = 0; index < Math.min(160, halfWidth * height * 0.08); index++) {
        const radius = scatter(0.32, 1.48);
        ellipse(art, x + scatter(-halfWidth, halfWidth), y - scatter(0, height), radius, radius * 0.66,
          index % 3 ? '#d9d2ad37' : '#293f4f77', -0.23);
      }
      art.restore();
    }

    function drawWood(art, scatter, outline, axis, width) {
      const wood = new Path2D(outline);
      const [x, y, ax, ay, bx, by, tipX, tipY] = axis;
      const length = Math.hypot(tipX - x, tipY - y);
      const sideX = (y - tipY) / length;
      const sideY = (tipX - x) / length;
      const bark = art.createLinearGradient(x - sideX * width, y - sideY * width,
        x + sideX * width, y + sideY * width);
      bark.addColorStop(0, '#7b6c52');
      bark.addColorStop(0.41, '#90765c');
      bark.addColorStop(0.68, '#594f44');
      bark.addColorStop(1, '#344049');
      art.fillStyle = bark;
      art.fill(wood);
      art.save();
      art.clip(wood);
      const grain = ['#262f3b9f', '#bca17e82', '#c5a98150', '#333944a2', '#5d514aa0'];
      for (let index = 0; index < Math.round(width * 1.6); index++) {
        const offset = scatter(-width, width);
        const kink = scatter(-width * 0.37, width * 0.37);
        art.strokeStyle = grain[index % grain.length];
        art.lineWidth = scatter(0.44, 2.1);
        art.beginPath();
        art.moveTo(x + offset * sideX, y + offset * sideY);
        art.bezierCurveTo(ax + (offset + kink) * sideX, ay + (offset + kink) * sideY,
          bx + offset * sideX * 0.63, by + offset * sideY * 0.63,
          tipX + offset * sideX * 0.08, tipY + offset * sideY * 0.08);
        art.stroke();
      }
      art.restore();
      art.strokeStyle = '#403f3a9c';
      art.lineWidth = 1.1;
      art.stroke(wood);
    }

    function drawMoss(art, scatter, x, y, halfWidth, height, angle) {
      art.save();
      art.translate(x, y);
      art.rotate(angle);
      ellipse(art, 0, 1, halfWidth, height * 0.32, '#315447a5');
      for (let index = 0; index < 12; index++) {
        const offset = scatter(-0.88, 0.88);
        const direction = index % 2 ? 1 : -1;
        const span = halfWidth * scatter(0.32, 0.87);
        const lift = -height * (1 - offset ** 2) * scatter(0.29, 0.8);
        drawPlantSprite(art, plantTiles.moss, halfWidth * offset, scatter(-2, 3), span * direction, lift, direction * 1.28);
      }
      art.restore();
    }

    const woodLayerTop = 256;
    function makeHardscape() {
      const layer = document.createElement('canvas');
      layer.width = WIDTH * sceneScale;
      layer.height = (HEIGHT - woodLayerTop) * sceneScale;
      const art = layer.getContext('2d');
      art.scale(sceneScale, sceneScale);
      art.translate(0, -woodLayerTop);
      const scatter = sceneryRandom(93829);
      for (const rock of [[62, 541, 61, 62], [227, 551, 73, 62], [316, 546, 38, 34], [380, 554, 32, 16],
        [611, 547, 34, 21], [708, 544, 58, 50], [796, 541, 59, 69], [924, 540, 72, 50]]) {
        drawRock(art, scatter, ...rock);
      }

      ellipse(art, 174, 556, 131, 15, '#20323876');
      ellipse(art, 829, 550, 94, 13, '#20323866');
      const branches = [
        ['M160 501 C130 478 108 462 74 448 Q43 438 23 406 L8 389 L30 399 Q57 416 80 423 ' +
          'C113 434 144 451 173 478 Z', [164, 494, 117, 451, 48, 436, 12, 393], 17],
        ['M147 524 Q108 510 73 520 Q45 526 25 552 Q70 533 107 538 Q138 539 160 550 Z',
          [156, 537, 109, 512, 65, 527, 25, 552], 13],
        ['M176 465 C203 442 223 432 251 424 C285 413 316 433 353 410 L375 395 L361 421 ' +
          'C331 452 287 438 259 444 Q217 457 182 494 Z', [182, 479, 227, 422, 314, 451, 373, 396], 22],
        ['M100 566 Q131 548 144 521 C155 486 161 465 192 437 Q221 408 225 391 C232 367 245 344 264 325 ' +
          'Q286 305 319 273 L310 310 Q298 324 281 340 C266 361 264 390 253 421 Q246 442 215 471 ' +
          'C197 491 197 521 231 530 Q265 537 284 550 Q243 547 215 550 Q191 557 173 570 Z',
          [142, 575, 165, 515, 265, 412, 316, 277], 43],
        ['M215 444 C249 414 274 391 280 365 L277 335 L291 359 Q292 388 270 420 Q251 446 228 460 Z',
          [221, 454, 253, 421, 294, 375, 277, 339], 13],
        ['M845 544 Q846 514 823 502 C792 489 773 470 754 449 Q731 430 709 424 L690 413 Q733 415 760 439 ' +
          'C792 462 811 468 840 476 Q879 493 891 547 Z', [864, 555, 865, 468, 756, 478, 697, 415], 33],
        ['M830 502 Q804 473 824 449 Q849 417 877 401 L891 380 L888 405 Q851 443 845 464 Q839 482 854 494 Z',
          [842, 496, 815, 453, 873, 424, 890, 385], 17],
        ['M844 518 Q801 505 774 514 Q749 518 719 542 Q798 521 840 541 Z',
          [839, 531, 795, 507, 759, 523, 720, 541], 12],
      ];
      for (const [outline, axis, width] of branches) drawWood(art, scatter, outline, axis, width);
      for (const [x, y, rx, ry, angle] of [[175, 500, 5.8, 10, 0.64], [232, 444, 5, 9, 0.84], [277, 433, 6, 3.3, -0.22],
        [259, 354, 3.5, 8, 0.45], [811, 485, 8.5, 4.3, 0.45], [844, 446, 3.8, 7.5, 0.55]]) {
        ellipse(art, x, y, rx, ry, '#3c3b37b4', angle);
        ellipse(art, x - 1, y - 0.6, rx * 0.5, ry * 0.64, '#bd98677d', angle);
        ellipse(art, x - 0.8, y - 0.6, rx * 0.23, ry * 0.33, '#3c3b37b4', angle);
      }
      for (const patch of [...driftwoodMoss, [213, 515, 30, 13, 0.12], [710, 514, 29, 13, -0.28]]) {
        drawMoss(art, scatter, ...patch);
      }
      art.strokeStyle = '#577760';
      art.lineWidth = 2.1;
      for (const [x, y, size] of buceRoots) {
        art.beginPath();
        art.moveTo(x - size * 0.22, y + 3);
        art.quadraticCurveTo(x, y - 3, x + size * 0.24, y + 2);
        art.stroke();
      }
      return layer;
    }

    const foregroundTop = 518;
    function makeForeground() {
      const layer = document.createElement('canvas');
      layer.width = WIDTH * sceneScale;
      layer.height = (HEIGHT - foregroundTop) * sceneScale;
      const art = layer.getContext('2d');
      art.scale(sceneScale, sceneScale);
      art.translate(0, -foregroundTop);
      const scatter = sceneryRandom(19863);
      for (const rock of [[28, 581, 40, 26], [88, 573, 41, 24], [144, 584, 53, 31], [205, 573, 32, 19],
        [271, 582, 44, 25], [354, 579, 28, 14], [413, 580, 12, 8], [679, 582, 18, 11], [739, 581, 36, 29],
        [806, 581, 42, 24], [862, 574, 34, 22], [917, 587, 53, 36], [953, 574, 27, 24]]) {
        drawRock(art, scatter, ...rock);
      }
      const carpet = [[31, 582, 32, 9], [120, 583, 50, 8], [222, 574, 41, 7], [291, 586, 43, 8],
        [386, 580, 32, 6], [682, 573, 34, 6], [744, 580, 35, 8], [818, 586, 43, 9], [906, 578, 52, 9], [957, 591, 24, 6]];
      for (const [center, depth, spread, density] of carpet) {
        for (let runner = 0; runner < density; runner++) {
          const x = center + scatter(-spread, spread);
          const y = depth + scatter(-7, 10);
          const direction = runner % 2 ? 1 : -1;
          const growth = scatter(22, 44) * (0.74 + (y - 546) / 98);
          ellipse(art, x + direction * growth * 0.33, y + 1, growth * 0.44, 2.7, '#27464177');
          drawPlantSprite(art, plantTiles.hydrocotyle, x, y, growth * direction, scatter(-7, -1), direction * scatter(0.89, 1.31));
        }
      }
      for (const patch of [[82, 557, 27, 10, -0.08], [139, 563, 22, 7, 0.08], [265, 564, 18, 9, -0.12],
        [348, 571, 16, 8, 0.17], [730, 561, 21, 10, -0.12], [805, 564, 22, 8, -0.04], [920, 564, 26, 10, 0.2]]) {
        drawMoss(art, scatter, ...patch);
      }
      return layer;
    }

    let scenery = makeScenery();
    let hardscape = makeHardscape();
    let foreground = makeForeground();

    const plantImage = new Image();
    plantImage.addEventListener('load', () => {
      const atlas = document.createElement('canvas');
      atlas.width = plantImage.naturalWidth;
      atlas.height = plantImage.naturalHeight;
      atlas.getContext('2d').drawImage(plantImage, 0, 0);
      plantTexture = atlas;
      plantReflectionTexture = tintSilhouette(atlas, '#d3f5b6');
      plantShadowTexture = tintSilhouette(atlas, '#142d42');
      const prevScenery = scenery;
      const prevHardscape = hardscape;
      const prevForeground = foreground;
      scenery = makeScenery();
      hardscape = makeHardscape();
      foreground = makeForeground();
      onPlantsLoaded?.({ prevScenery, prevHardscape, prevForeground });
    }, { once: true });
    plantImage.src = 'water-plants.svg';

    const groundShadowTop = 526;
    const groundShadowArt = makeLightingLayer(WIDTH / 2, (HEIGHT - groundShadowTop) / 2);
    let groundShadowTick = -1;
    let groundShadowTexture = null;
    const fishShadow = makeLightingLayer(64, 64);
    const shadowFalloff = fishShadow.createRadialGradient(32, 32, 1, 32, 32, 32);
    shadowFalloff.addColorStop(0, '#112b3ecf');
    shadowFalloff.addColorStop(0.48, '#112b3e66');
    shadowFalloff.addColorStop(1, '#112b3e00');
    fishShadow.fillStyle = shadowFalloff;
    fishShadow.fillRect(0, 0, 64, 64);

    function makeBubbleSprite() {
      const art = makeLightingLayer(60, 60);
      const glass = art.createRadialGradient(20, 17, 1, 30, 30, 26);
      glass.addColorStop(0, '#dbfff425');
      glass.addColorStop(0.58, '#a3ebe808');
      glass.addColorStop(0.85, '#559bb528');
      glass.addColorStop(1, '#9de2df68');
      ellipse(art, 30, 30, 26, 26, glass);

      const rim = art.createLinearGradient(10, 7, 49, 53);
      rim.addColorStop(0, '#d2fff0e8');
      rim.addColorStop(0.43, '#a9e7e296');
      rim.addColorStop(0.75, '#4279916e');
      rim.addColorStop(1, '#b7f3e3a1');
      art.strokeStyle = rim;
      art.lineWidth = 2.8;
      art.stroke();

      art.lineCap = 'round';
      art.strokeStyle = '#effff1d2';
      art.lineWidth = 3.1;
      art.beginPath();
      art.moveTo(11.7, 26);
      art.bezierCurveTo(13, 22, 18, 14, 25, 12);
      art.stroke();
      ellipse(art, 18, 17, 2.9, 1.55, '#f6fff4de', -0.72);
      art.strokeStyle = '#affff296';
      art.lineWidth = 1.65;
      art.beginPath();
      art.moveTo(35, 49);
      art.quadraticCurveTo(44, 47, 47, 39);
      art.stroke();
      return art.canvas;
    }

    const bubbleSprite = makeBubbleSprite();
    const bubbleAcceleration = 0.062;
    const bubbleRiseScale = 1 + bubbleAcceleration * Math.expm1(-1 / bubbleAcceleration);

    function makeBubbles() {
      const scatter = sceneryRandom(194117);
      const outlets = [
        { x: 206, y: 556, count: 12, spread: 9, drift: 38 },
        { x: 847, y: 555, count: 9, spread: 10, drift: -32 },
        { x: 684, y: 554, count: 4, spread: 6, drift: 23 },
        ...[4, 8, 10, 13, 16, 20].map((index, source) => {
          const stem = movingRotala[index];
          return { x: stem.x + stem.lean, y: stem.y - stem.height * 1.05, count: source % 3 === 1 ? 2 : 1,
            spread: 1.2, drift: source < 3 ? 21 : -19, stem };
        }),
      ];
      return outlets.flatMap(({ x, y, count, spread, drift, stem }, source) =>
        Array.from({ length: count }, (_, index) => {
          const radius = stem ? scatter(1.6, 2.9) : 1.7 + 4.6 * scatter(0, 1) ** 1.5;
          const speed = stem ? 33 + radius * 8 + scatter(-3, 5) : 45 + radius * 13 + scatter(-6, 9);
          const hold = stem ? scatter(0.48, 1.12) : scatter(0.04, 0.16);
          const rise = (y - waterSurfaceY(x, 0)) / speed;
          const pop = 0.36 + radius * 0.051;
          const cycle = hold + rise + pop + (stem ? scatter(1.9, 5) : scatter(0.34, 1.47));
          const offset = (((index + scatter(0.12, 0.84)) / count + source * 0.19) % 1) * cycle;
          const phase = scatter(0, Math.PI * 2);
          return { x: x + scatter(-spread, spread), y: y + (stem ? 0 : scatter(-3, 3)), radius, hold, rise, pop, cycle, offset, phase,
            drift: drift + scatter(-13, 13), wobble: scatter(2.2, 4.8), stem, front: index % 4 === 1 };
        }));
    }

    const bubbles = makeBubbles();
    const particles = Array.from({ length: 67 }, () => ({
      x: random(0, WIDTH),
      y: random(31, 541),
      radius: random(0.48, 1.67),
      speed: random(1.4, 5.7),
      phase: random(0, Math.PI * 2),
    }));
    const stains = Array.from({ length: 33 }, (_, index) => ({
      x: index % 2 === 0 ? random(0, 122) : random(WIDTH - 122, WIDTH),
      y: random(17, HEIGHT - 15),
      radius: random(7, 41),
    }));

    function drawWaterParticles(time, transmission) {
      const ctx = getContext();
      ctx.save();
      for (const { x, y, radius, speed, phase } of particles) {
        const driftX = (x + time * speed + Math.sin(time * 0.33 + phase) * 11 + WIDTH) % WIDTH;
        const driftY = y + Math.cos(time * 0.42 + phase) * (4 + speed);
        ctx.globalAlpha = (0.13 + 0.17 * transmission) * (0.64 + 0.36 * Math.sin(phase + time * 0.68));
        ellipse(ctx, driftX, driftY, radius, radius * 0.72, '#b4f0d9', 0.22);
      }
      ctx.restore();
    }

    function drawBubbleRipple(x, y, size, progress, visibility) {
      const ctx = getContext();
      const radius = size * (1.02 + 3.5 * progress) + 3 * progress;
      ctx.globalAlpha = visibility * (1 - progress) ** 1.52 * 0.86;
      ctx.lineWidth = 0.72 + size * 0.055;
      ctx.strokeStyle = '#d2fff0';
      ctx.beginPath();
      ctx.ellipse(x, y, radius, 0.28 + radius * 0.22, 0, 0, Math.PI * 2);
      ctx.stroke();
      if (progress > 0.21 && size > 2.4) {
        ctx.globalAlpha *= 0.45;
        ctx.beginPath();
        ctx.ellipse(x, y, radius * 0.66, 0.27 + radius * 0.14, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    function drawBubbles(time, transmission, rays, front, art = getContext()) {
      const ctx = getContext();
      art.save();
      for (const bubble of bubbles) {
        if (bubble.front !== front) continue;
        const age = (time + bubble.offset) % bubble.cycle;
        const popAge = age - bubble.hold - bubble.rise;
        if (popAge >= bubble.pop) continue;

        const travel = clamp(age - bubble.hold, 0, bubble.rise);
        const progress = travel / bubble.rise;
        const rise = (progress + bubbleAcceleration * Math.expm1(-progress / bubbleAcceleration)) / bubbleRiseScale;
        const surfaceTime = time - Math.max(0, popAge);
        let sourceX = bubble.x;
        let sourceY = bubble.y;
        if (bubble.stem) {
          const { x, height, frequency, phase, style } = bubble.stem;
          const releaseTime = surfaceTime - travel;
          const sourceSway = rotalaSway(x, height * style.flexibility, releaseTime * frequency + phase, releaseTime);
          sourceX += sourceSway;
          sourceY += sourceSway ** 2 / height;
        }
        const sway = Math.sin(bubble.phase + travel * bubble.wobble) - Math.sin(bubble.phase);
        const x = sourceX + bubble.drift * rise + sway * (1.2 + 12 * rise);
        const surface = waterSurfaceY(x, surfaceTime);
        const y = sourceY + (surface - sourceY) * rise;
        const light = waterLightAt(x, y, rays);
        const visibility = (front ? 0.91 : 0.78) * Math.min(1, 0.47 + 0.48 * transmission + 0.27 * light);
        if (popAge >= 0) {
          if (art === ctx) drawBubbleRipple(x, surface, bubble.radius, popAge / bubble.pop, visibility);
          else drawGpuRipple(art, x, surface, bubble.radius, popAge / bubble.pop, visibility);
          continue;
        }

        const forming = Math.min(1, age / bubble.hold);
        const diameter = bubble.radius * (0.48 + 0.52 * forming + 0.15 * rise) * (60 / 26);
        const squeeze = Math.max(0, (rise - 0.95) / 0.05);
        const wobble = 0.10 * Math.sin(bubble.phase + travel * bubble.wobble * 1.54) * forming;
        const width = diameter * (1 + wobble + 0.22 * squeeze);
        const height = diameter * (1 - wobble - 0.29 * squeeze);
        art.globalAlpha = visibility * (0.38 + 0.62 * forming);
        art.drawImage(bubbleSprite, x - width / 2, y - height / 2, width, height);
      }
      art.restore();
    }

    function drawGroundShadows(transmission, rays) {
      const ctx = getContext();
      const game = getGame();
      const sampledTick = game.tick - game.tick % 3;
      if (sampledTick !== groundShadowTick || groundShadowTexture !== plantShadowTexture) {
        const art = groundShadowArt;
        art.clearRect(0, 0, art.canvas.width, art.canvas.height);
        art.save();
        art.scale(0.5, 0.5);
        art.translate(0, -groundShadowTop);
        art.transform(1, 0, -0.28, 0.13, 0.28 * BED, 577 - 0.13 * BED);
        const time = sampledTick / STEPS_PER_SECOND;
        drawPlantFan(art, time, fernPlants, 0, rays, true);
        drawPlantFan(art, time, bucePlants, 0, rays, true);
        art.restore();
        groundShadowTick = sampledTick;
        groundShadowTexture = plantShadowTexture;
      }

      ctx.save();
      ctx.clip(sandOutline);
      ctx.globalAlpha = 0.27 * transmission;
      ctx.drawImage(groundShadowArt.canvas, 0, groundShadowTop, WIDTH, HEIGHT - groundShadowTop);
      for (const fish of game.fish) {
        const altitude = BED - fish.y;
        const proximity = clamp(1 - altitude / 183, 0, 1);
        if (proximity === 0) continue;
        const size = fishScale(fish) * speciesById.get(fish.species).size;
        const width = (50 + altitude * 0.23) * size;
        const depth = 11 + altitude * 0.12;
        const x = fish.x + altitude * 0.24;
        ctx.globalAlpha = transmission * proximity ** 1.55 * 0.52;
        ctx.drawImage(fishShadow.canvas, x - width / 2, 574 - depth / 2, width, depth);
      }
      ctx.restore();
    }

    return {
      get scenery() { return scenery; },
      get hardscape() { return hardscape; },
      get foreground() { return foreground; },
      woodLayerTop,
      foregroundTop,
      groundShadowTop,
      sandOutline,
      fishShadow,
      movingRotala,
      particles,
      stains,
      fernPlants,
      bucePlants,
      waterRays,
      waterLightAt,
      waterSurfaceY,
      drawWaterLighting,
      drawSandLighting,
      drawRotala,
      drawPlantFan,
      drawAttachedPlants,
      drawGroundShadows,
      drawWaterParticles,
      drawBubbleRipple,
      drawBubbles,
    };
  }

  return { makeLightingLayer, create };
})();

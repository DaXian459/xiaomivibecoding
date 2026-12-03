'use strict';

const MarineAquarium = (() => {
  const width = 960;
  const height = 600;
  const seabed = 538;
  const stepsPerSecond = AquariumEconomy.stepsPerSecond;
  const stepMs = 1000 / stepsPerSecond;
  const feedInterval = Math.round(stepsPerSecond * 0.85);
  const pelletLimit = 15;
  const pelletsPerFeed = TankMotion.pelletsPerFeed;
  const twoPi = Math.PI * 2;
  const speciesById = new Map([
    { id: 'clown', name: '小丑鱼', sprite: 37, color: '#f48642', size: 0.78, speed: 67,
      habits: '在海葵附近短距离来回游动，常靠近同伴。', traits: '橙色鱼身上有三道白横带，鳍缘为深色。',
      swim: { depth: 398, spread: 44, home: { x: 324, range: 115 }, habitat: 'cover', attraction: 0.50, alignment: 0.35, burst: 0.31 },
      tailRoot: -20, tailSwing: 0.24, flex: 3.8 },
    { id: 'blueTang', name: '蓝倒吊', sprite: 38, color: '#3879dc', size: 0.87, speed: 97,
      habits: '常在礁石上方开阔水域巡游，游速较快。', traits: '蓝色鱼身配有黑色弧纹和醒目的黄尾。',
      swim: { depth: 227, spread: 66, attraction: 0.69, alignment: 0.60, burst: 0.36 },
      tailRoot: -22, tailSwing: 0.25, flex: 3.15 },
    { id: 'yellowTang', name: '黄金吊', sprite: 39, color: '#efbe27', size: 0.79, speed: 81,
      habits: '沿珊瑚礁边缘巡游，在中下层水域往返。', traits: '身体侧扁，体色明黄，尾柄附近有浅色标记。',
      swim: { depth: 355, spread: 62, home: { x: 620, range: 195 }, attraction: 0.26, alignment: 0.19, burst: 0.24 },
      tailRoot: -21, tailSwing: 0.23, flex: 3.05 },
  ].map(species => [species.id, species]));
  const motion = TankMotion.create({ width, bed: seabed, speciesById, stepsPerSecond, foodLife: 10 * stepsPerSecond });

  function ellipse(art, x, y, rx, ry, color) {
    art.fillStyle = color;
    art.beginPath();
    art.ellipse(x, y, rx, ry, 0, 0, twoPi);
    art.fill();
  }

  function noiseGenerator() {
    let state = 5231;
    return () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  return function createMarineAquarium(view, { fishIcon, createFishTraits, drawSwimmingFish, drawPellets }) {
    const canvas = view.querySelector('#marine-canvas');
    const art = canvas.getContext('2d');
    const feedButton = view.querySelector('#marine-feed');
    const feedback = view.querySelector('#marine-feedback');
    const roster = view.querySelector('#marine-list');
    const foodCount = view.querySelector('#marine-food-count');
    const fish = [
      { species: 'clown', x: 385, y: 409, growth: 77, angle: 0.2 },
      { species: 'clown', x: 428, y: 380, growth: 41, angle: Math.PI },
      { species: 'clown', x: 205, y: 436, growth: 20, angle: -0.1 },
      { species: 'blueTang', x: 745, y: 220, growth: 90, angle: Math.PI - 0.18 },
      { species: 'blueTang', x: 430, y: 275, growth: 40, angle: -0.09 },
      { species: 'yellowTang', x: 786, y: 354, growth: 78, angle: Math.PI },
    ].map((item, index) => motion.addMotion({ ...item, id: index + 1, hunger: 30 }, 0));
    const state = { fish, food: [], tick: 0 };
    const random = noiseGenerator();
    const particles = Array.from({ length: 65 }, () => ({
      x: random() * width, y: random() * height, size: 0.4 + random() * 1.25, speed: 3 + random() * 10,
    }));
    let lastFrame = null;
    let remainder = 0;
    let readyAt = 0;
    for (const species of speciesById.values()) {
      const row = document.createElement('li');
      row.className = 'fish-card';
      const heading = document.createElement('div');
      heading.className = 'fish-card-header';
      const name = document.createElement('h3');
      name.textContent = species.name;
      heading.append(fishIcon(species, 2), name);
      row.append(heading, createFishTraits(row, species));
      roster.append(row);
    }
    view.querySelector('#marine-fish-count').textContent = fish.length;
    view.querySelector('#marine-species-count').textContent = speciesById.size;

    function canFeed() {
      return Boolean(art) && state.tick >= readyAt && state.food.length <= pelletLimit - pelletsPerFeed;
    }

    function renderControls() {
      const text = `${state.food.length} / ${pelletLimit}`;
      if (foodCount.textContent !== text) foodCount.textContent = text;
      const disabled = !canFeed();
      if (feedButton.disabled !== disabled) feedButton.disabled = disabled;
    }
    renderControls();

    function feed(x = 0.5, y = 0.37) {
      if (view.hidden || document.hidden || !canFeed()) return;
      motion.dropFood(state, x * width, y * height);
      readyAt = state.tick + feedInterval;
      feedback.textContent = `已投下 ${pelletsPerFeed} 粒鱼食。`;
      renderControls();
    }
    feedButton.addEventListener('click', () => feed());

    const swimRunner = MotionRuntime.runner(motion, 'marine');
    function render(timestamp, pointer) {
      if (!art || !canvas.clientWidth) return;
      if (lastFrame !== null) remainder += Math.min(50, timestamp - lastFrame);
      lastFrame = timestamp;
      while (remainder >= stepMs) {
        if (!swimRunner.advance(state, pointer, remainder < 2 * stepMs)) break;
        remainder -= stepMs;
      }

      MotionRuntime.draw(drawScene);
    }

    function drawScene() {
      const time = state.tick / stepsPerSecond;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixelsWide = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const pixelsHigh = Math.max(1, Math.round(canvas.clientHeight * dpr));
      const canvasScale = Math.max(pixelsWide / width, pixelsHigh / height);
      if (canvas.width !== pixelsWide || canvas.height !== pixelsHigh) {
        canvas.width = pixelsWide;
        canvas.height = pixelsHigh;
      }
      art.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
      art.clearRect(0, 0, width, height);
      for (const particle of particles) {
        const y = (particle.y + height - time * particle.speed % height) % height;
        const x = particle.x + Math.sin(time * 0.47 + particle.x) * 9;
        ellipse(art, x, y, particle.size, particle.size, '#c7f9ec54');
      }
      for (const swimmer of fish) {
        const brightness = 1 - swimmer.y / height;
        const facing = swimmer.facing < 0 ? -1 : 1;
        const reflection = {
          center: 29 * Math.sin(time * 1.14 + swimmer.x * 0.051) * facing,
          strength: 0.23 + 0.39 * brightness,
        };
        drawSwimmingFish(art, swimmer, speciesById.get(swimmer.species), reflection, canvasScale, time);
      }
      drawPellets(art, state.food);
      renderControls();
    }

    function pause() {
      swimRunner.cancel();
      lastFrame = null;
      remainder = 0;
    }

    return { canvas, fish, speciesById, feed, render, pause };
  };
})();

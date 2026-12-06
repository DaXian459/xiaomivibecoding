(() => {
  'use strict';

  let tankGpu, gpuAttempted = false;
  const WIDTH = 960;
  const HEIGHT = 600;
  const BED = 563;
  const economy = AquariumEconomy;
  const STEPS_PER_SECOND = economy.stepsPerSecond;
  const STEP_MS = 1000 / STEPS_PER_SECOND;
  const SAVE_INTERVAL = 10 * STEPS_PER_SECOND;
  const FOOD_LIFE = economy.foodLife;
  const FOOD_LIMIT = 12;
  const FOOD_PER_FEED = TankMotion.pelletsPerFeed;
  const SAVE_KEY = 'my-aquarium.save';
  const SAVE_VERSION = 3;
  const COOLDOWN = { feed: STEPS_PER_SECOND, water: 5 * STEPS_PER_SECOND, clean: 5 * STEPS_PER_SECOND };
  const fishColorTints = [null, '#ffbf805e', '#80ddf65c', '#80599758'];
  const { SPECIES, habitNames, photoCategories, speciesVideos } = AquariumSpeciesData;
  const makeLightingLayer = AquariumScenery.makeLightingLayer;
  const speciesById = new Map(SPECIES.map((species) => [species.id, species]));
  const speciesOrder = [...speciesById.keys()];
  const canvas = document.getElementById('tank');
  const ctx = canvas.getContext('2d');
  const fishList = document.getElementById('fish-list');
  const shopList = document.getElementById('shop-list');
  const feedback = document.getElementById('feedback');
  const storageNotice = document.getElementById('storage-notice');
  const stats = {
    coins: document.getElementById('coins'),
    water: document.getElementById('water'),
    clean: document.getElementById('cleanliness'),
    capacity: document.getElementById('capacity'),
    variety: document.getElementById('shop-variety'),
  };
  const controls = {
    feed: { button: document.getElementById('feed'), detail: document.getElementById('feed-detail'), hint: '3 粒鱼食' },
    water: { button: document.getElementById('change-water'), detail: document.getElementById('water-detail'), hint: '补满水质' },
    clean: { button: document.getElementById('clean'), detail: document.getElementById('clean-detail'), hint: '清除污渍' },
  };
  const debugControls = {
    toggle: document.getElementById('debug-toggle'),
    panel: document.getElementById('debug-panel'),
    time: document.getElementById('debug-time'),
    food: document.getElementById('debug-food'),
    adults: document.getElementById('debug-adults'),
    pause: document.getElementById('debug-pause'),
    step: document.getElementById('debug-step'),
    speed: document.getElementById('debug-speed'),
    coins: document.getElementById('debug-coins'),
    growth: document.getElementById('debug-growth'),
    dirty: document.getElementById('debug-dirty'),
    forceGlow: document.getElementById('debug-force-glow'),
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const statValue = (value) => Math.round(clamp(value, 0, 100) * 100) / 100;
  const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const whole = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  const random = (min, max) => min + Math.random() * (max - min);
  const { fishScale } = TankMotion;
  const formatStat = (value) => Number(value.toFixed(2)).toString();
  const grazingSpots = [[92, 461], [151, 492], [221, 443], [294, 444], [339, 510],
    [706, 490], [761, 454], [817, 476], [888, 503], [926, 458]];

  const motion = TankMotion.create({
    width: WIDTH, bed: BED, speciesById, grazingSpots, stepsPerSecond: STEPS_PER_SECOND, foodLife: FOOD_LIFE,
  });

  function createFish(id, species, tick, x = random(235, 725), y, angle = random(-Math.PI, Math.PI)) {
    const { depth, spread } = speciesById.get(species).swim;
    y ??= depth + random(-spread, spread) * 0.72;
    return motion.addMotion({ id, species, x, y, angle, hunger: 20, health: 100, growth: 0, adult: false }, tick);
  }

  function initialGame() {
    return {
      tick: 0,
      coins: 30,
      water: 100,
      clean: 100,
      ...economy.fields(Date.now()),
      readyAt: { feed: 0, water: 0, clean: 0 },
      fish: [createFish(1, 'guppy', 0, 305, 225, 0.25), createFish(2, 'guppy', 0, 640, 340, Math.PI + 0.18)],
      food: [],
    };
  }

  let loadNotice = '';
  let storageAvailable = true;
  let lastSnapshot = null;
  let upgradingBreeding = false;

  function validGame(game, version) {
    if (!game || !whole(game.tick, 0, Number.MAX_SAFE_INTEGER - 2e6) ||
        !whole(game.coins, 0, Number.MAX_SAFE_INTEGER) || !between(game.water, 0, 100) ||
        !between(game.clean, 0, 100) || !Array.isArray(game.fish) ||
        !Array.isArray(game.food) || game.food.length > FOOD_LIMIT || !game.readyAt) return false;
    const capacity = version === 1 || game.capacity === undefined ? economy.initialCapacity : game.capacity;
    if (!economy.capacityLevels.includes(capacity) || game.fish.length > capacity) return false;

    function validFish(fish) {
      return fish && whole(fish.id, 1, Number.MAX_SAFE_INTEGER) && speciesById.has(fish.species) &&
        between(fish.x, 0, WIDTH) && between(fish.y, 0, HEIGHT) && between(fish.angle, -2 * Math.PI, 2 * Math.PI) &&
        between(fish.hunger, 0, 100) && between(fish.health, 0, 100) && between(fish.growth, 0, 100) &&
        (fish.colorVariant === undefined || whole(fish.colorVariant, 0, fishColorTints.length - 1)) &&
        (fish.glow === undefined || typeof fish.glow === 'boolean') &&
        (fish.glowColor === undefined || (fish.glow === true && economy.glowColors.includes(fish.glowColor))) &&
        fish.adult === (fish.growth === 100);
    }
    const foodValid = game.food.every(food => food && between(food.x, 0, WIDTH) && between(food.y, 0, BED) &&
      between(food.speed, 18, 36) && between(food.phase, 0, 2 * Math.PI) &&
      whole(food.born, Math.max(0, game.tick - FOOD_LIFE + 1), game.tick));
    if (!foodValid || !game.fish.every(validFish) ||
        !Object.keys(COOLDOWN).every(key => whole(game.readyAt[key], 0, game.tick + COOLDOWN[key]))) return false;

    if (version === 1) return game.fish.length >= 2 &&
      game.fish.every((fish, i) => fish.id === i + 1 && whole(fish.healthySteps, 0, 1799)) &&
      game.adultCount === game.fish.filter(fish => fish.adult).length;

    if ((version !== 2 && version !== SAVE_VERSION) || !Array.isArray(game.reserve) ||
        !game.reserve.every(fish => validFish(fish) && (version === SAVE_VERSION || fish.adult)) || !Array.isArray(game.catalog) ||
        !game.catalog.every(id => speciesById.has(id)) || new Set(game.catalog).size !== game.catalog.length ||
        !game.exhibits || !whole(game.hall, 0, 2) || !whole(game.legacyTier, 0, 4) ||
        typeof game.feeder !== 'boolean' || typeof game.filter !== 'boolean' ||
        !whole(game.coinUnits, 0, economy.unitsPerCoin - 1) || !whole(game.savedAt, 0, Number.MAX_SAFE_INTEGER) ||
        !whole(game.nextId, 1, Number.MAX_SAFE_INTEGER)) return false;
    if (game.tankCount !== undefined &&
        (!Number.isSafeInteger(game.tankCount) || game.tankCount < 0 ||
         !game.reserve.every(fish => whole(fish.slot, 0, game.tankCount * economy.tankSize - 1)) ||
         new Set(game.reserve.map(fish => fish.slot)).size !== game.reserve.length)) return false;
    const all = [...game.fish, ...game.reserve];
    if (version === SAVE_VERSION) {
      if (!Number.isSafeInteger(game.tankCount) || !Array.isArray(game.breeding) || !whole(game.birthSeed, 0, 0xffffffff)) return false;
      const tanks = economy.tankResidents(game);
      const seen = new Set();
      for (const group of game.breeding) {
        if (!group || !whole(group.tank, 0, game.tankCount) || !speciesById.has(group.species) ||
            !whole(group.seconds, 0, Math.floor(game.tick / STEPS_PER_SECOND))) return false;
        const key = group.tank + '/' + group.species;
        if (seen.has(key) || (economy.matureCounts(tanks.get(group.tank) || [])[group.species] || 0) < 2) return false;
        seen.add(key);
      }
    }
    return new Set(all.map(fish => fish.id)).size === all.length &&
      all.every(fish => fish.id < game.nextId && (!fish.adult || game.catalog.includes(fish.species))) &&
      ['school', 'bottom'].every(key => game.exhibits[key] === null ||
        (Array.isArray(game.exhibits[key]) && game.exhibits[key].length <= capacity &&
         game.exhibits[key].every(fish => fish && whole(fish.id, 1, game.nextId - 1) && speciesById.has(fish.species))));
  }

  function loadGame() {
    upgradingBreeding = false;
    let saved;
    try {
      saved = window.localStorage.getItem(SAVE_KEY);
      lastSnapshot = saved;
    } catch {
      storageAvailable = false;
      return initialGame();
    }
    if (saved === null) return initialGame();

    try {
      const { version, game } = JSON.parse(saved);
      if (validGame(game, version)) {
        if (version === 1) {
          economy.migrate(game, Date.now());
          loadNotice = '原有鱼群、金币和育成记录已迁入展馆。';
        }
        game.capacity ??= economy.initialCapacity;
        if (game.tankCount === undefined) {
          game.tankCount = Math.ceil(game.reserve.length / economy.tankSize);
          game.reserve.forEach((fish, index) => { fish.slot = index; });
        }
        if (version === 2) Object.assign(game, economy.breedingFields());
        for (const fish of [...game.fish, ...game.reserve]) {
          if (fish.glow) fish.glowColor ??= 'jade';
        }
        upgradingBreeding = version < SAVE_VERSION;
        game.fish = game.fish.map((fish) => motion.addMotion(fish, game.tick));
        return game;
      }
    } catch {
      // A malformed snapshot is handled like an unsupported save version.
    }
    loadNotice = '存档损坏或版本不兼容，已加载初始鱼缸。';
    return initialGame();
  }

  let game = loadGame();
  let debugSession = null;

  function showStorageNotice() {
    const availability = storageAvailable ? '' : '无法使用本地存储，当前进度仅保留在本次会话中。';
    const message = [loadNotice, availability].filter(Boolean).join(' ');
    storageNotice.hidden = !message;
    setText(storageNotice, message);
  }

  function saveGame() {
    if (debugSession) return;

    const pack = ({ id, species, x, y, angle, hunger, health, growth, adult, colorVariant, glow, glowColor }) =>
      ({ id, species, x, y, angle, hunger, health, growth, adult, colorVariant, glow, glowColor });
    const snapshot = { version: SAVE_VERSION, game: { ...game, fish: game.fish.map(pack), reserve: game.reserve.map(fish => ({ ...pack(fish), slot: fish.slot })) } };
    try {
      const serialized = JSON.stringify(snapshot);
      window.localStorage.setItem(SAVE_KEY, serialized);
      lastSnapshot = serialized;
      storageAvailable = true;
    } catch {
      storageAvailable = false;
    }
    showStorageNotice();
  }

  function setText(element, value) {
    const text = String(value);
    if (element.textContent !== text) element.textContent = text;
  }

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function shape(context, color, path) {
    context.beginPath();
    path(context);
    context.closePath();
    context.fillStyle = color;
    context.fill();
  }

  function ellipse(context, x, y, rx, ry, color, rotation = 0) {
    context.fillStyle = color;
    context.beginPath();
    context.ellipse(x, y, rx, ry, rotation, 0, 2 * Math.PI);
    context.fill();
  }

  const fishTileSize = 192;
  const fishFrameSize = 80;
  const fishTileCenter = fishFrameSize / 2;
  const fishTileScale = fishTileSize / fishFrameSize;
  const fishLayers = { body: 0, tail: 1, fins: 2, pectoral: 3 };
  const fishHeadStart = 13;
  const fishBodyEdges = [-32, -23, -14, -5, 4, fishHeadStart];
  let fishTexture = null;
  // Local bounds include the longest tail at full flex; both aquariums draw sequentially.
  const poseBounds = { left: -76, top: -48, width: 120, height: 96 };
  const poseScales = [1, 1.5, 2, fishTileScale];
  const adultPoseScales = [...poseScales, 3, 4, fishTileScale * 2];
  const poseLayers = new Map();
  function poseLayerFor(pixelScale, highDetail) {
    const levels = highDetail ? adultPoseScales : poseScales;
    const scale = levels.find(level => level >= pixelScale) ?? levels[levels.length - 1];
    if (poseLayers.has(scale)) return poseLayers.get(scale);
    const art = makeLightingLayer(Math.ceil(poseBounds.width * scale), Math.ceil(poseBounds.height * scale));
    art.scale(art.canvas.width / poseBounds.width, art.canvas.height / poseBounds.height);
    art.translate(-poseBounds.left, -poseBounds.top);
    poseLayers.set(scale, art);
    return art;
  }
  const flankLight = makeLightingLayer(96, 64);
  const sheen = flankLight.createRadialGradient(48, 32, 0, 48, 32, 32);
  sheen.addColorStop(0, '#efffe48c');
  sheen.addColorStop(.42, '#dcf8e25e');
  sheen.addColorStop(.8, '#ccefe51a');
  sheen.addColorStop(1, '#ccefe500');
  flankLight.fillStyle = sheen;
  flankLight.fillRect(0, 0, 96, 64);
  const maxCachedColorTextures = 56;
  const fishColorTextures = new Map();
  let cachedTextureUnits = 0;
  const waitingFishIcons = [];
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  function glowPalette(name, back, flank, fin, light, core) {
    const art = makeLightingLayer(64, 64);
    const falloff = art.createRadialGradient(32, 32, 0, 32, 32, 32);
    falloff.addColorStop(0, core);
    falloff.addColorStop(.17, light + 'cf');
    falloff.addColorStop(.46, flank + '67');
    falloff.addColorStop(1, flank + '00');
    art.fillStyle = falloff;
    art.fillRect(0, 0, 64, 64);
    return { name, back, flank, fin, light, core, bloom: art.canvas };
  }

  const glowPalettes = {
    jade:   glowPalette('翡翠', '#227077', '#35c99a', '#6bb9a5', '#98ffe0', '#ecfff1'),
    amber:  glowPalette('琥珀', '#ad472e', '#f1a934', '#da6840', '#ffcf70', '#fff4c2'),
    rose:   glowPalette('蔷薇', '#934669', '#ed6e99', '#e49c76', '#ffadc1', '#fff0e5'),
    violet: glowPalette('紫晶', '#57488f', '#af78ec', '#7778cf', '#d6abff', '#f8eaff'),
    azure:  glowPalette('钴蓝', '#344c9a', '#548fe9', '#4cbccc', '#94dcff', '#e3fbff'),
    pearl:  glowPalette('月白', '#7583aa', '#b4c7cb', '#d0a1b9', '#ffe4cd', '#fffaf3'),
  };
  const fishImage = new Image();
  const pelletImage = new Image();
  pelletImage.src = 'assets/fish-food.svg';
  fishImage.addEventListener('load', () => {
    const layer = document.createElement('canvas');
    layer.width = fishImage.naturalWidth;
    layer.height = fishImage.naturalHeight;
    const art = layer.getContext('2d');
    art.drawImage(fishImage, 0, 0);
    shadeFishAtlas(art);
    fishTexture = layer;
    for (const { icon, species, variant, colorVariant } of waitingFishIcons) drawFishIcon(icon, species, variant, colorVariant);
    waitingFishIcons.length = 0;
  }, { once: true });
  fishImage.addEventListener('error', () => { waitingFishIcons.length = 0; }, { once: true });
  fishImage.src = 'fish-sprites.svg';

  let adultAtlasRequested = false;
  let adultAtlas = null;
  function requestAdultAtlas() {
    if (adultAtlasRequested) return;
    adultAtlasRequested = true;
    const image = new Image();
    image.onload = () => {
      // The SVG view isolates the two columns and six rows for sprites 58–69.
      const tile = fishTileSize * 2;
      const art = makeLightingLayer(8 * tile, 6 * tile);
      art.drawImage(image, 0, 0, art.canvas.width, art.canvas.height);
      shadeFishAtlas(art, tile);
      adultAtlas = art.canvas;
    };
    image.onerror = () => { adultAtlasFailed = true; };
    image.src = 'fish-sprites.svg#large-adults';
  }

  let adultAtlasFailed = false;

  function shadeFishAtlas(art, tile = fishTileSize) {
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

  // Paint into the opaque atlas layers once so each luminous mark bends with its fin or body strip.
  function addLuminousMarkings(art, palette) {
    art.save();
    art.translate(fishTileSize / 2, fishTileSize / 2);
    art.scale(fishTileScale, fishTileScale);
    art.lineCap = 'round';
    art.beginPath();
    art.moveTo(-17, 1);
    art.bezierCurveTo(-11, .4, -5, -2.6, 2, -2.4);
    art.moveTo(5, -2.2);
    art.quadraticCurveTo(8, -2.1, 11, -1.1);
    for (const [width, color] of [[5, palette.flank + '36'], [2.6, palette.light + '9c'], [.85, palette.core + 'db']]) {
      art.lineWidth = width;
      art.strokeStyle = color;
      art.stroke();
    }
    for (const [x, y, r] of [[-13, 2, 1], [-8, .7, 1.25], [-2, .15, 1.5], [4, .6, 1.8], [9, 1.4, 1.1]]) {
      art.drawImage(palette.bloom, x - 2.6 * r, y - 2.6 * r, 5.2 * r, 5.2 * r);
      ellipse(art, x, y, r * .65, r * .44, palette.core);
    }
    art.translate(fishFrameSize, 0);
    // The tail tile has its own origin at the joint. Preserve the gaps of forked tails.
    for (const tip of [-7, 5]) {
      art.beginPath();
      art.moveTo(-3, tip * .15);
      art.quadraticCurveTo(-10, tip * .38, -18, tip);
      art.strokeStyle = palette.light + '60';
      art.lineWidth = 3;
      art.stroke();
      art.strokeStyle = palette.core + 'cc';
      art.lineWidth = .9;
      art.stroke();
    }
    art.restore();
  }

  function fishArtwork(sprite, colorVariant = 0, palette, highDetail = false) {
    // Each bank holds two species per row, with four independently animated tiles per species.
    const tile = highDetail ? fishTileSize * 2 : fishTileSize;
    const texture = highDetail ? adultAtlas : fishTexture;
    const column = highDetail ? sprite % 2 : 2 * Math.floor(sprite / 40) + sprite % 2;
    const row = highDetail ? Math.floor((sprite - 58) / 2) : Math.floor(sprite % 40 / 2);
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
      if (colorVariant) {
        art.fillStyle = fishColorTints[colorVariant];
        art.fillRect(0, 0, width, tile);
      }
      if (palette) {
        // Color blend keeps the original scales, eye and stripe luminance. Restore the atlas alpha afterwards.
        const pigment = art.createLinearGradient(0, tile * .36, 0, tile * .65);
        pigment.addColorStop(0, palette.back);
        pigment.addColorStop(.52, palette.flank);
        pigment.addColorStop(1, palette.fin);
        art.globalCompositeOperation = 'color';
        art.fillStyle = pigment;
        art.fillRect(0, 0, tile, tile);
        art.fillStyle = palette.fin;
        art.fillRect(tile, 0, width - tile, tile);
        art.globalCompositeOperation = 'destination-in';
        art.drawImage(texture, atlasX, atlasY, width, tile, 0, 0, width, tile);
        art.globalCompositeOperation = 'source-atop';
        art.scale(tile / fishTileSize, tile / fishTileSize);
        addLuminousMarkings(art, palette);
      }
      artwork = { texture: art.canvas, x: 0, y: 0, tile };
      // Charge double-resolution variants for their fourfold pixel area.
      cachedTextureUnits += (tile / fishTileSize) ** 2;
      while (cachedTextureUnits > maxCachedColorTextures) {
        const oldest = fishColorTextures.keys().next().value;
        cachedTextureUnits -= (fishColorTextures.get(oldest).tile / fishTileSize) ** 2;
        tankGpu?.release(fishColorTextures.get(oldest).texture);
        fishColorTextures.delete(oldest);
      }
    }
    fishColorTextures.set(key, artwork);
    return artwork;
  }

  function drawFishTile(context, artwork, layer, left = -fishTileCenter, top = -fishTileCenter,
    right = fishTileCenter, bottom = fishTileCenter) {
    const width = right - left;
    const height = bottom - top;
    const scale = artwork.tile / fishFrameSize;
    const sourceX = layer * artwork.tile + (left + fishTileCenter) * scale;
    const sourceY = (top + fishTileCenter) * scale;
    const sourceWidth = width * scale;
    const sourceHeight = height * scale;
    context.drawImage(artwork.texture, artwork.x + sourceX, artwork.y + sourceY, sourceWidth, sourceHeight, left, top, width, height);
  }

  function fishSpinePoint(x, { phase, strength, tailRoot }) {
    const progress = clamp((fishHeadStart - x) / (fishHeadStart - tailRoot), 0, 1);
    const wave = phase - 2.05 * progress;
    const flex = strength * progress ** 1.85;
    return { x: x + 0.24 * flex * Math.cos(wave + 0.42), y: flex * Math.sin(wave) };
  }

  function drawFishBody(context, artwork, pose) {
    const overlap = 0.31;
    let left = fishBodyEdges[0];
    let start = fishSpinePoint(left, pose);
    // Adjacent strips share their endpoints so the flank markings follow the same traveling bend.
    for (let index = 1; index < fishBodyEdges.length; index++) {
      const right = fishBodyEdges[index];
      const end = fishSpinePoint(right, pose);
      const stretch = (end.x - start.x) / (right - left);
      const shear = (end.y - start.y) / (right - left);
      context.save();
      context.transform(stretch, shear, 0, 1, start.x - left * stretch, start.y - left * shear);
      drawFishTile(context, artwork, fishLayers.body, left - overlap, -25, right + overlap, 26);
      context.restore();
      left = right;
      start = end;
    }
    drawFishTile(context, artwork, fishLayers.body, fishHeadStart - overlap, -25, 34, 26);
  }

  function drawBodyFin(context, artwork, pose, dorsal) {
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
    drawFishTile(context, artwork, fishLayers.fins, -32,
      dorsal ? -fishTileCenter : 0, 25, dorsal ? 0 : fishTileCenter);
    context.restore();
  }

  function drawPectoral(context, artwork, pose) {
    const hinge = pose ? fishSpinePoint(7, pose) : { x: 7, y: 0 };
    context.save();
    context.translate(hinge.x, hinge.y + 1.35);
    if (pose) {
      const paddle = pose.phase * 1.61 + 0.77;
      context.rotate(0.38 * Math.sin(paddle) - 0.08);
      context.scale(0.88 + 0.15 * Math.cos(paddle), 0.8 + 0.23 * Math.cos(paddle - 0.44));
    }
    drawFishTile(context, artwork, fishLayers.pectoral, -20, -4, 4, 14);
    context.restore();
  }

  function paintFish(context, species, variant, colorVariant, phase = null, effort = 1, reflection = null, palette, emission = .8, pixelScale = 1, largeAdult = false) {
    if (largeAdult) requestAdultAtlas();
    if (!fishTexture || (largeAdult && !adultAtlas && !adultAtlasFailed)) return;
    const beat = phase === null ? 0 : Math.sin(phase - 2.45);
    if (palette) {
      context.save();
      context.globalCompositeOperation = 'screen';
      context.globalAlpha *= emission;
      context.drawImage(palette.bloom, -32, -16, 66, 32);
      context.drawImage(palette.bloom, species.tailRoot - 23, -13 + 2 * beat, 34, 26);
      context.restore();
    }
    const sprite = species.id === 'guppy' && variant % 2 === 1 ? 1 : species.sprite;
    const highDetail = largeAdult && adultAtlas !== null;
    const artwork = fishArtwork(sprite, colorVariant, palette, highDetail);
    const pose = phase === null ? null : { phase, strength: species.flex * effort, tailRoot: species.tailRoot };
    if (pose && reflection) {
      const { left, top, width, height } = poseBounds;
      const poseArt = poseLayerFor(highDetail ? Math.max(fishTileScale, pixelScale) : pixelScale, highDetail);
      poseArt.clearRect(left, top, width, height);
      drawFishPose(poseArt, artwork, species, pose, beat);
      // Source-atop preserves the assembled pose's alpha, including translucent fins.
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

  function drawFishPose(context, artwork, species, pose, beat) {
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
    drawFishTile(context, artwork, fishLayers.tail);
    context.restore();
    if (pose) {
      drawBodyFin(context, artwork, pose, true);
      drawBodyFin(context, artwork, pose, false);
      drawFishBody(context, artwork, pose);
    } else {
      drawFishTile(context, artwork, fishLayers.fins);
      drawFishTile(context, artwork, fishLayers.body);
    }
    drawPectoral(context, artwork, pose);
  }

  function drawFishIcon(icon, species, variant, colorVariant) {
    const art = icon.getContext('2d');
    art.resetTransform();
    art.clearRect(0, 0, icon.width, icon.height);
    art.translate(65, 43);
    art.scale(1.13, 1.05);
    paintFish(art, species, variant, colorVariant, null, 1, null, glowPalettes[icon.dataset.glowColor]);
  }

  function fishIcon(species, variant, colorVariant = 0, glowColor) {
    const icon = element('canvas', 'fish-icon');
    if (glowColor) {
      icon.classList.add('glowing');
      icon.dataset.glowColor = glowColor;
    }
    icon.width = 120;
    icon.height = 84;
    icon.setAttribute('aria-hidden', 'true');
    drawFishIcon(icon, species, variant, colorVariant);
    if (!fishImage.complete) waitingFishIcons.push({ icon, species, variant, colorVariant });
    return icon;
  }

  const fishRows = new Map();
  const shopRows = new Map();
  const fishTooltip = document.getElementById('fish-tooltip');
  const [fishTooltipTitle, fishTooltipHabits, fishTooltipTraits] = fishTooltip.children;
  let tooltipSpecies = null;
  let tooltipPoint = null;
  let tankPointer = null;
  const buyTank = document.getElementById('buy-tank');
  const upgradeCapacity = document.getElementById('upgrade-capacity');
  const capacityUpgradeDetail = document.getElementById('capacity-upgrade-detail');
  const reserveList = document.getElementById('reserve-list');
  const mainBreeding = document.getElementById('main-breeding');
  const autoNursery = document.getElementById('auto-nursery');
  const nurseryGlowOnly = document.getElementById('nursery-glow-only');
  for (const [input, key] of [[autoNursery, 'autoNursery'], [nurseryGlowOnly, 'nurseryGlowOnly']]) {
    input.addEventListener('change', () => {
      game[key] = input.checked;
      commitAction('已更新满缸繁育设置。');
    });
  }
  const reserveFeedback = document.getElementById('reserve-feedback');
  const transferDialog = document.getElementById('transfer-dialog');
  const transferTank = document.getElementById('transfer-tank');
  let transferId = null;
  const saleControls = document.getElementById('sale-controls');
  const saleToggle = document.getElementById('sale-toggle');
  const saleOrder = document.getElementById('sale-order');
  const salePreview = document.getElementById('sale-preview');
  const saleReceipt = document.getElementById('sale-receipt');
  const selectSalePool = document.getElementById('select-sale-pool');
  const sellSelected = document.getElementById('sell-selected');
  const saleSelection = new Set();
  let salePool = 'fish';
  const shopPriceOf = id => speciesById.get(id).price;
  const ui = Object.fromEntries(['income-rate', 'operations-rate', 'operations-coins', 'catalog-progress', 'offline-limit', 'care-bonus', 'care-reasons', 'reserve-count',
    'catalog-count', 'catalog-list', 'exhibit-count', 'theme-list', 'investments', 'return-report', 'return-results',
    'return-next'].map(id => [id, document.getElementById(id)]));
  const investmentRows = new Map();
  const themeRows = {};
  const catalogItems = new Map();
  const catalogGroups = new Map();
  const filters = {};
  for (const area of ['fish', 'reserve', 'shop', 'catalog']) {
    const bar = document.getElementById(area + '-filter');
    const select = element('select');
    const label = element('label', '', '习性 ');
    const large = element('input');
    large.type = 'checkbox';
    const largeLabel = element('label');
    largeLabel.append(large, '仅大型鱼');
    for (const [value, text] of Object.entries({ all: '全部习性', ...habitNames })) select.add(new Option(text, value));
    const status = element('span', 'filter-count');
    status.setAttribute('role', 'status');
    label.append(select);
    bar.append(label, largeLabel, status);
    const ownedList = area === 'fish' || area === 'reserve';
    const search = ownedList ? element('input') : null;
    const stage = ownedList ? element('select') : null;
    const glow = ownedList ? element('select') : null;
    let reset;
    if (ownedList) {
      bar.classList.add('roster-filter');
      search.type = 'search';
      search.placeholder = '搜索鱼种或 #编号';
      search.setAttribute('aria-label', '搜索鱼种或编号');
      const options = element('details', 'roster-options');
      const fields = element('div', 'roster-fields');
      const stageLabel = element('label', '', '阶段 ');
      const glowLabel = element('label', '', '外观 ');
      for (const [value, name] of [['all', '全部阶段'], ['adult', '成鱼'], ['young', '幼鱼']]) stage.add(new Option(name, value));
      for (const [value, name] of [['all', '全部外观'], ['glow', '发光'], ['plain', '普通']]) glow.add(new Option(name, value));
      stageLabel.append(stage);
      glowLabel.append(glow);
      fields.append(label, stageLabel, glowLabel, largeLabel);
      options.append(element('summary', '', '筛选条件'), fields);
      reset = element('button', 'debug-toggle', '清除筛选');
      reset.type = 'button';
      bar.replaceChildren(search, status, options, reset);
      search.addEventListener('input', () => renderPanel());
      reset.addEventListener('click', () => {
        search.value = '';
        select.value = stage.value = glow.value = 'all';
        large.checked = false;
        renderPanel();
        search.focus();
      });
    }
    filters[area] = {
      matches(species, fish) {
        if ((select.value !== 'all' && select.value !== species.group) || (large.checked && !species.large)) return false;
        if (!ownedList) return true;
        const query = search.value.trim();
        return (!query || species.name.includes(query) || String(fish.id) === query.replace(/^#/, '')) &&
          (stage.value === 'all' || (stage.value === 'adult') === Boolean(fish.adult)) &&
          (glow.value === 'all' || (glow.value === 'glow') === Boolean(fish.glow));
      },
      filtered: () => select.value !== 'all' || large.checked || Boolean(ownedList && (search.value.trim() || stage.value !== 'all' || glow.value !== 'all')),
      key: () => `${select.value}|${large.checked}|${ownedList ? `${search.value.trim()}|${stage.value}|${glow.value}` : ''}`,
      count(n) {
        setText(status, n ? n + (ownedList ? ' 条' : ' 种') : '暂无符合条件的鱼');
        if (reset) reset.hidden = !this.filtered();
      },
    };
    bar.addEventListener('change', () => renderPanel());
  }
  const aquariumView = document.getElementById('aquarium');
  const marineView = document.getElementById('marine');
  const reserveView = document.getElementById('reserve');
  const collectionView = document.getElementById('collection');
  const shopPanel = document.getElementById('shop-panel');
  let lastShopStateKey = '';
  let lastCatalogStateKey = '';
  const marine = MarineAquarium(marineView, { fishIcon, createFishTraits, drawSwimmingFish, drawPellets });
  const schoolTag = document.getElementById('school-tag');

  function speciesTraits(species) {
    const notes = [species.traits];
    if (economy.schoolSpecies.includes(species.id)) notes.push('同缸有至少 3 条同种成鱼时，该组展览收入 ×1.4。');
    if (economy.bottomSpecies.includes(species.id)) notes.push('成鱼在展时，清洁度的自然消耗减半。');
    return notes.join('');
  }

  function clearFishHover() {
    tankPointer = null;
    tooltipPoint = null;
    fishTooltip.hidden = true;
  }

  function showFishTooltip(species, point) {
    if (!species) {
      if (!fishTooltip.hidden) fishTooltip.hidden = true;
      return;
    }
    if (!fishTooltip.hidden && tooltipSpecies === species && tooltipPoint === point) return;
    if (tooltipSpecies !== species) {
      setText(fishTooltipTitle, species.name);
      setText(fishTooltipHabits, `习性 · ${species.habits}`);
      setText(fishTooltipTraits, `特点 · ${speciesTraits(species)}`);
      tooltipSpecies = species;
    }
    tooltipPoint = point;
    fishTooltip.hidden = false;
    const gap = 12;
    const { offsetWidth: width, offsetHeight: height } = fishTooltip;
    const x = point.clientX + gap + width <= window.innerWidth - gap
      ? point.clientX + gap : point.clientX - gap - width;
    const y = point.clientY + gap + height <= window.innerHeight - gap
      ? point.clientY + gap : point.clientY - gap - height;
    fishTooltip.style.left = `${clamp(x, gap, Math.max(gap, window.innerWidth - width - gap))}px`;
    fishTooltip.style.top = `${clamp(y, gap, Math.max(gap, window.innerHeight - height - gap))}px`;
  }

  function speciesSummary(ids) {
    const counts = new Map();
    for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
    return [...counts].map(([id, count]) => speciesById.get(id).name + (count > 1 ? ' ×' + count : '')).join('、');
  }

  function signed(value) {
    return (value < 0 ? '−' : '+') + formatStat(Math.abs(value));
  }

  function commitAction(message) {
    setText(feedback, message);
    renderPanel();
    saveGame();
  }

  const tankName = tank => tank ? '小鱼缸 ' + tank : '主缸';

  function resetNotice(resets) {
    if (!resets.length) return '';
    return resets.map(g => tankName(g.tank) + '的' + speciesById.get(g.species).name).join('、') + '繁育进度已清零。';
  }

  function transferOptions(fish, tanks) {
    const choices = [];
    for (let tank = 1; tank <= game.tankCount; tank++) {
      const residents = tanks.get(tank) || [];
      const free = economy.tankSize - residents.length;
      if (!free) continue;
      const adults = residents.filter(f => f.adult && f.species === fish.species).length;
      choices.push({ tank, label: `${tankName(tank)} · 已有 ${adults} 条成年${speciesById.get(fish.species).name} · 剩余 ${free} 位` });
    }
    return choices;
  }

  function renderTransferChoices(choices) {
    const selected = transferTank.value;
    for (const [i, choice] of choices.entries()) {
      const option = transferTank.options[i] || transferTank.appendChild(element('option'));
      option.value = String(choice.tank);
      setText(option, choice.label);
    }
    transferTank.length = choices.length;
    if (transferDialog.open || choices.some(choice => String(choice.tank) === selected)) transferTank.value = selected;
    transferDialog.querySelector('[type="submit"]').disabled = !choices.length;
  }

  function transferFish(id, destination) {
    if (document.hidden || pageSuspended) return;
    const toReserve = game.fish.some(item => item.id === id);
    if (toReserve && destination === undefined) {
      const fish = game.fish.find(item => item.id === id);
      const choices = transferOptions(fish, economy.tankResidents(game));
      if (!choices.length) return;
      if (choices.length > 1) {
        transferId = id;
        setText(document.getElementById('transfer-title'), '为' + speciesById.get(fish.species).name + '选择小缸');
        renderTransferChoices(choices);
        transferDialog.showModal();
        return;
      }
      destination = choices[0].tank;
    }
    const resets = [];
    if (!economy.moveExhibitFish(game, id, toReserve, destination, resets)) return;
    if (!toReserve) {
      const index = game.fish.length - 1;
      game.fish[index] = motion.addMotion(game.fish[index], game.tick);
    }
    const message = (toReserve ? '已转入' + tankName(destination) + '。' : '已调回主缸，开始计收展览收入。') + resetNotice(resets);
    setText(reserveFeedback, message);
    commitAction(message);
  }

  document.getElementById('transfer-cancel').addEventListener('click', () => transferDialog.close());
  document.getElementById('transfer-form').addEventListener('submit', event => {
    event.preventDefault();
    if (transferTank.value && game.fish.some(f => f.id === transferId)) transferFish(transferId, Number(transferTank.value));
    if (transferDialog.open) transferDialog.close();
  });

  function setSaleMode(open) {
    saleSelection.clear();
    saleOrder.hidden = !open;
    saleToggle.setAttribute('aria-expanded', String(open));
    setText(saleToggle, open ? '取消出售' : '出售鱼群');
    setText(saleReceipt, '');
  }

  function renderSaleControls(currentRate = economy.rate(game)) {
    const pool = visibleSalePool();
    const inReserve = salePool === 'reserve';
    saleToggle.disabled = saleOrder.hidden && !pool.length && (inReserve || !game.reserve.length);
    if (saleOrder.hidden) return;

    const offer = economy.quoteSale(game, saleSelection, shopPriceOf);
    sellSelected.disabled = Boolean(offer.blocked);
    selectSalePool.disabled = !pool.length;
    const selectedHere = pool.filter(fish => saleSelection.has(fish.id)).length;
    const allSelected = pool.length && selectedHere === pool.length;
    setText(selectSalePool, (allSelected ? '取消全选' : '全选') + (filters[salePool].filtered() ? '筛选结果' : inReserve ? '候展鱼' : '在展鱼'));
    const selectedElsewhere = offer.count - selectedHere;
    const extra = selectedElsewhere ? ` · 含 ${selectedElsewhere} 条${inReserve ? '在展鱼' : '候展鱼'}` : '';
    const summary = `已选 ${offer.count} 条 · 售价 ${offer.value} 金币${extra} · 出售后收入 ${formatStat(offer.rateAfter)} / 分钟（${signed(offer.rateAfter - currentRate)}）`;
    setText(salePreview, offer.count ? [summary, offer.blocked].filter(Boolean).join('。') : offer.blocked);
  }

  saleToggle.addEventListener('click', () => {
    setSaleMode(saleOrder.hidden);
    renderPanel();
  });
  selectSalePool.addEventListener('click', () => {
    const pool = visibleSalePool();
    const clear = pool.every(fish => saleSelection.has(fish.id));
    for (const fish of pool) {
      if (clear) saleSelection.delete(fish.id);
      else saleSelection.add(fish.id);
    }
    renderPanel();
  });
  sellSelected.addEventListener('click', () => {
    if (document.hidden || pageSuspended || saleOrder.hidden) return;
    const resets = [];
    const offer = economy.sellFish(game, saleSelection, shopPriceOf, resets);
    if (!offer) {
      renderPanel();
      return;
    }
    setSaleMode(false);
    const message = `已出售 ${offer.count} 条鱼，获得 ${offer.value} 金币。` + resetNotice(resets);
    setText(saleReceipt, message);
    commitAction(message);
    const focusTarget = saleToggle.disabled ? document.getElementById(salePool === 'reserve' ? 'reserve-shop' : 'fish-tab') : saleToggle;
    focusTarget.focus();
  });

  function createFishTraits(row, species) {
    const details = element('details', 'fish-traits');
    details.append(element('summary', '', '习性与特点'), element('p', '', `习性 · ${species.habits}`),
      element('p', '', `特点 · ${speciesTraits(species)}`));
    row.addEventListener('pointermove', event => {
      if (event.pointerType === 'mouse' && !event.buttons) showFishTooltip(details.open ? null : species, event);
    });
    row.addEventListener('pointerleave', clearFishHover);
    return details;
  }

  function visibleSalePool() {
    return game[salePool].filter(fish => filters[salePool].matches(speciesById.get(fish.species), fish));
  }

  function classification(species) {
    return element('small', 'species-class', (species.large ? '大型 · ' : '') + habitNames[species.group]);
  }

  function appendFish(fish) {
    const species = speciesById.get(fish.species);
    const colorVariant = fish.colorVariant ?? 0;
    const row = element('li', 'fish-card');
    const heading = element('div', 'fish-card-header');
    const stage = element('span', 'fish-life');
    const icon = fishIcon(species, fish.id, colorVariant, fish.glowColor);
    heading.append(icon, element('h3', '', species.name));
    if (fish.glow) {
      const palette = glowPalettes[fish.glowColor];
      row.style.setProperty('--fish-glow', palette.light);
      heading.append(element('span', 'fish-glow-badge', '发光 · ' + palette.name));
    }
    heading.append(stage);

    const metrics = element('div', 'fish-stats');
    const meters = {};
    for (const [key, label] of [['growth', '成长'], ['hunger', '饥饿'], ['health', '健康']]) {
      const metric = element('div', 'fish-stat');
      const text = element('div', 'fish-stat-label');
      const value = element('span', 'fish-stat-value');
      const track = element('div', 'meter-track');
      const fill = element('div', 'meter-fill');
      track.setAttribute('aria-hidden', 'true');
      text.append(element('span', '', label), value);
      track.appendChild(fill);
      metric.append(text, track);
      metrics.appendChild(metric);
      meters[key] = { value, fill };
    }
    const action = element('button', 'buy-button transfer');
    action.type = 'button';
    action.addEventListener('click', () => transferFish(fish.id));
    const choice = element('label', 'sale-choice');
    const checkbox = element('input');
    checkbox.type = 'checkbox';
    const priceLabel = element('span');
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) saleSelection.add(fish.id);
      else saleSelection.delete(fish.id);
      renderSaleControls();
    });
    choice.append(checkbox, priceLabel);
    row.append(heading, classification(species), metrics, createFishTraits(row, species), action, choice);
    fishRows.set(fish.id, { row, stage, meters, metrics, action, choice, checkbox, priceLabel, species: fish.species, colorVariant, glowColor: fish.glowColor });
  }

  function appendShopItem(species) {
    const row = element('li', 'shop-card');
    const name = element('div');
    const detail = element('p', 'shop-detail');
    detail.id = `shop-${species.id}-detail`;
    name.append(element('h3', '', species.name), classification(species), detail);

    const button = element('button', 'buy-button');
    button.type = 'button';
    button.setAttribute('aria-label', `购买${species.name}，${species.price} 金币`);
    button.setAttribute('aria-describedby', detail.id);
    const price = element('span', 'price');
    const coin = element('span', 'coin');
    coin.setAttribute('aria-hidden', 'true');
    price.append(coin, element('span', '', species.price));
    button.append(element('span', '', '购买'), price);
    button.addEventListener('click', () => buyFish(species));
    row.append(fishIcon(species, 2), name, button, createFishTraits(row, species));
    shopList.appendChild(row);
    shopRows.set(species.id, { row, detail, button });
  }

  function shopRestriction(species) {
    if (game.fish.length >= game.capacity) {
      return game.capacity < economy.maxCapacity ? '鱼缸已满，可扩容' : '鱼缸已满';
    }
    if (game.coins < species.price) return `还差 ${species.price - game.coins} 金币`;
    return '';
  }

  function careRestriction(action) {
    const remaining = Math.ceil((game.readyAt[action] - game.tick) / STEPS_PER_SECOND);
    if (remaining > 0) return `冷却 ${remaining} 秒`;
    if (action === 'feed' && game.food.length > FOOD_LIMIT - FOOD_PER_FEED) return '鱼食已满';
    return '';
  }

  function renderBreeding(list, tank, residents) {
    const adults = economy.matureCounts(residents);
    const totals = new Map();
    for (const fish of residents) totals.set(fish.species, (totals.get(fish.species) || 0) + 1);
    let i = 0;
    for (const [species, total] of totals) {
      const name = speciesById.get(species).name;
      const count = adults[species] || 0;
      let status;
      if (count < 2) {
        if (total < 2) status = count ? '还需 1 条同种成鱼' : '还需同种伙伴并长成';
        else status = count ? '等待第 2 条' + name + '成年' : '等待 2 条幼鱼成年';
      } else {
        const elapsed = game.breeding.find(group => group.tank === tank && group.species === species)?.seconds || 0;
        const remaining = Math.max(0, economy.breedingSeconds - elapsed);
        const nurseryAvailable = tank === 0 && game.autoNursery === true && game.reserve.length < game.tankCount * economy.tankSize;
        const full = residents.length >= (tank ? economy.tankSize : game.capacity) && !nurseryAvailable;
        if (remaining) {
          const percent = Math.floor(elapsed * 100 / economy.breedingSeconds);
          const duration = `${Math.floor(remaining / 60)} 分 ${remaining % 60} 秒`;
          status = full ? `${percent}% · ${duration}后待产，需腾出空位` : `${percent}% · 预计 ${duration}后出生`;
        } else {
          status = full ? '100% · 已满缸，腾出 1 个位置即可出生' : '100% · 即将出生';
        }
      }
      const row = list.children[i++] || list.appendChild(element('li'));
      setText(row, `${name} · ${count} 条成鱼 · ${status}`);
    }
    while (list.children.length > i) list.lastElementChild.remove();
  }

  function renderPanel() {
    autoNursery.checked = game.autoNursery === true;
    nurseryGlowOnly.checked = game.nurseryGlowOnly === true;
    nurseryGlowOnly.disabled = !autoNursery.checked;
    setText(stats.coins, game.coins);
    setText(stats.water, game.water.toFixed(1));
    setText(stats.clean, game.clean.toFixed(1));
    setText(stats.capacity, `${game.fish.length} / ${game.capacity}`);
    const { price, blocked, nextCapacity } = economy.investment(game, 'capacity');
    upgradeCapacity.disabled = Boolean(blocked) || game.coins < price;
    setText(upgradeCapacity, blocked || `扩容 · ${price} 金币`);
    let upgradeDetail = `容量上限 ${economy.maxCapacity} 条`;
    if (nextCapacity) {
      upgradeDetail = `${game.capacity} → ${nextCapacity} 条 · 最高 ${economy.maxCapacity} 条`;
      if (game.coins < price) upgradeDetail += ` · 还差 ${price - game.coins} 金币`;
    }
    setText(capacityUpgradeDetail, upgradeDetail);
    for (const [action, control] of Object.entries(controls)) {
      const restriction = careRestriction(action);
      control.button.disabled = Boolean(restriction);
      setText(control.detail, restriction || control.hint);
    }
    const counts = economy.matureCounts(game.fish);
    const currentRate = economy.rate(game, game.fish, counts);
    setText(ui['income-rate'], currentRate.toFixed(1));
    setText(ui['operations-rate'], currentRate.toFixed(1));
    setText(ui['operations-coins'], game.coins);
    setText(ui['reserve-count'], game.reserve.length);
    buyTank.disabled = game.coins < economy.tankPrice + (!game.fish.length && !game.reserve.length ? economy.starterPrice : 0);
    setText(buyTank, `购买 · ${economy.tankPrice} 金币`);
    const tanks = economy.tankResidents(game);
    renderBreeding(mainBreeding, 0, game.fish);
    if (!reserveView.hidden) {
      while (reserveList.children.length > game.tankCount) reserveList.lastElementChild.remove();
      while (reserveList.children.length < game.tankCount) {
        const tank = element('section', 'holding-tank');
        const breeding = element('ul', 'breeding-list');
        breeding.setAttribute('aria-label', '本缸繁育');
        tank.append(element('h3'), breeding, element('ul', 'fish-list'));
        reserveList.append(tank);
      }
      Array.from(reserveList.children).forEach((tank, i) => {
        const residents = tanks.get(i + 1) || [];
        setText(tank.firstElementChild, `小鱼缸 ${i + 1} · ${residents.length} / ${economy.tankSize}`);
        renderBreeding(tank.querySelector('.breeding-list'), i + 1, residents);
      });
    }
    if (transferDialog.open) {
      const fish = game.fish.find(f => f.id === transferId);
      if (fish) renderTransferChoices(transferOptions(fish, tanks));
      else transferDialog.close();
    }
    const activeIds = new Set(game.fish.map(fish => fish.id));
    const owned = new Map([...game.fish, ...game.reserve].map(fish => [fish.id, fish]));
    for (const id of saleSelection) {
      const fish = owned.get(id);
      if (!fish || !filters[activeIds.has(id) ? 'fish' : 'reserve'].matches(speciesById.get(fish.species), fish)) saleSelection.delete(id);
    }
    renderSaleControls(currentRate);
    for (const [id, entry] of fishRows) {
      const fish = owned.get(id);
      if (!fish || fish.species !== entry.species || (fish.colorVariant ?? 0) !== entry.colorVariant || fish.glowColor !== entry.glowColor) {
        entry.row.remove();
        fishRows.delete(id);
      }
    }
    const fishRateKey = `${game.hall}|${game.water >= 60}|${game.clean >= 60}|${game.fish.map(f => `${f.id}:${f.adult}:${f.health >= 60}:${f.hunger < 60}`).join(',')}`;
    let visibleMain = 0;
    let visibleReserve = 0;
    for (const fish of owned.values()) {
      const active = activeIds.has(fish.id);
      if (!active && reserveView.hidden) {
        const existing = fishRows.get(fish.id);
        if (existing && existing.row.parentElement === fishList) existing.row.remove();
        continue;
      }
      if (!fishRows.has(fish.id)) appendFish(fish);
      const entry = fishRows.get(fish.id);
      const { row, stage, meters, metrics, action, choice, checkbox, priceLabel } = entry;
      row.hidden = !filters[active ? 'fish' : 'reserve'].matches(speciesById.get(fish.species), fish);
      if (!row.hidden) {
        if (active) visibleMain++;
        else visibleReserve++;
      }
      const list = active ? fishList : reserveList.children[Math.floor(fish.slot / economy.tankSize)].lastElementChild;
      if (row.parentElement !== list) list.appendChild(row);
      const school = active && fish.adult && economy.schooling(fish.species, counts);
      const life = school ? '成鱼 · 群游 ×1.4' : fish.adult ? '成鱼' : '幼鱼';
      setText(stage, life);
      metrics.hidden = !active && fish.adult;
      action.hidden = !fish.adult || !saleOrder.hidden;
      choice.hidden = saleOrder.hidden;
      if (!saleOrder.hidden) {
        const price = economy.salePrice(fish, shopPriceOf(fish.species));
        checkbox.checked = saleSelection.has(fish.id);
        setText(priceLabel, `出售 · ${price} 金币`);
        checkbox.setAttribute('aria-label', `出售${speciesById.get(fish.species).name} #${fish.id}，${price} 金币`);
      }
      if (fish.adult) {
        if (entry.rateKey !== fishRateKey || entry.wasActive !== active) {
          const projected = active ? game.fish.filter(item => item.id !== fish.id) : [...game.fish, fish];
          entry.cachedDelta = economy.rate(game, projected) - currentRate;
          entry.rateKey = fishRateKey;
          entry.wasActive = active;
        }
        action.disabled = active ? game.reserve.length >= game.tankCount * economy.tankSize : game.fish.length >= game.capacity;
        setText(action, action.disabled ? (active ? '需购买小鱼缸' : '展位已满') :
          `${active ? '转为候展' : '调回展出'} · ${signed(entry.cachedDelta)} / 分钟`);
        action.setAttribute('aria-label', `${speciesById.get(fish.species).name} #${fish.id}，${action.textContent}`);
      }
      if (!metrics.hidden) for (const [key, meter] of Object.entries(meters)) {
        meter.value.closest('.fish-stat').hidden = !active && key !== 'growth';
        setText(meter.value, formatStat(fish[key]));
        meter.fill.style.width = `${fish[key]}%`;
      }
    }
    filters.fish.count(visibleMain);
    if (!reserveView.hidden) filters.reserve.count(visibleReserve);
    if (!shopPanel.hidden) {
      const shopStateKey = `${fishRateKey}|${game.coins}|${game.capacity}|${filters.shop.key()}`;
      if (shopStateKey !== lastShopStateKey) {
        lastShopStateKey = shopStateKey;
        let visibleShop = 0;
        for (const species of SPECIES) {
          const { row, detail, button } = shopRows.get(species.id);
          row.hidden = !filters.shop.matches(species);
          if (!row.hidden) visibleShop++;
          const restriction = shopRestriction(species);
          button.disabled = Boolean(restriction);
          const candidate = { species: species.id, adult: false, hunger: 20, health: 100 };
          const projected = [...game.fish, candidate];
          const now = economy.rate(game, projected) - currentRate;
          candidate.adult = true;
          const later = economy.rate(game, projected) - currentRate;
          setText(detail, `即时 ${signed(now)} · 成年 ${signed(later)} / 分钟${restriction ? ' · ' + restriction : ''}`);
        }
        filters.shop.count(visibleShop);
      }
    }
    renderExhibits(counts);
    renderDebugPanel();
  }

  function setupExhibits() {
    for (const [key, title, description] of [
      ['feeder', '定量喂食器', '饥饿达到 55 时自动喂食，离线也生效。'],
      ['filter', '循环过滤器', '自然下降的水质和清洁度维持在 65%，残饵仍会污染水质。'],
      ['hall', '展厅改造', '']
    ]) {
      const row = element('div', 'investment');
      const copy = element('div');
      const detail = element('p', 'panel-detail', description);
      const button = element('button', 'buy-button');
      button.type = 'button';
      button.addEventListener('click', () => {
        if (!document.hidden && !pageSuspended && economy.invest(game, key)) commitAction(title + '已完成。');
      });
      copy.append(element('h3', '', title), detail);
      row.append(copy, button);
      ui.investments.append(row);
      investmentRows.set(key, { detail, button, title });
    }
    for (const [key, title] of [['school', '群游主题展'], ['bottom', '溪底主题展']]) {
      const row = element('article', 'theme');
      const status = element('p', 'theme-status');
      const detail = element('p', 'panel-detail');
      row.append(element('h3', '', title), status, detail);
      ui['theme-list'].append(row);
      themeRows[key] = { row, status, detail };
    }
    for (const [group, name] of Object.entries(habitNames)) {
      const section = element('section', 'catalog-group');
      const heading = element('h3', '', name);
      const list = element('ul', 'catalog-list');
      section.append(heading, list);
      ui['catalog-list'].append(section);
      catalogGroups.set(group, { section, list, heading });
    }
    for (const species of SPECIES) {
      const item = element('li');
      const details = element('div');
      const stage = element('small');
      const traits = createFishTraits(item, species);
      const media = element('div', 'catalog-media');
      media.append(element('small', '', '图片参考 · Wikimedia Commons Category:' + photoCategories[species.id]));
      if (Object.hasOwn(speciesVideos, species.id)) {
        media.append(element('small', '', '视频参考 · Wikimedia Commons File:' + speciesVideos[species.id]));
      }
      traits.append(media);
      details.append(element('strong', '', species.name), classification(species), stage);
      item.append(fishIcon(species, 2), details, traits);
      catalogGroups.get(species.group).list.append(item);
      catalogItems.set(species.id, { item, stage });
    }
  }

  function renderExhibits(counts) {
    const visibleSchools = economy.schoolSpecies.filter(id => economy.schooling(id, counts));
    schoolTag.hidden = !visibleSchools.length;
    if (visibleSchools.length) setText(schoolTag, '同种成群 · ' + speciesSummary(visibleSchools));
    const limit = economy.offlineLimit(game);
    setText(ui['offline-limit'], '离线上限 ' + (limit === 1800 ? '30 分钟' : (limit / 3600) + ' 小时'));
    const good = game.fish.filter(fish => economy.goodCare(game, fish)).length;
    setText(ui['care-bonus'], `${good} / ${game.fish.length} 条享受加成`);
    const actions = [];
    if (game.water < 60) actions.push('换水');
    if (game.clean < 60) actions.push('清洁缸壁');
    if (game.fish.some(fish => fish.hunger >= 60)) actions.push('投喂饥饿的鱼');
    if (game.fish.some(fish => fish.health < 60)) actions.push('保持良好环境，等待健康恢复');
    let message = '良好照料使收入提高 25%，幼鱼成长速度翻倍。';
    if (actions.length) message = '恢复照料加成：' + actions.join('、') + '。';
    if (counts.panda || counts.oto) message += ' 底栖成鱼使清洁度消耗减半。';
    setText(ui['care-reasons'], message);
    for (const [key, { detail, button, title }] of investmentRows) {
      const { price, blocked } = economy.investment(game, key);
      if (key === 'hall') setText(detail, game.hall === 0 ? '一级 · 离线经营延长至 8 小时' :
        game.hall === 1 ? '二级 · 全缸展览收入增加 25%' : '全缸收入 ×1.25 · 离线上限 8 小时');
      button.disabled = Boolean(blocked) || game.coins < price;
      setText(button, blocked || price + ' 金币');
      button.setAttribute('aria-label', title + '，' + button.textContent);
    }
    for (const [key, { row, status, detail }] of Object.entries(themeRows)) {
      const lineup = game.exhibits[key];
      row.classList.toggle('complete', Boolean(lineup));
      if (lineup) {
        setText(status, '已完成 · ' + (key === 'school' ? '离线上限已延长' : '溪底展已登记'));
        setText(detail, '首次阵容 · ' + speciesSummary(lineup.map(fish => fish.species)));
      } else if (key === 'school') {
        const best = Math.max(...economy.schoolSpecies.map(id => counts[id] || 0));
        setText(status, `首育 ${Math.min(game.catalog.length, 3)}/3 种 · 同种群游成鱼 ${Math.min(best, 3)}/3 条`);
        setText(detail, economy.schoolSpecies.map(id => speciesById.get(id).name).join('、') + '。完成后离线经营延长至 2 小时。');
      } else {
        setText(status, `首育 ${Math.min(game.catalog.length, 5)}/5 种 · 底栖成鱼 ${Number(!!counts.panda) + Number(!!counts.oto)}/2 种`);
        setText(detail, '同时展出成年熊猫鼠鱼和小精灵鱼。完成两个主题展即可改造展厅。');
      }
    }
    setText(ui['exhibit-count'], Object.values(game.exhibits).filter(Boolean).length + ' / 2');
    ui['catalog-progress'].max = SPECIES.length;
    ui['catalog-progress'].value = game.catalog.length;
    setText(ui['catalog-count'], game.catalog.length + ' / ' + SPECIES.length);
    if (!collectionView.hidden) {
      const catalogStateKey = `${game.catalog.join(',')}|${filters.catalog.key()}`;
      if (catalogStateKey !== lastCatalogStateKey) {
        lastCatalogStateKey = catalogStateKey;
        const visibleGroups = {};
        let visibleCatalog = 0;
        for (const species of SPECIES) {
          const collected = game.catalog.includes(species.id);
          const { item, stage } = catalogItems.get(species.id);
          item.hidden = !filters.catalog.matches(species);
          if (!item.hidden) {
            visibleGroups[species.group] = (visibleGroups[species.group] || 0) + 1;
            visibleCatalog++;
          }
          item.classList.toggle('collected', collected);
          setText(stage, collected ? '已育成' : '待育成');
        }
        for (const [key, { section, heading }] of catalogGroups) {
          section.hidden = !visibleGroups[key];
          setText(heading, habitNames[key] + ' · ' + (visibleGroups[key] || 0) + ' 种');
        }
        filters.catalog.count(visibleCatalog);
      }
    }
  }

  function showReturn(summary) {
    if (summary.seconds < 1 && !summary.born.length) return;
    const minutes = Math.floor(summary.seconds / 60);
    const duration = (minutes ? minutes + ' 分 ' : '') + summary.seconds % 60 + ' 秒';
    const grown = summary.grown.length ? '长成了' + speciesSummary(summary.grown) : '本次没有新成鱼';
    const glowCount = summary.born.filter(birth => birth.fish.glow).length;
    setText(ui['return-results'], `实际经营 ${duration}，到账 ${summary.coins} 金币。${grown}。新生 ${summary.born.length} 条，其中 ${glowCount} 条发光。`);
    const equipment = ['feeder', 'filter', 'hall'].find(key => {
      const { price, blocked } = economy.investment(game, key);
      return !blocked && price <= game.coins;
    });
    const available = SPECIES.find(item => !game.catalog.includes(item.id) && !shopRestriction(item));
    let next = '投喂鱼群，查看本缸的照料加成。';
    if (equipment) next = '可投资' + investmentRows.get(equipment).title + '。';
    else if (available) next = '可购买' + available.name + '，继续收集图鉴。';
    else if (game.fish.length === game.capacity) {
      const { price, blocked } = economy.investment(game, 'capacity');
      if (!blocked && game.coins >= price) next = '可在商店扩容主鱼缸，增加展位。';
      else if (game.reserve.length < game.tankCount * economy.tankSize && game.fish.some(fish => fish.adult)) {
        next = '可将一条成鱼转入候展，腾出展位。';
      }
    }
    setText(ui['return-next'], next);
    ui['return-report'].hidden = false;
    ui['return-report'].open = true;
  }

  function renderDebugPanel() {
    if (!debugSession) return;
    setText(debugControls.time, `${Math.floor(game.tick / STEPS_PER_SECOND)} 秒`);
    setText(debugControls.food, `${game.food.length} / ${FOOD_LIMIT}`);
    setText(debugControls.adults, game.fish.filter(fish => fish.adult).length);
    setText(debugControls.pause, debugSession.paused ? '继续模拟' : '暂停模拟');
    debugControls.step.disabled = !debugSession.paused;
    debugControls.growth.disabled = game.fish.every(fish => fish.adult);
  }

  function toggleDebug() {
    swimRunner.cancel();
    setSaleMode(false);
    setText(reserveFeedback, '');
    if (debugSession) {
      game = debugSession.normalGame;
      timeRemainder = debugSession.normalRemainder;
      debugSession = null;
      game.savedAt = Math.max(game.savedAt, Date.now());
      saveGame();
      setText(feedback, '已退出调试，恢复正常游玩进度。');
    } else {
      saveGame();
      debugSession = { normalGame: game, normalRemainder: timeRemainder, paused: false, speed: 1 };
      game = structuredClone(game);
      timeRemainder = 0;
      debugControls.speed.value = '1';
      debugControls.forceGlow.checked = false;
      setText(feedback, '已进入调试模式。');
    }
    lastShadowSample = -1;
    lastShadowPlants = null;
    lastFrame = null;
    debugControls.panel.hidden = !debugSession;
    debugControls.toggle.setAttribute('aria-expanded', String(Boolean(debugSession)));
    setText(debugControls.toggle, debugSession ? '退出调试' : '调试模式');
    renderPanel();
  }

  function performCare(action, x = WIDTH / 2, y = HEIGHT / 2) {
    if (document.hidden || pageSuspended) return;
    const restriction = careRestriction(action);
    if (restriction) {
      setText(feedback, `${action === 'feed' ? '暂时无法投喂' : '请稍后再操作'}，${restriction}。`);
      return;
    }

    if (action === 'feed') {
      motion.dropFood(game, x, y);
      setText(feedback, '已投下 3 粒鱼食。');
    } else if (action === 'water') {
      game.water = 100;
      setText(feedback, '换水完成，水质已恢复至 100%。');
    } else {
      game.clean = 100;
      setText(feedback, '清洁完成，清洁度已恢复至 100%。');
    }
    game.readyAt[action] = game.tick + COOLDOWN[action];
    renderPanel();
    saveGame();
  }

  function buyFish(species) {
    if (document.hidden || pageSuspended) return;
    const restriction = shopRestriction(species);
    if (restriction) {
      setText(feedback, `暂时无法购买${species.name}，${restriction}。`);
      return;
    }
    const fish = createFish(game.nextId++, species.id, game.tick);
    const colorCounts = fishColorTints.map(() => 0);
    for (const owned of [...game.fish, ...game.reserve]) {
      if (owned.species === species.id) colorCounts[owned.colorVariant ?? 0]++;
    }
    const minCount = Math.min(...colorCounts);
    const choices = colorCounts.flatMap((count, index) => count === minCount ? [index] : []);
    fish.colorVariant = choices[Math.floor(random(0, choices.length))];
    game.coins -= species.price;
    game.fish.push(fish);
    setText(feedback, `已花费 ${species.price} 金币购买一条${species.name}。`);
    renderPanel();
    saveGame();
  }

  let panelDirty = false;
  let saveDue = false;
  const grownOnline = [];
  const bornOnline = [];
  let firstRewards = 0;

  function prepareSwimmers(births, start = 0) {
    for (let i = start; i < births.length; i++) {
      const { tank, fish } = births[i];
      if (tank === 0) Object.assign(fish, motion.addMotion(fish, game.tick));
    }
  }

  const swimRunner = MotionRuntime.runner(motion, 'freshwater');
  function stepGame(parallel = false) {
    return swimRunner.advance(game, tankPointer?.surface === canvas ? tankPointer : null, parallel, finishGameStep);
  }

  function finishGameStep({ expired, ate }) {
    if (expired) economy.polluteWater(game, expired);
    if (expired || ate) panelDirty = true;
    if (game.tick % STEPS_PER_SECOND === 0) {
      const speciesBefore = game.catalog.length;
      const previousBirths = bornOnline.length;
      const forceGlow = Boolean(debugSession && debugControls.forceGlow.checked);
      economy.advance(game, 1, grownOnline, { born: bornOnline, speciesOrder, forceGlow });
      prepareSwimmers(bornOnline, previousBirths);
      firstRewards += 20 * (game.catalog.length - speciesBefore);
      panelDirty = true;
      if (grownOnline.length || bornOnline.length) saveDue = true;
    }
    if (game.tick % SAVE_INTERVAL === 0) saveDue = true;
    for (const readyAt of Object.values(game.readyAt)) {
      if (readyAt >= game.tick && (readyAt - game.tick) % STEPS_PER_SECOND === 0) panelDirty = true;
    }
  }

  function flushGameChanges() {
    if (panelDirty) renderPanel();
    const notices = [];
    if (grownOnline.length) {
      const bonus = firstRewards ? `，首次育成奖励 ${firstRewards} 金币` : '';
      notices.push(`${speciesSummary(grownOnline)}已长成${bonus}。`);
      grownOnline.length = 0;
      firstRewards = 0;
    }
    for (const { tank, fish } of bornOnline) {
      notices.push(`${tankName(tank)}诞生了 1 条${fish.glow ? '发光' : ''}${speciesById.get(fish.species).name}幼鱼。`);
    }
    if (notices.length) {
      setText(feedback, notices.join(''));
      setText(reserveFeedback, notices.join(''));
    }
    if (bornOnline.length) AquariumSound.effect(bornOnline.some(({ fish }) => fish.glow) ? 'glow' : 'birth');
    bornOnline.length = 0;
    if (saveDue) saveGame();
    panelDirty = false;
    saveDue = false;
  }

  const env = AquariumScenery.create({
    WIDTH, HEIGHT, BED, STEPS_PER_SECOND, clamp, random, shape, ellipse, fishScale, speciesById,
    getContext: () => ctx, getGame: () => game, drawGpuRipple,
    onPlantsLoaded: ({ prevScenery, prevHardscape, prevForeground }) => {
      tankGpu?.release(prevScenery);
      tankGpu?.release(prevHardscape);
      tankGpu?.release(prevForeground);
      lastShadowPlants = null;
    },
  });
  const {
    woodLayerTop, foregroundTop, groundShadowTop, sandOutline, fishShadow, movingRotala,
    fernPlants, bucePlants, particles, stains,
    waterRays, waterLightAt, waterSurfaceY, drawWaterLighting, drawSandLighting,
    drawRotala, drawPlantFan, drawAttachedPlants, drawGroundShadows, drawWaterParticles, drawBubbleRipple, drawBubbles,
  } = env;
  let canvasSize = canvas.getBoundingClientRect();
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(([entry]) => { canvasSize = entry.contentRect; }).observe(canvas);
  } else {
    window.addEventListener('resize', () => { canvasSize = canvas.getBoundingClientRect(); });
  }

  const glowTrails = new WeakMap();

  function drawGlowWake(context, fish, species, size, time, palette) {
    const interval = .43 + (fish.id % 7) * .024;
    const step = Math.floor(time / interval + fish.id * .618);
    let trail = glowTrails.get(fish);
    if (!trail) {
      trail = { step: -1, motes: Array(5) };
      glowTrails.set(fish, trail);
    }
    if (step !== trail.step) {
      trail.step = step;
      const phase = step * 2.39996 + fish.id;
      const distance = (species.tailRoot - 8) * size;
      // Release into tank coordinates. The wake keeps drifting when the swimmer turns.
      trail.motes[step % 5] = {
        x: fish.x + distance * fish.facing * Math.cos(fish.pitch),
        y: fish.y + distance * Math.abs(fish.facing) * Math.sin(fish.pitch) + Math.sin(phase) * 3 * size,
        dx: -fish.facing * (4 + 3 * Math.cos(phase)), rise: 4 + 3 * Math.sin(phase),
        phase, start: time, life: 1.35 + .38 * Math.cos(phase * 1.27),
        radius: size * (1.15 + .35 * Math.sin(phase)), kind: step % 7,
      };
    }
    context.save();
    context.lineWidth = .7 * size;
    for (const mote of trail.motes) {
      if (!mote) continue;
      const age = time - mote.start;
      if (age < 0 || age >= mote.life) continue;
      const t = age / mote.life;
      const x = mote.x + mote.dx * age + Math.sin(mote.phase + age * 2) * age * 1.7;
      const y = mote.y - mote.rise * age;
      const r = mote.radius;
      context.globalAlpha = Math.sin(t * Math.PI) ** 1.2 * .85;
      context.drawImage(palette.bloom, x - r * 3.4, y - r * 3.4, r * 6.8, r * 6.8);
      if (context === tankGpu) {
        if (mote.kind === 0) {
          const ray = r * (1.4 + 2.5 * Math.sin(t * Math.PI) ** 4);
          const star = effectTile('glow-star-' + palette.name, art => {
            shape(art, palette.core, p => {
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
          const arcR = r * (1 + .5 * t);
          const arc = effectTile('glow-arc-' + palette.name, art => {
            art.strokeStyle = palette.light;
            art.lineWidth = 4;
            art.lineCap = 'round';
            art.beginPath();
            art.arc(32, 32, 22, -.9 * Math.PI, .68 * Math.PI);
            art.stroke();
          });
          const half = arcR * (32 / 22);
          context.drawImage(arc, x - half, y - half, half * 2, half * 2);
        } else {
          const dot = effectTile('glow-dot-' + palette.name, art => ellipse(art, 32, 32, 24, 20, palette.core));
          context.drawImage(dot, x - r, y - r, r * 2, r * 2);
        }
        continue;
      }
      if (mote.kind === 0) {
        const ray = r * (1.4 + 2.5 * Math.sin(t * Math.PI) ** 4);
        shape(context, palette.core, p => {
          p.moveTo(x, y - ray);
          p.quadraticCurveTo(x, y, x + ray * .82, y);
          p.quadraticCurveTo(x, y, x, y + ray);
          p.quadraticCurveTo(x, y, x - ray * .82, y);
          p.quadraticCurveTo(x, y, x, y - ray);
        });
      } else if (mote.kind === 3 || mote.kind === 5) {
        context.strokeStyle = palette.light;
        context.beginPath();
        context.arc(x, y, r * (1 + .5 * t), -.9 * Math.PI, .68 * Math.PI);
        context.stroke();
      } else {
        ellipse(context, x, y, r * .73, r * .6, palette.core);
      }
    }
    context.restore();
  }

  function drawSwimmingFish(context, fish, species, reflection, canvasScale, time = 0) {
    const facing = fish.facing < 0 ? -1 : 1;
    const size = fishScale(fish) * species.size;
    const palette = glowPalettes[fish.glowColor];
    let emission = .8;
    if (palette && !reducedMotion.matches) {
      drawGlowWake(context, fish, species, size, time, palette);
      emission += .10 * Math.sin(time * 1.1 + fish.id) + .04 * Math.sin(time * .67 + fish.id * 1.8);
    }
    context.save();
    context.translate(fish.x, fish.y);
    context.rotate(fish.pitch * facing);
    context.scale(Math.max(0.13, Math.abs(fish.facing)) * size * facing, size);
    paintFish(context, species, fish.id, fish.colorVariant, fish.tail, fish.swimEffort, reflection, palette, emission, canvasScale * size, species.large && fish.adult);
    context.restore();
  }

  function drawPellets(context, food) {
    if (!pelletImage.complete || !pelletImage.naturalWidth) return;
    for (const pellet of food) {
      context.drawImage(pelletImage, pellet.x - 5, pellet.y - 4, 10, 8);
    }
  }

  function drawLitFish(time, transmission, rays, canvasScale) {
    for (const fish of game.fish) {
      const species = speciesById.get(fish.species);
      const facing = fish.facing < 0 ? -1 : 1;
      const light = waterLightAt(fish.x, fish.y, rays);
      const phase = time * 1.19 + fish.x * 0.051 + fish.y * 0.126;
      const drift = 29 * Math.sin(phase) + 9 * Math.sin(time * 0.92 - fish.x * 0.034);
      const reflection = { center: drift * facing, strength: transmission * (0.22 + 0.63 * light + (1 - fish.y / HEIGHT) * 0.11) };
      ctx.save();
      if (fish.surfaceRipple) {
        const { x, tick } = fish.surfaceRipple;
        const age = game.tick - tick;
        if (age < 48) {
          drawBubbleRipple(x, waterSurfaceY(x, tick / STEPS_PER_SECOND), 3.2, age / 48, 0.76 * transmission);
        }
      }
      if (fish.sandPuff) {
        const { x, y, tick } = fish.sandPuff;
        const age = game.tick - tick;
        if (age < 48) {
          const fade = age / 48;
          ctx.globalAlpha = (1 - fade) * transmission * 0.4;
          for (let mote = 0; mote < 5; mote++) {
            const phase = mote * 2.4 + fish.id;
            ellipse(ctx, x + Math.cos(phase) * (3 + 11 * fade), y - (3 + mote) * fade * 2,
              0.9 + 0.5 * Math.sin(phase), 0.7, '#d7c695');
          }
        }
      }
      ctx.globalAlpha = 1;
      drawSwimmingFish(ctx, fish, species, reflection, canvasScale, time);
      ctx.restore();
    }
  }

  function updateTankFishHover() {
    if (!tankPointer) return;
    const inMarine = tankPointer.surface === marine.canvas;
    const swimmers = inMarine ? marine.fish : game.fish;
    const profiles = inMarine ? marine.speciesById : speciesById;
    for (let index = swimmers.length - 1; index >= 0; index--) {
      const fish = swimmers[index];
      const species = profiles.get(fish.species);
      const size = fishScale(fish) * species.size;
      const angle = fish.pitch * (fish.facing < 0 ? -1 : 1);
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const dx = tankPointer.x - fish.x;
      const dy = tankPointer.y - fish.y;
      const localX = dx * cos + dy * sin;
      const localY = -dx * sin + dy * cos;
      const radiusX = fishTileCenter * size * Math.max(0.13, Math.abs(fish.facing)) + 3;
      const radiusY = 21 * size + 3;
      if ((localX / radiusX) ** 2 + (localY / radiusY) ** 2 <= 1) {
        showFishTooltip(species, tankPointer);
        return;
      }
    }
    showFishTooltip(null, tankPointer);
  }


  const shadow = makeLightingLayer(WIDTH / 2, (HEIGHT - groundShadowTop) / 2);
  const effectTiles = new Map();

  function effectTile(name, paint) {
    if (!effectTiles.has(name)) {
      const art = makeLightingLayer(64, 64);
      paint(art);
      effectTiles.set(name, art.canvas);
    }
    return effectTiles.get(name);
  }

  function drawGpuRipple(gpu, x, y, size, progress, opacity) {
    const tile = effectTile('ripple', art => {
      art.strokeStyle = '#d2fff0';
      art.lineWidth = 2;
      art.beginPath();
      art.arc(32, 32, 29, 0, Math.PI * 2);
      art.stroke();
    });
    const radius = size * (1.02 + 3.5 * progress) + 3 * progress;
    gpu.globalAlpha = opacity * (1 - progress) ** 1.52;
    gpu.drawImage(tile, x-radius, y-radius*.23, radius*2, radius*.46);
    gpu.globalAlpha = 1;
  }

  let lastShadowSample = -1, lastShadowPlants;
  function updateProjectedShadows(slope, time, rays) {
    shadow.resetTransform();
    shadow.clearRect(0, 0, shadow.canvas.width, shadow.canvas.height);
    shadow.scale(.5, .5);
    shadow.translate(0, -groundShadowTop);
    shadow.save();
    shadow.clip(sandOutline);
    shadow.save();
    shadow.globalAlpha = .34;
    shadow.transform(1, 0, -slope, .09, slope * BED, 578 - .09 * BED);
    drawPlantFan(shadow, time, fernPlants, 0, rays, true);
    drawPlantFan(shadow, time, bucePlants, 0, rays, true);
    shadow.restore();
    shadow.globalCompositeOperation = 'source-in';
    shadow.fillStyle = '#142d42';
    shadow.fillRect(0, groundShadowTop, WIDTH, HEIGHT - groundShadowTop);
    shadow.globalCompositeOperation = 'source-over';
    for (const fish of game.fish) {
      const altitude = Math.max(0, BED - fish.y);
      const proximity = clamp(1 - altitude / 183, 0, 1);
      if (proximity === 0) continue;
      const size = fishScale(fish) * speciesById.get(fish.species).size;
      const width = (50 + altitude * 0.23) * size * Math.max(0.28, Math.abs(fish.facing));
      const depth = 11 + altitude * 0.12;
      const x = fish.x + slope * altitude;
      shadow.globalAlpha = proximity ** 1.55 * 0.56;
      shadow.drawImage(fishShadow.canvas, x - width / 2, 576 - depth / 2, width, depth);
    }
    shadow.restore();
  }

  function drawGpuTank(w, h) {
    const gpu = tankGpu;
    const time = game.tick / STEPS_PER_SECOND;
    const transmission = .14 + .86 * (game.water / 100) ** 1.65;
    const lightTime = reducedMotion.matches ? time * .12 : time;
    const plantTime = reducedMotion.matches ? 0 : time;
    const slope = .32 + .045 * Math.sin(lightTime * .17);
    if (!gpu.begin(w, h, lightTime, transmission, slope)) return false;
    const rays = waterRays(time);
    gpu.landscape(env.scenery, 1, 0, HEIGHT);
    for (const stem of movingRotala) {
      const light = waterLightAt(stem.x + stem.lean, stem.y - stem.height * 0.67, rays);
      gpu.globalAlpha = 0.69 + 0.09 * transmission + 0.21 * light * transmission;
      drawRotala(gpu, stem, plantTime, false, true);
    }
    for (const stem of movingRotala) {
      const light = waterLightAt(stem.x + stem.lean, stem.y - stem.height * 0.67, rays);
      gpu.globalAlpha = 0.69 + 0.09 * transmission + 0.21 * light * transmission;
      drawRotala(gpu, stem, plantTime, true, false);
    }
    gpu.globalAlpha = 1;
    gpu.landscape(env.hardscape, 1, woodLayerTop, HEIGHT - woodLayerTop);
    drawAttachedPlants(gpu, plantTime, transmission, rays);
    gpu.globalAlpha = 1;
    gpu.landscape(env.foreground, 3, foregroundTop, HEIGHT - foregroundTop);
    const mote = effectTile('particle', art => ellipse(art, 32, 32, 28, 21, '#b4f0d9'));
    for (const p of particles) {
      const x = (p.x + time*p.speed + Math.sin(time*.33+p.phase)*11 + WIDTH) % WIDTH;
      const y = p.y + Math.cos(time*.42+p.phase)*(4+p.speed);
      gpu.globalAlpha = (.13+.17*transmission)*(.64+.36*Math.sin(p.phase+time*.68));
      gpu.drawImage(mote, x-p.radius, y-p.radius, 2*p.radius, 2*p.radius);
    }
    const shadowSample = Math.floor(game.tick / 3);
    const updateMask = shadowSample !== lastShadowSample || lastShadowPlants !== env.scenery;
    if (updateMask) {
      updateProjectedShadows(slope, reducedMotion.matches ? 0 : shadowSample * 3 / STEPS_PER_SECOND, rays);
      lastShadowSample = shadowSample;
      lastShadowPlants = env.scenery;
    }
    gpu.globalAlpha = transmission;
    gpu.shadow(shadow.canvas, groundShadowTop, updateMask);
    gpu.globalAlpha = 1;
    drawBubbles(time, transmission, rays, false, gpu);
    for (const fish of game.fish) {
      if (fish.surfaceRipple) {
        const age = game.tick - fish.surfaceRipple.tick;
        if (age < 48) drawGpuRipple(gpu, fish.surfaceRipple.x, waterSurfaceY(fish.surfaceRipple.x, time), 3.2, age / 48, transmission);
      }
      if (fish.sandPuff) {
        const age = (game.tick - fish.sandPuff.tick) / 48;
        if (age < 1) {
          gpu.globalAlpha = (1 - age) * transmission * .4;
          for (let i = 0; i < 5; i++) gpu.drawImage(mote, fish.sandPuff.x + Math.cos(i * 2.4 + fish.id) * (3 + 11 * age), fish.sandPuff.y - (3 + i) * age * 2, 2, 1.4);
          gpu.globalAlpha = 1;
        }
      }
    }
    if (fishTexture) {
      gpu.setBlend?.('screen');
      for (const fish of game.fish) {
        const palette = glowPalettes[fish.glowColor];
        if (!palette) continue;
        const species = speciesById.get(fish.species);
        const size = fishScale(fish) * species.size;
        if (!reducedMotion.matches) drawGlowWake(gpu, fish, species, size, time, palette);
        gpu.save();
        const facing = fish.facing < 0 ? -1 : 1;
        gpu.translate(fish.x, fish.y);
        gpu.rotate(fish.pitch * facing);
        gpu.scale(Math.max(.13, Math.abs(fish.facing)) * size * facing, size);
        gpu.globalAlpha = .85;
        gpu.drawImage(palette.bloom, -37, -17, 70, 34);
        gpu.restore();
      }
      gpu.setBlend?.('normal');
      for (const fish of game.fish) {
        const species = speciesById.get(fish.species);
        if (species.large && fish.adult) requestAdultAtlas();
        const size = fishScale(fish) * species.size;
        const palette = glowPalettes[fish.glowColor];
        const sprite = species.id === 'guppy' && fish.id % 2 ? 1 : species.sprite;
        const artwork = fishArtwork(sprite, fish.colorVariant, palette, Boolean(species.large && fish.adult && adultAtlas));
        gpu.save();
        const facing = fish.facing < 0 ? -1 : 1;
        gpu.translate(fish.x, fish.y);
        gpu.rotate(fish.pitch * facing);
        gpu.scale(Math.max(.13, Math.abs(fish.facing)) * size * facing, size);
        gpu.highlight = .9;
        drawFishPose(gpu, artwork, species, { phase: fish.tail, strength: species.flex * fish.swimEffort, tailRoot: species.tailRoot }, Math.sin(fish.tail - 2.45));
        gpu.restore();
      }
    }
    drawBubbles(time, transmission, rays, true, gpu);
    drawPellets(gpu, game.food);
    const murk = (100-game.water)/100;
    if (murk) {
      const tint = effectTile('water', art => { art.fillStyle='#646c42'; art.fillRect(0, 0, 64, 64); });
      gpu.globalAlpha = murk*.76;
      gpu.drawImage(tint, 0, 0, WIDTH, HEIGHT);
    }
    const dirt = (100-game.clean)/100;
    if (dirt) {
      const stain = effectTile('stain', art => {
        const gradient = art.createRadialGradient(32, 32, 3, 32, 32, 32);
        gradient.addColorStop(0, '#3f4523ed'); gradient.addColorStop(.44, '#73723f76'); gradient.addColorStop(1, '#73723f00');
        art.fillStyle=gradient; art.fillRect(0, 0, 64, 64);
      });
      gpu.globalAlpha = dirt*.92;
      for (const {x, y, radius} of stains.slice(0, Math.ceil(stains.length*dirt)))
        gpu.drawImage(stain, x-radius, y-radius*.61, radius*2, radius*1.22);
    }
    gpu.globalAlpha = 1;
    gpu.flush();
    return true;
  }

  function drawTank() {
    const { width, height } = canvasSize;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    if (!gpuAttempted && window.FreshwaterGL) {
      gpuAttempted = true;
      try { tankGpu = window.FreshwaterGL.create(canvas); }
      catch (error) { console.warn("Freshwater Canvas fallback", error); }
    }
    if (tankGpu) {
      try { if (drawGpuTank(pixelWidth,pixelHeight)) return; }
      catch (error) { tankGpu.fail(error); }
    }
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.drawImage(env.scenery, 0, 0, WIDTH, HEIGHT);
    const time = game.tick / STEPS_PER_SECOND;
    const transmission = 0.14 + 0.86 * (game.water / 100) ** 1.65;
    const rays = waterRays(time);
    drawWaterLighting(time, transmission, rays);
    ctx.save();
    ctx.lineCap = 'round';
    for (const stem of movingRotala) {
      const light = waterLightAt(stem.x + stem.lean, stem.y - stem.height * 0.67, rays);
      ctx.globalAlpha = 0.69 + 0.09 * transmission + 0.21 * light * transmission;
      drawRotala(ctx, stem, time);
    }
    ctx.restore();
    ctx.drawImage(env.hardscape, 0, woodLayerTop, WIDTH, HEIGHT - woodLayerTop);
    drawAttachedPlants(ctx, time, transmission, rays);
    ctx.drawImage(env.foreground, 0, foregroundTop, WIDTH, HEIGHT - foregroundTop);
    drawSandLighting(time, transmission);
    drawGroundShadows(transmission, rays);
    drawWaterParticles(time, transmission);
    drawBubbles(time, transmission, rays, false);
    drawLitFish(time, transmission, rays, Math.max(pixelWidth / WIDTH, pixelHeight / HEIGHT));
    drawBubbles(time, transmission, rays, true);
    drawPellets(ctx, game.food);

    const murk = (100 - game.water) / 100;
    ctx.globalAlpha = murk * 0.76;
    ctx.fillStyle = '#646c42';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const dirt = (100 - game.clean) / 100;
    const visibleStains = Math.ceil(stains.length * dirt);
    ctx.globalAlpha = dirt * 0.92;
    for (let index = 0; index < visibleStains; index++) {
      const { x, y, radius } = stains[index];
      const stain = ctx.createRadialGradient(x, y, radius * 0.09, x, y, radius);
      stain.addColorStop(0, '#3f4523ed');
      stain.addColorStop(0.44, '#73723f76');
      stain.addColorStop(1, '#73723f00');
      ellipse(ctx, x, y, radius, radius * 0.61, stain, 0.38);
    }
    ctx.globalAlpha = 1;
  }

  let tap = null;

  function cancelTap() {
    tap = null;
  }

  window.addEventListener('pointerdown', () => {
    clearFishHover();
    if (tap) cancelTap();
  }, true);
  function movedTooFar(event) {
    return Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8;
  }

  for (const [surface, feed] of [
    [canvas, (x, y) => performCare('feed', x * WIDTH, y * HEIGHT)],
    [marine.canvas, marine.feed],
  ]) {
    surface.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
      surface.setPointerCapture(event.pointerId);
    });
    surface.addEventListener('pointermove', event => {
      if (tap?.id === event.pointerId && movedTooFar(event)) cancelTap();
      if (event.pointerType === 'mouse' && !event.buttons) {
        const rect = surface.getBoundingClientRect();
        tankPointer = {
          surface, clientX: event.clientX, clientY: event.clientY,
          x: (event.clientX - rect.left) * WIDTH / rect.width,
          y: (event.clientY - rect.top) * HEIGHT / rect.height,
        };
        updateTankFishHover();
      }
    });
    surface.addEventListener('pointerup', event => {
      if (tap?.id !== event.pointerId) return;
      const moved = movedTooFar(event);
      cancelTap();
      const rect = surface.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (!moved && x >= 0 && x <= 1 && y >= 0 && y <= 1 && !pageSuspended) feed(x, y);
    });
    for (const event of ['pointercancel', 'lostpointercapture']) {
      surface.addEventListener(event, pointer => {
        if (tap?.id === pointer.pointerId) cancelTap();
      });
    }
    surface.addEventListener('contextmenu', cancelTap);
    surface.addEventListener('wheel', cancelTap, { passive: true });
    surface.addEventListener('pointerleave', clearFishHover);
    surface.addEventListener('pointercancel', clearFishHover);
  }
  window.addEventListener('scroll', cancelTap, { capture: true, passive: true });
  window.addEventListener('scroll', event => {
    // Updating the shop can scroll its own list while the pointer stays over the tank.
    if (!tankPointer || event.target === window || event.target.contains?.(tankPointer.surface)) clearFishHover();
  }, { capture: true, passive: true });
  window.addEventListener('resize', clearFishHover);
  window.addEventListener('blur', clearFishHover);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') clearFishHover();
  });
  window.addEventListener('blur', cancelTap);

  let frameId = null;
  let lastFrame = null;
  let timeRemainder = 0;
  let pageSuspended = false;
  let away = true;

  function settleAbsence(now) {
    const summary = economy.catchUp(game, now, { speciesOrder, breed: !upgradingBreeding });
    upgradingBreeding = false;
    prepareSwimmers(summary.born);
    showReturn(summary);
    renderPanel();
    saveGame();
  }

  function refreshSleepingTab() {
    try {
      const latest = window.localStorage.getItem(SAVE_KEY);
      if (latest !== null && latest !== lastSnapshot) {
        game = loadGame();
        lastShadowSample = -1;
        lastShadowPlants = null;
      }
    } catch {
      storageAvailable = false;
    }
  }

  function frame(timestamp) {
    frameId = null;
    if (document.hidden || pageSuspended) return;
    MotionRuntime.frame(timestamp);
    const now = Date.now();
    if (!debugSession && lastFrame !== null && now - game.savedAt > 2000) {
      // A suspended computer may wake without a browser visibility event.
      settleAbsence(now);
      timeRemainder = 0;
    } else if (lastFrame !== null && !debugSession?.paused) {
      timeRemainder += Math.min(timestamp - lastFrame, 1000) * (debugSession?.speed ?? 1);
    }
    if (!debugSession) game.savedAt = Math.max(game.savedAt, now);
    lastFrame = timestamp;
    while (timeRemainder >= STEP_MS) {
      if (!stepGame(!aquariumView.hidden && timeRemainder < 2 * STEP_MS)) break;
      timeRemainder -= STEP_MS;
    }
    flushGameChanges();
    if (!aquariumView.hidden) {
      MotionRuntime.draw(drawTank);
    } else if (!marineView.hidden) {
      marine.render(timestamp, tankPointer?.surface === marine.canvas ? tankPointer : null);
    }
    updateTankFishHover();
    frameId = requestAnimationFrame(frame);
  }

  function resume() {
    if (ctx && frameId === null && !document.hidden && !pageSuspended) {
      if (away && !debugSession) {
        refreshSleepingTab();
        settleAbsence(Date.now());
      }
      away = false;
      frameId = requestAnimationFrame(frame);
    }
  }

  function pause() {
    if (away) return;
    away = true;
    if (frameId !== null) cancelAnimationFrame(frameId);
    frameId = null;
    lastShadowSample = -1;
    lastShadowPlants = null;
    lastFrame = null;
    cancelTap();
    clearFishHover();
    swimRunner.cancel();
    marine.pause();
    saveGame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
    else resume();
  });
  window.addEventListener('pagehide', () => {
    pageSuspended = true;
    pause();
  });
  window.addEventListener('pageshow', () => {
    pageSuspended = false;
    resume();
  });

  function setupSidebarTabs() {
    const tabs = [...document.querySelectorAll('.sidebar-tabs [role="tab"]')];
    function selectTab(selected) {
      clearFishHover();
      if (selected.id === 'shop-tab' && !saleOrder.hidden) {
        setSaleMode(false);
        renderPanel();
      }
      for (const tab of tabs) {
        const active = tab === selected;
        tab.setAttribute('aria-selected', String(active));
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
      }
      renderPanel();
      selected.focus();
    }
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(tab));
      tab.addEventListener('keydown', event => {
        let next;
        switch (event.key) {
          case 'ArrowLeft': next = (index + tabs.length - 1) % tabs.length; break;
          case 'ArrowRight': next = (index + 1) % tabs.length; break;
          case 'Home': next = 0; break;
          case 'End': next = tabs.length - 1; break;
          default: return;
        }
        event.preventDefault();
        selectTab(tabs[next]);
      });
    });
  }

  buyTank.addEventListener('click', () => {
    if (!document.hidden && !pageSuspended && economy.buyTank(game)) commitAction('已在候展区新增一个小鱼缸。');
  });
  upgradeCapacity.addEventListener('click', () => {
    if (!document.hidden && !pageSuspended && economy.invest(game, 'capacity')) {
      commitAction(`已扩容，主鱼缸可容纳 ${game.capacity} 条鱼。`);
    }
  });
  document.getElementById('reserve-shop').addEventListener('click', () => document.getElementById('shop-tab').click());
  setupSidebarTabs();
  const galleryNav = document.getElementById('gallery-nav');
  const galleryLinks = [...galleryNav.querySelectorAll('.gallery-links a')];
  const galleryDrawer = document.getElementById('gallery-drawer');
  const galleryMenuToggle = document.getElementById('gallery-menu-toggle');
  const galleryMobileTitle = document.getElementById('gallery-mobile-title');
  const mobileNavigation = window.matchMedia('(max-width: 60rem)');

  function layoutGalleryNavigation() {
    if (mobileNavigation.matches) {
      galleryDrawer.append(galleryNav);
    } else {
      galleryDrawer.close();
      galleryDrawer.after(galleryNav);
    }
  }

  mobileNavigation.addEventListener('change', layoutGalleryNavigation);
  layoutGalleryNavigation();
  galleryMenuToggle.addEventListener('click', () => {
    clearFishHover();
    galleryDrawer.showModal();
    galleryMenuToggle.setAttribute('aria-expanded', 'true');
  });
  document.getElementById('gallery-menu-close').addEventListener('click', () => galleryDrawer.close());
  galleryDrawer.addEventListener('close', () => {
    if (galleryDrawer.open) return;
    galleryMenuToggle.setAttribute('aria-expanded', 'false');
    if (mobileNavigation.matches) galleryMenuToggle.focus({ preventScroll: true });
  });
  galleryDrawer.addEventListener('click', event => {
    if (event.target === galleryDrawer || event.target.closest('a[href]')) galleryDrawer.close();
  });

  function showGalleryView() {
    clearFishHover();
    cancelTap();
    swimRunner.cancel();
    marine.pause();
    const selected = galleryLinks.find(link => link.hash === location.hash) || galleryLinks[0];
    AquariumSound.visit(selected.hash);
    for (const link of galleryLinks) {
      const active = link === selected;
      document.getElementById(link.hash.slice(1)).hidden = !active;
      if (active) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    if (selected.hash === '#aquarium' || selected.hash === '#reserve') {
      salePool = selected.hash === '#reserve' ? 'reserve' : 'fish';
      const list = salePool === 'reserve' ? reserveList : fishList;
      if (saleControls.parentElement !== list.parentElement) list.before(saleControls);
      renderSaleControls();
    }
    setText(galleryMobileTitle, selected.lastChild.textContent);
    galleryDrawer.close();
    if (shopRows.size) renderPanel();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', showGalleryView);
  showGalleryView();
  setupExhibits();
  for (const species of SPECIES) appendShopItem(species);
  setText(stats.variety, `${SPECIES.length} 种`);
  for (const [action, control] of Object.entries(controls)) {
    control.button.addEventListener('click', () => performCare(action));
  }
  debugControls.toggle?.addEventListener('click', toggleDebug);
  debugControls.pause?.addEventListener('click', () => {
    if (!debugSession) return;
    swimRunner.cancel();
    debugSession.paused = !debugSession.paused;
    lastShadowSample = -1;
    lastShadowPlants = null;
    lastFrame = null;
    renderDebugPanel();
  });
  debugControls.step?.addEventListener('click', () => {
    if (!debugSession?.paused) return;
    for (let step = 0; step < STEPS_PER_SECOND; step++) stepGame();
    flushGameChanges();
  });
  debugControls.speed?.addEventListener('change', () => {
    if (!debugSession) return;
    debugSession.speed = Number(debugControls.speed.value);
    lastShadowSample = -1;
    lastShadowPlants = null;
    lastFrame = null;
  });
  debugControls.coins?.addEventListener('click', () => {
    if (!debugSession) return;
    game.coins += 100;
    setText(feedback, '调试进度已增加 100 金币。');
    renderPanel();
  });
  debugControls.growth?.addEventListener('click', () => {
    if (!debugSession) return;
    for (const fish of game.fish) {
      if (fish.adult) continue;
      fish.growth = 99.5;
      fish.health = 100;
      fish.hunger = 20;
    }
    setText(feedback, '幼鱼已接近长成，良好照料下再过一秒即可育成。');
    renderPanel();
  });
  debugControls.dirty?.addEventListener('click', () => {
    if (!debugSession) return;
    game.water = 25;
    game.clean = 25;
    setText(feedback, '调试水质和清洁度已降至 25%。');
    renderPanel();
  });
  renderPanel();
  resume();
})();

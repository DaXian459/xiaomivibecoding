(() => {
  'use strict';

  const WIDTH = 960;
  const HEIGHT = 600;
  const BED = 563;
  const economy = AquariumEconomy;
  const STEPS_PER_SECOND = economy.stepsPerSecond;
  const STEP_MS = 1000 / STEPS_PER_SECOND;
  const SAVE_INTERVAL = 10 * STEPS_PER_SECOND;
  const FOOD_LIFE = economy.foodLife;
  const CAPACITY = economy.capacity;
  const FOOD_LIMIT = 12;
  const FOOD_PER_FEED = 3;
  const SAVE_KEY = 'my-aquarium.save';
  const SAVE_VERSION = 2;
  const COOLDOWN = { feed: STEPS_PER_SECOND, water: 5 * STEPS_PER_SECOND, clean: 5 * STEPS_PER_SECOND };
  const SPECIES = [
    { id: 'guppy', name: '孔雀鱼', price: economy.starterPrice, unlockAt: 0, speed: 78, sprite: 0,
      swim: { depth: 153, spread: 68, attraction: 0.37, alignment: 0.22, burst: 0.26 },
      tailRoot: -16, tailSwing: 0.26, flex: 4.6, size: 0.99, color: '#74c9b3' },
    { id: 'neon', name: '霓虹灯鱼', price: 25, unlockAt: 0, speed: 100, sprite: 4,
      swim: { depth: 286, spread: 51, attraction: 0.96, alignment: 0.98, burst: 0.32 },
      tailRoot: -17, tailSwing: 0.22, flex: 4.35, size: 0.84, color: '#61d5f3' },
    { id: 'zebra', name: '斑马鱼', price: 30, unlockAt: 0, speed: 119, sprite: 2,
      swim: { depth: 187, spread: 70, attraction: 0.83, alignment: 1.12, burst: 0.46 },
      tailRoot: -20, tailSwing: 0.24, flex: 5.1, size: 0.97, color: '#98c5da' },
    { id: 'rasbora', name: '三角灯鱼', price: 35, unlockAt: 0, speed: 88, sprite: 6,
      swim: { depth: 234, spread: 57, attraction: 0.94, alignment: 0.93, burst: 0.27 },
      tailRoot: -18, tailSwing: 0.24, flex: 3.8, size: 0.93, color: '#e5a277' },
    { id: 'cherry', name: '樱桃鲃', price: 40, unlockAt: 0, speed: 92, sprite: 7,
      swim: { depth: 370, spread: 61, attraction: 0.5, alignment: 0.35, burst: 0.29, habitat: 'cover' },
      tailRoot: -18, tailSwing: 0.24, flex: 4.3, size: 0.94, color: '#e67b70' },
    { id: 'rummy', name: '红鼻剪刀鱼', price: 45, unlockAt: 1, speed: 109, sprite: 5,
      swim: { depth: 319, spread: 44, attraction: 1.13, alignment: 1.35, burst: 0.53 },
      tailRoot: -19, tailSwing: 0.23, flex: 5, size: 0.91, color: '#d9d8be' },
    { id: 'skirt', name: '黑裙灯鱼', price: 50, unlockAt: 1, speed: 84, sprite: 8,
      swim: { depth: 267, spread: 82, attraction: 0.71, alignment: 0.57, burst: 0.29 },
      tailRoot: -18, tailSwing: 0.23, flex: 3, size: 1.02, color: '#98aebc' },
    { id: 'panda', name: '熊猫鼠鱼', price: 55, unlockAt: 1, speed: 68, sprite: 9,
      swim: { depth: 520, spread: 15, attraction: 0.53, alignment: 0.25, burst: 0.37, habitat: 'bottom' },
      tailRoot: -20, tailSwing: 0.29, flex: 3.7, size: 1, color: '#ddd5b8' },
    { id: 'angel', name: '神仙鱼', price: 60, unlockAt: 2, speed: 55, sprite: 3,
      swim: { depth: 296, spread: 75, attraction: 0.53, alignment: 0.29, burst: 0.15, habitat: 'cover' },
      tailRoot: -15, tailSwing: 0.22, flex: 1.9, size: 1.09, color: '#e8c486' },
    { id: 'oto', name: '小精灵鱼', price: 65, unlockAt: 2, speed: 59, sprite: 10,
      swim: { depth: 461, spread: 56, attraction: 0.3, alignment: 0.18, burst: 0.29, habitat: 'graze' },
      tailRoot: -22, tailSwing: 0.29, flex: 4.6, size: 0.9, color: '#a6aa79' },
    { id: 'gourami', name: '丽丽鱼', price: 75, unlockAt: 3, speed: 62, sprite: 11,
      swim: { depth: 137, spread: 48, attraction: 0.21, alignment: 0.15, burst: 0.14, air: true },
      tailRoot: -19, tailSwing: 0.22, flex: 2.75, size: 1.13, color: '#7ab9d9' },
    { id: 'betta', name: '暹罗斗鱼', price: 85, unlockAt: 3, speed: 49, sprite: 12,
      swim: { depth: 126, spread: 55, attraction: 0, alignment: 0, burst: 0.18, habitat: 'territory', air: true },
      tailRoot: -17, tailSwing: 0.28, flex: 4.2, size: 1.05, color: '#7f9beb' },
    { id: 'discus', name: '七彩神仙鱼', price: 120, unlockAt: 4, speed: 50, sprite: 13,
      swim: { depth: 351, spread: 63, attraction: 0.89, alignment: 0.35, burst: 0.13, habitat: 'cover' },
      tailRoot: -21, tailSwing: 0.19, flex: 2.1, size: 1.17, color: '#e8a77c' },
  ];
  const speciesById = new Map(SPECIES.map((species) => [species.id, species]));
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
  };

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const statValue = (value) => Math.round(clamp(value, 0, 100) * 100) / 100;
  const between = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
  const whole = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;
  const random = (min, max) => min + Math.random() * (max - min);
  const fishScale = (fish) => 0.74 + fish.growth * 0.0056;
  const formatStat = (value) => Number(value.toFixed(2)).toString();
  const wrapAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
  const grazingSpots = [[92, 461], [151, 492], [221, 443], [294, 444], [339, 510],
    [706, 490], [761, 454], [817, 476], [888, 503], [926, 458]];

  function addMotion(fish, tick) {
    const { speed, swim } = speciesById.get(fish.species);
    const dx = Math.cos(fish.angle);
    const dy = Math.sin(fish.angle);
    return {
      ...fish,
      dx, dy,
      speed: speed * 0.67,
      pace: random(0.88, 1.13),
      turnRate: 0,
      pitch: dy * 0.54,
      tail: random(0, 2 * Math.PI),
      stroke: random(0, 1),
      strokeRate: random(0.94, 1.62),
      swimEffort: 1,
      facing: dx < 0 ? -1 : 1,
      goal: null,
      foodTarget: null,
      restUntil: 0,
      breatheAt: swim.air ? tick + Math.round(random(360, 840)) : Infinity,
      surfaceRipple: null,
      sandPuff: null,
    };
  }

  function createFish(id, species, tick, x = random(235, 725), y, angle = random(-Math.PI, Math.PI)) {
    const { depth, spread } = speciesById.get(species).swim;
    y ??= depth + random(-spread, spread) * 0.72;
    return addMotion({ id, species, x, y, angle, hunger: 20, health: 100, growth: 0, adult: false }, tick);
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

  function validGame(game, version) {
    if (!game || !whole(game.tick, 0, Number.MAX_SAFE_INTEGER - 2e6) ||
        !whole(game.coins, 0, Number.MAX_SAFE_INTEGER) || !between(game.water, 0, 100) ||
        !between(game.clean, 0, 100) || !Array.isArray(game.fish) || game.fish.length > CAPACITY ||
        !Array.isArray(game.food) || game.food.length > FOOD_LIMIT || !game.readyAt) return false;

    function validFish(fish) {
      return fish && whole(fish.id, 1, Number.MAX_SAFE_INTEGER) && speciesById.has(fish.species) &&
        between(fish.x, 0, WIDTH) && between(fish.y, 0, HEIGHT) && between(fish.angle, -2 * Math.PI, 2 * Math.PI) &&
        between(fish.hunger, 0, 100) && between(fish.health, 0, 100) && between(fish.growth, 0, 100) &&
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

    if (version !== SAVE_VERSION || !Array.isArray(game.reserve) ||
        !game.reserve.every(fish => validFish(fish) && fish.adult) || !Array.isArray(game.catalog) ||
        !game.catalog.every(id => speciesById.has(id)) || new Set(game.catalog).size !== game.catalog.length ||
        !game.exhibits || !whole(game.hall, 0, 2) || !whole(game.legacyTier, 0, 4) ||
        typeof game.feeder !== 'boolean' || typeof game.filter !== 'boolean' ||
        !whole(game.coinUnits, 0, economy.unitsPerCoin - 1) || !whole(game.savedAt, 0, Number.MAX_SAFE_INTEGER) ||
        !whole(game.nextId, 1, Number.MAX_SAFE_INTEGER)) return false;
    const all = [...game.fish, ...game.reserve];
    return new Set(all.map(fish => fish.id)).size === all.length &&
      all.every(fish => fish.id < game.nextId && (!fish.adult || game.catalog.includes(fish.species))) &&
      ['school', 'bottom'].every(key => game.exhibits[key] === null ||
        (Array.isArray(game.exhibits[key]) && game.exhibits[key].length <= CAPACITY &&
         game.exhibits[key].every(fish => fish && whole(fish.id, 1, game.nextId - 1) && speciesById.has(fish.species))));
  }

  function loadGame() {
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
          loadNotice = '原有鱼群、金币和已解锁鱼种已迁入展馆。';
        }
        game.fish = game.fish.map((fish) => addMotion(fish, game.tick));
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

    const pack = ({ id, species, x, y, angle, hunger, health, growth, adult }) =>
      ({ id, species, x, y, angle, hunger, health, growth, adult });
    const snapshot = { version: SAVE_VERSION, game: { ...game, fish: game.fish.map(pack), reserve: game.reserve.map(pack) } };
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
  let fishReflectionTexture = null;
  const waitingFishIcons = [];
  const fishImage = new Image();
  fishImage.addEventListener('load', () => {
    const layer = document.createElement('canvas');
    layer.width = fishImage.naturalWidth;
    layer.height = fishImage.naturalHeight;
    const art = layer.getContext('2d');
    art.drawImage(fishImage, 0, 0);
    shadeFishAtlas(art);
    fishTexture = layer;
    fishReflectionTexture = tintSilhouette(layer, '#f0ffda');
    for (const { icon, species, variant } of waitingFishIcons) drawFishIcon(icon, species, variant);
    waitingFishIcons.length = 0;
  }, { once: true });
  fishImage.addEventListener('error', () => { waitingFishIcons.length = 0; }, { once: true });
  fishImage.src = 'fish-sprites.svg';

  function drawFishTile(context, sprite, layer, reflection = 0, left = -fishTileCenter, top = -fishTileCenter,
    right = fishTileCenter, bottom = fishTileCenter) {
    const column = sprite % 2 * 4 + layer;
    const row = Math.floor(sprite / 2);
    const width = right - left;
    const height = bottom - top;
    const sourceX = column * fishTileSize + (left + fishTileCenter) * fishTileScale;
    const sourceY = row * fishTileSize + (top + fishTileCenter) * fishTileScale;
    const sourceWidth = width * fishTileScale;
    const sourceHeight = height * fishTileScale;
    context.drawImage(fishTexture, sourceX, sourceY, sourceWidth, sourceHeight, left, top, width, height);
    if (reflection > 0.035) {
      const opacity = context.globalAlpha;
      context.globalAlpha = opacity * reflection;
      context.drawImage(fishReflectionTexture, sourceX, sourceY, sourceWidth, sourceHeight, left, top, width, height);
      context.globalAlpha = opacity;
    }
  }

  function fishSpinePoint(x, { phase, strength, tailRoot }) {
    const progress = clamp((fishHeadStart - x) / (fishHeadStart - tailRoot), 0, 1);
    const wave = phase - 2.05 * progress;
    const flex = strength * progress ** 1.85;
    return { x: x + 0.24 * flex * Math.cos(wave + 0.42), y: flex * Math.sin(wave) };
  }

  function fishReflectionAt(pose, x) {
    if (!pose?.reflection) return 0;
    const { center, strength } = pose.reflection;
    const falloff = Math.max(0, 1 - Math.abs(x - center) / 26);
    return strength * falloff ** 1.42;
  }

  function drawFishBody(context, sprite, pose) {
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
      drawFishTile(context, sprite, fishLayers.body, fishReflectionAt(pose, (left + right) / 2), left - overlap, -25, right + overlap, 26);
      context.restore();
      left = right;
      start = end;
    }
    drawFishTile(context, sprite, fishLayers.body, fishReflectionAt(pose, 21), fishHeadStart - overlap, -25, 34, 26);
  }

  function drawBodyFin(context, sprite, pose, dorsal) {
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
    drawFishTile(context, sprite, fishLayers.fins, fishReflectionAt(pose, hingeX - 3) * 0.77, -32,
      dorsal ? -fishTileCenter : 0, 25, dorsal ? 0 : fishTileCenter);
    context.restore();
  }

  function drawPectoral(context, sprite, pose) {
    const hinge = pose ? fishSpinePoint(7, pose) : { x: 7, y: 0 };
    context.save();
    context.translate(hinge.x, hinge.y + 1.35);
    if (pose) {
      const paddle = pose.phase * 1.61 + 0.77;
      context.rotate(0.38 * Math.sin(paddle) - 0.08);
      context.scale(0.88 + 0.15 * Math.cos(paddle), 0.8 + 0.23 * Math.cos(paddle - 0.44));
    }
    drawFishTile(context, sprite, fishLayers.pectoral, fishReflectionAt(pose, -2) * 0.76, -20, -4, 4, 14);
    context.restore();
  }

  function paintFish(context, species, variant, phase = null, effort = 1, reflection = null) {
    const beat = phase === null ? 0 : Math.sin(phase - 2.45);
    if (!fishTexture) {
      shape(context, species.color, (p) => {
        p.moveTo(-10, 0);
        p.lineTo(-34 + 3 * beat, -10);
        p.lineTo(-30, 0);
        p.lineTo(-34 + 3 * beat, 10);
      });
      ellipse(context, 0, 0, 19, 8, species.color);
      ellipse(context, 12, -2, 2.6, 2.6, '#143240');
      return;
    }

    const sprite = species.id === 'guppy' && variant % 2 === 1 ? 1 : species.sprite;
    const pose = phase === null ? null : { phase, strength: species.flex * effort, tailRoot: species.tailRoot, reflection };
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
    drawFishTile(context, sprite, fishLayers.tail, fishReflectionAt(pose, species.tailRoot - 14) * 0.76);
    context.restore();
    if (pose) {
      drawBodyFin(context, sprite, pose, true);
      drawBodyFin(context, sprite, pose, false);
      drawFishBody(context, sprite, pose);
    } else {
      drawFishTile(context, sprite, fishLayers.fins);
      drawFishTile(context, sprite, fishLayers.body);
    }
    drawPectoral(context, sprite, pose);
  }

  function drawFishIcon(icon, species, variant) {
    const art = icon.getContext('2d');
    art.resetTransform();
    art.clearRect(0, 0, icon.width, icon.height);
    art.translate(65, 43);
    art.scale(1.13, 1.05);
    paintFish(art, species, variant);
  }

  function fishIcon(id, variant) {
    const icon = element('canvas', 'fish-icon');
    icon.width = 120;
    icon.height = 84;
    icon.setAttribute('aria-hidden', 'true');
    const species = speciesById.get(id);
    drawFishIcon(icon, species, variant);
    if (!fishImage.complete) waitingFishIcons.push({ icon, species, variant });
    return icon;
  }

  const fishRows = new Map();
  const shopRows = new Map();
  const reserveList = document.getElementById('reserve-list');
  const saleToggle = document.getElementById('sale-toggle');
  const saleOrder = document.getElementById('sale-order');
  const salePreview = document.getElementById('sale-preview');
  const saleReceipt = document.getElementById('sale-receipt');
  const selectDisplay = document.getElementById('select-display');
  const sellSelected = document.getElementById('sell-selected');
  const saleSelection = new Set();
  const shopPriceOf = id => speciesById.get(id).price;
  const ui = Object.fromEntries(['income-rate', 'offline-limit', 'care-bonus', 'care-reasons', 'reserve-count',
    'catalog-count', 'catalog-list', 'exhibit-count', 'theme-list', 'investments', 'return-report', 'return-results',
    'return-next'].map(id => [id, document.getElementById(id)]));
  const investmentRows = new Map();
  const themeRows = {};
  const catalogItems = new Map();
  const schoolTag = document.getElementById('school-tag');
  let visibleSchools = new Set();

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

  function transferFish(id) {
    if (document.hidden || pageSuspended) return;
    const toReserve = game.fish.some(item => item.id === id);
    if (!economy.moveExhibitFish(game, id, toReserve)) return;
    if (!toReserve) {
      const index = game.fish.length - 1;
      game.fish[index] = addMotion(game.fish[index], game.tick);
    }
    commitAction(toReserve ? '已转入候展区，展位已腾出。' : '已调回展缸，开始计收展览收入。');
  }

  function setSaleMode(open) {
    saleSelection.clear();
    saleOrder.hidden = !open;
    saleToggle.setAttribute('aria-expanded', String(open));
    setText(saleToggle, open ? '取消出售' : '出售鱼群');
    setText(saleReceipt, '');
  }

  function renderSalePreview(currentRate) {
    const offer = economy.quoteSale(game, saleSelection, shopPriceOf);
    sellSelected.disabled = Boolean(offer.blocked);
    selectDisplay.disabled = !game.fish.length;
    const allSelected = game.fish.length && game.fish.every(fish => saleSelection.has(fish.id));
    setText(selectDisplay, allSelected ? '取消全选在展鱼' : '全选在展鱼');
    const summary = `已选 ${offer.count} 条 · 售价 ${offer.value} 金币 · 出售后收入 ${formatStat(offer.rateAfter)} / 分钟（${signed(offer.rateAfter - currentRate)}）`;
    setText(salePreview, offer.count ? [summary, offer.blocked].filter(Boolean).join('。') : offer.blocked);
  }

  saleToggle.addEventListener('click', () => {
    setSaleMode(saleOrder.hidden);
    renderPanel();
  });
  selectDisplay.addEventListener('click', () => {
    const clear = game.fish.every(fish => saleSelection.has(fish.id));
    for (const fish of game.fish) {
      if (clear) saleSelection.delete(fish.id);
      else saleSelection.add(fish.id);
    }
    renderPanel();
  });
  sellSelected.addEventListener('click', () => {
    if (document.hidden || pageSuspended || saleOrder.hidden) return;
    const offer = economy.sellFish(game, saleSelection, shopPriceOf);
    if (!offer) {
      renderPanel();
      return;
    }
    setSaleMode(false);
    const message = `已出售 ${offer.count} 条鱼，获得 ${offer.value} 金币。`;
    setText(saleReceipt, message);
    commitAction(message);
    (saleToggle.disabled ? document.getElementById('fish-tab') : saleToggle).focus();
  });

  function appendFish(fish) {
    const row = element('li', 'fish-card');
    const heading = element('div', 'fish-card-header');
    const stage = element('span', 'fish-life');
    heading.append(fishIcon(fish.species, fish.id), element('h3', '', speciesById.get(fish.species).name), stage);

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
      renderSalePreview(economy.rate(game));
    });
    choice.append(checkbox, priceLabel);
    row.append(heading, metrics, action, choice);
    fishRows.set(fish.id, { row, stage, meters, metrics, action, choice, checkbox, priceLabel, species: fish.species });
  }

  function appendShopItem(species) {
    const row = element('li', 'shop-card');
    const name = element('div');
    const detail = element('p', 'shop-detail');
    detail.id = `shop-${species.id}-detail`;
    name.append(element('h3', '', species.name), detail);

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
    row.append(fishIcon(species.id, 2), name, button);
    shopList.appendChild(row);
    shopRows.set(species.id, { detail, button });
  }

  function shopRestriction(species) {
    if (!economy.unlocked(game, species.unlockAt)) {
      return `首育 ${game.catalog.length} / ${economy.requiredSpecies(species.unlockAt)} 种解锁`;
    }
    if (game.fish.length >= CAPACITY) return '鱼缸已满';
    if (game.coins < species.price) return `还差 ${species.price - game.coins} 金币`;
    return '';
  }

  function careRestriction(action) {
    const remaining = Math.ceil((game.readyAt[action] - game.tick) / STEPS_PER_SECOND);
    if (remaining > 0) return `冷却 ${remaining} 秒`;
    if (action === 'feed' && game.food.length > FOOD_LIMIT - FOOD_PER_FEED) return '鱼食已满';
    return '';
  }

  function renderPanel() {
    setText(stats.coins, game.coins);
    setText(stats.water, formatStat(game.water));
    setText(stats.clean, formatStat(game.clean));
    setText(stats.capacity, `${game.fish.length} / ${CAPACITY}`);
    for (const [action, control] of Object.entries(controls)) {
      const restriction = careRestriction(action);
      control.button.disabled = Boolean(restriction);
      setText(control.detail, restriction || control.hint);
    }
    const counts = economy.matureCounts(game.fish);
    const currentRate = economy.rate(game, game.fish, counts);
    setText(ui['income-rate'], formatStat(currentRate));
    setText(ui['reserve-count'], game.reserve.length);
    const activeIds = new Set(game.fish.map(fish => fish.id));
    const owned = new Map([...game.fish, ...game.reserve].map(fish => [fish.id, fish]));
    saleToggle.disabled = !owned.size && saleOrder.hidden;
    for (const id of saleSelection) if (!owned.has(id)) saleSelection.delete(id);
    if (!saleOrder.hidden) renderSalePreview(currentRate);
    for (const [id, entry] of fishRows) {
      if (!owned.has(id) || owned.get(id).species !== entry.species) {
        entry.row.remove();
        fishRows.delete(id);
      }
    }
    for (const fish of owned.values()) {
      if (!fishRows.has(fish.id)) appendFish(fish);
      const { row, stage, meters, metrics, action, choice, checkbox, priceLabel } = fishRows.get(fish.id);
      const active = activeIds.has(fish.id);
      const list = active ? fishList : reserveList;
      if (row.parentElement !== list) list.appendChild(row);
      const school = active && fish.adult && economy.schooling(fish.species, counts);
      setText(stage, school ? '成鱼 · 群游 ×1.4' : fish.adult ? '成鱼' : '幼鱼');
      metrics.hidden = !active;
      action.hidden = !fish.adult || !saleOrder.hidden;
      choice.hidden = saleOrder.hidden;
      if (!saleOrder.hidden) {
        const price = economy.salePrice(fish, shopPriceOf(fish.species));
        checkbox.checked = saleSelection.has(fish.id);
        setText(priceLabel, `出售 · ${price} 金币`);
        checkbox.setAttribute('aria-label', `出售${speciesById.get(fish.species).name} #${fish.id}，${price} 金币`);
      }
      if (fish.adult) {
        const projected = active ? game.fish.filter(item => item.id !== fish.id) : [...game.fish, fish];
        const delta = economy.rate(game, projected) - currentRate;
        action.disabled = !active && game.fish.length >= CAPACITY;
        setText(action, action.disabled ? '展位已满' :
          `${active ? '转为候展' : '调回展出'} · ${signed(delta)} / 分钟`);
        action.setAttribute('aria-label', `${speciesById.get(fish.species).name} #${fish.id}，${action.textContent}`);
      }
      if (active) for (const [key, meter] of Object.entries(meters)) {
        setText(meter.value, formatStat(fish[key]));
        meter.fill.style.width = `${fish[key]}%`;
      }
    }
    for (const species of SPECIES) {
      const { detail, button } = shopRows.get(species.id);
      const restriction = shopRestriction(species);
      button.disabled = Boolean(restriction);
      const candidate = { species: species.id, adult: false, hunger: 20, health: 100 };
      const projected = [...game.fish, candidate];
      const now = economy.rate(game, projected) - currentRate;
      candidate.adult = true;
      const later = economy.rate(game, projected) - currentRate;
      setText(detail, `即时 ${signed(now)} · 成年 ${signed(later)} / 分钟${restriction ? ' · ' + restriction : ''}`);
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
    for (const species of SPECIES) {
      const item = element('li');
      ui['catalog-list'].append(item);
      catalogItems.set(species.id, item);
    }
  }

  function renderExhibits(counts) {
    visibleSchools = new Set(economy.schoolSpecies.filter(id => economy.schooling(id, counts)));
    schoolTag.hidden = !visibleSchools.size;
    if (visibleSchools.size) setText(schoolTag, '灯鱼成群 · ' + speciesSummary([...visibleSchools]));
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
        setText(detail, '霓虹灯鱼、斑马鱼、三角灯鱼或红鼻剪刀鱼。完成后离线经营延长至 2 小时。');
      } else {
        setText(status, `首育 ${Math.min(game.catalog.length, 5)}/5 种 · 底栖成鱼 ${Number(!!counts.panda) + Number(!!counts.oto)}/2 种`);
        setText(detail, '同时展出成年熊猫鼠鱼和小精灵鱼。完成两个主题展即可改造展厅。');
      }
    }
    setText(ui['exhibit-count'], Object.values(game.exhibits).filter(Boolean).length + ' / 2');
    setText(ui['catalog-count'], game.catalog.length + ' / ' + SPECIES.length);
    for (const species of SPECIES) {
      const collected = game.catalog.includes(species.id);
      const item = catalogItems.get(species.id);
      item.classList.toggle('collected', collected);
      setText(item, species.name + (collected ? ' · 已育成' : ' · 待育成'));
    }
  }

  function showReturn(summary) {
    if (summary.seconds < 1) return;
    const minutes = Math.floor(summary.seconds / 60);
    const duration = (minutes ? minutes + ' 分 ' : '') + summary.seconds % 60 + ' 秒';
    const grown = summary.grown.length ? '长成了' + speciesSummary(summary.grown) : '本次没有新成鱼';
    setText(ui['return-results'], `实际经营 ${duration}，到账 ${summary.coins} 金币。 ${grown}。`);
    const equipment = ['feeder', 'filter', 'hall'].find(key => {
      const { price, blocked } = economy.investment(game, key);
      return !blocked && price <= game.coins;
    });
    const available = SPECIES.find(item => !game.catalog.includes(item.id) && !shopRestriction(item));
    let next = '投喂鱼群，查看本缸的照料加成。';
    if (equipment) next = '可投资' + investmentRows.get(equipment).title + '。';
    else if (available) next = '可购买' + available.name + '，继续收集图鉴。';
    else if (game.fish.length === CAPACITY && game.fish.some(fish => fish.adult)) next = '可将一条成鱼转入候展，腾出展位。';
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
    setSaleMode(false);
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
      setText(feedback, '已进入调试模式。');
    }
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
      for (let index = 0; index < FOOD_PER_FEED; index++) {
        game.food.push({
          x: clamp(x + (index - 1) * 14, 9, WIDTH - 9),
          y: clamp(y + (index % 2) * 7, 8, BED),
          speed: random(18, 36),
          phase: random(0, 2 * Math.PI),
          born: game.tick,
        });
      }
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
    game.coins -= species.price;
    game.fish.push(fish);
    setText(feedback, `已花费 ${species.price} 金币购买一条${species.name}。`);
    renderPanel();
    saveGame();
  }

  let panelDirty = false;
  let saveDue = false;
  const grownOnline = [];
  let firstRewards = 0;

  function moveFood() {
    for (let index = game.food.length - 1; index >= 0; index--) {
      const food = game.food[index];
      const age = game.tick - food.born;
      if (age >= FOOD_LIFE) {
        game.food.splice(index, 1);
        game.water = statValue(game.water - 2);
        panelDirty = true;
        continue;
      }
      if (food.y < BED) {
        food.y = Math.min(BED, food.y + food.speed / STEPS_PER_SECOND);
        food.x = clamp(food.x + Math.sin(food.phase + age * 0.035) * 0.16, 8, WIDTH - 8);
      }
    }
  }

  function chooseSwimGoal(fish, swim) {
    const direction = fish.x < 210 ? 1 : fish.x > 750 ? -1 : Math.sign(fish.dx) || 1;
    let x = clamp(fish.x + direction * random(250, 460), 139, WIDTH - 139);
    let y = swim.depth + random(-swim.spread, swim.spread);
    const habitat = swim.habitat;
    if (habitat === 'bottom') {
      x = clamp(fish.x + direction * random(70, 138), 125, WIDTH - 125);
    } else if (habitat === 'graze') {
      const first = fish.x < WIDTH / 2 ? 0 : 5;
      const spot = Math.floor(random(0, 5));
      [x, y] = grazingSpots[first + spot];
      if (Math.abs(x - fish.x) < 35 && Math.abs(y - fish.y) < 25) {
        [x, y] = grazingSpots[first + (spot + 2) % 5];
      }
    } else if (habitat === 'cover') {
      const left = (fish.x < WIDTH / 2) !== (Math.random() < 0.28);
      x = left ? random(157, 416) : random(565, 819);
    } else if (habitat === 'territory') {
      const home = 165 + ((fish.id * 5) % 12) * 57;
      x = home + random(-103, 103);
    }
    fish.goal = { x, y, until: game.tick + Math.round(random(420, 740)), surface: false };
    fish.restUntil = 0;
  }

  function findFishFood(fish) {
    let closest = null;
    const range = 165 + fish.hunger * 0.43;
    let best = range ** 2;
    for (const food of game.food) {
      const dx = food.x - fish.x;
      const dy = food.y - fish.y;
      const behind = Math.max(0, -(dx * fish.dx + dy * fish.dy));
      const score = (dx * dx + dy * dy + behind * behind * 0.45) * (food === fish.foodTarget ? 0.71 : 1);
      if (score < best) {
        closest = food;
        best = score;
      }
    }
    return closest;
  }

  function steerFish(fish) {
    const { speed, size, swim } = speciesById.get(fish.species);
    const tick = game.tick;
    const food = findFishFood(fish);
    fish.foodTarget = food;
    if (!food && tick >= fish.breatheAt) {
      fish.goal = { x: clamp(fish.x + fish.dx * 35, 92, WIDTH - 92), y: 29, until: tick + 480, surface: true };
      fish.restUntil = 0;
      fish.breatheAt = tick + Math.round(random(900, 1510));
    }
    if (!fish.goal || tick >= fish.goal.until || (fish.restUntil && tick >= fish.restUntil)) {
      chooseSwimGoal(fish, swim);
    }

    let goal = fish.goal;
    const habitat = swim.habitat;
    const settles = goal.surface || habitat === 'bottom' || habitat === 'graze' || habitat === 'cover';
    const arrival = goal.surface ? 10 : habitat === 'graze' ? 13 : settles ? 20 : 36;
    if (!food && !fish.restUntil && Math.hypot(goal.x - fish.x, goal.y - fish.y) <= arrival) {
      if (settles) {
        const wait = goal.surface ? random(26, 44) : habitat === 'graze' ? random(91, 157) : random(39, 86);
        fish.restUntil = tick + Math.round(wait);
        if (goal.surface) fish.surfaceRipple = { x: fish.x + fish.dx * 8, tick };
        if (habitat === 'bottom') fish.sandPuff = { x: fish.x + fish.dx * 19, y: fish.y + 12, tick };
      } else {
        chooseSwimGoal(fish, swim);
        goal = fish.goal;
      }
    }
    const resting = !food && fish.restUntil > tick;
    const surfacing = !food && goal.surface;
    const intercept = food ? Math.min(0.8, Math.hypot(food.x - fish.x, food.y - fish.y) / (speed * 2.4)) : 0;
    const aimX = food ? food.x : goal.x;
    const aimY = food ? Math.min(BED - 8, food.y + food.speed * intercept) : goal.y;
    const distance = Math.hypot(aimX - fish.x, aimY - fish.y);
    const aimStrength = resting ? 0 : food ? 2.15 : surfacing ? 1.75 : 1;
    let x = (aimX - fish.x) / Math.max(1, distance) * aimStrength + fish.dx * 0.23;
    let y = (aimY - fish.y) / Math.max(1, distance) * aimStrength + fish.dy * 0.23;

    let schoolX = 0;
    let schoolY = 0;
    let neighbors = 0;
    const body = size * fishScale(fish);
    for (const other of game.fish) {
      if (other === fish) continue;
      const dx = other.x - fish.x;
      const dy = other.y - fish.y;
      const squared = dx * dx + dy * dy;
      if (squared >= 241 ** 2) continue;
      const sameSpecies = other.species === fish.species;
      const territorial = sameSpecies && habitat === 'territory';
      const space = territorial ? 145 : 19 + 20 * (body + fishScale(other) * speciesById.get(other.species).size);
      const distance = Math.max(1, Math.sqrt(squared));
      const nx = dx / distance;
      const ny = squared === 0 ? (fish.id < other.id ? 1 : -1) : dy / distance;
      if (distance < space) {
        const pressure = (1 - distance / space) * (territorial ? 1.65 : food ? 1.55 : 2.8);
        x -= nx * pressure;
        y -= ny * pressure;
      }
      if (food || surfacing || resting || !sameSpecies || swim.attraction === 0) continue;
      const attention = (1 - distance / 265) * (0.74 + 0.26 * Math.max(0, nx * fish.dx + ny * fish.dy));
      const attraction = clamp((distance - space) / 105, 0, 1) * swim.attraction;
      schoolX += (nx * attraction + other.dx * swim.alignment) * attention;
      schoolY += (ny * attraction + other.dy * swim.alignment) * attention;
      neighbors += attention;
    }
    x += schoolX / Math.max(0.65, neighbors);
    y += schoolY / Math.max(0.65, neighbors);

    // Look ahead so a turn starts before the fish reaches the glass.
    const lookAhead = fish.speed * 0.47;
    const aheadX = fish.x + fish.dx * lookAhead;
    const aheadY = fish.y + fish.dy * lookAhead;
    const wallX = Math.max(0, 113 - aheadX) - Math.max(0, aheadX - (WIDTH - 113));
    const wallY = Math.max(0, 83 - aheadY) - Math.max(0, aheadY - (BED - 41));
    x += wallX / (food ? 99 : 43);
    if (!surfacing) y += wallY / (food ? 135 : habitat === 'bottom' ? 93 : 59);
    if (!food && !surfacing) y += clamp((swim.depth - fish.y) / 175, -0.85, 0.85);

    const turn = wrapAngle(Math.atan2(y, x) - fish.angle);
    const turnLimit = resting ? 0.65 : food ? 5.2 : surfacing ? 4 : 2.34 + swim.burst * 1.75;
    const pulse = (1 - fish.stroke) ** 3;
    const cruise = 0.73 - swim.burst * 0.47 + pulse * swim.burst * 2.05;
    const pace = resting ? 0.036 : food ? clamp(distance / 49, 0.29, 1.29)
      : surfacing ? clamp(distance / 72, 0.32, 0.86)
        : settles ? cruise * clamp(distance / 62, 0.36, 1) : cruise;
    fish.steerTurn = clamp(turn * 5.4, -turnLimit, turnLimit);
    fish.steerSpeed = speed * fish.pace * pace * (1 - Math.min(0.69, Math.abs(turn) * 0.247));
    fish.steerPitch = resting && surfacing ? -0.46 : resting && habitat === 'bottom'
      ? 0.19 + Math.sin(tick * 0.18) * 0.16 : resting && habitat === 'graze' ? 0.04 + Math.sin(tick * 0.12) * 0.08 : null;
  }

  function moveFish(fish) {
    const { size, speed } = speciesById.get(fish.species);
    fish.turnRate += (fish.steerTurn - fish.turnRate) * 0.20;
    fish.angle = wrapAngle(fish.angle + fish.turnRate / STEPS_PER_SECOND);
    fish.dx = Math.cos(fish.angle);
    fish.dy = Math.sin(fish.angle);
    const throttle = (fish.steerSpeed - fish.speed) / speed;
    fish.speed += (fish.steerSpeed - fish.speed) * (throttle < 0 ? 0.105 : 0.12);
    fish.stroke = (fish.stroke + fish.strokeRate / STEPS_PER_SECOND) % 1;
    fish.x = clamp(fish.x + fish.dx * fish.speed / STEPS_PER_SECOND, 24, WIDTH - 24);
    fish.y = clamp(fish.y + fish.dy * fish.speed / STEPS_PER_SECOND, 25, BED - 7);
    fish.pitch += ((fish.steerPitch ?? fish.dy * 0.54) - fish.pitch) * 0.17;
    fish.tail = (fish.tail + 0.026 + fish.speed / 510) % (Math.PI * 4 * 100);
    const effort = 0.24 + fish.speed / speed * 0.73 + Math.max(0, throttle) * 0.65 + Math.abs(fish.turnRate) * 0.06;
    fish.swimEffort += (effort - fish.swimEffort) * 0.13;
    if (Math.abs(fish.dx) > 0.10) fish.facing += (Math.sign(fish.dx) - fish.facing) * 0.18;

    if (!game.food.length) return;
    const reach = 17 * fishScale(fish) * size;
    const mouthX = fish.x + fish.dx * reach;
    const mouthY = fish.y + fish.dy * reach;
    const foodIndex = game.food.findIndex((food) => (food.x - mouthX) ** 2 + (food.y - mouthY) ** 2 < 13 ** 2);
    if (foodIndex !== -1) {
      // Removing the pellet here prevents later fish in the same step from eating it.
      game.food.splice(foodIndex, 1);
      fish.hunger = statValue(fish.hunger - 20);
      panelDirty = true;
    }
  }

  function stepGame() {
    game.tick++;
    moveFood();
    for (const fish of game.fish) steerFish(fish);
    for (const fish of game.fish) moveFish(fish);
    if (game.tick % STEPS_PER_SECOND === 0) {
      const speciesBefore = game.catalog.length;
      economy.advance(game, 1, grownOnline);
      firstRewards += 20 * (game.catalog.length - speciesBefore);
      panelDirty = true;
      if (grownOnline.length) saveDue = true;
    }
    if (game.tick % SAVE_INTERVAL === 0) saveDue = true;
    for (const readyAt of Object.values(game.readyAt)) {
      if (readyAt >= game.tick && (readyAt - game.tick) % STEPS_PER_SECOND === 0) panelDirty = true;
    }
  }

  function flushGameChanges() {
    if (panelDirty) renderPanel();
    if (grownOnline.length) {
      const bonus = firstRewards ? `，首次育成奖励 ${firstRewards} 金币` : '';
      setText(feedback, `${speciesSummary(grownOnline)}已长成${bonus}。`);
      grownOnline.length = 0;
      firstRewards = 0;
    }
    if (saveDue) saveGame();
    panelDirty = false;
    saveDue = false;
  }

  const sandOutline = new Path2D();
  sandOutline.moveTo(0, 526);
  sandOutline.bezierCurveTo(170, 498, 282, 529, 394, 541);
  sandOutline.bezierCurveTo(503, 553, 590, 534, 693, 519);
  sandOutline.quadraticCurveTo(812, 501, WIDTH, 530);
  sandOutline.lineTo(WIDTH, HEIGHT);
  sandOutline.lineTo(0, HEIGHT);
  sandOutline.closePath();

  function sceneryRandom(seed) {
    return (min, max) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return min + (max - min) * seed / 2 ** 32;
    };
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

  function makeScenery() {
    const scene = document.createElement('canvas');
    scene.width = WIDTH;
    scene.height = HEIGHT;
    const art = scene.getContext('2d');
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

  const lightShafts = [[60, 108, 430, -0.33], [171, 72, 502, -0.29], [250, 146, 563, -0.23],
    [349, 175, 612, -0.14], [434, 64, 535, -0.06], [517, 126, 539, 0.07],
    [619, 104, 575, 0.14], [749, 118, 484, 0.24], [880, 94, 404, 0.30]];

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
    // Two moving waves warp the projected pattern while its curved seams stay connected.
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
  const plantImage = new Image();
  plantImage.addEventListener('load', () => {
    const atlas = document.createElement('canvas');
    atlas.width = plantImage.naturalWidth;
    atlas.height = plantImage.naturalHeight;
    atlas.getContext('2d').drawImage(plantImage, 0, 0);
    plantTexture = atlas;
    plantReflectionTexture = tintSilhouette(atlas, '#d3f5b6');
    plantShadowTexture = tintSilhouette(atlas, '#142d42');
    scenery = makeScenery();
    hardscape = makeHardscape();
    foreground = makeForeground();
  }, { once: true });
  plantImage.src = 'water-plants.svg';

  function drawPlantSprite(art, tile, x, y, dx, dy, width, reflection = 0, shadow = false) {
    // The first axis runs from the attachment point to the tip.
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
      art.drawImage(texture, sourceX, sourceY, leafTileWidth, height, -leafBaseX, top - leafBaseY, leafTileWidth, height);
      if (reflection > 0.045) {
        art.globalAlpha *= reflection;
        art.drawImage(plantReflectionTexture, sourceX, sourceY, leafTileWidth, height,
          -leafBaseX, top - leafBaseY, leafTileWidth, height);
      }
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

  function drawRotala(art, { x, y, height, lean, phase, frequency, style }, time) {
    const flow = time * frequency + phase;
    const strength = height * style.flexibility;
    const baseX = x + lean * 0.11 + strength * 0.19 * Math.sin(flow);
    const baseY = y - height * 0.34;
    const middleX = x + lean * 0.48 + strength * 0.53 * Math.sin(flow - 0.51);
    const middleY = y - height * 0.74;
    const sway = rotalaSway(x, strength, flow, time);
    const tipX = x + lean + sway;
    const tipY = y - height + sway ** 2 / height;
    art.strokeStyle = style.stem;
    art.lineWidth = 0.74 + height * 0.0039;
    art.beginPath();
    art.moveTo(x, y);
    art.bezierCurveTo(baseX, baseY, middleX, middleY, tipX, tipY);
    art.stroke();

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
    art.strokeStyle = '#577760';
    art.lineWidth = 2.1;
    for (const [x, y, size] of buceRoots) {
      art.beginPath();
      art.moveTo(x - size * 0.22, y + 3);
      art.quadraticCurveTo(x, y - 3, x + size * 0.24, y + 2);
      art.stroke();
    }
    drawPlantFan(art, time, bucePlants, transmission, rays);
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
    layer.width = WIDTH;
    layer.height = HEIGHT - woodLayerTop;
    const art = layer.getContext('2d');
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
    return layer;
  }

  const foregroundTop = 518;
  function makeForeground() {
    const layer = document.createElement('canvas');
    layer.width = WIDTH;
    layer.height = HEIGHT - foregroundTop;
    const art = layer.getContext('2d');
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
  const lightShaft = makeLightShaft();
  let hardscape = makeHardscape();
  let foreground = makeForeground();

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

  function shadeFishAtlas(art) {
    const strip = makeLightingLayer(1, fishTileSize);
    const gradient = strip.createLinearGradient(0, 0, 0, fishTileSize);
    gradient.addColorStop(0, '#e2ffc34b');
    gradient.addColorStop(0.4, '#e7ffd737');
    gradient.addColorStop(0.49, '#e6ffe208');
    gradient.addColorStop(0.57, '#23607c31');
    gradient.addColorStop(0.76, '#153b695f');
    gradient.addColorStop(1, '#263d6974');
    strip.fillStyle = gradient;
    strip.fillRect(0, 0, 1, fishTileSize);
    art.save();
    art.globalCompositeOperation = 'source-atop';
    for (let row = 0; row < art.canvas.height; row += fishTileSize) {
      art.drawImage(strip.canvas, 0, row, art.canvas.width, fishTileSize);
    }
    art.restore();
  }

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
  let canvasSize = canvas.getBoundingClientRect();
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver(([entry]) => { canvasSize = entry.contentRect; }).observe(canvas);
  } else {
    window.addEventListener('resize', () => { canvasSize = canvas.getBoundingClientRect(); });
  }

  function drawWaterParticles(time, transmission) {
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

  function drawBubbles(time, transmission, rays, front) {
    ctx.save();
    for (const bubble of bubbles) {
      if (bubble.front !== front) continue;
      const age = (time + bubble.offset) % bubble.cycle;
      const popAge = age - bubble.hold - bubble.rise;
      if (popAge >= bubble.pop) continue;

      const travel = clamp(age - bubble.hold, 0, bubble.rise);
      const progress = travel / bubble.rise;
      const rise = (progress + bubbleAcceleration * Math.expm1(-progress / bubbleAcceleration)) / bubbleRiseScale;
      // Keep the takeoff point fixed once the bubble detaches from the leaf.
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
        drawBubbleRipple(x, surface, bubble.radius, popAge / bubble.pop, visibility);
        continue;
      }

      const forming = Math.min(1, age / bubble.hold);
      const diameter = bubble.radius * (0.48 + 0.52 * forming + 0.15 * rise) * (60 / 26);
      const squeeze = Math.max(0, (rise - 0.95) / 0.05);
      const wobble = 0.10 * Math.sin(bubble.phase + travel * bubble.wobble * 1.54) * forming;
      const width = diameter * (1 + wobble + 0.22 * squeeze);
      const height = diameter * (1 - wobble - 0.29 * squeeze);
      ctx.globalAlpha = visibility * (0.38 + 0.62 * forming);
      ctx.drawImage(bubbleSprite, x - width / 2, y - height / 2, width, height);
    }
    ctx.restore();
  }

  function drawGroundShadows(transmission, rays) {
    // The flattened shadows move slowly enough to reuse between samples of the simulation.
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

  function drawLitFish(time, transmission, rays) {
    for (const fish of game.fish) {
      const species = speciesById.get(fish.species);
      const facing = fish.facing < 0 ? -1 : 1;
      const size = fishScale(fish) * species.size;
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
      ctx.translate(fish.x, fish.y);
      if (fish.adult && visibleSchools.has(fish.species)) {
        ellipse(ctx, 0, 17 * size, 2.6, 1.6, '#a7ffdc');
      }
      ctx.rotate(fish.pitch * facing);
      ctx.scale(Math.max(0.13, Math.abs(fish.facing)) * size * facing, size);
      paintFish(ctx, species, fish.id, fish.tail, fish.swimEffort, reflection);
      ctx.restore();
    }
  }

  function drawTank() {
    const { width, height } = canvasSize;
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.max(1, Math.round(width * ratio));
    const pixelHeight = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
    }
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.drawImage(scenery, 0, 0);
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
    ctx.drawImage(hardscape, 0, woodLayerTop);
    drawAttachedPlants(ctx, time, transmission, rays);
    ctx.drawImage(foreground, 0, foregroundTop);
    drawSandLighting(time, transmission);
    drawGroundShadows(transmission, rays);
    drawWaterParticles(time, transmission);
    drawBubbles(time, transmission, rays, false);
    drawLitFish(time, transmission, rays);
    drawBubbles(time, transmission, rays, true);
    for (const food of game.food) {
      ellipse(ctx, food.x, food.y, 4.35, 3.4, '#d69b45', 0.3);
      ellipse(ctx, food.x - 0.9, food.y - 1.2, 2.1, 1.16, '#ffe1a3');
    }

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
    if (tap) cancelTap();
  }, true);
  canvas.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    tap = { id: event.pointerId, x: event.clientX, y: event.clientY };
    canvas.setPointerCapture(event.pointerId);
  });

  function movedTooFar(event) {
    return Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 8;
  }

  canvas.addEventListener('pointermove', (event) => {
    if (tap?.id === event.pointerId && movedTooFar(event)) cancelTap();
  });
  canvas.addEventListener('pointerup', (event) => {
    if (tap?.id !== event.pointerId) return;
    const moved = movedTooFar(event);
    cancelTap();
    const rect = canvas.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    if (!moved && x >= 0 && x <= 1 && y >= 0 && y <= 1) performCare('feed', x * WIDTH, y * HEIGHT);
  });
  for (const event of ['pointercancel', 'lostpointercapture']) {
    canvas.addEventListener(event, (pointer) => {
      if (tap?.id === pointer.pointerId) cancelTap();
    });
  }
  canvas.addEventListener('contextmenu', cancelTap);
  canvas.addEventListener('wheel', cancelTap, { passive: true });
  window.addEventListener('scroll', cancelTap, { capture: true, passive: true });
  window.addEventListener('blur', cancelTap);

  let frameId = null;
  let lastFrame = null;
  let timeRemainder = 0;
  let pageSuspended = false;
  let away = true;

  function settleAbsence(now) {
    const summary = economy.catchUp(game, now);
    showReturn(summary);
    renderPanel();
    saveGame();
  }

  function refreshSleepingTab() {
    try {
      const latest = window.localStorage.getItem(SAVE_KEY);
      if (latest !== null && latest !== lastSnapshot) game = loadGame();
    } catch {
      storageAvailable = false;
    }
  }

  function frame(timestamp) {
    frameId = null;
    if (document.hidden || pageSuspended) return;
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
      stepGame();
      timeRemainder -= STEP_MS;
    }
    flushGameChanges();
    drawTank();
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
    lastFrame = null;
    cancelTap();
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

  setupSidebarTabs();
  setupExhibits();
  for (const species of SPECIES) appendShopItem(species);
  setText(stats.variety, `${SPECIES.length} 种`);
  for (const [action, control] of Object.entries(controls)) {
    control.button.addEventListener('click', () => performCare(action));
  }
  debugControls.toggle.addEventListener('click', toggleDebug);
  debugControls.pause.addEventListener('click', () => {
    if (!debugSession) return;
    debugSession.paused = !debugSession.paused;
    lastFrame = null;
    renderDebugPanel();
  });
  debugControls.step.addEventListener('click', () => {
    if (!debugSession?.paused) return;
    for (let step = 0; step < STEPS_PER_SECOND; step++) stepGame();
    flushGameChanges();
  });
  debugControls.speed.addEventListener('change', () => {
    if (!debugSession) return;
    debugSession.speed = Number(debugControls.speed.value);
    lastFrame = null;
  });
  debugControls.coins.addEventListener('click', () => {
    if (!debugSession) return;
    game.coins += 100;
    setText(feedback, '调试进度已增加 100 金币。');
    renderPanel();
  });
  debugControls.growth.addEventListener('click', () => {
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
  debugControls.dirty.addEventListener('click', () => {
    if (!debugSession) return;
    game.water = 25;
    game.clean = 25;
    setText(feedback, '调试水质和清洁度已降至 25%。');
    renderPanel();
  });
  renderPanel();
  resume();
})();

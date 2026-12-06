import { computed, reactive, ref } from 'vue';
import {
  AquariumEconomy as economy,
  type InvestmentKey,
} from '@/domain/economy';
import {
  COOLDOWN,
  FISH_COLOR_TINTS,
  FOOD_LIMIT,
  packFish,
  SAVE_KEY,
  SAVE_VERSION,
  TANK_BED,
  TANK_HEIGHT,
  TANK_WIDTH,
  validGame,
} from '@/domain/saveValidator';
import {
  HABIT_NAMES,
  SPECIES,
  SPECIES_BY_ID,
  SPECIES_ORDER,
} from '@/domain/speciesData';
import type {
  BirthEvent,
  BreedingGroup,
  CareAction,
  CatchUpSummary,
  FishRecord,
  FreshwaterSpecies,
  GameState,
  SpeciesProfile,
  SwimmerState,
  ViewId,
} from '@/domain/types';
import { createFishAtlasManager } from '@/engine/fishAtlas';
import { createMarineEngine } from '@/engine/marineEngine';
import { createMotionRunner, recordDraw, recordFrame } from '@/engine/motionRuntime';
import { createTankMotion, PELLETS_PER_FEED } from '@/engine/tankMotion';
import { createFreshwaterRenderer } from '@/engine/tankRenderer';
import { playEffect, visitAudioTheme } from '@/services/audioService';
import { useVisualPrefs } from './useVisualPrefs';

const STEP_MS = 1000 / economy.stepsPerSecond;
const SAVE_INTERVAL = 10 * economy.stepsPerSecond;
const GRAZING_SPOTS: ReadonlyArray<readonly [number, number]> = [
  [92, 461],
  [151, 492],
  [221, 443],
  [294, 444],
  [339, 510],
  [706, 490],
  [761, 454],
  [817, 476],
  [888, 503],
  [926, 458],
];

const random = (min: number, max: number) => min + Math.random() * (max - min);
export const formatStat = (value: number): string => Number(value.toFixed(2)).toString();
export const signedStat = (value: number): string => `${value < 0 ? '−' : '+'}${formatStat(Math.abs(value))}`;
export const tankLabel = (tank: number): string => (tank ? `小鱼缸 ${tank}` : '主缸');

export function speciesSummary(ids: ReadonlyArray<string>): string {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) || 0) + 1);
  return [...counts]
    .map(([id, count]) => `${SPECIES_BY_ID.get(id)?.name ?? id}${count > 1 ? ` ×${count}` : ''}`)
    .join('、');
}

export function speciesTraitsText(species: SpeciesProfile): string {
  const notes = [species.traits];
  if ((economy.schoolSpecies as readonly string[]).includes(species.id)) {
    notes.push('同缸有至少 3 条同种成鱼时，该组展览收入 ×1.4。');
  }
  if ((economy.bottomSpecies as readonly string[]).includes(species.id)) {
    notes.push('成鱼在展时，清洁度的自然消耗减半。');
  }
  return notes.join('');
}

export interface FilterState {
  habit: string;
  largeOnly: boolean;
  search: string;
  stage: 'all' | 'adult' | 'young';
  glow: 'all' | 'glow' | 'plain';
}

function createFilterState(): FilterState {
  return {
    habit: 'all',
    largeOnly: false,
    search: '',
    stage: 'all',
    glow: 'all',
  };
}

export function matchesSpeciesFilter(
  filter: FilterState,
  species: FreshwaterSpecies,
  fish?: FishRecord,
  ownedList = false,
): boolean {
  if ((filter.habit !== 'all' && filter.habit !== species.group) || (filter.largeOnly && !species.large)) {
    return false;
  }
  if (!ownedList || !fish) return true;
  const query = filter.search.trim();
  const queryOk =
    !query || species.name.includes(query) || String(fish.id) === query.replace(/^#/, '');
  const stageOk = filter.stage === 'all' || (filter.stage === 'adult') === Boolean(fish.adult);
  const glowOk = filter.glow === 'all' || (filter.glow === 'glow') === Boolean(fish.glow);
  return queryOk && stageOk && glowOk;
}

export function isFilterActive(filter: FilterState, ownedList = false): boolean {
  return (
    filter.habit !== 'all' ||
    filter.largeOnly ||
    Boolean(ownedList && (filter.search.trim() || filter.stage !== 'all' || filter.glow !== 'all'))
  );
}

// Singleton Engine & Store Initialization
const motion = createTankMotion({
  width: TANK_WIDTH,
  bed: TANK_BED,
  speciesById: SPECIES_BY_ID,
  grazingSpots: GRAZING_SPOTS,
  stepsPerSecond: economy.stepsPerSecond,
  foodLife: economy.foodLife,
});

export const atlas = createFishAtlasManager((tex) => freshwaterRenderer.releaseTexture(tex));
export const freshwaterRenderer = createFreshwaterRenderer(atlas);
export const marineEngine = createMarineEngine(atlas);

function createSwimmer(
  id: number,
  species: string,
  tick: number,
  x = random(235, 725),
  y?: number,
  angle = random(-Math.PI, Math.PI),
): SwimmerState {
  const { depth, spread } = SPECIES_BY_ID.get(species)!.swim;
  const startY = y ?? depth + random(-spread, spread) * 0.72;
  return motion.addMotion(
    { id, species, x, y: startY, angle, hunger: 20, health: 100, growth: 0, adult: false },
    tick,
  );
}

function initialGame(): GameState {
  return {
    tick: 0,
    coins: 30,
    water: 100,
    clean: 100,
    ...economy.fields(Date.now()),
    readyAt: { feed: 0, water: 0, clean: 0 },
    fish: [
      createSwimmer(1, 'guppy', 0, 305, 225, 0.25),
      createSwimmer(2, 'guppy', 0, 640, 340, Math.PI + 0.18),
    ],
    food: [],
  };
}

let loadNotice = '';
let storageAvailable = true;
let lastSnapshot: string | null = null;
let upgradingBreeding = false;

function loadGameFromStorage(): GameState {
  upgradingBreeding = false;
  let saved: string | null = null;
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
        economy.migrate(game as any, Date.now());
        loadNotice = '原有鱼群、金币和育成记录已迁入展馆。';
      }
      game.capacity ??= economy.initialCapacity;
      if (game.tankCount === undefined) {
        game.tankCount = Math.ceil(game.reserve.length / economy.tankSize);
        game.reserve.forEach((fish, index) => {
          fish.slot = index;
        });
      }
      if (version === 2) Object.assign(game, economy.breedingFields());
      for (const fish of [...game.fish, ...game.reserve]) {
        if (fish.glow) fish.glowColor ??= 'jade';
      }
      upgradingBreeding = version < SAVE_VERSION;
      const hydrated: GameState = {
        ...game,
        fish: game.fish.map((fish) => motion.addMotion(fish, game.tick)),
      };
      return hydrated;
    }
  } catch {
    // Malformed snapshot falls back to fresh aquarium
  }
  loadNotice = '存档损坏或版本不兼容，已加载初始鱼缸。';
  return initialGame();
}

let game: GameState = typeof window !== 'undefined' ? loadGameFromStorage() : initialGame();

interface DebugSessionState {
  normalGame: GameState;
  normalRemainder: number;
  paused: boolean;
  speed: number;
  forceGlow: boolean;
}

let debugSession: DebugSessionState | null = null;

// Reactive UI state synchronized with simulation boundaries
const uiVersion = ref(0);
const feedbackMessage = ref('展览收入自动入账。');
const reserveFeedback = ref('');
const saleReceipt = ref('');
const storageMessage = ref('');
const currentView = ref<ViewId>('aquarium');
const sidebarTab = ref<'fish' | 'shop'>('fish');
const saleModeOpen = ref(false);
const saleSelection = reactive(new Set<number>());

const debugUi = reactive({
  active: false,
  paused: false,
  speed: 1,
  forceGlow: false,
});

export interface ReturnReportData {
  open: boolean;
  resultsText: string;
  nextStepText: string;
}

const returnReport = reactive<ReturnReportData>({
  open: false,
  resultsText: '',
  nextStepText: '',
});

export interface TransferModalState {
  open: boolean;
  fishId: number | null;
  speciesName: string;
  selectedTank: number;
  choices: Array<{ tank: number; label: string }>;
}

const transferModal = reactive<TransferModalState>({
  open: false,
  fishId: null,
  speciesName: '',
  selectedTank: 1,
  choices: [],
});

export interface TooltipState {
  visible: boolean;
  species: SpeciesProfile | null;
  clientX: number;
  clientY: number;
}

const tooltip = reactive<TooltipState>({
  visible: false,
  species: null,
  clientX: 0,
  clientY: 0,
});

const marineUi = reactive({
  foodCount: 0,
  canFeed: true,
  feedback: '珊瑚缸生态稳定，点击画面或按钮可投喂海水鱼。',
});

const filters = reactive<Record<'fish' | 'reserve' | 'shop' | 'catalog', FilterState>>({
  fish: createFilterState(),
  reserve: createFilterState(),
  shop: createFilterState(),
  catalog: createFilterState(),
});

function refreshStorageNotice() {
  const availability = storageAvailable ? '' : '无法使用本地存储，当前进度仅保留在本次会话中。';
  storageMessage.value = [loadNotice, availability].filter(Boolean).join(' ');
}
refreshStorageNotice();

function bumpUi() {
  uiVersion.value++;
  if (transferModal.open && transferModal.fishId !== null) {
    const fish = game.fish.find((f) => f.id === transferModal.fishId);
    if (!fish) {
      transferModal.open = false;
    } else {
      const choices = computeTransferOptions(fish);
      transferModal.choices = choices;
      if (!choices.some((c) => c.tank === transferModal.selectedTank) && choices.length) {
        transferModal.selectedTank = choices[0].tank;
      }
    }
  }
}

export function saveGame() {
  if (debugSession) return;
  const snapshot = {
    version: SAVE_VERSION,
    game: {
      ...game,
      fish: game.fish.map(packFish),
      reserve: game.reserve.map((fish) => ({ ...packFish(fish), slot: fish.slot })),
    },
  };
  try {
    const serialized = JSON.stringify(snapshot);
    window.localStorage.setItem(SAVE_KEY, serialized);
    lastSnapshot = serialized;
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
  refreshStorageNotice();
}

// Simulation & Frame Loop Variables
const swimRunner = createMotionRunner(motion, 'freshwater');
let freshwaterCanvas: HTMLCanvasElement | null = null;
let freshwaterSize = { width: 960, height: 600 };
let marineCanvas: HTMLCanvasElement | null = null;
let tankPointer: { surface: HTMLCanvasElement; x: number; y: number; clientX: number; clientY: number } | null = null;
let frameId: number | null = null;
let lastFrame: number | null = null;
let timeRemainder = 0;
let pageSuspended = false;
let away = true;
let lifecycleInitialized = false;

let panelDirty = false;
let saveDue = false;
const grownOnline: string[] = [];
const bornOnline: BirthEvent[] = [];
let firstRewards = 0;

const celebrationBanner = ref<{ text: string; glow: boolean; id: number } | null>(null);
let celebrationTimer: ReturnType<typeof setTimeout> | null = null;
let celebrationSeq = 0;

function showCelebration(text: string, glow: boolean) {
  celebrationBanner.value = { text, glow, id: ++celebrationSeq };
  if (celebrationTimer) clearTimeout(celebrationTimer);
  celebrationTimer = setTimeout(() => {
    celebrationBanner.value = null;
    celebrationTimer = null;
  }, glow ? 5200 : 4000);
}

function prepareSwimmers(births: BirthEvent[], start = 0) {
  for (let i = start; i < births.length; i++) {
    const { tank, fish } = births[i];
    if (tank === 0) {
      Object.assign(fish, motion.addMotion(fish, game.tick));
    }
  }
}

function stepGame(parallel = false): boolean {
  const pointer =
    tankPointer && freshwaterCanvas && tankPointer.surface === freshwaterCanvas ? tankPointer : null;
  return swimRunner.advance(game, pointer, parallel, ({ expired, ate, atePoints }) => {
    if (expired) economy.polluteWater(game, expired);
    if (expired || ate) panelDirty = true;
    if (currentView.value === 'aquarium') {
      for (const pt of atePoints) {
        freshwaterRenderer.addEatEffect(pt.x, pt.y, game.tick);
        playEffect('nibble', { pan: (pt.x / TANK_WIDTH - 0.5) * 1.1 });
      }
      for (const fish of game.fish) {
        if (fish.surfaceRipple && fish.surfaceRipple.tick === game.tick) {
          playEffect('splash', { pan: (fish.surfaceRipple.x / TANK_WIDTH - 0.5) * 1.0, gain: 0.9 });
          break;
        }
        if (fish.sandPuff && fish.sandPuff.tick === game.tick) {
          playEffect('splash', { pan: (fish.sandPuff.x / TANK_WIDTH - 0.5) * 1.0, gain: 0.58 });
          break;
        }
      }
    }
    if (game.tick % economy.stepsPerSecond === 0) {
      const speciesBefore = game.catalog.length;
      const previousBirths = bornOnline.length;
      const forceGlow = Boolean(debugSession && debugUi.forceGlow);
      economy.advance(game, 1, grownOnline, {
        born: bornOnline,
        speciesOrder: SPECIES_ORDER,
        forceGlow,
      });
      prepareSwimmers(bornOnline, previousBirths);
      firstRewards += 20 * (game.catalog.length - speciesBefore);
      panelDirty = true;
      if (grownOnline.length || bornOnline.length) saveDue = true;
    }
    if (game.tick % SAVE_INTERVAL === 0) saveDue = true;
    for (const readyAt of Object.values(game.readyAt)) {
      if (readyAt >= game.tick && (readyAt - game.tick) % economy.stepsPerSecond === 0) {
        panelDirty = true;
      }
    }
  });
}

function flushGameChanges() {
  if (panelDirty) bumpUi();
  const notices: string[] = [];
  if (grownOnline.length) {
    const bonus = firstRewards ? `，首次育成奖励 ${firstRewards} 金币` : '';
    notices.push(`${speciesSummary(grownOnline)}已长成${bonus}。`);
    grownOnline.length = 0;
    firstRewards = 0;
  }
  for (const { tank, fish } of bornOnline) {
    notices.push(
      `${tankLabel(tank)}诞生了 1 条${fish.glow ? '发光' : ''}${SPECIES_BY_ID.get(fish.species)!.name}幼鱼。`,
    );
  }
  if (notices.length) {
    const combined = notices.join('');
    feedbackMessage.value = combined;
    reserveFeedback.value = combined;
  }
  if (bornOnline.length) {
    const hasGlow = bornOnline.some(({ fish }) => fish.glow);
    playEffect(hasGlow ? 'glow' : 'birth');
    for (const { tank, fish } of bornOnline) {
      if (tank === 0) {
        freshwaterRenderer.addBirthHalo(fish.x, fish.y, Boolean(fish.glow), game.tick);
      }
    }
    const featured = bornOnline.find(({ fish }) => fish.glow) ?? bornOnline[0];
    const spName = SPECIES_BY_ID.get(featured.fish.species)!.name;
    showCelebration(
      featured.fish.glow
        ? `✦ 稀有荧光「${spName}」幼鱼诞生！`
        : `新生命降临 · ${spName}幼鱼诞生`,
      Boolean(featured.fish.glow),
    );
  }
  bornOnline.length = 0;
  if (saveDue) saveGame();
  panelDirty = false;
  saveDue = false;
}

function buildReturnReport(summary: CatchUpSummary) {
  if (summary.seconds < 1 && !summary.born.length) return;
  const minutes = Math.floor(summary.seconds / 60);
  const duration = `${minutes ? `${minutes} 分 ` : ''}${summary.seconds % 60} 秒`;
  const grown = summary.grown.length ? `长成了${speciesSummary(summary.grown)}` : '本次没有新成鱼';
  const glowCount = summary.born.filter((birth) => birth.fish.glow).length;
  returnReport.resultsText = `实际经营 ${duration}，到账 ${summary.coins} 金币。${grown}。新生 ${summary.born.length} 条，其中 ${glowCount} 条发光。`;

  const equipmentTitles: Record<'feeder' | 'filter' | 'hall', string> = {
    feeder: '定量喂食器',
    filter: '循环过滤器',
    hall: '展厅改造',
  };
  const affordableEquip = (['feeder', 'filter', 'hall'] as const).find((key) => {
    const { price, blocked } = economy.investment(game, key);
    return !blocked && price !== undefined && price <= game.coins;
  });
  const availableSpecies = SPECIES.find(
    (item) => !game.catalog.includes(item.id) && !getShopRestriction(item),
  );
  let next = '投喂鱼群，查看本缸的照料加成。';
  if (affordableEquip) {
    next = `可投资${equipmentTitles[affordableEquip]}。`;
  } else if (availableSpecies) {
    next = `可购买${availableSpecies.name}，继续收集图鉴。`;
  } else if (game.fish.length === game.capacity) {
    const { price, blocked } = economy.investment(game, 'capacity');
    if (!blocked && price !== undefined && game.coins >= price) {
      next = '可在商店扩容主鱼缸，增加展位。';
    } else if (
      game.reserve.length < game.tankCount * economy.tankSize &&
      game.fish.some((fish) => fish.adult)
    ) {
      next = '可将一条成鱼转入候展，腾出展位。';
    }
  }
  returnReport.nextStepText = next;
  returnReport.open = true;
}

function settleAbsence(now: number) {
  const summary = economy.catchUp(game, now, {
    speciesOrder: SPECIES_ORDER,
    breed: !upgradingBreeding,
  });
  upgradingBreeding = false;
  prepareSwimmers(summary.born);
  buildReturnReport(summary);
  bumpUi();
  saveGame();
}

function refreshSleepingTab() {
  try {
    const latest = window.localStorage.getItem(SAVE_KEY);
    if (latest !== null && latest !== lastSnapshot) {
      game = loadGameFromStorage();
      freshwaterRenderer.invalidateShadows();
    }
  } catch {
    storageAvailable = false;
  }
}

function syncMarineUi() {
  marineUi.foodCount = marineEngine.state.food.length;
  marineUi.canFeed = marineEngine.canFeed();
}

function computeTransferOptions(fish: FishRecord) {
  const tanks = economy.tankResidents(game);
  const choices: Array<{ tank: number; label: string }> = [];
  for (let tank = 1; tank <= game.tankCount; tank++) {
    const residents = tanks.get(tank) || [];
    const free = economy.tankSize - residents.length;
    if (!free) continue;
    const adults = residents.filter((f) => f.adult && f.species === fish.species).length;
    choices.push({
      tank,
      label: `${tankLabel(tank)} · 已有 ${adults} 条成年${SPECIES_BY_ID.get(fish.species)!.name} · 剩余 ${free} 位`,
    });
  }
  return choices;
}

function getShopRestriction(species: FreshwaterSpecies): string {
  if (game.fish.length >= game.capacity) {
    return game.capacity < economy.maxCapacity ? '鱼缸已满，可扩容' : '鱼缸已满';
  }
  if (game.coins < species.price) return `还差 ${species.price - game.coins} 金币`;
  return '';
}

function getCareRestriction(action: CareAction): string {
  const remaining = Math.ceil((game.readyAt[action] - game.tick) / economy.stepsPerSecond);
  if (remaining > 0) return `冷却 ${remaining} 秒`;
  if (action === 'feed' && game.food.length > FOOD_LIMIT - PELLETS_PER_FEED) return '鱼食已满';
  return '';
}

function resetNotice(resets: BreedingGroup[]): string {
  if (!resets.length) return '';
  return (
    resets.map((g) => `${tankLabel(g.tank)}的${SPECIES_BY_ID.get(g.species)!.name}`).join('、') +
    '繁育进度已清零。'
  );
}

const VALID_VIEWS: readonly ViewId[] = ['aquarium', 'marine', 'reserve', 'operations', 'collection'];

function parseHashView(): ViewId {
  if (typeof location === 'undefined') return 'aquarium';
  const raw = location.hash.replace(/^#/, '') as ViewId;
  return VALID_VIEWS.includes(raw) ? raw : 'aquarium';
}

export function useAquariumStore() {
  const { lightingPreset, reducedMotion } = useVisualPrefs();

  function frame(timestamp: number) {
    frameId = null;
    if (document.hidden || pageSuspended) return;
    recordFrame(timestamp);
    const now = Date.now();
    if (!debugSession && lastFrame !== null && now - game.savedAt > 2000) {
      settleAbsence(now);
      timeRemainder = 0;
    } else if (lastFrame !== null && !debugSession?.paused) {
      timeRemainder += Math.min(timestamp - lastFrame, 1000) * (debugSession?.speed ?? 1);
    }
    if (!debugSession) game.savedAt = Math.max(game.savedAt, now);
    lastFrame = timestamp;
    while (timeRemainder >= STEP_MS) {
      if (!stepGame(currentView.value === 'aquarium' && timeRemainder < 2 * STEP_MS)) break;
      timeRemainder -= STEP_MS;
    }
    flushGameChanges();

    if (currentView.value === 'aquarium' && freshwaterCanvas) {
      recordDraw(() => {
        freshwaterRenderer.render(
          freshwaterCanvas!,
          freshwaterSize.width,
          freshwaterSize.height,
          game,
          lightingPreset.value,
          reducedMotion.value,
        );
      });
    } else if (currentView.value === 'marine' && marineCanvas) {
      const pointer =
        tankPointer && tankPointer.surface === marineCanvas ? tankPointer : null;
      marineEngine.render(marineCanvas, timestamp, pointer, reducedMotion.value, lightingPreset.value);
      syncMarineUi();
    }

    frameId = requestAnimationFrame(frame);
  }

  function resume() {
    if (frameId === null && !document.hidden && !pageSuspended) {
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
    freshwaterRenderer.invalidateShadows();
    lastFrame = null;
    clearHover();
    swimRunner.cancel();
    marineEngine.pause();
    saveGame();
  }

  function navigateTo(view: ViewId) {
    const changed = currentView.value !== view;
    clearHover();
    swimRunner.cancel();
    marineEngine.pause();
    currentView.value = view;
    visitAudioTheme(view);
    if (changed) playEffect('ui');
    if (typeof location !== 'undefined' && location.hash !== `#${view}`) {
      try {
        history.replaceState(null, '', `#${view}`);
      } catch {
        location.hash = `#${view}`;
      }
    }
    bumpUi();
    if (typeof window !== 'undefined') window.scrollTo(0, 0);
  }

  function initLifecycle() {
    if (lifecycleInitialized || typeof window === 'undefined') return;
    lifecycleInitialized = true;

    currentView.value = parseHashView();
    visitAudioTheme(currentView.value);

    window.addEventListener('hashchange', () => {
      const target = parseHashView();
      if (target !== currentView.value) {
        clearHover();
        swimRunner.cancel();
        marineEngine.pause();
        currentView.value = target;
        visitAudioTheme(target);
        bumpUi();
        window.scrollTo(0, 0);
      }
    });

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

    window.addEventListener('resize', clearHover);
    window.addEventListener('blur', clearHover);
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') clearHover();
    });

    syncMarineUi();
    resume();
  }

  function bindFreshwaterCanvas(canvas: HTMLCanvasElement | null, width = 960, height = 600) {
    freshwaterCanvas = canvas;
    if (canvas) {
      freshwaterSize = { width: Math.max(1, width), height: Math.max(1, height) };
      freshwaterRenderer.attach(canvas);
    }
  }

  function updateFreshwaterSize(width: number, height: number) {
    freshwaterSize = { width: Math.max(1, width), height: Math.max(1, height) };
  }

  function bindMarineCanvas(canvas: HTMLCanvasElement | null) {
    marineCanvas = canvas;
    syncMarineUi();
  }

  function setTankPointer(
    surface: HTMLCanvasElement | null,
    x = 0,
    y = 0,
    clientX = 0,
    clientY = 0,
    hoveredSpecies: SpeciesProfile | null = null,
  ) {
    if (!surface) {
      clearHover();
      return;
    }
    tankPointer = { surface, x, y, clientX, clientY };
    if (hoveredSpecies) showTooltip(hoveredSpecies, clientX, clientY);
    else hideTooltip();
  }

  function showTooltip(species: SpeciesProfile | null, clientX: number, clientY: number) {
    if (!species) {
      hideTooltip();
      return;
    }
    tooltip.species = species;
    tooltip.clientX = clientX;
    tooltip.clientY = clientY;
    tooltip.visible = true;
  }

  function hideTooltip() {
    tooltip.visible = false;
  }

  function clearHover() {
    tankPointer = null;
    tooltip.visible = false;
  }

  function commitAction(message: string) {
    feedbackMessage.value = message;
    bumpUi();
    saveGame();
  }

  function performCare(action: CareAction, x = TANK_WIDTH / 2, y = TANK_HEIGHT / 2): boolean {
    if (document.hidden || pageSuspended) return false;
    const restriction = getCareRestriction(action);
    if (restriction) {
      feedbackMessage.value = `${action === 'feed' ? '暂时无法投喂' : '请稍后再操作'}，${restriction}。`;
      bumpUi();
      return false;
    }
    if (action === 'feed') {
      motion.dropFood(game, x, y);
      freshwaterRenderer.addFeedSplash(x, y, game.tick);
      feedbackMessage.value = '已投下 3 粒鱼食。';
      playEffect('feed', { pan: (x / TANK_WIDTH - 0.5) * 1.1 });
    } else if (action === 'water') {
      const prevWater = game.water;
      game.water = 100;
      freshwaterRenderer.triggerWaterRefresh(prevWater, game.tick);
      feedbackMessage.value = '换水完成，水质已恢复至 100%。';
      playEffect('water');
    } else {
      const prevClean = game.clean;
      game.clean = 100;
      freshwaterRenderer.triggerCleanSweep(prevClean, game.tick);
      feedbackMessage.value = '清洁完成，清洁度已恢复至 100%。';
      playEffect('clean');
    }
    game.readyAt[action] = game.tick + COOLDOWN[action];
    bumpUi();
    saveGame();
    return true;
  }

  function feedMarine(normX = 0.5, normY = 0.37): boolean {
    if (document.hidden || pageSuspended || currentView.value !== 'marine') return false;
    const ok = marineEngine.feed(normX, normY);
    if (ok) {
      marineUi.feedback = `已投下 ${PELLETS_PER_FEED} 粒鱼食。`;
      playEffect('feed', { pan: (normX - 0.5) * 1.1 });
    }
    syncMarineUi();
    return ok;
  }

  function buyFish(species: FreshwaterSpecies): boolean {
    if (document.hidden || pageSuspended) return false;
    const restriction = getShopRestriction(species);
    if (restriction) {
      feedbackMessage.value = `暂时无法购买${species.name}，${restriction}。`;
      bumpUi();
      return false;
    }
    const fish = createSwimmer(game.nextId++, species.id, game.tick);
    const colorCounts = FISH_COLOR_TINTS.map(() => 0);
    for (const owned of [...game.fish, ...game.reserve]) {
      if (owned.species === species.id) colorCounts[owned.colorVariant ?? 0]++;
    }
    const minCount = Math.min(...colorCounts);
    const choices = colorCounts.flatMap((count, index) => (count === minCount ? [index] : []));
    fish.colorVariant = choices[Math.floor(random(0, choices.length))];
    game.coins -= species.price;
    game.fish.push(fish);
    playEffect('buy');
    commitAction(`已花费 ${species.price} 金币购买一条${species.name}。`);
    return true;
  }

  function buyHoldingTank(): boolean {
    if (document.hidden || pageSuspended) return false;
    if (!economy.buyTank(game)) return false;
    playEffect('buy');
    commitAction('已在候展区新增一个小鱼缸。');
    return true;
  }

  function investUpgrade(key: InvestmentKey, title?: string): boolean {
    if (document.hidden || pageSuspended) return false;
    if (!economy.invest(game, key)) return false;
    playEffect('buy');
    if (key === 'capacity') {
      commitAction(`已扩容，主鱼缸可容纳 ${game.capacity} 条鱼。`);
    } else {
      commitAction(`${title ?? '升级'}已完成。`);
    }
    return true;
  }

  function setNurseryOption(key: 'autoNursery' | 'nurseryGlowOnly', checked: boolean) {
    game[key] = checked;
    playEffect('ui');
    commitAction('已更新满缸繁育设置。');
  }

  function transferFish(id: number, destination?: number): boolean {
    if (document.hidden || pageSuspended) return false;
    const toReserve = game.fish.some((item) => item.id === id);
    if (toReserve && destination === undefined) {
      const fish = game.fish.find((item) => item.id === id);
      if (!fish) return false;
      const choices = computeTransferOptions(fish);
      if (!choices.length) return false;
      if (choices.length > 1) {
        transferModal.fishId = id;
        transferModal.speciesName = SPECIES_BY_ID.get(fish.species)!.name;
        transferModal.choices = choices;
        transferModal.selectedTank = choices[0].tank;
        transferModal.open = true;
        return false;
      }
      destination = choices[0].tank;
    }
    const resets: BreedingGroup[] = [];
    if (!economy.moveExhibitFish(game, id, toReserve, destination, resets)) return false;
    if (!toReserve) {
      const index = game.fish.length - 1;
      game.fish[index] = motion.addMotion(game.fish[index], game.tick);
    }
    const message =
      (toReserve
        ? `已转入${tankLabel(destination!)}。`
        : '已调回主缸，开始计收展览收入。') + resetNotice(resets);
    reserveFeedback.value = message;
    playEffect('transfer', { pan: toReserve ? 0.25 : -0.25 });
    commitAction(message);
    return true;
  }

  function confirmTransferModal() {
    if (transferModal.fishId !== null && game.fish.some((f) => f.id === transferModal.fishId)) {
      transferFish(transferModal.fishId, transferModal.selectedTank);
    }
    transferModal.open = false;
  }

  function setSaleMode(open: boolean) {
    saleSelection.clear();
    saleModeOpen.value = open;
    saleReceipt.value = '';
    bumpUi();
  }

  function pruneInvalidSaleSelection() {
    const activeIds = new Set(game.fish.map((f) => f.id));
    const owned = new Map<number, FishRecord>(
      [...game.fish, ...game.reserve].map((f) => [f.id, f]),
    );
    for (const id of [...saleSelection]) {
      const fish = owned.get(id);
      const area = activeIds.has(id) ? 'fish' : 'reserve';
      if (!fish || !matchesSpeciesFilter(filters[area], SPECIES_BY_ID.get(fish.species)!, fish, true)) {
        saleSelection.delete(id);
      }
    }
  }

  function visibleSalePool(poolKey: 'fish' | 'reserve'): FishRecord[] {
    const source = poolKey === 'reserve' ? game.reserve : game.fish;
    return source.filter((fish) =>
      matchesSpeciesFilter(filters[poolKey], SPECIES_BY_ID.get(fish.species)!, fish, true),
    );
  }

  function toggleSelectAllSale(poolKey: 'fish' | 'reserve') {
    pruneInvalidSaleSelection();
    const pool = visibleSalePool(poolKey);
    const clear = pool.length > 0 && pool.every((fish) => saleSelection.has(fish.id));
    for (const fish of pool) {
      if (clear) saleSelection.delete(fish.id);
      else saleSelection.add(fish.id);
    }
    bumpUi();
  }

  function toggleFishSaleSelection(id: number, checked: boolean) {
    if (checked) saleSelection.add(id);
    else saleSelection.delete(id);
    bumpUi();
  }

  function confirmSale(): boolean {
    if (document.hidden || pageSuspended || !saleModeOpen.value) return false;
    pruneInvalidSaleSelection();
    const resets: BreedingGroup[] = [];
    const offer = economy.sellFish(
      game,
      saleSelection,
      (id) => SPECIES_BY_ID.get(id)!.price,
      resets,
    );
    if (!offer) {
      bumpUi();
      return false;
    }
    setSaleMode(false);
    const message = `已出售 ${offer.count} 条鱼，获得 ${offer.value} 金币。${resetNotice(resets)}`;
    saleReceipt.value = message;
    playEffect('sell');
    commitAction(message);
    return true;
  }

  // Debug Sandbox Controls
  function toggleDebug() {
    swimRunner.cancel();
    setSaleMode(false);
    reserveFeedback.value = '';
    if (debugSession) {
      game = debugSession.normalGame;
      timeRemainder = debugSession.normalRemainder;
      debugSession = null;
      debugUi.active = false;
      debugUi.paused = false;
      debugUi.speed = 1;
      debugUi.forceGlow = false;
      game.savedAt = Math.max(game.savedAt, Date.now());
      saveGame();
      feedbackMessage.value = '已退出调试，恢复正常游玩进度。';
    } else {
      saveGame();
      debugSession = {
        normalGame: game,
        normalRemainder: timeRemainder,
        paused: false,
        speed: 1,
        forceGlow: false,
      };
      game = structuredClone(game);
      timeRemainder = 0;
      debugUi.active = true;
      debugUi.paused = false;
      debugUi.speed = 1;
      debugUi.forceGlow = false;
      feedbackMessage.value = '已进入调试模式。';
    }
    freshwaterRenderer.invalidateShadows();
    lastFrame = null;
    bumpUi();
  }

  function debugTogglePause() {
    if (!debugSession) return;
    swimRunner.cancel();
    debugSession.paused = !debugSession.paused;
    debugUi.paused = debugSession.paused;
    freshwaterRenderer.invalidateShadows();
    lastFrame = null;
    bumpUi();
  }

  function debugStepSecond() {
    if (!debugSession?.paused) return;
    for (let step = 0; step < economy.stepsPerSecond; step++) stepGame(false);
    flushGameChanges();
    bumpUi();
  }

  function debugSetSpeed(speed: number) {
    if (!debugSession) return;
    debugSession.speed = speed;
    debugUi.speed = speed;
    freshwaterRenderer.invalidateShadows();
    lastFrame = null;
  }

  function debugSetForceGlow(force: boolean) {
    if (!debugSession) return;
    debugSession.forceGlow = force;
    debugUi.forceGlow = force;
  }

  function debugAddCoins() {
    if (!debugSession) return;
    game.coins += 100;
    feedbackMessage.value = '调试进度已增加 100 金币。';
    bumpUi();
  }

  function debugNearAdult() {
    if (!debugSession) return;
    for (const fish of game.fish) {
      if (fish.adult) continue;
      fish.growth = 99.5;
      fish.health = 100;
      fish.hunger = 20;
    }
    feedbackMessage.value = '幼鱼已接近长成，良好照料下再过一秒即可育成。';
    bumpUi();
  }

  function debugMakeDirty() {
    if (!debugSession) return;
    game.water = 25;
    game.clean = 25;
    feedbackMessage.value = '调试水质和清洁度已降至 25%。';
    bumpUi();
  }

  function selectSidebarTab(tab: 'fish' | 'shop') {
    clearHover();
    if (tab === 'shop' && saleModeOpen.value) {
      setSaleMode(false);
    }
    sidebarTab.value = tab;
    bumpUi();
  }

  function resetFilter(area: 'fish' | 'reserve' | 'shop' | 'catalog') {
    Object.assign(filters[area], createFilterState());
    bumpUi();
  }

  // Reactive snapshots derived from `uiVersion`
  const snapshot = computed(() => {
    void uiVersion.value;
    pruneInvalidSaleSelection();
    const counts = economy.matureCounts(game.fish);
    const currentRate = economy.rate(game, game.fish, counts);
    const tanks = economy.tankResidents(game);
    const visibleSchools = economy.schoolSpecies.filter((id) => economy.schooling(id, counts));
    const goodCount = game.fish.filter((f) => economy.goodCare(game, f)).length;

    const careActionsNeeded: string[] = [];
    if (game.water < 60) careActionsNeeded.push('换水');
    if (game.clean < 60) careActionsNeeded.push('清洁缸壁');
    if (game.fish.some((f) => f.hunger >= 60)) careActionsNeeded.push('投喂饥饿的鱼');
    if (game.fish.some((f) => f.health < 60)) careActionsNeeded.push('保持良好环境，等待健康恢复');
    let careReasonText = '良好照料使收入提高 25%，幼鱼成长速度翻倍。';
    if (careActionsNeeded.length) careReasonText = `恢复照料加成：${careActionsNeeded.join('、')}。`;
    if (counts.panda || counts.oto) careReasonText += ' 底栖成鱼使清洁度消耗减半。';

    const limitSec = economy.offlineLimit(game);
    const offlineLimitText = `离线上限 ${limitSec === 1800 ? '30 分钟' : `${limitSec / 3600} 小时`}`;

    return {
      tick: game.tick,
      simSeconds: Math.floor(game.tick / economy.stepsPerSecond),
      coins: game.coins,
      water: game.water,
      clean: game.clean,
      capacity: game.capacity,
      tankCount: game.tankCount,
      fish: game.fish,
      reserve: game.reserve,
      foodCount: game.food.length,
      adultsCount: game.fish.filter((f) => f.adult).length,
      allAdult: game.fish.every((f) => f.adult),
      catalog: game.catalog,
      exhibits: game.exhibits,
      hall: game.hall,
      feeder: game.feeder,
      filter: game.filter,
      autoNursery: game.autoNursery === true,
      nurseryGlowOnly: game.nurseryGlowOnly === true,
      breeding: game.breeding,
      counts,
      currentRate,
      tanks,
      visibleSchools,
      goodCount,
      careReasonText,
      offlineLimitText,
      careRestrictions: {
        feed: getCareRestriction('feed'),
        water: getCareRestriction('water'),
        clean: getCareRestriction('clean'),
      },
      capacityInvestment: economy.investment(game, 'capacity'),
      canBuyHoldingTank:
        game.coins >=
        economy.tankPrice + (!game.fish.length && !game.reserve.length ? economy.starterPrice : 0),
    };
  });

  function computeBreedingRows(tank: number, residents: ReadonlyArray<FishRecord>): string[] {
    void uiVersion.value;
    const adults = economy.matureCounts(residents);
    const totals = new Map<string, number>();
    for (const fish of residents) totals.set(fish.species, (totals.get(fish.species) || 0) + 1);
    const rows: string[] = [];
    for (const [species, total] of totals) {
      const name = SPECIES_BY_ID.get(species)!.name;
      const count = adults[species] || 0;
      let status: string;
      if (count < 2) {
        if (total < 2) status = count ? '还需 1 条同种成鱼' : '还需同种伙伴并长成';
        else status = count ? `等待第 2 条${name}成年` : '等待 2 条幼鱼成年';
      } else {
        const elapsed =
          game.breeding.find((group) => group.tank === tank && group.species === species)?.seconds || 0;
        const remaining = Math.max(0, economy.breedingSeconds - elapsed);
        const nurseryAvailable =
          tank === 0 &&
          game.autoNursery === true &&
          game.reserve.length < game.tankCount * economy.tankSize;
        const full =
          residents.length >= (tank ? economy.tankSize : game.capacity) && !nurseryAvailable;
        if (remaining) {
          const percent = Math.floor((elapsed * 100) / economy.breedingSeconds);
          const duration = `${Math.floor(remaining / 60)} 分 ${remaining % 60} 秒`;
          status = full ? `${percent}% · ${duration}后待产，需腾出空位` : `${percent}% · 预计 ${duration}后出生`;
        } else {
          status = full ? '100% · 已满缸，腾出 1 个位置即可出生' : '100% · 即将出生';
        }
      }
      rows.push(`${name} · ${count} 条成鱼 · ${status}`);
    }
    return rows;
  }

  function projectedTransferDelta(fish: FishRecord, active: boolean): number {
    const current = economy.rate(game);
    const projected = active
      ? game.fish.filter((item) => item.id !== fish.id)
      : [...game.fish, fish];
    return economy.rate(game, projected) - current;
  }

  function projectedBuyRates(species: FreshwaterSpecies): {
    nowDelta: number;
    adultDelta: number;
    restriction: string;
  } {
    const current = economy.rate(game);
    const candidate = { species: species.id, adult: false, hunger: 20, health: 100 };
    const projected = [...game.fish, candidate];
    const nowDelta = economy.rate(game, projected) - current;
    candidate.adult = true;
    const adultDelta = economy.rate(game, projected) - current;
    return { nowDelta, adultDelta, restriction: getShopRestriction(species) };
  }

  function getSaleSummary(poolKey: 'fish' | 'reserve') {
    void uiVersion.value;
    pruneInvalidSaleSelection();
    const pool = visibleSalePool(poolKey);
    const inReserve = poolKey === 'reserve';
    const toggleDisabled = !saleModeOpen.value && !pool.length && (inReserve || !game.reserve.length);
    const offer = economy.quoteSale(game, saleSelection, (id) => SPECIES_BY_ID.get(id)!.price);
    const selectedHere = pool.filter((fish) => saleSelection.has(fish.id)).length;
    const allSelected = pool.length > 0 && selectedHere === pool.length;
    const selectButtonText =
      (allSelected ? '取消全选' : '全选') +
      (isFilterActive(filters[poolKey], true) ? '筛选结果' : inReserve ? '候展鱼' : '在展鱼');
    const selectedElsewhere = offer.count - selectedHere;
    const extra = selectedElsewhere ? ` · 含 ${selectedElsewhere} 条${inReserve ? '在展鱼' : '候展鱼'}` : '';
    const currentRate = economy.rate(game);
    const summary = `已选 ${offer.count} 条 · 售价 ${offer.value} 金币${extra} · 出售后收入 ${formatStat(offer.rateAfter)} / 分钟（${signedStat(offer.rateAfter - currentRate)}）`;
    const previewText = offer.count ? [summary, offer.blocked].filter(Boolean).join('。') : offer.blocked;

    return {
      pool,
      toggleDisabled,
      offer,
      selectButtonText,
      previewText,
    };
  }

  function getInvestmentRow(key: 'feeder' | 'filter' | 'hall') {
    void uiVersion.value;
    return economy.investment(game, key);
  }

  return {
    snapshot,
    uiVersion,
    feedbackMessage,
    reserveFeedback,
    saleReceipt,
    storageMessage,
    currentView,
    sidebarTab,
    saleModeOpen,
    saleSelection,
    debugUi,
    returnReport,
    celebrationBanner,
    transferModal,
    tooltip,
    marineUi,
    filters,
    habitNames: HABIT_NAMES,
    initLifecycle,
    navigateTo,
    selectSidebarTab,
    bindFreshwaterCanvas,
    updateFreshwaterSize,
    bindMarineCanvas,
    setTankPointer,
    showTooltip,
    hideTooltip,
    clearHover,
    performCare,
    feedMarine,
    buyFish,
    buyHoldingTank,
    investUpgrade,
    setNurseryOption,
    transferFish,
    confirmTransferModal,
    setSaleMode,
    toggleSelectAllSale,
    toggleFishSaleSelection,
    confirmSale,
    toggleDebug,
    debugTogglePause,
    debugStepSecond,
    debugSetSpeed,
    debugSetForceGlow,
    debugAddCoins,
    debugNearAdult,
    debugMakeDirty,
    resetFilter,
    computeBreedingRows,
    projectedTransferDelta,
    projectedBuyRates,
    getSaleSummary,
    getInvestmentRow,
    bumpUi,
  };
}

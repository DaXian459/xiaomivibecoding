import type {
  BirthEvent,
  BreedingGroup,
  CatchUpSummary,
  FishRecord,
  GameState,
  GlowColor,
  InvestmentQuote,
  SaleQuote,
} from './types';

export const unitsPerCoin = 28800;
export const capacityLevels = [12, 20, 30, 40, 50] as const;
export const capacityPrices = [150, 400, 900, 1800] as const;
export const initialCapacity = capacityLevels[0];
export const maxCapacity = capacityLevels[capacityLevels.length - 1];
export const tankSize = 5;
export const tankPrice = 30;
export const starterPrice = 15;
export const stepsPerSecond = 60;
export const foodLife = 720;
const waterUnitsPerPoint = 1000;

export const baseRates: Record<string, number> = {
  guppy: 8, neon: 10, zebra: 10, rasbora: 10, cherry: 12, rummy: 12,
  whitecloud: 11, goldbarb: 14, odessabarb: 16, silvertip: 12, xray: 14, penguin: 16,
  diamond: 19, hatchet: 17, pencil: 15, neonrainbow: 22, honey: 16, paradise: 19,
  krib: 21, ram: 19, peppercory: 15, glasscat: 23, hillstream: 22, clownpleco: 25,
  koi: 22, bala: 27, tinfoil: 30, flagtail: 32, clownloach: 28, oscar: 34,
  arowana: 43, arapaima: 58, redtailcat: 46, sailfinpleco: 36, alligatorgar: 51, giantgourami: 39,
  skirt: 12, panda: 14, angel: 16, oto: 14, gourami: 16, betta: 16, discus: 22,
  cardinal: 15, glowlight: 11, ember: 9, lemon: 13, blackneon: 13, serpae: 14, bleedingheart: 18, congo: 28,
  pearldanio: 11, celestial: 17, chili: 13, scissortail: 16, tigerbarb: 14, denison: 25, rosybarb: 15,
  platy: 9, swordtail: 14, molly: 15, pearlgourami: 22, bronzecory: 16, kuhli: 19, bristlenose: 20, boesemani: 32,
};

export const schoolSpecies = ['neon', 'zebra', 'rasbora', 'rummy', 'bala', 'tinfoil'] as const;
export const bottomSpecies = ['panda', 'oto'] as const;
export const breedingSeconds = 300;
export const glowColors: readonly GlowColor[] = ['jade', 'amber', 'rose', 'violet', 'azure', 'pearl'];
const defaultSpeciesOrder = Object.keys(baseRates);

export function breedingFields() {
  return {
    breeding: [] as BreedingGroup[],
    birthSeed: Math.floor(Math.random() * 0x100000000),
    autoNursery: false,
    nurseryGlowOnly: false,
  };
}

export function fields(now: number) {
  return {
    ...breedingFields(),
    reserve: [] as FishRecord[],
    tankCount: 0,
    capacity: initialCapacity as number,
    nextId: 3,
    coinUnits: 0,
    catalog: [] as string[],
    legacyTier: 0,
    exhibits: { school: null, bottom: null } as GameState['exhibits'],
    feeder: false,
    filter: false,
    hall: 0,
    savedAt: now,
  };
}

export function credit(game: Pick<GameState<FishRecord>, 'coins' | 'coinUnits'>, units: number) {
  const balance = game.coinUnits + units;
  game.coins += Math.floor(balance / unitsPerCoin);
  game.coinUnits = balance % unitsPerCoin;
}

export function matureCounts(fish: ReadonlyArray<Pick<FishRecord, 'species' | 'adult'>>): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of fish) {
    if (item.adult) counts[item.species] = (counts[item.species] || 0) + 1;
  }
  return counts;
}

export function goodCare(
  game: Pick<GameState<FishRecord>, 'water' | 'clean'>,
  fish: Pick<FishRecord, 'health' | 'hunger'>,
): boolean {
  return fish.health >= 60 && fish.hunger < 60 && game.water >= 60 && game.clean >= 60;
}

export function schooling(species: string, counts: Record<string, number>): boolean {
  return (schoolSpecies as readonly string[]).includes(species) && (counts[species] || 0) >= 3;
}

export function rate<TFish extends Pick<FishRecord, 'species' | 'adult' | 'health' | 'hunger'>>(
  game: Pick<GameState<FishRecord>, 'water' | 'clean' | 'hall'> & { fish: TFish[] },
  fish: ReadonlyArray<TFish> = game.fish,
  counts: Record<string, number> = matureCounts(fish),
): number {
  let total = 0;
  for (const item of fish) {
    let amount = (baseRates[item.species] ?? 0) * (item.adult ? 1 : 0.5);
    if (goodCare(game, item)) amount *= 1.25;
    if (item.adult && schooling(item.species, counts)) amount *= 1.4;
    total += amount;
  }
  return total * (game.hall === 2 ? 1.25 : 1);
}

export function registerExhibits<TFish extends FishRecord>(game: GameState<TFish>) {
  const counts = matureCounts(game.fish);
  const lineup = () => game.fish.map(({ id, species, adult }) => ({ id, species, adult }));
  if (!game.exhibits.school && game.catalog.length >= 3 && schoolSpecies.some((id) => schooling(id, counts))) {
    game.exhibits.school = lineup();
  }
  if (!game.exhibits.bottom && game.catalog.length >= 5 && counts.panda && counts.oto) {
    game.exhibits.bottom = lineup();
  }
}

export function buyTank<TFish extends FishRecord>(game: GameState<TFish>): boolean {
  const minimumBalance = game.fish.length || game.reserve.length ? 0 : starterPrice;
  if (game.coins < tankPrice + minimumBalance) return false;
  game.coins -= tankPrice;
  game.tankCount++;
  return true;
}

export function tankResidents<TFish extends FishRecord>(game: Pick<GameState<TFish>, 'fish' | 'reserve'>): Map<number, FishRecord[]> {
  const tanks = new Map<number, FishRecord[]>([[0, game.fish]]);
  for (const fish of game.reserve) {
    const slot = fish.slot ?? 0;
    const number = 1 + Math.floor(slot / tankSize);
    if (!tanks.has(number)) tanks.set(number, []);
    tanks.get(number)!.push(fish);
  }
  return tanks;
}

function freeSlot<TFish extends FishRecord>(game: Pick<GameState<TFish>, 'tankCount' | 'reserve'>, tank?: number): number {
  const first = tank === undefined ? 0 : (tank - 1) * tankSize;
  const end = tank === undefined ? game.tankCount * tankSize : first + tankSize;
  if (tank !== undefined && (!Number.isInteger(tank) || tank < 1 || tank > game.tankCount)) return -1;
  const used = new Set(game.reserve.map((fish) => fish.slot));
  for (let slot = first; slot < end; slot++) {
    if (!used.has(slot)) return slot;
  }
  return -1;
}

function resetUnpaired<TFish extends FishRecord>(game: GameState<TFish>, resets?: BreedingGroup[]) {
  const tanks = tankResidents(game);
  game.breeding = game.breeding.filter((group) => {
    const adults = tanks.get(group.tank)?.filter((f) => f.adult && f.species === group.species).length || 0;
    if (adults >= 2) return true;
    if (group.seconds > 0) resets?.push(group);
    return false;
  });
}

export function moveExhibitFish<TFish extends FishRecord>(
  game: GameState<TFish>,
  id: number,
  toReserve: boolean,
  tank?: number,
  resets?: BreedingGroup[],
): boolean {
  const source: FishRecord[] = toReserve ? game.fish : game.reserve;
  const target: FishRecord[] = toReserve ? game.reserve : game.fish;
  const index = source.findIndex((fish) => fish.id === id);
  if (index < 0 || !source[index].adult || (!toReserve && target.length >= game.capacity)) return false;
  const fish = source[index];
  if (toReserve) {
    const slot = freeSlot(game, tank);
    if (slot < 0) return false;
    fish.slot = slot;
  } else {
    delete fish.slot;
  }
  target.push(source.splice(index, 1)[0]);
  resetUnpaired(game, resets);
  registerExhibits(game);
  return true;
}

export function salePrice(fish: Pick<FishRecord, 'adult'>, shopPrice: number): number {
  return fish.adult ? shopPrice : Math.floor(shopPrice / 2);
}

export function quoteSale<TFish extends FishRecord>(
  game: GameState<TFish>,
  selected: ReadonlySet<number>,
  shopPriceOf: (species: string) => number,
): SaleQuote {
  const fish = [...game.fish, ...game.reserve].filter((item) => selected.has(item.id));
  const value = fish.reduce((total, item) => total + salePrice(item, shopPriceOf(item.species)), 0);
  const remaining = game.fish.filter((item) => !selected.has(item.id));
  const sellsAll = fish.length === game.fish.length + game.reserve.length;
  let blocked = '';
  if (!fish.length || fish.length !== selected.size) blocked = '请选择要出售的鱼。';
  else if (sellsAll && game.coins + value < starterPrice) blocked = '卖出最后一条鱼后，需留够 15 金币重新购鱼。';
  return { count: fish.length, value, rateAfter: rate(game, remaining), blocked };
}

export function sellFish<TFish extends FishRecord>(
  game: GameState<TFish>,
  selected: ReadonlySet<number>,
  shopPriceOf: (species: string) => number,
  resets?: BreedingGroup[],
): SaleQuote | null {
  const offer = quoteSale(game, selected, shopPriceOf);
  if (offer.blocked) return null;
  game.fish = game.fish.filter((item) => !selected.has(item.id));
  game.reserve = game.reserve.filter((item) => !selected.has(item.id));
  resetUnpaired(game, resets);
  game.coins += offer.value;
  return offer;
}

export function offlineLimit(game: Pick<GameState<FishRecord>, 'hall' | 'exhibits'>): number {
  if (game.hall >= 1) return 28800;
  return game.exhibits.school ? 7200 : 1800;
}

export type InvestmentKey = 'feeder' | 'filter' | 'hall' | 'capacity';

export function investment<TFish extends FishRecord>(game: GameState<TFish>, key: InvestmentKey): InvestmentQuote {
  const tier = (capacityLevels as readonly number[]).indexOf(game.capacity);
  const nextCapacity = key === 'capacity' ? capacityLevels[tier + 1] : undefined;
  const priceMap: Record<InvestmentKey, number | undefined> = {
    feeder: 90,
    filter: 300,
    hall: game.hall === 0 ? 1200 : 6000,
    capacity: capacityPrices[tier],
  };
  const price = priceMap[key];
  let blocked = '';
  if (key === 'capacity') {
    if (price === undefined) blocked = '已达上限';
  } else if (key === 'feeder' || key === 'filter') {
    if (game[key]) blocked = '已安装';
  } else if (game.hall === 2) {
    blocked = '已完成';
  } else if (!game.exhibits.school || !game.exhibits.bottom) {
    blocked = '需完成两个主题展';
  }
  if (
    !blocked &&
    price !== undefined &&
    !game.fish.length &&
    !game.reserve.length &&
    game.coins >= price &&
    game.coins - price < starterPrice
  ) {
    blocked = '需预留 15 金币购鱼';
  }
  return { price, blocked, nextCapacity };
}

export function invest<TFish extends FishRecord>(game: GameState<TFish>, key: InvestmentKey): boolean {
  const { price, blocked, nextCapacity } = investment(game, key);
  if (blocked || price === undefined || game.coins < price) return false;
  game.coins -= price;
  if (key === 'capacity' && nextCapacity !== undefined) game.capacity = nextCapacity;
  else if (key === 'hall') game.hall++;
  else if (key === 'feeder' || key === 'filter') game[key] = true;
  return true;
}

export interface LegacyV1Fish extends FishRecord {
  healthySteps: number;
}

export interface LegacyV1Game {
  tick: number;
  coins: number;
  water: number;
  clean: number;
  adultCount: number;
  fish: LegacyV1Fish[];
  food: GameState['food'];
  readyAt?: GameState['readyAt'];
}

export function migrate(rawGame: LegacyV1Game, now: number): GameState<FishRecord> {
  const adults = rawGame.fish.filter((fish) => fish.adult);
  const target = rawGame as unknown as GameState<FishRecord> & { adultCount?: number };
  Object.assign(target, fields(now), {
    catalog: [...new Set(adults.map((fish) => fish.species))],
    legacyTier: Math.min(4, rawGame.adultCount),
    nextId: rawGame.fish.length + 1,
  });
  delete target.adultCount;
  for (const fish of rawGame.fish) {
    credit(target, fish.healthySteps * (unitsPerCoin / 360));
    delete (fish as Partial<LegacyV1Fish>).healthySteps;
  }
  registerExhibits(target);
  return target;
}

function untilCross(value: number, delta: number, threshold: number): number {
  if (delta > 0 && value < threshold) return Math.ceil((threshold - value) / delta);
  if (delta < 0 && value >= threshold) return Math.floor((value - threshold) / -delta) + 1;
  return Infinity;
}

function shifted(value: number, delta: number, seconds: number, floor = 0): number {
  return Math.min(10000, Math.max(floor, Math.round(value * 100) + delta * seconds)) / 100;
}

function breedingSpan<TFish extends FishRecord>(
  game: GameState<TFish>,
  tanks: Map<number, FishRecord[]>,
  seconds: number,
): number {
  let span = seconds;
  for (const [tank, residents] of tanks) {
    const counts = matureCounts(residents);
    for (const [species, count] of Object.entries(counts)) {
      if (count < 2) continue;
      let group = game.breeding.find((g) => g.tank === tank && g.species === species);
      if (!group) {
        group = { tank, species, seconds: 0 };
        game.breeding.push(group);
      }
      if (group.seconds < breedingSeconds) {
        span = Math.min(span, breedingSeconds - group.seconds);
      } else if (
        residents.length < (tank === 0 ? game.capacity : tankSize) ||
        (tank === 0 && game.autoNursery === true && game.reserve.length < game.tankCount * tankSize)
      ) {
        span = 1;
      }
    }
  }
  return span;
}

function settleBirths<TFish extends FishRecord>(
  game: GameState<TFish>,
  tanks: Map<number, FishRecord[]>,
  span: number,
  born: BirthEvent[] | undefined,
  speciesOrder: readonly string[],
  forceGlow: boolean,
) {
  for (const group of game.breeding) group.seconds += span;
  const ready = game.breeding.filter((g) => g.seconds >= breedingSeconds);
  ready.sort(
    (a, b) =>
      a.tank - b.tank ||
      b.seconds - a.seconds ||
      speciesOrder.indexOf(a.species) - speciesOrder.indexOf(b.species),
  );
  for (const group of ready) {
    const residents = tanks.get(group.tank)!;
    let destination = group.tank;
    if (residents.length >= (group.tank === 0 ? game.capacity : tankSize)) {
      if (group.tank !== 0 || game.autoNursery !== true) continue;
      const slot = freeSlot(game);
      if (slot < 0) continue;
      destination = 1 + Math.floor(slot / tankSize);
    }
    const parent = residents.find((f) => f.adult && f.species === group.species)!;
    game.birthSeed = (Math.imul(game.birthSeed, 1664525) + 1013904223) >>> 0;
    const glow = forceGlow || game.birthSeed / 0x100000000 < 0.1;
    group.seconds = 0;
    if (destination !== group.tank && game.nurseryGlowOnly === true && !glow) continue;
    const fish: FishRecord = {
      id: game.nextId++,
      species: group.species,
      x: parent.x,
      y: parent.y,
      angle: parent.angle,
      health: 100,
      hunger: 20,
      growth: 0,
      adult: false,
      glow,
    };
    if (fish.glow) fish.glowColor = glowColors[(game.birthSeed >>> 8) % glowColors.length];
    if (destination > 0) {
      fish.slot = freeSlot(game, destination);
      game.reserve.push(fish);
    }
    if (!tanks.has(destination)) tanks.set(destination, []);
    tanks.get(destination)!.push(fish);
    born?.push({ tank: destination, fish });
  }
}

export interface AdvanceOptions {
  born?: BirthEvent[];
  speciesOrder?: readonly string[];
  breed?: boolean;
  forceGlow?: boolean;
}

export function advance<TFish extends FishRecord>(
  game: GameState<TFish>,
  seconds: number,
  grown: string[] = [],
  { born, speciesOrder = defaultSpeciesOrder, breed = true, forceGlow = false }: AdvanceOptions = {},
) {
  let remaining = seconds;
  while (remaining > 0) {
    let span = remaining;
    const tanks = breed ? tankResidents(game) : null;
    if (breed && tanks) span = breedingSpan(game, tanks, span);
    const reserveYoung = game.reserve.filter((fish) => !fish.adult);
    for (const fish of reserveYoung) {
      span = Math.min(span, untilCross(Math.round(fish.growth * 100), 25, 10000));
    }
    const counts = matureCounts(game.fish);
    const bottom = counts.panda || counts.oto;
    const water = Math.round(game.water * waterUnitsPerPoint);
    const cleanScale = 5000;
    const clean = Math.round(game.clean * cleanScale);
    const waterLoss = game.fish.length;
    const cleanLoss = game.fish.length * (bottom ? 2 : 4);
    const filterFloor = game.filter ? 65 : 0;
    const waterFloor = Math.min(filterFloor * waterUnitsPerPoint, water);
    const cleanFloor = Math.min(filterFloor * cleanScale, clean);
    for (const threshold of [35, 60]) {
      const waterThreshold = threshold * waterUnitsPerPoint;
      const cleanThreshold = threshold * cleanScale;
      if (waterFloor < waterThreshold) {
        span = Math.min(span, untilCross(water, -waterLoss, waterThreshold));
      }
      if (cleanFloor < cleanThreshold) {
        span = Math.min(span, untilCross(clean, -cleanLoss, cleanThreshold));
      }
    }
    const changes = game.fish.map((fish) => {
      const hunger = Math.round(fish.hunger * 100);
      const comfortable = fish.hunger < 60 && game.water >= 60 && game.clean >= 60;
      const unhealthy = fish.hunger >= 80 || game.water < 35 || game.clean < 35;
      const healthDelta = unhealthy ? -40 : comfortable ? 30 : 0;
      const growthDelta = goodCare(game, fish) ? 50 : 25;
      span = Math.min(
        span,
        untilCross(hunger, 50, 6000),
        untilCross(hunger, 50, 8000),
        untilCross(Math.round(fish.health * 100), healthDelta, 6000),
      );
      if (game.feeder) span = Math.min(span, hunger >= 5500 ? 1 : untilCross(hunger, 50, 5500));
      if (!fish.adult) span = Math.min(span, untilCross(Math.round(fish.growth * 100), growthDelta, 10000));
      return { healthDelta, growthDelta };
    });
    credit(game, Math.round((rate(game, game.fish, counts) * unitsPerCoin) / 60) * span);
    game.water = Math.max(waterFloor, water - waterLoss * span) / waterUnitsPerPoint;
    game.clean = Math.max(cleanFloor, clean - cleanLoss * span) / cleanScale;
    let matured = false;
    game.fish.forEach((fish, i) => {
      fish.hunger = shifted(fish.hunger, 50, span);
      if (game.feeder && fish.hunger >= 55) fish.hunger -= 20;
      fish.health = shifted(fish.health, changes[i].healthDelta, span);
      if (fish.adult) return;
      fish.growth = shifted(fish.growth, changes[i].growthDelta, span);
      if (fish.growth === 100) {
        fish.adult = true;
        grown.push(fish.species);
        matured = true;
        if (!game.catalog.includes(fish.species)) {
          game.catalog.push(fish.species);
          game.coins += 20;
        }
      }
    });
    if (matured) registerExhibits(game);
    for (const fish of reserveYoung) {
      fish.growth = shifted(fish.growth, 25, span);
      if (fish.growth === 100) {
        fish.adult = true;
        grown.push(fish.species);
      }
    }
    if (breed && tanks) settleBirths(game, tanks, span, born, speciesOrder, forceGlow);
    remaining -= span;
  }
}

export function polluteWater(game: Pick<GameState<FishRecord>, 'water'>, expiredPellets = 1) {
  const water = Math.round(game.water * waterUnitsPerPoint);
  game.water = Math.max(0, water - expiredPellets * 2 * waterUnitsPerPoint) / waterUnitsPerPoint;
}

function expireFood<TFish extends FishRecord>(game: GameState<TFish>) {
  const remaining = game.food.filter((food) => game.tick - food.born < foodLife);
  polluteWater(game, game.food.length - remaining.length);
  game.food = remaining;
}

export function catchUp<TFish extends FishRecord>(
  game: GameState<TFish>,
  now: number,
  options: Omit<AdvanceOptions, 'born'> = {},
): CatchUpSummary {
  const elapsed = Math.max(0, now - game.savedAt);
  const steps = Math.min(Math.floor((elapsed * stepsPerSecond) / 1000), offlineLimit(game) * stepsPerSecond);
  const end = game.tick + steps;
  const grown: string[] = [];
  const born: BirthEvent[] = [];
  const settlement: AdvanceOptions = { ...options, born };
  const coins = game.coins;
  while (game.tick < end) {
    const nextExpiry = Math.min(...game.food.map((food) => food.born + foodLife));
    const next = Math.min(end, nextExpiry);
    const previous = game.tick;
    game.tick = next;
    const boundaries = Math.floor(next / stepsPerSecond) - Math.floor(previous / stepsPerSecond);
    const expiresAtBoundary = next === nextExpiry && next % stepsPerSecond === 0;
    advance(game, boundaries - (expiresAtBoundary ? 1 : 0), grown, settlement);
    if (next === nextExpiry) expireFood(game);
    if (expiresAtBoundary) advance(game, 1, grown, settlement);
  }
  game.savedAt = Math.max(now, game.savedAt);
  return { seconds: Math.floor(steps / stepsPerSecond), coins: game.coins - coins, grown, born };
}

export const AquariumEconomy = {
  fields,
  breedingFields,
  breedingSeconds,
  tankResidents,
  tankSize,
  tankPrice,
  buyTank,
  unitsPerCoin,
  baseRates,
  capacityLevels,
  initialCapacity,
  maxCapacity,
  stepsPerSecond,
  foodLife,
  schoolSpecies,
  bottomSpecies,
  glowColors,
  rate,
  goodCare,
  schooling,
  matureCounts,
  registerExhibits,
  offlineLimit,
  investment,
  invest,
  moveExhibitFish,
  salePrice,
  quoteSale,
  sellFish,
  starterPrice,
  advance,
  polluteWater,
  catchUp,
  migrate,
};

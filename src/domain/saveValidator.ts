import {
  capacityLevels,
  foodLife,
  glowColors,
  initialCapacity,
  matureCounts,
  stepsPerSecond,
  tankResidents,
  tankSize,
  unitsPerCoin,
} from './economy';
import { SPECIES_BY_ID } from './speciesData';
import type { CareAction, FishRecord, GameState } from './types';

export const TANK_WIDTH = 960;
export const TANK_HEIGHT = 600;
export const TANK_BED = 563;
export const FOOD_LIMIT = 12;
export const SAVE_KEY = 'my-aquarium.save';
export const SAVE_VERSION = 3;
export const COOLDOWN: Record<CareAction, number> = {
  feed: stepsPerSecond,
  water: 5 * stepsPerSecond,
  clean: 5 * stepsPerSecond,
};
export const FISH_COLOR_TINTS = [null, '#ffbf805e', '#80ddf65c', '#80599758'] as const;

const between = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

const whole = (value: unknown, min: number, max: number): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= min && value <= max;

export function validGame(raw: unknown, version: unknown): raw is GameState<FishRecord> {
  if (!raw || typeof raw !== 'object') return false;
  const game = raw as Record<string, any>;
  if (
    !whole(game.tick, 0, Number.MAX_SAFE_INTEGER - 2e6) ||
    !whole(game.coins, 0, Number.MAX_SAFE_INTEGER) ||
    !between(game.water, 0, 100) ||
    !between(game.clean, 0, 100) ||
    !Array.isArray(game.fish) ||
    !Array.isArray(game.food) ||
    game.food.length > FOOD_LIMIT ||
    !game.readyAt ||
    typeof game.readyAt !== 'object'
  ) {
    return false;
  }

  const capacity = version === 1 || game.capacity === undefined ? initialCapacity : game.capacity;
  if (!(capacityLevels as readonly number[]).includes(capacity) || game.fish.length > capacity) return false;

  function validFish(fish: any): fish is FishRecord {
    return Boolean(
      fish &&
        whole(fish.id, 1, Number.MAX_SAFE_INTEGER) &&
        SPECIES_BY_ID.has(fish.species) &&
        between(fish.x, 0, TANK_WIDTH) &&
        between(fish.y, 0, TANK_HEIGHT) &&
        between(fish.angle, -2 * Math.PI, 2 * Math.PI) &&
        between(fish.hunger, 0, 100) &&
        between(fish.health, 0, 100) &&
        between(fish.growth, 0, 100) &&
        (fish.colorVariant === undefined || whole(fish.colorVariant, 0, FISH_COLOR_TINTS.length - 1)) &&
        (fish.glow === undefined || typeof fish.glow === 'boolean') &&
        (fish.glowColor === undefined || (fish.glow === true && (glowColors as readonly string[]).includes(fish.glowColor))) &&
        fish.adult === (fish.growth === 100),
    );
  }

  const foodValid = game.food.every(
    (food: any) =>
      food &&
      between(food.x, 0, TANK_WIDTH) &&
      between(food.y, 0, TANK_BED) &&
      between(food.speed, 18, 36) &&
      between(food.phase, 0, 2 * Math.PI) &&
      whole(food.born, Math.max(0, game.tick - foodLife + 1), game.tick),
  );
  if (
    !foodValid ||
    !game.fish.every(validFish) ||
    !(Object.keys(COOLDOWN) as CareAction[]).every((key) =>
      whole(game.readyAt[key], 0, game.tick + COOLDOWN[key]),
    )
  ) {
    return false;
  }

  if (version === 1) {
    return (
      game.fish.length >= 2 &&
      game.fish.every((fish: any, i: number) => fish.id === i + 1 && whole(fish.healthySteps, 0, 1799)) &&
      game.adultCount === game.fish.filter((fish: any) => fish.adult).length
    );
  }

  if (
    (version !== 2 && version !== SAVE_VERSION) ||
    !Array.isArray(game.reserve) ||
    !game.reserve.every((fish: any) => validFish(fish) && (version === SAVE_VERSION || fish.adult)) ||
    !Array.isArray(game.catalog) ||
    !game.catalog.every((id: any) => SPECIES_BY_ID.has(id)) ||
    new Set(game.catalog).size !== game.catalog.length ||
    !game.exhibits ||
    !whole(game.hall, 0, 2) ||
    !whole(game.legacyTier, 0, 4) ||
    typeof game.feeder !== 'boolean' ||
    typeof game.filter !== 'boolean' ||
    !whole(game.coinUnits, 0, unitsPerCoin - 1) ||
    !whole(game.savedAt, 0, Number.MAX_SAFE_INTEGER) ||
    !whole(game.nextId, 1, Number.MAX_SAFE_INTEGER)
  ) {
    return false;
  }

  if (
    game.tankCount !== undefined &&
    (!Number.isSafeInteger(game.tankCount) ||
      game.tankCount < 0 ||
      !game.reserve.every((fish: any) => whole(fish.slot, 0, game.tankCount * tankSize - 1)) ||
      new Set(game.reserve.map((fish: any) => fish.slot)).size !== game.reserve.length)
  ) {
    return false;
  }

  const all: FishRecord[] = [...game.fish, ...game.reserve];
  if (version === SAVE_VERSION) {
    if (!Number.isSafeInteger(game.tankCount) || !Array.isArray(game.breeding) || !whole(game.birthSeed, 0, 0xffffffff)) {
      return false;
    }
    const tanks = tankResidents(game as GameState<FishRecord>);
    const seen = new Set<string>();
    for (const group of game.breeding) {
      if (
        !group ||
        !whole(group.tank, 0, game.tankCount) ||
        !SPECIES_BY_ID.has(group.species) ||
        !whole(group.seconds, 0, Math.floor(game.tick / stepsPerSecond))
      ) {
        return false;
      }
      const key = `${group.tank}/${group.species}`;
      if (seen.has(key) || (matureCounts(tanks.get(group.tank) || [])[group.species] || 0) < 2) return false;
      seen.add(key);
    }
  }

  return (
    new Set(all.map((fish) => fish.id)).size === all.length &&
    all.every((fish) => fish.id < game.nextId && (!fish.adult || game.catalog.includes(fish.species))) &&
    (['school', 'bottom'] as const).every(
      (key) =>
        game.exhibits[key] === null ||
        (Array.isArray(game.exhibits[key]) &&
          game.exhibits[key].length <= capacity &&
          game.exhibits[key].every(
            (fish: any) => fish && whole(fish.id, 1, game.nextId - 1) && SPECIES_BY_ID.has(fish.species),
          )),
    )
  );
}

export function packFish(fish: FishRecord): FishRecord {
  const packed: FishRecord = {
    id: fish.id,
    species: fish.species,
    x: fish.x,
    y: fish.y,
    angle: fish.angle,
    hunger: fish.hunger,
    health: fish.health,
    growth: fish.growth,
    adult: fish.adult,
  };
  if (fish.colorVariant !== undefined) packed.colorVariant = fish.colorVariant;
  if (fish.glow !== undefined) packed.glow = fish.glow;
  if (fish.glowColor !== undefined) packed.glowColor = fish.glowColor;
  return packed;
}

import type {
  FishRecord,
  FoodPellet,
  SandPuff,
  SpeciesProfile,
  SurfaceRipple,
  SwimConfig,
  SwimGoal,
  SwimmerState,
} from '@/domain/types';

export const PELLETS_PER_FEED = 3;
const POINTER_FOLLOW_RADIUS = 160;

export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const statValue = (value: number): number => Math.round(clamp(value, 0, 100) * 100) / 100;
const random = (min: number, max: number): number => min + Math.random() * (max - min);
export const fishScale = (fish: Pick<FishRecord, 'growth'>): number => 0.74 + fish.growth * 0.0056;
const wrapAngle = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export interface MotionConfig {
  width: number;
  bed: number;
  speciesById: ReadonlyMap<string, Pick<SpeciesProfile, 'speed' | 'size' | 'swim' | 'large'>>;
  grazingSpots?: ReadonlyArray<readonly [number, number]>;
  stepsPerSecond: number;
  foodLife: number;
}

export interface MotionSimState {
  tick: number;
  fish: SwimmerState[];
  food: FoodPellet[];
}

export interface SteerBatchRow {
  goal: SwimGoal | null;
  restUntil: number;
  breatheAt: number;
  surfaceRipple: SurfaceRipple | null;
  sandPuff: SandPuff | null;
  steerTurn: number;
  steerSpeed: number;
  steerPitch: number | null;
  targetIndex: number;
}

export interface StepResult {
  expired: number;
  ate: boolean;
  atePoints: Array<{ x: number; y: number }>;
}

export function createTankMotion({
  width,
  bed,
  speciesById,
  grazingSpots = [],
  stepsPerSecond,
  foodLife,
}: MotionConfig) {
  function addMotion(fish: FishRecord, tick: number): SwimmerState {
    const profile = speciesById.get(fish.species)!;
    const { speed, swim } = profile;
    const dx = Math.cos(fish.angle);
    const dy = Math.sin(fish.angle);
    return {
      ...fish,
      dx,
      dy,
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

  function dropFood(state: Pick<MotionSimState, 'food' | 'tick'>, x: number, y: number) {
    for (let index = 0; index < PELLETS_PER_FEED; index++) {
      state.food.push({
        x: clamp(x + (index - 1) * 14, 9, width - 9),
        y: clamp(y + (index % 2) * 7, 8, bed),
        speed: random(18, 36),
        phase: random(0, 2 * Math.PI),
        born: state.tick,
      });
    }
  }

  function moveFood(state: Pick<MotionSimState, 'food' | 'tick'>): number {
    let expired = 0;
    for (let index = state.food.length - 1; index >= 0; index--) {
      const food = state.food[index];
      const age = state.tick - food.born;
      if (age >= foodLife) {
        state.food.splice(index, 1);
        expired++;
        continue;
      }
      if (food.y < bed) {
        food.y = Math.min(bed, food.y + food.speed / stepsPerSecond);
        food.x = clamp(food.x + Math.sin(food.phase + age * 0.035) * 0.16, 8, width - 8);
      }
    }
    return expired;
  }

  function chooseSwimGoal(fish: SwimmerState, swim: SwimConfig, tick: number) {
    const direction = fish.x < 210 ? 1 : fish.x > 750 ? -1 : Math.sign(fish.dx) || 1;
    let x = clamp(fish.x + direction * random(250, 460), 139, width - 139);
    let y = swim.depth + random(-swim.spread, swim.spread);
    const habitat = swim.habitat;
    if (swim.home) {
      x = clamp(swim.home.x + random(-swim.home.range, swim.home.range), 125, width - 125);
    } else if (habitat === 'bottom') {
      x = clamp(fish.x + direction * random(70, 138), 125, width - 125);
    } else if (habitat === 'graze' && grazingSpots.length >= 10) {
      const first = fish.x < width / 2 ? 0 : 5;
      const spot = Math.floor(random(0, 5));
      [x, y] = grazingSpots[first + spot];
      if (Math.abs(x - fish.x) < 35 && Math.abs(y - fish.y) < 25) {
        [x, y] = grazingSpots[first + ((spot + 2) % 5)];
      }
    } else if (habitat === 'cover') {
      const left = (fish.x < width / 2) !== (Math.random() < 0.28);
      x = left ? random(157, 416) : random(565, 819);
    } else if (habitat === 'territory') {
      const home = 165 + ((fish.id * 5) % 12) * 57;
      x = home + random(-103, 103);
    }
    fish.goal = { x, y, until: tick + Math.round(random(420, 740)), surface: false };
    fish.restUntil = 0;
  }

  function findFishFood(fish: SwimmerState, foodItems: ReadonlyArray<FoodPellet>): FoodPellet | null {
    let closest: FoodPellet | null = null;
    const range = 165 + fish.hunger * 0.43;
    let best = range ** 2;
    for (const food of foodItems) {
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

  function steerFish(fish: SwimmerState, state: MotionSimState, pointer: { x: number; y: number } | null) {
    const { speed, size, swim, large } = speciesById.get(fish.species)!;
    const tick = state.tick;
    const food = findFishFood(fish, state.food);
    fish.foodTarget = food;
    if (!food && tick >= fish.breatheAt) {
      fish.goal = { x: clamp(fish.x + fish.dx * 35, 92, width - 92), y: 29, until: tick + 480, surface: true };
      fish.restUntil = 0;
      fish.breatheAt = tick + Math.round(random(900, 1510));
    }
    if (!fish.goal || tick >= fish.goal.until || (fish.restUntil && tick >= fish.restUntil)) {
      chooseSwimGoal(fish, swim, tick);
    }

    let goal = fish.goal!;
    const habitat = swim.habitat;
    const settles = goal.surface || habitat === 'bottom' || habitat === 'graze' || habitat === 'cover';
    const followsPointer =
      Boolean(pointer) &&
      !food &&
      !goal.surface &&
      (pointer!.x - fish.x) ** 2 + (pointer!.y - fish.y) ** 2 <= POINTER_FOLLOW_RADIUS ** 2;
    const arrival = goal.surface ? 10 : habitat === 'graze' ? 13 : settles ? 20 : 36;
    if (!food && !followsPointer && !fish.restUntil && Math.hypot(goal.x - fish.x, goal.y - fish.y) <= arrival) {
      if (settles) {
        const wait = goal.surface ? random(26, 44) : habitat === 'graze' ? random(91, 157) : random(39, 86);
        fish.restUntil = tick + Math.round(wait);
        if (goal.surface) fish.surfaceRipple = { x: fish.x + fish.dx * 8, tick };
        if (habitat === 'bottom') fish.sandPuff = { x: fish.x + fish.dx * 19, y: fish.y + 12, tick };
      } else {
        chooseSwimGoal(fish, swim, tick);
        goal = fish.goal!;
      }
    }
    const resting = !food && !followsPointer && fish.restUntil > tick;
    const surfacing = !food && goal.surface;
    const intercept = food ? Math.min(0.8, Math.hypot(food.x - fish.x, food.y - fish.y) / (speed * 2.4)) : 0;
    let aimX = goal.x;
    let aimY = goal.y;
    if (food) {
      aimX = food.x;
      aimY = Math.min(bed - 8, food.y + food.speed * intercept);
    } else if (followsPointer && pointer) {
      aimX = clamp(pointer.x, 105, width - 105);
      aimY = clamp(pointer.y, habitat === 'bottom' ? bed - 105 : 75, bed - 43);
    }
    const distance = Math.hypot(aimX - fish.x, aimY - fish.y);
    const aimStrength = resting ? 0 : food ? 2.15 : followsPointer ? 2.35 : surfacing ? 1.75 : 1;
    let x = ((aimX - fish.x) / Math.max(1, distance)) * aimStrength + fish.dx * 0.23;
    let y = ((aimY - fish.y) / Math.max(1, distance)) * aimStrength + fish.dy * 0.23;

    let schoolX = 0;
    let schoolY = 0;
    let neighbors = 0;
    const body = fish.bodySize ?? size * fishScale(fish);
    for (const other of state.fish) {
      if (other === fish) continue;
      const dx = other.x - fish.x;
      const dy = other.y - fish.y;
      const squared = dx * dx + dy * dy;
      if (squared >= 241 ** 2) continue;
      const sameSpecies = other.species === fish.species;
      const territorial = sameSpecies && habitat === 'territory';
      const otherBody = other.bodySize ?? fishScale(other) * speciesById.get(other.species)!.size;
      const space = territorial ? 145 : 19 + 20 * (body + otherBody);
      const dist = Math.max(1, Math.sqrt(squared));
      const nx = dx / dist;
      const ny = squared === 0 ? (fish.id < other.id ? 1 : -1) : dy / dist;
      if (dist < space) {
        const pressure = (1 - dist / space) * (territorial ? 1.65 : food ? 1.55 : 2.8);
        x -= nx * pressure;
        y -= ny * pressure;
      }
      if (food || surfacing || resting || !sameSpecies || swim.attraction === 0) continue;
      const attention = (1 - dist / 265) * (0.74 + 0.26 * Math.max(0, nx * fish.dx + ny * fish.dy));
      const attraction = clamp((dist - space) / 105, 0, 1) * swim.attraction;
      schoolX += (nx * attraction + other.dx * swim.alignment) * attention;
      schoolY += (ny * attraction + other.dy * swim.alignment) * attention;
      neighbors += attention;
    }
    x += schoolX / Math.max(0.65, neighbors);
    y += schoolY / Math.max(0.65, neighbors);

    const lookAhead = fish.speed * 0.47 + (large ? 17 * body : 0);
    const aheadX = fish.x + fish.dx * lookAhead;
    const aheadY = fish.y + fish.dy * lookAhead;
    const wallX = Math.max(0, 113 - aheadX) - Math.max(0, aheadX - (width - 113));
    const wallY = Math.max(0, 83 - aheadY) - Math.max(0, aheadY - (bed - 41));
    x += wallX / (food ? 99 : 43);
    if (!surfacing) y += wallY / (food ? 135 : habitat === 'bottom' ? 93 : 59);
    if (!food && !surfacing && !followsPointer) y += clamp((swim.depth - fish.y) / 175, -0.85, 0.85);

    const turn = wrapAngle(Math.atan2(y, x) - fish.angle);
    const turnLimit = resting ? 0.65 : food ? 5.2 : surfacing ? 4 : followsPointer ? 3.55 : 2.34 + swim.burst * 1.75;
    const pulse = (1 - fish.stroke) ** 3;
    const cruise = 0.73 - swim.burst * 0.47 + pulse * swim.burst * 2.05;
    const pace = resting
      ? 0.036
      : food
        ? clamp(distance / 49, 0.29, 1.29)
        : surfacing
          ? clamp(distance / 72, 0.32, 0.86)
          : followsPointer
            ? clamp(distance / 90, 0.14, 1.04)
            : settles
              ? cruise * clamp(distance / 62, 0.36, 1)
              : cruise;
    const maxTurn = large ? turnLimit * 0.78 : turnLimit;
    fish.steerTurn = clamp(turn * 5.4, -maxTurn, maxTurn);
    fish.steerSpeed = speed * fish.pace * pace * (1 - Math.min(0.69, Math.abs(turn) * 0.247));
    fish.steerPitch =
      resting && surfacing
        ? -0.46
        : resting && habitat === 'bottom'
          ? 0.19 + Math.sin(tick * 0.18) * 0.16
          : resting && habitat === 'graze'
            ? 0.04 + Math.sin(tick * 0.12) * 0.08
            : null;
  }

  function moveFish(fish: SwimmerState, food: FoodPellet[]): { x: number; y: number } | null {
    const { size, speed } = speciesById.get(fish.species)!;
    const steerTurn = fish.steerTurn ?? 0;
    const steerSpeed = fish.steerSpeed ?? fish.speed;
    fish.turnRate += (steerTurn - fish.turnRate) * 0.2;
    fish.angle = wrapAngle(fish.angle + fish.turnRate / stepsPerSecond);
    fish.dx = Math.cos(fish.angle);
    fish.dy = Math.sin(fish.angle);
    const throttle = (steerSpeed - fish.speed) / speed;
    fish.speed += (steerSpeed - fish.speed) * (throttle < 0 ? 0.105 : 0.12);
    fish.stroke = (fish.stroke + fish.strokeRate / stepsPerSecond) % 1;
    fish.x = clamp(fish.x + (fish.dx * fish.speed) / stepsPerSecond, 24, width - 24);
    fish.y = clamp(fish.y + (fish.dy * fish.speed) / stepsPerSecond, 25, bed - 7);
    fish.pitch += ((fish.steerPitch ?? fish.dy * 0.54) - fish.pitch) * 0.17;
    fish.tail = (fish.tail + 0.026 + fish.speed / 510) % (Math.PI * 4 * 100);
    const effort =
      0.24 + (fish.speed / speed) * 0.73 + Math.max(0, throttle) * 0.65 + Math.abs(fish.turnRate) * 0.06;
    fish.swimEffort += (effort - fish.swimEffort) * 0.13;
    if (Math.abs(fish.dx) > 0.1) fish.facing += (Math.sign(fish.dx) - fish.facing) * 0.18;

    if (!food.length) return null;
    const reach = 17 * fishScale(fish) * size;
    const mouthX = fish.x + fish.dx * reach;
    const mouthY = fish.y + fish.dy * reach;
    const foodIndex = food.findIndex((pellet) => (pellet.x - mouthX) ** 2 + (pellet.y - mouthY) ** 2 < 13 ** 2);
    if (foodIndex !== -1) {
      const [eaten] = food.splice(foodIndex, 1);
      fish.hunger = statValue(fish.hunger - 20);
      return { x: eaten.x, y: eaten.y };
    }
    return null;
  }

  function refreshBodySizes(fishList: SwimmerState[]) {
    for (const f of fishList) {
      f.bodySize = fishScale(f) * speciesById.get(f.species)!.size;
    }
  }

  function steerBatch(
    state: MotionSimState,
    pointer: { x: number; y: number } | null,
    start: number,
    end: number,
  ): SteerBatchRow[] {
    refreshBodySizes(state.fish);
    const results: SteerBatchRow[] = [];
    for (let i = start; i < end; i++) {
      const fish = state.fish[i];
      steerFish(fish, state, pointer);
      results.push({
        goal: fish.goal,
        restUntil: fish.restUntil,
        breatheAt: fish.breatheAt,
        surfaceRipple: fish.surfaceRipple,
        sandPuff: fish.sandPuff,
        steerTurn: fish.steerTurn ?? 0,
        steerSpeed: fish.steerSpeed ?? fish.speed,
        steerPitch: fish.steerPitch ?? null,
        targetIndex: fish.foodTarget ? state.food.indexOf(fish.foodTarget) : -1,
      });
    }
    return results;
  }

  function finish(state: MotionSimState, expired: number): StepResult {
    const atePoints: Array<{ x: number; y: number }> = [];
    for (const fish of state.fish) {
      const point = moveFish(fish, state.food);
      if (point) atePoints.push(point);
    }
    return { expired, ate: atePoints.length > 0, atePoints };
  }

  function step(state: MotionSimState, pointer: { x: number; y: number } | null = null): StepResult {
    state.tick++;
    const expired = moveFood(state);
    refreshBodySizes(state.fish);
    for (const fish of state.fish) steerFish(fish, state, pointer);
    return finish(state, expired);
  }

  return {
    addMotion,
    dropFood,
    step,
    steerBatch,
    moveFood,
    finish,
    config: { width, bed, speciesById, grazingSpots, stepsPerSecond, foodLife },
  };
}

export type TankMotionEngine = ReturnType<typeof createTankMotion>;


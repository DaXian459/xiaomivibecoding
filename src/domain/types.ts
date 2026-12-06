export type HabitGroup = 'school' | 'surface' | 'cover' | 'bottom' | 'graze' | 'territory';
export type HabitatType = 'bottom' | 'graze' | 'cover' | 'territory';
export type GlowColor = 'jade' | 'amber' | 'rose' | 'violet' | 'azure' | 'pearl';
export type LightingPreset = 'daylight' | 'planted' | 'sunset' | 'moonlight';
export type ViewId = 'aquarium' | 'marine' | 'reserve' | 'operations' | 'collection';
export type CareAction = 'feed' | 'water' | 'clean';

export interface SwimConfig {
  depth: number;
  spread: number;
  attraction: number;
  alignment: number;
  burst: number;
  habitat?: HabitatType;
  air?: boolean;
  home?: { x: number; range: number };
}

export interface SpeciesProfile {
  id: string;
  name: string;
  group?: HabitGroup;
  price?: number;
  speed: number;
  sprite: number;
  habits: string;
  traits: string;
  swim: SwimConfig;
  tailRoot: number;
  tailSwing: number;
  flex: number;
  size: number;
  color: string;
  large?: boolean;
}

export interface FreshwaterSpecies extends SpeciesProfile {
  group: HabitGroup;
  price: number;
}

export interface FoodPellet {
  x: number;
  y: number;
  speed: number;
  phase: number;
  born: number;
}

export interface FishRecord {
  id: number;
  species: string;
  x: number;
  y: number;
  angle: number;
  hunger: number;
  health: number;
  growth: number;
  adult: boolean;
  colorVariant?: number;
  glow?: boolean;
  glowColor?: GlowColor;
  slot?: number;
}

export interface SwimGoal {
  x: number;
  y: number;
  until: number;
  surface: boolean;
}

export interface SurfaceRipple {
  x: number;
  tick: number;
}

export interface SandPuff {
  x: number;
  y: number;
  tick: number;
}

export interface SwimmerState extends FishRecord {
  dx: number;
  dy: number;
  speed: number;
  pace: number;
  turnRate: number;
  pitch: number;
  tail: number;
  stroke: number;
  strokeRate: number;
  swimEffort: number;
  facing: number;
  goal: SwimGoal | null;
  foodTarget: FoodPellet | null;
  restUntil: number;
  breatheAt: number;
  surfaceRipple: SurfaceRipple | null;
  sandPuff: SandPuff | null;
  bodySize?: number;
  steerTurn?: number;
  steerSpeed?: number;
  steerPitch?: number | null;
}

export interface BreedingGroup {
  tank: number;
  species: string;
  seconds: number;
}

export interface BirthEvent {
  tank: number;
  fish: FishRecord;
}

export interface ExhibitFishSnapshot {
  id: number;
  species: string;
  adult: boolean;
}

export interface ExhibitsState {
  school: ExhibitFishSnapshot[] | null;
  bottom: ExhibitFishSnapshot[] | null;
}

export interface CareCooldowns {
  feed: number;
  water: number;
  clean: number;
}

export interface GameState<TFish extends FishRecord = SwimmerState> {
  tick: number;
  coins: number;
  coinUnits: number;
  water: number;
  clean: number;
  capacity: number;
  tankCount: number;
  nextId: number;
  catalog: string[];
  legacyTier: number;
  exhibits: ExhibitsState;
  feeder: boolean;
  filter: boolean;
  hall: number;
  savedAt: number;
  breeding: BreedingGroup[];
  birthSeed: number;
  autoNursery: boolean;
  nurseryGlowOnly: boolean;
  readyAt: CareCooldowns;
  fish: TFish[];
  reserve: FishRecord[];
  food: FoodPellet[];
}

export interface CatchUpSummary {
  seconds: number;
  coins: number;
  grown: string[];
  born: BirthEvent[];
}

export interface SaleQuote {
  count: number;
  value: number;
  rateAfter: number;
  blocked: string;
}

export interface InvestmentQuote {
  price: number | undefined;
  blocked: string;
  nextCapacity?: number;
}

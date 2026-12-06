import type { FoodPellet, SwimmerState } from '@/domain/types';
import type { MotionSimState, SteerBatchRow, StepResult, TankMotionEngine } from './tankMotion';

const workerEnabled =
  typeof location !== 'undefined' &&
  location.protocol !== 'file:' &&
  new URLSearchParams(location.search).get('motion') === 'worker';
const capacity = Math.min(2, ((typeof navigator !== 'undefined' ? navigator.hardwareConcurrency : 1) || 1) - 1);

interface WorkerSlot {
  worker: Worker;
  engines: Set<number>;
  jobs: Map<number, (rows: SteerBatchRow[]) => void>;
}

interface PendingJob {
  id: number;
  state: MotionSimState;
  tick: number;
  residents: SwimmerState[];
  pellets: FoodPellet[];
  preview: MotionSimState;
  liveFood: FoodPellet[];
  expired: number;
  batches: SteerBatchRow[][];
  remaining: number;
  started: number;
}

interface RecordingSample {
  steps: Record<string, number>;
  frames: number[];
  previous: number | null;
  drawMs: number;
  motionMs: number;
  workerSteps: number;
  syncSteps: number;
}

const pool: WorkerSlot[] = [];
let failed = false;
let sequence = 0;
let recording: RecordingSample | null = null;

function disable() {
  failed = true;
  for (const slot of pool) {
    slot.worker.terminate();
    slot.jobs.clear();
  }
  pool.length = 0;
}

function slotAt(index: number): WorkerSlot {
  if (pool[index]) return pool[index];
  const worker = new Worker(new URL('./motion.worker.ts', import.meta.url), { type: 'module' });
  const slot: WorkerSlot = { worker, engines: new Set(), jobs: new Map() };
  worker.onmessage = ({ data }: MessageEvent<{ id: number; rows: SteerBatchRow[] }>) => {
    slot.jobs.get(data.id)?.(data.rows);
    slot.jobs.delete(data.id);
  };
  worker.onerror = worker.onmessageerror = disable;
  pool[index] = slot;
  return slot;
}

export function createMotionRunner(motion: TankMotionEngine, tankName = 'default') {
  const engine = ++sequence;
  let pending: PendingJob | null = null;

  function cancel() {
    if (pending) {
      for (const slot of pool) slot.jobs.delete(pending.id);
    }
    pending = null;
  }

  function advance(
    state: MotionSimState,
    pointer: { x: number; y: number } | null,
    parallel: boolean,
    complete?: (result: StepResult) => void,
  ): boolean {
    const startTime = recording ? performance.now() : 0;
    try {
      if (
        pending &&
        (pending.state !== state ||
          pending.tick !== state.tick ||
          pending.residents.length !== state.fish.length ||
          pending.residents.some((f, i) => f !== state.fish[i]) ||
          pending.pellets.length !== state.food.length ||
          pending.pellets.some((p, i) => p !== state.food[i]))
      ) {
        cancel();
      }
      if (pending && !failed) {
        if (pending.remaining && performance.now() - pending.started < 1000) return false;
        if (pending.remaining) {
          disable();
        } else {
          const { preview, expired, batches, liveFood } = pending;
          state.tick = preview.tick;
          state.food.splice(0, state.food.length, ...liveFood);
          liveFood.forEach((p, i) => Object.assign(p, preview.food[i]));
          let i = 0;
          for (const batch of batches) {
            for (const { targetIndex, ...fields } of batch) {
              Object.assign(state.fish[i++], fields, { foodTarget: liveFood[targetIndex] ?? null });
            }
          }
          cancel();
          const result = motion.finish(state, expired);
          complete?.(result);
          if (recording) {
            recording.workerSteps++;
            recording.steps[tankName] = (recording.steps[tankName] || 0) + 1;
          }
          return true;
        }
      }
      cancel();
      if (parallel && workerEnabled && !failed && capacity > 0 && state.fish.length >= 2 && typeof Worker === 'function') {
        const pellets = state.food.slice();
        const copies = new Map(pellets.map((p) => [p, { ...p }]));
        const fish = state.fish.map((f) => ({
          ...f,
          foodTarget: f.foodTarget ? (copies.get(f.foodTarget) ?? null) : null,
        }));
        const preview: MotionSimState = { tick: state.tick + 1, fish, food: [...copies.values()] };
        const expired = motion.moveFood(preview);
        const survivors = new Set(preview.food);
        const job: PendingJob = (pending = {
          id: ++sequence,
          state,
          tick: state.tick,
          residents: state.fish.slice(),
          pellets,
          preview,
          liveFood: pellets.filter((p) => survivors.has(copies.get(p)!)),
          expired,
          batches: [],
          remaining: capacity,
          started: performance.now(),
        });
        try {
          for (let i = 0; i < capacity; i++) {
            const slot = slotAt(i);
            if (!slot.engines.has(engine)) {
              const speciesById = new Map();
              for (const [key, { speed, size, swim, large }] of motion.config.speciesById) {
                speciesById.set(key, { speed, size, swim, large });
              }
              slot.worker.postMessage({ engine, config: { ...motion.config, speciesById } });
              slot.engines.add(engine);
            }
            slot.jobs.set(job.id, (rows) => {
              job.batches[i] = rows;
              job.remaining--;
            });
            slot.worker.postMessage({
              engine,
              id: job.id,
              state: preview,
              pointer: pointer ? { x: pointer.x, y: pointer.y } : null,
              start: Math.floor((i * fish.length) / capacity),
              end: Math.floor(((i + 1) * fish.length) / capacity),
            });
          }
          return false;
        } catch {
          disable();
          cancel();
        }
      }
      const result = motion.step(state, pointer);
      complete?.(result);
      if (recording) {
        recording.syncSteps++;
        recording.steps[tankName] = (recording.steps[tankName] || 0) + 1;
      }
      return true;
    } finally {
      if (recording) recording.motionMs += performance.now() - startTime;
    }
  }

  return { advance, cancel };
}

export function recordFrame(timestamp: number) {
  if (!recording) return;
  if (recording.previous !== null) recording.frames.push(timestamp - recording.previous);
  recording.previous = timestamp;
}

export function recordDraw(fn: () => void) {
  if (!recording) {
    fn();
    return;
  }
  const start = performance.now();
  fn();
  recording.drawMs += performance.now() - start;
}

export async function measureRuntime(ms = 30000) {
  if (recording) throw new Error('A measurement is already running');
  const data: RecordingSample = (recording = {
    steps: {},
    frames: [],
    previous: null,
    drawMs: 0,
    motionMs: 0,
    workerSteps: 0,
    syncSteps: 0,
  });
  await new Promise((resolve) => setTimeout(resolve, ms));
  recording = null;
  const intervals = data.frames.sort((a, b) => a - b);
  const elapsed = intervals.reduce((a, b) => a + b, 0);
  return {
    stepsByTank: data.steps,
    fps: elapsed > 0 ? (intervals.length * 1000) / elapsed : 0,
    p95Ms: intervals[Math.ceil(intervals.length * 0.95) - 1] ?? 0,
    drawMs: data.drawMs,
    mainMotionMs: data.motionMs,
    workerSteps: data.workerSteps,
    syncSteps: data.syncSteps,
  };
}

export const MotionRuntime = {
  runner: createMotionRunner,
  frame: recordFrame,
  draw: recordDraw,
  measure: measureRuntime,
};

if (typeof window !== 'undefined') {
  (window as any).MotionRuntime = MotionRuntime;
}

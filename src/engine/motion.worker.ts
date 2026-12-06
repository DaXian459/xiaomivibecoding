import { createTankMotion, type MotionConfig, type MotionSimState } from './tankMotion';

const engines = new Map<number, ReturnType<typeof createTankMotion>>();

interface WorkerInitMessage {
  engine: number;
  config: MotionConfig;
}

interface WorkerSteerMessage {
  engine: number;
  id: number;
  state: MotionSimState;
  pointer: { x: number; y: number } | null;
  start: number;
  end: number;
}

self.onmessage = ({ data }: MessageEvent<WorkerInitMessage | WorkerSteerMessage>) => {
  if ('config' in data) {
    engines.set(data.engine, createTankMotion(data.config));
    return;
  }
  const motion = engines.get(data.engine);
  if (!motion) return;
  const rows = motion.steerBatch(data.state, data.pointer, data.start, data.end);
  self.postMessage({ id: data.id, rows });
};


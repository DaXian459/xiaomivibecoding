"use strict";
const MotionRuntime = (() => {
  const experiment = new URLSearchParams(location.search).get("motion") === "worker";
  const capacity = Math.min(2, (navigator.hardwareConcurrency || 1) - 1);
  const pool = [];
  let failed = false;
  let sequence = 0;
  let recording;
  function disable() {
    failed = true;
    for (const slot of pool) {
      slot.worker.terminate();
      slot.jobs.clear();
    }
    pool.length = 0;
  }

  function slotAt(index) {
    if (pool[index]) return pool[index];
    const worker = new Worker("motion-worker.js");
    const slot = { worker, engines: new Set(), jobs: new Map() };
    worker.onmessage = ({ data }) => {
      slot.jobs.get(data.id)?.(data.rows);
      slot.jobs.delete(data.id);
    };
    worker.onerror = worker.onmessageerror = disable;
    pool[index] = slot;
    return slot;
  }

  function runner(motion, tank) {
    const engine = ++sequence;
    let pending;
    function cancel() {
      if (pending) for (const slot of pool) slot.jobs.delete(pending.id);
      pending = null;
    }

    function advance(state, pointer, parallel, complete) {
      const startTime = recording && performance.now();
      try {
        if (pending && (pending.state !== state || pending.tick !== state.tick ||
            pending.residents.length !== state.fish.length || pending.residents.some((f,i) => f !== state.fish[i]) ||
            pending.pellets.length !== state.food.length || pending.pellets.some((p,i) => p !== state.food[i]))) cancel();
        if (pending && !failed) {
          if (pending.remaining && performance.now() - pending.started < 1000) return false;
          if (pending.remaining) disable();
          else {
            const { preview, expired, batches, liveFood } = pending;
            state.tick = preview.tick;
            state.food.splice(0, state.food.length, ...liveFood);
            liveFood.forEach((p,i) => Object.assign(p, preview.food[i]));
            let i = 0;
            for (const batch of batches) for (const { targetIndex, ...fields } of batch) {
              Object.assign(state.fish[i++], fields, { foodTarget: liveFood[targetIndex] ?? null });
            }
            cancel();
            const result = motion.finish(state, expired);
            complete?.(result);
            if (recording) {
              recording.workerSteps++;
              recording.steps[tank] = (recording.steps[tank] || 0) + 1;
            }
            return true;
          }
        }
        cancel();
        if (parallel && experiment && !failed && capacity > 0 && state.fish.length >= 2 && typeof Worker === "function") {
          const pellets = state.food.slice();
          const copies = new Map(pellets.map(p => [p, { ...p }]));
          const fish = state.fish.map(f => {
            const { id, species, growth, x, y, dx, dy, hunger, angle, speed, pace, stroke, goal, restUntil,
              breatheAt, sandPuff, surfaceRipple } = f;
            return { id, species, growth, x, y, dx, dy, hunger, angle, speed, pace, stroke, goal, restUntil,
              breatheAt, sandPuff, surfaceRipple, foodTarget: copies.get(f.foodTarget) };
          });
          const preview = { tick: state.tick + 1, fish, food: [...copies.values()] };
          const expired = motion.moveFood(preview);
          const survivors = new Set(preview.food);
          const job = pending = { id: ++sequence, state, tick: state.tick, residents: state.fish.slice(), pellets,
            preview, liveFood: pellets.filter(p => survivors.has(copies.get(p))), expired,
            batches: [], remaining: capacity, started: performance.now() };
          try {
            for (let i = 0; i < capacity; i++) {
              const slot = slotAt(i);
              if (!slot.engines.has(engine)) {
                const speciesById = new Map();
                for (const [key, { speed, size, swim, large }] of motion.config.speciesById)
                  speciesById.set(key, { speed, size, swim, large });
                slot.worker.postMessage({ engine, config: { ...motion.config, speciesById } });
                slot.engines.add(engine);
              }
              slot.jobs.set(job.id, rows => { job.batches[i] = rows; job.remaining--; });
              slot.worker.postMessage({ engine, id: job.id, state: preview, pointer: pointer && { x: pointer.x, y: pointer.y },
                start: Math.floor(i * fish.length / capacity), end: Math.floor((i + 1) * fish.length / capacity) });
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
          recording.steps[tank] = (recording.steps[tank] || 0) + 1;
        }
        return true;
      } finally {
        if (recording) recording.motionMs += performance.now() - startTime;
      }
    }
    return { advance, cancel };
  }

  function frame(timestamp) {
    if (!recording) return;
    if (recording.previous !== null) recording.frames.push(timestamp - recording.previous);
    recording.previous = timestamp;
  }
  function draw(fn) {
    if (!recording) return fn();
    const start = performance.now();
    fn();
    recording.drawMs += performance.now() - start;
  }
  async function measure(ms = 30000) {
    if (recording) throw Error("A measurement is already running");
    const data = recording = { steps: {}, frames: [], previous: null, drawMs: 0, motionMs: 0, workerSteps: 0, syncSteps: 0 };
    await new Promise(resolve => setTimeout(resolve, ms));
    recording = null;
    const intervals = data.frames.sort((a,b) => a-b);
    const elapsed = intervals.reduce((a,b) => a+b, 0);
    return { stepsByTank: data.steps, fps: intervals.length * 1000 / elapsed, p95Ms: intervals[Math.ceil(intervals.length * .95)-1],
      drawMs: data.drawMs, mainMotionMs: data.motionMs, workerSteps: data.workerSteps, syncSteps: data.syncSteps };
  }
  return { runner, frame, draw, measure };
})();

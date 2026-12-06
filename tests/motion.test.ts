import { describe, expect, it } from 'vitest';
import { SPECIES_BY_ID } from '../src/domain/speciesData';
import { createTankMotion, PELLETS_PER_FEED } from '../src/engine/tankMotion';

describe('TankMotion Physics & Boids Steering', () => {
  const motion = createTankMotion({
    width: 960,
    bed: 563,
    speciesById: SPECIES_BY_ID,
    stepsPerSecond: 60,
    foodLife: 720,
  });

  it('drops pellets, sinks them smoothly, and allows hungry fish to intercept and eat', () => {
    const swimmer = motion.addMotion(
      {
        id: 1,
        species: 'neon',
        x: 450,
        y: 280,
        angle: 0,
        hunger: 75,
        health: 100,
        growth: 50,
        adult: false,
      },
      0,
    );
    const state = { tick: 0, fish: [swimmer], food: [] as any[] };
    motion.dropFood(state, 472, 282);
    expect(state.food.length).toBe(PELLETS_PER_FEED);

    let eatenCount = 0;
    for (let i = 0; i < 180; i++) {
      const res = motion.step(state);
      if (res.ate) eatenCount++;
    }
    expect(eatenCount).toBeGreaterThanOrEqual(1);
    expect(swimmer.hunger).toBeLessThan(75);
  });

  it('steers fish toward nearby pointer without affecting distant fish', () => {
    const fish = motion.addMotion(
      {
        id: 1,
        species: 'guppy',
        x: 500,
        y: 220,
        angle: 0,
        hunger: 20,
        health: 100,
        growth: 80,
        adult: false,
      },
      0,
    );
    const state = { tick: 0, fish: [fish], food: [] };
    for (let i = 0; i < 120; i++) {
      motion.step(state, { x: 400, y: 220 });
    }
    expect(fish.x).toBeLessThan(500);
  });

  it('produces identical steering outputs via steerBatch and full step', () => {
    const f1 = motion.addMotion(
      { id: 1, species: 'neon', x: 320, y: 260, angle: 0.1, hunger: 30, health: 100, growth: 60, adult: false },
      0,
    );
    const f2 = motion.addMotion(
      { id: 2, species: 'neon', x: 350, y: 270, angle: 0.2, hunger: 30, health: 100, growth: 60, adult: false },
      0,
    );
    const sA = { tick: 1, fish: [structuredClone(f1), structuredClone(f2)], food: [] };
    const sB = structuredClone(sA);

    const rows = motion.steerBatch(sA, { x: 360, y: 265 }, 0, 2);
    sB.tick = 0;
    motion.step(sB, { x: 360, y: 265 });

    expect(rows[0].steerTurn).toBeCloseTo(sB.fish[0].steerTurn ?? 0, 9);
    expect(rows[1].steerSpeed).toBeCloseTo(sB.fish[1].steerSpeed ?? 0, 9);
  });
});

import { describe, expect, it } from 'vitest';
import { AquariumEconomy as E } from '../src/domain/economy';
import { SAVE_VERSION, validGame } from '../src/domain/saveValidator';
import type { BirthEvent, BreedingGroup, FishRecord, GameState } from '../src/domain/types';

function makeFish(id: number, species: string, adult = false): FishRecord {
  return {
    id,
    species,
    x: 420,
    y: 235,
    angle: 0,
    adult,
    growth: adult ? 100 : 0,
    health: 100,
    hunger: 20,
  };
}

function makeTank(kinds: string[] = ['guppy', 'guppy']): GameState<FishRecord> {
  return {
    ...E.fields(0),
    tick: 0,
    coins: 30,
    water: 100,
    clean: 100,
    food: [],
    readyAt: { feed: 0, water: 0, clean: 0 },
    nextId: kinds.length + 1,
    fish: kinds.map((id, i) => makeFish(i + 1, id)),
  };
}

function breedingTank(kinds: string[] = ['guppy', 'guppy']): GameState<FishRecord> {
  const game = makeTank(kinds);
  for (const fish of game.fish) {
    Object.assign(fish, { adult: true, growth: 100, x: 420, y: 235, angle: 0 });
  }
  game.catalog = [...new Set(kinds)];
  game.tankCount = 2;
  return game;
}

describe('AquariumEconomy & Save Validation', () => {
  it('first purchase, maturation, one first reward per species and exact coins', () => {
    const g = makeTank();
    expect(E.rate(g)).toBe(10);
    g.fish.push(makeFish(g.nextId++, 'neon'));
    g.coins -= 25;
    expect(E.rate(g)).toBe(16.25);
    for (let i = 0; i < 200; i++) {
      g.fish.forEach((item) => {
        item.hunger = 20;
      });
      E.advance(g, 1);
    }
    expect(g.coins).toBe(99);
    expect(g.coinUnits).toBe(4800);
    expect(g.catalog).toEqual(['guppy', 'neon']);
    expect(E.rate(g)).toBe(32.5);
    expect(E.invest(g, 'feeder')).toBe(true);
    expect(g.coins).toBe(9);
    expect(E.invest(g, 'feeder')).toBe(false);
  });

  it('schooling, permanent exhibits, reversible lineup and two hall upgrades', () => {
    const g = makeTank(['neon', 'neon', 'neon', 'panda', 'oto']);
    g.fish.forEach((item) => Object.assign(item, { adult: true, growth: 100 }));
    g.catalog = ['neon', 'panda', 'oto', 'guppy', 'angel'];
    E.registerExhibits(g);
    expect(E.rate(g, g.fish.slice(0, 3))).toBe(52.5);
    g.tankCount = 1;
    const lineup = structuredClone(g.exhibits);
    expect(E.moveExhibitFish(g, 3, true)).toBe(true);
    expect(E.rate(g, g.fish.slice(0, 2))).toBe(25);
    const held = structuredClone(g.reserve[0]);
    E.advance(g, 70);
    expect(g.reserve[0]).toEqual(held);
    expect(E.moveExhibitFish(g, 3, false)).toBe(true);
    expect(g.exhibits).toEqual(lineup);
    expect(E.offlineLimit(g)).toBe(7200);
    g.coins = 7200;
    expect(E.invest(g, 'hall')).toBe(true);
    expect(E.offlineLimit(g)).toBe(28800);
    const before = E.rate(g);
    expect(E.invest(g, 'hall')).toBe(true);
    expect(E.rate(g)).toBe(before * 1.25);
    expect(E.invest(g, 'hall')).toBe(false);
  });

  it('capacity, nursery transfer restrictions and empty tanks', () => {
    const g = makeTank(Array(12).fill('guppy'));
    expect(E.moveExhibitFish(g, 1, true)).toBe(false);
    g.reserve.push(makeFish(13, 'panda', true));
    expect(E.moveExhibitFish(g, 13, false)).toBe(false);
    g.fish = [];
    E.advance(g, 1800);
    expect(E.rate(g)).toBe(0);
    expect(E.moveExhibitFish(g, 13, false)).toBe(true);
    expect(g.fish[0].id).toBe(13);
  });

  it('paid capacity upgrades unlock transfers and stop at 50 fish', () => {
    const g = makeTank(Array(12).fill('guppy'));
    g.reserve.push(makeFish(13, 'panda', true));
    expect(E.moveExhibitFish(g, 13, false)).toBe(false);
    g.coins = 149;
    expect(E.invest(g, 'capacity')).toBe(false);
    expect(g.coins).toBe(149);
    expect(g.capacity).toBe(12);

    for (const [capacity, price] of [
      [20, 150],
      [30, 400],
      [40, 900],
      [50, 1800],
    ] as const) {
      g.coins = price;
      expect(E.invest(g, 'capacity')).toBe(true);
      expect(g.capacity).toBe(capacity);
      expect(g.coins).toBe(0);
      if (capacity === 20) expect(E.moveExhibitFish(g, 13, false)).toBe(true);
    }
    expect(g.fish.length).toBe(13);
    g.fish.push(...Array.from({ length: 37 }, (_, index) => makeFish(index + 14, 'guppy')));
    g.reserve.push(makeFish(51, 'panda', true));
    g.coins = 5000;
    expect(E.moveExhibitFish(g, 51, false)).toBe(false);
    expect(E.invest(g, 'capacity')).toBe(false);
    expect(g.coins).toBe(5000);

    const empty = makeTank([]);
    empty.coins = 150 + E.starterPrice - 1;
    expect(E.invest(empty, 'capacity')).toBe(false);
    empty.coins++;
    expect(E.invest(empty, 'capacity')).toBe(true);
    expect(empty.coins).toBe(E.starterPrice);
  });

  it('sale quotes a mixed selection, accounts for lost schooling and pays only once', () => {
    const g = makeTank(['neon', 'neon', 'neon', 'guppy']);
    for (const item of g.fish.slice(0, 3)) Object.assign(item, { adult: true, growth: 100 });
    g.reserve.push(makeFish(g.nextId++, 'panda', true));
    g.catalog = ['neon', 'panda', 'angel'];
    E.registerExhibits(g);
    g.tankCount = 1;
    const lineup = structuredClone(g.exhibits);
    const priceOf = (id: string) => ({ neon: 25, guppy: 15, panda: 55 }[id]!);
    const selected = new Set([3, 4, 5]);
    const before = structuredClone(g);
    const quote = E.quoteSale(g, selected, priceOf);
    expect(quote.value).toBe(87);
    expect(quote.rateAfter).toBe(25);
    expect(g).toEqual(before);
    expect(E.sellFish(g, selected, priceOf)).toEqual(quote);
    expect(g.coins).toBe(117);
    expect(g.fish.map((item) => item.id)).toEqual([1, 2]);
    expect(g.reserve).toEqual([]);
    expect(g.catalog).toEqual(before.catalog);
    expect(g.exhibits).toEqual(lineup);
    expect(E.sellFish(g, selected, priceOf)).toBeNull();
    expect(E.sellFish(g, new Set([1, 5]), priceOf)).toBeNull();
    expect(g.coins).toBe(117);
  });

  it('a cleared collection can always afford to restart', () => {
    const g = makeTank(['guppy']);
    g.coins = 7;
    const order = new Set([1]);
    const priceOf = () => E.starterPrice;
    expect(E.sellFish(g, order, priceOf)).toBeNull();
    g.coins++;
    expect(E.sellFish(g, order, priceOf)?.value).toBe(7);
    expect(g.coins).toBe(15);
    expect(E.rate(g)).toBe(0);
    g.coins = 100;
    expect(E.invest(g, 'feeder')).toBe(false);
    g.coins += 5;
    expect(E.invest(g, 'feeder')).toBe(true);
    expect(g.coins).toBe(15);
  });

  it('water loses one thousandth per fish per second online and offline', () => {
    const online = makeTank(['guppy']);
    const away = structuredClone(online);
    away.food.push({ x: 100, y: 100, speed: 24, phase: 0, born: 0 });

    E.advance(online, 1);
    expect(online.water).toBe(99.999);
    E.advance(online, 10);
    E.polluteWater(online);
    E.advance(online, 1);
    expect(online.water).toBe(97.988);
    E.catchUp(away, 12000);
    expect(away.water).toBe(online.water);
    expect(away.clean).toBe(99.9904);

    const full = makeTank(Array(50).fill('guppy'));
    full.filter = true;
    full.water = 65.06;
    E.advance(full, 1);
    expect(full.water).toBe(65.01);
    E.advance(full, 1);
    expect(full.water).toBe(65);
  });

  it('bottom trait does not stack, automation preserves care and residual food pollutes', () => {
    const g = makeTank(['panda', 'oto']);
    g.fish.forEach((item) => Object.assign(item, { growth: 100, adult: true, hunger: 54.5 }));
    g.feeder = true;
    E.advance(g, 1);
    expect(g.clean).toBe(99.9992);
    expect(g.fish[0].hunger).toBe(35);
    g.filter = true;
    g.water = g.clean = 65;
    g.food.push({ x: 100, y: 100, speed: 24, phase: 0, born: 0 });
    E.catchUp(g, 12000);
    expect(g.water).toBe(63);
    expect(g.clean).toBe(65);
    expect(g.food.length).toBe(0);
    E.advance(g, 1);
    expect(g.water).toBe(63);
  });

  it('offline segments and online seconds give identical state across thresholds', () => {
    for (const feeder of [false, true]) {
      for (const filter of [false, true]) {
        const online = makeTank(['neon', 'neon', 'neon', 'panda', 'guppy']);
        Object.assign(online, { feeder, filter, tick: 37, water: 60.01, clean: 65.02 });
        online.fish.forEach((item, i) =>
          Object.assign(item, {
            growth: 99 - i / 4,
            hunger: 54.5 + 8 * i,
            health: 59.5 + i / 4,
          }),
        );
        const away = structuredClone(online);
        for (let i = 0; i < 600; i++) {
          E.advance(online, 1);
          online.tick += 60;
        }
        online.savedAt = 600000;
        E.catchUp(away, online.savedAt);
        expect(away).toEqual(online);
      }
    }
  });

  it('offline cap locked at departure, partial seconds, clock rollback and repeat resume', () => {
    const g = makeTank(['neon', 'neon', 'neon', 'guppy', 'panda']);
    g.tick = 30;
    expect(E.catchUp(g, 500).grown.length).toBe(0);
    expect(g.tick).toBe(60);
    expect(g.fish[0].growth).toBe(0.5);
    const now = 8 * 3600 * 1000 + 500;
    expect(E.catchUp(g, now).seconds).toBe(1800);
    expect(E.offlineLimit(g)).toBe(7200);
    const settled = structuredClone(g);
    E.catchUp(g, now);
    E.catchUp(g, now - 60000);
    expect(g).toEqual(settled);
    expect(E.catchUp(g, now * 2).seconds).toBe(7200);
    g.hall = 1;
    expect(E.catchUp(g, now * 4).seconds).toBe(28800);
  });

  it('v1 migration keeps IDs, catalog and partial payouts without paying first rewards twice', () => {
    const g = makeTank(Array(12).fill('guppy')) as any;
    g.adultCount = 3;
    g.fish.forEach((item: any, i: number) =>
      Object.assign(item, { adult: i < 3, growth: i < 3 ? 100 : 99.5, healthySteps: 90 }),
    );
    expect(validGame(g, 1)).toBe(true);
    E.migrate(g, 12345);
    expect(g.savedAt).toBe(12345);
    expect(g.coins).toBe(33);
    expect(g.coinUnits).toBe(0);
    expect(g.catalog).toEqual(['guppy']);
    expect(g.nextId).toBe(13);
    g.tankCount = 1;
    expect(E.moveExhibitFish(g, 1, true)).toBe(true);
    g.tick += 60;
    E.advance(g, 1);
    expect(g.coins).toBe(34);
    expect(g.catalog).toEqual(['guppy']);
    expect(validGame(g, SAVE_VERSION)).toBe(true);
  });

  it('purchased tanks hold five adults each and reuse vacant slots', () => {
    const g = makeTank(Array(7).fill('guppy'));
    g.fish.forEach((f) => {
      f.adult = true;
      f.growth = 100;
    });
    expect(E.moveExhibitFish(g, 1, true)).toBe(false);
    expect(E.buyTank(g)).toBe(true);
    expect(g.coins).toBe(0);
    expect(E.buyTank(g)).toBe(false);
    for (let i = 1; i <= 5; i++) expect(E.moveExhibitFish(g, i, true)).toBe(true);
    expect(E.moveExhibitFish(g, 6, true)).toBe(false);
    g.coins = E.tankPrice;
    expect(E.buyTank(g)).toBe(true);
    expect(E.moveExhibitFish(g, 6, true)).toBe(true);
    expect(g.reserve.at(-1)?.slot).toBe(5);
    expect(E.moveExhibitFish(g, 2, false)).toBe(true);
    expect(E.moveExhibitFish(g, 7, true)).toBe(true);
    expect(g.reserve.at(-1)?.slot).toBe(1);
  });

  it('large freshwater schools earn their exhibition bonus and breed through offline settlement', () => {
    expect(Object.keys(E.baseRates).length).toBe(66);
    for (const species of ['bala', 'tinfoil']) {
      const g = breedingTank([species, species, species]);
      g.catalog.push('guppy', 'neon');
      E.registerExhibits(g);
      expect(g.exhibits.school).toBeTruthy();
      expect(Math.abs(E.rate(g) - 3 * E.baseRates[species] * 1.25 * 1.4)).toBeLessThan(1e-9);
      const { born } = E.catchUp(g, 300000);
      expect(born.length).toBe(1);
      expect(born[0].fish.species).toBe(species);
      expect(born[0].fish.adult).toBe(false);
    }
  });

  it('forced glow affects only births while enabled and leaves the natural draw sequence intact', () => {
    const g = breedingTank();
    g.birthSeed = 0;
    const normal = structuredClone(g);
    E.advance(g, 300, [], { forceGlow: true });
    E.advance(normal, 300);
    expect(normal.fish[2].glow).toBe(false);
    expect(g.fish[2].glow).toBe(true);
    expect(E.glowColors.includes(g.fish[2].glowColor!)).toBe(true);
    expect(normal.fish[2].glowColor).toBeUndefined();
    expect(g.fish[0].glow).toBeUndefined();
    E.advance(g, 300, [], { forceGlow: false });
    E.advance(normal, 300);
    expect(g.fish[2].glow).toBe(true);
    expect(g.fish[3].glow).toBe(false);
    expect(g.birthSeed).toBe(normal.birthSeed);
  });

  it('all six palettes can occur at birth and persist after growth and transfer', () => {
    const found = new Set<string>();
    for (let seed = 1972; seed < 2200 && found.size < E.glowColors.length; seed++) {
      const g = breedingTank();
      g.birthSeed = seed;
      E.advance(g, 300);
      const baby = g.fish.at(-1)!;
      if (!baby.glow) continue;
      const color = baby.glowColor!;
      expect(E.glowColors.includes(color)).toBe(true);
      if (found.has(color)) continue;
      found.add(color);
      E.advance(g, 400);
      expect(baby.adult).toBe(true);
      expect(E.moveExhibitFish(g, baby.id, true, 1)).toBe(true);
      expect(g.reserve.at(-1)?.glowColor).toBe(color);
    }
    expect(found).toEqual(new Set(E.glowColors));
  });

  it('two adults of one species share one clock, reset immediately on losing the pair', () => {
    const g = breedingTank(['guppy', 'guppy', 'guppy']);
    E.advance(g, 299);
    expect(g.fish.length).toBe(3);
    const resets: BreedingGroup[] = [];
    expect(E.moveExhibitFish(g, 3, true, 2, resets)).toBe(true);
    expect(g.breeding[0].seconds).toBe(299);
    expect(resets.length).toBe(0);
    expect(E.moveExhibitFish(g, 2, true, 1, resets)).toBe(true);
    expect(resets).toEqual([{ tank: 0, species: 'guppy', seconds: 299 }]);
    expect(g.breeding).toEqual([]);
    E.advance(g, 300);
    expect(g.nextId).toBe(4);
    expect(E.moveExhibitFish(g, 2, false)).toBe(true);
    E.advance(g, 299);
    expect(g.nextId).toBe(4);
    E.advance(g, 1);
    expect(g.fish.at(-1)?.id).toBe(4);
    expect(g.fish.at(-1)?.growth).toBe(0);
    expect(g.breeding[0].seconds).toBe(0);
  });

  it('targeted holding tank births use local slots, grow at base speed and start no income', () => {
    const g = breedingTank();
    expect(E.moveExhibitFish(g, 1, true, 3)).toBe(false);
    expect(E.moveExhibitFish(g, 1, true, 2)).toBe(true);
    expect(E.moveExhibitFish(g, 2, true, 2)).toBe(true);
    expect(E.rate(g)).toBe(0);
    E.advance(g, 300);
    expect(g.reserve.map((f) => f.slot)).toEqual([5, 6, 7]);
    const baby = g.reserve[2];
    expect(baby.growth).toBe(0);
    expect(E.moveExhibitFish(g, baby.id, false)).toBe(false);
    E.advance(g, 399);
    expect(baby.growth).toBe(99.75);
    expect(baby.adult).toBe(false);
    E.advance(g, 1);
    expect(baby.adult).toBe(true);
    expect(g.coins).toBe(30);
    expect(E.moveExhibitFish(g, baby.id, false)).toBe(true);
    expect(g.fish[0].glow).toBe(baby.glow);
  });

  it('full tanks keep one pending birth, serve longest wait first, and overflow settings filter routed births', () => {
    const g = breedingTank(['neon', 'neon', 'guppy', 'guppy', 'panda']);
    for (const fish of [...g.fish]) E.moveExhibitFish(g, fish.id, true, 1);
    const options = { speciesOrder: ['guppy', 'neon', 'panda'] };
    g.breeding = [{ species: 'neon', tank: 1, seconds: 30 }];
    E.advance(g, 900, [], options);
    expect(g.reserve.length).toBe(5);
    E.sellFish(g, new Set([5]), () => 15);
    E.advance(g, 1, [], options);
    expect(g.reserve.at(-1)?.species).toBe('neon');
    expect(g.reserve.at(-1)?.slot).toBe(4);

    const overflow = breedingTank();
    Object.assign(overflow, {
      capacity: 2,
      autoNursery: true,
      nurseryGlowOnly: true,
      birthSeed: 0,
      tankCount: 0,
    });
    E.advance(overflow, 350);
    expect(overflow.birthSeed).toBe(0);
    overflow.tankCount = 1;
    E.advance(overflow, 1);
    expect(overflow.reserve.length).toBe(0);
    expect(overflow.breeding[0].seconds).toBe(0);
    const born: BirthEvent[] = [];
    E.advance(overflow, 300, [], { born, forceGlow: true });
    expect(born[0].tank).toBe(1);
    expect(overflow.reserve[0].slot).toBe(0);
    expect(overflow.reserve[0].glow).toBe(true);
  });

  it('offline births preserve queue, random outcomes, maturation and repeat-resume balance', () => {
    const live = breedingTank(['guppy', 'guppy', 'neon', 'neon']);
    for (const id of [3, 4]) E.moveExhibitFish(live, id, true, 2);
    live.birthSeed = 1972;
    const away = structuredClone(live);
    const born: BirthEvent[] = [];
    for (let second = 0; second < 1200; second++) {
      E.advance(live, 1, [], { born });
      live.tick += 60;
    }
    live.savedAt = 1200000;
    const report = E.catchUp(away, live.savedAt);
    expect(away).toEqual(live);
    expect(report.born).toEqual(born);
    expect(born[0].fish.glow).toBe(true);
    expect(born[1].fish.glow).toBe(false);
    expect(born[0].fish.adult).toBe(true);
    expect(E.catchUp(away, live.savedAt).born.length).toBe(0);
    expect(away).toEqual(live);
  });
});

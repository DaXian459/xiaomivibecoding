const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../economy.js');

function fish(id, species, adult = false) {
  return { id, species, adult, growth: adult ? 100 : 0, health: 100, hunger: 20 };
}

function tank(kinds = ['guppy', 'guppy']) {
  return { ...E.fields(0), tick: 0, coins: 30, water: 100, clean: 100, food: [],
    nextId: kinds.length + 1, fish: kinds.map((id, i) => fish(i + 1, id)) };
}

test('first purchase, maturation, one first reward per species and exact coins', () => {
  const g = tank();
  assert.equal(E.rate(g), 10);
  g.fish.push(fish(g.nextId++, 'neon'));
  g.coins -= 25;
  assert.equal(E.rate(g), 16.25);
  for (let i = 0; i < 200; i++) {
    g.fish.forEach(item => { item.hunger = 20; });
    E.advance(g, 1);
  }
  assert.equal(g.coins, 99);
  assert.equal(g.coinUnits, 4800);
  assert.deepEqual(g.catalog, ['guppy', 'neon']);
  assert.equal(E.rate(g), 32.5);
  assert.ok(E.invest(g, 'feeder'));
  assert.equal(g.coins, 9);
  assert.equal(E.invest(g, 'feeder'), false);
});

test('schooling, permanent exhibits, reversible lineup and two hall upgrades', () => {
  const g = tank(['neon', 'neon', 'neon', 'panda', 'oto']);
  g.fish.forEach(item => Object.assign(item, { adult: true, growth: 100 }));
  g.catalog = ['neon', 'panda', 'oto', 'guppy', 'angel'];
  E.registerExhibits(g);
  assert.equal(E.rate(g, g.fish.slice(0, 3)), 52.5);
  g.tankCount = 1;
  const lineup = structuredClone(g.exhibits);
  assert.ok(E.moveExhibitFish(g, 3, true));
  assert.equal(E.rate(g, g.fish.slice(0, 2)), 25);
  const held = structuredClone(g.reserve[0]);
  E.advance(g, 70);
  assert.deepEqual(g.reserve[0], held);
  assert.ok(E.moveExhibitFish(g, 3, false));
  assert.deepEqual(g.exhibits, lineup);
  assert.equal(E.offlineLimit(g), 7200);
  g.coins = 7200;
  assert.ok(E.invest(g, 'hall'));
  assert.equal(E.offlineLimit(g), 28800);
  const before = E.rate(g);
  assert.ok(E.invest(g, 'hall'));
  assert.equal(E.rate(g), before * 1.25);
  assert.equal(E.invest(g, 'hall'), false);
});

test('capacity, nursery transfer restrictions and empty tanks', () => {
  const g = tank(Array(12).fill('guppy'));
  assert.equal(E.moveExhibitFish(g, 1, true), false);
  g.reserve.push(fish(13, 'panda', true));
  assert.equal(E.moveExhibitFish(g, 13, false), false);
  g.fish = [];
  E.advance(g, 1800);
  assert.equal(E.rate(g), 0);
  assert.ok(E.moveExhibitFish(g, 13, false));
  assert.equal(g.fish[0].id, 13);
});

test('paid capacity upgrades unlock transfers and stop at 50 fish', () => {
  const g = tank(Array(12).fill('guppy'));
  g.reserve.push(fish(13, 'panda', true));
  assert.equal(E.moveExhibitFish(g, 13, false), false);
  g.coins = 149;
  assert.equal(E.invest(g, 'capacity'), false);
  assert.equal(g.coins, 149);
  assert.equal(g.capacity, 12);

  for (const [capacity, price] of [[20, 150], [30, 400], [40, 900], [50, 1800]]) {
    g.coins = price;
    assert.ok(E.invest(g, 'capacity'));
    assert.equal(g.capacity, capacity);
    assert.equal(g.coins, 0);
    if (capacity === 20) assert.ok(E.moveExhibitFish(g, 13, false));
  }
  assert.equal(g.fish.length, 13);
  g.fish.push(...Array.from({ length: 37 }, (_, index) => fish(index + 14, 'guppy')));
  g.reserve.push(fish(51, 'panda', true));
  g.coins = 5000;
  assert.equal(E.moveExhibitFish(g, 51, false), false);
  assert.equal(E.invest(g, 'capacity'), false);
  assert.equal(g.coins, 5000);

  const empty = tank([]);
  empty.coins = 150 + E.starterPrice - 1;
  assert.equal(E.invest(empty, 'capacity'), false);
  empty.coins++;
  assert.ok(E.invest(empty, 'capacity'));
  assert.equal(empty.coins, E.starterPrice);
});

test('sale quotes a mixed selection, accounts for lost schooling and pays only once', () => {
  const g = tank(['neon', 'neon', 'neon', 'guppy']);
  for (const item of g.fish.slice(0, 3)) Object.assign(item, { adult: true, growth: 100 });
  g.reserve.push(fish(g.nextId++, 'panda', true));
  g.catalog = ['neon', 'panda', 'angel'];
  E.registerExhibits(g);
  g.tankCount = 1;
  const lineup = structuredClone(g.exhibits);
  const priceOf = id => ({ neon: 25, guppy: 15, panda: 55 })[id];
  const selected = new Set([3, 4, 5]);
  const before = structuredClone(g);
  const quote = E.quoteSale(g, selected, priceOf);
  assert.equal(quote.value, 87);
  assert.equal(quote.rateAfter, 25);
  assert.deepEqual(g, before);
  assert.deepEqual(E.sellFish(g, selected, priceOf), quote);
  assert.equal(g.coins, 117);
  assert.deepEqual(g.fish.map(item => item.id), [1, 2]);
  assert.deepEqual(g.reserve, []);
  assert.deepEqual(g.catalog, before.catalog);
  assert.deepEqual(g.exhibits, lineup);
  assert.equal(E.sellFish(g, selected, priceOf), null);
  assert.equal(E.sellFish(g, new Set([1, 5]), priceOf), null);
  assert.equal(g.coins, 117);
});

test('a cleared collection can always afford to restart', () => {
  const g = tank(['guppy']);
  g.coins = 7;
  const order = new Set([1]);
  const priceOf = () => E.starterPrice;
  assert.equal(E.sellFish(g, order, priceOf), null);
  g.coins++;
  assert.equal(E.sellFish(g, order, priceOf).value, 7);
  assert.equal(g.coins, 15);
  assert.equal(E.rate(g), 0);
  g.coins = 100;
  assert.equal(E.invest(g, 'feeder'), false);
  g.coins += 5;
  assert.ok(E.invest(g, 'feeder'));
  assert.equal(g.coins, 15);
});

test('water loses one thousandth per fish per second online and offline', () => {
  const online = tank(['guppy']);
  const away = structuredClone(online);
  away.food.push({ born: 0 });

  E.advance(online, 1);
  assert.equal(online.water, 99.999);
  E.advance(online, 10);
  E.polluteWater(online);
  E.advance(online, 1);
  assert.equal(online.water, 97.988);
  E.catchUp(away, 12000);
  assert.equal(away.water, online.water);
  assert.equal(away.clean, 99.9904);

  const full = tank(Array(50).fill('guppy'));
  full.filter = true;
  full.water = 65.06;
  E.advance(full, 1);
  assert.equal(full.water, 65.01);
  E.advance(full, 1);
  assert.equal(full.water, 65);
});

test('bottom trait does not stack, automation preserves care and residual food pollutes', () => {
  const g = tank(['panda', 'oto']);
  g.fish.forEach(item => Object.assign(item, { growth: 100, adult: true, hunger: 54.5 }));
  g.feeder = true;
  E.advance(g, 1);
  assert.equal(g.clean, 99.9992);
  assert.equal(g.fish[0].hunger, 35);
  g.filter = true;
  g.water = g.clean = 65;
  g.food.push({ born: 0 });
  E.catchUp(g, 12000);
  assert.equal(g.water, 63);
  assert.equal(g.clean, 65);
  assert.equal(g.food.length, 0);
  E.advance(g, 1);
  assert.equal(g.water, 63);
});

test('offline segments and online seconds give identical state across thresholds', () => {
  for (const feeder of [false, true]) for (const filter of [false, true]) {
    const online = tank(['neon', 'neon', 'neon', 'panda', 'guppy']);
    Object.assign(online, { feeder, filter, tick: 37, water: 60.01, clean: 65.02 });
    online.fish.forEach((item, i) => Object.assign(item,
      { growth: 99 - i / 4, hunger: 54.5 + 8 * i, health: 59.5 + i / 4 }));
    const away = structuredClone(online);
    for (let i = 0; i < 600; i++) {
      E.advance(online, 1);
      online.tick += 60;
    }
    online.savedAt = 600000;
    E.catchUp(away, online.savedAt);
    assert.deepEqual(away, online);
  }
});

test('offline cap locked at departure, partial seconds, clock rollback and repeat resume', () => {
  const g = tank(['neon', 'neon', 'neon', 'guppy', 'panda']);
  g.tick = 30;
  assert.equal(E.catchUp(g, 500).grown.length, 0);
  assert.equal(g.tick, 60);
  assert.equal(g.fish[0].growth, 0.5);
  const now = 8 * 3600 * 1000 + 500;
  assert.equal(E.catchUp(g, now).seconds, 1800);
  assert.equal(E.offlineLimit(g), 7200);
  const settled = structuredClone(g);
  E.catchUp(g, now);
  E.catchUp(g, now - 60000);
  assert.deepEqual(g, settled);
  assert.equal(E.catchUp(g, now * 2).seconds, 7200);
  g.hall = 1;
  assert.equal(E.catchUp(g, now * 4).seconds, 28800);
});

test('v1 migration keeps IDs, catalog and partial payouts without paying first rewards twice', () => {
  const g = tank(Array(12).fill('guppy'));
  g.adultCount = 3;
  g.fish.forEach((item, i) => Object.assign(item, { adult: i < 3, growth: i < 3 ? 100 : 99.5, healthySteps: 90 }));
  E.migrate(g, 12345);
  assert.equal(g.savedAt, 12345);
  assert.equal(g.coins, 33);
  assert.equal(g.coinUnits, 0);
  assert.deepEqual(g.catalog, ['guppy']);
  assert.equal(g.nextId, 13);
  g.tankCount = 1;
  assert.ok(E.moveExhibitFish(g, 1, true));
  E.advance(g, 1);
  assert.equal(g.coins, 34); // 65 coins/minute for this second, with no new species reward.
  assert.deepEqual(g.catalog, ['guppy']);
});

test('purchased tanks hold five adults each and reuse vacant slots', () => {
  const g = tank(Array(7).fill('guppy'));
  g.fish.forEach(f => { f.adult = true; });
  assert.equal(E.moveExhibitFish(g, 1, true), false);
  assert.ok(E.buyTank(g));
  assert.equal(g.coins, 0);
  assert.equal(E.buyTank(g), false);
  for (let i = 1; i <= 5; i++) assert.ok(E.moveExhibitFish(g, i, true));
  assert.equal(E.moveExhibitFish(g, 6, true), false);
  g.coins = E.tankPrice;
  assert.ok(E.buyTank(g));
  assert.ok(E.moveExhibitFish(g, 6, true));
  assert.equal(g.reserve.at(-1).slot, 5);
  assert.ok(E.moveExhibitFish(g, 2, false));
  assert.ok(E.moveExhibitFish(g, 7, true));
  assert.equal(g.reserve.at(-1).slot, 1);
});

function breedingTank(kinds = ['guppy', 'guppy']) {
  const game = tank(kinds);
  for (const fish of game.fish) Object.assign(fish, { adult: true, growth: 100, x: 420, y: 235, angle: 0 });
  game.catalog = [...new Set(kinds)];
  game.tankCount = 2;
  return game;
}

test('large freshwater schools earn their exhibition bonus and breed through offline settlement', () => {
  assert.equal(Object.keys(E.baseRates).length, 66);
  for (const species of ['bala', 'tinfoil']) {
    const g = breedingTank([species, species, species]);
    g.catalog.push('guppy', 'neon');
    E.registerExhibits(g);
    assert.ok(g.exhibits.school);
    assert.ok(Math.abs(E.rate(g) - 3 * E.baseRates[species] * 1.25 * 1.4) < 1e-9);
    const { born } = E.catchUp(g, 300000);
    assert.equal(born.length, 1);
    assert.equal(born[0].fish.species, species);
    assert.equal(born[0].fish.adult, false);
  }
});

test('forced glow affects only births while enabled and leaves the natural draw sequence intact', () => {
  const g = breedingTank();
  g.birthSeed = 0;
  const normal = structuredClone(g);
  E.advance(g, 300, [], { forceGlow: true });
  E.advance(normal, 300);
  assert.equal(normal.fish[2].glow, false);
  assert.equal(g.fish[2].glow, true);
  assert.ok(E.glowColors.includes(g.fish[2].glowColor));
  assert.equal(normal.fish[2].glowColor, undefined);
  assert.equal(g.fish[0].glow, undefined);
  E.advance(g, 300, [], { forceGlow: false });
  E.advance(normal, 300);
  assert.equal(g.fish[2].glow, true);
  assert.equal(g.fish[3].glow, false);
  assert.equal(g.birthSeed, normal.birthSeed);
});

test('all six palettes can occur at birth and persist after growth and transfer', () => {
  const found = new Set();
  for (let seed = 1972; seed < 2200 && found.size < E.glowColors.length; seed++) {
    const g = breedingTank();
    g.birthSeed = seed;
    E.advance(g, 300);
    const baby = g.fish.at(-1);
    if (!baby.glow) continue;
    const color = baby.glowColor;
    assert.ok(E.glowColors.includes(color));
    if (found.has(color)) continue;
    found.add(color);
    E.advance(g, 400);
    assert.ok(baby.adult);
    assert.ok(E.moveExhibitFish(g, baby.id, true, 1));
    assert.equal(g.reserve.at(-1).glowColor, color);
  }
  assert.deepEqual(found, new Set(E.glowColors));
});

test('two adults of one species share one clock, reset immediately on losing the pair', () => {
  const g = breedingTank(['guppy', 'guppy', 'guppy']);
  E.advance(g, 299);
  assert.equal(g.fish.length, 3);
  const resets = [];
  assert.ok(E.moveExhibitFish(g, 3, true, 2, resets));
  assert.equal(g.breeding[0].seconds, 299);
  assert.equal(resets.length, 0);
  assert.ok(E.moveExhibitFish(g, 2, true, 1, resets));
  assert.deepEqual(resets, [{ tank: 0, species: 'guppy', seconds: 299 }]);
  assert.deepEqual(g.breeding, []);
  E.advance(g, 300);
  assert.equal(g.nextId, 4);
  assert.ok(E.moveExhibitFish(g, 2, false));
  E.advance(g, 299);
  assert.equal(g.nextId, 4);
  E.advance(g, 1);
  assert.equal(g.fish.at(-1).id, 4);
  assert.equal(g.fish.at(-1).growth, 0);
  assert.equal(g.breeding[0].seconds, 0);
});

test('targeted holding tank births use local slots, grow at base speed and start no income', () => {
  const g = breedingTank();
  assert.equal(E.moveExhibitFish(g, 1, true, 3), false);
  assert.ok(E.moveExhibitFish(g, 1, true, 2));
  assert.ok(E.moveExhibitFish(g, 2, true, 2));
  assert.equal(E.rate(g), 0);
  E.advance(g, 300);
  assert.deepEqual(g.reserve.map(f => f.slot), [5, 6, 7]);
  const baby = g.reserve[2];
  assert.equal(baby.growth, 0);
  assert.equal(E.moveExhibitFish(g, baby.id, false), false);
  E.advance(g, 399);
  assert.equal(baby.growth, 99.75);
  assert.equal(baby.adult, false);
  E.advance(g, 1);
  assert.equal(baby.adult, true);
  assert.equal(g.coins, 30);
  assert.ok(E.moveExhibitFish(g, baby.id, false));
  assert.equal(g.fish[0].glow, baby.glow);
});

test('a juvenile starts counting on the second after maturation', () => {
  const g = breedingTank();
  Object.assign(g.fish[1], { growth: 99.5, adult: false });
  E.advance(g, 300);
  assert.equal(g.fish.length, 2);
  assert.equal(g.breeding[0].seconds, 299);
  E.advance(g, 1);
  assert.equal(g.fish.length, 3);
});

test('full tanks keep one pending birth, serve longest wait first, and discard it on sale', () => {
  const g = breedingTank(['neon', 'neon', 'guppy', 'guppy', 'panda']);
  for (const fish of [...g.fish]) E.moveExhibitFish(g, fish.id, true, 1);
  const options = { speciesOrder: ['guppy', 'neon', 'panda'] };
  g.breeding = [{ species: 'neon', tank: 1, seconds: 30 }];
  E.advance(g, 900, [], options);
  assert.equal(g.reserve.length, 5);
  E.sellFish(g, new Set([5]), () => 15);
  E.advance(g, 1, [], options);
  assert.equal(g.reserve.at(-1).species, 'neon');
  assert.equal(g.reserve.at(-1).slot, 4);
  // Removing a guppy parent cancels its waiting birth before the vacancy can be used.
  const resets = [];
  E.sellFish(g, new Set([3]), () => 15, resets);
  assert.deepEqual(resets.map(group => group.species), ['guppy']);
  E.advance(g, 1);
  assert.equal(g.reserve.length, 4);
  assert.equal(g.breeding[0].seconds, 1);

  const tie = breedingTank(['neon', 'neon', 'guppy', 'guppy', 'panda']);
  for (const fish of [...tie.fish]) E.moveExhibitFish(tie, fish.id, true, 1);
  E.advance(tie, 300, [], options);
  assert.ok(E.moveExhibitFish(tie, 5, false));
  E.advance(tie, 1, [], options);
  assert.equal(tie.reserve.at(-1).species, 'guppy');
});

test('overflow settings only filter routed births and preserve blocked rolls', () => {
  const g = breedingTank();
  Object.assign(g, { capacity: 2, autoNursery: true, nurseryGlowOnly: true, birthSeed: 0, tankCount: 0 });
  E.advance(g, 350);
  assert.equal(g.birthSeed, 0);
  g.tankCount = 1;
  E.advance(g, 1);
  assert.equal(g.reserve.length, 0);
  assert.equal(g.breeding[0].seconds, 0);
  const born = [];
  E.advance(g, 300, [], { born, forceGlow: true });
  assert.equal(born[0].tank, 1);
  assert.equal(g.reserve[0].slot, 0);
  assert.equal(g.reserve[0].glow, true);
  g.capacity = 3;
  g.birthSeed = 0;
  E.advance(g, 300);
  assert.equal(g.fish.length, 3);
  assert.equal(g.fish[2].glow, false);
});

test('offline births preserve queue, random outcomes, maturation and repeat-resume balance', () => {
  const live = breedingTank(['guppy', 'guppy', 'neon', 'neon']);
  for (const id of [3, 4]) E.moveExhibitFish(live, id, true, 2);
  live.birthSeed = 1972; // First draw is below 10%, next draw is above.
  const away = structuredClone(live);
  const born = [];
  for (let second = 0; second < 1200; second++) {
    E.advance(live, 1, [], { born });
    live.tick += 60;
  }
  live.savedAt = 1200000;
  const report = E.catchUp(away, live.savedAt);
  assert.deepEqual(away, live);
  assert.deepEqual(report.born, born);
  assert.equal(born[0].fish.glow, true);
  assert.equal(born[1].fish.glow, false);
  assert.equal(born[0].fish.adult, true);
  assert.equal(E.catchUp(away, live.savedAt).born.length, 0);
  assert.deepEqual(away, live);
});

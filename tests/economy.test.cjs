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

test('sale quotes a mixed selection, accounts for lost schooling and pays only once', () => {
  const g = tank(['neon', 'neon', 'neon', 'guppy']);
  for (const item of g.fish.slice(0, 3)) Object.assign(item, { adult: true, growth: 100 });
  g.reserve.push(fish(g.nextId++, 'panda', true));
  g.catalog = ['neon', 'panda', 'angel'];
  E.registerExhibits(g);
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

test('bottom trait does not stack, automation preserves care and residual food pollutes', () => {
  const g = tank(['panda', 'oto']);
  g.fish.forEach(item => Object.assign(item, { growth: 100, adult: true, hunger: 54.5 }));
  g.feeder = true;
  E.advance(g, 1);
  assert.equal(g.clean, 99.96);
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

test('v1 migration keeps legacy unlocks, IDs and partial payouts without paying first rewards twice', () => {
  const g = tank(Array(12).fill('guppy'));
  g.adultCount = 3;
  g.fish.forEach((item, i) => Object.assign(item, { adult: i < 3, growth: i < 3 ? 100 : 99.5, healthySteps: 90 }));
  E.migrate(g, 12345);
  assert.equal(g.savedAt, 12345);
  assert.equal(g.coins, 33);
  assert.equal(g.coinUnits, 0);
  assert.deepEqual(g.catalog, ['guppy']);
  assert.equal(g.nextId, 13);
  assert.equal(E.unlocked(g, 3), true);
  assert.equal(E.unlocked(g, 4), false);
  assert.ok(E.moveExhibitFish(g, 1, true));
  E.advance(g, 1);
  assert.equal(g.coins, 34); // 65 coins/minute for this second, with no new species reward.
  assert.deepEqual(g.catalog, ['guppy']);
  g.catalog.push('panda', 'oto', 'neon');
  assert.equal(E.unlocked(g, 4), true);
});

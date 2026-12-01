'use strict';

// A coin has 28,800 units so both the exhibition rates and v1 partial payouts are exact.
const AquariumEconomy = (() => {
  const unitsPerCoin = 28800;
  const capacity = 12;
  const starterPrice = 15;
  const stepsPerSecond = 60;
  const foodLife = 720;
  const baseRates = { guppy: 8, neon: 10, zebra: 10, rasbora: 10, cherry: 12, rummy: 12,
    skirt: 12, panda: 14, angel: 16, oto: 14, gourami: 16, betta: 16, discus: 22 };
  const schoolSpecies = ['neon', 'zebra', 'rasbora', 'rummy'];
  const bottomSpecies = ['panda', 'oto'];

  function fields(now) {
    return { reserve: [], nextId: 3, coinUnits: 0, catalog: [], legacyTier: 0,
      exhibits: { school: null, bottom: null }, feeder: false, filter: false, hall: 0, savedAt: now };
  }

  function credit(game, units) {
    const balance = game.coinUnits + units;
    game.coins += Math.floor(balance / unitsPerCoin);
    game.coinUnits = balance % unitsPerCoin;
  }

  function matureCounts(fish) {
    const counts = {};
    for (const item of fish) {
      if (item.adult) counts[item.species] = (counts[item.species] || 0) + 1;
    }
    return counts;
  }

  function goodCare(game, fish) {
    return fish.health >= 60 && fish.hunger < 60 && game.water >= 60 && game.clean >= 60;
  }

  function schooling(species, counts) {
    return schoolSpecies.includes(species) && counts[species] >= 3;
  }

  function rate(game, fish = game.fish, counts = matureCounts(fish)) {
    let total = 0;
    for (const item of fish) {
      let amount = baseRates[item.species] * (item.adult ? 1 : 0.5);
      if (goodCare(game, item)) amount *= 1.25;
      if (item.adult && schooling(item.species, counts)) amount *= 1.4;
      total += amount;
    }
    return total * (game.hall === 2 ? 1.25 : 1);
  }

  function registerExhibits(game) {
    const counts = matureCounts(game.fish);
    const lineup = () => game.fish.map(({ id, species, adult }) => ({ id, species, adult }));
    if (!game.exhibits.school && game.catalog.length >= 3 && schoolSpecies.some(id => schooling(id, counts))) {
      game.exhibits.school = lineup();
    }
    if (!game.exhibits.bottom && game.catalog.length >= 5 && counts.panda && counts.oto) {
      game.exhibits.bottom = lineup();
    }
  }

  function moveExhibitFish(game, id, toReserve) {
    const source = toReserve ? game.fish : game.reserve;
    const target = toReserve ? game.reserve : game.fish;
    const index = source.findIndex(fish => fish.id === id);
    if (index < 0 || !source[index].adult || (!toReserve && target.length >= capacity)) return false;
    target.push(source.splice(index, 1)[0]);
    registerExhibits(game);
    return true;
  }

  function requiredSpecies(tier) {
    return tier >= 3 ? 4 : tier;
  }

  function salePrice(fish, shopPrice) {
    return fish.adult ? shopPrice : Math.floor(shopPrice / 2);
  }

  function quoteSale(game, selected, shopPriceOf) {
    const fish = [...game.fish, ...game.reserve].filter(item => selected.has(item.id));
    const value = fish.reduce((total, item) => total + salePrice(item, shopPriceOf(item.species)), 0);
    const remaining = game.fish.filter(item => !selected.has(item.id));
    const sellsAll = fish.length === game.fish.length + game.reserve.length;
    let blocked = '';
    if (!fish.length || fish.length !== selected.size) blocked = '请选择要出售的鱼。';
    else if (sellsAll && game.coins + value < starterPrice) blocked = '卖出最后一条鱼后，需留够 15 金币重新购鱼。';
    return { count: fish.length, value, rateAfter: rate(game, remaining), blocked };
  }

  function sellFish(game, selected, shopPriceOf) {
    const offer = quoteSale(game, selected, shopPriceOf);
    if (offer.blocked) return null;
    game.fish = game.fish.filter(item => !selected.has(item.id));
    game.reserve = game.reserve.filter(item => !selected.has(item.id));
    game.coins += offer.value;
    return offer;
  }

  function unlocked(game, tier) {
    return game.legacyTier >= tier || game.catalog.length >= requiredSpecies(tier);
  }

  function offlineLimit(game) {
    if (game.hall >= 1) return 28800;
    return game.exhibits.school ? 7200 : 1800;
  }

  function investment(game, key) {
    const price = { feeder: 90, filter: 300, hall: game.hall === 0 ? 1200 : 6000 }[key];
    let blocked = '';
    if (key === 'feeder' || key === 'filter') {
      if (game[key]) blocked = '已安装';
    } else if (game.hall === 2) {
      blocked = '已完成';
    } else if (!game.exhibits.school || !game.exhibits.bottom) {
      blocked = '需完成两个主题展';
    }
    if (!blocked && !game.fish.length && !game.reserve.length && game.coins >= price && game.coins - price < starterPrice) {
      blocked = '需预留 15 金币购鱼';
    }
    return { price, blocked };
  }

  function invest(game, key) {
    const { price, blocked } = investment(game, key);
    if (blocked || game.coins < price) return false;
    game.coins -= price;
    if (key === 'hall') game.hall++;
    else game[key] = true;
    return true;
  }

  function migrate(game, now) {
    const adults = game.fish.filter(fish => fish.adult);
    Object.assign(game, fields(now), { catalog: [...new Set(adults.map(fish => fish.species))],
      legacyTier: Math.min(4, game.adultCount), nextId: game.fish.length + 1 });
    delete game.adultCount;
    for (const fish of game.fish) {
      credit(game, fish.healthySteps * (unitsPerCoin / 360));
      delete fish.healthySteps;
    }
    registerExhibits(game);
    return game;
  }

  // Work in hundredths and stop at the first second that changes a rule.
  function untilCross(value, delta, threshold) {
    if (delta > 0 && value < threshold) return Math.ceil((threshold - value) / delta);
    if (delta < 0 && value >= threshold) return Math.floor((value - threshold) / -delta) + 1;
    return Infinity;
  }

  function shifted(value, delta, seconds, floor = 0) {
    return Math.min(10000, Math.max(floor, Math.round(value * 100) + delta * seconds)) / 100;
  }

  function advance(game, seconds, grown = []) {
    while (seconds > 0) {
      let span = seconds;
      const counts = matureCounts(game.fish);
      const bottom = counts.panda || counts.oto;
      const waterLoss = game.fish.length * 5;
      const cleanLoss = game.fish.length * (bottom ? 2 : 4);
      const floor = game.filter ? 6500 : 0;
      for (const [value, loss] of [[game.water, waterLoss], [game.clean, cleanLoss]]) {
        const hundredths = Math.round(value * 100);
        for (const threshold of [3500, 6000]) {
          if (Math.min(floor, hundredths) < threshold) span = Math.min(span, untilCross(hundredths, -loss, threshold));
        }
      }
      const changes = game.fish.map(fish => {
        const hunger = Math.round(fish.hunger * 100);
        const comfortable = fish.hunger < 60 && game.water >= 60 && game.clean >= 60;
        const unhealthy = fish.hunger >= 80 || game.water < 35 || game.clean < 35;
        const healthDelta = unhealthy ? -40 : comfortable ? 30 : 0;
        const growthDelta = goodCare(game, fish) ? 50 : 25;
        span = Math.min(span, untilCross(hunger, 50, 6000), untilCross(hunger, 50, 8000),
          untilCross(Math.round(fish.health * 100), healthDelta, 6000));
        if (game.feeder) span = Math.min(span, hunger >= 5500 ? 1 : untilCross(hunger, 50, 5500));
        if (!fish.adult) span = Math.min(span, untilCross(Math.round(fish.growth * 100), growthDelta, 10000));
        return { healthDelta, growthDelta };
      });
      credit(game, Math.round(rate(game, game.fish, counts) * unitsPerCoin / 60) * span);
      game.water = shifted(game.water, -waterLoss, span, Math.min(floor, Math.round(game.water * 100)));
      game.clean = shifted(game.clean, -cleanLoss, span, Math.min(floor, Math.round(game.clean * 100)));
      let matured = false;
      game.fish.forEach((fish, i) => {
        fish.hunger = shifted(fish.hunger, 50, span);
        if (game.feeder && fish.hunger >= 55) fish.hunger -= 20;
        fish.health = shifted(fish.health, changes[i].healthDelta, span);
        if (fish.adult) return;
        fish.growth = shifted(fish.growth, changes[i].growthDelta, span);
        if (fish.growth === 100) {
          fish.adult = true;
          grown.push(fish.species);
          matured = true;
          if (!game.catalog.includes(fish.species)) {
            game.catalog.push(fish.species);
            game.coins += 20;
          }
        }
      });
      if (matured) registerExhibits(game);
      seconds -= span;
    }
  }

  function expireFood(game) {
    const remaining = game.food.filter(food => game.tick - food.born < foodLife);
    game.water = shifted(game.water, -200, game.food.length - remaining.length);
    game.food = remaining;
  }

  function catchUp(game, now) {
    const elapsed = Math.max(0, now - game.savedAt);
    const steps = Math.min(Math.floor(elapsed * stepsPerSecond / 1000), offlineLimit(game) * stepsPerSecond);
    const end = game.tick + steps;
    const grown = [];
    const coins = game.coins;
    while (game.tick < end) {
      const nextExpiry = Math.min(...game.food.map(food => food.born + foodLife));
      const next = Math.min(end, nextExpiry);
      const previous = game.tick;
      game.tick = next;
      const boundaries = Math.floor(next / stepsPerSecond) - Math.floor(previous / stepsPerSecond);
      const expiresAtBoundary = next === nextExpiry && next % stepsPerSecond === 0;
      advance(game, boundaries - (expiresAtBoundary ? 1 : 0), grown);
      if (next === nextExpiry) expireFood(game);
      if (expiresAtBoundary) advance(game, 1, grown);
    }
    game.savedAt = Math.max(now, game.savedAt);
    return { seconds: Math.floor(steps / stepsPerSecond), coins: game.coins - coins, grown };
  }

  return { fields, unitsPerCoin, baseRates, capacity, stepsPerSecond, foodLife, schoolSpecies, bottomSpecies,
    rate, goodCare, schooling, matureCounts, requiredSpecies, unlocked, registerExhibits, offlineLimit,
    investment, invest, moveExhibitFish, salePrice, quoteSale, sellFish, starterPrice, advance, catchUp, migrate };
})();
if (typeof module !== 'undefined' && module.exports) module.exports = AquariumEconomy;

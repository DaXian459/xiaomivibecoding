// Run on Windows with: node tests/browser-smoke.cjs Chrome (or Edge).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');

const { setTimeout: delay } = require('node:timers/promises');

const executables = {
  Chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  Edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
};

async function run(browser) {
  let closeSite;
  const executable = executables[browser];
  assert.ok(executable && fs.existsSync(executable), 'Expected an installed Chrome or Edge');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aquarium-qa-'));
  const gpuFlags = process.argv.includes('--webgl') ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] : ['--disable-gpu', '--disable-webgl'];
  const child = spawn(executable, ['--headless=new', '--no-first-run', '--disable-background-networking',
    '--disable-sync', ...gpuFlags, '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
    { windowsHide: true, stdio: 'ignore' });
  const watchdog = setTimeout(() => { child.kill(); process.exit(2); }, 180000);
  let ws;
  try {
    const file = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 150 && !fs.existsSync(file); i++) await delay(100);
    const port = fs.readFileSync(file, 'utf8').split('\n')[0].trim();
    const pages = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    ws = new WebSocket(pages.find(p => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
    const pending = new Map();
    const errors = [];
    let sequence = 0;
    let loaded;
    ws.onmessage = event => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
      if (message.method === 'Page.loadEventFired') loaded?.();
      const request = pending.get(message.id);
      if (request) {
        pending.delete(message.id);
        if (message.error) request.fail(Error(message.error.message));
        else request.ok(message.result);
      }
    };
    function send(method, params = {}) {
      return new Promise((ok, fail) => {
        const id = ++sequence;
        pending.set(id, { ok, fail });
        ws.send(JSON.stringify({ id, method, params }));
      });
    }
    async function evaluate(expression) {
      const response = await send('Runtime.evaluate', { expression, returnByValue: true });
      if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description);
      return response.result.value;
    }
    async function navigate(url) {
      const ready = new Promise(resolve => { loaded = resolve; });
      if (url) await send('Page.navigate', { url });
      else await send('Page.reload');
      await ready;
      assert.deepEqual(errors, []);
    }
    const save = () => evaluate("JSON.parse(localStorage.getItem('my-aquarium.save')).game");
    const node = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
    const text = selector => evaluate(node(selector) + '.textContent');
    const click = selector => evaluate(node(selector) + '.click()');
    async function expectDrawer(open) {
      const expanded = node('#gallery-menu-toggle') + ".getAttribute('aria-expanded')";
      for (let i = 0; i < 20 && await evaluate(expanded) !== String(open); i++) await delay(20);
      assert.equal(await evaluate(expanded), String(open));
      assert.equal(await evaluate(node('#gallery-drawer') + ".matches(':modal')"), open);
    }
    async function touchAt(point) {
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
    async function visitView(id) {
      const mobile = await evaluate(node('#gallery-menu-toggle') + '.getClientRects().length > 0');
      if (mobile) await click('#gallery-menu-toggle');
      const selector = '.gallery-links a[href="#' + id + '"]';
      await click(selector);
      if (mobile) await expectDrawer(false);
      for (let i = 0; i < 30 && await evaluate(node('#' + id) + '.hidden'); i++) await delay(20);
      assert.equal(await evaluate(node('#' + id) + '.hidden'), false);
      assert.equal(await evaluate("document.querySelectorAll('[data-view]:not([hidden])').length"), 1);
      assert.equal(await evaluate(node(selector) + ".getAttribute('aria-current')"), 'page');
      if (mobile) assert.equal(await text('#gallery-mobile-title'), await evaluate(node(selector) + '.lastChild.textContent'));
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    }
    const layout = (width, mobile) => send('Emulation.setDeviceMetricsOverride',
      { width, height: 844, deviceScaleFactor: 1, mobile });
    async function expectCanvasFeeding(touch, nearEdge) {
      for (let i = 0; i < 40 && await evaluate(node('#feed') + '.disabled'); i++) await delay(50);
      assert.equal(await evaluate(node('#feed') + '.disabled'), false);
      const target = await evaluate(`(() => {
        const canvas = document.querySelector('#tank');
        canvas.scrollIntoView({ block: 'center' });
        const rect = canvas.getBoundingClientRect();
        const point = {
          x: Math.round(rect.left + (${nearEdge} ? 3 : rect.width / 2)),
          y: Math.round(rect.top + rect.height / 2),
        };
        return {
          point,
          hitsCanvas: document.elementFromPoint(point.x, point.y) === canvas,
          x: (point.x - rect.left) / rect.width,
          y: (point.y - rect.top) / rect.height,
        };
      })()`);
      assert.ok(target.hitsCanvas);
      await delay(50);
      const previousCooldown = (await save()).readyAt.feed;
      if (touch) {
        await touchAt(target.point);
      } else {
        for (const type of ['mousePressed', 'mouseReleased']) {
          await send('Input.dispatchMouseEvent', { type, ...target.point, button: 'left', clickCount: 1 });
        }
      }
      const game = await save();
      assert.ok(game.readyAt.feed > previousCooldown);
      const pellets = game.food.filter(food => food.born === game.tick);
      assert.equal(pellets.length, 3);
      assert.ok(Math.abs(pellets[1].x - Math.max(9, target.x * 960)) < 4);
      assert.ok(Math.abs(pellets[1].y - (target.y * 600 + 7)) < 4);
    }
    async function expectTab(name) {
      const other = name === 'fish' ? 'shop' : 'fish';
      for (const id of [name, other]) {
        const active = id === name;
        assert.equal(await evaluate(node('#' + id + '-tab') + ".getAttribute('aria-selected')"), String(active));
        assert.equal(await evaluate(node('#' + id + '-panel') + '.getClientRects().length > 0'), active);
        assert.equal(await evaluate(node('#' + id + '-tab') + '.tabIndex'), active ? 0 : -1);
      }
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.bringToFront');
    await layout(390, true);
    const server = require('node:http').createServer((req, res) => {
      if (['/motion-runtime.js', '/motion-worker.js', '/tank-motion.js'].includes(req.url)) {
        res.setHeader('Content-Type', 'text/javascript');
        res.end(fs.readFileSync(path.join(__dirname, '..', req.url)));
      } else {
        res.setHeader('Content-Type', 'text/html');
        res.end('<script src="/tank-motion.js"></script><script src="/motion-runtime.js"></script>');
      }
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    try {
      await navigate('http://127.0.0.1:' + server.address().port + '/?motion=worker');
      const response = await send('Runtime.evaluate', { awaitPromise: true, returnByValue: true, expression: `(async () => {
        const motion = TankMotion.create({ width: 960, bed: 530, stepsPerSecond: 60, foodLife: 600,
          speciesById: new Map([['a', { speed: 60, size: 1, swim: { depth: 200, spread: 20, attraction: .5, alignment: .3, burst: .3 } }]]) });
        const runner = MotionRuntime.runner(motion);
        const fish = [1,2].map(id => motion.addMotion({ id, species: 'a', x: 300, y: 220, angle: 0, growth: 50, hunger: 70 }, 0));
        const state = { fish, tick: 0, food: [{ x: 318, y: 220, born: 0, speed: 0, phase: 0 }] };
        const poll = () => runner.advance(state, { x: 330, y: 275 }, true);
        const measure = MotionRuntime.measure(250);
        const started = !poll();
        while (!poll()) await new Promise(r => setTimeout(r, 5));
        const measured = await measure;
        const hunger = fish.map(f => f.hunger);
        const expected = structuredClone(state);
        motion.step(expected, { x: 330, y: 275 });
        while (!poll()) await new Promise(r => setTimeout(r, 5));
        const followed = fish.every((f,i) => Math.abs(f.steerTurn - expected.fish[i].steerTurn) < 1e-9);
        poll();
        fish.shift();
        poll();
        fish.push(motion.addMotion({ ...fish[0], id: 3 }, state.tick));
        poll();
        runner.cancel();
        await new Promise(r => setTimeout(r, 15));
        const previous = state.tick;
        Worker.prototype.postMessage = () => { throw Error('worker unavailable'); };
        return [started, measured.workerSteps, followed, hunger, previous, poll(), state.tick, state.food.length];
      })()` });
      assert.deepEqual(response.result.value, [true, 1, true, [50,70], 3, true, 4, 0]);
    } finally {
      server.closeAllConnections();
      server.close();
    }
    const vite = await import('vite');
    const site = process.argv.includes('--preview')
      ? await vite.preview({ build: { outDir: process.env.AQUARIUM_DIST || 'dist' }, preview: { host: '127.0.0.1', port: 0 } })
      : await vite.createServer({ server: { host: '127.0.0.1', port: 0 } });
    if (site.listen) await site.listen();
    closeSite = () => site.close();
    if (process.argv.includes('--renderer-only') && process.argv.includes('--webgl')) {
      await send('Page.addScriptToEvaluateOnNewDocument', { source: `
        window.resources = { Texture: 0, Framebuffer: 0 };
        for (const kind of Object.keys(resources)) {
          for (const [action, delta] of [['create', 1], ['delete', -1]]) {
            const proto = WebGL2RenderingContext.prototype;
            const original = proto[action + kind];
            proto[action + kind] = function(...args) {
              resources[kind] += delta;
              return original.apply(this, args);
            };
          }
        }` });
    }
    await navigate(site.resolvedUrls.local[0]);
    if (process.env.AQUARIUM_VISUAL_DIR) {
      const snapshot = await evaluate("JSON.parse(localStorage.getItem('my-aquarium.save'))");
      const [near, high] = snapshot.game.fish;
      Object.assign(near, {x: 350, y: 532, angle: 0});
      Object.assign(high, {x: 540, y: 310, angle: 0, glow: true, glowColor: 'jade'});
      snapshot.game.fish = [near, high];
      fs.mkdirSync(process.env.AQUARIUM_VISUAL_DIR, { recursive: true });
      for (const [width, water] of [[1440, 100], [1440, 30], [390, 100]]) {
        await layout(width, width === 390);
        snapshot.game.water = water;
        const hook = await send('Page.addScriptToEvaluateOnNewDocument', { source: `
          const fixture = ${JSON.stringify(snapshot)};
          fixture.game.savedAt = Date.now();
          localStorage.setItem('my-aquarium.save', JSON.stringify(fixture));
          const raf = window.requestAnimationFrame.bind(window);
          window.requestAnimationFrame = cb => raf(() => cb(100));
        ` });
        await navigate();
        await send('Page.removeScriptToEvaluateOnNewDocument', {identifier: hook.identifier});
        await delay(800);
        const clip = await evaluate(`(() => {
          const surface = document.querySelector('.tank-gl:not([hidden])');
          surface.scrollIntoView();
          const {x,y,width,height} = surface.getBoundingClientRect();
          return {x:x+scrollX,y:y+scrollY,width,height,scale:1};
        })()`);
        const capture = await send('Page.captureScreenshot', { clip, captureBeyondViewport: true });
        fs.writeFileSync(path.join(process.env.AQUARIUM_VISUAL_DIR, width+'-'+water+'.png'), Buffer.from(capture.data, 'base64'));
      }
      await send('Browser.close');
      return;
    }
    if (process.env.AQUARIUM_BENCH_SAVE) {
      const file = process.env.AQUARIUM_BENCH_SAVE;
      if (!fs.existsSync(file)) fs.writeFileSync(file, await evaluate("localStorage.getItem('my-aquarium.save')"));
      await evaluate(`const seed = JSON.parse(${JSON.stringify(fs.readFileSync(file, 'utf8'))});
        seed.game.savedAt = Date.now(); localStorage.setItem('my-aquarium.save', JSON.stringify(seed));`);
      await navigate();
      await delay(1000);
      const stats = await send('Runtime.evaluate', { expression: 'MotionRuntime.measure(4000)', awaitPromise: true, returnByValue: true });
      console.log('Frame sample', stats.result.value);
      assert.ok(await evaluate("document.querySelector('.tank-gl:not([hidden])')"));
      await send('Browser.close');
      return;
    }
    if (process.argv.includes('--webgl')) {
      const visible = "document.querySelector('.tank-gl[data-renderer^=webgl]')?.hidden === false";
      for (let i = 0; i < 100 && !await evaluate(visible); i++) await delay(50);
      assert.ok(await evaluate(visible), 'WebGL draws the freshwater tank');
      if (process.argv.includes('--renderer-only')) {
        await layout(1440, false);
        await visitView('reserve');
        await visitView('aquarium');
        await delay(300);
        const initial = await evaluate('resources');
        for (let i = 0; i < 4; i++) {
          await visitView('reserve');
          await visitView('aquarium');
          await delay(100);
        }
        assert.deepEqual(await evaluate('resources'), initial);
        console.log('Stable WebGL resources', initial);
      }
      const result = await evaluate(`(() => {
        const target = document.createElement('canvas');
        document.body.append(target);
        const gpu = window.FreshwaterGL.create(target);
        const surface = target.nextElementSibling;
        const gl = surface.getContext('webgl2');
        const tile = document.createElement('canvas');
        tile.width = tile.height = 1;
        const ctx = tile.getContext('2d');
        ctx.fillStyle = '#ff0000';
        ctx.fillRect(0, 0, 1, 1);
        gpu.begin(32, 32, 0, 1, .32);
        gpu.drawImage(tile, 0, 0, 960, 600);
        gpu.flush();
        const rgba = new Uint8Array(4);
        gl.readPixels(16, 16, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, rgba);
        gl.getExtension('WEBGL_lose_context').loseContext();
        target.remove();
        surface.remove();
        return Array.from(rgba);
      })()`);
      assert.deepEqual(result, [255, 0, 0, 255]);
      await evaluate("document.querySelector('.tank-gl').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()");
      for (let i = 0; i < 40 && await evaluate(visible); i++) await delay(50);
      assert.equal(await evaluate(visible), false);
    } else {
      assert.ok(await evaluate("!document.querySelector('.tank-gl:not([hidden])')"));
    }
    if (process.argv.includes('--renderer-only')) {
      await layout(1440, false);
      const previousFeed = (await save()).readyAt.feed;
      await click('#feed');
      for (let i = 0; i < 40 && (await save()).readyAt.feed <= previousFeed; i++) await delay(50);
      assert.ok((await save()).readyAt.feed > previousFeed);
      await visitView('reserve');
      await visitView('aquarium');
      assert.deepEqual(errors, []);
      console.log('Renderer, fallback, feeding and navigation passed.');
      await send('Browser.close');
      return;
    }
    if (process.env.AQUARIUM_PROFILE) {
      await delay(1000);
      const sample = await send('Runtime.evaluate', { expression: 'MotionRuntime.measure(3000)', awaitPromise: true, returnByValue: true });
      console.log('Headless baseline', sample.result.value);
    }
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await expectDrawer(false);
    const menuPoint = await evaluate("const menu = document.querySelector('#gallery-menu-toggle').getBoundingClientRect();" +
      "({ x: menu.left + menu.width / 2, y: menu.top + menu.height / 2 })");
    await touchAt(menuPoint);
    await expectDrawer(true);
    assert.equal(await evaluate('document.activeElement.id'), 'gallery-menu-close');
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent',
      { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await expectDrawer(false);
    assert.equal(await evaluate('document.activeElement.id'), 'gallery-menu-toggle');
    await touchAt(menuPoint);
    await expectDrawer(true);
    await touchAt({ x: 380, y: 120 });
    await expectDrawer(false);
    await visitView('aquarium');
    assert.equal(await text('#income-rate'), '10.0');
    assert.equal(await evaluate("document.querySelectorAll('#shop-list button').length"), 66);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await expectTab('fish');
    const shopPoint = await evaluate("document.querySelector('#shop-tab').scrollIntoView({block:'center'});" +
      "const box = document.querySelector('#shop-tab').getBoundingClientRect(); ({x:box.x + box.width/2, y:box.y + box.height/2})");
    await touchAt(shopPoint);
    await expectTab('shop');
    assert.equal(await evaluate(node('[aria-label^="购买巨骨舌鱼"]') + '.disabled'), true);
    assert.match(await text('#shop-arapaima-detail'), /还差 \d+ 金币/);
    await evaluate(node('#shop-tab') + '.focus()');
    for (const [key, expected] of [['ArrowRight', 'fish'], ['ArrowLeft', 'shop'], ['Home', 'fish'], ['End', 'shop']]) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key });
      await expectTab(expected);
      assert.equal(await evaluate('document.activeElement.id'), expected + '-tab');
    }
    await evaluate(node('[aria-label^="购买霓虹灯鱼"]') + '.focus()');
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent',
      { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : '' });
    assert.equal(await text('#income-rate'), '16.3', JSON.stringify(await evaluate(
      "({ hidden: document.hidden, focus: document.activeElement.outerHTML.slice(0,180), msg: document.querySelector('#feedback').textContent, errors: document.querySelector('#storage-notice').textContent })")));
    await click('#fish-tab');
    await expectTab('fish');
    assert.equal(await evaluate("document.querySelectorAll('#fish-list .fish-card').length"), 3);
    await click('#feed');
    assert.equal((await save()).food.length, 3);

    await click('#debug-toggle');
    await click('#debug-pause');
    await click('#debug-growth');
    await click('#debug-step');
    assert.equal(await text('#debug-adults'), '3');
    await click('#debug-coins');
    await click('#debug-coins');
    await visitView('collection');
    assert.equal(await evaluate("document.querySelectorAll('#catalog-list .fish-icon').length"), 66);
    await visitView('operations');
    await click('#investments button');
    assert.equal(await text('#investments button'), '已安装');
    await visitView('aquarium');
    await click('#shop-tab');
    await click('#buy-tank');
    await click('#fish-tab');
    await click('#fish-list .transfer');
    assert.equal(await text('#reserve-count'), '1');
    await click('#sale-toggle');
    await click('#select-sale-pool');
    assert.match(await text('#sale-preview'), /已选 2 条/);
    await click('#sell-selected');
    assert.match(await text('#sale-receipt'), /已出售 2 条鱼/);
    await click('#debug-toggle');
    assert.equal((await save()).feeder, false);
    assert.equal(await text('#reserve-count'), '0');
    assert.equal(await text('#income-rate'), '16.3');

    const live = await save();
    const ids = ['neon', 'neon', 'neon', 'panda', 'oto', 'guppy', 'zebra', ...Array(5).fill('guppy')];
    const legacy = { tick: 0, coins: 1500, water: 100, clean: 100, adultCount: 7, food: [],
      readyAt: { feed: 0, clean: 0, water: 0 }, fish: ids.map((species, i) => ({ ...live.fish[0],
        species, id: i + 1, adult: i < 7, growth: i < 7 ? 100 : 0, healthySteps: 90 })) };
    const seed = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: "localStorage.setItem('my-aquarium.save'," + JSON.stringify(JSON.stringify({ version: 1, game: legacy })) + ")",
    });
    await navigate();
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: seed.identifier });
    assert.equal(await text('#exhibit-count'), '2 / 2');
    assert.equal(await text('#capacity'), '12 / 12');
    assert.equal(await text('#catalog-count'), '5 / 66');
    assert.match(await text('#school-tag'), /霓虹灯鱼/);
    await click('#shop-tab');
    await click('#buy-tank');
    await click('#fish-tab');
    await click('#fish-list .transfer');
    await click('#shop-tab');
    await click('[aria-label^="购买七彩神仙鱼"]');
    assert.equal((await save()).fish.at(-1).id, 13);
    await navigate();
    assert.equal((await save()).reserve[0].id, 1);
    await click('#fish-list .transfer');
    await visitView('reserve');
    await click('#reserve-list .transfer');
    await visitView('aquarium');
    assert.ok((await save()).fish.some(fish => fish.id === 1));
    assert.equal((await save()).reserve[0].id, 2);

    await evaluate("dispatchEvent(new Event('pagehide')); const clock = Date.now.bind(Date);" +
      "Date.now = () => clock() + 36000000; dispatchEvent(new Event('pageshow'))");
    assert.match(await text('#return-results'), /120 分/);
    const settled = (await save()).coins;
    await evaluate("dispatchEvent(new Event('pageshow'))");
    assert.equal((await save()).coins, settled);
    await navigate();
    assert.equal((await save()).coins, settled);
    await click('#sale-toggle');
    await click('#select-sale-pool');
    await click('#sale-toggle');
    assert.equal((await save()).coins, settled);
    await visitView('reserve');
    assert.equal(await text('#reserve #sale-toggle'), '出售鱼群');
    await click('#reserve #sale-toggle');
    assert.ok(await evaluate(node('#sell-selected') + '.disabled'));
    assert.equal(await text('#select-sale-pool'), '全选候展鱼');
    await click('#reserve-list .sale-choice input');
    assert.match(await text('#sale-preview'), /已选 1 条 · 售价 25 金币/);
    await click('#select-sale-pool');
    assert.ok(await evaluate(node('#sell-selected') + '.disabled'));
    await click('#select-sale-pool');
    await visitView('aquarium');
    assert.match(await text('#sale-preview'), /含 1 条候展鱼/);
    await visitView('reserve');
    const beforeSale = await save();
    const coinsBeforeSale = await evaluate(`(() => {
      const coins = Number(document.getElementById('coins').textContent);
      document.querySelector('#reserve #sell-selected').click();
      return coins;
    })()`);
    const afterSale = await save();
    assert.equal(afterSale.coins, coinsBeforeSale + 25);
    assert.deepEqual(afterSale.fish.map(fish => fish.id), beforeSale.fish.map(fish => fish.id));
    assert.deepEqual(afterSale.reserve, []);
    assert.deepEqual(afterSale.exhibits, beforeSale.exhibits);
    assert.match(await text('#reserve #sale-receipt'), /获得 25 金币/);
    assert.match(await text('#reserve-list h3'), /0 \/ 5/);
    assert.equal(await evaluate(node('#sale-toggle') + '.disabled'), true);
    await navigate();
    assert.equal((await save()).reserve.length, 0);
    await click('#gallery-menu-toggle');
    await expectDrawer(true);
    await layout(1280, false);
    await expectDrawer(false);
    await visitView('operations');
    assert.ok(await evaluate("document.querySelector('.gallery-nav').getBoundingClientRect().right <= document.querySelector('.page').getBoundingClientRect().left"));
    await visitView('aquarium');
    await click('#shop-tab');
    await expectTab('shop');
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await expectCanvasFeeding(false, false);
    await expectCanvasFeeding(false, true);
    await layout(390, true);
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await expectCanvasFeeding(true, false);
    await expectCanvasFeeding(true, true);
    const oldV2 = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const key = 'my-aquarium.save';
        const snapshot = JSON.parse(localStorage.getItem(key));
        snapshot.version = 2;
        delete snapshot.game.breeding;
        delete snapshot.game.birthSeed;
        delete snapshot.game.capacity;
        localStorage.setItem(key, JSON.stringify(snapshot));
      })()`,
    });
    await navigate();
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: oldV2.identifier });
    assert.equal(await text('#capacity'), '12 / 12');
    await click('#shop-tab');
    const buyGuppy = '[aria-label^="购买孔雀鱼"]';
    assert.equal(await evaluate(node(buyGuppy) + '.disabled'), true);
    for (const capacity of [20, 30, 40, 50]) {
      await click('#upgrade-capacity');
      assert.equal(await text('#capacity'), '12 / ' + capacity);
    }
    assert.equal(await evaluate(node('#upgrade-capacity') + '.disabled'), true);
    await evaluate(`(() => {
      const button = ${node(buyGuppy)};
      for (let i = 0; i < 38; i++) button.click();
    })()`);
    assert.equal(await text('#capacity'), '50 / 50');
    assert.equal(await evaluate(node(buyGuppy) + '.disabled'), true);
    await navigate();
    assert.equal(await text('#capacity'), '50 / 50');

    const hoverGame = await save();
    hoverGame.fish = [{ ...hoverGame.fish.find(fish => fish.species === 'neon'), x: 480, y: 300, angle: 0 }];
    hoverGame.food = [];
    hoverGame.readyAt = { feed: 0, water: 0, clean: 0 };
    hoverGame.catalog = ['neon'];
    hoverGame.coins = 200;
    hoverGame.legacyTier = 0;
    const hoverSeed = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: "localStorage.setItem('my-aquarium.save'," + JSON.stringify(JSON.stringify({ version: 2, game: hoverGame })) + ")",
    });
    await layout(1280, false);
    await send('Emulation.setTouchEmulationEnabled', { enabled: false });
    await navigate();
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: hoverSeed.identifier });
    // Freeze the pose in the same task that snapshots it, including on slow software GPUs.
    await evaluate("document.querySelector('#debug-toggle').click(); document.querySelector('#debug-pause').click()");
    const hoverFish = (await save()).fish[0];
    async function expectFishHover(selector, name, description) {
      await evaluate(`${node(selector)}.scrollIntoView({ block: 'center' })`);
      await send('Runtime.evaluate', { awaitPromise: true,
        expression: 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))' });
      const point = await evaluate(`(() => {
        const target = ${node(selector)};
        const rect = target.getBoundingClientRect();
        return { x: rect.left + rect.width * ${selector === '#tank' ? hoverFish.x / 960 : .5},
          y: rect.top + rect.height * ${selector === '#tank' ? hoverFish.y / 600 : .5} };
      })()`);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
      assert.equal(await evaluate(node('#fish-tooltip') + '.hidden'), false);
      assert.equal(await text('#fish-tooltip strong'), name);
      assert.match(await text('#fish-tooltip'), description);
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: 5 });
      assert.equal(await evaluate(node('#fish-tooltip') + '.hidden'), true);
    }
    const neonDescription = /习性.*中层[\s\S]*特点.*×1\.4/;
    await expectFishHover('#tank', '霓虹灯鱼', neonDescription);
    await expectFishHover('#fish-list .fish-card-header', '霓虹灯鱼', neonDescription);
    const traitsSummary = '#fish-list .fish-traits summary';
    await evaluate(node(traitsSummary) + '.focus()');
    for (const type of ['keyDown', 'keyUp']) await send('Input.dispatchKeyEvent',
      { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: type === 'keyDown' ? '\r' : '' });
    assert.equal(await evaluate(node(traitsSummary) + '.parentElement.open'), true);
    await click('#shop-tab');
    await expectFishHover('#shop-neon-detail', '霓虹灯鱼', neonDescription);
    assert.equal(await evaluate(node('[aria-label^="购买七彩神仙鱼"]') + '.disabled'), false);
    const unaffordableBuy = '[aria-label^="购买巨骨舌鱼"]';
    assert.equal(await evaluate(node(unaffordableBuy) + '.disabled'), true);
    await expectFishHover(unaffordableBuy, '巨骨舌鱼', /习性.*中上层[\s\S]*特点.*大鳞片/);

    await click('#debug-toggle');
    const beforeFollow = (await save()).fish[0].x;
    const tank = await evaluate(`(() => {
      const canvas = document.querySelector('#tank');
      canvas.scrollIntoView({ block: 'center' });
      const { left, width, top, height } = canvas.getBoundingClientRect();
      return { left, width, top, height };
    })()`);
    await delay(50);
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved', x: tank.left + tank.width / 4, y: tank.top + tank.height / 2,
    });
    await delay(2000);
    await click('#change-water');
    const afterDistantPointer = (await save()).fish[0];
    assert.ok(afterDistantPointer.x > beforeFollow + 25, 'Fish should keep swimming away from a distant mouse');
    await send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: tank.left + tank.width * (afterDistantPointer.x - 100) / 960,
      y: tank.top + tank.height * afterDistantPointer.y / 600,
    });
    await delay(2000);
    await click('#clean');
    const afterNearbyPointer = await save();
    assert.ok(afterNearbyPointer.fish[0].x < afterDistantPointer.x - 25, 'Fish should turn towards a nearby mouse');
    assert.deepEqual(afterNearbyPointer.food, []);

    const buyEmber = '[aria-label^="购买火焰灯鱼"]';
    assert.equal(await evaluate(node(buyEmber) + '.disabled'), false);
    assert.match(await text('#shop-boesemani-detail'), /还差 \d+ 金币/);
    for (let i = 0; i < 4; i++) await click(buyEmber);
    const embers = (await save()).fish.filter(fish => fish.species === 'ember');
    assert.equal(embers.length, 4);
    assert.equal(new Set(embers.map(fish => fish.colorVariant)).size, 4);
    await navigate();
    assert.match(await text('#fish-list'), /火焰灯鱼/);
    assert.deepEqual((await save()).fish.filter(fish => fish.species === 'ember').map(fish => fish.colorVariant),
      embers.map(fish => fish.colorVariant));
    const colorTestTime = (await save()).savedAt + 500000;
    await evaluate("dispatchEvent(new Event('pagehide'));" +
      "Date.now = () => " + colorTestTime + "; dispatchEvent(new Event('pageshow'))");
    const coloredEmber = embers.find(fish => fish.colorVariant > 0);
    await click(`#fish-list [aria-label^="火焰灯鱼 #${coloredEmber.id}，转为候展"]`);
    await visitView('reserve');
    await navigate();
    assert.equal((await save()).reserve.find(fish => fish.id === coloredEmber.id).colorVariant, coloredEmber.colorVariant);
    await click(`#reserve-list [aria-label^="火焰灯鱼 #${coloredEmber.id}，调回展出"]`);
    assert.equal((await save()).fish.find(fish => fish.id === coloredEmber.id).colorVariant, coloredEmber.colorVariant);
    await visitView('collection');
    const catalog = await evaluate(`Array.from(document.querySelectorAll('#catalog-list li'), card => ({
      notes: Array.from(card.querySelectorAll('.fish-traits > p'), note => note.textContent),
      references: Array.from(card.querySelectorAll('.catalog-media small'), note => note.textContent),
    }))`);
    assert.equal(catalog.length, 66);
    assert.equal(catalog.filter(card => card.references.some(note => note.startsWith('视频参考 · Wikimedia Commons File:'))).length, 6);
    for (const { notes, references } of catalog) {
      assert.match(notes[0], /^习性 · .+/);
      assert.match(notes[1], /^特点 · .+/);
      assert.match(references[0], /^图片参考 · Wikimedia Commons Category:.+$/);
    }

    assert.equal(await evaluate('document.querySelector("#marine").hidden'), true);
    await visitView('aquarium');
    // Restore two pairs one second before birth, using the real startup/catch-up path.
    const breedingSeed = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const key = 'my-aquarium.save';
        const snapshot = JSON.parse(localStorage.getItem(key));
        const g = snapshot.game;
        const parent = { ...g.fish[0], species: 'guppy', growth: 100, adult: true };
        Object.assign(g, { fish: [{ ...parent, id: 1 }, { ...parent, id: 2 }],
          reserve: [{ ...parent, id: 3, slot: 5 }, { ...parent, id: 4, slot: 6 }],
          tankCount: 2, capacity: 12, nextId: 5, catalog: ['guppy'], tick: 299 * 60,
          readyAt: { feed: 0, water: 0, clean: 0 }, food: [], exhibits: { school: null, bottom: null },
          birthSeed: 1972, breeding: [{ tank: 0, species: 'guppy', seconds: 299 },
            { tank: 2, species: 'guppy', seconds: 299 }], savedAt: Date.now() - 1000 });
        localStorage.setItem(key, JSON.stringify(snapshot));
      })()`,
    });
    await navigate();
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: breedingSeed.identifier });
    assert.match(await text('#return-results'), /新生 2 条，其中 1 条发光/);
    assert.match(await text('#main-breeding'), /孔雀鱼 · 2 条成鱼 · .*秒后出生/);
    assert.equal(await evaluate("document.querySelectorAll('#fish-list .fish-icon.glowing').length"), 1);
    const firstGlow = (await save()).fish.find(f => f.glow);
    assert.equal(await evaluate(node('#fish-list .fish-icon.glowing') + '.dataset.glowColor'), firstGlow.glowColor);
    const glowLabel = await text('#fish-list .fish-card:has(.fish-icon.glowing) .fish-glow-badge');
    assert.match(glowLabel, /^发光 · (翡翠|琥珀|蔷薇|紫晶|钴蓝|月白)$/);
    assert.equal(await evaluate("document.querySelectorAll('#fish-list .fish-glow-badge').length"), 1);
    assert.equal((await save()).reserve.at(-1).slot, 7);
    await navigate();
    assert.equal((await save()).nextId, 7);
    assert.equal(await text('#fish-list .fish-glow-badge'), glowLabel);
    await visitView('reserve');
    assert.match(await text('#reserve-list'), /孔雀鱼 · 2 条成鱼/);
    assert.ok(await evaluate("document.querySelector('#reserve-list .fish-card:last-child .fish-stats').getClientRects().length > 0"));
    await visitView('aquarium');
    // Let one online second accumulate so moving a parent must report a reset.
    await delay(1200);
    const parentTransfer = '#fish-list [aria-label^="孔雀鱼 #1，转为候展"]';
    await click(parentTransfer);
    assert.ok(await evaluate(node('#transfer-dialog') + ".matches(':modal')"));
    assert.match(await text('#transfer-tank option[value="2"]'), /已有 2 条成年孔雀鱼 · 剩余 2 位/);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await click('#transfer-cancel');
    await layout(1280, false);
    await click(parentTransfer);
    await evaluate(node('#transfer-tank') + ".value = '2'");
    await click('#transfer-form [type=submit]');
    assert.match(await text('#feedback'), /主缸的孔雀鱼繁育进度已清零/);
    assert.equal((await save()).reserve.at(-1).slot, 8);
    assert.match(await text('#main-breeding'), /等待第 2 条孔雀鱼成年/);
    await navigate();
    assert.equal((await save()).fish.find(f => f.id === 5).glow, true);
    const onlineSeed = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const key = 'my-aquarium.save';
        const snapshot = JSON.parse(localStorage.getItem(key));
        const g = snapshot.game;
        delete g.fish.find(fish => fish.glow).glowColor; // Existing v3 glowing fish used the jade light.
        const parent = g.reserve.splice(g.reserve.findIndex(f => f.id === 1), 1)[0];
        delete parent.slot;
        g.fish.push(parent);
        g.breeding = [{ tank: 0, species: 'guppy', seconds: 299 }, { tank: 2, species: 'guppy', seconds: 299 }];
        g.birthSeed = 0; // The next two births would both be ordinary.
        // Keep the 299th second intact through atlas loading until the manual debug step.
        const nextFrame = requestAnimationFrame.bind(window);
        window.requestAnimationFrame = callback => nextFrame(() => callback(100));
        snapshot.game.savedAt = Date.now() + 5000;
        localStorage.setItem(key, JSON.stringify(snapshot));
      })()`,
    });
    await navigate();
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: onlineSeed.identifier });
    assert.equal(await text('#fish-list .fish-glow-badge'), '发光 · 翡翠');
    await click('#debug-toggle');
    await click('#debug-pause');
    assert.equal(await evaluate(node('#debug-force-glow') + '.checked'), false);
    await click('#debug-force-glow');
    await click('#debug-step');
    assert.match(await text('#feedback'), /小鱼缸 2诞生了 1 条发光孔雀鱼幼鱼/);
    assert.equal(await evaluate("document.querySelectorAll('#fish-list .fish-glow-badge').length"), 2);
    await visitView('reserve');
    assert.equal(await evaluate("document.querySelectorAll('#reserve-list .fish-icon.glowing').length"), 1);
    assert.match(await text('#reserve-list .fish-glow-badge'), /^发光 · /);
    await click('#debug-toggle');
    assert.equal((await save()).nextId, 7);
    assert.equal(await evaluate("document.querySelectorAll('#fish-list .fish-glow-badge').length"), 1);
    await visitView('aquarium');
    await click('#debug-toggle');
    assert.equal(await evaluate(node('#debug-force-glow') + '.checked'), false);
    assert.deepEqual(errors, []);
    await visitView('collection');
    await click('#catalog-filter input');
    assert.equal(await text('#catalog-filter .filter-count'), '12 种');
    await evaluate("const groups = document.querySelector('#catalog-filter select'); groups.value = 'school'; groups.dispatchEvent(new Event('change', { bubbles: true }))");
    assert.equal(await text('#catalog-filter .filter-count'), '3 种');
    assert.equal(await evaluate("Array.from(document.querySelectorAll('.catalog-list li:not([hidden]) strong'), el => el.textContent).join('、')"), '锦鲤、银鲨、红尾锡箔鲃');
    await visitView('aquarium');
    await click('#shop-tab');
    await click('#shop-filter input');
    assert.equal(await text('#shop-filter .filter-count'), '12 种');
    const largeSeed = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const key = 'my-aquarium.save';
        const snapshot = JSON.parse(localStorage.getItem(key));
        const game = snapshot.game;
        const starters = game.fish.slice(0, 2).map(f => ({ ...f, adult: false, growth: 0 }));
        Object.assign(game, { fish: starters, reserve: [], catalog: [], legacyTier: 0, exhibits: { school: null, bottom: null },
          coins: 5000, water: 100, clean: 100, breeding: [], savedAt: Date.now() });
        localStorage.setItem(key, JSON.stringify(snapshot));
      })()`,
    });
    await navigate();
    await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: largeSeed.identifier });
    await click('#shop-tab');
    assert.equal(await text('#catalog-count'), '0 / 66');
    assert.equal(await evaluate("document.querySelectorAll('#shop-list .buy-button:enabled').length"), 66);
    for (let i = 0; i < 3; i++) await click('[aria-label^="购买银鲨"]');
    assert.equal((await save()).fish.filter(f => f.species === 'bala').length, 3);
    assert.deepEqual((await save()).catalog, []);
    await navigate();
    await click('#fish-tab');
    const rosterSearch = '#fish-filter input[type=search]';
    await evaluate(node(rosterSearch) + ".value = '银鲨'; " + node(rosterSearch) + ".dispatchEvent(new Event('input'))");
    assert.equal(await text('#fish-filter .filter-count'), '3 条');
    await click('#fish-filter .debug-toggle');
    await click('#fish-filter summary');
    await click('#fish-filter input[type=checkbox]');
    assert.equal(await text('#fish-filter .filter-count'), '3 条');
    await click('#debug-toggle');
    await click('#debug-pause');
    await click('#debug-growth');
    await click('#debug-step');
    assert.match(await text('#school-tag'), /银鲨/);
    // Once the adult school is visible, verify it actually draws from the high-resolution bank.
    await evaluate(`window.adultTileDrawn = false;
      window.savedDrawImage = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function(image, ...args) {
        const adultBank = image.width === 3072 && image.height === 2304;
        const coloredAdult = image.width === 1536 && image.height === 384;
        if ((adultBank || coloredAdult) && args.length === 8) window.adultTileDrawn = true;
        return window.savedDrawImage.call(this, image, ...args);
      };`);
    await click('#debug-step');
    for (let i = 0; i < 50 && !await evaluate('window.adultTileDrawn'); i++) await delay(40);
    await evaluate('CanvasRenderingContext2D.prototype.drawImage = window.savedDrawImage');
    assert.ok(await evaluate('window.adultTileDrawn'), 'Large adult school should use the detailed atlas');

    await click('#sale-toggle');
    await click('#select-sale-pool');
    assert.match(await text('#sale-preview'), /已选 3 条/);
    await click('#sell-selected');
    assert.match(await text('#fish-filter .filter-count'), /暂无/);
    await click('#fish-filter input[type=checkbox]');
    assert.ok(await evaluate("document.querySelectorAll('#fish-list li:not([hidden])').length > 0"));
    assert.deepEqual(errors, []);
    for (const width of [1440, 1024, 390]) {
      await layout(width, width === 390);
      for (const view of ['aquarium', 'reserve', 'operations', 'collection']) {
        await visitView(view);
        if (view === 'aquarium') {
          const bounds = await evaluate(`(() => {
            const page = document.getElementById('${view}');
            const tank = page.querySelector('.tank').getBoundingClientRect();
            const sidebar = page.querySelector('.sidebar').getBoundingClientRect();
            return { stacked: tank.bottom < sidebar.top, beside: tank.right < sidebar.left };
          })()`);
          assert.ok(width === 390 ? bounds.stacked : bounds.beside);
        }
      }
    }
    for (const link of await evaluate("Array.from(document.querySelectorAll('link[rel=icon]'), link => link.href)")) {
      const result = await send('Runtime.evaluate', { expression: `(async () => {
        const img = new Image(); img.src = ${JSON.stringify(link)};
        await img.decode(); return img.naturalWidth > 0;
      })()`, awaitPromise: true, returnByValue: true });
      assert.equal(result.result.value, true);
    }
    await send('Page.addScriptToEvaluateOnNewDocument', { source: `
      window.audioPlayers = [];
      const NativeAudio = window.Audio;
      window.Audio = function(...args) {
        const player = new NativeAudio(...args);
        window.audioPlayers.push(player);
        return player;
      };` });
    await layout(1440, false);
    await navigate();
    await visitView('aquarium');
    assert.equal(await evaluate('audioPlayers.length'), 0);
    async function activate(selector) {
      await evaluate(node(selector) + '.focus()');
      for (const type of ['keyDown','keyUp']) await send('Input.dispatchKeyEvent',
        { type, key: ' ', code: 'Space', windowsVirtualKeyCode: 32 });
    }
    async function expectSound(condition) {
      for (let i = 0; i < 80; i++) {
        if (await evaluate(condition)) return;
        await delay(40);
      }
      assert.fail(condition);
    }
    const playingThemes = "audioPlayers.filter(a => a.loop && !a.paused)";
    await activate('#sound-toggle');
    await expectSound(playingThemes + ".some(a => a.src.endsWith('freshwater.ogg') && a.currentTime > 0)");
    await evaluate("dispatchEvent(new Event('pagehide'))");
    assert.equal(await evaluate(playingThemes + '.length'), 0);
    await evaluate("dispatchEvent(new Event('pageshow'))");
    await expectSound(playingThemes + '.length === 1');
    await activate('#sound-toggle');
    assert.equal(await evaluate(playingThemes + '.length'), 0);
    await navigate();
    assert.equal(await evaluate(node('#sound-toggle') + ".getAttribute('aria-pressed')"), 'false');
    for (const width of [320, 390]) {
      await layout(width, true);
      await visitView('reserve');
      assert.equal(await text('#gallery-mobile-title'), '候展区');
      const [title, menu, sound] = await evaluate(`['#gallery-mobile-title', '#gallery-menu-toggle', '#sound-toggle']
        .map(selector => document.querySelector(selector).getBoundingClientRect().toJSON())`);
      assert.ok(title.right <= menu.left && menu.right < sound.left);
      assert.ok(Math.abs(menu.top - sound.top) < 1);
      await visitView('aquarium');
      assert.ok(await evaluate("getComputedStyle(document.querySelector('#aquarium .tank-stats')).gridTemplateColumns.split(' ').length === 4"));
    }
    assert.deepEqual(errors, []);
    console.log(browser + ' passed aquarium smoke tests, responsive views, offline icons and audio.');
    await send('Browser.close');
  } finally {
    await closeSite?.();
    clearTimeout(watchdog);
    ws?.close();
    child.kill();
    // Only clean up the new disposable profile, never a user's regular browser data.
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('aquarium-qa-')) {
      await delay(300);
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}

run(process.argv[2] || 'Chrome').catch(error => { console.error(error); process.exitCode = 1; });

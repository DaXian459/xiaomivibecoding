// Run on Windows with: node tests/browser-smoke.cjs Edge (or Chrome) [--webgl] [--preview]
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
  const executable = executables[browser] || executables.Edge;
  assert.ok(executable && fs.existsSync(executable), 'Expected an installed Chrome or Edge');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aquarium-qa-'));
  const gpuFlags = process.argv.includes('--webgl')
    ? ['--enable-unsafe-swiftshader', '--use-angle=swiftshader']
    : ['--disable-gpu', '--disable-webgl'];
  const child = spawn(
    executable,
    [
      '--headless=new',
      '--no-first-run',
      '--disable-background-networking',
      '--disable-sync',
      ...gpuFlags,
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { windowsHide: true, stdio: 'ignore' },
  );
  const watchdog = setTimeout(() => {
    child.kill();
    process.exit(2);
  }, 180000);
  let ws;

  try {
    const file = path.join(profile, 'DevToolsActivePort');
    for (let i = 0; i < 150 && !fs.existsSync(file); i++) await delay(100);
    const port = fs.readFileSync(file, 'utf8').split('\n')[0].trim();
    const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    ws = new WebSocket(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
    await new Promise((ok, fail) => {
      ws.onopen = ok;
      ws.onerror = fail;
    });

    const pending = new Map();
    const errors = [];
    let sequence = 0;
    let loaded;

    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails);
      if (message.method === 'Page.loadEventFired') loaded?.();
      const request = pending.get(message.id);
      if (request) {
        pending.delete(message.id);
        if (message.error) request.fail(new Error(message.error.message));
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
      if (response.exceptionDetails) {
        throw new Error(response.exceptionDetails.exception?.description || 'Evaluation failed');
      }
      return response.result.value;
    }

    async function waitForSelector(selector, timeoutMs = 4000) {
      const start = Date.now();
      while (Date.now() - start < timeoutMs) {
        const exists = await evaluate(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
        if (exists) return;
        await delay(40);
      }
      throw new Error(`Timed out waiting for selector: ${selector}`);
    }

    async function navigate(url) {
      const ready = new Promise((resolve) => {
        loaded = resolve;
      });
      if (url) await send('Page.navigate', { url });
      else await send('Page.reload');
      await ready;
      await waitForSelector('#aquarium');
      await delay(60);
      assert.deepEqual(errors, []);
    }

    const save = () => evaluate("JSON.parse(localStorage.getItem('my-aquarium.save')).game");
    const node = (selector) => `document.querySelector(${JSON.stringify(selector)})`;
    const text = (selector) => evaluate(`${node(selector)}.textContent.trim()`);
    const click = async (selector) => {
      await evaluate(`${node(selector)}.click()`);
      await delay(25);
    };
    const layout = (width, height, mobile) =>
      send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile });

    async function visitView(id) {
      const selector = `.gallery-links a[href="#${id}"]`;
      await click(selector);
      for (let i = 0; i < 30 && (await evaluate(`${node(`#${id}`)}.hidden`)); i++) await delay(25);
      assert.equal(await evaluate(`${node(`#${id}`)}.hidden`), false);
      assert.equal(await evaluate("document.querySelectorAll('[data-view]:not([hidden])').length"), 1);
      assert.equal(await evaluate(`${node(selector)}.getAttribute('aria-current')`), 'page');
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    }

    async function expectTab(name) {
      const other = name === 'fish' ? 'shop' : 'fish';
      for (const id of [name, other]) {
        const active = id === name;
        assert.equal(await evaluate(`${node(`#${id}-tab`)}.getAttribute('aria-selected')`), String(active));
        assert.equal(await evaluate(`${node(`#${id}-panel`)}.getClientRects().length > 0`), active);
        assert.equal(await evaluate(`${node(`#${id}-tab`)}.tabIndex`), active ? 0 : -1);
      }
    }

    await send('Page.enable');
    await send('Runtime.enable');
    await send('Page.bringToFront');

    const vite = await import('vite');
    const site = process.argv.includes('--preview')
      ? await vite.preview({
          build: { outDir: process.env.AQUARIUM_DIST || 'dist' },
          preview: { host: '127.0.0.1', port: 0 },
        })
      : await vite.createServer({ server: { host: '127.0.0.1', port: 0 } });
    if (site.listen) await site.listen();
    closeSite = () => site.close();

    if (process.argv.includes('--webgl')) {
      await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `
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
          }`,
      });
    }

    await layout(1440, 900, false);
    await navigate(site.resolvedUrls.local[0]);

    // Optional visual capture mode for UI showcase screenshots
    const visualArg = process.argv.find((a) => a.startsWith('--visual-dir='));
    const visualDir = visualArg ? visualArg.slice('--visual-dir='.length) : process.env.AQUARIUM_VISUAL_DIR;
    if (visualDir) {
      fs.mkdirSync(visualDir, { recursive: true });
      const richSeed = await send('Page.addScriptToEvaluateOnNewDocument', {
        source: `(() => {
          const now = Date.now();
          const fish = [
            { id: 1, species: 'neon', x: 340, y: 260, angle: 0.08, hunger: 18, health: 100, growth: 100, adult: true },
            { id: 2, species: 'neon', x: 382, y: 282, angle: 0.05, hunger: 18, health: 100, growth: 100, adult: true },
            { id: 3, species: 'neon', x: 425, y: 254, angle: 0.10, hunger: 18, health: 100, growth: 100, adult: true, glow: true, glowColor: 'azure' },
            { id: 4, species: 'discus', x: 610, y: 315, angle: 3.05, hunger: 15, health: 100, growth: 100, adult: true, glow: true, glowColor: 'rose' },
            { id: 5, species: 'angel', x: 255, y: 270, angle: 0.14, hunger: 20, health: 100, growth: 100, adult: true },
            { id: 6, species: 'guppy', x: 520, y: 175, angle: -0.1, hunger: 20, health: 100, growth: 100, adult: true, glow: true, glowColor: 'jade' },
            { id: 7, species: 'panda', x: 475, y: 522, angle: 0.06, hunger: 20, health: 100, growth: 100, adult: true },
            { id: 8, species: 'oto', x: 745, y: 468, angle: 3.1, hunger: 20, health: 100, growth: 100, adult: true },
          ];
          localStorage.setItem('my-aquarium.save', JSON.stringify({
            version: 3,
            game: {
              tick: 1200 * 60, coins: 680, coinUnits: 0, water: 99.6, clean: 99.2,
              capacity: 20, tankCount: 2, nextId: 11,
              catalog: ['guppy', 'neon', 'discus', 'angel', 'panda', 'oto'],
              legacyTier: 4,
              exhibits: {
                school: [{ id: 1, species: 'neon', adult: true }, { id: 2, species: 'neon', adult: true }, { id: 3, species: 'neon', adult: true }],
                bottom: [{ id: 7, species: 'panda', adult: true }, { id: 8, species: 'oto', adult: true }],
              },
              feeder: true, filter: true, hall: 1, savedAt: now + 5000,
              breeding: [{ tank: 0, species: 'neon', seconds: 195 }],
              birthSeed: 1972, autoNursery: true, nurseryGlowOnly: false,
              readyAt: { feed: 0, water: 0, clean: 0 },
              fish,
              reserve: [
                { id: 9, species: 'guppy', x: 400, y: 220, angle: 0, hunger: 20, health: 100, growth: 100, adult: true, slot: 0, glow: true, glowColor: 'amber' },
                { id: 10, species: 'guppy', x: 420, y: 220, angle: 0, hunger: 20, health: 100, growth: 100, adult: true, slot: 1 },
              ],
              food: [],
            },
          }));
        })()`,
      });
      await navigate();
      await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: richSeed.identifier });
      await delay(900);

      const snap = async (name) => {
        const capture = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(
          path.join(visualDir, `${name}.png`),
          Buffer.from(capture.data, 'base64'),
        );
      };

      await snap('desktop-daylight');
      await evaluate(`document.querySelectorAll('.stage-light-pill')[2].click()`);
      await delay(350);
      await snap('desktop-sunset');
      await evaluate(`document.querySelectorAll('.stage-light-pill')[3].click()`);
      await delay(350);
      await snap('desktop-moonlight');
      await evaluate(`document.querySelectorAll('.stage-light-pill')[0].click()`);
      await visitView('marine');
      await delay(500);
      await snap('desktop-marine');
      await visitView('collection');
      await delay(300);
      await snap('desktop-collection');

      await layout(390, 844, true);
      await visitView('aquarium');
      await delay(400);
      await snap('mobile-aquarium');

      await send('Browser.close');
      return;
    }

    // 1. WebGL2 / Fallback & Resource Stability Check
    if (process.argv.includes('--webgl')) {
      const visible = "document.querySelector('.tank-gl[data-renderer^=webgl]')?.hidden === false";
      for (let i = 0; i < 100 && !(await evaluate(visible)); i++) await delay(50);
      assert.ok(await evaluate(visible), 'WebGL2 draws the freshwater tank');

      await visitView('reserve');
      await visitView('aquarium');
      await delay(250);
      const initialResources = await evaluate('resources');
      for (let i = 0; i < 3; i++) {
        await visitView('marine');
        await visitView('aquarium');
        await delay(80);
      }
      assert.deepEqual(await evaluate('resources'), initialResources, 'Zero WebGL texture leaks across view switches');

      // Verify WebGL context loss smoothly falls back to Canvas 2D
      await evaluate("document.querySelector('.tank-gl').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()");
      for (let i = 0; i < 40 && (await evaluate(visible)); i++) await delay(50);
      assert.equal(await evaluate(visible), false);
    }

    // 2. Mobile Host Safe-Area & Bottom Glass Dock Verification (<= 760px)
    await layout(390, 844, true);
    await delay(100);
    const mobileMetrics = await evaluate(`(() => {
      const title = document.querySelector('#gallery-mobile-title').getBoundingClientRect();
      const sound = document.querySelector('#sound-toggle').getBoundingClientRect();
      const nav = document.querySelector('#gallery-nav').getBoundingClientRect();
      return {
        titleTop: title.top,
        soundTop: sound.top,
        navBottom: nav.bottom,
        innerHeight: window.innerHeight,
        noHorizontalOverflow: document.documentElement.scrollWidth <= window.innerWidth,
      };
    })()`);
    assert.ok(mobileMetrics.titleTop >= 64, `Expected mobile title top >= 64px for Xiaomi host bar, got ${mobileMetrics.titleTop}`);
    assert.ok(mobileMetrics.soundTop >= 64, `Expected mobile sound button top >= 64px, got ${mobileMetrics.soundTop}`);
    assert.ok(mobileMetrics.navBottom <= mobileMetrics.innerHeight, 'Bottom dock fits inside viewport');
    assert.ok(mobileMetrics.noHorizontalOverflow);

    // 3. Core Economy, Tabs, Shop Purchase, Care & Marine Reef View
    await layout(1440, 900, false);
    await visitView('aquarium');
    assert.equal(await text('#income-rate'), '10.0');
    assert.equal(await evaluate("document.querySelectorAll('#shop-list button').length"), 66);
    await expectTab('fish');

    await click('#shop-tab');
    await expectTab('shop');
    await evaluate(`${node('#shop-tab')}.focus()`);
    for (const [key, expected] of [
      ['ArrowRight', 'fish'],
      ['ArrowLeft', 'shop'],
      ['Home', 'fish'],
      ['End', 'shop'],
    ]) {
      await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key });
      await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key });
      await delay(20);
      await expectTab(expected);
    }

    await click('[aria-label^="购买霓虹灯鱼"]');
    assert.equal(await text('#income-rate'), '16.3');
    await click('#fish-tab');
    assert.equal(await evaluate("document.querySelectorAll('#fish-list .fish-card').length"), 3);

    await click('#feed');
    assert.equal((await save()).food.length, 3);

    // Visit newly exposed Marine Coral Reef View
    await visitView('marine');
    assert.equal(await text('#marine-fish-count'), '6');
    assert.equal(await text('#marine-species-count'), '3');
    await click('#marine-feed');
    assert.match(await text('#marine-feedback'), /3 粒鱼食/);

    // 4. Debug Sandbox Isolation
    await visitView('aquarium');
    await click('#debug-toggle');
    await click('#debug-pause');
    await click('#debug-growth');
    await click('#debug-step');
    assert.equal(await text('#debug-adults'), '3');
    await click('#debug-coins');
    await click('#debug-coins');
    await visitView('operations');
    await click('#investments button');
    assert.equal(await text('#investments button'), '已安装');
    await visitView('aquarium');
    await click('#debug-toggle');
    assert.equal((await save()).feeder, false);
    assert.equal(await text('#income-rate'), '16.3');

    // 5. Legacy v1 Save Migration, Transfers, Sale & Offline Return Settlement
    const live = await save();
    const ids = ['neon', 'neon', 'neon', 'panda', 'oto', 'guppy', 'zebra', ...Array(5).fill('guppy')];
    const legacy = {
      tick: 0,
      coins: 1500,
      water: 100,
      clean: 100,
      adultCount: 7,
      food: [],
      readyAt: { feed: 0, clean: 0, water: 0 },
      fish: ids.map((species, i) => ({
        ...live.fish[0],
        species,
        id: i + 1,
        adult: i < 7,
        growth: i < 7 ? 100 : 0,
        healthySteps: 90,
      })),
    };
    const seed = await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('my-aquarium.save', ${JSON.stringify(JSON.stringify({ version: 1, game: legacy }))})`,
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
    assert.equal(await text('#reserve-count'), '1');

    await evaluate(
      "dispatchEvent(new Event('pagehide')); const clock = Date.now.bind(Date); Date.now = () => clock() + 36000000; dispatchEvent(new Event('pageshow'))",
    );
    await delay(50);
    assert.match(await text('#return-results'), /120 分/);
    const settledCoins = (await save()).coins;
    await evaluate("dispatchEvent(new Event('pageshow'))");
    assert.equal((await save()).coins, settledCoins);

    await visitView('reserve');
    await click('#reserve #sale-toggle');
    await click('#reserve-list .sale-choice input');
    assert.match(await text('#sale-preview'), /已选 1 条 · 售价 25 金币/);
    await click('#reserve #sell-selected');
    assert.equal((await save()).reserve.length, 0);

    // 6. Audio User-Gesture & Visibility Pause Check
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `
        window.audioPlayers = [];
        const NativeAudio = window.Audio;
        window.Audio = function(...args) {
          const player = new NativeAudio(...args);
          window.audioPlayers.push(player);
          return player;
        };`,
    });
    async function activateWithKey(selector) {
      await evaluate(`${node(selector)}.focus()`);
      for (const type of ['keyDown', 'keyUp']) {
        await send('Input.dispatchKeyEvent', {
          type,
          key: ' ',
          code: 'Space',
          windowsVirtualKeyCode: 32,
        });
      }
    }

    await navigate();
    assert.equal(await evaluate('audioPlayers.length'), 0);
    await activateWithKey('#sound-toggle');
    for (let i = 0; i < 60; i++) {
      const ok = await evaluate("audioPlayers.some(a => a.loop && !a.paused && a.src.endsWith('freshwater.ogg'))");
      if (ok) break;
      await delay(40);
    }
    assert.ok(await evaluate("audioPlayers.some(a => a.loop && !a.paused && a.src.endsWith('freshwater.ogg'))"));
    await evaluate("dispatchEvent(new Event('pagehide'))");
    assert.equal(await evaluate('audioPlayers.filter(a => a.loop && !a.paused).length'), 0);
    await activateWithKey('#sound-toggle');

    assert.deepEqual(errors, []);
    console.log(`${browser} passed engineered v2 smoke tests (WebGL2/2D, 5 views, safe-area, migration, audio).`);
    await send('Browser.close');
  } finally {
    await closeSite?.();
    clearTimeout(watchdog);
    ws?.close();
    child.kill();
    if (path.dirname(profile) === path.resolve(os.tmpdir()) && path.basename(profile).startsWith('aquarium-qa-')) {
      await delay(300);
      fs.rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}

run(process.argv[2] || 'Edge').catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

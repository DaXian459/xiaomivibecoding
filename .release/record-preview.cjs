// Run on Windows with: node tests/browser-smoke.cjs Chrome (or Edge).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');

const executables = {
  Chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  Edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
};

async function run(browser) {
  const executable = executables[browser];
  assert.ok(executable && fs.existsSync(executable), 'Expected an installed Chrome or Edge');
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'aquarium-qa-'));
  const child = spawn(executable, ['--headless=new', '--no-first-run', '--disable-background-networking',
    '--disable-sync', '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
    { windowsHide: true, stdio: 'ignore' });
  const watchdog = setTimeout(() => { child.kill(); process.exit(2); }, 60000);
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
    await send('Emulation.setDeviceMetricsOverride', {
      width: 540, height: 720, deviceScaleFactor: 2, mobile: true
    });
    await send('Emulation.setTouchEmulationEnabled', {enabled: true});
    await navigate('http://127.0.0.1:8178/index.html');
    const seeded = await evaluate(`(() => {
      const key = 'my-aquarium.save';
      const snapshot = JSON.parse(localStorage.getItem(key));
      const game = snapshot.game;
      const template = game.fish[0];
      const species = ['guppy', 'neon', 'ember'];
      game.fish = Array.from({ length: Math.min(game.capacity, 12) }, (_, i) => ({
        ...template, id: i + 1, species: species[i % species.length], adult: true,
        growth: 100, hunger: 25, x: 130 + (i * 137) % 700,
        y: 115 + (i * 89) % 350, angle: i % 2 === 0 ? .2 : 3.1,
        colorVariant: i % 4
      }));
      game.catalog = species;
      game.nextId = game.fish.length + 1;
      return JSON.stringify(snapshot);
    })()`);
    await send('Page.addScriptToEvaluateOnNewDocument', {source: 'localStorage.setItem("my-aquarium.save",' + JSON.stringify(seeded) + ')'});
    await navigate();
    await delay(500); console.log(await text('#storage-notice'), (await save()).fish.length);
    await evaluate("document.getElementById('debug-toggle').style.display = 'none'");
    await delay(400);
    const frames = path.join(__dirname, 'video-frames');
    fs.mkdirSync(frames, {recursive: true});
    const feed = await evaluate(`(() => {
      const r = document.querySelector('#tank').getBoundingClientRect();
      return { x: Math.round(r.left + r.width * .55), y: Math.round(r.top + r.height * .35) };
    })()`);
    assert.equal(await evaluate(`document.elementFromPoint(${feed.x},${feed.y})?.id`), 'tank');
    const fps = 15;
    const start = performance.now();
    for (let i = 0; i < 135; i++) {
      const wait = start + i * 1000 / fps - performance.now();
      if (wait > 0) await delay(wait);
      if (i === 28 || i === 87) await touchAt(feed);
      const frame = await send('Page.captureScreenshot', {format: 'jpeg', quality: 91});
      fs.writeFileSync(path.join(frames, String(i).padStart(4, '0') + '.jpg'), Buffer.from(frame.data, 'base64'));
    }
    console.log('Captured ' + 135 + ' frames at ' + fps + ' fps.');
    await send('Browser.close');
  } finally {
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







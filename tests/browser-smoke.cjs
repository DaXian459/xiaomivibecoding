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
    const layout = (width, mobile) => send('Emulation.setDeviceMetricsOverride',
      { width, height: 844, deviceScaleFactor: 1, mobile });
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
    await navigate(pathToFileURL(path.resolve(__dirname, '../index.html')).href);
    assert.equal(await text('#income-rate'), '10');
    assert.equal(await evaluate("document.querySelectorAll('#shop-list button').length"), 13);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await expectTab('fish');
    const shopPoint = await evaluate("document.querySelector('#shop-tab').scrollIntoView({block:'center'});" +
      "const box = document.querySelector('#shop-tab').getBoundingClientRect(); ({x:box.x + box.width/2, y:box.y + box.height/2})");
    await send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [shopPoint] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expectTab('shop');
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
    assert.equal(await text('#income-rate'), '16.25', JSON.stringify(await evaluate(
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
    await click('#investments button');
    assert.equal(await text('#investments button'), '已安装');
    await click('#fish-list .transfer');
    assert.equal(await text('#reserve-count'), '1');
    await click('#sale-toggle');
    await click('#select-display');
    assert.match(await text('#sale-preview'), /已选 2 条/);
    await click('#sell-selected');
    assert.match(await text('#sale-receipt'), /已出售 2 条鱼/);
    await click('#debug-toggle');
    assert.equal((await save()).feeder, false);
    assert.equal(await text('#reserve-count'), '0');
    assert.equal(await text('#income-rate'), '16.25');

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
    assert.equal(await text('#catalog-count'), '5 / 13');
    assert.match(await text('#school-tag'), /霓虹灯鱼/);
    await click('#fish-list .transfer');
    await click('#shop-tab');
    await click('[aria-label^="购买七彩神仙鱼"]');
    assert.equal((await save()).fish.at(-1).id, 13);
    await navigate();
    assert.equal((await save()).reserve[0].id, 1);
    await click('#fish-list .transfer');
    await click('#reserve-list .transfer');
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
    await click('#select-display');
    await click('#sale-toggle');
    assert.equal((await save()).coins, settled);
    await click('#sale-toggle');
    assert.ok(await evaluate(node('#sell-selected') + '.disabled'));
    await click('.reserve-section summary');
    await click('#reserve-list .sale-choice input');
    assert.match(await text('#sale-preview'), /已选 1 条 · 售价 25 金币/);
    const beforeSale = await save();
    await click('#sell-selected');
    const afterSale = await save();
    assert.equal(afterSale.coins, beforeSale.coins + 25);
    assert.deepEqual(afterSale.reserve, []);
    assert.deepEqual(afterSale.exhibits, beforeSale.exhibits);
    await navigate();
    assert.equal((await save()).reserve.length, 0);
    await layout(1280, false);
    await click('#shop-tab');
    await expectTab('shop');
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    assert.deepEqual(errors, []);
    console.log(browser + ' passed file startup, keyboard, layout, debug isolation, v1 migration, exhibits, transfers and offline recovery.');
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

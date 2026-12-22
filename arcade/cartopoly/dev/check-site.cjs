const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const { dirname, join, resolve } = require('node:path');
const { runInNewContext } = require('node:vm');
const { startBrowser } = require('./browser.cjs');
const { startStack } = require('./stack.cjs');
const { hitTest } = require('./hit-test.cjs');

const root = resolve(__dirname, '../../..');
const shots = join(__dirname, 'shots/live/v4');
const cartopoly = '/arcade/cartopoly/';
const hit = (selector) => `(${hitTest})(document.querySelector(${JSON.stringify(selector)}))`;

async function save(page, file) {
  const path = join(shots, file + '.png');
  mkdirSync(dirname(path), { recursive: true });
  const dimensions = await page.evaluate('[screen.width, screen.height]');
  let data;
  try {
    data = await page.screenshot();
  } catch {
    data = (await page.call('Page.captureScreenshot', { format: 'png', fromSurface: false })).data;
  }
  const png = Buffer.from(data, 'base64');
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], dimensions, file);
  writeFileSync(path, png);
}

async function near(page, selector, minimum = 0) {
  const measurement = await page.evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    if (!node) return null;
    node.scrollIntoView({ block: 'nearest' });
    const { width, height } = node.getBoundingClientRect();
    return [(${hitTest})(node), Math.min(width, height)];
  })()`);
  assert.ok(measurement?.[0], `${selector} centre is reachable`);
  assert.ok(measurement[1] >= minimum, `${selector} minimum target ${measurement[1]}px < ${minimum}px`);
  return measurement[1];
}

async function checkHome(page, name, width, height) {
  await page.wait(hit('#create-room'));
  const actions = ['#create-room', '#join-room [name="code"]', '#join-room button', '.room-guest [name="name"]',
    '.room-guest button', '.room-help-link', '#site-bar .nav-avatar', '#site-bar .nav-menu-btn'];
  // Full screen is offered on the game board only, not on the start page.
  await page.wait(`document.getElementById('header-fullscreen')?.hidden === true`, `${width}x${height} start page hides full screen`);
  for (const action of actions) {
    await page.wait(hit(action), `${width}×${height} ${action}`);
    await near(page, action, 44);
  }
  assert.equal(await page.evaluate(`[...document.querySelectorAll('[data-fullscreen]')].filter(node => (${hitTest})(node)).length`), 0,
    'no full screen button on the start page');
  await save(page, `site/${name}-${width}x${height}`);
  await page.click('.room-help-link');
  await near(page, '#room-help', 44);
  await save(page, `site/${name}-help-${width}x${height}`);
  await page.click('#room-help button');
}

async function checkSiteMenu(page, url, name, width, height) {
  await page.wait(hit('.nav-menu-btn'), `${url} menu at ${width}x${height}`);
  await near(page, '.nav-menu-btn', 44);
  await page.click('.nav-menu-btn');
  await near(page, '#cartofia-menu');
  const current = await page.evaluate("document.querySelector('.site-menu-current').textContent");
  assert.ok(current.trim(), `${url} labels the current page`);
  assert.ok(await page.evaluate(`(${hitTest})(document.querySelector('.site-menu-current'))`), `${url} current page label is unobstructed`);
  for (const target of ['.site-menu-close', '#cartofia-menu a[href="/"]', '#cartofia-menu a[href="/arcade/"]',
    '#cartofia-menu a[href="/minecraft/"]', '#cartofia-menu a[href="/forum/"]', '#cartofia-menu .has-soon',
    '#cartofia-menu .site-menu-account', '.site-menu-install']) {
    await near(page, target, 44);
  }
  assert.ok(await page.evaluate(`(() => {
    const { top, bottom, left, right } = document.querySelector('.site-menu').getBoundingClientRect();
    return top >= 0 && left >= 0 && bottom <= innerHeight && right <= innerWidth;
  })()`));
  await page.evaluate("document.querySelector('.site-menu').scrollTop = 0");
  await save(page, `site/${name}-menu-${width}x${height}`);
  await page.click('.site-menu-close');
  assert.equal(await page.evaluate(hit('#cartofia-menu')), false);
}

async function checkInstall(page, origin) {
  await page.resize(390, 844, true);
  await page.navigate(origin);
  await page.click('.nav-menu-btn');
  for (const [agent, expected] of [
    ['Mozilla/5.0 (Linux; Android 13) Chrome/120', 'In Chrome, open the menu, then tap Install app.'],
    ['Mozilla/5.0 (iPhone) Safari/605', 'In Safari, tap Share, then Add to Home Screen.'],
  ]) {
    await page.call('Network.setUserAgentOverride', { userAgent: agent });
    await page.click('.site-menu-install');
    assert.equal(await page.evaluate('document.querySelector(".site-menu-install-help").textContent'), expected);
    await near(page, '.site-menu-install-help');
  }
  await page.evaluate(`(() => {
    const event = new Event('beforeinstallprompt', { cancelable: true });
    event.prompt = async () => { window.installOpened = true; };
    event.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(event);
  })()`);
  await page.click('.site-menu-install');
  await page.wait(`window.installOpened && !${hit('.site-menu-install')}`);
  await page.click('.site-menu-close');
  await page.evaluate("Object.defineProperty(navigator, 'standalone', { configurable: true, value: true })");
  await page.click('.nav-menu-btn');
  assert.equal(await page.evaluate(hit('.site-menu-install')), false);
  await page.click('.site-menu-close');
}

async function checkWorkerRouting() {
  const handlers = {};
  const origin = 'https://cartofia.test';
  const networkPage = {};
  const offlinePage = {};
  const requests = [];
  let online = true;
  let cacheReads = 0;
  runInNewContext(readFileSync(join(root, 'sw.js'), 'utf8'), {
    URL,
    self: { location: { origin }, addEventListener: (name, listener) => { handlers[name] = listener; } },
    fetch: async (request, options) => {
      requests.push(request);
      assert.equal(options.cache, 'no-store');
      if (!online) throw new Error('Network disconnected');
      return networkPage;
    },
    caches: { open: async () => ({ match: async (path) => {
      assert.equal(path, '/offline.html');
      cacheReads++;
      return offlinePage;
    } }) },
  });

  const respond = request => {
    let response;
    handlers.fetch({ request, respondWith: result => { response = result; } });
    return response;
  };
  for (const [mode, path] of [['cors', '/assets/site.js'], ['no-cors', '/assets/site.css'],
    ['no-cors', '/assets/icons/icon-192.png'], ['cors', '/api/auth/me'], ['same-origin', '/arcade/'],
    ['websocket', '/ws/rooms/cartopoly'], ['navigate', '/api/auth/me']]) {
    assert.equal(respond({ mode, method: 'GET', url: origin + path }), undefined, `${path} bypasses the worker`);
  }
  assert.deepEqual(requests, []);
  const navigation = { mode: 'navigate', method: 'GET', url: origin + '/arcade/' };
  assert.equal(await respond(navigation), networkPage);
  assert.deepEqual(requests, [navigation]);
  assert.equal(cacheReads, 0);
  online = false;
  assert.equal(await respond(navigation), offlinePage);
  assert.equal(cacheReads, 1);
}

async function checkWorkerInvites() {
  const handlers = {};
  const origin = 'https://cartofia.test';
  const delivered = [];
  const visited = [];
  let windows = [];
  runInNewContext(readFileSync(join(root, 'sw.js'), 'utf8'), {
    URL,
    self: {
      location: { origin },
      addEventListener: (name, listener) => { handlers[name] = listener; },
      registration: { showNotification: async (title, options) => delivered.push({ title, options }) },
      clients: {
        matchAll: async () => windows,
        openWindow: async url => visited.push(url),
      },
    },
  });

  function emit(type, event) {
    let completion;
    handlers[type]({ ...event, waitUntil: promise => { completion = promise; } });
    return completion;
  }

  const link = '/arcade/cartopoly/?join=ABCD';
  const invite = { kind: 'game_invite', inviter: 'Stefan', game_name: 'Cartopoly', link, created_at: new Date().toISOString() };
  await emit('push', { data: { json: () => invite } });
  assert.equal(delivered.length, 1);
  const { options } = delivered[0];
  assert.equal(options.body, 'Stefan invited you to play Cartopoly');
  assert.equal(options.actions[0].title, 'Join');
  assert.equal(options.data.link, link);
  for (const invalid of [{ ...invite, created_at: new Date(0).toISOString() }, { ...invite, link: `https://elsewhere.test${link}` }]) {
    assert.equal(emit('push', { data: { json: () => invalid } }), undefined);
  }
  let closed = 0;
  const notification = { data: options.data, close: () => closed++ };
  await emit('notificationclick', { notification, action: 'join' });
  const target = origin + link;
  assert.deepEqual(visited, [target]);
  let focused = 0;
  const joinTab = { url: target, focus: async () => focused++ };
  windows = [joinTab];
  await emit('notificationclick', { notification });
  windows = [{ url: origin + '/account/', navigate: async url => { visited.push(url); return joinTab; } }];
  await emit('notificationclick', { notification });
  assert.equal(closed, 3);
  assert.equal(focused, 2);
  assert.deepEqual(visited, [target, target]);
  console.log('PASS worker invites: Join display, expiry, same-origin links and all 3 navigation paths');
}

async function checkWorker(page, stack) {
  await page.navigate(stack.origin);
  await page.wait("navigator.serviceWorker.controller?.scriptURL.endsWith('/sw.js')");
  await page.call('Network.setCacheDisabled', { cacheDisabled: true });
  assert.deepEqual(await page.evaluate(`(async () => {
    const requests = await (await caches.open('cartofia-offline-v1')).keys();
    return requests.map(request => new URL(request.url).pathname);
  })()`), ['/offline.html']);
  await page.navigate(stack.origin + '/arcade/');
  await page.wait(hit('.nav-menu-btn'));
  assert.match(await page.evaluate('document.title'), /Arcade/);
  assert.equal(await page.evaluate("fetch('/assets/site.css?v=8').then(response => response.ok)"), true);
  await stack.close();
  const endpoints = ['/assets/site.css?v=8', '/assets/site.js?v=12', '/assets/icons/icon-192.png', '/api/auth/me', '/minecraft/'];
  assert.deepEqual(await page.evaluate(`Promise.all(${JSON.stringify(endpoints)}.map(url => fetch(url).then(() => false, () => true)))`),
    endpoints.map(() => true), 'Non-navigation requests fail with the server removed');
  await page.navigate(stack.origin + '/minecraft/');
  await page.wait(hit('main button'));
  assert.equal(await page.evaluate('document.querySelector("h1").textContent'), "You're offline");
  await near(page, 'main button', 44);
  await save(page, 'site/offline-390x844');
  console.log(`PASS worker: 1 cached URL, online navigation from server, ${endpoints.length} non-navigation fetches bypassed, offline navigation fallback`);
}

async function main() {
  await checkWorkerRouting();
  await checkWorkerInvites();
  const browser = await startBrowser();
  const stack = await startStack();
  try {
    const files = execFileSync('git', ['ls-files', '*.html', ':!arcade/ludo/**', ':!**/dev/**'], { cwd: root, encoding: 'utf8' }).trim().split(/\r?\n/);
    let menus = 0;
    for (const file of files) {
      const source = readFileSync(join(root, file), 'utf8');
      assert.match(source, /rel="manifest" href="\/manifest\.webmanifest"/, file);
      assert.match(source, /name="apple-mobile-web-app-title" content="Cartofia"/, file);
      const url = '/' + file.replace(/(^|\/)index\.html$/, '$1');
      const name = file.replace(/\.html$/, '').replaceAll('/', '-');
      const page = await browser.newPage();
      try {
        if (url === '/account/profile/') await page.navigate(stack.origin + '/__dev/login/Site Check');
        const sizes = url === cartopoly ? [[390, 844], [915, 412], [667, 375]] : [[390, 844], [915, 412]];
        for (const [width, height] of sizes) {
          await page.resize(width, height, true);
          await page.navigate(stack.origin + url);
          await page.wait('document.readyState === "complete"');
          if (url === cartopoly) await checkHome(page, name, width, height);
          else await save(page, `site/${name}-${width}x${height}`);
          if (/assets\/site\.js\?v=\d+/.test(source) && /class="nav-links\b/.test(source)) {
            await checkSiteMenu(page, url, name, width, height);
            menus++;
          }
        }
      } finally {
        await page.dispose();
      }
    }
    assert.ok(menus > 0, 'phone menus were checked');
    const page = await browser.newPage();
    await checkInstall(page, stack.origin);
    await checkWorker(page, stack);
    console.log(`PASS ${files.length} editable page manifests, ${menus} phone menus, 3 start layouts, native and fallback install flows`);
  } finally {
    await Promise.all([browser.close(), stack.close()]);
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });

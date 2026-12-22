// Run with Node.js and an installed Chrome, Edge, or Chromium. CHROMIUM_PATH overrides discovery.
// Set CHROMIUM_NO_SANDBOX=1 if running inside a sandbox that prevents Chromium's own sandbox from starting.
// Pass --social-only to exercise the social previews without rewriting the existing theme screenshots.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { assertBoardLayout, assertOwnership, assertTextLayout, assertVisibility } = require('./visibility.cjs');
const { assertCustomProperties, assertPrices, assertSocialPanels, priceSizes, socialSizes } = require('./interface.cjs');
const { hitTest } = require('./hit-test.cjs');
const { setTimeout: delay } = require('node:timers/promises');
const { pathToFileURL } = require('node:url');
const { themes, defaultThemeId } = require('../themes.js');
const { easterSunday, seasonIncludes } = require('../theme-dates.js');
const { checkBuild } = require('./stamp-build.cjs');

checkBuild();

const boardViews = ['board', 'trade', 'property', 'results'];
const socialOnly = process.argv.includes('--social-only');
const verifyOnly = process.argv.includes('--verify-only');
const pawnPreview = process.env.CARTOPOLY_PAWN_PREVIEW;
const pawnQuery = pawnPreview ? `?${new URLSearchParams({ pawns: pawnPreview })}` : '';
const live = process.argv.includes('--live');
const sizes = [[1280, 800], [390, 844], [844, 390]];
const liveSizes = [[1280, 800], [1366, 768], [1920, 1080], [1024, 768], [390, 844], [844, 390], [915, 412]];
const capturedSizes = new Set(['1280x800', '915x412']);
const liveOut = join(__dirname, 'shots', 'live', 'v4', 'game', 'themes');
const out = join(__dirname, 'shots', 'themes');
const socialOut = join(__dirname, 'shots', 'social');
const aa = 4.5;
const previewYear = 2026;
const tileLabels = '.square-name, .square-price, .square-lock > span, .portrait-price';
const browser = process.env.CHROMIUM_PATH || [
  ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
    .flatMap((dir) => [join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
  '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync);

function connect(profile) {
  const extraFlags = process.env.CHROMIUM_NO_SANDBOX === '1' ? ['--no-sandbox'] : [];
  const child = spawn(browser, ['--headless', '--disable-gpu', '--disable-background-networking',
    '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--remote-debugging-pipe', `--user-data-dir=${profile}`, ...extraFlags, 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
  const pending = new Map();
  let id = 0;
  let buffer = '';
  let diagnostic = '';
  let failure;
  child.stderr.on('data', (chunk) => { diagnostic = (diagnostic + chunk).slice(-4000); });
  const closed = new Promise((done) => child.once('close', done));
  const fail = (error) => {
    failure = error;
    for (const { reject } of pending.values()) reject(error);
    pending.clear();
  };
  child.on('error', fail);
  child.stdio[3].on('error', fail);
  child.once('exit', (code) => fail(new Error(`Chromium exited (${code}). ${diagnostic}`)));
  child.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) !== -1) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      const request = pending.get(message.id);
      if (!request) continue;
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  });
  async function send(method, params = {}, sessionId) {
    if (failure) throw failure;
    const requestId = ++id;
    const promise = new Promise((resolve, reject) => pending.set(requestId, { resolve, reject }));
    const timeout = setTimeout(() => pending.get(requestId)?.reject(new Error(`Chromium timed out at ${method}`)), 20_000);
    child.stdio[3].write(JSON.stringify({ id: requestId, method, params, sessionId }) + '\0');
    try { return await promise; }
    finally { clearTimeout(timeout); pending.delete(requestId); }
  }
  async function close() {
    const timeout = setTimeout(() => child.kill(), 3000);
    await send('Browser.close').catch(() => {});
    await closed;
    clearTimeout(timeout);
  }
  return { send, close };
}

async function openTab(send, browserContextId) {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const call = (method, params) => send(method, params, sessionId);
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(result.description || exceptionDetails.text);
    return result.value;
  };
  await call('Network.enable');
  await call('Network.setBlockedURLs', { urls: ['http://*', 'https://*'] });
  await call('Page.enable');

  async function waitFor(expression) {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return;
      await delay(30);
    }
    throw new Error(`Mockup did not become ready: ${expression}`);
  }
  async function load(date, view = 'board', run) {
    const url = pathToFileURL(join(__dirname, 'mockup.html'));
    url.searchParams.set('date', date);
    if (pawnPreview) url.searchParams.set('pawns', pawnPreview);
    if (run) url.searchParams.set('check', run);
    url.hash = view;
    const result = await call('Page.navigate', { url: url.href });
    if (result.errorText) throw new Error(result.errorText);
    await waitFor(`location.href === ${JSON.stringify(url.href)} && document.readyState === 'complete' &&
      document.getElementById('preview-state')?.value === ${JSON.stringify(view)}`);
    await evaluate(`document.fonts.ready.then(() => true)`);
  }
  const screenshot = async () => (await call('Page.captureScreenshot', { format: 'png' })).data;
  return { call, evaluate, load, screenshot, waitFor };
}

function pickerSnapshot() {
  const picker = document.getElementById('board-palette');
  return {
    active: document.body.dataset.palette,
    selected: picker.value,
    available: Array.from(picker.options).slice(1).map(({ value }) => value),
  };
}

function chooseTheme(id) {
  const picker = document.getElementById('board-palette');
  picker.value = id;
  picker.dispatchEvent(new Event('change', { bubbles: true }));
}

async function assertBoardFonts(tab, theme) {
  const expected = [['.square-name', 'Nunito'], ['.board-wordmark', theme.id === 'spud-farm' ? 'Baloo 2' : 'Lilita One']];
  const available = await tab.evaluate(`(async () => {
    const checks = await Promise.all(${JSON.stringify(expected)}.map(async ([selector, family]) => {
      const { fontFamily, fontSize, fontWeight } = getComputedStyle(document.querySelector(selector));
      const primary = fontFamily.split(',')[0].replaceAll('"', '').trim();
      const faces = await document.fonts.load(fontWeight + ' ' + fontSize + ' "' + family + '"');
      return primary === family && faces.some(face => face.status === 'loaded');
    }));
    await document.fonts.ready;
    return checks;
  })()`);
  for (const [index, [selector, family]] of expected.entries()) {
    assert.ok(available[index], `${theme.name} loads its local ${family} font for ${selector}`);
  }
}

async function assertChristmasCentre(tab) {
  const surfaces = await tab.evaluate(`(() => {
    const scene = getComputedStyle(document.querySelector('.bank')).backgroundImage;
    const tree = getComputedStyle(document.querySelector('.banker')).backgroundImage;
    return { scene, tree };
  })()`);
  assert.match(surfaces.scene, /christmas\/snow-scene\.svg/);
  assert.match(surfaces.tree, /christmas\/tree\.svg/);
}

function inspectThemeTiles(defaultPalette) {
  const board = document.querySelector('.board');
  const tileParts = ['.square-name', '.square-role', '.square-art', '.square-price', '.square-footer',
    '.square-group', '.square-owner'];
  function paint(node, pseudo = null) {
    if (!node) return null;
    const style = getComputedStyle(node, pseudo);
    return [style.backgroundColor, style.backgroundImage, style.color, style.borderColor, style.boxShadow, style.filter];
  }
  const tiles = [...board.querySelectorAll('.square')];
  function snapshot() {
    return tiles.map(tile => [
      paint(tile), ...tileParts.map(part => paint(tile.querySelector(part))),
      paint(tile, '::after'), paint(tile.querySelector('.square-owner'), '::after'),
    ]);
  }
  const current = snapshot();
  const { palette, decorations } = document.body.dataset;
  const page = paint(document.body);
  document.body.dataset.palette = defaultPalette;
  document.body.dataset.decorations = '';
  const baseline = snapshot();
  const baselinePage = paint(document.body);
  document.body.dataset.palette = palette;
  document.body.dataset.decorations = decorations;

  const accents = [...board.querySelectorAll('.board-rim-accent')]
    .filter(node => node.checkVisibility());
  const obstacles = [...board.querySelectorAll('.square-name, .square-price, .square-owner, .board-piece')]
    .filter(node => node.checkVisibility());
  const overlaps = [];
  for (const accent of accents) {
    const a = accent.getBoundingClientRect();
    for (const node of obstacles) {
      const b = node.getBoundingClientRect();
      if (Math.min(a.right, b.right) > Math.max(a.left, b.left) &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top)) {
        overlaps.push(`${accent.dataset.rimSide} intersects ${node.className} at space ${node.closest('.square')?.dataset.space}`);
      }
    }
  }
  return {
    tiles: tiles.length,
    changedTiles: tiles.filter((_, index) => JSON.stringify(current[index]) !== JSON.stringify(baseline[index]))
      .map(tile => tile.dataset.space),
    samePage: JSON.stringify(page) === JSON.stringify(baselinePage),
    accentComparisons: accents.length * obstacles.length,
    overlaps,
  };
}

async function assertChristmasTwinkle(tab) {
  const animations = `document.getAnimations().filter(({ animationName }) =>
    animationName === 'christmas-twinkle').length`;
  assert.equal(await tab.evaluate(animations), 4, 'Warm lights twinkle on all four sides');
  await tab.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  assert.equal(await tab.evaluate(animations), 0, 'Reduced motion stops the twinkle');
  assert.equal(await tab.evaluate(`[...document.querySelectorAll('.board-rim-accent')].filter(node =>
    getComputedStyle(node, '::after').backgroundImage !== 'none').length`), 4, 'Warm lights stay visible');
  await tab.call('Emulation.setEmulatedMedia', { features: [] });
}

function recordTileLabels(highlightGroup, selector) {
  const labels = [];
  const tiles = [...document.querySelectorAll('.board .square')];
  const bottomEdge = document.querySelector('.preview-dock').getBoundingClientRect().top;
  for (const tile of tiles) {
    const selected = Number(tile.dataset.space) % 4 === highlightGroup;
    tile.classList.toggle('selected', selected);
    if (highlightGroup !== null && !selected) continue;
    for (const label of tile.querySelectorAll(selector)) {
      if (!label.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      const bounds = label.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(label);
      const lines = [...range.getClientRects()].map(({ left, right, top, bottom }) => ({
        left: Math.max(left, bounds.left), right: Math.min(right, bounds.right),
        top: Math.max(top, bounds.top), bottom: Math.min(bottom, bounds.bottom, bottomEdge),
      })).filter(({ left, right, top, bottom }) => right > left && bottom - top >= 2);
      if (!lines.length) continue;
      labels.push({ tile: tile.dataset.space, text: label.innerText.trim(), color: getComputedStyle(label).color, lines });
    }
  }
  return labels;
}

async function measureTileLabels(labels, foregroundPng, backgroundPng) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  async function readPixels(png) {
    const image = new Image();
    image.src = `data:image/png;base64,${png}`;
    await image.decode();
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    ctx.drawImage(image, 0, 0);
    return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  }
  const [painted, pixels] = [await readPixels(foregroundPng), await readPixels(backgroundPng)];
  if (painted.length !== pixels.length) throw new Error('Contrast screenshots have different viewport sizes');
  const linear = Array.from({ length: 256 }, (_, value) => {
    const sRGB = value / 255;
    return sRGB <= 0.04045 ? sRGB / 12.92 : ((sRGB + 0.055) / 1.055) ** 2.4;
  });
  const luminance = (r, g, b) => 0.2126 * linear[r] + 0.7152 * linear[g] + 0.0722 * linear[b];
  return labels.map(({ text, tile, color, lines }) => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    const foreground = luminance(r, g, b);
    let ratio = Infinity;
    let point;
    for (const { left, right, top, bottom } of lines) {
      // The image difference identifies ink pixels. Use the specified text color
      // for WCAG contrast, independent of glyph antialiasing.
      for (let y = Math.max(0, Math.ceil(top)); y < Math.min(bottom, canvas.height); y++) {
        for (let x = Math.max(0, Math.ceil(left)); x < Math.min(right, canvas.width); x++) {
          const i = (y * canvas.width + x) * 4;
          if (Math.max(Math.abs(pixels[i] - painted[i]), Math.abs(pixels[i + 1] - painted[i + 1]),
            Math.abs(pixels[i + 2] - painted[i + 2])) < 3) continue;
          const behind = luminance(pixels[i], pixels[i + 1], pixels[i + 2]);
          const contrast = (Math.max(foreground, behind) + 0.05) / (Math.min(foreground, behind) + 0.05);
          if (contrast < ratio) {
            ratio = contrast;
            point = [x, y];
          }
        }
      }
    }
    if (!Number.isFinite(ratio)) throw new Error(`No visible pixels measured for tile ${tile}: ${text}`);
    const pixel = ((point[1] * canvas.width) + point[0]) * 4;
    return { text, tile, ratio, point, backdrop: Array.from(pixels.slice(pixel, pixel + 3)) };
  });
}

function recordLiveLabels(highlightGroup) {
  const board = document.querySelector('.board');
  const labels = [];
  for (const tile of board.querySelectorAll('.square')) {
    tile.classList.toggle('selected', Number(tile.dataset.space) % 4 === highlightGroup);
  }
  const walker = document.createTreeWalker(board, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const text = node.nodeValue.trim();
    const element = node.parentElement;
    if (!text || !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    const tile = element.closest('.square');
    if (highlightGroup !== null && !tile?.classList.contains('selected')) continue;
    const bounds = element.getBoundingClientRect();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].map(({ left, right, top, bottom }) => ({
      left: Math.max(left, bounds.left), right: Math.min(right, bounds.right),
      top: Math.max(top, bounds.top), bottom: Math.min(bottom, bounds.bottom),
    })).filter(({ left, right, top, bottom }) => right > left && bottom > top);
    if (!lines.length) continue;
    element.setAttribute('data-contrast-ink', '');
    labels.push({ tile: tile?.dataset.space ?? 'centre', text, color: getComputedStyle(element).color, lines });
  }
  return labels;
}

async function inspectSelection(tab) {
  await tab.load(`${previewYear}-07-01`);
  assert.equal((await tab.evaluate(`(${pickerSnapshot})()`)).active, defaultThemeId);
  await tab.evaluate(`(${chooseTheme})('daylight')`);
  await tab.load(`${previewYear}-12-25`);
  const explicit = await tab.evaluate(`(${pickerSnapshot})()`);
  assert.equal(explicit.active, 'daylight');
  assert.equal(explicit.selected, 'daylight');
  await tab.evaluate(`(${chooseTheme})('christmas')`);
  await tab.load(`${previewYear}-07-01`);
  const offSeason = await tab.evaluate(`(${pickerSnapshot})()`);
  assert.equal(offSeason.active, defaultThemeId);
  assert.ok(!offSeason.available.includes('christmas'));
  await tab.load(`${previewYear}-12-25`);
  assert.equal((await tab.evaluate(`(${pickerSnapshot})()`)).selected, 'christmas');
  await tab.evaluate(`(${chooseTheme})('')`);
  assert.equal((await tab.evaluate(`(${pickerSnapshot})()`)).active, 'christmas');

  const { identifier } = await tab.call('Page.addScriptToEvaluateOnNewDocument', {
    source: `Object.defineProperty(window, 'localStorage', { get() { throw new Error('Blocked storage'); } });`,
  });
  await tab.load(`${previewYear}-12-24`);
  assert.equal((await tab.evaluate(`(${pickerSnapshot})()`)).active, defaultThemeId);
  await tab.evaluate(`(${chooseTheme})('daylight')`);
  assert.equal((await tab.evaluate(`(${pickerSnapshot})()`)).active, defaultThemeId);
  await tab.call('Page.removeScriptToEvaluateOnNewDocument', { identifier });
}

function inspectSocial(view, onTop) {
  const chat = document.querySelector('#table-chat');
  const popup = document.querySelector('#social-popover');
  const badge = document.querySelector('.social-unread');
  const players = document.querySelector('.players').getBoundingClientRect();
  const rect = (element) => {
    if (!element) return null;
    const { left, top, right, bottom, width } = element.getBoundingClientRect();
    return { left, top, width, visible: left >= -1 && top >= -1 && right <= innerWidth + 1 && bottom <= innerHeight + 1 && onTop(element) };
  };
  const selectors = {
    chat: '#table-chat', 'chat-slow': '#table-chat', 'chat-unread': '.social-unread',
    emotes: '#social-popover', 'emote-pop': '.social-reaction', 'emote-slow': '.social-notice',
    'throw-menu': '#social-popover', 'throw-slow': '#social-popover',
    'throw-flight': '.throwables-flight', 'throw-impact': '.throwables-splat',
  };
  function contrast(selector, surface) {
    const target = document.querySelector(selector);
    const parent = target?.closest(surface);
    if (!parent) return 0;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const pixel = canvas.getContext('2d', { colorSpace: 'srgb' });
    const luminance = (...layers) => {
      for (const color of layers) {
        pixel.fillStyle = color;
        pixel.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...pixel.getImageData(0, 0, 1, 1).data].slice(0, 3).map((value) => {
        const component = value / 255;
        return component <= .04045 ? component / 12.92 : ((component + .055) / 1.055) ** 2.4;
      });
      return .2126 * r + .7152 * g + .0722 * b;
    };
    const a = luminance(getComputedStyle(target).color);
    // A line can be see-through, so paint every background behind it, from the back forwards.
    const behind = [];
    for (let node = parent; node; node = node.parentElement) behind.unshift(getComputedStyle(node).backgroundColor);
    const b = luminance('#000', ...behind);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  }
  return {
    visible: [...document.querySelectorAll(selectors[view])].map((node) => rect(node).visible),
    chat: rect(chat), playerRight: players.right, modal: chat.matches(':modal'), page: document.documentElement.clientWidth, unread: !badge.hidden,
    events: [...new Set([...chat.querySelectorAll('[data-event]')].map((line) => line.dataset.event))].sort(),
    counter: chat.querySelector('#chat-limit').textContent,
    slow: [...document.querySelectorAll('.social-chat-status, .social-cooldown, .social-notice')]
      .some((node) => rect(node).visible && node.textContent.includes('Slow down')),
    choices: popup.querySelectorAll('.social-choice').length,
    items: Throwables.items.length,
    disabled: popup.querySelectorAll('.social-choice:disabled').length,
    particles: document.querySelectorAll('.throwables-particle').length,
    contrasts: view === 'chat' ? [contrast('.social-line-name', '.social-chat'),
      contrast('[data-event] .social-line-name', '[data-event]'), contrast('[data-event] .social-line-text', '[data-event]'),
      contrast('#chat-limit', '.social-chat')] : [],
  };
}

function checkSocial(view, width, height, state) {
  if (view === 'emote-pop') {
    assert.equal(state.visible.length, 2, 'The reaction appears by the pawn and the player row');
    assert.ok(state.visible.some(Boolean), `An emote is in view at ${width}×${height}`);
  } else {
    assert.deepEqual(state.visible, [true], `${view} visible at ${width}×${height}`);
  }
  if (view === 'chat' || view === 'chat-slow') {
    assert.equal(state.unread, false);
    // Portrait phones get a sheet over the lower part of the table, and the table stays usable.
    assert.equal(state.modal, width < 1080 && width > height);
    assert.deepEqual(state.events, ['accepted']);
    if (width >= 1080) assert.ok(state.chat.left > state.playerRight);
    else if (height > width) {
      assert.deepEqual([state.chat.left, state.chat.width], [0, state.page]);
      assert.ok(state.chat.top > height * .4, 'The chat sheet leaves the board in view');
    }
    else assert.ok(state.chat.left > 0 && state.chat.width < width);
    assert.equal(state.counter, view === 'chat' ? '0 / 200' : '39 / 200');
  }
  if (view === 'chat-unread') assert.ok(state.unread);
  if (view.endsWith('-slow')) assert.ok(state.slow, `${view} shows cooldown feedback`);
  if (view === 'emotes') assert.equal(state.choices, 8);
  if (view === 'throw-menu') assert.equal(state.choices, state.items);
  if (view === 'throw-slow') assert.equal(state.disabled, state.items);
  if (view === 'throw-impact') assert.ok(state.particles > 0);
  for (const contrast of state.contrasts) assert.ok(contrast >= aa, `Social text contrast ${contrast.toFixed(2)}:1`);
}

async function checkSocialInteractions(tab, date) {
  await tab.load(date);
  const chat = `document.querySelector('#table-chat')`;
  const click = (selector) => tab.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);

  await click('[data-social="chat"]');
  assert.equal(await tab.evaluate(`${chat}.open`), true);
  assert.equal(await tab.evaluate(`document.querySelector('.social-unread').hidden`), true);
  const testMessage = '<img src=x onerror=alert(1)> Harvest';
  const sendMessage = (message) => tab.evaluate(`(() => {
    const input = ${chat}.querySelector('input');
    input.value = ${JSON.stringify(message)};
    input.dispatchEvent(new Event('input'));
    input.form.requestSubmit();
  })()`);
  await sendMessage(testMessage);
  assert.equal(await tab.evaluate(`${chat}.querySelector('.social-line:last-child .social-line-text').textContent`), testMessage);
  assert.equal(await tab.evaluate(`${chat}.querySelectorAll('.social-line-text img').length`), 0);
  await sendMessage('Second message');
  assert.match(await tab.evaluate(`${chat}.querySelector('.social-chat-status').textContent`), /Slow down/);
  assert.equal(await tab.evaluate(`${chat}.querySelector('input').value`), 'Second message');
  assert.equal(await tab.evaluate(`${chat}.querySelector('input').maxLength`), 200);
  await click('[data-social="close-chat"]');
  await tab.waitFor(`document.querySelector('.social-unread').textContent === '1'`);
  await click('[data-social="chat"]');
  assert.equal(await tab.evaluate(`document.querySelector('.social-unread').hidden`), true);
  await tab.evaluate(`{
    const now = performance.now.bind(performance);
    performance.now = () => now() + 2000;
  }`);
  await sendMessage('z'.repeat(204));
  assert.equal(await tab.evaluate(`${chat}.querySelector('.social-line:last-child .social-line-text').textContent.length`), 200);
  await tab.evaluate(`for (let n = 0; n < 32; n++) cartopolySocial.receiveLine({ seat: 1, text: 'Test line ' + n });`);
  assert.equal(await tab.evaluate(`${chat}.querySelectorAll('.social-line').length`), 30);
  await click('[data-social="close-chat"]');

  await click('[data-social="emotes"]');
  await click('[aria-label="Celebrate"]');
  assert.equal(await tab.evaluate(`document.querySelectorAll('.is-reacting[data-social-player="0"], .is-reacting[data-social-piece="0"]').length`), 2);
  await click('[data-social="emotes"]');
  await click('[aria-label="Laugh"]');
  assert.match(await tab.evaluate(`document.querySelector('.social-notice').textContent`), /2 s/);

  await click('[data-social-target="1"]');
  await click('[data-item="tomato"]');
  assert.equal(await tab.evaluate(`document.querySelector('.throwables-flight').getAnimations().length`), 1);
  await tab.waitFor(`document.querySelector('.throwables-splat[data-item="tomato"]')`);
  await click('[data-social-target="2"]');
  assert.ok(await tab.evaluate(`document.querySelectorAll('.social-choice:disabled').length === Throwables.items.length`));
  await tab.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  assert.equal(await tab.evaluate(`document.querySelector('#social-popover').hidden`), true);

  await tab.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await tab.load(date, 'board', 'reduced-motion');
  await click('[data-social-target="1"]');
  await click('[data-item="confetti"]');
  assert.deepEqual(await tab.evaluate(`(() => {
    const impact = document.querySelector('.throwables-mark');
    return [Boolean(document.querySelector('.throwables-flight, .throwables-particle')),
      impact.dataset.item, impact.getAnimations()[0].effect.getKeyframes().every((frame) => !frame.transform)];
  })()`), [false, 'confetti', true]);
  await tab.call('Emulation.setEmulatedMedia', { features: [] });

  await tab.load(date, 'trade', 'transactions');
  await click('#trade-form [type="submit"]');
  await tab.waitFor(`document.querySelector('#trade-note').textContent.includes('accepted')`);
  await tab.evaluate(`void (location.hash = 'board')`);
  await tab.waitFor(`document.querySelector('#preview-state').value === 'board'`);
  await tab.evaluate(`void (location.hash = 'trade')`);
  await tab.waitFor(`document.querySelector('#preview-state').value === 'trade'`);
  await click('#trade-form [type="submit"]');
  await tab.waitFor(`document.querySelector('#trade-note').textContent.includes('declined')`);
  await tab.evaluate(`void (location.hash = 'auction')`);
  await tab.waitFor(`document.querySelector('#preview-state').value === 'auction'`);
  await click('[data-action="bid"]');
  await tab.waitFor(`document.querySelector('.detail-note').textContent.includes('Stefan won')`);
  assert.deepEqual(await tab.evaluate(`[...${chat}.querySelectorAll('[data-event]')].map((line) => line.dataset.event)`),
    ['accepted', 'accepted']);
}

async function run() {
  if (!browser) throw new Error('Set CHROMIUM_PATH to an installed Chrome, Edge, or Chromium executable.');
  if (!verifyOnly) {
    if (!socialOnly) mkdirSync(out, { recursive: true });
    mkdirSync(socialOut, { recursive: true });
  }
  const profilePrefix = join(realpathSync(__dirname), '.theme-check-');
  const profile = mkdtempSync(profilePrefix);
  const { send, close } = connect(profile);
  let shots = 0;
  let labelChecks = 0;
  let socialChecks = 0;
  let minimum = Infinity;
  const failures = [];
  try {
    const { browserContextId } = await send('Target.createBrowserContext');
    const tab = await openTab(send, browserContextId);
    await inspectSelection(tab);
    const socialViews = await tab.evaluate(`cartopolySocial.previews.map(([view]) => view)`);
    const views = socialOnly ? socialViews : [...boardViews, ...socialViews];
    await send('Target.disposeBrowserContext', { browserContextId });

    for (const theme of themes) {
      const { browserContextId } = await send('Target.createBrowserContext');
      const tab = await openTab(send, browserContextId);
      const { season } = theme;
      let themeMinimum = Infinity;
      const date = season?.anchor === 'easter' ? easterSunday(previewYear)
        : `${previewYear}-${season?.start ?? '07-01'}`;
      for (const [width, height] of sizes) {
        await tab.call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        await tab.load(date);
        if (!season) await tab.evaluate(`(${chooseTheme})(${JSON.stringify(theme.id)})`);
        await assertBoardFonts(tab, theme);
        const state = await tab.evaluate(`(${pickerSnapshot})()`);
        assert.equal(state.active, theme.id);
        assert.deepEqual(state.available, themes.filter((entry) => !entry.season || seasonIncludes(entry.season, date))
          .map(({ id }) => id));
        assert.equal(await tab.evaluate(`document.querySelectorAll('.board .square').length`), 32);
        assert.ok(await tab.evaluate(`document.querySelector('.bank-medallion img').naturalWidth > 0`));

        if (theme.id === 'christmas') await assertChristmasCentre(tab);

        await tab.evaluate(`(() => {
          if (document.getElementById('screenshot-styles')) return;
          const style = document.createElement('style');
          style.id = 'screenshot-styles';
          style.textContent = '.sheet, .social-chat { animation: none !important; } ' +
            '.board, .board *, .board *::before, .board *::after { transition: none !important; } ' +
            '.bank::before, .board::after { animation-play-state: paused; }';
          document.head.append(style);
        })()`);
        for (const view of views) {
          await tab.evaluate(`void (location.hash = '${view}')`);
          await tab.waitFor(`document.getElementById('preview-state').value === '${view}'`);
          if (socialViews.includes(view)) {
            const social = await tab.evaluate(`(${inspectSocial})(${JSON.stringify(view)}, ${hitTest})`);
            checkSocial(view, width, height, social);
            socialChecks++;
            if (!verifyOnly && (theme.id === defaultThemeId || theme.id === 'christmas')) {
              const name = theme.id === defaultThemeId ? view : `christmas-${view}`;
              writeFileSync(join(socialOut, `${name}-${width}x${height}.png`), await tab.screenshot(), 'base64');
              shots++;
            }
            continue;
          }
          const image = await tab.screenshot();
          if (!verifyOnly) {
            writeFileSync(join(out, `${theme.id}-${view}-${width}x${height}.png`), image, 'base64');
            shots++;
          }
          if (view !== 'board') continue;

          // A modal obscures or dims the inactive board. Audit the board while playing,
          // including the highlight shared by hovered tiles and the property preview.
          // Highlight nonadjacent tiles in each pass so their shadows cannot combine.
          for (const group of [null, 0, 1, 2, 3]) {
            const labels = await tab.evaluate(`(${recordTileLabels})(${group}, ${JSON.stringify(tileLabels)})`);
            if (width < height && labels.length === 0) continue;
            assert.ok(labels.length > 0);
            await tab.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
            const foreground = await tab.screenshot();
            await tab.evaluate(`(() => {
              const style = document.createElement('style');
              style.id = 'contrast-audit';
              style.textContent = '.square :is(${tileLabels}) { color: transparent !important; text-shadow: none !important; }';
              document.head.append(style);
            })()`);
            await tab.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
            const background = await tab.screenshot();
            const measurements = await tab.evaluate(`(${measureTileLabels})(${JSON.stringify(labels)}, '${foreground}', '${background}')`);
            await tab.evaluate(`document.getElementById('contrast-audit').remove()`);
            labelChecks += measurements.length;
            for (const { ratio, text, tile, point } of measurements) {
              themeMinimum = Math.min(themeMinimum, ratio);
              if (ratio < aa) failures.push(`${theme.name} ${width}x${height} ${group === null ? 'normal' : 'highlighted'} ` +
                `tile ${tile} "${text.replace(/\s+/g, ' ')}": ${ratio.toFixed(2)}:1 at (${point.join(', ')})`);
            }
          }
          await tab.evaluate(`document.querySelectorAll('.square.selected').forEach((tile) => tile.classList.remove('selected'))`);
        }
      }
      if (theme.id === defaultThemeId) {
        await tab.call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
        await checkSocialInteractions(tab, date);
        console.log('Social interactions passed at 390×844.');
      }
      await send('Target.disposeBrowserContext', { browserContextId });
      minimum = Math.min(minimum, themeMinimum);
      const contrast = socialOnly ? '' : ` Minimum board contrast ${themeMinimum.toFixed(2)}:1.`;
      console.log(`${theme.name}: ${views.length * sizes.length} states checked.${contrast}`);
    }
  } finally {
    await close();
    if (realpathSync(profile) === resolve(profile) && profile.startsWith(profilePrefix)) {
      rmSync(profile, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    }
  }
  if (failures.length) console.error(failures.join('\n'));
  console.log(`${shots} screenshots, ${socialChecks} social states checked.`);
  if (!socialOnly) console.log(`${labelChecks} board label checks, ${failures.length} below AA. Minimum: ${minimum.toFixed(2)}:1.`);
  process.exitCode = failures.length ? 1 : 0;
}

async function runLive() {
  const { startBrowser } = require('./browser.cjs');
  const { startStack } = require('./stack.cjs');
  const stack = await startStack({ fast: false, seed: 6 });
  let chromium;
  let checked = 0;
  let tileComparisons = 0;
  let accentComparisons = 0;
  let screenshots = 0;
  let minimum = Infinity;
  const failures = [];
  const source = join(__dirname, '..');
  const inlineDefinitions = readdirSync(source)
    .filter(file => /\.(?:js|html)$/.test(file) && file !== 'themes.js')
    .flatMap(file => Array.from(readFileSync(join(source, file), 'utf8')
      .matchAll(/(?:[;="'`]\s*|setProperty\(\s*['"])(--[\w-]+)(?=\s*[:'"])/g), match => match[1]));
  try {
    if (!verifyOnly) mkdirSync(liveOut, { recursive: true });
    chromium = await startBrowser();
    for (const theme of themes) {
      const tab = await chromium.newPage();
      const failureStart = failures.length;
      try {
        const { season } = theme;
        const date = season?.anchor === 'easter' ? easterSunday(previewYear)
          : `${previewYear}-${season?.start ?? '07-01'}`;
        await tab.call('Page.addScriptToEvaluateOnNewDocument', {
          source: `Date = class extends Date {
            constructor(...args) { super(...(args.length ? args : [${JSON.stringify(date + 'T12:00:00')} ])); }
          };`,
        });
        await tab.resize(...liveSizes[0]);
        await tab.navigate(`${stack.origin}/arcade/cartopoly/${pawnQuery}`);
        await tab.wait(`document.querySelector('#room-identity-name')?.textContent`, 'Cartopoly welcome');
        assert.equal(await tab.evaluate('cartopolyPawnSkins.current'),
          pawnPreview || await tab.evaluate('cartopolyPawnSkins.defaultSkinId'));
        await tab.click('#create-room');
        await tab.wait(`document.querySelector('#room-lobby')`, 'live lobby');
        await tab.click('[data-pick-pawn="crown"]');
        await tab.wait(`document.querySelector('[data-pick-pawn="crown"]').getAttribute('aria-pressed') === 'true'`,
          'chosen pawn confirmed before starting');
        for (let seat = 1; seat < 4; seat++) {
          await tab.click(`[data-add-bot="${seat}"]`);
          await tab.wait(`document.querySelector('[data-remove-bot="${seat}"]')`, `bot in seat ${seat}`);
        }
        await tab.evaluate(`cartopolyClient.send({ type: 'set_settings', preset: 'custom', settings: { turn_timer: null, twist: 'market' } })`);
        await tab.wait(`!document.querySelector('#room-settings .rules-edited').hidden && !document.querySelector('[name="turn_timer"]').checked`,
          'the table has a stable clock-free turn');
        await tab.click('#start-match');
        await tab.wait(`document.querySelectorAll('.board .square').length === 32`, 'real Compact board');
        await tab.wait(`!document.querySelector('#overlay').hidden`, 'first-match tutorial');
        for (const type of ['keyDown', 'keyUp']) {
          await tab.call('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
        }
        await tab.click('.piece-intro');
        await tab.wait(`!document.getAnimations().some(({ id }) => id.startsWith('piece-turn-'))`, 'opening piece cue settles');
        const view = tab.messages.find(({ type }) => type === 'match_start');
        assert.equal(view.state.market?.effect, 'harvest', 'the opening market adjusts the Harvest figure');
        assert.equal(view.state.seats[view.you_seat].pawn, 'crown');
        assert.equal(view.state.players.length, 4);
        assert.ok(view.state.players.every(({ position }) => position === 0), 'four pawns begin on Harvest');
        assert.equal(new Set(Object.values(view.state.properties).map(({ owner }) => owner).filter(owner => owner !== null)).size, 4);
        await tab.wait(`document.querySelector('.bank-medallion img').naturalWidth > 0`, 'shared Tofi artwork');
        if (!season) await tab.evaluate(`(${chooseTheme})(${JSON.stringify(theme.id)})`);
        await assertBoardFonts(tab, theme);
        const state = await tab.evaluate(`(${pickerSnapshot})()`);
        assert.equal(state.active, theme.id);
        assert.deepEqual(state.available, themes.filter((entry) => !entry.season || seasonIncludes(entry.season, date))
          .map(({ id }) => id));
        if (theme.id === 'christmas') {
          await assertChristmasCentre(tab);
          await assertChristmasTwinkle(tab);
        }
        await tab.evaluate(`(() => {
          const style = document.createElement('style');
          style.textContent = '.board, .board *, .board *::before, .board *::after { transition: none !important; } ' +
            '.bank::before, .board::after { animation-play-state: paused; }';
          document.head.append(style);
        })()`);
        const mortgage = view.you.legal_actions.find(({ type }) => type === 'mortgage');
        assert.ok(mortgage);
        await tab.evaluate(`cartopolyClient.action(${JSON.stringify(mortgage)})`);
        await tab.wait(`document.querySelector('.square[data-space="${mortgage.space}"]').matches('.mortgaged')`, 'mortgaged title on live board');
        const owned = tab.messages.findLast(({ type }) => type === 'events');
        let themeMinimum = Infinity;
        for (const [width, height] of liveSizes) {
          await tab.resize(width, height, width <= 1000);
          await tab.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
          await tab.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
          const layout = `${theme.name} ${width}×${height}`;
          await assertCustomProperties(tab, inlineDefinitions, layout);
          await assertBoardLayout(tab, `${layout} board layout`);
          await assertTextLayout(tab, `${layout} text layout`);
          await assertVisibility(tab, view, `${layout} corner visibility`);
          await assertOwnership(tab, owned, `${layout} ownership`);
          assert.ok(await tab.evaluate(`(() => {
            const onTop = ${hitTest};
            const values = [...document.querySelectorAll('.player .cash-value, .player .worth-value')];
            return values.length === 8 && values.every(value => {
              const row = value.closest('.player').getBoundingClientRect();
              const amount = value.getBoundingClientRect();
              return /\\d/.test(value.textContent) && onTop(value, undefined, true) && amount.left >= row.left && amount.right <= row.right;
            });
          })()`), `${layout} shows cash and net worth within every player row`);
          const auditedStates = width === 1280 ? [null, 0, 1, 2, 3] : [null];
          for (const group of auditedStates) {
            const labels = await tab.evaluate(`(${recordLiveLabels})(${group})`);
            assert.ok(labels.length > 0, `${layout} has text to audit`);
            const invariant = await tab.evaluate(`(${inspectThemeTiles})(${JSON.stringify(defaultThemeId)})`);
            assert.equal(invariant.tiles, 32, `${layout} includes every tile`);
            assert.deepEqual(invariant.changedTiles, [], `${layout} tile styles equal Tabletop`);
            assert.ok(invariant.samePage, `${layout} keeps the shared page background`);
            assert.deepEqual(invariant.overlaps, [], `${layout} frame accents clear the labels, flags and pawns`);
            if (theme.decorations) assert.ok(invariant.accentComparisons > 0, `${layout} has visible frame accents`);
            tileComparisons += invariant.tiles;
            accentComparisons += invariant.accentComparisons;
            await tab.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
            const foreground = await tab.screenshot();
            const size = `${width}x${height}`;
            if (!verifyOnly && group === null && capturedSizes.has(size)) {
              writeFileSync(join(liveOut, `${theme.id}-${size}.png`), foreground, 'base64');
              screenshots++;
            }
            await tab.evaluate(`(() => {
              const style = document.createElement('style');
              style.id = 'contrast-audit';
              style.textContent = '.board [data-contrast-ink] { color: transparent !important; text-shadow: none !important; }';
              document.head.append(style);
            })()`);
            await tab.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
            const background = await tab.screenshot();
            const measurements = await tab.evaluate(`(${measureTileLabels})(${JSON.stringify(labels)}, '${foreground}', '${background}')`)
              .catch(error => { throw new Error(`${layout}, group ${group}: ${error.message}`); });
            await tab.evaluate(`document.getElementById('contrast-audit').remove();
              document.querySelectorAll('[data-contrast-ink]').forEach(node => node.removeAttribute('data-contrast-ink'))`);
            checked += measurements.length;
            for (const { ratio, text, tile, point, backdrop } of measurements) {
              themeMinimum = Math.min(themeMinimum, ratio);
              if (ratio < aa) failures.push(`${layout}, space ${tile} "${text}": ${ratio.toFixed(2)}:1 at ${point.join(', ')} against rgb(${backdrop.join(', ')})`);
            }
          }
        }
        for (const [width, height] of priceSizes) {
          await tab.resize(width, height, true);
          await tab.evaluate('scrollTo(0, 0); new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
          await assertCustomProperties(tab, inlineDefinitions, `${theme.name} ${width}×${height}`);
          await assertPrices(tab, { board: view.board, state: owned.state }, `${theme.name} ${width}×${height} prices`);
        }
        for (const [width, height] of [[667, 375], [568, 320]]) {
          await tab.resize(width, height, true);
          await tab.evaluate('scrollTo(0, 0); new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
          await assertBoardLayout(tab, `${theme.name} ${width}×${height} board layout`);
        }
        for (const [width, height] of [[1366, 460], [501, 501]]) {
          await tab.resize(width, height, width < 1000);
          await tab.evaluate('scrollTo(0, 0); new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
          await assertBoardLayout(tab, `${theme.name} ${width}×${height} dock clearance`, { dockOnly: true });
        }
        for (const [width, height] of socialSizes) {
          await tab.resize(width, height, width < 1000);
          await tab.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
          await tab.evaluate(`cartopolySocial.setHistory(${JSON.stringify([
            ...view.state.seats.map(({ name, pawn }, seat) => ({ name, pawn, seat, text: 'Anyone selling in Mash Quarter?' })),
            { system: true, name: 'Tofi', text: 'Trade proposed: Alice offers Root Cellar.' },
            { system: true, name: 'Tofi', text: 'Trade declined: Alice offers Root Cellar.' },
            { system: true, name: 'Tofi', text: 'Trade: Alice gave Root Cellar to Bob for 95 G.' },
          ])})`);
          assert.equal(await tab.evaluate('document.querySelectorAll(".social-line[data-event]").length'), 1);
          await assertSocialPanels(tab, `${theme.name} ${width}×${height}`);
        }
        assert.deepEqual(tab.exceptions, []);
        minimum = Math.min(minimum, themeMinimum);
        console.log(`${theme.name}: ${liveSizes.length + 2} live layouts, 2 extra dock checks, ${priceSizes.length} figure checks, ${socialSizes.length} social layouts. Minimum board contrast ${themeMinimum.toFixed(2)}:1.`);
      } finally {
        if (failures.length > failureStart) console.error(failures.slice(failureStart).join('\n'));
        await tab.dispose();
      }
    }
  } finally {
    await chromium?.close();
    await stack.close();
  }
  console.log(`${checked} live board label checks, ${failures.length} below AA. Minimum: ${minimum.toFixed(2)}:1.`);
  assert.ok(checked >= 5000, 'The audit retains at least 5,000 label contrast checks');
  console.log(`${tileComparisons} tile style comparisons, ${accentComparisons} accent clearance comparisons, ${screenshots} theme screenshots.`);
  process.exitCode = failures.length ? 1 : 0;
}

(live ? runLive() : run()).catch((error) => { console.error(error); process.exitCode = 1; });

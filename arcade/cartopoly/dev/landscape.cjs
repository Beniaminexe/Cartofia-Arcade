const assert = require('node:assert/strict');
const { hitTest } = require('./hit-test.cjs');

function measureLandscape(hit, optionsOpen) {
  const board = document.querySelector('.board');
  const bounds = board.getBoundingClientRect();
  const { paddingTop, paddingRight, paddingBottom, paddingLeft } = getComputedStyle(document.body);
  const [top, right, bottom, left] = [paddingTop, paddingRight, paddingBottom, paddingLeft].map(parseFloat);
  const safeHeight = innerHeight - top - bottom;
  const players = document.querySelector('.players').getBoundingClientRect();
  const rows = [...document.querySelectorAll('.players-list .player')];
  const controls = [...document.querySelectorAll('.turn :is(button, input)')]
    .filter(node => node.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
  const selectorList = ['.board', '#players-title', '#turn-title', '#table-options-toggle'];
  if (optionsOpen) selectorList.push('#table-options', '#leave-match', '#board-palette', '#pawn-style-menu summary', '#resign-match');
  const targets = selectorList.map(selector => [selector, document.querySelector(selector)]);
  rows.forEach((row, index) => {
    targets.push([`Player ${index + 1}`, row]);
    for (const selector of ['.pawn-name', '.cash-value', '.worth-value']) {
      targets.push([`Player ${index + 1} ${selector}`, row.querySelector(selector)]);
    }
  });
  controls.forEach(control => targets.push([control.textContent || control.id, control]));
  const obscured = targets.filter(([, node]) => !hit(node)).map(([label, node]) => {
    if (!node) return `${label} is missing`;
    const { x, y, width, height } = node.getBoundingClientRect();
    const centre = [x + width / 2, y + height / 2];
    const blocker = document.elementFromPoint(...centre);
    return `${label} at ${centre.map(Math.round).join(', ')} hits ${blocker?.getAttribute('class') || blocker?.tagName || 'outside the viewport'}`;
  });
  return {
    width: innerWidth, height: innerHeight, board: bounds.height, safeHeight, rows: rows.length,
    controls: controls.length, obscured, fits: bounds.top >= top - .1 && bounds.bottom <= innerHeight - bottom + .1 &&
      bounds.left >= left - .1 && bounds.right <= innerWidth - right + .1 &&
      document.documentElement.scrollWidth <= innerWidth + 1,
    rosterFits: players.top >= top && players.bottom <= innerHeight - bottom + .1,
    optionsOpen: hit(document.querySelector('#table-options')),
    dock: hit(document.querySelector('.live-dock')),
    bands: Object.fromEntries(['.page-head', '.event-banner', '.turn', '.turn-extra', '.players', '.players-head',
      ...(optionsOpen ? ['#table-options', '#table-options .preview-inner', '#leave-match', '#board-palette', '#pawn-style-menu', '#resign-match'] : [])].map(selector => {
      const { top, width, height } = document.querySelector(selector)?.getBoundingClientRect() || {};
      return [selector, [top, width, height].map(Math.round)];
    })),
  };
}

async function assertLandscape(page, rows, { optionsOpen = false, safeHeight } = {}) {
  const measurement = await page.evaluate(`(${measureLandscape})(${hitTest}, ${optionsOpen})`);
  const label = `${measurement.width}×${measurement.height}`;
  assert.ok(measurement.fits, `${label}: the board and interface fit without horizontal scrolling`);
  if (safeHeight !== undefined) assert.equal(measurement.safeHeight, safeHeight, `${label}: safe area is reserved`);
  assert.ok(measurement.board >= measurement.safeHeight * .96, `${label}: board height ${measurement.board}px of ${measurement.safeHeight}px`);
  assert.equal(measurement.rows, rows, `${label}: all player rows were inspected`);
  if (!optionsOpen) assert.ok(measurement.rosterFits, `${label}: the full roster fits (${JSON.stringify(measurement.bands)})`);
  assert.ok(measurement.controls >= 3, `${label}: checked the turn controls`);
  assert.deepEqual(measurement.obscured, [], `${label}: centres must be in view and unobscured (${JSON.stringify(measurement.bands)})`);
  assert.equal(measurement.optionsOpen, optionsOpen, `${label}: menu follows its expanded state`);
  assert.equal(measurement.dock, false, `${label}: no visible dock`);
  return `${label} → ${measurement.board}px (${(100 * measurement.board / measurement.safeHeight).toFixed(1)}%), ${rows} players, ${measurement.controls} turn controls`;
}

async function assertInstallable(page, origin, gamePath) {
  const { manifest, apple, status, serviceWorker } = await page.evaluate(`(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    return {
      manifest: await (await fetch(link.href)).json(),
      apple: document.querySelector('meta[name="apple-mobile-web-app-capable"]').content,
      status: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content,
      serviceWorker: navigator.serviceWorker ? Boolean(await navigator.serviceWorker.getRegistration()) : false,
    };
  })()`);
  assert.equal(manifest.name, 'Cartopoly');
  assert.equal(manifest.orientation, 'landscape');
  assert.equal(manifest.display, 'standalone');
  assert.deepEqual(manifest.display_override, ['fullscreen', 'standalone']);
  assert.equal(new URL(manifest.start_url, `${origin}${gamePath}manifest.webmanifest`).pathname, gamePath);
  assert.equal(apple, 'yes');
  assert.equal(status, 'black-translucent');
  assert.equal(serviceWorker, false);
  const { errors } = await page.call('Page.getAppManifest');
  assert.deepEqual(errors, [], 'Chromium parses the linked manifest without errors');
  const icons = manifest.icons.map(({ src, sizes }) => ({ src: new URL(src, `${origin}${gamePath}`).href, sizes }));
  assert.deepEqual(await page.evaluate(`Promise.all(${JSON.stringify(icons)}.map(async ({ src }) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    return image.naturalWidth + 'x' + image.naturalHeight;
  }))`), icons.map(({ sizes }) => sizes), 'all manifest icon sizes decode');
}

async function assertFullscreen(page) {
  assert.equal(await page.evaluate('document.fullscreenEnabled'), true);
  await page.click('#header-fullscreen');
  await page.wait(`document.fullscreenElement === document.documentElement &&
    sessionStorage.getItem('cartopoly-fullscreen') === 'true' &&
    document.querySelector('#header-fullscreen').getAttribute('aria-label') === 'Exit full screen'`, 'entered fullscreen');
  await page.resize(390, 844, true);
  await page.click('#dock-fullscreen');
  await page.wait(`!document.fullscreenElement && sessionStorage.getItem('cartopoly-fullscreen') === 'false' &&
    document.querySelector('#header-fullscreen').getAttribute('aria-label') === 'Full screen'`, 'exited fullscreen from the dock');
  await page.resize(915, 412, true);
  await page.click('#header-fullscreen');
  await page.wait(`document.fullscreenElement && sessionStorage.getItem('cartopoly-fullscreen') === 'true'`, 'saved preference before reload');
  await page.call('Page.reload');
  await page.wait(`document.readyState === 'complete' && document.body.dataset.scene === 'board' &&
    !document.fullscreenElement && sessionStorage.getItem('cartopoly-fullscreen') === 'true'`, 'kept fullscreen choice after reload');
  await page.click('#table-options-toggle');
  await page.wait('document.fullscreenElement === document.documentElement', 'restored fullscreen on the next gesture');
  await page.click('#header-fullscreen');
  await page.wait(`!document.fullscreenElement && sessionStorage.getItem('cartopoly-fullscreen') === 'false'`, 'cleared the fullscreen preference after exit');
}

module.exports = { assertLandscape, assertInstallable, assertFullscreen };

const assert = require('node:assert/strict');
const { hitTest } = require('./hit-test.cjs');


function inspectLandscape(state, hit) {
  const get = selector => document.querySelector(selector);
  const problems = [];
  const targets = [];
  const check = (ok, message) => { if (!ok) problems.push(message); };
  const fits = (rect, box) => rect.left >= box.left - .5 && rect.right <= box.right + .5 &&
    rect.top >= box.top - .5 && rect.bottom <= box.bottom + .5;

  function target(node, label, minimum = 0) {
    const rect = node?.getBoundingClientRect();
    const size = rect ? Math.min(rect.width, rect.height) : 0;
    check(hit(node), `${label} centre is obscured`);
    if (minimum) {
      check(size >= minimum, `${label} target is ${size}px, minimum ${minimum}px`);
      targets.push(size);
    }
  }

  function textFits(node, oneLine = false) {
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()];
    const box = node.getBoundingClientRect();
    return lines.length > 0 && (!oneLine || lines.length === 1) && lines.every(line =>
      line.left >= box.left - .5 && line.right <= box.right + .5 && hit(node, line));
  }

  const board = get('.board');
  const box = board.getBoundingClientRect();
  const list = get('.players-list');
  const rows = [...list.children];
  if (state === 'menu') {
    const menu = get('#table-options');
    check(fits(menu.getBoundingClientRect(), { left: 0, right: innerWidth, top: 0, bottom: innerHeight }), 'Menu fits the viewport');
    check(menu.contains(document.activeElement), 'Menu owns keyboard focus');
    target(menu, 'Menu');
    for (const selector of ['#close-table-options', '#menu-fullscreen', '#menu-help', '#menu-site', '#menu-invite', '#resign-match', '#board-palette',
      '#pawn-style-menu summary', '#sound-mute', '#sound-volume', '#leave-match']) {
      const node = get(selector);
      node?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      target(node, selector, 40);
    }
    get('.table-menu-body').scrollTop = 0;
    return { problems, count: rows.length, minimum: Math.min(...targets) };
  }

  const style = getComputedStyle(document.body);
  const [top, right, bottom, left] = ['Top', 'Right', 'Bottom', 'Left'].map(side => parseFloat(style['padding' + side]));
  const safeHeight = innerHeight - top - bottom;
  check(fits(box, { top, left, right: innerWidth - right, bottom: innerHeight - bottom }), 'Board fits inside the safe area');
  check(Math.abs(box.height - safeHeight) < 1, 'Board fills the available height');
  check(Math.abs((box.left + box.right) / 2 - (innerWidth + left - right) / 2) < 1, 'Board is centred');
  check(box.width > box.height && box.width / box.height <= 1.901, 'Board aspect is wider than 1:1 and capped at 1.9:1');
  check(get('.players').getBoundingClientRect().right <= box.left &&
    get('.turn').getBoundingClientRect().left >= box.right, 'Panels flank the board');
  const { scrollHeight, scrollWidth } = document.documentElement;
  check(scrollHeight <= innerHeight + 1 && scrollWidth <= innerWidth + 1,
    `Page has no viewport scrolling (${scrollWidth}x${scrollHeight} on ${innerWidth}x${innerHeight})`);
  check(!hit(get('#site-bar')) && !hit(get('.live-dock')), 'Site bar and dock collapse');
  target(board, 'Board');

  for (const selector of ['#header-room-code button', '#header-fullscreen', '#table-options-toggle', '#players-tab',
    '#chat-tab', '.turn [data-action="locate"]', '.turn [data-action="trade"]', '.turn [data-action="assets"]']) {
    target(get(selector), selector, 40);
  }
  const buttons = [...document.querySelectorAll('.turn .button:not([hidden]), .event-banner:not([hidden])')]
    .filter(button => button.checkVisibility());
  for (const [index, button] of buttons.entries()) {
    target(button, button.dataset.action, 40);
    const box = button.getBoundingClientRect();
    for (const other of buttons.slice(index + 1)) {
      const bounds = other.getBoundingClientRect();
      check(Math.min(box.right, bounds.right) - Math.max(box.left, bounds.left) <= .5 ||
        Math.min(box.bottom, bounds.bottom) - Math.max(box.top, bounds.top) <= .5,
      `${button.dataset.action} clears ${other.dataset.action}`);
    }
  }
  target(get('#turn-title'), 'Turn heading');
  check(textFits(get('#turn-title')), 'Turn heading fits in full');
  const eventName = get('.event-copy strong');
  if (eventName?.checkVisibility()) check(textFits(eventName), 'Market event name fits in full');
  check(!get('.players-head').checkVisibility(), 'Players and Chat appear in a single tab row');

  const primary = get('.turn .roll, .turn .turn-main');
  target(primary, 'Primary action', 44);
  check(primary && primary.getBoundingClientRect().bottom >= innerHeight - bottom - 16, 'Primary action is low in the right column');

  const fullRoster = innerWidth === 915 && innerHeight === 412 && safeHeight === innerHeight;
  const scrollTop = list.scrollTop;
  check(list.scrollWidth <= list.clientWidth + 1, 'Player rows fit without horizontal scrolling');
  if (fullRoster) check(list.scrollHeight <= list.clientHeight + 1, 'All six players fit at 915x412 without scrolling');
  for (const row of rows) {
    if (!fullRoster) row.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    target(row, `Player ${row.dataset.socialPlayer}`);
    const avatar = row.firstElementChild;
    target(avatar, 'Player avatar', avatar.matches('button') ? 40 : 0);
    const parts = [...row.querySelectorAll('.pawn-name, .cash-value, .worth-value, .turn-tag:not([hidden])')];
    parts.forEach(part => target(part, `Player ${row.dataset.socialPlayer} ${part.className}`));
    const [cash, worth] = row.querySelectorAll('.cash-value, .worth-value');
    check(textFits(cash, true) && textFits(worth, true) &&
      Math.abs(cash.getBoundingClientRect().top - worth.getBoundingClientRect().top) <= .5, 'Cash and worth share one line');
  }
  list.scrollTop = scrollTop;

  if (state === 'build') {
    target(get('.build-guide [data-action="exit_build"]'), 'Done building', 40);
    const badges = [...board.querySelectorAll('.build-price')];
    check(badges.length > 0, 'Board has a build badge');
    badges.forEach(badge => target(badge, 'Build price'));
  } else {
    target(get('.board-spotlight'), 'Your space', 40);
  }

  const cards = [get('.deck-luck'), get('.board-focus'), get('.deck-pick')];
  let previous;
  for (const card of cards) {
    const bounds = card.getBoundingClientRect();
    target(card, card.className, card.matches('button') ? 40 : 0);
    check(fits(bounds, box), `${card.className} stays on the board`);
    if (previous) check(previous.right <= bounds.left + .5, 'The three centre cards sit side by side');
    previous = bounds;
  }

  return { problems, count: rows.length, safeHeight, width: Math.round(box.width), height: Math.round(box.height),
    minimum: Math.min(...targets) };
}

async function assertLandscape(page, rows, state = 'turn', { safeHeight } = {}) {
  const result = await page.evaluate(`(${inspectLandscape})(${JSON.stringify(state)}, ${hitTest})`);
  assert.equal(result.count, rows);
  assert.deepEqual(result.problems, [], state);
  if (safeHeight !== undefined) assert.equal(result.safeHeight, safeHeight);
  return state === 'menu' ? `${result.count} players, ${result.minimum}px minimum menu target`
    : `${result.width}x${result.height}px board, ${result.count} players, ${result.minimum}px minimum target`;
}

async function assertInstallable(page, origin, gamePath) {
  const { manifest, apple, status, serviceWorker } = await page.evaluate(`(async () => {
    const link = document.querySelector('link[rel="manifest"]');
    return {
      manifest: await (await fetch(link.href)).json(),
      apple: document.querySelector('meta[name="apple-mobile-web-app-capable"]').content,
      status: document.querySelector('meta[name="apple-mobile-web-app-status-bar-style"]').content,
      serviceWorker: Boolean(await navigator.serviceWorker.ready),
    };
  })()`);
  assert.equal(manifest.name, 'Cartofia');
  assert.equal(manifest.short_name, 'Cartofia');
  assert.equal(manifest.orientation, undefined);
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.icons.filter(({ purpose }) => purpose === 'maskable').length, 1);
  assert.equal(apple, 'yes');
  assert.equal(status, 'black-translucent');
  assert.equal(serviceWorker, true);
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
  await page.click('#header-fullscreen');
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
  await page.wait("document.querySelector('#header-fullscreen').getAttribute('aria-label') === 'Exit full screen'");
  await page.click('#header-fullscreen');
  await page.wait(`!document.fullscreenElement && sessionStorage.getItem('cartopoly-fullscreen') === 'false'`, 'cleared the fullscreen preference after exit');
}

module.exports = { assertLandscape, assertInstallable, assertFullscreen };

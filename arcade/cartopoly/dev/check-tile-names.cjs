const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { startBrowser, waitFor } = require('./browser.cjs');
const { startStack } = require('./stack.cjs');
const { assertPrices } = require('./interface.cjs');

// [width, height, minimum visible names, full edge names expected] per board.
// Grand's tiles are narrower, so fewer names fit on phones; at 568×320 its edge tiles are about 21px wide.
const boardSizes = {
  compact: [[360, 780, 28], [390, 844, 28], [915, 412, 28], [667, 375, 28], [375, 667, 28], [568, 320, 1]],
  grand: [[360, 780, 27], [390, 844, 34], [915, 412, 35], [667, 375, 30], [375, 667, 32], [568, 320, 1, false]],
};
const output = join(__dirname, 'shots', 'live', 'v4', 'game');
const verifyOnly = process.argv.includes('--verify-only');
const peek = '.tile-peek:not([hidden])';
const sheet = '#overlay:not([hidden])';
const tile = index => `.square[data-space="${index}"]`;
const frame = 'new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))';

function inspectNames() {
  const board = document.querySelector('#table-board');
  const visible = node => node?.checkVisibility({ checkVisibilityCSS: true, checkOpacity: true });
  const overlaps = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > .25 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .25;
  const pawns = [...board.querySelectorAll('.board-piece, .piece-you, .piece-name, .pawn-overflow')].filter(visible);
  const issues = [];
  const sizes = [];
  let full = 0;
  for (const square of board.querySelectorAll('.square')) {
    const index = Number(square.dataset.space);
    const { fullName, shortName } = cartopolyVisuals.spaceStylesFor(board.dataset.spaces === '40' ? 'grand' : 'compact')[index];
    const name = square.querySelector('.square-name');
    if (!visible(name)) continue;
    const text = name.textContent.replaceAll('\u00ad', '');
    const style = getComputedStyle(name);
    const size = parseFloat(style.fontSize);
    sizes.push(size);
    const landscapeRow = innerWidth > innerHeight && ['top', 'bottom'].includes(square.dataset.edge);
    if (text !== shortName && !(landscapeRow && text === fullName)) issues.push(`space ${index} displays "${text}"`);
    if (landscapeRow && text === fullName) full++;
    if (size < 8 || Number(style.fontWeight) < 700) issues.push(`space ${index} uses ${size}px, weight ${style.fontWeight}`);
    if (name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight) issues.push(`space ${index} clips "${text}"`);
    const rect = name.getBoundingClientRect();
    for (const peer of [...square.querySelectorAll('.square-price, .square-owner'), ...pawns].filter(visible)) {
      if (overlaps(rect, peer.getBoundingClientRect())) {
        issues.push(`space ${index} name overlaps ${peer.className} on space ${peer.closest('.square')?.dataset.space}`);
      }
    }
  }
  return { issues, count: sizes.length, minimum: Math.min(...sizes), full };
}

async function capture(page, file) {
  if (verifyOnly) return;
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, file), Buffer.from(await page.screenshot(), 'base64'));
}

async function point(page, index) {
  return page.evaluate(`(() => {
    const tile = document.querySelector('${tile(index)}');
    const rect = tile.getBoundingClientRect();
    for (const i of [.5, .25, .75]) for (const j of [.5, .25, .75]) {
      const x = rect.left + rect.width * i, y = rect.top + rect.height * j;
      const hit = document.elementFromPoint(x, y);
      if (tile.contains(hit) && !hit.closest('.board-piece')) return { x, y };
    }
    throw new Error('Space ${index} has no free tap point');
  })()`);
}

async function verifyPeeks(page, start, width, height) {
  for (const [index, space] of start.board.spaces.entries()) {
    const at = await point(page, index);
    await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', ...at });
    const caption = await page.evaluate(`(() => {
      const peek = document.querySelector('${peek}');
      if (!peek) return null;
      const {left, top, right, bottom} = peek.getBoundingClientRect();
      return [peek.firstElementChild.textContent, peek.lastElementChild.textContent,
        left >= 0 && top >= 0 && right <= innerWidth && bottom <= innerHeight];
    })()`);
    assert.equal(caption?.[0], space.name, `hovered space ${index}`);
    assert.equal(caption[2], true, `space ${index} peek fits ${width}×${height}`);
    if (space.price) {
      assert.match(caption[1], new RegExp(`^${space.price} G · `));
      const owner = start.state.properties[index].owner;
      assert.ok(caption[1].endsWith(start.state.seats[owner]?.name ?? 'Unowned'));
    }
  }
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1, y: 1 });
  assert.equal(await page.evaluate(`Boolean(document.querySelector('${peek}'))`), false);
  const index = start.board.spaces.findIndex(space => space.name === 'The Chippy');
  const at = await point(page, index);
  await page.call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await delay(200);
  assert.equal(await page.evaluate(`Boolean(document.querySelector('${peek}'))`), false, 'The peek waits for a hold');
  await page.wait(`document.querySelector('${peek} strong')?.textContent === 'The Chippy'`, 'held tile name', 1000);
  const hold = await page.evaluate(`(() => {
    const event = new MouseEvent('contextmenu', { bubbles: true, cancelable: true });
    document.querySelector('${tile(index)}').dispatchEvent(event);
    return [event.defaultPrevented, getSelection().toString(), getComputedStyle(document.querySelector('${tile(index)}')).userSelect];
  })()`);
  assert.deepEqual(hold, [true, '', 'none']);
  if (width === 390 && height === 844) await capture(page, `${start.board.id === 'grand' ? 'grand-' : ''}tile-peek-390x844.png`);
  await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  assert.equal(await page.evaluate(`Boolean(document.querySelector('${peek}, ${sheet}'))`), false,
    'Releasing a hold hides the peek without opening a card');
  await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [at] });
  await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.wait(`document.querySelector('${sheet} #sheet-title')?.textContent.includes('The Chippy')`, 'a tap opens the title card');
  await page.call('Emulation.setTouchEmulationEnabled', { enabled: false });
  for (const type of ['keyDown', 'keyUp']) {
    await page.call('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  }
  await page.wait(`!document.querySelector('${sheet}')`, 'title card dismissed');
}

async function check(boardId) {
  const sizes = boardSizes[boardId];
  const stack = await startStack({ seed: 19 });
  try {
    const browser = await startBrowser();
    try {
      const page = await browser.newPage();
      await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `
        localStorage.setItem('cartopoly-how-to-play', 'seen');
        localStorage.setItem('cartopoly-board-theme', 'tabletop');
      ` });
      await page.resize(1280, 800);
      await page.navigate(`${stack.origin}/__dev/login/Stefan`);
      await waitFor(() => page.messages.some(({ type }) => type === 'welcome'), 'local login');
      await page.click('#create-room');
      await waitFor(() => page.messages.some(({ type }) => type === 'room_update'), 'game lobby');
      for (let seat = 1; seat < 6; seat++) {
        await page.click(`[data-add-bot="${seat}"]`);
        await waitFor(() => page.messages.some(message => message.seats?.[seat]?.kind === 'bot'), `bot seat ${seat}`);
      }
      await page.evaluate(`cartopolyClient.send({ type: 'set_settings', preset: 'custom', settings: { turn_timer: null${boardId === 'grand' ? ", board: 'grand'" : ''} } })`);
      await page.wait(`!document.querySelector('#room-settings .rules-edited').hidden && !document.querySelector('[name="turn_timer"]').checked`, 'clock-free fixture');
      await page.click('#start-match');
      const start = await waitFor(() => page.messages.find(({ type }) => type === 'match_start'), 'match start');
      assert.equal(start.state.current_seat, start.you_seat, 'the fixture stays on the human turn');
      const count = start.board.spaces.length;
      assert.equal(count, boardId === 'grand' ? 40 : 32, `${boardId} board size`);
      await page.wait(`document.querySelectorAll(".square").length === ${count}`, 'the complete board');
      if (await page.evaluate("Boolean(document.querySelector('.piece-intro:not([hidden])'))")) {
        await page.click('.piece-intro:not([hidden])');
      }
      const metadata = await page.evaluate(`cartopolyVisuals.spaceStylesFor('${boardId}').map(({ fullName, shortName }) => [fullName, shortName])`);
      assert.deepEqual(metadata.map(([name]) => name), start.board.spaces.map(({ name }) => name));
      assert.equal(new Set(metadata.map(([, name]) => name)).size, count);
      assert.ok(metadata.every(([, name]) => name.length > 0 && name.length <= 9), 'All spaces have unique short names');
      // Exercise owner flags and pawns on several different edges using a fixed match view.
      // The same places on both boards, found by name: the Compost, a station, a utility, two titles.
      const at = name => start.board.spaces.findIndex(space => space.name === name);
      const places = ['Stuck in the Compost', 'Spud Express – Tractor', 'Homelab Datacentre', 'Crisp Palace',
        'Stuck in the Compost', 'Weigh Station'].map(at);
      start.state.players.forEach((player, seat) => { player.position = places[seat]; });
      start.state.properties[at('The Chippy')].owner = 0;
      await page.evaluate(`cartopolyGame.render(${JSON.stringify(start)}, ${JSON.stringify(start.board)})`);

      for (const [width, height, minimumNames, fullNames = true] of sizes) {
        await page.resize(width, height, true);
        await page.evaluate(`(async () => {
          scrollTo(0, 0);
          await document.fonts.ready;
          await ${frame};
        })()`);
        const result = await page.evaluate(`(${inspectNames})()`);
        assert.deepEqual(result.issues, [], `names at ${width}×${height}`);
        await assertPrices(page, start, `prices at ${width}×${height}`);
        assert.ok(result.count >= minimumNames, `visible names at ${width}×${height}: ${result.count}`);
        if (width > height && fullNames) assert.ok(result.full > 0, 'Wide rows use full names where they fit');
        if (width === 390 || width === 915) await capture(page, `${boardId === 'grand' ? 'grand-' : ''}tile-names-${width}x${height}.png`);
        await verifyPeeks(page, start, width, height);
        console.log(`PASS ${boardId} ${width}×${height}: ${result.count}/${count} names, ${result.minimum}px minimum, ${result.full} full edge names, ${count} hover peeks, hold and tap`);
      }
      assert.deepEqual(page.exceptions, []);
    } finally {
      await browser.close();
    }
  } finally {
    await stack.close();
  }
}

(async () => {
  if (!process.argv.includes('--grand-only')) await check('compact');
  await check('grand');
})().catch(error => { console.error(error); process.exitCode = 1; });

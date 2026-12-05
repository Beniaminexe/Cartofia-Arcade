// Loopback verified with the real API and two separate Chromium contexts.
// --before captures the original Ludo client at c34c7da.
// --scenarios runs the existing renderer harness. Generate replays with
// arcade/ludo/dev/make_fixtures.py --api ../api.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { startBrowser, waitFor } = require('./browser.cjs');
const { startStack } = require('./stack.cjs');
const { hitTest } = require('./hit-test.cjs');

const baseline = process.argv.includes('--before');
const markup = '<b>Good luck!</b>';
const chat = baseline ? '#chatPanel' : '.social-chat';
const path = '/arcade/ludo/';
const shotDir = join(__dirname, 'shots', 'live', 'v4', 'ludo');
const desktop = [1280, 800];
const portraitSizes = [[390, 844], [360, 740], [412, 915]];
const landscapeSizes = [[915, 412], [844, 390], [740, 360], [667, 375], [932, 430], [1024, 600]];
const picker = '.social-popover[data-kind="emotes"]:not([hidden])';

function prepareBaseline() {
  const directory = join(__dirname, '.devdata', 'ludo-baseline');
  const root = join(__dirname, '..', '..', '..');
  mkdirSync(directory, { recursive: true });
  for (const file of ['index.html', 'game.js', 'render.js', 'sfx.js', 'ui.css', 'render.css']) {
    const data = execFileSync('git', ['show', `c34c7da:arcade/ludo/${file}`], { cwd: root });
    writeFileSync(join(directory, file), data);
  }
}

const findMessage = (page, type, after = 0, matches = () => true) => waitFor(() => {
  assert.deepEqual(page.exceptions, [], 'Uncaught browser errors');
  return page.messages.slice(after).find(message => message.type === type && matches(message));
}, `${type} from Ludo`);

async function enterRoom(browser, origin) {
  const [host, guest] = await Promise.all([browser.newPage(), browser.newPage()]);
  await Promise.all([host.resize(1280, 800), guest.resize(1280, 800)]);
  await Promise.all([
    host.navigate(`${origin}/__dev/login/LudoHost`), guest.navigate(`${origin}/__dev/login/LudoGuest`),
  ]);
  await Promise.all([host, guest].map(page => page.wait(`location.pathname === '/arcade/cartopoly/' && !!document.querySelector('#create-room')`, 'local login')));
  await host.navigate(`${origin}${path}`);
  await host.wait(`location.pathname === '${path}' && document.readyState === 'complete'`, 'loaded Ludo page');
  await host.evaluate(`Promise.all(document.querySelector('#screenHome').getAnimations().map(animation => animation.finished))`);
  await host.click('#btnCreate');
  const { code } = await findMessage(host, 'room_update').catch(async error => {
    console.error('Host Ludo frames and state', host.messages.slice(-3), await host.evaluate(`({
      screen: document.body.dataset.screen, net: document.querySelector('#netPill').dataset.state,
      creating: document.querySelector('#btnCreate').disabled, notices: document.querySelector('#toastHost').textContent,
    })`));
    throw error;
  });
  await guest.navigate(`${origin}${path}?room=${encodeURIComponent(code)}`);
  await findMessage(guest, 'room_update', 0, room => room.code === code).catch(error => {
    console.error('Guest Ludo frames and errors', guest.messages.slice(-3), guest.exceptions);
    throw error;
  });
  await guest.wait(`document.body.dataset.screen === 'lobby' && document.querySelector('#btnReady').getAttribute('aria-pressed') === 'false'`, 'guest in Ludo lobby');
  await guest.click('#btnReady');
  await findMessage(host, 'room_update', 0, room => room.can_start).catch(error => {
    console.error(host.messages.slice(-3), guest.messages.slice(-3));
    throw error;
  });
  if (!baseline) {
    for (const count of [1, 2]) {
      await host.click('#seatGrid .seat-card.open .seat-actions button:last-child');
      await findMessage(host, 'room_update', 0, room => room.seats.filter(seat => seat?.kind === 'bot').length === count);
      await host.wait(`document.querySelectorAll('#seatGrid .seat-card.open').length === ${2 - count}`, 'bot seats populated');
    }
  }
  await host.click('#btnStart');
  await Promise.all([host, guest].map(async page => {
    await findMessage(page, 'match_start');
    await page.wait('document.querySelector("#boardHost .lr-board")?.getBoundingClientRect().width > 200', 'Ludo board');
  }));
  return { host, guest };
}

function waitChat(page, open) {
  return page.wait(`document.querySelector('${chat}')${baseline ? '.dataset.open === ' + JSON.stringify(String(open)) : '.open === ' + open}`, `chat ${open ? 'open' : 'closed'}`);
}

async function setChat(page, open) {
  const current = await page.evaluate(`document.querySelector('${chat}')${baseline ? '.dataset.open === "true"' : '.open'}`);
  if (current !== open) {
    if (baseline) await page.evaluate(`document.querySelector('#chatToggle').click()`);
    else await page.click('#btnChat');
  }
  await waitChat(page, open);
}

async function sendChat(from, to) {
  await setChat(from, true);
  await setChat(to, baseline);
  if (!baseline) {
    const seat = from.messages.find(message => message.type === 'match_start').you.seat;
    await Promise.all([from, to].map(page => observeEffect(page, `.lr-pod[data-seat="${seat}"] .lr-speech`, markup)));
  }
  const input = baseline ? '#chatInput' : `${chat} input`;
  await from.evaluate(`(() => {
    const field = document.querySelector('${input}');
    field.value = ${JSON.stringify(markup)};
    field.dispatchEvent(new Event('input', { bubbles: true }));
  })()`);
  await from.click(baseline ? '#chatSend' : `${chat} button[type="submit"]`);
  if (!baseline) {
    await to.wait(`document.querySelector('#btnChat .social-unread:not([hidden])')?.textContent === '1'`, 'unread chat badge');
    await setChat(to, true);
    await to.wait(`document.querySelector('#btnChat .social-unread').hidden`, 'read chat badge');
  }
  await Promise.all([from, to].map(async page => {
    await findMessage(page, 'chat', 0, message => message.text === markup);
    await page.wait(`(() => {
      const line = [...document.querySelectorAll('${chat} li')].find(node => node.textContent.includes(${JSON.stringify(markup)}));
      return line && !line.querySelector('b');
    })()`, 'chat markup displayed literally');
    if (!baseline) await page.wait('window.effectSeen', 'chat speech bubble on the sender pod');
  }));
  console.log('PASS chat markup was displayed literally in both contexts');
}

async function observeEffect(page, selector, text = null) {
  await page.evaluate(`(() => {
    window.effectSeen = false;
    const observer = new MutationObserver(() => {
      const active = [...document.querySelectorAll(${JSON.stringify(selector)})].some(node =>
        node.getClientRects().length && (${JSON.stringify(text)} === null || node.textContent === ${JSON.stringify(text)}));
      if (active) {
        window.effectSeen = true;
        observer.disconnect();
      }
    });
    observer.observe(document.getElementById('boardHost'), { childList: true, subtree: true });
  })()`);
}

async function sendReactions(host, guest) {
  const pages = [host, guest];
  const emoji = '🥔';
  const item = 'tomato';
  const hostSeat = host.messages.find(message => message.type === 'match_start').you.seat;
  const guestSeat = guest.messages.find(message => message.type === 'match_start').you.seat;
  await Promise.all(pages.map(async page => {
    await prepareViewport(page, 915, 412);
    await setChat(page, false);
    await observeEffect(page, `.lr-pod[data-seat="${hostSeat}"] .lr-emote`, emoji);
  }));
  await host.click('#btnEmote');
  const labelled = await host.wait(`(() => {
    const picker = document.querySelector('.social-popover[data-kind="emotes"]:not([hidden])');
    const choice = [...(picker?.querySelectorAll('.social-choice') || [])].find(button => button.textContent.includes(${JSON.stringify(emoji)}));
    return choice?.getAttribute('aria-label');
  })()`, 'potato emote in shared picker');
  await host.click(`.social-popover .social-choice[aria-label=${JSON.stringify(labelled)}]`);
  await Promise.all(pages.map(async page => {
    await findMessage(page, 'emote', 0, message => message.emote === emoji);
    await page.wait('window.effectSeen', 'potato emote animation');
  }));
  console.log('PASS potato emote rendered in both contexts');
  await Promise.all(pages.map(page => observeEffect(page, '.throwables-flight')));
  await host.click(`.lr-pod[data-seat="${guestSeat}"] .lr-av-wrap`);
  await host.click(`.pm-throw[data-item="${item}"]`);
  await Promise.all(pages.map(async page => {
    await findMessage(page, 'throw', 0, message => message.item === item && message.target_seat === guestSeat);
    await page.wait('window.effectSeen', 'tomato in flight');
  }));
  console.log('PASS tomato throw rendered in both contexts');
}

async function checkHitTargets(page, label, ownSeat) {
  const result = await page.evaluate(`(() => {
    const hitTest = ${hitTest};
    const hitTargets = ['.lr-board', '.lr-dice', '#btnRoll', '#btnEmote', '#btnChat', '#btnMute', '#btnAuto', '#btnResign', '#btnLeaveGame'];
    const panels = [...document.querySelectorAll(${JSON.stringify(`${chat}[open], ${picker}`)})];
    const ownPod = '.lr-pod[data-seat="${ownSeat}"]';
    const covered = [], missed = [];
    const panelBounds = panels.map(panel => {
      const box = panel.getBoundingClientRect().toJSON();
      const scrollport = panel.closest('.ludo-page');
      // Portrait content below this scrollport's edge cannot paint over the fixed dock.
      if (scrollport && getComputedStyle(scrollport).overflowY === 'auto') {
        const clip = scrollport.getBoundingClientRect();
        box.top = Math.max(box.top, clip.top);
        box.bottom = Math.min(box.bottom, clip.bottom);
      }
      // Page-scrolled portrait: the fixed dock paints over content beneath it.
      const dock = document.querySelector('#playDock');
      if (dock && getComputedStyle(dock).position === 'fixed') {
        box.bottom = Math.min(box.bottom, dock.getBoundingClientRect().top);
      }
      return [panel, box];
    });
    for (const selector of [...hitTargets, ownPod]) {
      const node = document.querySelector(selector);
      const rect = node?.getBoundingClientRect();
      for (const [panel, box] of panelBounds) {
        if (rect && Math.min(box.right, rect.right) - Math.max(box.left, rect.left) > 1 &&
            Math.min(box.bottom, rect.bottom) - Math.max(box.top, rect.top) > 1) {
          covered.push({ panel: panel.className, target: selector, panelRect: box, targetRect: rect.toJSON() });
        }
      }
      if (!hitTest(node, rect)) {
        const blocker = rect && document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        missed.push({ target: selector, targetRect: rect?.toJSON(), blocker: blocker?.outerHTML.slice(0, 160) });
      }
    }
    return { covered, missed, count: hitTargets.length };
  })()`);
  assert.deepEqual(result.covered, [], `${label}: chat or picker overlaps the board, dice, own pod or controls`);
  assert.deepEqual(result.missed, [], `${label}: failed hit tests`);
  console.log(`PASS ${label}: ${result.count} hit targets and own pod`);
}

async function checkChat(page, label, portrait) {
  const result = await page.evaluate(`(() => {
    const hitTest = ${hitTest};
    const chat = document.querySelector('${chat}');
    const controls = ['.social-line-text', 'input[name="message"]', 'button[type="submit"]'];
    if (${portrait} && controls.some(selector => !hitTest(chat.querySelector(selector)))) {
      chat.scrollIntoView({ block: 'end', behavior: 'instant' });
    }
    const { x, y, width, height, right, bottom } = chat.getBoundingClientRect();
    const dock = document.querySelector('#playDock');
    const dockTop = getComputedStyle(dock).position === 'fixed' ? dock.getBoundingClientRect().top : innerHeight;
    return {
      panel: [x, y, width, height].map(Math.round),
      fits: width > 0 && height > 0 && x >= -1 && y >= -1 && right <= innerWidth + 1 && bottom <= dockTop + 1,
      missed: controls.filter(selector => !hitTest(chat.querySelector(selector))),
    };
  })()`);
  assert(result.fits, `${label}: chat was clipped at the viewport edge: ${result.panel.join(', ')}`);
  assert.deepEqual(result.missed, [], `${label}: visibility of chat line, message field and Send button`);
  if (portrait) {
    const viewportHeight = await page.evaluate('innerHeight');
    assert(result.panel[3] <= viewportHeight * 0.4 + 1, `${label}: portrait chat exceeds 40% of the viewport`);
  }
}

async function openPicker(page) {
  await page.click('#btnEmote');
  await page.wait(`document.querySelector(${JSON.stringify(picker)}) !== null`, 'opened emote picker');
}

async function checkPicker(page, label, portrait) {
  const result = await page.evaluate(`(() => {
    const hitTest = ${hitTest};
    const popup = document.querySelector(${JSON.stringify(picker)});
    const dismiss = popup.querySelector('.close-button');
    const choice = popup.querySelector('.social-choice');
    const dockTop = ${portrait} ? document.querySelector('#playDock').getBoundingClientRect().top : innerHeight;
    if (${portrait} && (popup.getBoundingClientRect().bottom > dockTop + 1 || !hitTest(dismiss) || !hitTest(choice))) {
      popup.scrollIntoView({ block: 'end', behavior: 'instant' });
    }
    const rect = popup.getBoundingClientRect();
    return rect.left >= -1 && rect.top >= -1 && rect.right <= innerWidth + 1 && rect.bottom <= dockTop + 1 &&
      hitTest(dismiss) && hitTest(choice);
  })()`);
  assert(result, `${label}: emote picker is clipped or inaccessible`);
}

async function measureBoard(page, width, height, state, closed) {
  const label = `${width}x${height} ${state}`;
  const result = await page.evaluate(`(() => ({
    viewport: [innerWidth, innerHeight], scrollHeight: document.scrollingElement.scrollHeight,
    // Page coordinates: scrolling the page to show chat is fine, a layout jump is not.
    board: (({ x, y, width, height, top, right, bottom, left }) => ({ x: x + scrollX, y: y + scrollY,
      width, height, top, right, bottom, left }))(document.querySelector('.lr-board').getBoundingClientRect()),
    powers: [...document.querySelectorAll('#powerCard:not(.hidden) .power-slot')].map(node => node.getBoundingClientRect().toJSON()),
    controls: document.querySelector('#playDock').getBoundingClientRect().toJSON(),
    pods: [...document.querySelectorAll('.lr-pod:not(.lr-off)')].map(pod => ({
      seat: pod.dataset.seat, rect: pod.getBoundingClientRect().toJSON(),
    })),
  }))()`);
  const { board, pods, powers, controls, scrollHeight } = result;
  assert.deepEqual(result.viewport, [width, height], `${label}: viewport dimensions`);
  assert(board.width > 0 && board.height > 0, `${label}: board is visible`);
  if (closed) {
    for (const edge of ['x', 'y', 'width', 'height']) {
      assert(Math.abs(closed[edge] - board[edge]) <= 1,
        `${label}: board ${edge} changed from ${closed[edge]} to ${board[edge]}`);
    }
  }
  if (width > height && width <= 1024) {
    assert(scrollHeight <= height + 1, `${label}: page scroll height is ${scrollHeight}`);
    assert(Math.min(board.width, board.height) >= height * 0.88,
      `${label}: board is ${board.width}x${board.height}, needs ${height * 0.88}px per side`);
    assert.equal(pods.length, 4, `${label}: all four player pods are present`);
    for (const power of powers) {
      assert(power.top >= controls.top - 1 && power.bottom <= controls.bottom + 1 &&
        power.left >= controls.left - 1 && power.right <= controls.right + 1,
      `${label}: a power-up slot is clipped by the controls column: ${JSON.stringify({ power, controls })}`);
    }
    for (const { seat, rect } of pods) {
      assert(rect.width > 0 && rect.height > 0 && rect.left >= -1 && rect.top >= -1 &&
        rect.right <= width + 1 && rect.bottom <= height + 1, `${label}: seat ${seat} pod is clipped`);
      // The 600px playing area starts 16px in from the 632px board artwork's edges.
      const inset = board.width * 16 / 632;
      const overlapWidth = Math.min(board.right - inset, rect.right) - Math.max(board.left + inset, rect.left);
      const overlapHeight = Math.min(board.bottom - inset, rect.bottom) - Math.max(board.top + inset, rect.top);
      assert(overlapWidth <= 1 || overlapHeight <= 1, `${label}: seat ${seat} pod overlaps playing tiles`);
    }
  }
  console.log(`PASS ${label}: board ${board.width.toFixed(2)}x${board.height.toFixed(2)} at ` +
    `${board.x.toFixed(2)},${board.y.toFixed(2)}; page height ${scrollHeight}`);
  return board;
}

async function save(page, state, width, height) {
  const filename = `${baseline ? 'before' : 'after2'}-${state}-${width}x${height}.png`;
  writeFileSync(join(shotDir, filename), Buffer.from(await page.screenshot(), 'base64'));
  console.log(`Captured ${filename}`);
}

async function prepareViewport(page, width, height) {
  await page.resize(width, height, width <= 1024);
  await page.evaluate(`document.fonts.ready.then(() => {
    document.activeElement.blur();
    return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  })`);
  await pageTop(page);
}

function pageTop(page) {
  return page.evaluate(`(() => {
    const options = { top: 0, behavior: 'instant' };
    document.querySelector('.ludo-page').scrollTo(options);
    window.scrollTo(options);
  })()`);
}

async function captureBaseline(page) {
  for (const [width, height] of [desktop, portraitSizes[0], landscapeSizes[0]]) {
    await prepareViewport(page, width, height);
    for (const open of [false, true]) {
      await setChat(page, open);
      if (open && width < 1000) {
        await page.evaluate(`document.querySelector('${chat}').scrollIntoView({ block: 'center', behavior: 'instant' })`);
      }
      await save(page, open ? 'open' : 'closed', width, height);
    }
  }
}

async function capture(page) {
  mkdirSync(shotDir, { recursive: true });
  if (baseline) return captureBaseline(page);
  const ownSeat = page.messages.find(message => message.type === 'match_start').you.seat;
  const expand = `${chat} .chat-expand`;
  for (const [width, height] of [...landscapeSizes, ...portraitSizes, desktop]) {
    const size = `${width}x${height}`;
    const portrait = width < height;
    const screenshot = width <= 1024;
    await prepareViewport(page, width, height);
    await setChat(page, false);
    await pageTop(page);
    const closed = await measureBoard(page, width, height, 'closed');
    if (screenshot) await save(page, 'closed', width, height);

    await setChat(page, true);
    await measureBoard(page, width, height, 'open', closed);
    await checkHitTargets(page, `${size} open`, ownSeat);
    await checkChat(page, `${size} open`, portrait);
    if (screenshot) await save(page, 'open', width, height);

    const openAtChat = await page.evaluate(`(({ x, y, width, height }) => ({ x: x + scrollX, y: y + scrollY, width, height }))(
      document.querySelector('.lr-board').getBoundingClientRect())`);
    if (await page.evaluate(`document.querySelector('${expand}').hidden`)) {
      // Full-height chat has no visible Expand control, but its expanded state must keep the board fixed too.
      await page.evaluate(`document.querySelector('${expand}').click()`);
    } else {
      await page.click(expand);
    }
    await page.wait(`document.querySelector('${chat}[data-expanded]') !== null`, 'expanded chat');
    await measureBoard(page, width, height, 'expanded from chat position', openAtChat);
    await pageTop(page);
    await measureBoard(page, width, height, 'expanded', closed);
    await checkHitTargets(page, `${size} expanded`, ownSeat);
    await checkChat(page, `${size} expanded`, portrait);
    await pageTop(page);

    await openPicker(page);
    await measureBoard(page, width, height, 'expanded with picker', closed);
    await checkHitTargets(page, `${size} expanded with picker`, ownSeat);
    await checkPicker(page, `${size} expanded with picker`, portrait);
    await page.click(`${picker} .close-button`);
    await pageTop(page);
    await setChat(page, false);
    await measureBoard(page, width, height, 'closed again', closed);

    await openPicker(page);
    await measureBoard(page, width, height, 'picker without chat', closed);
    await checkHitTargets(page, `${size} picker without chat`, ownSeat);
    await checkPicker(page, `${size} picker without chat`, portrait);
    await page.click(`${picker} .close-button`);
  }
}

async function main() {
  if (baseline) prepareBaseline();
  const stack = await startStack({ ludoBaseline: baseline });
  try {
    const browser = await startBrowser();
    try {
      if (process.argv.includes('--scenarios')) {
        await runScenarios(browser, stack.origin);
        return;
      }
      const { host, guest } = await enterRoom(browser, stack.origin);
      await sendChat(host, guest);
      await capture(host);
      if (!baseline) await sendReactions(host, guest);
      for (const page of [host, guest]) assert.deepEqual(page.exceptions, []);
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error(stack.diagnostics());
    throw error;
  } finally {
    await stack.close();
  }
}

async function runScenarios(browser, origin) {
  const page = await browser.newPage();
  await page.resize(1280, 800);
  await page.navigate(`${origin}${path}dev/render-demo.html?rm=1`);
  await page.wait('!!window.demo', 'Ludo renderer harness');
  const entries = await page.evaluate(`Object.entries(demo.D.scenarios).map(([key, scenario]) => [key, scenario.title])`);
  for (const [key, title] of entries) {
    await page.evaluate(`window.scenarioResult = null; void demo.run(${JSON.stringify(key)}).then(() => { scenarioResult = true; }, error => { scenarioResult = String(error.stack || error); });`);
    const result = await page.wait('window.scenarioResult', `renderer scenario ${title}`, 45_000);
    assert.equal(result, true, title);
    console.log(`PASS renderer scenario ${title}`);
  }
  for (const file of ['real-game.json', 'real-game-classic.json']) {
    const exists = await page.evaluate(`fetch('fixtures/${file}?v=1').then(response => response.ok)`);
    if (!exists) {
      console.log(`SKIP replay fixture absent: ${file}`);
      continue;
    }
    const result = await page.evaluate(`demo.replay('${file}', { fast: true })`);
    assert.equal(result.mismatches, 0, file);
    console.log(`PASS replay ${file}: ${result.checked} sequences`);
  }
  assert.deepEqual(page.exceptions, []);
  console.log(`PASS ${entries.length} Ludo renderer scenarios`);
}

main().catch(error => { console.error(error); process.exitCode = 1; });

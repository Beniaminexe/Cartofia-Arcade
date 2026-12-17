// node dev/check-lobby.cjs — the actual dev app, isolated cookies, DB and WebSockets.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:net');
const { join, resolve } = require('node:path');
const { tmpdir } = require('node:os');
const { startBrowser, waitFor } = require('./browser.cjs');
const { checkBuild } = require('./stamp-build.cjs');
const python = process.env.RUMMY_PYTHON || process.env.CARTOPOLY_PYTHON ||
  resolve(__dirname, '../../../../../.venv311/Scripts/python.exe');
const helper = join(__dirname, 'lobby-seed.py');
const shots = join(__dirname, 'shots/lobby');
const sizes = [[1440, 900], [844, 390], [390, 844]];
const pages = [];
const host = '127.0.0.1';
const count = selector => `document.querySelectorAll(${JSON.stringify(selector)}).length`;
let screenshots = 0;

async function freePort() {
  for (let port = 8821; port <= 8829; port++) {
    if (await new Promise(done => {
      const server = createServer();
      server.once('error', () => done(false));
      server.listen(port, host, () => server.close(() => done(true)));
    })) return port;
  }
  throw new Error('All Cartopoly test ports are busy');
}

// browser.cjs captures uncaught exceptions and incoming frames. Also audit console
// calls, resource errors, response codes and fetch rejections before any scripts run.
function audit() {
  const errors = window.lobbyErrors = [];
  window.lobbyRequests = [];
  // Outgoing intents, so each pointer click can be tied to the message it sent.
  const sent = window.lobbySent = [];
  const send = WebSocket.prototype.send;
  WebSocket.prototype.send = function (data) {
    try { sent.push(JSON.parse(data)); } catch {}
    return send.call(this, data);
  };
  const original = console.error;
  console.error = (...args) => { errors.push(args.join(' ')); original(...args); };
  addEventListener('unhandledrejection', event => errors.push(String(event.reason)));
  addEventListener('error', event => errors.push(event.message || event.target.src || event.target.href || 'resource error'), true);
  const fetch = window.fetch;
  // Guests get 401 from their stats and from the invite sheet's friends list; both handle it.
  const allowed = (url, status) => status === 401 &&
    ['/api/cartopoly/stats/me', '/api/profile/me/friends'].includes(new URL(url, location.href).pathname);
  window.fetch = async (...args) => {
    const path = args[0].url || args[0];
    window.lobbyRequests.push(path);
    try {
      const response = await fetch(...args);
      if (!response.ok && !allowed(path, response.status)) errors.push(path + ' ' + response.status);
      return response;
    } catch (error) {
      errors.push(path + ' ' + error);
      throw error;
    }
  };
  new PerformanceObserver(list => {
    for (const { name, responseStatus } of list.getEntries()) {
      if (!name.startsWith('http')) continue;
      if (new URL(name).hostname !== '127.0.0.1' || (!responseStatus || responseStatus >= 400) && !allowed(name, responseStatus))
        errors.push(name + ' ' + responseStatus);
    }
  }).observe({ type: 'resource', buffered: true });
}

async function open(browser, origin, signed, name) {
  const page = await browser.newPage();
  pages.push(page);
  await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `(${audit})();
    sessionStorage.setItem('cartopoly-guest', JSON.stringify(${JSON.stringify(name || 'Spud Fan')}));
    localStorage.setItem('cartopoly-how-to-play', 'seen');` });
  await page.resize(1440, 900);
  await page.navigate(origin + (signed ? '/__dev/login/Stefan' : '/arcade/cartopoly/'));
  const welcome = await waitFor(() => page.messages.find(m => m.type === 'welcome'), 'welcome');
  assert.equal(welcome.guest, !signed);
  await page.wait(`${count('.cp-body[aria-busy="false"]')} === 4 && document.readyState === 'complete'`, 'all lobby sections');
  await clean(page);
  return page;
}

async function clean(page) {
  assert.deepEqual(page.exceptions, []);
  assert.deepEqual(page.messages.filter(m => m.type === 'error'), []);
  assert.deepEqual(await page.evaluate('window.lobbyErrors'), []);
  assert.ok(await page.evaluate(`!document.querySelector('.room-home')?.textContent.includes("Couldn't load")`));
}

// True when the element is drawn whole: nothing between it and the page clips it (no inner scroller hides it).
const unclipped = selector => `(() => {
  const el = document.querySelector(${JSON.stringify(selector)});
  if (!el?.checkVisibility()) return false;
  const box = el.getBoundingClientRect();
  for (let up = el.parentElement; up && up !== document.body; up = up.parentElement) {
    if (getComputedStyle(up).overflowY === 'visible') continue;
    const clip = up.getBoundingClientRect();
    if (box.top < clip.top - 1 || box.bottom > clip.bottom + 1) return false;
  }
  return true;
})()`;

async function capture(page, label, verify) {
  await page.call('Page.bringToFront');
  for (const [w, h] of sizes) {
    await page.resize(w, h, w < 1000);
    const [width, height] = await page.evaluate(`(async () => {
      scrollTo(0, 0);
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('#scene img, .home-art img')].map(image => {
        image.loading = 'eager';
        return image.decode();
      }));
      await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      return [document.documentElement.scrollWidth, document.documentElement.scrollHeight];
    })()`);
    assert.ok(width <= w, label + ' horizontal overflow at ' + w + ': ' + width);
    if (verify) await verify(w, h);
    const full = w < 1000 && label !== 'room';
    const data = full ? (await page.call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true,
      clip: { x: 0, y: 0, width: w, height, scale: 1 } })).data : await page.screenshot();
    const png = Buffer.from(data, 'base64');
    assert.equal(png.readUInt32BE(16), w);
    assert.equal(png.readUInt32BE(20), full ? height : h);
    writeFileSync(join(shots, `${label}-${w}x${h}.png`), png);
    screenshots++;
  }
  await page.resize(1440, 900);
}

async function frame(page, type, click, test = () => true) {
  const mark = page.messages.length;
  await page.click(click);
  return waitFor(() => page.messages.slice(mark).find(m => m.type === type && test(m)), click + ' → ' + type);
}

async function leave(page) {
  await page.click('#leave-room');
  await page.wait(`${count('.cp-body[aria-busy="false"]')} === 4`, 'return home');
}

// page.click is real pointer input: it scrolls the element into view, checks the
// element is what sits under its on-screen centre, then sends CDP mouse press and
// release there. Never element.click(). Waits for the intent sent (a predicate on
// outgoing frames) and for the incoming frame that shows its effect.
async function tap(page, selector, { sent, got, what = selector } = {}) {
  const mark = page.messages.length;
  const sentMark = await page.evaluate('lobbySent.length');
  await page.click(selector);
  if (sent) await page.wait(`lobbySent.slice(${sentMark}).some(${sent})`, what + ' sends its intent');
  if (got) return waitFor(() => page.messages.slice(mark).find(got), what + ' takes effect');
}

async function pointerRoom(browser, origin) {
  const host = await open(browser, origin, false, 'Hash Brown');
  const guest = await open(browser, origin, false, 'Tater');
  for (const page of [host, guest]) await page.resize(390, 844, true);
  const room = await tap(host, '#create-room', { sent: 'm => m.type === "create_room" && m.listed === true',
    got: m => m.type === 'room_update' && m.you_host });
  const tested = ['create'];
  const update = test => m => m.type === 'room_update' && test(m);
  const listed = async () => (await (await fetch(origin + '/api/cartopoly/tables')).json()).tables.some(t => t.code === room.code);

  // Private: code only, both ways, checked against the public tables route.
  await tap(host, '.cp-private', { sent: 'm => m.type === "set_listed" && m.listed === false', got: update(m => !m.listed) });
  assert.ok(await host.evaluate('document.querySelector("#private-room").checked') && !await listed());
  await tap(host, '.cp-private', { sent: 'm => m.type === "set_listed" && m.listed === true', got: update(m => m.listed) });
  assert.ok(!await host.evaluate('document.querySelector("#private-room").checked') && await listed());
  tested.push('private switch');

  // Invite: copy the link, and the friends sheet opens for this room and closes.
  await tap(host, '#copy-invite');
  await host.wait(`document.querySelector('#copy-invite [role="status"]').textContent !== ''`, 'copy invite status');
  await tap(host, '#lobby-invite-friends');
  await host.wait(`document.querySelector('.invite-dialog')?.open &&
    document.querySelector('.invite-context').textContent.includes(${JSON.stringify(room.code)}) &&
    document.querySelector('.invite-people').textContent === 'Sign in to invite friends'`, 'invite sheet');
  await tap(host, '.invite-close');
  await host.wait('!document.querySelector(".invite-dialog").open', 'invite sheet closes');
  tested.push('copy invite', 'invite friends');

  // Table rules: style, board, end, both steppers, three switches, reset, fold.
  const settings = (key, value) => update(m => m.settings[key] === value);
  await tap(host, '[data-style="classic"]', { sent: 'm => m.type === "set_settings" && m.preset === "classic"',
    got: update(m => m.preset === 'classic') });
  await tap(host, 'label:has(> [name="board"][value="grand"])', { got: settings('board', 'grand') });
  const ended = await tap(host, 'label:has(> [name="end_mode"][value="round_limit"])',
    { got: update(m => m.preset === 'custom' && m.settings.end_mode === 'round_limit') });
  const rounds = ended.settings.round_limit;
  const more = await tap(host, '[data-step="round_limit"][data-dir="1"]', { got: update(m => m.settings.round_limit !== rounds) });
  await tap(host, '[data-step="round_limit"][data-dir="-1"]', { got: update(m => m.settings.round_limit !== more.settings.round_limit) });
  const titles = more.settings.dealt_properties;
  await tap(host, `[data-step="dealt_properties"][data-dir="${titles < 3 ? 1 : -1}"]`,
    { got: update(m => m.settings.dealt_properties !== titles) });
  for (const name of ['twist', 'turn_timer', 'speed_die']) {
    const before = (await host.evaluate(`document.querySelector('#room-settings [name="${name}"]').checked`));
    await tap(host, `label.rule-switch:has([name="${name}"])`, { got: update(m => Boolean(
      name === 'twist' ? m.settings.twist === 'market' : name === 'turn_timer' ? m.settings.turn_timer : m.settings.speed_die) !== before) });
  }
  await tap(host, '[data-reset]', { sent: 'm => m.type === "set_settings" && m.preset === "classic"',
    got: update(m => m.preset === 'classic') });
  for (const open of [false, true]) {
    await tap(host, '.lobby-rules > summary');
    assert.equal(await host.evaluate('document.querySelector(".lobby-rules").open'), open);
  }
  tested.push('style', 'board', 'game ends', 'rounds +/-', 'titles', 'market events', 'turn timer', 'speed die', 'reset rules', 'rules fold');

  // Seats: add a bot, remove it.
  await tap(host, '[data-add-bot="1"]', { sent: 'm => m.type === "add_bot" && m.seat === 1', got: update(m => m.seats[1]?.kind === 'bot') });
  await tap(host, '[data-remove-bot="1"]', { sent: 'm => m.type === "remove_bot" && m.seat === 1', got: update(m => !m.seats[1]) });
  tested.push('add bot', 'remove bot');

  // A second player: Join by code, ready and not ready, watch, sit, pawn, leave.
  await guest.evaluate(`document.querySelector('#cp-code').value = ${JSON.stringify(room.code)}`);
  const seat = (await tap(guest, '#join-room button[type="submit"]:not([name])', { got: update(m => m.code === room.code) })).you_seat;
  assert.equal(seat, 1);
  await tap(guest, '[data-ready]', { sent: 'm => m.type === "set_ready" && m.ready === true', got: update(m => m.seats[seat].ready) });
  assert.equal(await guest.evaluate('document.querySelector("[data-ready]").textContent'), 'Mark not ready');
  await tap(guest, '[data-ready]', { sent: 'm => m.type === "set_ready" && m.ready === false', got: update(m => !m.seats[seat].ready) });
  await tap(guest, '#watch-table', { sent: 'm => m.type === "pick_seat" && m.seat === null', got: update(m => m.you_seat === null) });
  assert.equal(await guest.evaluate('document.querySelector("#room-start-status").textContent'), 'You are watching as a spectator.');
  await tap(guest, '[data-pick-seat="2"]', { sent: 'm => m.type === "pick_seat" && m.seat === 2', got: update(m => m.you_seat === 2) });
  if (!await guest.evaluate('document.querySelector(".lobby-appearance").open')) await tap(guest, '.lobby-appearance > summary');
  const pawn = await guest.evaluate('document.querySelector(\'[data-pick-pawn][aria-disabled="false"]:not([aria-pressed="true"])\').dataset.pickPawn');
  await tap(guest, `[data-pick-pawn="${pawn}"]`, { sent: `m => m.type === "pick_pawn" && m.pawn === "${pawn}"`, got: update(m => m.seats[2].pawn === pawn) });
  await tap(guest, '#leave-room', { sent: 'm => m.type === "leave"', got: m => m.type === 'room_closed' && m.reason === 'left' });
  await guest.wait(`${count('.cp-body[aria-busy="false"]')} === 4`, 'guest back home');
  await waitFor(() => host.messages.findLast(m => m.type === 'room_update')?.seats.filter(Boolean).length === 1, 'seat freed');
  tested.push('join by code', 'ready', 'not ready', 'watch (spectate)', 'sit', 'pawn', 'leave');

  // Host: fill the table with bots and start.
  await tap(host, '#fill-bots', { sent: 'm => m.type === "add_bot"', got: update(m => m.seats.every(Boolean)) });
  await host.wait('!document.querySelector("#start-match").disabled', 'start enabled');
  await tap(host, '#start-match', { sent: 'm => m.type === "start"', got: m => m.type === 'match_start' });
  await host.wait('document.body.dataset.scene === "board"', 'board after start');
  tested.push('fill with bots', 'start');

  // Reloading mid-match offers the table back above the full home page.
  await host.navigate(origin + '/arcade/cartopoly/');
  await host.wait(`${count('.cp-body[aria-busy="false"]')} === 4 && !document.querySelector('.room-rejoin').hidden &&
    document.querySelector('.room-rejoin-code').textContent === 'Table ${room.code}'`, 'rejoin card');
  assert.equal(await host.evaluate(count(`#cp-tables [data-code="${room.code}"] [data-action="join"]`)), 0, 'no Join on your own table');
  await capture(host, 'rejoin');
  await host.resize(390, 844, true);
  await tap(host, '#rejoin-table', { sent: 'm => m.type === "sync"' });
  await host.wait('document.body.dataset.scene === "board"', 'board after rejoin');
  tested.push('rejoin');
  for (const page of [host, guest]) await clean(page);
  console.log(`PASS pointer input at 390x844: ${tested.join(', ')}`);
}

async function run(browser, origin, env) {
  for (const signed of [false, true]) {
    const page = await open(browser, origin, signed);
    assert.equal(await page.evaluate(count('#cp-tables li, #cp-ranks li[data-username], .cp-earned')), 0);
    assert.ok(await page.evaluate('document.querySelector("#cp-ranks").innerText.includes("No Quick results yet. Be the first.")'));
    // One real empty state with a crew piece, no skeleton or placeholder rows once loaded.
    assert.equal(await page.evaluate(count('#cp-ranks :is(.cp-skeleton, li)')), 0, 'empty leaderboard has no skeleton rows');
    assert.ok(await page.evaluate(`document.querySelector('#cp-ranks .cp-board-empty img[src*="crew/"]')?.complete`));
    assert.ok(await page.evaluate(`document.querySelector('#cp-tables .cp-message .button.primary')?.textContent === 'Start one.'`));
    assert.ok(await page.evaluate('document.querySelector("#cp-tables").innerText.includes("No open tables.")'));
    if (signed) assert.deepEqual(await page.evaluate('[...document.querySelectorAll("dd")].map(el => el.textContent)'), ['0','0','—','—','—']);
    else assert.equal(await page.evaluate(count('.room-home a[href="/account/#login"]')), 2);
    await capture(page, signed ? 'empty-signed-in' : 'empty-guest');
  }
  console.log('PASS empty and guest states');
  execFileSync(python, ['-B', helper, 'seed'], { env, windowsHide: true });
  const codes = [];
  for (const [name, preset, bots] of [['Mash', 'party', 3], ['Chip', 'classic', 1], ['Spud Fan', 'quick', 0]]) {
    const page = await open(browser, origin, false, name);
    const room = await frame(page, 'room_update', '#create-room');
    assert.ok(room.listed && room.you_host);
    assert.equal(room.seats[0].name, name);
    if (preset !== 'quick') await frame(page, 'room_update', `[data-style="${preset}"]`, m => m.preset === preset);
    for (let i = 1; i <= bots; i++) await frame(page, 'room_update', `[data-add-bot="${i}"]`, m => m.seats[i]?.kind === 'bot');
    codes.unshift(room.code);
  }
  const guest = await open(browser, origin, false);
  const me = await open(browser, origin, true);
  for (const page of [guest, me]) {
    assert.equal(await page.evaluate(count('#cp-tables li')), 3);
    assert.equal(await page.evaluate(count('#cp-ranks li')), 10);
    assert.equal(await page.evaluate(count('#cp-ranks img')) > 0, true);
    assert.equal(await page.evaluate(count('.cp-earned')), page === me ? 6 : 0);
    assert.equal(await page.evaluate(count('#cp-awards progress')), page === me ? 3 : 0);
    assert.equal(await page.evaluate(count('#cp-ranks .cp-own')), Number(page === me));
    await capture(page, page === me ? 'full-signed-in' : 'full-guest', async (w, h) => {
      const ranks = await page.evaluate(`(() => {
        const box = document.querySelector('#cp-ranks');
        return { rows: box.querySelectorAll('li').length, inner: box.scrollHeight - box.clientHeight };
      })()`);
      assert.equal(ranks.rows, 10, 'ten leaderboard rows at ' + w);
      assert.ok(ranks.inner <= 1, 'leaderboard has no inner scroller at ' + w + 'x' + h);
      for (let i = 1; i <= 10; i++) assert.ok(await page.evaluate(unclipped(`#cp-ranks li:nth-child(${i})`)), `leaderboard row ${i} shown whole at ${w}x${h}`);
      if (page === me) assert.ok(await page.evaluate(unclipped('#cp-ranks .cp-own')), 'own row visible at ' + w);
    });
  }
  await me.click('#filter-classic');
  await me.click('#filter-fastest_win');
  await me.wait(`lobbyRequests.some(path => path.endsWith('preset=classic&sort=fastest_win&limit=10')) &&
    document.querySelector('#cp-ranks .cp-own b')?.textContent === '5 min 27 s'`, 'Classic fastest win and own rank');
  await me.call('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowLeft' });
  await me.wait(`document.activeElement.id === 'filter-richest_finish' && document.querySelector('#cp-ranks .cp-own b')?.textContent === '6,332 G'`);
  await me.click('#cp-expand');
  assert.ok(await me.evaluate('document.querySelector("#cp-awards li:last-child").checkVisibility()'));
  console.log('PASS seeded profiles, progress, leaderboard tabs and keyboard selection');
  // Every name links to its profile, and a pointer tap anywhere on a row at 390x844 opens it.
  const visitor = await open(browser, origin, false, 'Spud Visitor');
  await visitor.resize(390, 844, true);
  const links = await visitor.evaluate(`[...document.querySelectorAll('#cp-ranks li[data-username]')]
    .map(row => [row.dataset.username, row.querySelector('a.cp-profile')?.getAttribute('href')])`);
  assert.equal(links.length, 10);
  for (const [user, href] of links) assert.equal(href, '/u/' + encodeURIComponent(user), 'profile link for ' + user);
  await visitor.click('#cp-ranks li:nth-child(4)');
  await visitor.wait('location.pathname === ' + JSON.stringify(links[3][1]), 'row tap opens the profile');
  pages.splice(pages.indexOf(visitor), 1);
  await visitor.dispose();
  console.log('PASS every leaderboard name links to /u/<slug>; a row tap at 390x844 opens the profile');

  const row = `#cp-tables [data-code="${codes[0]}"]`;
  const joined = await frame(me, 'room_update', row + ' [data-action="join"]');
  assert.equal(joined.code, codes[0]);
  assert.equal(joined.you_seat, 1);
  assert.equal(joined.seats[1].username, 'stefan');
  const watched = await frame(guest, 'room_update', row + ' [data-action="watch"]');
  assert.equal(watched.code, codes[0]);
  assert.equal(watched.you_seat, null);
  await leave(guest);
  await guest.evaluate(`document.querySelector('#cp-code').value = '${codes[1]}'`);
  assert.equal((await frame(guest, 'room_update', '[name="spectate"]')).you_seat, null);
  await leave(guest);
  console.log('PASS open-table Join and Watch, Watch by code');

  const room = await frame(guest, 'room_update', '#create-room');
  const listed = async () => (await (await fetch(origin + '/api/cartopoly/tables')).json()).tables.some(t => t.code === room.code);
  assert.ok(room.listed && await listed());
  await frame(guest, 'room_update', '[data-add-bot="1"]');
  await capture(guest, 'room', async (w, h) => {
    const room = await guest.evaluate(`(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const content = document.querySelector('.lobby-content');
      const footer = rect('.lobby-footer').top;
      const picker = rect('.pawn-picker');
      const result = { seats: rect('.seats').top, rules: rect('.lobby-rules').top, footer, open: document.querySelector('.lobby-appearance').open,
        pickerInView: content.scrollTop === 0 && picker.top >= rect('.lobby-content').top && picker.bottom <= footer,
        fits: content.scrollHeight <= content.clientHeight + 1, over: content.scrollHeight - content.clientHeight };
      // Reachable: scrolled into view, the first pawn is what sits under its centre.
      const pawn = document.querySelector('[data-pick-pawn]');
      pawn.scrollIntoView({ block: 'nearest' });
      const box = pawn.getBoundingClientRect();
      result.pawnHit = pawn.contains(document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2));
      content.scrollTop = 0;
      scrollTo(0, 0);
      return result;
    })()`);
    assert.ok(room.open && room.pawnHit, 'pawn picker reachable at ' + w + 'x' + h + ' ' + JSON.stringify(room));
    if (w === 1440) assert.ok(room.pickerInView && room.fits, 'every room section shown without scrolling at 1440x900 ' + JSON.stringify(room));
    if (w === 390) assert.ok(room.seats < room.rules && room.seats < room.footer - 120, 'seats before rules at 390x844 ' + JSON.stringify(room));
  });
  await frame(guest, 'room_update', '.cp-private', m => !m.listed);
  assert.ok(!await listed());
  await frame(guest, 'room_update', '.cp-private', m => m.listed);
  assert.ok(await listed());
  await leave(guest);
  await guest.evaluate('document.querySelector("#bot-count").value = "5"');
  const start = await frame(guest, 'match_start', '#practice');
  assert.equal(start.state.seats.filter(seat => seat.kind === 'bot').length, 5);
  assert.equal(start.you_seat, 0);
  const updates = guest.messages.filter(m => m.type === 'room_update' && m.code === start.code);
  assert.ok(updates.length && updates.every(m => m.listed === false));
  await guest.wait('document.body.dataset.scene === "board"');
  console.log('PASS Create, privacy both ways, private Practice with five bots');
  await pointerRoom(browser, origin);
  for (const page of pages) await clean(page);
  assert.equal(screenshots, 18);
  console.log(`PASS ${screenshots} screenshots in ${shots}, ${pages.length} clean browser contexts`);
}

async function main() {
  checkBuild();
  mkdirSync(shots, { recursive: true });
  const port = await freePort();
  const data = mkdtempSync(join(tmpdir(), 'cartopoly-lobby-'));
  const env = { ...process.env, CARTOPOLY_DEV_DATA_DIR: data };
  const child = spawn(python, ['-B', helper, String(port)], { env, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
  let browser, output = '', diagnostics = '';
  const closed = new Promise(done => child.once('close', done));
  child.stdout.on('data', data => { output += data; });
  child.stderr.on('data', data => { diagnostics = (diagnostics + data).slice(-3000); });
  child.once('error', error => { diagnostics = String(error); });
  try {
    await waitFor(() => output.includes('Lobby ready'), 'Cartopoly on port ' + port, 15000);
    browser = await startBrowser();
    await run(browser, `http://${host}:${port}`, env);
  } catch (error) {
    console.error(diagnostics.split('\n').filter(line => !line.includes('HTTP/1.1" 2')).join('\n'));
    throw error;
  } finally {
    try { await browser?.close(); } finally {
      child.kill();
      await closed;
      rmSync(data, { recursive: true, force: true, maxRetries: 4 });
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });

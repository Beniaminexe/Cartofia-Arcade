'use strict';
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { createServer } = require('node:net');
const { createInterface } = require('node:readline');
const { startBrowser, waitFor } = require('./browser.cjs');

const python = process.env.RUMMY_PYTHON || resolve(__dirname, '../../../../../.venv311/Scripts/python.exe');
const shots = join(__dirname, 'shots', 'lobby');
const sizes = [[1440, 900], [844, 390], [390, 844]];
if (process.platform === 'win32') process.env.CHROMIUM_NO_SANDBOX ??= '1';

async function freePort() {
  for (let port = 8811; port <= 8819; port++) {
    const available = await new Promise(resolve => {
      const probe = createServer();
      probe.once('error', () => resolve(false));
      probe.listen(port, '127.0.0.1', () => probe.close(() => resolve(true)));
    });
    if (available) return port;
  }
  throw Error('No free Rummy port in 8811–8819');
}

async function run() {
  const port = await freePort();
  const origin = 'http://127.0.0.1:' + port;
  const data = mkdtempSync(join(tmpdir(), 'rummy-lobby-'));
  const env = { ...process.env, PYTHONUTF8: '1', PYTHONDONTWRITEBYTECODE: '1', RUMMY_DEV_DATA_DIR: data };
  const server = spawn(python, [join(__dirname, 'serve.py'), '--port', String(port)],
    { env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  const closed = new Promise(resolve => server.once('close', resolve));
  let ready, failure, diagnostic = '', browser, captures = 0;
  const errors = [], pages = [];
  server.on('error', e => { failure = e; });
  createInterface({ input: server.stdout }).on('line', line => {
    if (line === 'Spud Rummy dev stack: ' + origin) ready = true;
  });
  createInterface({ input: server.stderr }).on('line', line => {
    diagnostic = (diagnostic + '\n' + line).slice(-2000);
    if (/HTTP\/1\.\d" [45]\d\d/.test(line)) errors.push(line);
  });

  function clean(p) {
    assert.deepEqual(p.exceptions, [], 'Browser errors ' + p.exceptions.join('\n'));
    assert.deepEqual(p.messages.filter(m => m.type === 'error'), []);
  }
  async function frame(p, type, test = () => true, offset = 0) {
    return waitFor(() => {
      clean(p);
      return p.messages.slice(offset).find(m => m.type === type && test(m));
    }, type, 15000);
  }
  async function page(name, signed = false) {
    const p = await browser.newPage();
    pages.push(p);
    await p.resize(1440, 900);
    await p.call('Page.addScriptToEvaluateOnNewDocument', { source: `
      sessionStorage.setItem('rummy-guest', JSON.stringify(${JSON.stringify(name)}));
      window.requests = [];
      window.failed = [];
      window.sent = [];
      const originalSend = WebSocket.prototype.send;
      WebSocket.prototype.send = function (data) {
        try { sent.push(JSON.parse(data)); } catch {}
        return originalSend.call(this, data);
      };
      const originalFetch = window.fetch;
      window.fetch = async (...args) => {
        const url = String(args[0]?.url || args[0]);
        requests.push(url);
        try {
          const r = await originalFetch(...args);
          if (!r.ok) failed.push(url + ' ' + r.status);
          return r;
        } catch (err) { failed.push(url + ' ' + err); throw err; }
      };
      window.addEventListener('error', e => {
        if (e.target.src || e.target.href) failed.push(e.target.src || e.target.href);
      }, true);
    ` });
    // `signed` is true for Mara, the seeded player, or another dev account name.
    await p.navigate(origin + (signed ? '/__dev/login/' + (signed === true ? 'Mara' : signed) : '/arcade/rummy/'));
    const welcome = await frame(p, 'welcome');
    assert.equal(welcome.guest, !signed);
    const guide = await p.evaluate('document.querySelector("#how-to-play").textContent');
    assert.match(guide, /at least two tiles from your own rack/);
    assert.match(guide, /discard your last tile face down or add it to any formation/);
    assert.doesNotMatch(guide, /play or discard your last tile/i);
    await p.wait('document.querySelectorAll("#room-home [aria-busy=false]").length === 4 && document.querySelector(".rr-shelf img")', 'data and tile art');
    clean(p);
    return p;
  }
  // With 10+ seeded entries the board shows all 10 rows itself: no inner scroller, nothing clipped,
  // and the signed-in player's own row inside the card.
  async function boardShown(p, label) {
    const board = await p.evaluate(`(() => {
      const list = document.querySelector('#board-list');
      const section = list.closest('section');
      const rows = [...list.querySelectorAll('.rr-leader')];
      const box = list.getBoundingClientRect(), card = section.getBoundingClientRect();
      const inside = r => r.height > 0 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1 && r.bottom <= card.bottom + 1;
      const clipped = [];
      for (let node = list; node !== section.parentElement; node = node.parentElement) {
        if (getComputedStyle(node).overflowY !== 'visible') clipped.push(node.id || node.className);
      }
      const own = list.querySelector('.rr-own');
      return { rows: rows.length, overflow: list.scrollHeight - list.clientHeight, clipped,
        all: rows.every(row => inside(row.getBoundingClientRect())),
        own: own && { rank: Number(own.querySelector('.rr-rank').textContent), visible: inside(own.getBoundingClientRect()) } };
    })()`);
    assert.equal(board.rows, 10, label + ' board rows');
    assert.ok(board.overflow <= 1 && !board.clipped.length, label + ' board scroller ' + JSON.stringify(board));
    assert.ok(board.all, label + ' board rows inside the card');
    if (board.own) assert.ok(board.own.visible, label + ' own row visible');
    return board;
  }
  async function capture(p, name) {
    for (const [width, height] of sizes) {
      await p.resize(width, height, width < 1000);
      // Request the offscreen illustrations before capturing the entire mobile document.
      await p.evaluate(`(async () => {
        scrollTo({ top: 0, behavior: 'instant' });
        await document.fonts.ready;
        await Promise.all([...document.querySelectorAll('.rr img')].map(img => {
          img.loading = 'eager'; return img.decode();
        }));
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      })()`);
      clean(p);
      // A leaderboard name's link is stretched over its whole row, so the row is its tap
      // target: at least 40px tall on phones (desktop keeps compact mouse rows).
      const rows = await p.evaluate(`[...document.querySelectorAll('.rr .rr-leader:has(.rr-profile)')].map(row => {
        const r = row.getBoundingClientRect(), a = row.querySelector('.rr-profile');
        const inView = r.top >= 0 && r.bottom <= innerHeight;
        const hit = inView && document.elementFromPoint(r.left + 8, r.top + r.height / 2);
        return [row.dataset.username, Math.round(r.height), !inView || hit === a || a.contains(hit)];
      })`);
      for (const [user, height, covers] of rows) {
        assert.ok(covers, name + ' ' + width + ' the link covers the row edge for ' + user);
        if (width < 1000) assert.ok(height >= 39.9, name + ' ' + width + ' row tap target for ' + user + ': ' + height);
      }
      const issues = await p.evaluate(`[...document.querySelectorAll('.rr :is(button,input,select,a):not(.rr-profile)')].filter(el=>{
        const r=el.getBoundingClientRect();
        return r.width && (r.left < -1 || r.right > innerWidth+1 || r.width < 39.9 || r.height < 39.9);
      }).map(el=>[el.id||el.textContent,el.offsetWidth,el.offsetHeight])`);
      assert.deepEqual(issues, [], name + ' ' + width + ' controls ' + JSON.stringify(issues));
      if (name.startsWith('full')) await boardShown(p, name + ' ' + width);
      const full = await p.evaluate('({width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight})');
      assert.ok(full.width <= width, 'Page overflow at ' + width);
      const png = width === 1440 ? await p.screenshot() : (await p.call('Page.captureScreenshot', {
        format: 'png', captureBeyondViewport: true, clip: { x: 0, y: 0, width, height: full.height, scale: 1 },
      })).data;
      const bytes = Buffer.from(png, 'base64');
      assert.equal(bytes.readUInt32BE(16), width);
      assert.equal(bytes.readUInt32BE(20), width === 1440 ? height : full.height);
      writeFileSync(join(shots, name + '-' + width + 'x' + height + '.png'), bytes);
      captures++;
    }
  }

  async function checkHome(state, signed) {
    const p = await page('Spud Fan', signed);
    const full = state === 'full';
    const name = state + '-' + (signed ? 'signed-in' : 'guest');
    const count = selector => p.evaluate(`document.querySelectorAll(${JSON.stringify(selector)}).length`);
    assert.equal(await count('.rr-table-row'), full ? 3 : 0);
    assert.equal(await count('.rr-leader'), full ? 10 : 0);
    assert.equal(await count('.rr-own'), full && signed ? 1 : 0);
    if (!full) {
      assert.equal(await p.evaluate('document.querySelector("#tables-list").textContent'), 'No open tables. Start one.');
      assert.equal(await p.evaluate('document.querySelector("#board-list .rr-empty").textContent'),
        'No Quick games finished yet. Win one to top the board.');
    }
    if (signed) {
      const numbers = await p.evaluate('[...document.querySelectorAll("#stats-grid b")].map(b=>b.textContent)');
      assert.deepEqual(numbers, full ? ['24','6','25%','12','205','18','9'] : ['0','0','—','0','—','0','0']);
    } else assert.equal(await count('#room-home a[href="/account/#login"]'), 2);
    await capture(p, name);
    await p.click('#awards-more');
    assert.equal(await count('.rr-award'), 24);
    assert.equal(await count('.rr-award[data-earned=true]'), signed && full ? 9 : 0);
    assert.equal(await count('.rr-award progress'), signed ? 3 : 0);
    await p.click('#awards-more');
    console.log('PASS', name);
    return p;
  }

  async function seedRoom(name, preset, bots) {
    const p = await page(name);
    await p.click('#create-room');
    const room = await frame(p, 'room_update');
    assert.equal(room.listed, true);
    if (preset !== 'quick') {
      // Unedited Custom defaults are classified as Classic by the server.
      await p.click(preset === 'custom' ? '[name=wait_first_round]' : '[data-preset=' + preset + ']');
      await frame(p, 'room_update', m => m.preset === preset);
    }
    for (let i = 1; i <= bots; i++) {
      await p.click('[data-add-bot="' + i + '"]');
      await frame(p, 'room_update', m => m.seats[i]?.kind === 'bot');
    }
    return { p, code: room.code };
  }
  async function key(p, key, code = key, keyCode = 27) {
    for (const type of ['keyDown', 'keyUp']) {
      await p.call('Input.dispatchKeyEvent', { type, key, code, windowsVirtualKeyCode: keyCode });
    }
  }
  // Real pointer input only: browser.cjs click() scrolls the control into view, checks
  // that it is the topmost element at its centre and sends CDP mouse events there.
  async function tap(p, selector, sends, effect) {
    const offset = p.messages.length;
    const before = await p.evaluate('sent.length');
    await p.click(selector);
    if (sends) {
      await p.wait(`sent.slice(${before}).some(m => ${JSON.stringify(sends)}.every(([k, v]) =>
        JSON.stringify(k.split('.').reduce((o, part) => o?.[part], m)) === JSON.stringify(v)))`,
      selector + ' sends ' + JSON.stringify(sends));
    }
    return effect ? frame(p, 'room_update', effect, offset) : null;
  }
  async function inRoomPointer() {
    const host = await page('Spud Fan', 'Bea');
    await host.resize(390, 844, true);
    let room = await tap(host, '#create-room', [['type', 'create_room'], ['listed', true]], m => m.listed);
    const code = room.code;
    assert.equal(room.you_host, true);
    assert.ok(await listed(code));
    await tap(host, '#private-room', [['type', 'set_listed'], ['listed', false]], m => !m.listed);
    assert.equal(await host.evaluate('document.querySelector("#private-room").checked'), true);
    assert.equal(await listed(code), false);
    await tap(host, '#private-room', [['type', 'set_listed'], ['listed', true]], m => m.listed);
    assert.ok(await listed(code));
    await tap(host, '[data-preset=classic]', [['type', 'set_settings'], ['preset', 'classic']], m => m.preset === 'classic');
    assert.equal(await host.evaluate('document.querySelector("[data-preset=classic]").getAttribute("aria-pressed")'), 'true');
    await tap(host, '[name=atu]', [['type', 'set_settings'], ['settings.atu', false]],
      m => m.preset === 'custom' && m.settings.atu === false);
    // A select opens its picker under the pointer; choose the next option with the keyboard.
    await tap(host, '[name=hand_limit]');
    await key(host, 'ArrowDown', 'ArrowDown', 40);
    await key(host, 'Enter', 'Enter', 13);
    await host.wait('sent.some(m => m.type === "set_settings" && m.settings?.hand_limit === 4)', 'hand limit sent');
    await frame(host, 'room_update', m => m.settings.hand_limit === 4);
    await tap(host, '[data-preset=quick]', [['type', 'set_settings'], ['preset', 'quick']], m => m.preset === 'quick');
    await tap(host, '[data-add-bot="1"]', [['type', 'add_bot']], m => m.seats[1]?.kind === 'bot');
    await tap(host, '[data-remove-bot="1"]', [['type', 'remove_bot'], ['seat', 1]], m => !m.seats[1]);
    await tap(host, '[data-pick-avatar=crown]', [['type', 'pick_avatar'], ['avatar', 'crown']], m => m.seats[0].avatar === 'crown');
    assert.equal(await host.evaluate('document.querySelector("[data-pick-avatar=crown]").getAttribute("aria-pressed")'), 'true');
    await host.click('#copy-invite');
    await host.wait('document.querySelector("#copy-invite span").textContent === "Copied" || !document.querySelector("#invite-link").hidden',
      'copy link feedback');
    await host.click('#lobby-invite-friends');
    await host.wait('document.querySelector("#cartofia-invite")?.open', 'invite dialog');
    await key(host, 'Escape');
    await host.wait('!document.querySelector("#cartofia-invite").open', 'invite dialog closed');
    await host.click('[data-social=emotes]');
    await host.wait('document.querySelector("#scene [data-social=emotes]").getAttribute("aria-expanded") === "true"', 'emote picker');
    await key(host, 'Escape');
    await host.wait('document.querySelector("#scene [data-social=emotes]").getAttribute("aria-expanded") !== "true"', 'emote picker closed');
    await host.click('[data-social=chat]');
    await host.wait('document.querySelector("#table-chat")?.open', 'chat panel');
    await key(host, 'Escape');
    await host.wait('!document.querySelector("#table-chat").open', 'chat closed');

    const guest = await page('Tater Friend', 'Cody');
    await guest.resize(390, 844, true);
    await guest.click('#join-room input');
    await guest.call('Input.insertText', { text: code.toLowerCase() });
    room = await tap(guest, '#join-room button:not([name])', [['type', 'join_room'], ['code', code], ['spectate', false]],
      m => m.code === code);
    assert.equal(room.you_seat, 1);
    await tap(guest, '[data-ready="true"]', [['type', 'set_ready'], ['ready', true]], m => m.seats[1]?.ready);
    await tap(guest, '[data-ready="false"]', [['type', 'set_ready'], ['ready', false]], m => m.seats[1] && !m.seats[1].ready);
    await tap(guest, '#watch-table', [['type', 'pick_seat'], ['seat', null]], m => m.you_seat == null);
    await tap(guest, '[data-pick-seat="2"]', [['type', 'pick_seat'], ['seat', 2]], m => m.you_seat === 2);
    const hostOffset = host.messages.length;
    await tap(guest, '#leave-room', [['type', 'leave']]);
    await guest.wait('!!document.querySelector("#room-home")', 'back home after leaving');
    await frame(host, 'room_update', m => !m.seats[2], hostOffset);
    const row = '.rr-table-row[data-code="' + code + '"]';
    await guest.wait(`!!document.querySelector(${JSON.stringify(row)})`, 'room on Open tables', 15000);
    room = await tap(guest, row + ' button.primary', [['type', 'join_room'], ['code', code]], m => m.code === code);
    assert.equal(room.you_seat, 1);
    await tap(guest, '[data-ready="true"]', [['type', 'set_ready'], ['ready', true]], m => m.seats[1]?.ready && m.can_start);
    await host.wait('!document.querySelector("#start-match").disabled', 'start enabled');
    const startOffset = host.messages.length;
    await tap(host, '#start-match', [['type', 'start']]);
    await frame(host, 'match_start', () => true, startOffset);
    await host.wait('!!document.querySelector(".rt-table")', 'table view');
    for (const p of [host, guest]) {
      clean(p);
      assert.deepEqual(await p.evaluate('failed'), []);
    }
    console.log('PASS in-room pointer clicks at 390x844: create, private switch, presets, rule switch, rule select,',
      'add/remove bot, avatar, copy link, invite, emotes, chat, join by code, ready/unready, spectate, sit, leave,',
      'join from Open tables, start');
  }
  const listed = async code => {
    const response = await fetch(origin + '/api/rummy/tables');
    assert.ok(response.ok);
    return (await response.json()).tables.some(t => t.code === code);
  };
  try {
    await waitFor(() => {
      if (failure) throw failure;
      if (server.exitCode !== null) throw Error(diagnostic);
      return ready;
    }, 'Rummy server', 20000);
    browser = await startBrowser();
    mkdirSync(shots, { recursive: true });
    const guest = await checkHome('empty', false);
    const member = await checkHome('empty', true);
    await member.click('#tables-list button');
    const room = await frame(member, 'room_update');
    assert.ok(room.listed && await listed(room.code));
    await member.click('#private-room');
    await frame(member, 'room_update', m => !m.listed);
    assert.equal(await listed(room.code), false);
    await member.click('#private-room');
    await frame(member, 'room_update', m => m.listed, member.messages.findIndex(m => m.listed === false) + 1);
    assert.ok(await listed(room.code));
    await member.click('#leave-room');
    await member.wait('!!document.querySelector("#room-home")');
    assert.equal(await listed(room.code), false);
    execFileSync(python, [join(__dirname, 'seed-lobby.py')], { env, windowsHide: true });
    const first = await seedRoom('Spud Fan', 'quick', 1);
    await seedRoom('Chip', 'classic', 2);
    await seedRoom('Mash', 'custom', 0);
    await capture(first.p, 'in-room');
    const spectator = await checkHome('full', false);
    const player = await checkHome('full', true);
    await player.click('#board-tabs [data-value=classic]');
    await player.wait('document.querySelector("#board-list[aria-busy=false] .rr-own b")?.textContent === "2"');
    await player.click('#board-tabs [data-value=best_hand]');
    await player.wait('document.querySelector("#board-list[aria-busy=false] .rr-own b")?.textContent === "195"');
    assert.ok(await player.evaluate('requests.includes("/api/rummy/leaderboard?preset=classic&sort=best_hand&limit=10")'));
    // Mara ranks below the old five-row fold on Custom wins.
    await player.click('#board-tabs [data-value=custom]');
    await player.click('#board-tabs [data-value=wins]');
    await player.wait('document.querySelector("#board-list[aria-busy=false] .rr-own")?.closest("#board-list").getAttribute("aria-label") === "Custom by Wins"');
    for (const [width, height] of sizes) {
      await player.resize(width, height, width < 1000);
      const board = await boardShown(player, 'custom wins ' + width);
      assert.ok(board.own?.rank >= 6, 'own row ranks 6–10 on Custom wins: ' + JSON.stringify(board.own));
    }
    await player.resize(1440, 900);
    console.log('PASS leaderboard shows 10 rows with no inner scroller and the own row (rank 6–10) at every size');
    // Every name links to its profile, and a pointer tap anywhere on a row at 390x844 opens it.
    const visitor = await page('Spud Visitor');
    await visitor.resize(390, 844, true);
    const links = await visitor.evaluate(`[...document.querySelectorAll('#board-list .rr-leader')]
      .map(row => [row.dataset.username, row.querySelector('a.rr-profile')?.getAttribute('href')])`);
    assert.equal(links.length, 10);
    for (const [user, href] of links) assert.equal(href, '/u/' + encodeURIComponent(user), 'profile link for ' + user);
    // The dev stack has no /u/ pages (production serves them), so record which link the
    // real pointer tap activates and stop there rather than log a dev 404.
    await visitor.evaluate(`document.addEventListener('click', event => {
      window.tapped = event.target.closest('a')?.getAttribute('href'); event.preventDefault(); }, true), true`);
    await visitor.click('#board-list .rr-leader:nth-child(4)');
    await visitor.wait('window.tapped === ' + JSON.stringify(links[3][1]), 'row tap opens the profile');
    pages.splice(pages.indexOf(visitor), 1);
    await visitor.dispose();
    console.log('PASS every leaderboard name links to /u/<slug>; a row tap at 390x844 opens the profile');
    await player.click('#stats-body [data-value=custom]');
    assert.equal(await player.evaluate('document.querySelector("#stats-grid b").textContent'), '7');
    const row = '.rr-table-row[data-code="' + first.code + '"]';
    await player.click(row + ' button.primary');
    const joined = await frame(player, 'room_update');
    assert.equal(joined.code, first.code);
    assert.equal(joined.you_seat, 2);
    await spectator.click(row + ' button:last-child');
    assert.equal((await frame(spectator, 'room_update', m => m.code === first.code)).you_seat, null);
    await guest.evaluate('document.querySelector("#join-room input").value=' + JSON.stringify(first.code));
    await guest.click('#watch-room');
    assert.equal((await frame(guest, 'room_update', m => m.code === first.code)).you_seat, null);
    console.log('PASS listing, privacy, presets, sorts, own row, join and watch');
    await inRoomPointer();
    for (const bots of [1, 2, 3, 4, 5]) {
      const p = await page('Coach');
      if (bots > 1) await p.evaluate('document.querySelector("#bot-count").value=' + bots);
      await p.click('#practice');
      const start = await frame(p, 'match_start');
      assert.equal(start.preset, 'quick');
      assert.equal(start.seats.filter(s => s.kind === 'bot').length, bots);
      assert.ok(p.messages.filter(m => m.type === 'room_update').every(m => m.listed === false));
      await p.wait('!!document.querySelector(".rt-table")');
      clean(p);
      assert.deepEqual(await p.evaluate('failed'), []);
      await p.dispose();
      pages.pop();
    }
    for (const p of pages) {
      clean(p);
      assert.deepEqual(await p.evaluate('failed'), []);
    }
    assert.deepEqual(errors, []);
    assert.equal(captures, 15);
    console.log('PASS Practice with 1–5 bots, clean consoles and requests.', captures, 'screenshots in', shots);
  } finally {
    try { await browser?.close(); }
    finally {
      server.kill();
      await closed;
      rmSync(data, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  }
}

run().catch(error => { console.error(error); process.exitCode = 1; });

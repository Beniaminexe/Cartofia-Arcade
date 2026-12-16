// Two isolated Chromium contexts, the real Flask API and two server bots.
// check-hidden.cjs reuses the exact same match driver and CDP frame recorder.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const { createInterface } = require('node:readline');
const { setTimeout: delay } = require('node:timers/promises');
const { startBrowser, waitFor } = require('./browser.cjs');

const shots = join(__dirname, 'shots', 'live');
const sizes = [[1440, 900], [390, 844]];
const game = '/arcade/rummy/';
const isView = m => m.type === 'match_start' || m.type === 'events';

async function startStack(audit) {
  const workspace = resolve(__dirname, '../../../..');
  const python = process.env.RUMMY_PYTHON || [
    join(workspace, '.venv311/Scripts/python.exe'), join(workspace, '.venv311/bin/python'),
    join(workspace, 'cartofia-api/.venv/Scripts/python.exe'), join(workspace, 'cartofia-api/.venv/bin/python'),
  ].find(existsSync) || 'python3.11';
  const data = mkdtempSync(join(tmpdir(), 'rummy-live-'));
  const child = spawn(python, [join(__dirname, 'serve.py'), '--port', '0', '--fast', ...(audit ? ['--audit'] : [])],
    { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUTF8: '1', RUMMY_DEV_DATA_DIR: data } });
  const closed = new Promise(resolve => child.once('close', resolve));
  const permissions = new Map();
  let origin, failure, diagnostic = '';
  child.once('error', error => { failure = error; });
  child.stderr.setEncoding('utf8').on('data', chunk => { diagnostic = (diagnostic + chunk).slice(-3000); });
  createInterface({ input: child.stdout }).on('line', line => {
    const match = line.match(/^Spud Rummy dev stack: (http:\/\/127\.0\.0\.1:\d+)$/);
    if (match) origin = match[1];
    if (line.startsWith('RUMMY_AUDIT ')) {
      const record = JSON.parse(line.slice('RUMMY_AUDIT '.length));
      permissions.set(record.seq, record);
    }
  });
  async function close() {
    if (child.exitCode === null) child.kill();
    await closed;
    rmSync(data, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }
  try {
    await waitFor(() => {
      if (failure) throw failure;
      if (child.exitCode !== null) throw new Error('serve.py exited. ' + diagnostic);
      return origin;
    }, 'Python dev stack', 20000);
    return { origin, close, permissions };
  } catch (error) { await close(); throw error; }
}

function clean(page) {
  assert.deepEqual(page.exceptions, [], 'Browser console or uncaught errors: ' + page.exceptions.join('\n'));
  const error = page.messages.find(m => m.type === 'error');
  if (error) throw new Error('WebSocket ' + (error.code || 'error') + ': ' + error.message);
}
function received(page, predicate, description, timeout = 15000) {
  return waitFor(() => {
    clean(page);
    return page.messages.find(predicate);
  }, description, timeout);
}
async function screenshot(page, name, index) {
  const [width, height] = sizes[index];
  const png = Buffer.from(await page.screenshot(), 'base64');
  assert.equal(png.readUInt32BE(16), width);
  assert.equal(png.readUInt32BE(20), height);
  mkdirSync(shots, { recursive: true });
  writeFileSync(join(shots, name + '-' + width + 'x' + height + '.png'), png);
}

async function lobby(pages, origin) {
  const [host, guest] = pages;
  for (const [i, page] of pages.entries()) {
    const [width, height] = sizes[i];
    await page.resize(width, height, i === 1);
    // Skip the one-time tutorial, as a returning guest would.
    await page.call('Page.addScriptToEvaluateOnNewDocument', {
      source: `localStorage.setItem('rummy-tips','seen');
        sessionStorage.setItem('rummy-guest', JSON.stringify('${i ? 'Maya' : 'Alex'}'));`,
    });
  }
  await host.navigate(origin + game);
  await received(host, m => m.type === 'welcome', 'Rummy welcome');
  await host.click('#create-room');
  const table = await received(host, m => m.type === 'room_update', 'new lobby');
  assert.equal(table.seats.length, 6);
  assert.equal(table.preset, 'quick');
  await host.wait('document.querySelectorAll("#room-seats li").length === 6');
  assert.deepEqual(await host.evaluate('[...document.querySelectorAll("#room-settings [name]")].map(n=>n.name).sort()'),
    Object.keys(table.settings).sort(), 'Every server setting has a control');
  await guest.navigate(origin + game + '?join=' + table.code);
  await received(guest, m => m.type === 'room_update' && m.you_seat === 1, 'invite join');
  await host.click('[data-add-bot="2"]');
  await host.click('[data-add-bot="3"]');
  await received(guest, m => m.type === 'room_update' && m.seats.filter(p => p?.kind === 'bot').length === 2, 'two bots');
  await guest.click('[data-ready="true"]');
  await host.click('#start-match:enabled');
  const starts = await Promise.all(pages.map(page => received(page, m => m.type === 'match_start', 'Quick match')));
  assert.equal(starts[0].match_id, starts[1].match_id);
  for (const [i, start] of starts.entries()) {
    assert.equal(start.you_seat, i);
    assert.equal(start.preset, 'quick');
    assert.equal(start.settings.hand_limit, 1);
    assert.equal(start.state.players.length, 4);
    assert.equal((start.seats || start.state.seats).filter(p => p.kind === 'bot').length, 2);
  }
  await Promise.all(pages.map(page => page.wait('document.querySelector(".rt-table") && document.querySelector("#scene").dataset.renderedSeq != null',
    'first render', 20000)));
}

async function social(pages, save) {
  // Each browser sees the other player at its own viewport size.
  const chat = '#scene [data-social="chat"]';
  await Promise.all(pages.map(page => page.click(chat)));
  await Promise.all(pages.map(page => page.wait('document.querySelector("#table-chat[open]")?.getAnimations().every(a=>a.playState !== "running")')));
  for (const [i, sender] of pages.entries()) {
    const peer = pages[1 - i];
    const text = 'Hello <b>table</b> from ' + (i ? 'Maya' : 'Alex');
    await sender.click('.social-chat-compose input');
    await sender.call('Input.insertText', { text });
    await sender.click('.social-chat-compose button');
    await received(peer, m => m.type === 'chat' && m.seat === i && m.text === text, 'plain-text chat');
    await peer.wait(`[...document.querySelectorAll('#table-chat[open] .social-line-text')].some(el =>
      el.textContent === ${JSON.stringify(text)} && !el.children.length && el.getClientRects().length &&
      el.closest('li').querySelector('img')?.naturalWidth > 0)`, 'visible literal chat and avatar');
    if (save) await screenshot(peer, 'chat', 1 - i);
  }
  await Promise.all(pages.map(p => p.click('[data-social="close-chat"]')));
  for (const [i, sender] of pages.entries()) {
    const peer = pages[1 - i];
    const emoji = i ? '🎉' : '👍';
    await sender.click('#scene [data-social="emotes"]');
    await sender.click('[data-emote="' + emoji + '"]');
    await received(peer, m => m.type === 'emote' && m.seat === i && m.emote === emoji, 'emote');
    await peer.wait(`(() => {
      const el = document.querySelector('.rt-player[data-social-player="${i}"] .social-reaction');
      return el?.textContent === '${emoji}' && el.getClientRects().length && +getComputedStyle(el).opacity > .9;
    })()`, 'emote on sender panel');
    if (save) await screenshot(peer, 'emote', 1 - i);
  }
  for (const [i, sender] of pages.entries()) {
    const target = 1 - i, peer = pages[target];
    await sender.click('.social-avatar[data-social-target="' + target + '"]');
    await sender.click('.social-choice[data-item="tomato"]');
    await received(peer, m => m.type === 'throw' && m.item === 'tomato' &&
      m.from_seat === i && m.target_seat === target, 'throwable');
    // Check the actual animation's endpoints, including the target circle
    // on the recipient's panel. Pause in flight only for the screenshot.
    await peer.wait(`(() => {
      const el = document.querySelector('.throwables-flight[data-item="tomato"]');
      const a = el?.getAnimations()[0];
      if (!a || a.currentTime == null) return false;
      const frames = a.effect.getKeyframes();
      const start = { x: el.offsetLeft + el.offsetWidth/2, y: el.offsetTop + el.offsetHeight/2 };
      function at(seat, frame) {
        const avatar = document.querySelector('[data-social-player="' + seat + '"] .rt-avatar').getBoundingClientRect();
        const m = new DOMMatrix(frame.transform);
        return Math.hypot(start.x + m.e - avatar.x - avatar.width/2, start.y + m.f - avatar.y - avatar.height/2) < 3;
      }
      if (!at(${i}, frames[0]) || !at(${target}, frames.at(-1))) throw Error('Throw missed an avatar circle');
      if (a.currentTime < a.effect.getTiming().duration * .4) return false;
      a.pause();
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= innerHeight;
    })()`, 'flight between avatar circles');
    if (save) await screenshot(peer, 'throw', target);
    await peer.evaluate('document.querySelector(".throwables-flight").getAnimations()[0].play()');
    await peer.wait('!!document.querySelector(".throwables-splat[data-item=tomato]")', 'tomato impact');
    // Both clients shake the hit panel. Let it settle before that same
    // avatar becomes the origin of the return throw.
    await Promise.all(pages.map(page => page.wait(
      '!document.querySelector(".throwables-overlay .throwables-effect")', 'throw and impact settled')));
  }
}

async function play(pages) {
  // Capture full-motion social effects first. Play the hand with the game's
  // own reduced-motion fades so fast bots cannot build a long animation queue.
  await Promise.all(pages.map(page => page.call('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: 'reduce' }],
  })));
  const expires = Date.now() + 8 * 60 * 1000;
  const acted = new Set();
  while (Date.now() < expires) {
    pages.forEach(clean);
    const views = pages.map(page => page.messages.findLast(isView));
    if (views.every(m => m.state.phase === 'finished')) break;
    const i = views.findIndex((m, index) => m.state.current_seat === index &&
      m.you.legal_actions.some(a => a.type === 'draw' || a.type === 'discard'));
    if (i < 0) { await delay(60); continue; } // the real server is playing a bot
    const page = pages[i], view = views[i];
    const key = i + ':' + view.seq;
    if (acted.has(key)) { await delay(40); continue; }
    await page.wait(`document.getElementById('scene').dataset.renderedSeq === '${view.seq}'`, 'turn animation', 30000);
    if (view.you.legal_actions.some(a => a.type === 'draw')) {
      await page.click('.rt-wall:enabled');
    } else {
      // Humans play conservatively. A second tap unselects a valid group
      // while keeping its single tile selected for discard.
      const slot = '.rt-slot[data-drag="tile"]';
      await page.click(slot);
      if (await page.evaluate('document.querySelector(".rt-actions .primary").textContent.startsWith("Open")')) {
        await page.click(slot);
      }
      await page.wait('document.querySelector(".rt-actions .primary").textContent === "Discard"', 'discard control');
      await page.click('.rt-actions .primary:enabled');
    }
    acted.add(key);
    await received(page, m => isView(m) && m.seq > view.seq, 'action acknowledgement');
  }
  for (const [i, page] of pages.entries()) {
    const result = await received(page, m => m.type === 'match_end', 'Quick match end', 30000);
    assert.equal(result.reason, 'hands');
    assert.equal(result.hands_played, 1);
    assert.ok([...acted].some(k => k.startsWith(i + ':')), 'Each browser played a turn');
    assert.ok(!page.messages.some(m => m.events?.some(e => e.type === 'autopilot' && e.on && e.seat === i)), 'No autopilot');
    await page.wait('document.querySelectorAll("dialog.rt-podium[open] .rt-standing").length === 4', 'podium', 30000);
    assert.equal(await page.evaluate('document.querySelectorAll(".rt-podium .winner").length'), result.winners.length);
  }
}

async function rematchAndPractice([host, guest]) {
  const original = host.messages.find(isView);
  for (const page of [host, guest]) {
    await page.click('.rt-podium .rt-btn:not(.secondary)');
    const returned = await received(page, m => m.type === 'room_update' && m.rematch, 'rematch lobby');
    assert.equal(returned.code, original.code);
    assert.equal(returned.you_seat, page === host ? 0 : 1);
  }
  await received(host, m => m.type === 'room_update' && m.rematch?.back === 2, 'both players back');
  await host.click('[name="reshuffle_wall"]');
  await received(guest, m => m.type === 'room_update' && m.preset === 'custom' &&
    m.settings.reshuffle_wall === false, 'shared reshuffle switch');
  await host.click('[data-remove-bot="3"]');
  await received(guest, m => m.type === 'room_update' && m.rematch && !m.seats[3], 'remove bot');
  await host.click('#leave-room');
  await host.click('#practice');
  const practice = await received(host, m => m.type === 'match_start' && m.match_id !== original.match_id, 'practice');
  assert.equal(practice.seats.length, 2);
  assert.equal(practice.seats[1].kind, 'bot');
  const before = host.messages.length;
  await host.call('Page.reload', { ignoreCache: true });
  const resumed = await waitFor(() => {
    clean(host);
    return host.messages.slice(before).find(m => m.type === 'match_start');
  }, 'practice seat after reload', 15000);
  assert.equal(resumed.match_id, practice.match_id);
  assert.equal(resumed.you_seat, practice.you_seat);
  assert.equal(resumed.seat_token, practice.seat_token);
  await host.wait('!!document.querySelector(".rt-mine")', 'resumed table');
  console.log('PASS rematch, settings, bot removal, practice and seat resume.');
}

async function run({ audit = false, verify } = {}) {
  // Same disposable, loopback-only browser setup as check-layout.cjs.
  if (process.platform === 'win32') process.env.CHROMIUM_NO_SANDBOX ??= '1';
  const stack = await startStack(audit);
  let browser, pages = [];
  try {
    browser = await startBrowser();
    pages = await Promise.all([browser.newPage(), browser.newPage()]);
    await lobby(pages, stack.origin);
    await social(pages, !audit);
    await play(pages);
    if (!audit) {
      for (const [i, page] of pages.entries()) await screenshot(page, 'podium', i);
      await rematchAndPractice(pages);
    }
    pages.forEach(clean);
    if (verify) await verify(pages.map(p => p.messages), stack.permissions);
    console.log('PASS Quick match to both podiums, chat, emotes, throws, clean consoles.');
  } catch (error) {
    for (const page of pages) if (page.exceptions.length) console.error(page.exceptions.join('\n'));
    throw error;
  } finally {
    try { await browser?.close(); } finally { await stack.close(); }
  }
}
module.exports = { run };
if (require.main === module) run().catch(error => { console.error(error); process.exitCode = 1; });

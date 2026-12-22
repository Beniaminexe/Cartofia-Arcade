const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { mkdirSync, readFileSync, writeFileSync, existsSync } = require('node:fs');
const { resolve, join, extname, sep } = require('node:path');
const { startBrowser } = require('./browser.cjs');

const root = resolve(__dirname, '..');
const shots = process.env.RUMMY_LAYOUT_SHOTS || join(__dirname, 'shots', 'layout');
const sizes = [[1440,900], [844,390], [390,844]];
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const validator = existsSync(join(root, 'validate.js'));
const shared = new Set(['/assets/throwables.js', '/assets/throwables.css',
  '/assets/social/emotes.js', '/assets/social/chat.js', '/assets/social/chat.css']);

function serve(req, res) {
  const url = new URL(req.url, 'http://localhost').pathname;
  const path = resolve(shared.has(url) ? resolve(root, '../..') : root, '.' + url);
  try {
    const type = types[extname(path)];
    if (!type || (!shared.has(url) && !path.startsWith(root + sep))) throw Error();
    const file = path === join(root, 'validate.js') && !validator ? '' : readFileSync(path);
    res.writeHead(200, { 'Content-Type': type });
    res.end(file);
  } catch { res.writeHead(404); res.end(); }
}

// Measure the effective rectangles, including clipping by scrolling ancestors.
// The native modal makes the table beneath it inert.
function inspect(picker = false) {
  const errors = [];
  const dialog = document.querySelector('dialog[open]');
  // A picker intentionally covers some table controls. Check each layer separately.
  const scope = picker ? document.querySelector('.social-popover:not([hidden])') : dialog || document.querySelector('.rt-table');
  if (!scope) return ['Missing active controls'];
  const buttons = [];
  const overlap = (a,b) => Math.min(a.right,b.right) - Math.max(a.left,b.left) > .5 &&
    Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > .5;
  for (const el of scope.querySelectorAll('button, select, input, [role=button]')) {
    if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
    const key = el.className + ' ' + (el.dataset.slot || el.title || el.getAttribute('aria-label') || el.textContent);
    const r = el.getBoundingClientRect().toJSON();
    // A fixed table and a top-layer dialog escape clipping by the page shell.
    for (let p = el.parentElement; p; p = p.parentElement) {
      const css = getComputedStyle(p);
      const box = p.getBoundingClientRect();
      if (css.overflowX !== 'visible') {
        r.left = Math.max(box.left, r.left);
        r.right = Math.min(box.right, r.right);
      }
      if (css.overflowY !== 'visible') {
        r.top = Math.max(box.top, r.top);
        r.bottom = Math.min(box.bottom, r.bottom);
      }
      if (p === scope || p.classList.contains('rt')) break;
    }
    if (r.right <= r.left || r.bottom <= r.top) continue;
    if (r.left < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || r.top < -.5)
      errors.push('Off screen ' + key);
    if (picker || (!document.querySelector('.social-popover:not([hidden])') && el.matches('[data-social], [data-social-target]'))) {
      const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      if (!el.contains(hit) || el.disabled) errors.push('Unreachable ' + key);
    }
    for (const item of buttons) if (overlap(r,item.r)) errors.push(key + ' overlaps ' + item.key);
    buttons.push({ key, r });
  }
  if (picker) {
    const items = scope.dataset.kind === 'throw' ? Throwables.items : SocialEmotes.items;
    if (buttons.length !== items.length + 1) errors.push('Expected ' + (items.length + 1) + ' picker controls, found ' + buttons.length);
    return errors;
  }
  const portrait = innerWidth < innerHeight;
  const shelves = [...document.querySelectorAll('.rt-shelf')];
  if (shelves.length !== (portrait ? 3 : 2) ||
      shelves.some(s => s.querySelectorAll('.rt-slot').length !== (portrait ? 9 : 15))) errors.push('Wrong rack shape');
  for (const img of document.querySelectorAll('.rt-slot img')) {
    if (img.getBoundingClientRect().width < 35.99) errors.push('Rack tile below 36px');
  }
  if (!buttons.length || (!dialog && buttons.length < (portrait ? 27 : 30))) errors.push('Missing hit areas');
  return errors;
}

// Check the original bounds, before any clipping or scrollIntoView by the click helper.
function inspectFormations(key) {
  const errors = [];
  const felt = document.querySelector('.rt-felt');
  const seats = [...felt.querySelectorAll('.rt-seat')];
  const bounds = el => el.getBoundingClientRect();
  const inside = (r, box) => r.left >= box.left && r.right <= box.right &&
    r.top >= box.top && r.bottom <= box.bottom;
  for (const seat of seats) {
    const area = seat.querySelector('.rt-forms');
    const seen = [];
    for (const form of area.querySelectorAll('.rt-form')) {
      const id = form.dataset.form || 'stage-' + form.dataset.stage;
      const r = bounds(form);
      const tiles = [...form.querySelectorAll('.rt-tile')];
      if (!r.width || !r.height || !tiles.length) errors.push(id + ' missing or empty formation');
      for (const el of [area, seat, felt]) {
        if (!inside(r, bounds(el))) errors.push(id + ' clipped by ' + el.className +
          ' (bottom ' + r.bottom + ', limit ' + bounds(el).bottom + ')');
      }
      for (const tile of tiles) {
        const t = bounds(tile);
        const hit = document.elementFromPoint(t.left + t.width / 2, t.top + t.height / 2);
        if (!t.width || !t.height || !form.contains(hit))
          errors.push(id + ' ' + tile.dataset.tile + ' covered by ' + (hit?.className || 'viewport edge'));
      }
      const width = Math.max(0, ...tiles.map(tile => bounds(tile).width));
      for (const prev of seen) {
        const sameRow = r.top === prev.r.top;
        const gap = sameRow ? r.left - prev.r.right : r.top - prev.r.bottom;
        const min = Math.max(6, .3 * width, .3 * prev.width);
        if (gap < min) errors.push(prev.id + ' to ' + id + (sameRow ? ' horizontal' : ' vertical') +
          ' gap ' + gap.toFixed(2) + 'px < ' + min.toFixed(2) + 'px');
      }
      seen.push({ id, r, width });
    }
  }
  // Make sure changes to the demos cannot silently remove the regression cases.
  const owner = { 'forms-top': 1, 'forms-bottom': 4, 'forms-adjacent': 1 }[key];
  if (owner != null) {
    const adjacent = key === 'forms-adjacent';
    const forms = [...seats[owner].querySelectorAll('.rt-form')];
    const rows = new Set(forms.map(form => bounds(form).top)).size;
    if (seats.length !== (adjacent ? 2 : 6) || forms.length !== (adjacent ? 3 : 4) ||
        (adjacent ? rows === forms.length : innerWidth < innerHeight && rows < 3))
      errors.push('Missing expected seat count or formation layout');
  }
  return errors;
}

async function socialInteractions(page) {
  const run = page.evaluate;
  const checkPicker = async (kind, choice = '.close-button') => {
    assert.equal(await run('document.querySelector(".social-popover:not([hidden])")?.dataset.kind'), kind);
    assert.deepEqual(await run('(' + inspect.toString() + ')(true)'), []);
    await page.click('.social-popover ' + choice);
  };
  assert.deepEqual(await run(`[...document.querySelectorAll('.rt-player button.social-avatar')].map(b => b.dataset.socialTarget)`),
    ['0','1','3']);
  assert.ok(await run(`(() => {
    const reaction = document.querySelector('[data-social-player="0"] .social-reaction');
    const player = reaction.closest('.rt-player');
    const bubble = reaction.getBoundingClientRect(), felt = player.closest('.rt-felt').getBoundingClientRect();
    const chat = document.querySelector('.rt-chat').getBoundingClientRect();
    const smile = document.querySelector('.rt-emotes').getBoundingClientRect();
    const layer = document.querySelector('.throwables-overlay');
    return bubble.width && bubble.top >= felt.top && bubble.left >= felt.left &&
      getComputedStyle(player).overflow === 'visible' && smile.left === chat.left && smile.top >= chat.bottom &&
      Number(getComputedStyle(layer).zIndex) > Number(getComputedStyle(document.querySelector('.rt')).zIndex) &&
      getComputedStyle(layer).pointerEvents === 'none';
  })()`), 'Reaction, social tabs or throw layer misplaced');
  await checkPicker('throw');
  await page.click('[data-social-target="0"]');
  await checkPicker('throw', '[data-item="tomato"]');
  assert.deepEqual(await run('RummyDemo.messages.at(-1)'), { type: 'throw', target_seat: 0, item: 'tomato' });
  await page.click('.rt-emotes');
  await checkPicker('emotes', '[data-emote="🎉"]');
  assert.deepEqual(await run('RummyDemo.messages.at(-1)'), { type: 'emote', emote: '🎉' });
  // A local rack repaint must leave the adapter's targets and unread count intact.
  assert.ok(await run(`(async () => {
    rummySocial.receive({ type: 'chat', seat: 1, name: 'Rob', text: '<b>Hello</b>' });
    const flight = rummySocial.receive({ type: 'throw', from_seat: 0, target_seat: 1, item: 'tomato' });
    const visible = !!document.querySelector('.throwables-overlay .throwables-flight');
    document.querySelector('.rt-sort').click();
    await flight.finished;
    return visible && !!document.querySelector('[data-social-player="0"] .social-reaction') &&
      document.querySelector('.rt-chat .social-unread').textContent === '1';
  })()`), 'Missing throw, reaction or unread badge during rack sorting');
  await page.click('.rt-chat');
  await run('Promise.all(document.querySelector(".social-chat").getAnimations().map(a => a.finished)).then(() => true)');
  assert.ok(await run(`(() => {
    const line = document.querySelector('.social-line:last-child .social-line-text');
    return !line.children.length && line.textContent === '<b>Hello</b>' && document.querySelector('.rt-chat .social-unread').hidden;
  })()`), 'Chat must display plain text and clear the badge');
  await page.click('.social-chat[open] .chat-emotes');
  await checkPicker('emotes');
  await run(`document.querySelector('.social-chat-compose input').value = '<b>Hello</b>'`);
  await page.click('.social-chat-compose button');
  assert.deepEqual(await run('RummyDemo.messages.at(-1)'), { type: 'chat', text: '<b>Hello</b>' });
  await page.click('[data-social="close-chat"]');
  await run(`(async () => {
    const {view} = RummyDemo.scenario('social');
    view.state.players[1].resigned = true;
    await RummyView.render(view);
  })()`);
  assert.equal(await run('document.querySelectorAll("[data-social-target]").length'), 2);
  assert.ok(await run('!document.querySelector(\'[data-social-target="1"]\')'));
  await run(`(async () => {
    const {view} = RummyDemo.scenario('social');
    view.you_seat = null;
    view.you = { rack: null, legal_actions: [] };
    await RummyView.render(view);
  })()`);
  assert.ok(await run('document.querySelector(".rt-chat") && !document.querySelector("[data-social-target], .rt-emotes")'));
}

async function drag(page, from, to, offsetX = 0) {
  const point = selector => page.evaluate(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: r.x + r.width/2, y: r.y + r.height/2 };
  })()`);
  const start = await point(from), end = await point(to);
  end.x += offsetX;
  const mouse = (type, at, buttons) => page.call('Input.dispatchMouseEvent',
    { type, ...at, button: 'left', buttons, clickCount: 1 });
  await mouse('mousePressed', start, 1);
  await mouse('mouseMoved', { x: start.x + 9, y: start.y }, 1);
  await mouse('mouseMoved', end, 1);
  await mouse('mouseReleased', end, 0);
}

async function longDiscards(page, width) {
  const run = page.evaluate;
  const read = expr => run('((h) => ' + expr + ')(document.querySelector(".rt-history"))');
  const checkTop = async () => {
    assert.ok(await run(`(() => {
      const row = document.querySelector('.rt-discards');
      const box = row.getBoundingClientRect();
      const last = row.lastElementChild;
      const r = last.getBoundingClientRect();
      const img = last.querySelector('img').getBoundingClientRect();
      const first = row.querySelector('img').getBoundingClientRect();
      return row.querySelectorAll('img').length >= 30 && r.left >= box.left && r.right <= box.right &&
        r.top >= box.top && r.bottom <= box.bottom && img.width >= 22 && first.width === img.width &&
        row.querySelector('.rt-history').getBoundingClientRect().right <= r.left &&
        last.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    })()`), 'Newest discard must be fully visible and reachable at ' + width);
  };
    const badge = await run(`(() => {
      const row = document.querySelector('.rt-discards');
      const box = row.getBoundingClientRect();
      const tag = row.querySelector('.rt-take span');
      if (!tag) return 'none';
      const r = tag.getBoundingClientRect();
      const inside = r.top >= box.top + row.clientTop && r.bottom <= box.bottom - row.clientTop &&
        r.left >= box.left && r.right <= box.right;
      return inside ? 'ok' : JSON.stringify({ row: [box.top, box.bottom], badge: [r.top, r.bottom] });
    })()`);
    assert.ok(badge === 'ok' || badge === 'none', 'The Take badge must sit inside the discard row at ' + width + ': ' + badge);
  const append = tiles => run(`(async () => {
    const {view} = RummyDemo.scenario('long-discards');
    const additions = ${JSON.stringify(tiles)};
    for (const id of additions) view.state.discard_row.push({ tile: id, by: 1, dead: false });
    view.seq += additions.length;
    await RummyView.render(view, [{ type: 'discarded', tile: additions.at(-1), seat: 1 }]);
  })()`);
  await checkTop();
  const end = await read('h.scrollWidth - h.clientWidth');
  assert.ok(end > 100 && await read('h.matches("[data-left]:not([data-right])")'));
  const wheel = (deltaX, deltaY) => read(`h.dispatchEvent(new WheelEvent('wheel', {
    deltaX: ${deltaX}, deltaY: ${deltaY}, bubbles: true, cancelable: true
  }))`);
  await wheel(0, -60);
  await page.wait('document.querySelector(".rt-history[data-left][data-right]")');
  assert.equal(await read('h.scrollLeft'), end - 60);
  await wheel(-end, 0);
  await page.wait('document.querySelector(".rt-history[data-right]:not([data-left])")');
  await drag(page, '.rt-history', '.rt-history', -65);
  const left = await read('h.scrollLeft');
  assert.ok(left > 0 && left < end, 'Dragging discard history should scroll it');
  await checkTop();
  if (validator) {
    await drag(page, '.rt-take', '[data-slot="1"]');
    assert.equal(await run('document.querySelector(\'[data-slot="1"] img\')?.dataset.tile'), 'K10.0');
    await page.click('.rt-actions .secondary');
    assert.equal(await read('h.scrollLeft'), left);
    await drag(page, '.rt-take', '[data-form="f1"]');
    assert.deepEqual(await run('RummyDemo.intents.pop()'), {type:'take', use:{add:{meld:'f1'}}});
  }
  await append(['R9.1']);
  assert.equal(await read('h.scrollLeft'), left, 'New discards should respect recent manual scrolling');
  await checkTop();
  if (width === 1440) {
    await run('new Promise(resolve => setTimeout(resolve, 4100))');
    await append(['R9.1','K4.1']);
    await page.wait('document.querySelector(".rt-history[data-left]:not([data-right])")');
    await checkTop();
  } else {
    const { x, y } = await read('h.getBoundingClientRect().toJSON()');
    await page.call('Emulation.setTouchEmulationEnabled', { enabled: true });
    const swipe = (type, dx) => page.call('Input.dispatchTouchEvent', {
      type, touchPoints: dx == null ? [] : [{ x: x + dx, y: y + 18 }],
    });
    await swipe('touchStart', 50);
    await swipe('touchMove', 95);
    await swipe('touchMove', 175);
    await swipe('touchEnd');
    await page.wait('document.querySelector(".rt-history[data-right]:not([data-left])")');
    await page.call('Emulation.setTouchEmulationEnabled', { enabled: false });
    await checkTop();
  }
}

async function interactions(page) {
  const run = page.evaluate;
  const show = key => run('RummyDemo.show(' + JSON.stringify(key) + ')');
  const last = () => run('RummyDemo.intents.at(-1)');
  await show('draw');
  // #28: tapping a tile selects it, tapping another switches the selection (no swap),
  // and tapping an empty slot moves the selected tile there.
  const tileAt = i => run(`document.querySelector('[data-slot="${i}"] img')?.dataset.tile || null`);
  const [first, second] = [await tileAt(1), await tileAt(2)];
  await page.click('[data-slot="1"]');
  await page.click('[data-slot="2"]');
  assert.deepEqual([await tileAt(1), await tileAt(2)], [first, second]);
  assert.ok(await run(`document.querySelector('[data-slot="2"]').classList.contains('lifted')`));
  const gap = await run(`[...document.querySelectorAll('.rt-slot')].findIndex(e => !e.querySelector('img'))`);
  await page.click('[data-slot="' + gap + '"]');
  assert.equal(await tileAt(gap), second);
  // #27: dropping on an occupied slot inserts there and pushes the others aside.
  await drag(page, '[data-slot="' + gap + '"]', '[data-slot="1"]');
  assert.equal(await tileAt(1), 'R11.0');
  assert.equal(await tileAt(2), first);
  await drag(page, '[data-slot="1"]', '[data-slot="4"]');
  assert.equal(await run(`document.querySelector('[data-slot="4"] img').dataset.tile`), 'R11.0');
  await page.click('.rt-sort');
  await page.click('.rt-sort');
  assert.equal(await run('RummyDemo.intents.length'), 0);
  if (validator) {
    await drag(page, '.rt-wall', '.rt-felt');
    assert.equal(await run('RummyDemo.intents.length'), 0);
    await drag(page, '.rt-wall', '[data-slot="21"]');
    assert.deepEqual(await last(), {type:'draw'});
    await run(`(async () => {
      const {view} = RummyDemo.scenario('draw');
      view.seq++;
      view.state.phase = 'play';
      view.you.rack.push('Y10.1');
      view.you.legal_actions = [{type:'open'}, {type:'discard'}];
      await RummyView.render(view, [{type:'drew',seat:2,tile:'Y10.1'}]);
    })()`);
    assert.equal(await run(`document.querySelector('[data-slot="21"] img').dataset.tile`), 'Y10.1');
    await show('draw');
    await drag(page, '.rt-take', '[data-slot="22"]');
    assert.equal(await run('RummyDemo.intents.length'), 1);
    await page.click('.secondary');
    await show('first-discard');
    await drag(page, '[data-slot="12"]', '.rt-discards');
    assert.deepEqual(await last(), {type:'discard',tile:'Y3.0'});
    await show('opening');
    await page.click('.primary');
    assert.deepEqual(await last(), {type:'open',melds:[{tiles:['R10.0','R11.0','R12.0']},{tiles:['Y8.0','B8.0','K8.1']}]});
    await show('taken');
    assert.equal(await run('document.querySelector(".secondary").textContent'), 'Put back');
    await page.click('.secondary');
    assert.equal(await run('document.querySelectorAll(".rt-slot img").length'), 14);
    await run(`(async () => {
      const {view} = RummyDemo.scenario('draw');
      view.state.discard_row.at(-1).tile = 'R12.0';
      view.you.rack = view.you.rack.filter(id => id !== 'R12.0');
      view.state.players[2].rack_count = view.you.rack.length;
      await RummyView.render(view);
    })()`);
    const beforeTake = await run('RummyDemo.intents.length');
    await drag(page, '.rt-take', '[data-slot="3"]');
    await drag(page, '[data-group="1"]', '.rt-mine .rt-forms');
    assert.equal(await run('document.querySelector(".primary").getAttribute("aria-disabled")'), 'true');
    await drag(page, '[data-group="5"]', '.rt-mine .rt-forms');
    assert.equal(await run('RummyDemo.intents.length'), beforeTake);
    await page.click('.primary');
    assert.deepEqual(await last(), {type:'take', use:{open:[{tiles:['R10.0','R11.0','R12.0']},{tiles:['Y8.0','B8.0','K8.1']}]}});
    await show('lay');
    await drag(page, '[data-slot="6"]', '[data-form="f1"]');
    assert.deepEqual(await last(), {type:'add', tile:'K10.0', meld:'f1'});
    await drag(page, '[data-slot="1"]', '.rt-mine .rt-forms');
    assert.equal((await last()).type, 'meld');
    await show('swap');
    await page.click('[data-form="f1"]');
    await page.wait('document.querySelector(".rt-choice")');
    await page.click('.rt-choice');
    assert.deepEqual(await last(), {type:'swap',tile:'R6.1',meld:'f8',use:{add:{meld:'f1',jokers:{'JK.1':'K6'}}}});
    await show('end-turn');
    await page.click('.primary');
    assert.deepEqual(await last(), {type:'end_turn'});
    await show('close-tile');
    await page.click('.primary');
    await page.click('dialog .rt-btn');
    assert.deepEqual(await last(), {type:'discard',tile:'R4.1'});
  }
  await run(`window.savedRules = window.RummyRules; window.RummyRules = undefined; RummyDemo.show('draw')`);
  assert.ok(await run('document.querySelector(".primary").getAttribute("aria-disabled") === "true" && document.querySelector(".rt-wall").disabled'));
  await run('window.RummyRules = window.savedRules; true');
  await page.call('Emulation.setEmulatedMedia', { features: [{name: 'prefers-reduced-motion', value: 'reduce'}] });
  await run(`history.replaceState(null, '', '?shots&date=2027-01-06'); RummyDemo.show('double')`);
  assert.equal(await run('document.querySelector(".rt-felt").dataset.surface'), 'christmas');
  await page.click('[aria-label="Settings"]');
  await run(`document.querySelectorAll('.rt-setting select').forEach((el, i) => {
    el.value = i ? 'symbols' : 'midnight'; el.dispatchEvent(new Event('change'));
  })`);
  assert.equal(await run('document.querySelector(".rt-felt").dataset.surface'), 'midnight');
  assert.ok(await run('document.querySelector(".rt-slot img").src.includes("/symbols/")'));
  await page.click('.rt-dismiss');
  await page.click('[aria-label="How to play"]');
  const help = await run('document.querySelector("dialog[open]").textContent');
  assert.match(help, /at least two tiles from your own rack/);
  assert.match(help, /discard your last tile face down or add it to any formation/);
  await page.click('dialog .rt-btn');
  for (let i = 0; i < 4; i++) await page.click('.rt-coach .rt-btn');
  assert.ok(await run('!document.querySelector(".rt-coach")'));
  // QA-03: on the starter's discard-only first turn, tip 1 points at the discard row, not the wall.
  await run(`(async () => { const {view} = RummyDemo.scenario('first-discard'); await RummyView.render(view, []); })()`);
  await page.click('[aria-label="How to play"]');
  await page.click('dialog .rt-btn');
  assert.ok(await run(`document.querySelector('.rt-coach').textContent.includes('discard row to begin') &&
    document.querySelector('.rt-discards').classList.contains('rt-focus')`), 'First coach tip must match the first discard');
  for (let i = 0; i < 4; i++) await page.click('.rt-coach .rt-btn');
}

async function main() {
  mkdirSync(shots, { recursive: true });
  const server = createServer(serve);
  await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
  let browser;
  const errors = [];
  let count = 0;
  try {
    // The managed Windows runner blocks nested Chromium sandboxes. This
    // disposable browser only visits the loopback fixture server above.
    if (process.platform === 'win32') process.env.CHROMIUM_NO_SANDBOX ??= '1';
    browser = await startBrowser();
    const url = 'http://127.0.0.1:' + server.address().port + '/dev/render-demo.html?shots&date=2026-06-10';
    for (const [width,height] of sizes) {
      const page = await browser.newPage();
      try {
        await page.resize(width,height,width < 1000);
        await page.navigate(url);
        await page.wait('!!window.RummyDemo', 'demo scripts');
        await page.evaluate('RummyDemo.ready');
        const keys = await page.evaluate('RummyDemo.names');
        for (const key of keys) {
          const file = key + '-' + width + 'x' + height;
          const event = { atu: '.atu', double: '.double', close: '.remi' }[key];
          await page.evaluate(`window.complete = RummyDemo.show('${key}'); true`);
          if (event) {
            await page.wait(`document.querySelector('.rt-celebration${event} img')?.getAnimations()[0]?.currentTime > 540`);
          } else await page.evaluate('window.complete');
          await page.evaluate('document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.decode())))');
          const issues = await page.evaluate('(' + inspect.toString() + ')()');
          errors.push(...issues.map(issue => file + ' ' + issue));
          if (validator) {
            const target = { joker: 'dialog.rt-chooser', opening: '.rt-stage + .rt-stage', taken: '.rt-slot[data-badge="USE ME"]',
              swap: '.rt-slot[data-badge="USE ME"]', summary: '.rt-summary', podium: '.rt-podium', groups: '.rt-bar',
              break: '.rt-discards .rt-breakable[data-index="3"]' }[key];
            if (target && !await page.evaluate('!!document.querySelector(' + JSON.stringify(target) + ')')) errors.push(file + ' missing ' + target);
          }
          writeFileSync(join(shots, file + '.png'), Buffer.from(await page.screenshot(), 'base64'));
          count++;
          if (key === 'social') await socialInteractions(page);
          if (event) await page.evaluate('window.complete');
          // Inspect the table after capturing intentional overlays and testing the social picker.
          await page.evaluate('document.querySelector("dialog[open]")?.close()');
          const forms = await page.evaluate('(' + inspectFormations.toString() + ')(' + JSON.stringify(key) + ')');
          errors.push(...forms.map(issue => file + ' ' + issue));
          if (key === 'long-discards') await longDiscards(page, width);
        }
        console.log(width + 'x' + height + ' · ' + keys.length + ' scenarios');
        if (width === 1440) await interactions(page);
      } finally {
        errors.push(...page.exceptions);
        await page.dispose();
      }
    }
  } finally {
    await browser?.close();
    server.close();
    if (errors.length) console.error(errors.join('\n'));
  }
  assert.equal(errors.length, 0, 'Layout or console errors');
  console.log(count + ' screenshots in ' + shots + ' · clean console and hit areas');
}

main().catch(error => { console.error(error); process.exitCode = 1; });

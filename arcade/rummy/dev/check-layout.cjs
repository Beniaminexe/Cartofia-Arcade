const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { mkdirSync, readFileSync, writeFileSync, existsSync } = require('node:fs');
const { resolve, join, extname, sep } = require('node:path');
const { startBrowser } = require('./browser.cjs');

const root = resolve(__dirname, '..');
const shots = join(__dirname, 'shots', 'layout');
const sizes = [[1440,900], [844,390], [390,844]];
const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.html': 'text/html', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
const validator = existsSync(join(root, 'validate.js'));

function serve(req, res) {
  const path = resolve(root, '.' + new URL(req.url, 'http://localhost').pathname);
  try {
    const type = types[extname(path)];
    if (!type || !path.startsWith(root + sep)) throw Error();
    const file = path === join(root, 'validate.js') && !validator ? '' : readFileSync(path);
    res.writeHead(200, { 'Content-Type': type });
    res.end(file);
  } catch { res.writeHead(404); res.end(); }
}

// Measure the effective rectangles, including clipping by scrolling ancestors.
// The native modal makes the table beneath it inert.
function inspect() {
  const errors = [];
  const dialog = document.querySelector('dialog[open]');
  const scope = dialog || document.querySelector('.rt-table');
  const buttons = [];
  const overlap = (a,b) => Math.min(a.right,b.right) - Math.max(a.left,b.left) > .5 &&
    Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > .5;
  for (const el of scope.querySelectorAll('button, select, input, [role=button]')) {
    if (!el.getClientRects().length || getComputedStyle(el).visibility === 'hidden') continue;
    const key = el.className + ' ' + (el.dataset.slot || el.title || el.textContent);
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
      if (p === dialog || p.classList.contains('rt')) break;
    }
    if (r.right <= r.left || r.bottom <= r.top) continue;
    if (r.left < -.5 || r.right > innerWidth + .5 || r.bottom > innerHeight + .5 || r.top < -.5)
      errors.push('Off screen ' + key);
    for (const item of buttons) if (overlap(r,item.r)) errors.push(key + ' overlaps ' + item.key);
    buttons.push({ key, r });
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

async function drag(page, from, to) {
  const point = selector => page.evaluate(`(() => {
    const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: r.x + r.width/2, y: r.y + r.height/2 };
  })()`);
  const start = await point(from), end = await point(to);
  const mouse = (type, at, buttons) => page.call('Input.dispatchMouseEvent',
    { type, ...at, button: 'left', buttons, clickCount: 1 });
  await mouse('mousePressed', start, 1);
  await mouse('mouseMoved', { x: start.x + 9, y: start.y }, 1);
  await mouse('mouseMoved', end, 1);
  await mouse('mouseReleased', end, 0);
}

async function interactions(page) {
  const run = page.evaluate;
  const show = key => run('RummyDemo.show(' + JSON.stringify(key) + ')');
  const last = () => run('RummyDemo.intents.at(-1)');
  await show('draw');
  await page.click('[data-slot="1"]');
  await page.click('[data-slot="2"]');
  assert.equal(await run(`document.querySelector('[data-slot="1"] img').dataset.tile`), 'R11.0');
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
    assert.ok(await run('document.querySelector(".primary").disabled'));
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
  assert.ok(await run('document.querySelector(".primary").disabled && document.querySelector(".rt-wall").disabled'));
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
  await page.click('dialog .rt-btn');
  for (let i = 0; i < 4; i++) await page.click('.rt-coach .rt-btn');
  assert.ok(await run('!document.querySelector(".rt-coach")'));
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
              swap: '.rt-slot[data-badge="USE ME"]', summary: '.rt-summary', podium: '.rt-podium', groups: '.rt-bar' }[key];
            if (target && !await page.evaluate('!!document.querySelector(' + JSON.stringify(target) + ')')) errors.push(file + ' missing ' + target);
          }
          writeFileSync(join(shots, file + '.png'), Buffer.from(await page.screenshot(), 'base64'));
          count++;
          if (event) await page.evaluate('window.complete');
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

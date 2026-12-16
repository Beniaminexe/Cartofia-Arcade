// Batch 1a gate for #27: a rack drop on an occupied slot inserts the tile there and pushes the
// others aside, with a live preview, at three sizes, by mouse and by touch.
// Run: node arcade/rummy/dev/check-rack.cjs
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { usingStack } = require('./qa/stack.cjs');

const sizes = [[1440, 900], [844, 390], [390, 844]];
const faces = [];
for (const copy of [0, 1]) for (const c of 'RYBK') for (let n = 1; n <= 13; n++) faces.push(c + n + '.' + copy);

const rackOf = p => p.evaluate('[...document.querySelectorAll(".rt-rack .rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)');
let match = 0;
// Render a demo table whose rack holds exactly `slots` (null = empty).
async function table(p, slots) {
  match++;
  await p.evaluate(`(async () => {
    const { view } = RummyDemo.scenario('groups');
    view.match_id = 'rack-check-${match}';
    const slots = ${JSON.stringify(slots)};
    view.you.rack = slots.filter(Boolean);
    sessionStorage.setItem('rummy:' + view.match_id + ':' + view.state.hand, JSON.stringify({ width: ${slots.length === 27 ? 9 : 15}, slots }));
    await RummyView.render(view, []);
    await new Promise(r => setTimeout(r, 120));
  })()`);
  // A rack this full grows a spare shelf (#23 M1): compare the slots it was given, the rest empty.
  const shown = await rackOf(p);
  assert.deepEqual(shown.slice(0, slots.length), slots, 'demo rack');
  assert.ok(shown.slice(slots.length).every(id => !id), 'grown shelves are empty');
}
async function centre(p, selector) {
  return p.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
}
// One input device: press, move in steps, and either release over the target or cancel elsewhere.
function pointer(p, touch) {
  const send = touch
    ? (type, at) => p.call('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type],
        touchPoints: type === 'up' ? [] : [{ x: at.x, y: at.y }] })
    : (type, at) => p.call('Input.dispatchMouseEvent', { type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[type],
        x: at.x, y: at.y, button: 'left', buttons: type === 'up' ? 0 : 1, clickCount: 1 });
  return {
    async path(from, to, { release = true, away } = {}) {
      await send('down', from);
      await send('move', { x: from.x + 8, y: from.y + 3 });
      for (let i = 1; i <= 6; i++) await send('move', { x: from.x + (to.x - from.x) * i / 6, y: from.y + (to.y - from.y) * i / 6 });
      await delay(60);
      const shifted = await p.evaluate('document.querySelectorAll(".rt-rack img.rt-shift").length');
      if (away) {
        await send('move', away);
        await delay(60);
      }
      await send('up', release ? (away || to) : to);
      await delay(150);
      return shifted;
    },
  };
}
const slot = i => `.rt-rack [data-slot="${i}"]`;

async function cases(p, width, touch) {
  const cap = width === 9 ? 27 : 30, W = width;
  const empty = () => Array(cap).fill(null);
  const input = pointer(p, touch);
  const label = `${touch ? 'touch' : 'mouse'} W=${W}`;
  // 1. Into the middle of a full shelf: the shelf's last tile spills to the next shelf.
  let s = empty();
  for (let i = 0; i < W; i++) s[i] = faces[i];
  s[W + 2] = faces[W];
  await table(p, s);
  let shifted = await input.path(await centre(p, slot(W + 2)), await centre(p, slot(2)));
  let want = empty();
  want.splice(0, W + 1, faces[0], faces[1], faces[W], ...faces.slice(2, W));
  assert.deepEqual(await rackOf(p), want, label + ' insert mid shelf');
  assert.ok(shifted >= W - 2, label + ' preview slid ' + shifted + ' tiles');
  // 2. Onto the end of a full shelf: the tile there moves to the next shelf.
  await table(p, s);
  await input.path(await centre(p, slot(W + 2)), await centre(p, slot(W - 1)));
  want = empty();
  want.splice(0, W + 1, ...faces.slice(0, W - 1), faces[W], faces[W - 1]);
  assert.deepEqual(await rackOf(p), want, label + ' insert at shelf end');
  // 3. A rack full except one slot: a tile from the last shelf into slot 1 pushes everything along.
  s = empty();
  for (let i = 0; i < cap - 1; i++) s[i] = faces[i];
  await table(p, s);
  await input.path(await centre(p, slot(cap - 2)), await centre(p, slot(1)));
  want = [faces[0], faces[cap - 2], ...faces.slice(1, cap - 2), null, ...Array(W).fill(null)];
  assert.deepEqual(await rackOf(p), want, label + ' nearly full rack (one spare shelf)');
  assert.equal((await rackOf(p)).filter(Boolean).length, cap - 1, label + ' no tile lost');
  // 4. A gap in a group fills as before: 6 7 _ 9 + 8.
  s = empty();
  s.splice(0, 5, 'R6.0', 'R7.0', null, 'R9.0', 'R8.0');
  await table(p, s);
  await input.path(await centre(p, slot(4)), await centre(p, slot(2)));
  want = empty();
  want.splice(0, 4, 'R6.0', 'R7.0', 'R8.0', 'R9.0');
  assert.deepEqual(await rackOf(p), want, label + ' fill a gap');
  // 5. Onto its own slot: nothing happens.
  s = empty();
  s.splice(0, 4, ...faces.slice(0, 4));
  await table(p, s);
  const own = await centre(p, slot(2));
  await input.path(own, { x: own.x + 2, y: own.y + 2 });
  assert.deepEqual(await rackOf(p), s, label + ' own slot');
  // 6. Preview, then cancel by dropping off the rack: everything returns.
  await table(p, s);
  shifted = await input.path(await centre(p, slot(3)), await centre(p, slot(0)), { away: await centre(p, '.rt-header') });
  assert.ok(shifted >= 3, label + ' preview before cancel slid ' + shifted);
  assert.deepEqual(await rackOf(p), s, label + ' cancelled');
  assert.equal(await p.evaluate('document.querySelectorAll(".rt-rack img.rt-shift").length'), 0, label + ' preview cleared');
  // The layout is saved for a reload.
  console.log('PASS', label);
}

// #23 M1: a deep break can bring more tiles than the base rack holds. Every tile must
// still be on the rack, with free slots to arrange them, and the rack shrinks back after.
async function tall(p, width) {
  const base = width === 9 ? 27 : 30;
  for (const count of [base - 2, base + 4, 40]) {
    match++;
    await p.evaluate(`(async () => {
      const { view } = RummyDemo.scenario('groups');
      view.match_id = 'rack-tall-${match}';
      view.you.rack = ${JSON.stringify(faces.slice(0, count))};
      sessionStorage.removeItem('rummy:' + view.match_id + ':' + view.state.hand);
      await RummyView.render(view, []);
      await new Promise(r => setTimeout(r, 120));
    })()`);
    const slots = await rackOf(p);
    assert.deepEqual(slots.filter(Boolean).sort(), faces.slice(0, count).sort(), count + ' tiles all on the rack');
    assert.ok(slots.length - count >= Math.ceil(width / 2), count + ' tiles leave room: ' + (slots.length - count) + ' free');
    assert.equal(slots.length % width, 0, 'whole shelves');
    const tallRack = await p.evaluate('(() => { const r = document.querySelector(".rt-rack"); return { tall: r.classList.contains("rt-tall"), scrolls: r.scrollHeight > r.clientHeight + 2 }; })()');
    assert.equal(tallRack.tall, slots.length > base, count + ' tiles: tall class');
    assert.equal(tallRack.scrolls, slots.length > base, count + ' tiles: scrolls');
  }
  // Tiles leave (laid down): empty shelves at the end go, tiles stay put.
  await p.evaluate(`(async () => {
    const { view } = RummyDemo.scenario('groups');
    view.match_id = 'rack-tall-${match}';
    view.you.rack = ${JSON.stringify(faces.slice(0, 40))}.slice(0, 12);
    view.seq += 1; // a new server frame, so the rack resyncs
    await RummyView.render(view, []);
    await new Promise(r => setTimeout(r, 120));
  })()`);
  const after = await rackOf(p);
  assert.equal(after.length, base, 'rack shrinks back to ' + base);
  assert.equal(after.filter(Boolean).length, 12);
  console.log('PASS tall rack', width);
}

usingStack(async (b, origin) => {
  for (const [w, h] of sizes) {
    const p = await b.newPage();
    await p.resize(w, h, w < 1000);
    await p.navigate(origin + '/arcade/rummy/dev/render-demo.html?shots&date=2026-06-10');
    await p.wait('!!window.RummyDemo', 'demo scripts');
    await p.evaluate('RummyDemo.ready');
    const width = await p.evaluate('matchMedia("(orientation: portrait)").matches ? 9 : 15');
    await tall(p, width);
    await cases(p, width, false);
    await p.call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await cases(p, width, true);
    await p.call('Emulation.setTouchEmulationEnabled', { enabled: false });
    assert.deepEqual(p.exceptions, [], 'console ' + w + 'x' + h);
    await p.dispose();
  }
  console.log('PASS check-rack');
}).catch(error => { console.error(error); process.exitCode = 1; });

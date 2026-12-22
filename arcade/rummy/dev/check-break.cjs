// 1b gate for the live failure of 16 Dec (OUTBOX 47): breaking the discard row when the row is
// long enough to scroll and the break is deep enough to grow the rack past 30 tiles.
// The history strip's mouse drag-to-scroll captured the pointer on press, so a mouse click on a
// glowing tile went to the row and never started the break. Touch was unaffected.
// Real input only (CDP mouse and touch), at three sizes:
//   1. scroll the glowing tile into view as a player would, then tap or click it: the break starts
//      and every taken tile is on the (grown) rack;
//   2. a mouse drag across the strip still scrolls it and never starts a break;
//   3. arrange the new group by drag, then Lay by button or by dragging the group to the table:
//      both send take {index, use: {meld}}.
// Run: node arcade/rummy/dev/check-break.cjs
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { usingStack } = require('./qa/stack.cjs');

const sizes = [[1440, 900], [844, 390], [390, 844]];
// 41 discards: K4 (dead), B11, then 39 more, so the row scrolls at every size. Breaking at 1
// takes 40 tiles onto a 7-tile rack: 47 tiles, far past the 27/30-slot rack.
const LATER = ('R1 R2 R3 Y1 Y2 Y3 K1 K2 K3 B1 B2 B3 R7 Y7 K7 B7 R9 Y9 K9 B9 R13 Y13 K13 Y12 ' +
  'R8 Y8 K8 B8 R10 Y10 K10 R11 Y11 K11 R12 K12 B13 Y4 R4').split(' ');
const RACK = ['B10.0', 'B12.0', 'R5.0', 'Y5.0', 'K5.0', 'R6.0', 'K11.0'];
let match = 0;

async function table(p) {
  match++;
  await p.evaluate(`(async () => {
    const { view } = RummyDemo.scenario('break');
    view.match_id = 'break-check-${match}';
    view.state.discard_row = ['K4', 'B11', ...${JSON.stringify(LATER)}].map((t, i) => ({ tile: t + '.1', by: i % 2, dead: i === 0 }));
    view.you.rack = ${JSON.stringify(RACK)};
    view.seq += 1;
    sessionStorage.removeItem('rummy:' + view.match_id + ':' + view.state.hand);
    RummyDemo.intents.length = 0;
    await RummyView.render(view, []);
    await new Promise(r => setTimeout(r, 250));
  })()`);
}
const read = p => p.evaluate(`(() => {
  const h = document.querySelector('.rt-history'), r = document.querySelector('.rt-rack');
  return {
    pending: [...document.querySelectorAll('.rt-actions button')].some(b => b.textContent.trim() === 'Put back'),
    tiles: [...r.querySelectorAll('.rt-slot img')].map(i => i.dataset.tile),
    slots: r.querySelectorAll('.rt-slot').length, tall: r.classList.contains('rt-tall'),
    scrollLeft: Math.round(h.scrollLeft), end: h.scrollWidth - h.clientWidth,
    glow: [...document.querySelectorAll('.rt-discards .rt-breakable')].map(e => Number(e.dataset.index)),
    intents: RummyDemo.intents.slice(),
  };
})()`);
const centre = (p, selector) => p.evaluate(`(() => { const r = document.querySelector(${JSON.stringify(selector)}).getBoundingClientRect();
  return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
function input(p, touch) {
  const send = touch
    ? (type, at) => p.call('Input.dispatchTouchEvent', { type: { down: 'touchStart', move: 'touchMove', up: 'touchEnd' }[type],
        touchPoints: type === 'up' ? [] : [{ x: at.x, y: at.y }] })
    : (type, at) => p.call('Input.dispatchMouseEvent', { type: { down: 'mousePressed', move: 'mouseMoved', up: 'mouseReleased' }[type],
        x: at.x, y: at.y, button: 'left', buttons: type === 'up' ? 0 : 1, clickCount: 1 });
  return {
    send,
    async tap(at) { await send('down', at); await delay(40); await send('up', at); await delay(250); },
    async path(from, to) {
      await send('down', from);
      await send('move', { x: from.x + 8, y: from.y + 3 });
      for (let i = 1; i <= 8; i++) await send('move', { x: from.x + (to.x - from.x) * i / 8, y: from.y + (to.y - from.y) * i / 8 });
      await delay(60);
      await send('up', to);
      await delay(250);
    },
  };
}
// Scroll the strip (as a player would: wheel / swipe) until the tile is inside it.
async function reveal(p, index) {
  await p.evaluate(`(() => {
    const el = document.querySelector('.rt-discards [data-index="${index}"]'), h = document.querySelector('.rt-history');
    h.scrollLeft += el.getBoundingClientRect().left - h.getBoundingClientRect().left - 20;
  })()`);
  await delay(200);
  const inside = await p.evaluate(`(() => {
    const el = document.querySelector('.rt-discards [data-index="${index}"]'), r = el.getBoundingClientRect();
    return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
  })()`);
  assert.ok(inside, 'glowing tile ' + index + ' is reachable after scrolling');
}
// Drag one rack tile to a slot as a player would on a grown rack: press on the tile (scrolled into
// view), and if the target is out of view hold the tile at the rack's edge until it scrolls there.
async function rackDrag(p, touch, from, to) {
  const { send } = input(p, touch);
  await p.evaluate(`document.querySelector('.rt-rack [data-slot="${from}"]').scrollIntoView({ block: 'nearest' })`);
  await delay(120);
  const start = await centre(p, `.rt-rack [data-slot="${from}"]`);
  await send('down', start);
  await send('move', { x: start.x + 8, y: start.y + 3 });
  const where = () => p.evaluate(`(() => {
    const el = document.querySelector('.rt-rack [data-slot="${to}"]'), r = el.getBoundingClientRect(), q = document.querySelector('.rt-rack').getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2, above: r.top < q.top, below: r.bottom > q.bottom, top: q.top, bottom: q.bottom };
  })()`);
  let w = await where();
  for (let i = 0; i < 80 && (w.above || w.below); i++) {
    await send('move', { x: w.x, y: w.above ? w.top + 6 : w.bottom - 6 });
    await delay(50);
    w = await where();
  }
  assert.ok(!w.above && !w.below, 'the rack scrolled slot ' + to + ' into view during the drag');
  for (let i = 1; i <= 4; i++) await send('move', { x: w.x, y: w.y + (4 - i) });
  await delay(80);
  await send('up', { x: w.x, y: w.y });
  await delay(250);
}
// Put B10 B11 B12 side by side in empty slots with empty neighbours, by drag.
async function arrange(p, touch, group = expected.use.meld.tiles) {
  const s = await read(p);
  const width = (await p.evaluate('matchMedia("(orientation: portrait)").matches')) ? 9 : 15;
  const filled = await p.evaluate('[...document.querySelectorAll(".rt-rack .rt-slot")].map(e => !!e.querySelector("img"))');
  let at = -1;
  for (let i = 0; i + 2 < filled.length && at < 0; i++) {
    if (Math.floor(i / width) !== Math.floor((i + 2) / width) || filled[i] || filled[i + 1] || filled[i + 2]) continue;
    if (i % width && filled[i - 1]) continue;
    if ((i + 3) % width && filled[i + 3]) continue;
    at = i;
  }
  assert.ok(at >= 0, 'room to arrange on a rack of ' + s.slots);
  for (const [k, tile] of group.entries()) {
    const from = await p.evaluate(`[...document.querySelectorAll('.rt-rack .rt-slot')].findIndex(e => e.querySelector('img')?.dataset.tile === '${tile}')`);
    assert.ok(from >= 0, tile + ' on the rack');
    await rackDrag(p, touch, from, at + k);
    const now = await p.evaluate(`document.querySelector('.rt-rack [data-slot="${at + k}"] img')?.dataset.tile`);
    assert.equal(now, tile, 'dragged ' + tile + ' from slot ' + from + ' to ' + (at + k));
  }
  return at;
}
const expected = { type: 'take', index: 1, use: { meld: { tiles: ['B10.0', 'B11.1', 'B12.0'] } } };

async function cases(p, label, touch) {
  // 1. A deep break in a scrolled row starts on a real tap or click.
  await table(p);
  let s = await read(p);
  assert.ok(s.end > 50, label + ': the row scrolls (' + s.end + ')');
  assert.ok(s.glow.includes(1), label + ': B11 glows ' + JSON.stringify(s.glow));
  await reveal(p, 1);
  await input(p, touch).tap(await centre(p, '.rt-discards [data-index="1"]'));
  s = await read(p);
  assert.ok(s.pending, label + ': tapping a glowing tile in a scrolled row starts the break');
  assert.equal(s.tiles.length, RACK.length + LATER.length + 1, label + ': every taken tile is on the rack');
  assert.ok(s.tall && s.slots > 30, label + ': the rack grew (' + s.slots + ' slots)');
  // One of these partners came from the row. Neither Lay nor dragging the
  // group may use that tile as a second partner from the original rack.
  const bad = await arrange(p, touch, ['B11.1', 'B12.0', 'B13.1']);
  const lay = '.rt-actions [data-act="lay"]';
  assert.equal(await p.evaluate("document.querySelector('.rt-actions [data-act=lay]').getAttribute('aria-disabled')"), 'true');
  await input(p, touch).tap(await centre(p, lay));
  assert.match(await p.evaluate("document.querySelector('.rt-message small').textContent"), /two tiles from your own rack/);
  await p.evaluate(`document.querySelector('.rt-rack [data-group="${bad}"]').scrollIntoView({ block: 'nearest' })`);
  await input(p, touch).path(await centre(p, `.rt-rack [data-group="${bad}"]`), await centre(p, '.rt-mine .rt-forms'));
  assert.equal((await read(p)).intents.length, 0, label + ': one rack partner sends nothing');
  await table(p);
  await reveal(p, 1);
  await input(p, touch).tap(await centre(p, '.rt-discards [data-index="1"]'));
  // 3a. Arrange by drag, Lay by button.
  const at = await arrange(p, touch);
  await p.evaluate('document.querySelector(".rt-actions [data-act=lay]").scrollIntoView({ block: "nearest" })');
  await input(p, touch).tap(await centre(p, '.rt-actions [data-act="lay"]'));
  s = await read(p);
  assert.deepEqual(s.intents.at(-1), expected, label + ': Lay by button');
  // 3b. Same again, Lay by dragging the group to the table.
  await table(p);
  await reveal(p, 1);
  await input(p, touch).tap(await centre(p, '.rt-discards [data-index="1"]'));
  assert.ok((await read(p)).pending, label + ': break started again');
  const at2 = await arrange(p, touch);
  await p.evaluate(`document.querySelector('.rt-rack [data-group="${at2}"]').scrollIntoView({ block: 'nearest' })`);
  await input(p, touch).path(await centre(p, `.rt-rack [data-group="${at2}"]`), await centre(p, '.rt-mine .rt-forms'));
  s = await read(p);
  assert.deepEqual(s.intents.at(-1), expected, label + ': Lay by drag');
  // 2. A mouse drag across the strip scrolls it and starts nothing, even when it starts on a glowing tile.
  if (!touch) {
    await table(p);
    await reveal(p, 1);
    const before = (await read(p)).scrollLeft;
    const from = await centre(p, '.rt-discards [data-index="1"]');
    await input(p, false).path(from, { x: from.x - 120, y: from.y });
    s = await read(p);
    assert.ok(Math.abs(s.scrollLeft - before) > 40, label + ': dragging the strip scrolls it (' + before + ' -> ' + s.scrollLeft + ')');
    assert.equal(s.pending, false, label + ': a drag across the strip starts no break');
    assert.equal(s.intents.length, 0, label + ': and sends nothing');
  }
  console.log('PASS', label, 'rack', at, at2);
}

async function acrossShelves(p) {
  // The only legal break connects rack 1 and rack 10 with all eight row
  // tiles. Spare K8 is separated by a gap and remains for the discard.
  const taken = Array.from({ length: 8 }, (_, i) => 'R' + (i + 2) + '.0');
  await p.evaluate(`(async () => {
    const { view } = RummyDemo.scenario('break');
    view.match_id = 'long-break-portrait';
    view.state.discard_row = ${JSON.stringify(taken)}.map(tile => ({tile, by: 1, dead: false}));
    view.you.rack = ['R1.0', 'R10.0', 'K8.0'];
    const slots = Array(27).fill(null);
    [slots[8], slots[9], slots[11]] = view.you.rack;
    sessionStorage.setItem('rummy:' + view.match_id + ':' + view.state.hand, JSON.stringify({width:9, slots}));
    RummyDemo.intents.length = 0;
    await RummyView.render(view, []);
  })()`);
  await reveal(p, 0);
  await p.click('.rt-breakable[data-index="0"]');
  await p.wait('document.querySelectorAll(".rt-bar[data-size=\\"10\\"]").length === 2', 'both parts of the long run');
  await p.click('.rt-shelf:nth-child(2) .rt-bar');
  await p.click('.rt-actions [data-act="lay"]');
  assert.deepEqual((await read(p)).intents, [{ type: 'take', index: 0,
    use: { meld: {tiles: [...taken, 'R1.0', 'R10.0']} } }]);
  console.log('PASS portrait break across shelves');
}

// Chrome sometimes ends a clean touch tap without a click, so the tap itself must start the
// break. A swipe (pointercancel) or a finger that moved must not, and a click must not count twice.
async function lostClick(p) {
  const touch = (events) => p.evaluate(`(async () => {
    const el = document.querySelector('.rt-discards [data-index="1"]'), r = el.getBoundingClientRect();
    for (const [type, dx] of ${JSON.stringify(events)}) {
      if (type === 'click') el.click();
      else el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7,
        pointerType: 'touch', isPrimary: true, button: 0, clientX: r.x + 10 + dx, clientY: r.y + 10 }));
    }
    await new Promise(done => setTimeout(done, 300));
  })()`);
  for (const [name, events, started] of [
    ['tap without click', [['pointerdown', 0], ['pointerup', 2]], true],
    ['tap with click', [['pointerdown', 0], ['pointerup', 0], ['click']], true],
    ['swipe', [['pointerdown', 0], ['pointercancel', 30]], false],
    ['moved finger', [['pointerdown', 0], ['pointerup', 30]], false],
  ]) {
    await table(p);
    await reveal(p, 1);
    await touch(events);
    const s = await read(p);
    assert.equal(s.pending, started, name);
    assert.equal(s.tiles.length, RACK.length + (started ? LATER.length + 1 : 0), name + ': rack');
    assert.equal(s.intents.length, 0, name + ': sends nothing yet');
  }
  console.log('PASS a touch tap starts the break even when the browser drops its click');
}

usingStack(async (b, origin) => {
  for (const [w, h] of sizes) {
    const p = await b.newPage();
    await p.resize(w, h, w < 1000);
    await p.navigate(origin + '/arcade/rummy/dev/render-demo.html?shots&date=2026-06-10');
    await p.wait('!!window.RummyDemo', 'demo scripts');
    await p.evaluate('RummyDemo.ready');
    await lostClick(p);
    await cases(p, `mouse ${w}x${h}`, false);
    await p.call('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await cases(p, `touch ${w}x${h}`, true);
    await p.call('Emulation.setTouchEmulationEnabled', { enabled: false });
    if (w === 390) await acrossShelves(p);
    assert.deepEqual(p.exceptions, [], 'console ' + w + 'x' + h);
    await p.dispose();
  }
  console.log('PASS check-break');
}).catch(error => { console.error(error); process.exitCode = 1; });

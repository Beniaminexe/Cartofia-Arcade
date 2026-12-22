// Batch 1a gate: the action buttons and drag and drop build the same intents, against the real
// Flask stack with fixed deals (R-QA's sitecustomize hook), plus rearranging the rack while
// bots play. INBOX #22.1, #25, #26, #28. Run: node arcade/rummy/dev/check-actions.cjs [a|b|c]
const { assert, delay, waitFor, view, seen, render, act, page, room, clean, dispose, after, usingStack, shot } = require('./qa/play.cjs');
const { deal, ids, ordered } = require('./qa/controlled.cjs');
const sync = (p, q) => waitFor(() => view(p).seq === view(q).seq, 'pages in step');

const form = s => ({ tiles: ids(s) });
const sent = p => p.evaluate('qaSends.at(-1) ?? null');
const sends = p => p.evaluate('qaSends.length');
// Buttons stay focusable when unavailable so a tap can explain why (#28).
const button = (p, act) => p.evaluate(`(() => {
  const el = document.querySelector('.rt-actions [data-act="${act}"]');
  return el && { text: el.textContent.trim(), disabled: el.disabled || el.getAttribute('aria-disabled') === 'true' };
})()`);
const reason = p => p.evaluate(`document.querySelector('.rt-message .rt-reason')?.textContent.trim() || ''`);
async function tap(p, selector) {
  const point = await p.wait(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el || !el.getClientRects().length) return false;
    el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
  })()`, 'tap ' + selector);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await p.call('Input.dispatchMouseEvent', { type, ...point, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
  }
}
const slot = tile => `.rt-slot:has(img[data-tile="${tile}"])`;
async function drag(p, from, to, { steps = 3, stepMs = 0 } = {}) {
  const point = selector => p.wait(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return false;
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`, 'point ' + selector);
  const a = await point(from), b = await point(to);
  const mouse = (type, at, buttons) => p.call('Input.dispatchMouseEvent', { type, ...at, button: 'left', buttons, clickCount: 1 });
  await mouse('mousePressed', a, 1);
  await mouse('mouseMoved', { x: a.x + 9, y: a.y }, 1);
  for (let i = 1; i <= steps; i++) {
    await mouse('mouseMoved', { x: a.x + (b.x - a.x) * i / steps, y: a.y + (b.y - a.y) * i / steps }, 1);
    if (stepMs) await delay(stepMs);
  }
  await mouse('mouseReleased', b, 0);
}
// The rack layout is browser-only (sessionStorage). Write one and reload, as a returning player would.
async function arrange(p, slots) {
  const v = view(p);
  const key = 'rummy:' + v.match_id + ':' + v.state.hand;
  const width = await p.evaluate('matchMedia("(orientation: portrait)").matches ? 9 : 15');
  const full = ids(slots.join(' ').replace(/_/g, 'X')).map(t => t.startsWith('X') ? null : t);
  while (full.length < (width === 9 ? 27 : 30)) full.push(null);
  // The page saves its own layout when it draws the last event, so let it finish first.
  await render(p);
  const count = p.messages.length;
  await p.evaluate(`sessionStorage.setItem(${JSON.stringify(key)}, ${JSON.stringify(JSON.stringify({ width, slots: full }))})`);
  await p.call('Page.reload', { ignoreCache: true });
  await waitFor(() => p.messages.slice(count).find(m => m.type === 'match_start'), 'rejoin');
  await render(p);
  const rack = await p.evaluate('[...document.querySelectorAll(".rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)');
  assert.deepEqual(rack.slice(0, full.length), full, 'arranged rack');
}
// Press a button and require exactly this intent, then the server's acceptance.
async function press(p, act, expected, events) {
  const before = view(p).seq, n = await sends(p);
  const state = await button(p, act);
  assert.ok(state, 'no ' + act + ' button');
  assert.equal(state.disabled, false, act + ' button is disabled: ' + JSON.stringify(state) + ' · ' + await reason(p));
  await tap(p, `.rt-actions [data-act="${act}"]`);
  await waitFor(async () => await sends(p) > n, act + ' sent nothing');
  assert.deepEqual(await sent(p), expected, act + ' intent');
  const reply = await after(p, before);
  assert.equal(reply.type, 'events');
  if (events) assert.deepEqual(reply.events.map(e => e.type).filter(t => t !== 'turn_started'), events, act + ' events');
  await render(p);
  return reply;
}
const ready = async p => { await render(p); await delay(400); };

// A · #28: Discard after drawing, Open with the "USE ME" tile, by button and by drag.
async function stateA(b, o) {
  const pages = await room(b, o, 2, { settings: { turn_timer: null, hand_limit: 1 } });
  const [a, p] = ordered(pages);
  await p.resize(1440, 900); await delay(300);
  await act(a, { type: 'discard', tile: 'Y2.0' });
  await sync(p, a); await ready(p);
  await act(p, { type: 'draw' }); await ready(p);
  // Nothing selected: Discard is present, looks unavailable, and a tap says why.
  let d = await button(p, 'discard');
  assert.ok(d && d.disabled, 'discard should wait for a tile: ' + JSON.stringify(d));
  await tap(p, '.rt-actions [data-act="discard"]');
  assert.match(await reason(p), /tap .*tile.*discard/i);
  // A tile inside a valid group still selects that one tile for discarding.
  await tap(p, slot('Y5.0'));
  d = await button(p, 'discard');
  assert.ok(d && !d.disabled && /discard/i.test(d.text), 'tile in a group: ' + JSON.stringify(d));
  // Tapping another tile switches the selection instead of moving tiles.
  const rackBefore = await p.evaluate('[...document.querySelectorAll(".rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)');
  await tap(p, slot('B6.0'));
  assert.deepEqual(await p.evaluate('[...document.querySelectorAll(".rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)'), rackBefore);
  assert.ok(await p.evaluate(`!!document.querySelector('${slot('B6.0')}.lifted')`), 'B6 highlighted');
  await press(p, 'discard', { type: 'discard', tile: 'B6.0' }, ['discarded']);
  await act(a, { type: 'draw' });
  await act(a, { type: 'discard', tile: 'R13.0' });
  await sync(p, a);
  // The first empty slot receives the taken tile: R11 R12 [R13].
  await arrange(p, ['R11 R12 _ _ Y5 R5 K5 _ K11 JK K13 K1 _ B8 _', 'Y9 _ R2 _ B10 _ Y7']);
  await tap(p, '.rt-take');
  await p.wait(`!!document.querySelector('.rt-slot[data-badge="USE ME"]')`);
  const open = await button(p, 'open');
  assert.ok(open && !open.disabled && /open 85/i.test(open.text), 'open by default: ' + JSON.stringify(open) + ' · ' + await reason(p));
  await shot(p, 'actions/a-open-ready');
  await press(p, 'open', { type: 'take', use: { open: [form('R11 R12 R13'), form('Y5 R5 K5'), form('K11 JK K13 K1')] } }, ['took', 'opened']);
  // Dragging onto the discard row sends the same discard intent as the button.
  const n = await sends(p), seq = view(p).seq;
  await drag(p, slot('B8.0'), '.rt-discards');
  await waitFor(async () => await sends(p) > n, 'drag discard');
  assert.deepEqual(await sent(p), { type: 'discard', tile: 'B8.0' });
  await after(p, seq);
  clean(pages);
  await dispose(pages);
  console.log('PASS A: discard by tap and button, default Open with the taken tile, drag discard');
}

// B · #25, #26: Open with no selection, Lay after taking, plain Lay, add by tap.
async function stateB(b, o) {
  const pages = await room(b, o, 2, { settings: { turn_timer: null, hand_limit: 1 } });
  const [a, p] = ordered(pages);
  await act(a, { type: 'discard', tile: 'K2.0' });
  await sync(p, a);
  await act(p, { type: 'draw' });
  await act(p, { type: 'discard', tile: 'K7.0' });
  await sync(a, p);
  await act(a, { type: 'draw' });
  await arrange(a, ['R9 R10 R11 _ K12 Y12 B12 _ Y8 Y9 _ Y11 _ B3 _', 'B4 B5 _ R12 _ K6 _ B13']);
  // No selection: Open uses every valid group (R9 R10 R11 = 25, + K12 Y12 B12 = 30: 55 with a run).
  const open = await button(a, 'open');
  assert.ok(open && !open.disabled && /open 55/i.test(open.text), 'plain open: ' + JSON.stringify(open) + ' · ' + await reason(a));
  await press(a, 'open', { type: 'open', melds: [form('R9 R10 R11'), form('K12 Y12 B12')] }, ['opened']);
  const seq = view(a).seq, n = await sends(a);
  await drag(a, slot('K6.0'), '.rt-discards');
  await waitFor(async () => await sends(a) > n, 'drag discard');
  assert.deepEqual(await sent(a), { type: 'discard', tile: 'K6.0' });
  await after(a, seq);
  await sync(p, a);
  await act(p, { type: 'draw' });
  await act(p, { type: 'discard', tile: 'Y10.0' });
  await sync(a, p);
  await a.resize(1440, 900);
  await arrange(a, ['Y8 Y9 _ Y11 _ B3 B4 B5 _ R12 _ B13']);
  await tap(a, '.rt-take');
  await a.wait(`!!document.querySelector('.rt-slot[data-badge="USE ME"]')`);
  // #25: Lay must be live for the group holding the taken tile, with nothing tapped.
  await shot(a, 'actions/b-lay-ready');
  await press(a, 'lay', { type: 'take', use: { meld: form('Y8 Y9 Y10 Y11') } }, ['took', 'melded']);
  await press(a, 'lay', { type: 'meld', ...form('B3 B4 B5') }, ['melded']);
  // Add by tap: select R12, tap the run it extends. Same intent the drag builds.
  await tap(a, slot('R12.0'));
  const before = view(a).seq, k = await sends(a);
  await tap(a, '[data-form="f1"]');
  await waitFor(async () => await sends(a) > k, 'tap add');
  assert.deepEqual(await sent(a), { type: 'add', tile: 'R12.0', meld: 'f1' });
  await after(a, before); await ready(a);
  clean(pages);
  await dispose(pages);
  console.log('PASS B: default Open, Lay after take, plain Lay, add by tap');
}

// C · #22.1: rearranging your own rack during bots' turns, with frames arriving mid-drag.
async function stateC(b, o) {
  const h = await page(b, o, 0, { width: 390, height: 844 });
  await h.click('#create-room');
  await seen(h, m => m.type === 'room_update');
  for (const seat of [1, 2, 3, 4, 5]) {
    await h.click(`[data-add-bot="${seat}"]`);
    await h.wait(`document.querySelectorAll('#room-seats [data-remove-bot]').length >= ${seat}`);
  }
  await h.click('#start-match:enabled');
  await seen(h, m => m.type === 'match_start');
  await render(h);
  const me = view(h).you_seat;
  let moved = false;
  for (let attempt = 0; attempt < 12 && !moved; attempt++) {
    await waitFor(() => view(h).state.current_seat !== me && view(h).state.current_seat != null, 'a bot turn', 60000);
    const layout = await h.evaluate('[...document.querySelectorAll(".rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)');
    const from = layout.findIndex(Boolean), to = layout.lastIndexOf(null);
    const tile = layout[from];
    const frames = h.messages.length;
    await drag(h, `[data-slot="${from}"]`, `[data-slot="${to}"]`, { steps: 30, stepMs: 60 });
    if (h.messages.length === frames) continue; // No frame arrived during this drag; try again.
    await delay(300);
    let now = await h.evaluate('[...document.querySelectorAll(".rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)');
    assert.equal(now[to], tile, `dropped ${tile} on slot ${to} during a bot turn, with ${h.messages.length - frames} frames mid-drag`);
    const seq = view(h).seq;
    await waitFor(() => view(h).seq > seq || view(h).state.current_seat === me, 'the next frame', 30000);
    await delay(600);
    now = await h.evaluate('[...document.querySelectorAll(".rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)');
    assert.equal(now[to], tile, 'stays after the next frames');
    // A tap selection also survives other players' frames (tap-to-move).
    const count = h.messages.length;
    await h.call('Page.reload', { ignoreCache: true });
    await waitFor(() => h.messages.slice(count).find(m => m.type === 'match_start'), 'rejoin');
    await render(h);
    now = await h.evaluate('[...document.querySelectorAll(".rt-slot")].map(e => e.querySelector("img")?.dataset.tile || null)');
    assert.equal(now[to], tile, 'survives a reload');
    moved = true;
  }
  assert.ok(moved, 'never managed a drag while frames arrived');
  assert.deepEqual(h.exceptions, []);
  await h.dispose();
  console.log('PASS C: rack drag during bot turns lands, stays and survives a reload');
}

// D · #23: breaking the discard row. Only legal break tiles glow; tapping one brings it and
// every later tile to the rack; Lay sends take {index, use: {meld}}.
async function stateD(b, o) {
  const pages = await room(b, o, 2, { settings: { turn_timer: null, hand_limit: 1 } });
  const [a, p] = ordered(pages);
  await a.resize(1440, 900); await delay(300);
  await act(a, { type: 'discard', tile: 'K2.0' });
  await sync(p, a);
  await act(p, { type: 'draw' });
  await act(p, { type: 'discard', tile: 'B11.0' });
  await sync(a, p);
  await act(a, { type: 'draw' });
  await act(a, { type: 'open', melds: [form('R9 R10 R11'), form('K12 Y12 R12')] });
  await act(a, { type: 'discard', tile: 'Y3.0' });
  await sync(p, a);
  await act(p, { type: 'draw' });
  await act(p, { type: 'discard', tile: 'K9.0' });
  await sync(a, p);
  // Row: K2 (dead), B11, Y3, K9. B10 _ B12 sit at the end of shelf one.
  await arrange(a, ['K5 _ Y7 _ R2 _ B4 _ K6 _ K1 _ B10 _ B12']);
  const glow = await a.evaluate('[...document.querySelectorAll(".rt-discards .rt-breakable")].map(e => Number(e.dataset.index))');
  assert.ok(glow.includes(1) && !glow.includes(0), 'breakable tiles: ' + JSON.stringify(glow));
  await shot(a, 'actions/d-break-glow');
  await tap(a, '.rt-discards [data-index="1"]');
  await a.wait('document.querySelectorAll(".rt-discards .rt-coming").length === 3', 'tiles coming to the rack');
  // The taken tiles land in free slots; slot B11 between B10 and B12 as a player would.
  await drag(a, slot('B11.0'), '[data-slot="13"]');
  const lay = await button(a, 'lay');
  assert.ok(lay && !lay.disabled, 'lay after a break: ' + JSON.stringify(lay) + ' · ' + await reason(a));
  await shot(a, 'actions/d-break-ready');
  const reply = await press(a, 'lay', { type: 'take', index: 1, use: { meld: form('B10 B11 B12') } }, ['took', 'melded']);
  const took = reply.events.find(e => e.type === 'took');
  assert.deepEqual(took.tiles, ids('B11 Y3 K9'));
  assert.deepEqual(reply.state.discard_row.map(e => e.tile), ['K2.0']);
  assert.ok(reply.you.rack.includes('Y3.0') && reply.you.rack.includes('K9.0'));
  // The other seat sees the moved tiles in the event, but not the rack.
  const seen = await waitFor(() => p.messages.find(m => m.type === 'events' && m.seq === reply.seq), 'opponent frame');
  assert.equal(seen.you.rack.includes('Y3.0'), false);
  clean(pages);
  await dispose(pages);
  console.log('PASS D: break glows, a tap brings the tail, Lay sends take {index, meld}');
}

const D = [['R9 R10 R11 K12 Y12 R12 B10 B12 K2 Y3 K5 Y7 R2 B4', 'B11 K9 R3 Y8 B6 K13 R5 Y10 B2 K4 R7 Y13 B9 K11'], 'K6 Y1 K1 B1 Y4 R4', 'B5'];
const A = [['Y2 R13 B1 B2 K4 K6 Y6 R6 B7 K8 Y4 R3 B13 Y13', 'R11 R12 Y5 R5 K5 K11 JK K13 K1 B8 B6 R2 B10 Y9'], 'K9 Y7 R4 B9 K3 Y3', 'Y1'];
const B = [['R9 R10 R11 K12 Y12 B12 Y8 Y9 Y11 B3 B4 B5 R12 K2', 'Y10 K7 B9 R2 Y3 B6 K10 R6 Y6 B11 K4 R8 B2 K13'], 'K6 Y13 B13 R13 Y1 K1', 'Y4'];
(async () => {
  const only = process.argv[2];
  if (!only || only === 'a') await deal(...A, stateA);
  if (!only || only === 'b') await deal(...B, stateB);
  if (!only || only === 'c') await usingStack(stateC);
  if (!only || only === 'd') await deal(...D, stateD);
  console.log('PASS check-actions');
})().catch(error => { console.error(error); process.exitCode = 1; });

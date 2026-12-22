// Two real browsers in one online room, over the real room server.
//   CARTOPOLY_PYTHON=<API venv python> node arcade/bomber-raid/dev/check-two-players.cjs
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { startStack } = require('../../cartopoly/dev/stack.cjs');
const { startBrowser } = require('../../cartopoly/dev/browser.cjs');
const nap = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const ok = (pass, name, info = '') => { if (!pass) failed += 1; console.log(pass ? 'PASS' : 'FAIL', name, info); };
const KEYS = { w: ['KeyW', 87], a: ['KeyA', 65], s: ['KeyS', 83], d: ['KeyD', 68], ' ': ['Space', 32], Enter: ['Enter', 13],
  ArrowUp: ['ArrowUp', 38], ArrowDown: ['ArrowDown', 40], ArrowLeft: ['ArrowLeft', 37], ArrowRight: ['ArrowRight', 39] };

(async () => {
  const stack = await startStack({ isolatedData: true });
  const browser = await startBrowser();
  const key = async (page, name, type) => page.call('Input.dispatchKeyEvent', { type, key: name, code: KEYS[name][0], windowsVirtualKeyCode: KEYS[name][1] });
  // every state the host sends is the truth both players see
  const truth = (guest) => { const s = guest.messages.filter((m) => m.type === 'relay' && m.payload.kind === 'state'); return s.length ? s[s.length - 1].payload.state : null; };
  const room = async (code) => {
    const host = await browser.newPage(), guest = await browser.newPage();
    for (const page of [host, guest]) {
      await page.resize(1280, 900);
      await page.navigate(stack.origin + '/arcade/bomber-raid/');
      await page.wait('document.readyState === "complete"');
      await page.evaluate("document.getElementById('mode-multi').click()");
      await page.evaluate(`document.getElementById('room-code').value = '${code}'; document.getElementById('join-room').click()`);
      await page.wait("!document.getElementById('ready-toggle').disabled", 'in the room');
    }
    await guest.wait("document.querySelectorAll('#lobby-list li, .lobby-item').length >= 0");
    for (const page of [host, guest]) { await page.evaluate("document.getElementById('ready-toggle').click()"); await nap(150); }
    await host.wait("!document.getElementById('start').disabled", 'both ready');
    return { host, guest };
  };
  try {
    const { host, guest } = await room('TESTAA');
    await host.evaluate("document.getElementById('start').click()"); await nap(500);
    let s = truth(guest); ok(s && s.run, 'the round runs for both');
    const near = (p) => Math.min(...s.enemies.map((e) => Math.abs(e.x - p.x) + Math.abs(e.y - p.y)));
    ok(near({ x: 1, y: 1 }) >= 6 && near({ x: 11, y: 9 }) >= 6, 'no bot starts near a player', JSON.stringify(s.enemies.map((e) => [e.x, e.y])));

    const p2 = () => truth(guest).players[1], p1 = () => truth(guest).players[0], at = (p) => `${p.x},${p.y}`;
    const step = async (page, who, name) => { const from = at(who()); await key(page, name, 'keyDown'); await nap(330); const to = at(who()); await key(page, name, 'keyUp'); await nap(250); return from !== to; };
    // a fresh board each time: only the tiles beside the start are sure to be free, and no bot may end it
    const fresh = async () => { await host.evaluate("document.getElementById('restart').click()"); await nap(350); };
    for (const [up, bomb] of [['ArrowUp', 'Enter'], ['w', ' ']]) {
      await fresh(); ok(await step(guest, p2, up), `player 2 moves with ${up}`);
      await key(guest, bomb, 'keyDown'); await key(guest, bomb, 'keyUp'); await nap(350);
      ok(truth(guest).bombs.some((b) => b.owner === 'p2'), `player 2 drops a bomb with ${JSON.stringify(bomb)}`);
    }
    for (const [down, bomb] of [['s', ' '], ['ArrowDown', 'Enter']]) {
      await fresh(); ok(await step(host, p1, down), `player 1 moves with ${down}`);
      await key(host, bomb, 'keyDown'); await key(host, bomb, 'keyUp'); await nap(350);
      ok(truth(guest).bombs.some((b) => b.owner === 'p1'), `player 1 drops a bomb with ${JSON.stringify(bomb)}`);
    }
    await fresh(); const mine = at(p1()); await step(guest, p2, 'ArrowLeft'); ok(at(p1()) === mine, 'player 2 never moves player 1');

    await fresh(); await key(guest, 'ArrowUp', 'keyDown'); await nap(150); await guest.evaluate("window.dispatchEvent(new Event('blur'))"); await nap(300);
    const stopped = at(p2()); await key(guest, 'ArrowLeft', 'keyDown'); await nap(60); await key(guest, 'ArrowLeft', 'keyUp'); await nap(400); const rest = at(p2()); await nap(400);
    ok(at(p2()) === rest, 'player 2 stops when they switch window', `${stopped} ${rest} ${at(p2())}`); await key(guest, 'ArrowUp', 'keyUp');

    await guest.evaluate("document.getElementById('player-name').focus(); document.getElementById('player-name').select()");
    for (const c of 'wasd') await guest.call('Input.dispatchKeyEvent', { type: 'keyDown', key: c, code: KEYS[c][0], windowsVirtualKeyCode: KEYS[c][1], text: c });
    const typed = await guest.evaluate("document.getElementById('player-name').value");
    ok(typed.toLowerCase() === 'wasd', 'player 2 can type W, A, S and D in their name', typed);
    const shots = join(__dirname, 'shots'); mkdirSync(shots, { recursive: true });
    writeFileSync(join(shots, 'two-players-guest.png'), Buffer.from(await guest.screenshot(), 'base64'));

    // touch: the stick and the bomb button
    await guest.resize(844, 390, true); await fresh(); await guest.call('Emulation.setTouchEmulationEnabled', { enabled: true });
    await guest.evaluate("document.querySelector('canvas#g').scrollIntoView({ block: 'center', behavior: 'instant' })"); await nap(400);
    const spot = (js) => guest.evaluate(`(() => { const r = document.querySelector('canvas#g').getBoundingClientRect(), b = document.getElementById('bomb-overlay').getBoundingClientRect(); return ${js}; })()`);
    const touch = (type, x, y) => guest.call('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
    const stick = await spot('[r.left + r.width / 3, r.top + r.height * 0.6]'), before = at(p2());
    await touch('touchStart', ...stick); for (let i = 1; i <= 5; i += 1) await touch('touchMove', stick[0], stick[1] - i * 9);
    await nap(400); ok(at(p2()) !== before, 'player 2 moves with the touch stick', `${before} to ${at(p2())}`);
    writeFileSync(join(shots, 'two-players-touch.png'), Buffer.from(await guest.screenshot(), 'base64')); await touch('touchEnd');
    const bomb = await spot('[(b.left + b.right) / 2, (b.top + b.bottom) / 2, b.left >= r.right || b.top >= r.bottom, b.right <= innerWidth && b.bottom <= innerHeight]');
    ok(bomb[2], 'the bomb button is not over the board'); ok(bomb[3], 'the whole bomb button is on screen', JSON.stringify(bomb.map((v) => typeof v === 'number' ? Math.round(v) : v)));
    await touch('touchStart', bomb[0], bomb[1]); await touch('touchEnd'); await nap(400);
    ok(truth(guest).bombs.some((b) => b.owner === 'p2'), 'player 2 drops a bomb with the touch button');
    await guest.resize(667, 375, true); await nap(400); await guest.evaluate("document.querySelector('canvas#g').scrollIntoView({ block: 'center', behavior: 'instant' })"); await nap(300);
    ok(await spot('b.left >= r.right && b.right <= innerWidth && b.bottom <= innerHeight'), 'the same on a small phone (667x375)');
    ok(!host.exceptions.length && !guest.exceptions.length, 'no page errors', [...host.exceptions, ...guest.exceptions].join(' ').slice(0, 300));

    await host.dispose(); await nap(800);
    const left = await guest.evaluate("[document.getElementById('start').disabled, document.body.innerText.includes('host left')]");
    ok(left[0] && left[1], 'player 2 is told when the host leaves', JSON.stringify(left)); await guest.dispose();
  } finally { await browser.close(); await stack.close(); }
  console.log(failed ? `FAILED ${failed}` : 'PASS check-two-players'); process.exitCode = failed ? 1 : 0;
})().catch((error) => { console.error(error); process.exit(1); });

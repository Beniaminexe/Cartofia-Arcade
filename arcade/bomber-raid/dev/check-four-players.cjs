// Four real browsers in one online room: seats, team, battle, bots, leaving and joining late.
//   CARTOPOLY_PYTHON=<API venv python> node arcade/bomber-raid/dev/check-four-players.cjs
const { mkdirSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');
const { startStack } = require('../../cartopoly/dev/stack.cjs');
const { startBrowser } = require('../../cartopoly/dev/browser.cjs');
const nap = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = 0;
const ok = (pass, name, info = '') => { if (!pass) failed += 1; console.log(pass ? 'PASS' : 'FAIL', name, info); };
const CODES = { ArrowUp: 38, ArrowDown: 40, ArrowLeft: 37, ArrowRight: 39, Enter: 13 };
const CORNERS = [[1, 1], [11, 9], [11, 1], [1, 9]], INWARD = ['ArrowRight', 'ArrowLeft', 'ArrowLeft', 'ArrowRight'];
const REPORTS = `(() => { const w = window.CartofiaGame, f = w.reportResult; window.reports = []; w.reportResult = (r) => { window.reports.push(r); return f(r); }; })()`;

(async () => {
  const stack = await startStack({ isolatedData: true });
  const browser = await startBrowser();
  const shots = join(__dirname, 'shots'); mkdirSync(shots, { recursive: true });
  const shot = async (page, name) => writeFileSync(join(shots, name + '.png'), Buffer.from(await page.screenshot(), 'base64'));
  const act = (page, id) => page.evaluate(`document.getElementById('${id}').click()`);
  const open = async (name, code) => {
    const page = await browser.newPage(); await page.resize(1280, 1000);
    await page.navigate(stack.origin + '/arcade/bomber-raid/'); await page.wait('document.readyState === "complete" && window.CartofiaGame');
    await page.evaluate(REPORTS);
    await page.evaluate(`document.getElementById('mode-multi').click(); document.getElementById('player-name').value = '${name}'; document.getElementById('save-name').click();
      document.getElementById('player-name').value = '${name}'; document.getElementById('room-code').value = '${code}'; document.getElementById('join-room').click()`);
    return page;
  };
  const inRoom = (page) => page.wait("!document.getElementById('ready-toggle').disabled", 'in the room');
  const ready = async (page) => { await act(page, 'ready-toggle'); await nap(120); };
  const last = (page) => { const s = page.messages.filter((m) => m.type === 'relay' && m.payload.kind === 'state'); return s[s.length - 1]?.payload.state; };
  const key = (page, name, type) => page.call('Input.dispatchKeyEvent', { type, key: name, code: name, windowsVirtualKeyCode: CODES[name] });
  const text = (page) => page.evaluate("document.getElementById('ov').textContent");
  const rule = (page, kind, bots) => page.evaluate(`(() => { const r = document.querySelector('[name="br-kind"][value="${kind}"]'), b = document.getElementById('rule-bots'); r.checked = true; b.checked = ${bots}; r.dispatchEvent(new Event('change')); })()`);
  try {
    const names = ['Ana', 'Ben', 'Cat', 'Dan'], all = [];
    for (const name of names) { all.push(await open(name, 'FOURAA')); await inRoom(all[all.length - 1]); }
    const fifth = await open('Eve', 'FOURAA'); await fifth.wait("/full/i.test(document.getElementById('net-status').textContent)", 'a fifth player is told the room is full');
    ok(true, 'a fifth player is told the room is full'); await fifth.dispose();
    const [host, ben, cat, dan] = all;
    ok(await ben.evaluate("document.getElementById('room-rules').disabled") && !await host.evaluate("document.getElementById('room-rules').disabled"), 'only the host picks the game type');
    for (const page of all.slice(0, 3)) await ready(page);
    ok(await host.evaluate("document.getElementById('start').disabled"), 'no start while someone is not ready');
    await ready(dan); await host.wait("!document.getElementById('start').disabled", 'all four ready');

    await act(host, 'start'); await nap(350); let s = last(dan);
    ok(s.run && s.kind === 'team' && s.players.length === 4, 'team round with four players');
    ok(JSON.stringify(s.players.map((p) => [p.x, p.y])) === JSON.stringify(CORNERS), 'one corner each', JSON.stringify(s.players.map((p) => p.label)));
    ok(s.enemies.length === 4 && s.enemies.every((e) => CORNERS.every(([x, y]) => Math.abs(e.x - x) + Math.abs(e.y - y) >= 4)), 'four bots, none near a corner', JSON.stringify(s.enemies.map((e) => [e.x, e.y])));
    await shot(cat, 'four-team');
    for (let i = 0; i < 4; i += 1) {
      const before = last(dan).players.map((p) => `${p.x},${p.y}`);
      await key(all[i], INWARD[i], 'keyDown'); await nap(330); await key(all[i], INWARD[i], 'keyUp'); await nap(200);
      const after = last(dan).players, moved = after.map((p, n) => before[n] !== `${p.x},${p.y}`);
      ok(moved[i] && moved.filter(Boolean).length === 1, `${names[i]} moves P${i + 1} and nobody else`, JSON.stringify(moved));
    }

    // a battle to the end: three blow themselves up, one by one
    await act(host, 'pause'); await nap(200); await act(host, 'restart'); await nap(200); await act(host, 'pause'); await nap(200);
    ok(await host.evaluate("document.getElementById('room-rules').disabled"), 'the game type cannot change in a round');
    await host.evaluate("document.getElementById('restart').click()"); await nap(150);
    // the only way out of a live round is to finish it, so end this one with bombs too
    const blast = async (page) => { await key(page, 'Enter', 'keyDown'); await key(page, 'Enter', 'keyUp'); };
    for (const page of all) await blast(page);
    await host.wait("document.getElementById('st').textContent === 'Defeat'", 'the team round ends when all four are out', 9000);
    ok(true, 'the team round ends when all four are out', await text(cat));
    await rule(host, 'battle', false); await nap(300);
    ok(last(ben).kind === 'battle' && last(ben).enemies.length === 0 && await ben.evaluate("document.querySelector('[value=battle]').checked && document.getElementById('rules-note').textContent === 'The host picked battle.'"), 'battle without bots, shown to guests');
    await cat.evaluate("document.getElementById('player-name').value = 'Kit'; document.getElementById('save-name').click()"); await nap(300);
    for (const page of all) await page.evaluate('window.reports.length = 0');
    await act(host, 'start'); await nap(250); await shot(ben, 'four-battle');
    await blast(host); await blast(ben); await nap(700); await blast(cat);
    await dan.wait("document.getElementById('st').textContent === 'Victory'", 'Dan wins', 9000); await nap(300);
    ok(last(ben).players[2].label === 'Kit', 'a new name shows in the round'); ok(/You win/.test(await text(dan)) && /Dan wins/.test(await text(host)) && /Dan wins/.test(await text(ben)), 'everyone reads the right result', `${await text(host)} | ${await text(dan)}`);
    const reports = await Promise.all(all.map((page) => page.evaluate('window.reports')));
    ok(reports.every((r) => r.length === 1) && reports.map((r) => r[0].result).join() === 'loss,loss,loss,win' && reports.every((r) => r[0].score === 0 && r[0].extra.variant === 'battle' && r[0].extra.players === 4), 'one result each, one winner', JSON.stringify(reports.map((r) => r.map((x) => x.result))));
    ok(await host.evaluate("document.getElementById('lobby-list').innerText.includes('1 win')"), 'the win is counted in the room'); await shot(dan, 'four-won');

    // a draw: the last two go up together
    await act(host, 'restart'); await nap(250); for (const page of all) await blast(page);
    await host.wait("document.getElementById('st').textContent === 'Draw'", 'a draw', 9000); ok(true, 'all out together is a draw', await text(ben));

    // two leave: bots take the empty corners when the host wants them, and leaving mid-round puts you out
    await act(host, 'restart'); await nap(250); await dan.dispose(); await nap(500); s = last(ben);
    ok(s.run && !s.players[3].a && s.players[0].a, 'leaving mid-round takes that player out and the round goes on');
    const late = await open('Late', 'FOURAA'); await inRoom(late); await late.wait("/next one/.test(document.getElementById('lobby-state').textContent)", 'late joiner waits');
    ok(!last(late).players.some((p) => p.label === 'Late'), 'a late joiner watches and plays the next round');
    for (const page of [host, ben, cat]) await blast(page); await host.wait("document.getElementById('st').textContent !== 'Live'", 'round over', 9000);
    await late.dispose(); await cat.dispose(); await nap(400); await rule(host, 'battle', true); await nap(300); s = last(ben);
    ok(s.players.length === 2 && JSON.stringify(s.enemies.map((e) => [e.x, e.y])) === '[[11,1],[1,9]]', 'bots fill the two empty corners', JSON.stringify(s.enemies.map((e) => [e.x, e.y])));
    await act(host, 'start'); await nap(200); await blast(host); await blast(ben);
    await host.wait("/bots win/.test(document.getElementById('ov').textContent)", 'the bots can win', 9000); ok(true, 'the bots can win', await text(ben));

    await host.evaluate("document.getElementById('mode-single').click()"); await nap(200); await act(host, 'start'); await nap(200);
    ok(await host.evaluate("document.getElementById('mode').textContent === 'Single' && document.getElementById('en').textContent === '3' && document.getElementById('sc-label').textContent === 'Score'"), 'single player still has its three bots');
    ok(!all.some((page) => page.exceptions.length), 'no page errors', all.flatMap((page) => page.exceptions).join(' ').slice(0, 400));
  } finally { await browser.close(); await stack.close(); }
  console.log(failed ? `FAILED ${failed}` : 'PASS check-four-players'); process.exitCode = failed ? 1 : 0;
})().catch((error) => { console.error(error); process.exit(1); });

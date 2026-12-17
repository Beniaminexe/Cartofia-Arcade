// Run with Node 22+ and the existing Rummy dev stack. All data is synthetic.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { startBrowser, waitFor } = require('../../../arcade/rummy/dev/browser.cjs');

const root = resolve(__dirname, '../../..');
const python = process.env.RUMMY_PYTHON || [
  resolve(root, '../../.venv311/Scripts/python.exe'), resolve(root, '../.venv311/Scripts/python.exe'),
  resolve(root, '../.venv311/bin/python'),
].find(existsSync) || 'python3.11';
const shots = join(__dirname, 'shots');
const port = Number(process.env.ADMIN_ONLINE_PORT || 8831);
assert(Number.isInteger(port) && port >= 8831 && port <= 8839);
const origin = 'http://127.0.0.1:' + port;
const endpoint = origin + '/api/admin/online';

async function login(name) {
  const res = await fetch(origin + '/__dev/login/' + name, { redirect: 'manual' });
  assert.equal(res.status, 302);
  return res.headers.get('set-cookie').split(';')[0];
}

async function beat(visitor_id, page, cookie = '') {
  const res = await fetch(origin + '/api/heartbeat', { method: 'POST',
    headers: { 'Content-Type': 'application/json', cookie }, body: JSON.stringify({ visitor_id, page }) });
  assert.equal(res.status, 200);
}

async function setSession(page, cookie) {
  const [name, value] = cookie.split('=');
  await page.call('Network.setCookie', { url: origin, name, value, httpOnly: true, path: '/' });
}

function clean(page, expected) {
  // Chromium logs the deliberate HTTP denials as network diagnostics. Match only
  // those exact responses. All console.error/assert calls and exceptions fail.
  const errors = page.exceptions.filter(e => !(expected && e.startsWith('Failed to load resource:') &&
    e.includes('status of ' + expected + ' ') && e.endsWith(' ' + endpoint)));
  assert.deepEqual(errors, []);
  assert(!page.messages.some(m => m.type === 'error'), 'WebSocket error');
}

async function capture(page, name, expected) {
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    await page.resize(width, height, width === 390);
    await page.evaluate('document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.decode())))');
    await page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done(true))))');
    assert(await page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Horizontal overflow');
    const png = Buffer.from(await page.screenshot(), 'base64');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
    clean(page, expected);
    const filename = name + '-' + width + 'x' + height + '.png';
    writeFileSync(join(shots, filename), png);
    console.log('PASS ' + filename);
  }
}

async function check(browser, data) {
  const admin = await login('Stefan');
  const member = await login('Mira');
  // Only this fresh, disposable dev DB gets an admin. The login route stays unchanged.
  execFileSync(python, ['-c', [
    'import sqlite3, sys, json',
    'with sqlite3.connect(sys.argv[1]) as db:',
    '    cur = db.execute("UPDATE sessions SET groups_json=? WHERE preferred_username=?",',
    '                     (json.dumps(["member", "cartofia_site_admin"]), "stefan"))',
    '    assert cur.rowcount == 1',
  ].join('\n'), join(data, 'profiles.db')], { windowsHide: true });

  const player = await browser.newPage();
  await player.resize(1440, 900);
  await setSession(player, member);
  await player.call('Page.addScriptToEvaluateOnNewDocument', { source: "localStorage.setItem('rummy-tips','seen')" });
  await player.navigate(origin + '/arcade/rummy/');
  await waitFor(() => player.messages.find(m => m.type === 'welcome'), 'Rummy welcome');
  await player.click('#practice');
  const start = await waitFor(() => player.messages.find(m => m.type === 'match_start'), 'practice match');
  assert.equal(start.seats[1].kind, 'bot');
  clean(player);

  await beat('guest-a', '/arcade/chess/');
  await beat('guest-b', '/minecraft/');
  const other = await login('Andrei');
  await beat('andrei', '/forum/', other);
  await beat('andrei', '/arcade/ludo/', other);
  await beat('owner', '/admin/online/', admin);
  const page = await browser.newPage();
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await setSession(page, admin);
  await page.navigate(origin + '/admin/online/');
  await page.wait('document.querySelector("#dashboard:not([hidden]) .room .playing")');
  assert.deepEqual(await page.evaluate('[total, signed_in, guests].map(el => el.textContent)'), ['5', '3', '2']);
  assert.equal(await page.evaluate('document.querySelectorAll("#people tr").length'), 5);
  assert(await page.evaluate('document.querySelector(\'a[href="/u/andrei"]\').closest("tr").innerText.includes("Forum")'));
  assert(await page.evaluate('document.querySelector(".room").innerText.includes("Mira")'));
  assert.equal(await page.evaluate('document.querySelector(".room small").textContent'), 'Bot');
  await capture(page, 'admin');

  // Change the dev profile between polls. Markup must appear literally.
  execFileSync(python, ['-c', [
    'import sqlite3, sys',
    'with sqlite3.connect(sys.argv[1]) as db:',
    '    db.execute("UPDATE profiles SET display_name=? WHERE username_slug=?", ("<b>Andrei</b>", "andrei"))',
  ].join('\n'), join(data, 'profiles.db')], { windowsHide: true });
  await page.wait('document.querySelector(\'a[href="/u/andrei"]\').textContent === "<b>Andrei</b>"',
    'visible auto-refresh and text-only names', 12500);
  assert.equal(await page.evaluate('document.querySelectorAll("#people b").length'), 0);

  // Exercise the hidden state without relying on a headless window manager.
  const polls = () => page.evaluate('performance.getEntriesByName("' + endpoint + '").length');
  await page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});" +
    "document.dispatchEvent(new Event('visibilitychange'))");
  const paused = await polls();
  await delay(10500);
  assert.equal(await polls(), paused);
  assert(await page.evaluate('dashboard.hidden && !people.childElementCount'));
  await page.evaluate("delete document.hidden; document.dispatchEvent(new Event('visibilitychange'))");
  await page.wait('!dashboard.hidden && people.childElementCount === 5');
  clean(page);
  clean(player);
  console.log('PASS visible polling, hidden pause, resume and live practice');

  // Revoke access in the same document to catch stale admin rows.
  await setSession(page, member);
  await page.click('#refresh');
  await page.wait('document.getElementById("main").innerText.trim() === "Admins only."');
  assert(await page.evaluate('!people.childElementCount && !games.childElementCount'));
  assert.equal((await fetch(endpoint, { headers: { cookie: member } })).status, 403);
  await capture(page, 'non-admin-403', 403);
  await page.dispose();

  const anon = await browser.newPage();
  await anon.navigate(origin + '/admin/online/');
  await anon.wait('document.querySelector(\'#message a[href="/account/#login"]\')?.textContent === "Sign in"');
  assert.equal((await fetch(endpoint)).status, 401);
  await capture(anon, 'signed-out-401', 401);
  clean(player);
}

async function main() {
  mkdirSync(shots, { recursive: true });
  const data = mkdtempSync(join(__dirname, '.devdata-'));
  const child = spawn(python, [join(root, 'arcade/rummy/dev/serve.py'), '--port', String(port)], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUTF8: '1', RUMMY_DEV_DATA_DIR: data, ADMIN_GROUPS: 'cartofia_site_admin' }
  });
  const closed = new Promise(done => child.once('close', done));
  let output = '', failure, browser;
  child.once('error', err => { failure = err; });
  for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => { output += chunk; });
  try {
    await waitFor(() => {
      if (failure) throw failure;
      if (child.exitCode !== null) throw new Error(output);
      return output.includes('Spud Rummy dev stack: ' + origin);
    }, 'local dev stack', 15000);
    browser = await startBrowser();
    await check(browser, data);
    console.log('PASS no unexpected browser errors');
  } finally {
    child.kill();
    await closed;
    rmSync(data, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
    await browser?.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

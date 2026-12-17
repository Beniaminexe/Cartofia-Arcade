// The site menu's Admin item: admins see it and reach /admin/online/ with a
// pointer tap from the phone menu; members and guests never get the element.
// Run with Node 22+ and the existing Rummy dev stack. All data is synthetic.
const assert = require('node:assert/strict');
const { spawn, execFileSync } = require('node:child_process');
const { mkdirSync, mkdtempSync, rmSync, existsSync, writeFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const { startBrowser, waitFor } = require('../../../arcade/rummy/dev/browser.cjs');

const root = resolve(__dirname, '../../..');
const python = process.env.RUMMY_PYTHON || [
  resolve(root, '../../.venv311/Scripts/python.exe'), resolve(root, '../.venv311/Scripts/python.exe'),
  resolve(root, '../.venv311/bin/python'),
].find(existsSync) || 'python3.11';
const port = Number(process.env.ADMIN_MENU_PORT || 8832);
assert(Number.isInteger(port) && port >= 8831 && port <= 8839);
const origin = 'http://127.0.0.1:' + port;
const PAGES = ['/', '/arcade/', '/account/', '/arcade/rummy/', '/admin/online/'];
const SIZES = [[390, 844], [1440, 900]];
const shots = join(__dirname, 'shots');

// Records every admin link that ever enters the DOM, from the first byte.
const RECORDER = `window.__adminSeen = [];
new MutationObserver(records => {
  for (const r of records) for (const node of r.addedNodes) {
    if (node.nodeType !== 1) continue;
    for (const el of [node, ...node.querySelectorAll('*')]) {
      if (el.matches('a[href^="/admin"], .nav-admin') ||
          (el.tagName === 'A' && el.textContent.trim() === 'Admin')) window.__adminSeen.push(el.outerHTML.slice(0, 120));
    }
  }
}).observe(document, { childList: true, subtree: true });
localStorage.setItem('rummy-tips', 'seen');`;

async function login(name) {
  const res = await fetch(origin + '/__dev/login/' + name, { redirect: 'manual' });
  assert.equal(res.status, 302);
  return res.headers.get('set-cookie').split(';')[0];
}

async function setSession(page, cookie) {
  const [name, value] = cookie.split('=');
  await page.call('Network.setCookie', { url: origin, name, value, httpOnly: true, path: '/' });
}

// Only site.js errors fail; dev-only pages may log failed network loads.
function clean(page, where) {
  const errors = page.exceptions.filter(e => !e.startsWith('Failed to load resource:'));
  assert.deepEqual(errors, [], where + ' page errors');
  page.exceptions.length = 0;
}

async function open(page, path, [width, height]) {
  await page.resize(width, height, width < 800);
  await page.navigate(origin + path);
  await page.wait('document.readyState === "complete" && !!document.querySelector(".nav-links")', path + ' loaded', 15000);
  // The account dropdown is rendered from the same session bundle as the Admin item.
  await page.wait('performance.getEntriesByType("resource").some(e => e.name.endsWith("/api/auth/me") && e.responseEnd > 0)',
    path + ' session answered', 10000);
  await page.evaluate('new Promise(done => setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => done(true))), 400))');
}

async function asAdmin(browser, cookie) {
  const page = await browser.newPage();
  await page.call('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
  await setSession(page, cookie);
  for (const size of SIZES) {
    for (const path of PAGES) {
      await open(page, path, size);
      const where = path + ' ' + size.join('x');
      await page.wait('document.querySelectorAll(".nav-admin").length === 1', where + ' one Admin item', 8000);
      const info = await page.evaluate(`(() => {
        const a = document.querySelector('.nav-admin'), links = a.parentElement;
        return { href: a.getAttribute('href'), text: a.textContent, last: links.lastElementChild === a,
          afterAccount: !links.querySelector('.site-menu-account') || a.previousElementSibling?.matches('.site-menu-account'),
          current: a.getAttribute('aria-current'), visible: !!a.getClientRects().length };
      })()`);
      assert.equal(info.href, '/admin/online/', where);
      assert.equal(info.text, 'Admin', where);
      assert(info.last && info.afterAccount, where + ' Admin is last, after Account');
      assert.equal(info.current, path === '/admin/online/' ? 'page' : null, where + ' active only on the admin page');
      // The recorder that proves members and guests never get the item does see it here.
      assert(await page.evaluate('window.__adminSeen.some(html => html.includes("nav-admin"))'), where + ' recorder saw the item');
      const shot = path === '/arcade/' ? 'admin-' + (size[0] > 800 ? 'nav' : 'menu') + '-' + size.join('x') + '.png' : null;
      if (shot && size[0] > 800) writeFileSync(join(shots, shot), Buffer.from(await page.screenshot(), 'base64'));
      if (size[0] > 800) {
        assert(info.visible, where + ' Admin shows in the desktop top nav');
        if (path !== '/admin/online/') {
          await page.click('.nav-admin');
          await page.wait('location.pathname === "/admin/online/" && !!document.querySelector("#dashboard:not([hidden])")',
            where + ' desktop click reaches the dashboard', 10000);
        }
      } else {
        await page.click('.nav-menu-btn');
        await page.wait('document.querySelector(".site-menu")?.open', where + ' phone menu open');
        if (shot) writeFileSync(join(shots, shot), Buffer.from(await page.screenshot(), 'base64'));
        if (path === '/admin/online/') {
          assert.equal(await page.evaluate('document.querySelector(".site-menu-current").textContent'), 'Admin');
          await page.click('.site-menu-close');
        } else {
          await page.click('.site-menu .nav-admin');
          await page.wait('location.pathname === "/admin/online/" && !!document.querySelector("#dashboard:not([hidden])")',
            where + ' phone menu tap reaches the dashboard', 10000);
        }
      }
      clean(page, where);
    }
  }
  console.log('PASS admin: Admin item last, after Account, on ' + PAGES.length + ' pages at 390x844 and 1440x900; ' +
    'pointer taps from the phone menu and the top nav reach the dashboard; active only on /admin/online/');

  // Sign-out takes it away before the redirect.
  await open(page, '/arcade/', [1440, 900]);
  await page.wait('!!document.querySelector(".nav-admin")');
  assert.equal(await page.evaluate('document.querySelector("[data-logout]").dispatchEvent(new MouseEvent("click", { bubbles: true })), ' +
    'document.querySelectorAll(".nav-admin").length'), 0, 'sign-out removes the item');
  console.log('PASS sign-out removes the Admin item');
  await page.dispose();
}

async function withoutAdmin(browser, label, cookie) {
  const page = await browser.newPage();
  await page.call('Page.addScriptToEvaluateOnNewDocument', { source: RECORDER });
  if (cookie) await setSession(page, cookie);
  for (const size of SIZES) {
    for (const path of PAGES) {
      await open(page, path, size);
      const where = label + ' ' + path + ' ' + size.join('x');
      if (cookie) await page.wait('!!document.querySelector("[data-logout]")', where + ' signed in', 8000);
      if (size[0] < 800) {
        await page.click('.nav-menu-btn');
        await page.wait('document.querySelector(".site-menu")?.open', where + ' phone menu open');
      }
      const seen = await page.evaluate('window.__adminSeen.concat([...document.querySelectorAll("a[href^=\\"/admin\\"], .nav-admin")].map(a => a.outerHTML))');
      assert.deepEqual(seen, [], where + ' no admin link ever in the DOM');
      clean(page, where);
    }
  }
  console.log('PASS ' + label + ': no admin link ever entered the DOM on ' + PAGES.length + ' pages at both sizes, phone menu open');
  await page.dispose();
}

async function main() {
  mkdirSync(shots, { recursive: true });
  const data = mkdtempSync(join(__dirname, '.devdata-'));
  const child = spawn(python, [join(root, 'arcade/rummy/dev/serve.py'), '--port', String(port)], {
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PYTHONUTF8: '1', RUMMY_DEV_DATA_DIR: data, ADMIN_GROUPS: 'authentik Admins' }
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
    const admin = await login('Stefan');
    const member = await login('Mira');
    // Only this fresh, disposable dev DB gets an admin. The login route stays unchanged.
    execFileSync(python, ['-c', [
      'import sqlite3, sys, json',
      'with sqlite3.connect(sys.argv[1]) as db:',
      '    cur = db.execute("UPDATE sessions SET groups_json=? WHERE preferred_username=?",',
      '                     (json.dumps(["member", "authentik Admins"]), "stefan"))',
      '    assert cur.rowcount == 1',
    ].join('\n'), join(data, 'profiles.db')], { windowsHide: true });
    browser = await startBrowser();
    await withoutAdmin(browser, 'guest', null);
    await withoutAdmin(browser, 'member', member);
    await asAdmin(browser, admin);
    console.log('PASS check-admin-menu');
  } finally {
    child.kill();
    await closed;
    rmSync(data, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
    await browser?.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

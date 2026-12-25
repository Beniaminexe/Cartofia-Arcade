// The small pages: not found, offline, privacy, terms and the Minecraft console. SHOTS=/some/folder saves pictures.
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {resolve} = require('node:path');
const {createHash} = require('node:crypto');
const {fixture, account, delay} = require('./browser.cjs');
const shots = process.env.SHOTS, root = resolve(__dirname, '..');
const SIZES = [[360, 640], [390, 844], [768, 1024], [1280, 800], [844, 390]];
/* What must hold on every screen. */
function inspect() {
  const bad = [], w = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > w + 1) bad.push('sideways ' + document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll('main a, main button')) {
    const r = e.getBoundingClientRect(), text = e.closest('p, li, td');
    if (e.getClientRects().length && !text && (r.height < 43.5 || r.width < 43.5)) bad.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${e.textContent.trim()}`);
  }
  if (document.querySelectorAll('h1').length !== 1 || !document.querySelector('main h1')) bad.push('h1');
  if (!document.body.matches('.lg-body') && /\btofi\b|archive/i.test(document.querySelector('main').innerText + document.title)) bad.push('words');
  return bad;
}
async function look(ctx, path, what) {
  let bytes = 0;
  for (const [i, [w, h]] of SIZES.entries()) {
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    if (!i) { const c = await ctx.newCDPSession(page); await c.send('Network.enable'); c.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; }); }
    await page.setViewportSize({width: w, height: h});
    await page.goto(path);
    await delay(500);
    assert.deepEqual(await page.evaluate(inspect), [], `${path} ${w}`);
    assert.deepEqual(errors, [], `${path} ${w}`);
    if (shots) await page.screenshot({path: `${shots}/${what}-${w}.png`});
    await page.close();
  }
  console.log(path, `ok, first load ${Math.round(bytes / 1024)} KB`);
}
fixture(async (ctx, state) => {
  for (const user of [null, {...account, can_view_archive: false}]) {
    state.user = user;
    await look(ctx, '/404.html', user ? 'notfound-member' : 'notfound');
  }
  const page = await ctx.newPage();
  await page.goto('/404.html');
  assert.deepEqual(await page.$$eval('main nav a', l => l.map(a => a.getAttribute('href'))), ['/', '/arcade/', '/minecraft/', '/forum/']);

  // Offline: one file, nothing asked for, even without any network.
  await look(ctx, '/offline.html', 'offline');
  const html = readFileSync(resolve(root, 'offline.html'), 'utf8');
  assert.ok(html.length < 12000, 'small');
  assert.deepEqual([...html.matchAll(/(?:src|url|import)\s*[=(]\s*["']?(?!#)[^)"']+/g)].map(m => m[0]), [], 'nothing from outside');
  const asked = [];
  page.on('request', r => asked.push(new URL(r.url()).pathname));
  await page.route('**/*', r => new URL(r.request().url()).pathname === '/forum/' ? r.fulfill({contentType: 'text/html', body: html}) : r.abort());
  await page.goto('/forum/');
  assert.equal(await page.locator('h1').innerText(), 'You\'re offline');
  assert.ok(await page.locator('main button').isVisible());
  assert.deepEqual(asked.filter(p => !/^\/(forum\/|manifest|assets\/icons|favicon)/.test(p)), []);
  // The button and the network coming back both load the page that was wanted.
  await page.unrouteAll();
  await page.locator('main button').click();
  await page.waitForSelector('#forum');
  await page.route('**/forum/', r => r.fulfill({contentType: 'text/html', body: html}));
  await page.goto('/forum/');
  await page.unrouteAll();
  await page.evaluate(() => dispatchEvent(new Event('online')));
  await page.waitForSelector('#forum');
  await page.close();

  // Privacy and terms: the legal words are the ones of October 2026, with admin@cartofia.com since 24 December and forum pictures and votes since that evening, questions in the bar since 25 December. Change these only together with the text itself.
  const LEGAL = {privacy: 'f039634d2e47a79c', terms: '60c0849f1811dcbd'};
  for (const [name, sum] of Object.entries(LEGAL)) {
    const html = readFileSync(resolve(root, name, 'index.html'), 'utf8');
    const words = html.match(/<article[\s\S]*?<\/article>/)[0].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    assert.equal(createHash('sha256').update(words).digest('hex').slice(0, 16), sum, name + ': the text is unchanged');
    await look(ctx, `/${name}/`, name);
    const page = await ctx.newPage();
    await page.goto(`/${name}/`);
    const ids = await page.$$eval('.lg-toc a', l => l.map(a => a.getAttribute('href').slice(1)));
    assert.equal(ids.length, 8);
    for (const id of ids) {
      await page.goto(`/${name}/#${id}`);
      await delay(700);
      const [top, bottom] = await page.evaluate(i => { const r = document.getElementById(i).querySelector('h2').getBoundingClientRect(); return [r.top, innerHeight - r.bottom]; }, id);
      assert.ok(top >= 56 && bottom > 60, `${name}#${id} is on the screen, ${top} ${bottom}`);
    }
    await page.close();
  }

  // The owner's console: who may, one history for each world, answers as text, every way it can fail.
  const EVIL = '<img src=x onerror=window.hacked=1>', sent = [];
  let get = [200, {worlds: ['main', 'public']}], post;
  state.user = account;
  state.api = {'/api/minecraft/console': (method, body) => { if (method === 'GET') return get; sent.push(JSON.parse(body)); return post; }};
  const c = await ctx.newPage(), said = t => c.waitForFunction(x => document.querySelector('#output').innerText.includes(x), t), status = t => c.waitForFunction(x => document.querySelector('#status').textContent === x, t);
  await c.goto('/minecraft/console/');
  await c.waitForSelector('#command');
  assert.match(await c.locator('#output').innerText(), /What Main answers/);
  const run = async (text, answer) => { post = answer; await c.fill('#command', text); await c.keyboard.press('Enter'); };
  await run('list', [200, {output: 'There are 2 players: ' + EVIL}]);
  await said(EVIL);
  assert.equal(await c.inputValue('#command'), '');
  assert.equal(await c.evaluate(() => document.activeElement.id), 'command');
  await c.locator('.w', {hasText: 'Public'}).click();
  assert.match(await c.locator('#output').innerText(), /What Public answers/);
  await run('say hi', [502, {error: 'World console unavailable.'}]);
  await said('World console unavailable.');
  assert.equal(await c.inputValue('#command'), 'say hi', 'kept, to try again');
  await run('save-all', [200, {output: ''}]);
  await said('Command completed without output.');
  await c.route('**/api/minecraft/console', r => r.abort());
  await run('stop', null);
  await said('Connection lost. Check the world before retrying.');
  await c.unrouteAll();
  await c.locator('.w', {hasText: 'Main'}).click();
  assert.match(await c.locator('#output').innerText(), /^> list/);
  assert.deepEqual(sent, [{world: 'main', command: 'list'}, {world: 'public', command: 'say hi'}, {world: 'public', command: 'save-all'}]);
  assert.equal(await c.evaluate(() => window.hacked), undefined);
  if (shots) { await c.setViewportSize({width: 390, height: 844}); await c.screenshot({path: `${shots}/console-used-390.png`}); }
  await run('list', [403, {}]);
  await status('This account does not have console access.');
  assert.equal(await c.locator('#console').isVisible(), false);
  get = [401, {}];
  await c.reload();
  await status('Sign in to use the console.');
  assert.ok(await c.locator('#signin').isVisible());
  get = [503, {}];
  await c.reload();
  await status('The console isn’t answering. Try again in a minute.');
  get = [200, {worlds: ['main', 'public']}];
  await c.click('#again');
  await c.waitForSelector('#command');
  await c.close();
  await look(ctx, '/minecraft/console/', 'console');
  console.log('small pages: ok');
}).catch(e => { console.error(e); process.exit(1); });

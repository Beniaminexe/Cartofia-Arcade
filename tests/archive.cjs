// /archive/: nothing for strangers, every function for members, against made-up answers.
// SHOTS=/some/folder saves pictures. LIVE=http://address runs the last part against a real test server too.
const assert = require('node:assert/strict');
const {fixture, account, delay} = require('./browser.cjs');
const shots = process.env.SHOTS;
const ago = d => new Date(Date.now() - d * 864e5).toISOString();
const EVIL = '"><img src=x onerror=window.hacked=1>\'`<script>window.hacked=1</script>.txt';
const FILES = () => [
  {id: 9, name: 'holiday 2026.zip', size_bytes: 48211000, uploaded_by: 'mara', uploaded_at: ago(0)}, {id: 8, name: 'board.pdf', size_bytes: 2310000, uploaded_by: 'ben', uploaded_at: ago(1)},
  {id: 7, name: EVIL, size_bytes: 812, uploaded_by: EVIL, uploaded_at: ago(5)}, {id: 6, name: 'W'.repeat(180) + '.superlongtype', size_bytes: 0, uploaded_by: 'W'.repeat(90), uploaded_at: ago(9)},
  {id: 5, name: 'README', size_bytes: 1536, uploaded_by: 'ben', uploaded_at: ago(400)}, {id: 4, name: '.hidden', size_bytes: null, uploaded_by: null, uploaded_at: 'nonsense'},
  {id: 3, name: 'another.zip', size_bytes: 5e9, uploaded_by: 'dan', uploaded_at: ago(500)},
];
function inspect() {
  const bad = [], w = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > w + 1) bad.push('sideways ' + document.documentElement.scrollWidth);
  for (const e of document.querySelectorAll('#main a, #main button, #main select, #main input:not([type=file]), #main .pick')) {
    if (!e.getClientRects().length) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) bad.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${e.className}`);
    if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.[0]?.textContent.trim())) bad.push('no name ' + e.outerHTML.slice(0, 80));
  }
  if (document.querySelectorAll('h1').length !== 1) bad.push('h1');
  if (/[–—]| - |\btofi\b/i.test(document.querySelector('#main').innerText)) bad.push('words');
  return bad;
}
fixture(async (ctx, state) => {
  let n = 0;
  const calls = [];
  const world = (user, extra = {}) => { state.down = false; state.slow = 0; state.user = user && {...account, ...user}; state.api = {'/api/archive/files': {files: FILES()}, ...extra}; calls.length = 0; };
  const open = async (path = '/archive/', {w = 390, h = 844, quiet} = {}) => {
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !quiet) page.errors.push(m.text()); });
    page.on('request', r => calls.push(new URL(r.url()).pathname));
    await page.setViewportSize({width: w, height: h});
    await page.goto(path);
    return page;
  };
  const ok = async (page, what) => {
    await delay(200);
    assert.deepEqual(await page.evaluate(inspect), [], what);
    assert.deepEqual(page.errors, [], what);
    assert.equal(await page.evaluate(() => window.hacked), undefined, what);
    if (shots) await page.screenshot({path: `${shots}/archive-${String(++n).padStart(2, '0')}-${what.replace(/\W+/g, '-')}.png`});
  };
  const VIEW = {can_view_archive: true, can_upload_archive: false}, ADD = {can_view_archive: true, can_upload_archive: true};
  const names = page => page.$$eval('.dr .lab b', l => l.map(e => e.textContent));

  // Strangers, members without a key, and everyone while the server is away: the ordinary "not found" page. Nothing says what is here.
  for (const who of ['guest', 'member', 'down']) {
    world(who === 'guest' ? null : {can_view_archive: who === 'down'});
    state.down = who === 'down';
    state.wait = 700;
    const page = await open('/archive/', {quiet: true});
    assert.ok(!/archive/i.test(await page.evaluate(() => document.title + document.body.innerText + document.documentElement.outerHTML.replace(/<script[^>]*>[\s\S]*?<\/script>/g, ''))), who + ': before the answer');
    if (shots && who === 'guest') await page.screenshot({path: shots + '/archive-00-before-the-answer.png'});
    await page.waitForURL('**/404.html');
    await page.waitForSelector('main h1');
    assert.ok(!/archive/i.test(await page.content()), who + ': after');
    assert.deepEqual(calls.filter(c => /archive\/files|members\/|members\.js/.test(c) && !/door\.js/.test(c)), [], who + ': nothing of it was fetched');
    await page.close();
  }
  state.wait = 80;

  // With a key: every width, list and grid.
  for (const [w, h] of [[360, 780], [390, 844], [768, 1024], [1280, 900], [844, 390]]) for (const add of [false, true]) {
    world(add ? ADD : VIEW);
    const page = await open('/archive/', {w, h});
    await page.waitForSelector('.dr .get');
    assert.equal(await page.locator('.crate').count(), add ? 1 : 0);
    await ok(page, `${add ? 'adds' : 'looks'} ${w}`);
    await page.click('[data-view=grid]');
    await ok(page, `${add ? 'adds' : 'looks'} ${w} grid`);
    await page.click('[data-view=list]');
    await page.close();
  }
  world(ADD);
  await (async () => {
    const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
    let bytes = 0;
    await cdp.send('Network.enable');
    cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
    await page.goto('/archive/');
    await page.waitForSelector('.dr .get');
    await delay(1000);
    console.log(`first load on a phone: ${Math.round(bytes / 1024)} KB`);
    assert.ok(bytes < 400 * 1024);
    await page.close();
  })();
  // The counts, the latest, searching, kinds, order, and the view kept for next time.
  world(VIEW);
  let page = await open();
  await page.waitForSelector('.dr .get');
  assert.match(await page.locator('.lead').innerText(), /^7 files, 4\.7 GB\./);
  assert.equal(await page.locator('.last li').count(), 6);
  assert.equal((await names(page))[2], EVIL, 'a hostile name is only text');
  await page.fill('#room-q', 'BEN');
  assert.deepEqual(await names(page), ['board.pdf', 'README']);
  assert.equal(await page.locator('.count').innerText(), '2 of 7');
  await page.fill('#room-q', 'zzzz');
  assert.match(await page.locator('.none').innerText(), /Nothing like that/);
  await page.click('.none button');
  assert.equal((await names(page)).length, 7);
  assert.deepEqual(await page.$$eval('#room-type option', l => l.map(o => o.value)), ['all', 'pdf', 'superlongtype', 'txt', 'zip']);
  await page.selectOption('#room-type', 'zip');
  assert.deepEqual(await names(page), ['holiday 2026.zip', 'another.zip']);
  await page.selectOption('#room-sort', 'big');
  assert.deepEqual(await names(page), ['another.zip', 'holiday 2026.zip']);
  await page.selectOption('#room-type', 'all');
  await page.selectOption('#room-sort', 'name');
  assert.deepEqual((await names(page)).filter(x => /^[a-z]/.test(x)), ['another.zip', 'board.pdf', 'holiday 2026.zip']);
  await page.selectOption('#room-sort', 'old');
  assert.equal((await names(page)).at(-1), 'holiday 2026.zip');
  await page.click('[data-view=grid]');
  await page.reload();
  await page.waitForSelector('.wall.grid .dr .get');
  await page.click('[data-view=list]');
  await page.close();

  // Taking a file out: the name, a file that is gone, a server that fails, the key taken away.
  world(VIEW, {'/api/archive/download/9': () => [200, {hello: 1}], '/api/archive/download/8': () => [404, {error: 'File not found.'}], '/api/archive/download/5': () => [500, {error: 'Invalid stored file path.'}], '/api/archive/download/3': () => [401, {}]});
  page = await open('/archive/', {quiet: true});
  await page.waitForSelector('.dr .get');
  const [got] = await Promise.all([page.waitForEvent('download'), page.click('[data-id="9"] .get')]);
  assert.equal(got.suggestedFilename(), 'holiday 2026.zip');
  await page.click('[data-id="8"] .get');
  await page.waitForFunction(() => /board\.pdf isn’t here any more/.test(document.querySelector('.toast.bad.on')?.textContent));
  await page.click('[data-id="5"] .get');
  await page.waitForFunction(() => /Invalid stored/.test(document.querySelector('.toast.bad.on')?.textContent));
  await page.click('[data-id="3"] .get');
  await page.waitForURL('**/404.html');
  await page.close();

  // Putting one in: chosen, sent, shown on top. Then every way it can fail.
  let answer;
  const files = FILES();
  world(ADD, {'/api/archive/files': () => [200, {files}], '/api/archive/upload': (method, body) => { calls.push('sent ' + (body.toString('latin1').match(/filename="([^"]*)"/) || [])[1]); return answer(); }});
  page = await open('/archive/', {quiet: true});
  await page.waitForSelector('.dr .get');
  assert.equal(await page.locator('.send').isVisible(), false);
  const file = (name, size = 2048) => page.setInputFiles('#room-file', {name, mimeType: 'text/plain', buffer: Buffer.alloc(size, 65)});
  await file('new song.mp3');
  assert.match(await page.locator('.pick').innerText(), /new song\.mp3\s+2\.0 KB/);
  await ok(page, 'chosen');
  answer = () => { files.unshift({id: 10, name: 'new_song.mp3', size_bytes: 2048, uploaded_by: 'example', uploaded_at: ago(0)}); return [201, {id: 10, name: 'new_song.mp3', size_bytes: 2048}]; };
  await page.click('.send');
  await page.waitForSelector('.dr.fresh');
  assert.ok(calls.includes('sent new song.mp3'));
  assert.equal(await page.locator('.note').innerText(), 'new_song.mp3 is in.');
  assert.equal((await names(page))[0], 'new_song.mp3');
  assert.match(await page.locator('.lead').innerText(), /^8 files/);
  assert.equal(await page.locator('.send').isVisible(), false);
  await ok(page, 'added');
  for (const [status, error, text] of [[413, 'File is too large. Max size is 50MB.', 'File is too large. Max size is 50MB.'], [403, 'Upload permission required', 'Upload permission required'], [500, null, 'The server couldn’t do that (500). Try again in a minute.'], [413, null, 'That file is too big for the server.']]) {
    answer = () => [status, error ? {error} : null];
    await file(EVIL);
    await page.click('.send');
    await page.waitForFunction(t => document.querySelector('.note').textContent === t, text);
    assert.ok(await page.locator('.send').isEnabled(), 'the file stays chosen, to try again');
  }
  await ok(page, 'refused');
  await page.route('**/api/archive/upload', r => r.abort());
  await page.click('.send');
  await page.waitForFunction(() => /connection dropped/.test(document.querySelector('.note').textContent));
  // While it goes up: how far, and a way to stop.
  await page.unrouteAll();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.emulateNetworkConditions', {offline: false, latency: 20, downloadThroughput: 1e6, uploadThroughput: 4e5});
  answer = () => [201, {id: 11, name: 'x'}];
  await file('big.bin', 3e6);
  await page.click('.send');
  await page.waitForFunction(() => /^\d+%, .+ of 2\.9 MB$/.test(document.querySelector('.pct').textContent) && +document.querySelector('.bar').getAttribute('aria-valuenow') > 5);
  await ok(page, 'on its way');
  await page.click('.stop');
  await page.waitForFunction(() => /^Stopped/.test(document.querySelector('.note').textContent));
  assert.equal(await page.locator('.bar').isVisible(), false);
  // Dropped on the crate.
  await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File(['a'], 'dropped.txt')); d.items.add(new File(['b'], 'second.txt')); document.querySelector('.crate').dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: d})); });
  assert.match(await page.locator('.pick').innerText(), /dropped\.txt/);
  assert.match(await page.locator('.note').innerText(), /One at a time/);
  await page.close();

  // Empty, broken, and the key taken away.
  world(ADD, {'/api/archive/files': {files: []}});
  page = await open();
  await page.waitForSelector('.none');
  assert.match(await page.locator('.none').innerText(), /Every drawer is empty\s+Put the first file in\./);
  await ok(page, 'empty');
  await page.close();
  let broken = true;
  world(VIEW, {'/api/archive/files': () => broken ? [500, {error: 'Disk trouble.'}] : [200, {files: FILES()}]});
  page = await open('/archive/', {quiet: true});
  await page.waitForSelector('.none');
  assert.match(await page.locator('.none').innerText(), /stuck\s+Disk trouble\./);
  await ok(page, 'broken');
  broken = false;
  await page.click('.none button');
  await page.waitForSelector('.dr .get');
  await page.close();
  world(VIEW, {'/api/archive/files': () => [403, {error: 'Insufficient group membership'}]});
  page = await open('/archive/', {quiet: true});
  await page.waitForURL('**/404.html');
  await page.close();
  // Many files: a part at a time.
  world(VIEW, {'/api/archive/files': {files: Array.from({length: 400}, (_, i) => ({id: i, name: `f${i}.txt`, size_bytes: i, uploaded_by: 'ben', uploaded_at: ago(i)}))}});
  page = await open();
  await page.waitForSelector('.dr .get');
  assert.equal(await page.locator('.dr').count(), 150);
  await page.click('.more');
  assert.equal(await page.locator('.dr').count(), 300);
  await page.click('.more');
  assert.equal(await page.locator('.dr').count(), 400);
  assert.equal(await page.locator('.more').isVisible(), false);
  await page.close();
  console.log('archive: ok');
}).then(async () => {
  if (!process.env.LIVE) return;
  const {chromium} = require('playwright'), browser = await chromium.launch(), base = process.env.LIVE;
  const page = await (await browser.newContext({viewport: {width: 390, height: 844}, acceptDownloads: true})).newPage();
  await page.goto(base + '/__dev/login/boss?g=member,archive_view,archive_upload');
  await page.goto(base + '/archive/');
  await page.waitForSelector('#room-file', {state: 'attached'});
  const body = Buffer.from('hello ' + Date.now());
  await page.setInputFiles('#room-file', {name: 'my <b>notes</b> é.txt', mimeType: 'text/plain', buffer: body});
  await page.click('.send');
  await page.waitForSelector('.dr.fresh');
  const [got] = await Promise.all([page.waitForEvent('download'), page.click('.dr.fresh .get')]);
  assert.deepEqual(require('node:fs').readFileSync(await got.path()), body, 'the same bytes come back');
  console.log('real server: kept as', got.suggestedFilename());
  await page.setInputFiles('#room-file', {name: 'big.bin', mimeType: 'application/octet-stream', buffer: Buffer.alloc(49 * 1024 * 1024)});
  await page.evaluate(() => { const d = new DataTransfer(); d.items.add(new File([new Uint8Array(51 * 1024 * 1024)], 'toobig.bin')); document.querySelector('.crate').dispatchEvent(new DragEvent('drop', {bubbles: true, cancelable: true, dataTransfer: d})); });
  await page.click('.send');
  await page.waitForFunction(() => /too large|too big/i.test(document.querySelector('.note').textContent));
  console.log('real server, 51 MB:', await page.locator('.note').innerText());
  await page.goto(base + '/__dev/login/anna?g=member');
  await page.goto(base + '/archive/');
  await page.waitForURL('**/404.html');
  await browser.close();
  console.log('real server: ok');
}).catch(e => { console.error(e); process.exit(1); });

// The trophy hall, /achievements/: every kind of visitor, every state, old links, against made-up answers.
// SHOTS=/some/folder saves pictures. LIVE=http://address also compares the page's own list with a real server's.
const assert = require('node:assert/strict');
const {readFileSync, readdirSync} = require('node:fs');
const {resolve} = require('node:path');
const {fixture, account, delay} = require('./browser.cjs');
const root = resolve(__dirname, '..'), shots = process.env.SHOTS;
const LIST = eval(readFileSync(resolve(root, 'assets/achievements/list.js'), 'utf8').replace(/^[\s\S]*?export default/, '(').replace(/;\s*$/, ')'));
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const EVIL = '"><img src=x onerror=window.hacked=1>\'`<script>window.hacked=1</script>';
const WON = {ludo_first_win: 5, zuma_complete: 30, snake_first_game: 300};
const answer = (won, extra = []) => [...LIST.map(([id, name, description, rarity, icon, game]) => ({id, name, description, rarity, icon, game, game_name: game})), ...extra]
  .map(t => won && t ? {...t, earned: t.id in won, unlocked_at: t.id in won ? ago(won[t.id]) : null} : t);

function world(state, viewer, extra) {
  state.down = false;
  state.slow = 0;
  state.user = viewer === 'guest' ? null : {...account, can_view_archive: false};
  state.api = {
    '/api/achievements/catalog': {achievements: answer(null, extra)},
    '/api/profile/me/achievements': () => state.user ? [200, {achievements: answer(viewer === 'new' ? {} : WON, extra)}] : [401, {error: 'no'}],
    '/api/arcade/stats/me': {games: viewer === 'new' ? [] : [{slug: 'ludo', games_played: 40, wins: 7}, {slug: 'snake', games_played: 12, wins: 0}]},
    '/api/arcade/games/snake/stats/me': {achievements: [{id: 'snake_games_50', progress: {current: 12, target: 50}}]},
  };
}
/* The fixture answers by path only, so somebody else's hall is answered here. */
const others = page => page.route('**/api/achievements/catalog?user=*', r => {
  const who = new URL(r.request().url()).searchParams.get('user');
  return who === 'mara' ? r.fulfill({json: {achievements: answer(WON), user: {username: 'mara', display_name: 'Mara' + EVIL}}}) : r.fulfill({status: 404, json: {error: 'Profile not found'}});
});
function inspect() {
  const bad = [], w = document.documentElement.clientWidth, scope = document.querySelector('dialog[open]') || document.querySelector('#main');
  if (document.documentElement.scrollWidth > w + 1) bad.push('sideways ' + document.documentElement.scrollWidth);
  for (const e of scope.querySelectorAll('a, button')) {
    if (!e.getClientRects().length || (scope.id === 'main' && e.closest('dialog'))) continue;
    const r = e.getBoundingClientRect(), least = innerWidth < 900 ? 43.5 : 38;
    if (r.height < least || r.width < 43.5) bad.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${e.textContent.trim().slice(0, 20)}`);
    if (!(e.getAttribute('aria-label') || e.textContent.trim())) bad.push('no name');
  }
  if (document.querySelectorAll('h1').length !== 1) bad.push('h1');
  for (const i of scope.querySelectorAll('img')) if (!i.hasAttribute('alt')) bad.push('no alt');
  const words = document.querySelector('#main').innerText.match(/.{0,20}([–—]| - |\btofi\b|archive).{0,20}/i);
  if (words) bad.push('words: ' + words[0]);
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
  if (new Set(ids).size !== ids.length) bad.push('ids twice');
  return bad;
}

fixture(async (ctx, state) => {
  let n = 0;
  const visit = async (viewer, path = '/achievements/', {w = 390, h = 844, extra, prepare, quiet} = {}) => {
    if (viewer) world(state, viewer, extra);
    if (prepare) prepare();
    const page = await ctx.newPage();
    page.errors = [];
    page.on('pageerror', e => page.errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !quiet && !state.down) page.errors.push(m.text()); });
    await others(page);
    await page.setViewportSize({width: w, height: h});
    await page.goto(path);
    await page.waitForFunction(() => document.querySelectorAll('.room').length > 10 && document.querySelector('#pg').dataset.mode !== 'wait');
    return page;
  };
  const ok = async (page, what) => {
    await delay(150);
    assert.deepEqual(await page.evaluate(inspect), [], what);
    assert.deepEqual(page.errors, [], what);
    if (shots) await page.screenshot({path: `${shots}/trophies-${String(++n).padStart(2, '0')}-${what.replace(/\W+/g, '-')}.png`});
  };
  const text = (page, s) => page.locator(s).first().innerText();

  // The pieces fit together.
  const pics = new Set(readdirSync(resolve(root, 'assets/trophies/s')).map(f => f.replace('.webp', '')));
  assert.equal(LIST.length, 139);
  assert.deepEqual(LIST.filter(t => !pics.has(t[0])), [], 'every trophy has its picture');
  const numbers = f => [...readFileSync(resolve(root, f), 'utf8').matchAll(/assets\/profile\/(core|trophies|profile|windows)\.(js|css)\?v=(\d+)/g)].map(m => [m[1] + m[2], m[3]]);
  const profile = Object.fromEntries([...numbers('u/index.html'), ...numbers('assets/profile/windows.js')]);
  for (const f of ['achievements/index.html', 'assets/achievements/hall.js']) for (const [k, v] of numbers(f)) if (profile[k]) assert.equal(v, profile[k], `${f}: ${k} has the profile page's number`);
  if (process.env.LIVE) assert.deepEqual((await (await fetch(process.env.LIVE + '/api/achievements/catalog')).json()).achievements.map(t => [t.id, t.name, t.description, t.rarity, t.icon, t.game]), LIST, 'the list is the server\'s');

  // A visitor: all of them, none won, and light on a phone.
  let page = await ctx.newPage(), bytes = 0;
  await page.close();
  world(state, 'guest');
  page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
  await page.goto('/achievements/');
  await page.waitForSelector('[data-mode=guest] .arch .tr');
  await delay(1200);
  console.log(`first load on a phone: ${Math.round(bytes / 1024)} KB`);
  assert.ok(bytes < 400 * 1024, 'first load');
  assert.equal(await page.locator('.room li button').count(), 139);
  assert.equal(await page.locator('.sf .wn, .sf .no').count(), 0);
  assert.equal(await page.locator('.seg').isVisible(), false);
  assert.ok(await page.locator('.go a[href="/account/#login"]').isVisible());
  await page.close();

  for (const [w, h] of [[360, 780], [390, 844], [768, 1024], [1280, 900], [844, 390]]) for (const viewer of ['guest', 'mine', 'new']) {
    page = await visit(viewer, '/achievements/', {w, h});
    await ok(page, `${viewer} ${w}`);
    await page.close();
  }

  // A member: lit where won, bars from the server's numbers, filters.
  page = await visit('mine');
  assert.match(await text(page, '.lead'), /^3 of 139 won\./);
  assert.equal(await page.locator('.sf li:not(.no)').count(), 3);
  assert.match(await text(page, '#ludo_first_win'), /Common, won (today|yesterday)/);
  await page.waitForFunction(() => /12 of 50 games/.test(document.querySelector('#snake_games_50').textContent));
  assert.match(await text(page, '#ludo_wins_10'), /7 of 10 wins/);
  await page.click('[data-show=won]');
  assert.equal(await page.locator('.sf li:visible').count(), 3);
  assert.equal(await page.locator('.room:visible').count(), 3);
  await ok(page, 'won only');
  await page.click('[data-show=left]');
  assert.equal(await page.locator('.sf li:visible').count(), 136);
  await page.click('[data-show=all]');
  // Jumping, looking closer, going on, closing.
  await page.click('[data-j=rummy]');
  assert.equal(new URL(page.url()).hash, '#game-rummy');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'h-rummy');
  await page.click('#rummy_first_game button');
  await page.waitForSelector('#pf-tro[open]');
  assert.equal(new URL(page.url()).hash, '#rummy_first_game');
  await ok(page, 'close up');
  await page.click('[data-st="1"]');
  const after = new URL(page.url()).hash.slice(1);
  assert.notEqual(after, 'rummy_first_game');
  await page.keyboard.press('Escape');
  await page.waitForSelector('#pf-tro', {state: 'hidden'});
  assert.equal(await page.evaluate(() => document.activeElement.dataset.b), after, 'focus returns to the last one seen');
  // Second visit in the same tab: lit before the server has answered.
  state.slow = 1500;
  await page.goto('/achievements/');
  await page.waitForSelector('#zuma_complete:not(.no)', {timeout: 1200, state: 'attached'});
  assert.match(await text(page, '.lead'), /^3 of 139/);
  state.slow = 0;
  await delay(3500); // let the slow answers land
  // Then the server goes away: how it was, and saying so.
  state.down = true;
  await page.goto('/achievements/');
  await page.waitForFunction(() => /last time/.test(document.querySelector('.lead').textContent));
  assert.equal(await page.locator('.sf li:not(.no)').count(), 3);
  await page.close();

  // Nobody answers a stranger: every trophy is still there, and Try again works.
  page = await visit('guest', '/achievements/', {prepare: () => { state.down = true; }, quiet: true});
  assert.equal(await page.getAttribute('#pg', 'data-mode'), 'down');
  assert.equal(await page.locator('.room li button').count(), 139);
  await ok(page, 'server down');
  state.down = false;
  await page.click('[data-again]');
  await page.waitForSelector('[data-mode=guest]');
  await page.close();

  // Old links.
  for (const [path, id] of [['#ludo_wins_1000', 'ludo_wins_1000'], ['?user=mara#zuma_complete', 'zuma_complete'], ['#game-chess', 'game-chess'], ['#chess', 'game-chess'], ['#game-zuma-temple', 'game-zuma'], ['#%E0%A4%A', ''], ['#nothing', '']]) {
    page = await visit('mine', '/achievements/' + path);
    await delay(200);
    if (id) assert.ok(await page.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return r.top > 100 && r.top < innerHeight - 150; }, id), path + ' is on the screen');
    assert.deepEqual(page.errors, [], path);
    await page.close();
  }
  // The same when the answer is slow and the browser doesn't hold the place itself, as on an iPhone.
  world(state, 'mine');
  state.slow = 900;
  page = await ctx.newPage();
  await page.addInitScript(() => document.addEventListener('DOMContentLoaded', () => { document.documentElement.style.overflowAnchor = 'none'; document.body.style.overflowAnchor = 'none'; }));
  await page.goto('/achievements/#zuma_complete');
  await page.waitForFunction(() => /12 of 50 games/.test(document.querySelector('#snake_games_50')?.textContent));
  await delay(100);
  const y = await page.evaluate(() => { const r = document.querySelector('#zuma_complete').getBoundingClientRect(); return (r.top + r.bottom) / 2 - innerHeight / 2; });
  assert.ok(Math.abs(y) < 120, 'still in the middle: ' + y);
  await page.close();
  // Somebody else's, with a hostile name. And nobody's.
  page = await visit('mine', '/achievements/?user=mara');
  assert.ok((await text(page, 'h1')).includes('<img src=x'));
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.ok(await page.locator('.lead a[href="/u/mara"]').isVisible());
  await ok(page, 'somebody else');
  await page.close();
  page = await visit('guest', '/achievements/?user=nobody', {quiet: true});
  assert.match(await text(page, '.lead'), /^Nobody called nobody shows/);
  await page.close();

  // New and hostile trophies from the server: shown, as text, with the server's icon.
  page = await visit('mine', '/achievements/', {quiet: true, extra: [{id: 'chess_brand_new', name: EVIL, description: EVIL, icon: '🏅', rarity: 'epic', game: 'chess'}, {id: '"><b>', name: 'x', rarity: 'odd', game: '"><img src=x>'}, {id: 'odd_one', name: 'Odd', description: 'x', rarity: 'odd', icon: '<b>', game: '"><img src=x onerror=window.hacked=1>', game_name: EVIL}, null]});
  await page.waitForSelector('#chess_brand_new');
  await page.locator('#chess_brand_new').scrollIntoViewIfNeeded();
  await page.waitForSelector('#chess_brand_new .emo');
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.equal(await page.locator('.room li button').count(), 141);
  await page.close();

  // Calm: nothing moves.
  await ctx.newPage().then(async p => {
    world(state, 'mine');
    await p.emulateMedia({reducedMotion: 'reduce'});
    await p.goto('/achievements/#ludo_first_win');
    await p.waitForSelector('[data-mode=mine]');
    await delay(200);
    assert.equal(await p.evaluate(() => document.querySelector('#pf').getAnimations({subtree: true}).length), 0);
    await p.close();
  });
  console.log('trophy hall: ok');
}).catch(e => { console.error(e); process.exit(1); });

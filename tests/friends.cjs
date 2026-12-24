// /friends/: every kind of visitor, every state, hostile names and lost answers, against made-up answers.
// SHOTS=/some/folder saves pictures. The real server's own tests are in the API repo.
const assert = require('node:assert/strict');
const {fixture, account, delay} = require('./browser.cjs');
const shots = process.env.SHOTS;
const EVIL = '"><img src=x onerror=window.hacked=1>\'`<script>window.hacked=1</script>';
const person = (name, extra = {}) => ({username: name, display_name: name[0].toUpperCase() + name.slice(1), avatar_url: null, is_online: false, ...extra});
const LIST = '/api/profile/me/friends';

/* What the made-up server knows. Everybody in w.all can be found and asked. */
function world(state, who = 'member') {
  const w = {friends: [person('ioana', {is_online: true}), person('dan'), person('ben', {avatar_url: '/media/profiles/avatars/ben.webp'})], asks: [person('rosa')], asked: [person('sam')], sent: [], lists: 0, fail: null, listFail: null};
  w.all = [person('andrei'), person('ana'), person('dan'), person('rosa'), person('sam')];
  Object.assign(state, {user: who === 'guest' ? null : {...account, can_view_archive: false}, down: false, slow: 0});
  state.api = {
    [LIST]: () => { w.lists++; return w.listFail || [200, {friends: w.friends, incoming_requests: w.asks, outgoing_requests: w.asked}]; },
    '/api/profile/search': [], // answered by the route below, which can see the question
  };
  const drop = (l, n) => { const had = w[l].find(u => u.username === n); w[l] = w[l].filter(u => u !== had); return had; };
  for (const n of ['andrei', 'ana', 'dan', 'rosa', 'sam', 'ioana', 'ben', 'mia', 'gone']) state.api[LIST + '/' + n] = (method, body) => {
    const how = method === 'POST' ? 'add' : method === 'DELETE' ? 'remove' : JSON.parse(body).action;
    w.sent.push(how + ' ' + n);
    if (w.fail) return w.fail;
    if (how === 'add') { if (n === 'gone') return [404, {error: 'User not found'}]; const f = drop('asks', n); if (f) { w.friends.push(f); return [200, {status: 'accepted'}]; } w.asked.push(person(n)); return [201, {status: 'requested'}]; }
    const u = drop({accept: 'asks', decline: 'asks', cancel: 'asked', remove: 'friends'}[how], n);
    if (!u) return [404, {error: 'No pending request'}];
    if (how === 'accept') w.friends.push(u);
    return [200, {status: how}];
  };
  return w;
}
/* What must hold on every screen. */
function inspect() {
  const bad = [], w = document.documentElement.clientWidth, seen = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  if (document.documentElement.scrollWidth > w + 1) bad.push('sideways ' + document.documentElement.scrollWidth);
  const scope = document.querySelector('dialog[open]') || document.querySelector('#main');
  for (const e of scope.querySelectorAll('a, button, input')) {
    if (!seen(e) || (scope.id === 'main' && e.closest('dialog'))) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) bad.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${e.className || e.tagName}`);
    if (r.left < -1 || r.right > w + 1) bad.push('off the page ' + (e.className || e.tagName));
    if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length)) bad.push('no name ' + e.outerHTML.slice(0, 80));
  }
  const btns = [...scope.querySelectorAll('.fl2 li')].filter(seen);
  for (const li of btns) { const a = li.querySelector('a').getBoundingClientRect(), b = li.querySelector('.r').getBoundingClientRect(); if (a.right > b.left + 1) bad.push('name under button'); if (a.width < 90) bad.push('no room for a name'); }
  if (document.querySelectorAll('h1').length !== 1) bad.push('h1');
  for (const i of scope.querySelectorAll('img')) if (!i.hasAttribute('alt')) bad.push('no alt');
  const words = document.querySelector('#main').innerText.match(/.{0,20}([–—]| - |\btofi|archive).{0,20}/i);
  if (words) bad.push('words: ' + words[0]);
  return bad;
}
fixture(async (ctx, state) => {
  state.wait = 5;
  let w, wait = 0, lose = 0, searchFail = null, asked = [];
  const search = async route => {
    const q = new URL(route.request().url()).searchParams.get('q'), n = asked.push(q);
    const late = typeof wait === 'function' ? wait(q) : wait;
    if (late) await delay(late);
    if (lose > 0) { lose--; return route.abort().catch(() => {}); }
    if (searchFail) return route.fulfill({status: searchFail[0], json: searchFail[1]});
    return route.fulfill({json: {users: w.all.filter(u => (u.username + ' ' + u.display_name).toLowerCase().includes(q.toLowerCase())).slice(0, 20).map(({is_online, ...u}) => u)}}).catch(() => {});
  };
  await ctx.route('**/api/profile/search?*', search);
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors = [], problems = [];
  const open = async (c = ctx) => {
    const p = await c.newPage();
    p.setDefaultTimeout(6000);
    p.on('pageerror', e => errors.push(e.message));
    p.on('console', m => { if (m.type() === 'error' && !/status of (401|404|409|429|500|503)|ERR_FAILED|WebSocket/.test(m.text())) errors.push(m.text()); });
    return p;
  };
  const page = await open();
  const go = async () => { asked = []; wait = 0; lose = 0; searchFail = null; await page.goto('about:blank'); await page.goto('/friends/'); await page.waitForSelector('#pg:not([aria-busy])'); };
  const text = s => page.locator(s).first().innerText();
  const said = re => page.locator('#pf-toast.on', {hasText: re}).waitFor();
  const look = async q => { await page.fill('#fs-q', q); await delay(330); };
  const names = s => page.locator(s + ' li b:not(.ini)').allInnerTexts();
  const check = async name => { const bad = await page.evaluate(inspect); if (bad.length) problems.push(name + ': ' + [...new Set(bad)].join(' | ')); if (shots) await page.screenshot({path: `${shots}/${name.replace(/\W+/g, '-')}.png`}); };
  const step = async (name, f) => { await f(); console.log('ok', name); };

  for (const [x, y] of [[360, 740], [390, 844], [768, 1024], [844, 390], [1280, 800]]) await step(`fits ${x}x${y}`, async () => {
    await page.setViewportSize({width: x, height: y});
    w = world(state, 'guest'); await go(); await check(`guest ${x}`);
    w = world(state); await go(); await check(`member ${x}`);
    if (x < 600) assert.ok(await page.evaluate(() => document.querySelector('#fs-w').closest('section').getBoundingClientRect().bottom < innerHeight - 78), 'requests on the first screen');
    await look('an'); await check(`found ${x}`);
    await look('zzz'); await check(`nobody ${x}`);
    await page.locator('.fs-rm').first().click(); await check(`question ${x}`); await page.keyboard.press('Escape');
    const long = person('w'.repeat(40), {display_name: 'W'.repeat(50)}); w.friends = [long, person('a-very-long-name-with-many-words-in-it', {display_name: 'Wide words '.repeat(4), is_online: true})]; w.asks = [long]; w.asked = [long]; w.all = [long];
    await go(); await look('ww'); await check(`long names ${x}`);
    w.friends = []; w.asks = []; w.asked = []; await go(); await check(`empty ${x}`);
    state.down = true; await go(); await check(`down ${x}`); state.down = false;
  });
  await page.setViewportSize({width: 390, height: 844});

  await step('guest: what it is for, both ways in, nothing asked of the server', async () => {
    w = world(state, 'guest');
    const calls = []; const on = r => calls.push(new URL(r.url()).pathname); page.on('request', on);
    await page.evaluate(() => sessionStorage.clear()); await go(); page.off('request', on);
    assert.match(await text('h1'), /Friends live next door/);
    assert.equal(await page.locator('.go2 a', {hasText: 'Sign in'}).getAttribute('href'), '/api/auth/start?next=%2Ffriends%2F');
    assert.equal(await page.locator('.go2 a', {hasText: 'Create account'}).getAttribute('href'), 'https://accounts.cartofia.com/if/flow/cartofia-enrollment/');
    assert.equal(await page.locator('#fs-q').isVisible(), false);
    assert.ok(!calls.some(c => c.startsWith('/api/profile/me')), String(calls));
  });
  await step('at home first, then away, links and one session check', async () => {
    w = world(state); await go();
    assert.match(await text('#fs-w'), /Waiting for you\s*1/);
    assert.deepEqual(await names('[data-p=street]'), ['Ioana', 'Ben', 'Dan']);
    assert.match(await text('#fs-o'), /One friend at home/); assert.match(await text('#fs-f'), /2 away/);
    assert.equal(await page.locator('.fs-row a').first().getAttribute('href'), '/u/ioana');
    assert.equal(w.lists, 1);
    const calls = await page.evaluate(() => performance.getEntriesByType('resource').map(e => new URL(e.name).pathname).filter(p => p.startsWith('/api/')));
    assert.equal(calls.filter(c => c === '/api/auth/me').length, 1); assert.equal(calls.filter(c => c === '/api/profile/me').length, 0);
  });
  await step('search: two letters, one question after typing, @name and a pasted link', async () => {
    w = world(state); await go();
    await look('a'); assert.equal(asked.length, 0); assert.equal(await text('[data-p=found]'), '');
    await page.fill('#fs-q', ''); await page.locator('#fs-q').pressSequentially('andr', {delay: 40}); await delay(330);
    assert.deepEqual(asked, ['andr']); assert.deepEqual(await names('[data-p=found]'), ['Andrei']);
    assert.match(await page.locator('#fs-said').innerText(), /One person found for andr/);
    await look('@ana'); assert.equal(asked.at(-1), 'ana'); assert.deepEqual(await names('[data-p=found]'), ['Ana', 'Ioana']);
    await look('https://cartofia.com/u/dan?x=1'); assert.equal(asked.at(-1), 'dan');
    await look('zzz'); assert.match(await text('[data-p=found]'), /Nobody found for “zzz”. People with a private page don’t show up here/);
    await look('example'); assert.match(await text('[data-p=found]'), /That’s you/);
    await page.locator('.fs-clear').click(); assert.equal(await text('[data-p=found]'), ''); assert.equal(await page.evaluate(() => document.activeElement.id), 'fs-q');
    await page.fill('#fs-q', 'x'); await page.keyboard.press('Enter'); assert.match(await text('[data-p=found]'), /at least two letters/);
    const n = asked.length; await page.fill('#fs-q', 'ana'); await page.keyboard.press('Enter'); await delay(60); assert.equal(asked.length, n + 1);
  });
  await step('a late answer never replaces a newer one', async () => {
    w = world(state); await go(); wait = q => q === 'an' ? 900 : 0;
    await look('an'); await look('andrei'); assert.deepEqual(await names('[data-p=found]'), ['Andrei']);
    await delay(900); assert.deepEqual(await names('[data-p=found]'), ['Andrei']);
    wait = 0; await look('an'); wait = 700; await look('and'); // still waiting: what is known already shows
    assert.deepEqual(await names('[data-p=found]'), ['Andrei']);
    await delay(800); // that answer must not reach the next step
  });
  await step('search fails: one more try by itself, then a button', async () => {
    w = world(state); await go(); lose = 1; await look('andrei'); await page.waitForSelector('[data-p=found] li'); assert.equal(asked.length, 2);
    lose = 2; await look('ana'); await page.locator('[data-p=found]', {hasText: 'can’t reach the server'}).waitFor();
    assert.deepEqual(await names('[data-p=found]'), ['Ioana']); // a friend we know of anyway
    await page.locator('[data-act=again]').click(); await page.locator('[data-p=found] b', {hasText: /^Ana$/}).waitFor();
  });
  await step('the button matches the state: add, take back, accept, friends', async () => {
    w = world(state); await go(); await look('an');
    const b = n => page.locator(`[data-p=found] button[data-u=${n}]`);
    assert.equal(await b('dan').innerText(), 'Friends');
    await b('andrei').click(); await said(/Request sent/); assert.equal(await b('andrei').innerText(), 'Take back');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.u), 'andrei');
    assert.ok((await names('[data-p=asked]')).includes('Andrei'));
    await b('andrei').click(); await said(/taken back/); assert.equal(await b('andrei').innerText(), 'Add');
    await look('rosa'); assert.equal(await b('rosa').innerText(), 'Accept'); await b('rosa').click(); await said(/friends now/);
    assert.equal(await b('rosa').innerText(), 'Friends'); assert.equal(await page.locator('[data-p=asks] section').count(), 0);
    assert.ok((await names('[data-p=street]')).includes('Rosa'));
    w.asks = [person('mia')]; w.all.push(person('mia')); await look('mia'); await b('mia').click(); await said(/You are friends now/); // asked us a moment ago, we did not know yet
    assert.deepEqual(w.sent, ['add andrei', 'cancel andrei', 'accept rosa', 'add mia']);
  });
  await step('accept and decline from the list, remove only after a question', async () => {
    w = world(state); w.asks = [person('rosa'), person('mia')]; await go();
    await page.locator('[data-p=asks] [data-f=accept][data-u=rosa]').click(); await said(/friends now/);
    assert.match(await text('#fs-w'), /1/); assert.equal(await page.evaluate(() => document.activeElement.id), 'fs-w');
    await page.locator('[data-p=asks] [data-f=decline]').click(); await said(/declined/); assert.equal(await page.locator('#fs-w').count(), 0);
    await page.locator('.fs-rm[data-u=dan]').click(); assert.match(await text('#pf-ask'), /Remove Dan\?\s+They will not be told/);
    assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Keep');
    await page.keyboard.press('Enter'); assert.equal(await page.locator('.fs-rm[data-u=dan]').count(), 1);
    await page.locator('.fs-rm[data-u=dan]').click(); await page.locator('#pf-ask button', {hasText: 'Remove'}).click(); await said(/removed/);
    assert.equal(await page.locator('.fs-rm[data-u=dan]').count(), 0);
    assert.deepEqual(w.sent, ['accept rosa', 'decline mia', 'remove dan']);
  });
  await step('two quick taps send one request', async () => {
    w = world(state); await go(); state.slow = 250;
    await page.locator('[data-f=accept]').evaluate(b => { b.click(); b.click(); }); await delay(80);
    assert.equal(await page.locator('[data-f=accept]').getAttribute('aria-disabled'), 'true');
    await said(/friends now/); state.slow = 0; assert.deepEqual(w.sent, ['accept rosa']);
  });
  await step('a refusal, a request that is gone, a lost answer', async () => {
    w = world(state); await go(); w.fail = [429, {error: 'slow down'}];
    await page.locator('[data-f=accept]').click(); await said(/a lot at once/); assert.equal(await page.locator('[data-f=accept]').count(), 1); w.fail = null;
    w.asks = []; await page.locator('[data-f=accept]').click(); await said(/not there any more/); assert.equal(await page.locator('[data-f=accept]').count(), 0);
    w.all.push(person('gone')); await look('gone'); await page.locator('[data-f=add]').click(); await said(/nobody with that name/);
    // The server did it, its answer got lost: tried once more, then believed.
    let n = 0; const lost = async r => { n++; if (n === 1) { await r.fetch(); await r.abort(); } else await r.continue(); };
    await page.route('**' + LIST + '/sam', lost); await page.locator('[data-p=asked] [data-f=cancel]').click(); await said(/taken back/); await page.unroute('**' + LIST + '/sam', lost);
    assert.equal(n, 2); assert.equal(await page.locator('[data-p=asked] li').count(), 0);
    const cut = r => r.abort(); await page.route('**' + LIST + '**', cut);
    await page.locator('.fs-rm[data-u=dan]').click(); await page.locator('#pf-ask button', {hasText: 'Remove'}).click(); await said(/can’t reach the server/);
    assert.deepEqual(await names('[data-p=street]'), ['Ioana', 'Ben', 'Dan'], 'a list we have is never emptied'); await page.unroute('**' + LIST + '**', cut);
  });
  await step('the bell answers a request while the page is open', async () => {
    w = world(state); await go(); w.friends.push(w.asks.pop());
    await page.evaluate(() => dispatchEvent(new CustomEvent('cartofia:friends-changed', {detail: {action: 'accept', username: 'rosa'}})));
    await page.locator('.fs-row b', {hasText: 'Rosa'}).waitFor(); assert.equal(await page.locator('#fs-w').count(), 0);
    w.listFail = [500, {error: 'x'}]; await page.evaluate(() => dispatchEvent(new Event('cartofia:friends-changed'))); await delay(200);
    assert.equal((await names('[data-p=street]')).length, 4);
  });
  await step('no list: search still works; no server; signed out on the way', async () => {
    w = world(state); w.listFail = [500, {error: 'x'}]; await go();
    assert.match(await text('[data-p=street]'), /couldn’t fetch your list just now/); await look('ana'); assert.deepEqual(await names('[data-p=found]'), ['Ana']);
    state.down = true; await go(); assert.match(await text('h1'), /The lights are out/); state.down = false;
    w = world(state); await go(); w.fail = [401, {error: 'x'}]; await page.locator('[data-f=accept]').click(); await page.locator('h1', {hasText: 'signed out'}).waitFor();
    assert.equal(await page.locator('.fl2 li').count(), 0);
  });
  await step('signed out in another tab: the list goes', async () => {
    w = world(state); await go(); const other = await open(); await other.goto('/friends/'); await other.evaluate(() => window.cartofiaSite.resetAccount()); await other.close();
    await page.locator('h1', {hasText: 'signed out'}).waitFor(); assert.doesNotMatch(await text('#main'), /Ioana|Rosa/);
  });
  await step('nobody yet: your own house, and your link', async () => {
    w = world(state); w.friends = []; w.asks = []; w.asked = []; await go();
    assert.match(await text('#fs-n'), /Nobody next door yet/); assert.equal(await page.locator('.fs-row a').getAttribute('href'), '/u/example');
    await page.locator('[data-act=copy]').click(); await said(/Link copied/);
    assert.equal(await page.evaluate(() => navigator.clipboard.readText()), await page.evaluate(() => location.origin + '/u/example'));
    await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('no')); }); await page.locator('[data-act=copy]').click();
    assert.match(await page.locator('.fs-link input').inputValue(), /\/u\/example$/);
  });
  await step('the share sheet where there is one', async () => {
    const p = await open(); await p.addInitScript(() => { navigator.share = async d => { window.shared = d; }; });
    w = world(state); await p.goto('/friends/'); await p.locator('[data-act=share]').click(); assert.match(await p.evaluate(() => window.shared.url), /\/u\/example$/); await p.close();
  });
  await step('what they typed before the page was ready is not lost', async () => {
    w = world(state); await go(); const slow = async r => { await delay(700); await r.continue(); };
    await page.route('**/assets/friends/friends.js*', slow); await page.goto('/friends/', {waitUntil: 'commit'}); await page.locator('#fs-q').fill('ana');
    await page.locator('[data-p=found] b', {hasText: /^Ana$/}).waitFor(); await page.unroute('**/assets/friends/friends.js*', slow);
  });
  await step('hostile names stay text, pictures only from this site', async () => {
    w = world(state); const bad = person(EVIL.slice(0, 60), {display_name: EVIL, avatar_url: 'x" onerror="window.hacked=1'}), far = person('far', {avatar_url: 'https://evil.example/a.png'}), odd = {username: 7}, junk = [null, 'x', odd];
    w.friends = [bad, far, ...junk]; w.asks = [bad]; w.asked = [bad]; w.all = [bad, far]; await go(); await look('img');
    await page.locator('.fs-rm').first().click(); await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(() => window.hacked), undefined); assert.ok((await names('[data-p=street]')).includes(EVIL));
    assert.equal(await page.locator('#pf script, #pf img[src*="evil"], #pf img[src="x"]').count(), 0);
    await look('<img src=x onerror=window.hacked=1>'); assert.equal(await page.evaluate(() => window.hacked), undefined);
  });
  await step('keyboard only, calm motion', async () => {
    w = world(state); await page.emulateMedia({reducedMotion: 'reduce'}); await go(); await page.locator('#fs-q').focus(); await page.keyboard.type('andrei'); await page.waitForSelector('[data-p=found] li');
    for (let i = 0; i < 6 && await page.evaluate(() => document.activeElement.dataset.f) !== 'add'; i++) await page.keyboard.press('Tab');
    await page.keyboard.press('Enter'); await said(/Request sent/);
    assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.effect.target.closest?.('#pf')).length), 0); await page.emulateMedia({reducedMotion: null});
  });
  await step('a hundred friends', async () => {
    w = world(state); w.friends = Array.from({length: 100}, (_, i) => person('friend' + i, {is_online: i < 30})); await go();
    assert.equal(await page.locator('.fs-row li').count(), 100); assert.match(await text('#fs-o'), /30 friends at home/); await check('hundred 390');
  });
  await step('first load on a phone', async () => {
    w = world(state); const c = await ctx.browser().newContext({baseURL: new URL(page.url()).origin, viewport: {width: 390, height: 844}, deviceScaleFactor: 3, serviceWorkers: 'block'});
    const p = await open(c); let bytes = 0; const cdp = await c.newCDPSession(p); await cdp.send('Network.enable'); cdp.on('Network.loadingFinished', e => { bytes += e.encodedDataLength; });
    await p.goto('/friends/'); await p.waitForSelector('#pg:not([aria-busy])'); await delay(900); console.log('   ', Math.round(bytes / 1024), 'KB'); assert.ok(bytes < 250 * 1024); await c.close();
  });
  assert.deepEqual(problems, []);
  assert.deepEqual([...new Set(errors)], []);
}).then(() => console.log('friends: all good'), e => { console.error(e); process.exit(1); });

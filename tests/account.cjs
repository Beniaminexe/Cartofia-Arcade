// /account/: signed out, signed in, every drawer with good, refused and missing answers, hostile text, old addresses.
// SHOTS=/some/folder saves pictures. The server's own rules are tested in the API repo.
const assert = require('node:assert/strict');
const {fixture, account, delay} = require('./browser.cjs');
const shots = process.env.SHOTS;
const now = Math.floor(Date.now() / 1000);
const EVIL = '"><img src=x onerror=window.hacked=1>\'`<script>window.hacked=1</script>';
const day = n => new Date((now + n * 86400) * 1000).toISOString();
const item = (id, extra) => ({id, scope: 'forum', kind: 'mute', created: now - 9000, expires: now + 86400, reason: 'Shouting in the forum.', lifted: null, lift_reason: null, appeal: null, response: null, decision: null, active: 1, ...extra});
const MEMBER = {...account, can_view_archive: false, username_slug: 'example', theme: 'nightmarket'};

/* What the made-up server knows. fail: paths that answer 500. */
function world(state, user = MEMBER) {
  const w = {cases: [], link: {linked: false, pending: null}, pairs: {}, discord: {linked: false}, start: [200, {redirect: 'https://discord.com/api/oauth2/authorize?x=1'}],
    devices: [{device: 'Chrome on Android', created: day(-3), last_used: day(0), expires: day(80), current: true, ref: null}, {device: 'Firefox on Linux', created: day(-9), last_used: day(-2), expires: day(60), current: false, ref: 'a'.repeat(64)}],
    push: {public_key: 'BAAA', endpoint_hashes: []}, sent: [], fail: new Set(), refuse: null};
  const on = (path, get, post) => { state.api[path] = (method, body) => {
    if (w.fail.has(path)) return [500, {error: 'secret detail'}];
    if (method === 'GET') return get();
    const b = body.length ? JSON.parse(body) : null;
    w.sent.push([method, path, b]);
    if (w.refuse) return w.refuse;
    return post(b, method);
  }; };
  state.user = user; state.down = false; state.slow = 0; state.status = 200; state.api = {};
  on('/api/safety/me', () => [200, {items: w.cases}], b => { if (b.action === 'appeal') w.cases.find(c => c.id === b.case).appeal = b.message; return [200, {ok: true}]; });
  on('/api/safety/sessions', () => [200, {devices: w.devices}], b => { w.devices = w.devices.filter(d => d.ref !== b.ref); return [200, {revoked: 1}]; });
  on('/api/minecraft/link', () => [200, w.link], b => { w.link = b.action === 'pair' ? {linked: false, pending: 'Digger'} : {linked: true, name: 'Digger'}; return [200, w.link]; });
  on('/api/discord/me', () => [200, w.discord]);
  on('/api/discord/link/start', () => w.start);
  on('/api/discord/link/disconnect', () => [405, {}], () => { w.discord = {linked: false}; return [200, {ok: true}]; });
  on('/api/push/subscriptions', () => [200, w.push], () => [200, {ok: true}]);
  return w;
}
/* What must hold on every screen. */
function inspect() {
  const bad = [], w = document.documentElement.clientWidth, main = document.querySelector('#main'), seen = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  if (document.documentElement.scrollWidth > w + 1) bad.push('sideways ' + document.documentElement.scrollWidth);
  for (const e of main.querySelectorAll('a, button, select, input:not([type=checkbox]), textarea, summary, label.rem')) {
    if (!seen(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || r.width < 43.5) bad.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${e.textContent.trim().slice(0, 24)}`);
    if (r.left < -1 || r.right > w + 1) bad.push('off the page ' + e.textContent.trim().slice(0, 24));
    if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length)) bad.push('no name ' + e.outerHTML.slice(0, 80));
  }
  for (const e of main.querySelectorAll('.st, .tt, h1, .say, .pad p')) if (seen(e) && e.scrollWidth > e.clientWidth + 2) bad.push('cut ' + e.textContent.slice(0, 30));
  if ([...main.querySelectorAll('h1')].filter(seen).length !== 1) bad.push('h1');
  for (const i of main.querySelectorAll('img')) if (!i.hasAttribute('alt')) bad.push('no alt');
  const ids = [...document.querySelectorAll('[id]')].map(e => e.id);
  if (new Set(ids).size !== ids.length) bad.push('same id twice');
  const words = main.innerText.match(/.{0,20}([–—…]| - |\btofi\b|mascot|archive|undefined|null|NaN|\[object).{0,20}/i);
  if (words) bad.push('words: ' + words[0]);
  return bad;
}
const drawers = ['notifications', 'minecraft', 'discord', 'safety', 'security'];

fixture(async (ctx, state) => {
  state.wait = 5;
  // A browser that can subscribe to notifications, without a service worker or a push company.
  await ctx.addInitScript(() => {
    let sub = null;
    const manager = {getSubscription: async () => sub, subscribe: async () => (sub = {endpoint: 'https://push.example/1', unsubscribe: async () => { sub = null; return true; }, toJSON: () => ({endpoint: 'https://push.example/1', keys: {p256dh: 'x', auth: 'y'}})})};
    const reg = {active: {}, pushManager: manager};
    Object.defineProperty(navigator, 'serviceWorker', {configurable: true, value: {register: async () => reg, ready: Promise.resolve(reg), addEventListener() {}}});
    window.pushPermission = 'default';
    window.Notification = {get permission() { return window.pushPermission; }, requestPermission: async () => (window.pushPermission = window.pushAnswer || 'granted')};
    window.PushManager = window.PushManager || function () {};
  });
  const page = await ctx.newPage(), errors = [], problems = [], asked = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of (401|404|405|409|429|500|503)|ERR_FAILED|ERR_ABORTED|WebSocket/.test(m.text())) errors.push(m.text()); });
  page.on('request', r => { if (r.isNavigationRequest()) asked.push(r.url().replace(/^http:\/\/127\.0\.0\.1:\d+/, '')); });
  page.on('dialog', d => { errors.push('dialog ' + d.message()); d.accept(); });
  await page.route('**/api/auth/start**', r => r.fulfill({contentType: 'text/html', body: '<title>sign-in</title>'}));
  const go = async (path, view = 'dash', fresh = false) => { if (fresh) await page.evaluate(() => sessionStorage.clear()).catch(() => {}); await page.goto('about:blank'); await page.goto(path); await page.waitForSelector(`#${view}View:not([hidden])`); };
  const front = id => page.locator(`#${id} .st`).innerText();
  const says = (id, re) => page.locator(`#${id} .st`, {hasText: re}).waitFor();
  const open = async id => { if (await page.locator(`#${id}.open`).count() === 0) await page.locator(`#${id} h2 button`).click(); await page.waitForSelector(`#${id}-in:not([hidden])`); };
  const check = async name => { await delay(280); const bad = await page.evaluate(inspect); if (bad.length) problems.push(name + ': ' + [...new Set(bad)].join(' | ')); if (shots) await page.screenshot({path: `${shots}/${name.replace(/\W+/g, '-')}.png`}); };
  const step = async (name, f) => { await f(); console.log('ok', name); };

  for (const [w, h] of [[360, 740], [390, 844], [768, 1024], [844, 390], [1280, 800], [1920, 1080]]) await step(`fits ${w}x${h}`, async () => {
    await page.setViewportSize({width: w, height: h});
    world(state, null); await go('/account/', 'guest'); await check(`guest ${w}`);
    const x = world(state, {...MEMBER, display_name: 'W'.repeat(50), email: 'a'.repeat(60) + '@example.test'});
    x.cases = [item(12, {scope: 'site', kind: 'ban', expires: null, reason: 'W'.repeat(400)}), item(9, {active: 0, expires: now - 50, appeal: 'I am sorry', decision: 'decline', response: 'Not this time.'}), item(3, {scope: 'archive', kind: 'warn', expires: null, active: 0})];
    x.discord = {linked: true, username: 'n'.repeat(40)};
    x.link = {linked: false, pending: 'Sixteen_letters_'};
    await go('/account/'); await says('safety', /restriction/); await check(`member ${w}`);
    for (const d of drawers) await open(d);
    await page.locator('#personalDevices li').nth(1).waitFor();
    await page.locator('#discordDisconnectBtn').click(); await page.locator('#personalDevices li button').first().click();
    await page.locator('.case summary').first().click();
    await check(`all open ${w}`);
    state.down = true; await go('/account/', 'error', true); await check(`down ${w}`);
  });
  await page.setViewportSize({width: 390, height: 844});

  await step('signed out: the way in stays the same', async () => {
    world(state, null); await go('/account/', 'guest');
    assert.equal(await page.locator('#registerLink').getAttribute('href'), 'https://accounts.cartofia.com/if/flow/cartofia-enrollment/');
    assert.equal(await page.locator('#rememberMe').count(), 0); // it never did anything: everybody stays signed in
    assert.equal(await page.locator('#dashView').isVisible(), false);
    asked.length = 0; await page.locator('#signInButton').click(); await page.waitForURL('**/api/auth/start**');
    assert.deepEqual(asked, ['/api/auth/start?next=%2Faccount%2F']);
    asked.length = 0; await page.goto('about:blank'); await page.goto('/account/#login'); await page.waitForURL('**/api/auth/start**');
    assert.equal(asked.at(-1), '/api/auth/start?next=%2Faccount%2F');
    await page.goBack(); await delay(300); assert.ok(!/login|auth.start/.test(page.url()), 'Back does not sign in again');
    await page.goto('/account/?next=%2Faccount%2Fprofile%2F%23friends'); await page.waitForSelector('#guestView:not([hidden])');
    await page.locator('#signInButton').click(); await page.waitForURL('**/api/auth/start**');
    assert.equal(asked.at(-1), '/api/auth/start?next=%2Faccount%2Fprofile%2F%23friends');
    for (const bad of ['//evil.example', '/\\evil.example', '/\t/evil.example', 'https://evil.example', 'javascript:alert(1)']) {
      await page.goto('/account/?next=' + encodeURIComponent(bad)); await page.waitForSelector('#guestView:not([hidden])');
      await page.locator('#signInButton').click(); await page.waitForURL('**/api/auth/start**');
      assert.equal(asked.at(-1), '/api/auth/start?next=%2Faccount%2F', bad);
    }
    await page.goto('/account/?auth_error=' + encodeURIComponent(EVIL)); await page.locator('#guestNote', {hasText: /didn’t finish/}).waitFor();
    assert.equal(new URL(page.url()).search, '');
  });
  await step('signed in with next goes there, and never to another site', async () => {
    world(state); await page.goto('/account/?next=%2Fprivacy%2F'); await page.waitForURL('**/privacy/');
    for (const bad of ['//evil.example', '/\\evil.example', '/\t/evil.example']) { await go('/account/?next=' + encodeURIComponent(bad)); assert.equal(new URL(page.url()).pathname, '/account/'); }
  });
  await step('the hall: name, page, links, sign out', async () => {
    world(state, {...MEMBER, avatar_url: '/media/profiles/avatars/a.webp'}); await go('/account/'); await page.locator('#name', {hasText: 'River Bank'}).waitFor();
    assert.equal(await page.locator('#mail').innerText(), 'fixture@example.test'); assert.equal(await page.locator('#who').innerText(), 'example');
    assert.equal(await page.locator('#yourPage').getAttribute('href'), '/u/example'); assert.equal(await page.locator('#face img').getAttribute('src'), '/media/profiles/avatars/a.webp');
    assert.equal(await page.title(), 'Your account | Cartofia');
    assert.equal(await page.locator('a[href="https://accounts.cartofia.com/if/user/"][rel~=noopener]').count(), 1);
    assert.equal(await page.locator('[data-files], option[value=archive]').count(), 0); assert.ok(!/archive|tofi\b/i.test(await page.evaluate(() => document.querySelector('#main').outerHTML)));
    asked.length = 0; await page.locator('#logoutButton').click(); await page.waitForURL(u => u.pathname === '/'); assert.equal(asked[0], '/api/auth/logout');
    assert.equal(state.user, null); await go('/account/', 'guest');
  });
  await step('this tab knows who it is: drawn at once, asked once', async () => {
    world(state); await go('/account/'); await page.locator('#name', {hasText: 'River Bank'}).waitFor();
    state.wait = 900; const calls = []; const note = r => { const p = new URL(r.url()).pathname; if (p.startsWith('/api/')) calls.push(p); }; page.on('request', note);
    await page.goto('/account/', {waitUntil: 'domcontentloaded'}); await says('safety', /No warnings/); await says('minecraft', /Not linked/);
    assert.ok(!(await page.locator('#name').innerText()).trim(), 'the drawers are there before the session answers');
    await page.locator('#name', {hasText: 'River Bank'}).waitFor(); await delay(200); page.off('request', note); state.wait = 5;
    for (const p of ['/api/auth/me', '/api/safety/me', '/api/minecraft/link', '/api/discord/me', '/api/push/subscriptions']) assert.equal(calls.filter(c => c === p).length, 1, p);
    assert.ok(!calls.includes('/api/safety/sessions') && !calls.includes('/api/profile/me'));
    state.user = null; await go('/account/', 'guest');
  });
  await step('drawers by keyboard', async () => {
    world(state); await go('/account/'); await page.locator('#minecraft h2 button').focus(); await page.keyboard.press('Enter');
    assert.equal(await page.locator('#minecraft h2 button').getAttribute('aria-expanded'), 'true'); await page.locator('#mcLinkSteps').waitFor();
    await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement.id), 'mcLinkCode');
    await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Space'); assert.equal(await page.locator('#minecraft-in').isVisible(), false);
  });
  await step('old addresses open their drawer', async () => {
    for (const id of ['safety', 'discord', 'minecraft']) {
      world(state); await go('/account/#' + id); await page.waitForSelector(`#${id}.open`); await delay(250);
      const y = await page.evaluate(i => [document.querySelector('#' + i).getBoundingClientRect().top, innerHeight], id); assert.ok(y[0] > 40 && y[0] < y[1] - 150, id + y);
    }
    await page.evaluate(() => { location.hash = '#safety'; }); await page.waitForSelector('#safety.open');
    world(state); await go('/account/?report=ben#safety'); await page.waitForSelector('#playerReport[open]'); assert.equal(await page.locator('[name=player]').inputValue(), 'ben');
    await go('/account/?report=' + encodeURIComponent(EVIL) + '#safety'); assert.ok((await page.locator('[name=player]').inputValue()).startsWith('"><img')); await delay(100);
  });
  await step('notifications: on, off, blocked, no key, server says no', async () => {
    let w = world(state); await go('/account/'); await says('notifications', /Off for this browser/); await open('notifications');
    await page.locator('#invitePush button', {hasText: 'Turn on'}).click(); await says('notifications', /On for this browser/);
    await page.locator('#invitePush button', {hasText: 'Turn off'}).click(); await says('notifications', /Off for this browser/);
    assert.deepEqual(w.sent.map(s => s[0]), ['POST', 'DELETE']);
    w.refuse = [500, {}]; await page.locator('#invitePush button').click(); await says('notifications', /didn’t work/); w.refuse = null;
    await go('/account/'); await says('notifications', /Off/); await open('notifications'); await page.evaluate(() => { window.pushAnswer = 'denied'; }); await page.locator('#invitePush button').click(); await says('notifications', /Blocked/);
    w = world(state); w.push = {public_key: null, endpoint_hashes: []}; await go('/account/'); await says('notifications', /Not available/);
    w.fail.add('/api/push/subscriptions'); await go('/account/'); await says('notifications', /Not available/);
  });
  await step('Minecraft: code, other code, finish, refusals, no answer, 401', async () => {
    const w = world(state); await go('/account/'); await open('minecraft');
    await page.locator('#mcLinkCode').fill('short'); await page.locator('#mcLinkButton').click(); await page.locator('#mcLinkStatus', {hasText: /16 letters/}).waitFor(); assert.equal(w.sent.length, 0);
    w.refuse = [409, {error: 'Code invalid or expired. Run /cartofialink in Minecraft for a new one.'}];
    await page.locator('#mcLinkCode').fill('0123456789abcdef'); await page.keyboard.press('Enter'); await page.locator('#mcLinkStatus', {hasText: /invalid or expired/}).waitFor(); assert.equal(await page.locator('#mcLinkCode').inputValue(), '');
    w.refuse = null; await page.locator('#mcLinkCode').fill('0123456789ABCDEF'); await page.locator('#mcLinkButton').click(); await says('minecraft', /One step left/);
    assert.match(await page.locator('#mcLinkText').innerText(), /playing as Digger.*Only if it’s yours, type \/cartofialink confirm/s);
    await page.locator('#mcLinkReset').click(); assert.ok(await page.locator('#mcLinkCode').isVisible());
    await go('/account/#minecraft'); await says('minecraft', /One step left/); await page.locator('#mcLinkButton', {hasText: 'Finish'}).click(); await says('minecraft', /Linked to Digger/);
    assert.deepEqual(w.sent.map(s => s[2]), [{action: 'pair', code: '0123456789abcdef'}, {action: 'pair', code: '0123456789ABCDEF'}, {action: 'finish', name: 'Digger'}]);
    w.fail.add('/api/minecraft/link'); await go('/account/#minecraft'); await says('minecraft', /Couldn’t check/); w.fail.clear(); await page.locator('#mcLinkRetry button').click(); await says('minecraft', /Linked/);
    state.api['/api/minecraft/link'] = () => [401, {error: 'Sign in'}]; await go('/account/#minecraft'); await says('minecraft', /Sign in again/);
  });
  await step('Discord: link, come back, unlink, refusals', async () => {
    const w = world(state); await go('/account/#discord'); await says('discord', /Not linked/);
    await page.route('https://discord.com/**', r => r.fulfill({contentType: 'text/html', body: 'discord'})); await page.locator('#discordLinkBtn').click(); await page.waitForURL('https://discord.com/**');
    w.start = [200, {redirect: 'javascript:window.hacked=1'}]; await go('/account/#discord'); await page.locator('#discordLinkBtn').click(); await page.locator('#discordMsg', {hasText: /available/}).waitFor();
    w.start = [503, {error: 'x'}]; await page.locator('#discordLinkBtn').click(); await page.locator('#discordMsg', {hasText: /available/}).waitFor();
    w.discord = {linked: true, username: EVIL}; await go('/account/?discord=ok&msg=linked#discord'); await page.locator('#discordMsg', {hasText: 'Discord is linked.'}).waitFor(); assert.equal(page.url().split('/account/')[1], '#discord');
    await page.locator('#discordDisconnectBtn').click(); await page.locator('.ask button', {hasText: 'Keep it'}).click(); assert.equal(w.sent.length, 0);
    await page.locator('#discordDisconnectBtn').click(); await page.locator('.ask button', {hasText: 'Unlink'}).click(); await page.locator('#discordMsg', {hasText: /unlinked/}).waitFor(); await says('discord', /Not linked/); assert.equal(w.sent.length, 1);
    for (const [msg, re] of [['cancelled on Discord', /You cancelled/], ['unknown or expired state', /too long/], [EVIL, /didn’t finish/]]) { await go('/account/?discord=error&msg=' + encodeURIComponent(msg) + '#discord'); await page.locator('#discordMsg', {hasText: re}).waitFor(); }
    await go('/account/?discord=ok#discord'); await says('discord', /Not linked/); await delay(100); assert.equal(await page.locator('#discordMsg').innerText(), '');
  });
  await step('safety: cases, appeal, report, refusals, hostile text, put away', async () => {
    let w = world(state); w.cases = [item(12, {reason: EVIL}), item(4, {kind: 'warn', active: 0, expires: null, lifted: now, lift_reason: 'Our mistake.'})]; await go('/account/#safety'); await says('safety', /One restriction/);
    assert.match(await page.locator('.case').first().innerText(), /Forum: mute[\s\S]*Case 12[\s\S]*Until[\s\S]*<img/); assert.match(await page.locator('.case').nth(1).innerText(), /Lifted[\s\S]*Our mistake/);
    await page.locator('.case summary').click(); const box = page.locator('.case textarea'); await box.fill('Hi'); await page.locator('.case form button').click(); assert.equal(w.sent.length, 0);
    await box.fill('I was only\nsinging.'); await page.evaluate(() => { Object.defineProperty(document, 'hidden', {configurable: true, value: true}); document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await box.inputValue(), 'I was only\nsinging.', 'words survive a look at another app');
    await page.evaluate(() => { delete document.hidden; }); await page.locator('.case form button').click(); await page.locator('#safetyStatus', {hasText: /appeal is with staff/}).waitFor(); assert.match(await page.locator('.case').first().innerText(), /You wrote: I was only singing[\s\S]*Waiting/);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', {configurable: true, value: true}); document.dispatchEvent(new Event('visibilitychange')); }); assert.equal(await page.locator('.case').count(), 0, 'put away'); await page.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); }); await page.locator('.case').first().waitFor();
    await page.locator('#playerReport summary').click(); await page.locator('[name=player]').fill('ben'); await page.locator('[name=scope]').selectOption('arcade'); await page.locator('#playerReport textarea').fill('Cheated at Snake at noon'); w.refuse = [429, {error: 'Report limit reached. Try again later.'}];
    await page.locator('#playerReport button').click(); await page.locator('#safetyStatus', {hasText: /limit reached/}).waitFor(); assert.equal(await page.locator('#playerReport textarea').inputValue(), 'Cheated at Snake at noon');
    w.refuse = null; await page.locator('#playerReport button').click(); await page.locator('#safetyStatus', {hasText: /report is with staff/}).waitFor(); assert.deepEqual(w.sent.at(-1)[2], {action: 'report', player: 'ben', scope: 'arcade', message: 'Cheated at Snake at noon'});
    w = world(state); w.cases = [item(1, {scope: 'site', kind: 'ban', expires: null})]; await go('/account/#safety'); await says('safety', /One restriction/); assert.equal(await page.locator('#playerReport').isVisible(), false);
    w.fail.add('/api/safety/me'); await go('/account/#safety'); await says('safety', /Couldn’t check/); assert.ok(!/secret/.test(await page.locator('#main').innerText())); w.fail.clear(); await page.locator('#safetyUpdates button').click(); await says('safety', /One restriction/);
  });
  await step('browsers: listed when opened, signed out one by one', async () => {
    const w = world(state); w.devices[1].device = EVIL; await go('/account/'); await open('security'); await page.locator('#personalDevices li').nth(1).waitFor();
    assert.match(await page.locator('#personalDevices li').first().innerText(), /This browser/); assert.equal(await page.locator('#personalDevices li').first().locator('button').count(), 0);
    await page.locator('#personalDevices button').click(); await page.keyboard.press('Escape'); assert.equal(w.sent.length, 0);
    await page.locator('#personalDevices button').click(); w.refuse = [409, {error: 'That session is no longer available. Refresh your sessions.'}]; await page.locator('.ask button', {hasText: 'Sign it out'}).click(); await page.locator('#deviceStatus', {hasText: /no longer available/}).waitFor();
    w.refuse = null; await page.locator('#personalDevices button').click(); await page.locator('.ask button', {hasText: 'Sign it out'}).click(); await page.locator('#deviceStatus', {hasText: /signed out/}).waitFor(); assert.equal(await page.locator('#personalDevices li').count(), 1);
    w.devices = [w.devices[0], ...Array.from({length: 9}, (_, i) => ({...w.devices[0], current: false, ref: String(i).repeat(64)}))]; await go('/account/#security'); await page.locator('button', {hasText: 'Show all 10'}).click(); assert.equal(await page.locator('#personalDevices li').count(), 10);
    w.fail.add('/api/safety/sessions'); await go('/account/#security'); await page.locator('#deviceStatus', {hasText: /couldn’t load/}).waitFor();
  });
  await step('the files row, only for members who may', async () => {
    const w = world(state, {...MEMBER, can_view_archive: true}); w.cases = [item(5, {scope: 'archive'})]; await go('/account/#safety'); await page.locator('[data-files] a[href="/archive/"]').waitFor();
    assert.equal(await page.locator('option[value=archive]').count(), 1); await page.locator('.case h3', {hasText: 'Archive: mute'}).waitFor();
    await page.locator('#playerReport summary').click(); await delay(280); if (shots) await page.screenshot({path: `${shots}/files.png`, fullPage: true});
    const bad = (await page.evaluate(inspect)).filter(b => !b.startsWith('words')); assert.deepEqual(bad, []);
  });
  await step('hostile person, picture elsewhere, unknown colours', async () => {
    world(state, {...MEMBER, display_name: EVIL.slice(0, 50), username: EVIL, email: EVIL, username_slug: '../../x"', avatar_url: 'https://evil.example/a.png', theme: '__proto__'}); await go('/account/', 'dash', true); await page.locator('#name', {hasText: '<img'}).waitFor();
    assert.equal(await page.locator('#face img').count(), 0); assert.equal(await page.locator('#yourPage').getAttribute('href'), '/u/..%2F..%2Fx%22');
  });
  await step('server slow, then back', async () => {
    world(state); state.slow = 1200; await page.evaluate(() => sessionStorage.clear()); await page.goto('/account/', {waitUntil: 'domcontentloaded'}); await page.locator('#waitView h1').waitFor(); await delay(800); if (shots) await page.screenshot({path: `${shots}/wait.png`}); await page.waitForSelector('#dashView:not([hidden])'); await says('safety', /No warnings/); state.slow = 0;
    state.down = true; await go('/account/', 'error', true); state.down = false; await page.locator('#errorRetry').click(); await page.waitForSelector('#dashView:not([hidden])');
  });
  await step('sign-ins from before the cookie still work', async () => {
    const w = world(state, null), A = 'https://accounts.cartofia.com/application/o/', cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, grants = [];
    await page.route(A + '**', r => {
      const url = r.request().url(), auth = r.request().headers().authorization;
      if (r.request().method() === 'OPTIONS') return r.fulfill({status: 204, headers: cors});
      if (url.includes('openid-configuration')) return r.fulfill({json: {token_endpoint: A + 'token/'}, headers: cors});
      if (url.includes('/token/')) { grants.push(Object.fromEntries(new URLSearchParams(r.request().postData()))); return r.fulfill({json: {access_token: 'new', refresh_token: 'r2'}, headers: cors}); }
      return auth === 'Bearer new' ? r.fulfill({json: {preferred_username: 'olduser', email: 'old@example.test'}, headers: cors}) : r.fulfill({status: 401, body: '{}', headers: cors});
    });
    state.api['/api/profile/me'] = () => [200, {profile: {username_slug: 'olduser', display_name: 'Old Friend', theme: 'ocean'}}];
    await go('/account/', 'guest', true);
    await page.evaluate(() => { localStorage.setItem('oidc_access_token', 'stale'); localStorage.setItem('oidc_refresh_token', 'r1'); }); await go('/account/'); await page.locator('#name', {hasText: 'Old Friend'}).waitFor();
    assert.equal(grants[0].refresh_token, 'r1'); assert.equal(await page.evaluate(() => localStorage.getItem('oidc_refresh_token')), 'r2');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.setItem('oidc_state', 's1'); sessionStorage.setItem('oidc_pkce_verifier', 'v1'); }); await go('/account/?code=c1&state=s1'); await page.locator('#name', {hasText: 'Old Friend'}).waitFor();
    assert.equal(grants.at(-1).code_verifier, 'v1'); assert.equal(new URL(page.url()).search, '');
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); }); const n = grants.length; await go('/account/?code=c1&state=wrong', 'guest'); assert.equal(grants.length, n, 'a wrong state sends nothing');
    assert.equal(w.sent.length, 0); await page.unroute(A + '**');
  });
  await step('less motion', async () => {
    await page.emulateMedia({reducedMotion: 'reduce'}); world(state); await go('/account/'); await open('discord'); assert.ok(await page.evaluate(() => parseFloat(getComputedStyle(document.querySelector('#discord .pad')).animationDuration) < .01));
  });
  assert.equal(await page.evaluate(() => window.hacked), undefined);
  assert.deepEqual([...new Set(errors)], []);
  if (problems.length) throw Error(problems.length + ' problems\n' + problems.join('\n'));
  console.log('PASS account');
}).catch(e => { console.error(e.message, e.stack?.split('\n').filter(l => /account\.cjs/.test(l)).slice(0, 3).join('\n')); process.exitCode = 1; });

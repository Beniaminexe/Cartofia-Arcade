// The island drifts a little, so clicks on it are forced: Playwright waits for things to stand still.
// The map behind the corner button: what is lit and why, keyboard, Escape, Back, and going somewhere.
const assert = require('node:assert/strict');
const { fixture, account, delay } = require('./browser.cjs');
const shots = process.env.SHOTS;
const iso = hours => new Date(Date.now() - hours * 3600000).toISOString();
const busy = {
  '/api/online': { count: 7 }, '/api/online/games': { games: { ludo: 3, rummy: 2, unknown: 9 } },
  '/api/minecraft/worlds': { hub: { open: true }, worlds: [{ id: 'public', state: 'awake', players: 2 }, { id: 'main', state: 'asleep', players: null }] },
  '/api/minecraft/info': { running: false },
  '/api/forum/threads': { threads: [{ id: 1, title: 'x', created_at: iso(3), last_post_at: iso(2), reply_count: 1, author: { username: 'dan' } }] },
  '/api/homepage/feed': { items: [{ icon: '📦', text: '3 files added to the archive' }] },
};
const quiet = { '/api/online/games': { games: {} }, '/api/minecraft/info': { running: false }, '/api/forum/threads': { threads: [{ id: 1, title: 'x', last_post_at: iso(60) }] } };
const member = { ...account, can_view_archive: false };
const cases = {
  guest: [{ api: busy }, { arcade: '5 playing', minecraft: '2 online', forum: 'New posts today', home: "You're here", you: '' }],
  quiet: [{ api: quiet }, { arcade: '', minecraft: '', forum: '', home: "You're here", you: '' }],
  down: [{ down: true }, { arcade: '', minecraft: '', forum: '', home: "You're here", you: '' }],
  member: [{ api: quiet, user: member }, { arcade: '', minecraft: '', forum: '', home: "You're here", you: 'Signed in' }],
  archive: [{ api: busy, user: account }, { arcade: '5 playing', minecraft: '2 online', forum: 'New posts today', home: "You're here", you: 'Signed in', archive: '3 new files' }],
};
fixture(async (ctx, state) => {
  const failures = [], page = await ctx.newPage(), errors = [], pictures = [];
  page.setDefaultTimeout(5000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (/\/assets\/(map|members)\//.test(r.url())) pictures.push(r.url()); });
  state.wait = 10;
  const isOpen = () => page.evaluate(() => !!document.querySelector('.wmap[open]'));
  for (const [who, [setup, want]] of Object.entries(cases)) {
    Object.assign(state, { user: null, down: false, api: {} }, setup);
    for (const [width, height] of [[360, 640], [390, 844], [768, 1024], [844, 390], [1024, 768], [1440, 900]]) {
      await page.goto('about:blank');
      await page.setViewportSize({ width, height });
      pictures.length = 0;
      await page.goto('/');
      await delay(150);
      const before = pictures.filter(url => url.includes('/map/')).length;
      await page.locator('.mapb').click();
      await page.locator('.wmap[open]').waitFor();
      await delay(1300);
      if (before) failures.push('map pictures loaded before it was opened');
      const seen = await page.evaluate(() => {
        const labels = [...document.querySelectorAll('.wmap .pl span')].map(e => [e.parentNode.dataset.p, e.getBoundingClientRect()]), hits = [];
        const head = document.querySelector('.wmap .mh').getBoundingClientRect();
        labels.forEach(([a, r], i) => {
          if (r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight) hits.push(a + ' off screen');
          if (r.top < head.bottom && r.right > document.querySelector('.wmap .mh button').getBoundingClientRect().left) hits.push(a + ' under Close');
          labels.slice(i + 1).forEach(([b, q]) => { if (r.left < q.right - 1 && q.left < r.right - 1 && r.top < q.bottom - 1 && q.top < r.bottom - 1) hits.push(a + ' on ' + b); });
        });
        return { hits, words: Object.fromEntries([...document.querySelectorAll('.wmap .pl')].map(e => [e.dataset.p, e.querySelector('small').textContent])),
          lit: [...document.querySelectorAll('.wmap .glow.lit')].map(e => e.dataset.l).sort().join(), lost: document.querySelector('.wmap .lost').textContent, over: document.documentElement.scrollWidth - innerWidth };
      });
      const issues = [...seen.hits];
      try { assert.deepEqual(seen.words, want); } catch { issues.push(JSON.stringify(seen.words)); }
      const lit = Object.keys(want).filter(key => key !== 'home' && want[key]).sort().join();
      if (seen.lit !== lit) issues.push(`lit ${seen.lit}, not ${lit}`);
      if (!!seen.lost !== (who === 'down')) issues.push('outage note: ' + seen.lost);
      if (seen.over > 0) issues.push('sideways');
      if (issues.length) failures.push(`${who} ${width}x${height}: ${issues.join('; ')}`);
      if (shots) await page.screenshot({ path: `${shots}/map-${who}-${width}.png` });
    }
    if (who === 'guest') assert.ok(!/archive/i.test(await page.content()), 'archive in the page');
  }
  // Keyboard: open, stay inside, Escape, and the focus goes back to the button.
  Object.assign(state, { user: null, down: false, api: busy });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/forum/');
  await page.goto('/arcade/');
  await page.locator('.mapb').focus();
  await page.keyboard.press('Enter');
  await page.locator('.wmap[open]').waitFor();
  assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Close');
  for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement.closest('.wmap')), 'focus left the map'); }
  await page.keyboard.press('Escape');
  await delay(500);
  assert.equal(await isOpen(), false);
  assert.equal(await page.evaluate(() => document.activeElement.className), 'mapb');
  assert.equal(await page.evaluate(() => history.state), null);
  // Back closes the map and stays on the page. The next Back leaves it.
  await page.locator('.mapb').click();
  await page.locator('.wmap[open]').waitFor();
  await page.evaluate(() => history.back());
  await delay(500);
  assert.equal(await isOpen(), false);
  assert.equal(new URL(page.url()).pathname, '/arcade/');
  // Going somewhere, and one Back to return.
  await page.locator('.mapb').click();
  await delay(500);
  await page.locator('.pl[data-p="minecraft"]').click({ force: true });
  await page.waitForURL('**/minecraft/');
  await page.evaluate(() => history.back());
  await page.waitForURL('**/arcade/');
  await delay(300);
  await page.locator('.mapb').click();
  await delay(500);
  await page.locator('.pl[data-p="arcade"]').click({ force: true });
  await delay(500);
  assert.equal(await isOpen(), false, 'choosing the page you are on closes the map');
  // A member goes to the profile. With reduced motion nothing moves and it still works.
  state.user = member;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await page.waitForSelector('[data-logout]', { state: 'attached' });
  await page.locator('.mapb').click();
  await page.locator('.wmap .glow[data-l="you"].lit').waitFor();
  assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0);
  await page.locator('.pl[data-p="you"]').click({ force: true });
  await page.waitForURL('**/account/profile/');
  if (errors.length) failures.push(...errors);
  if (failures.length) throw Error(failures.join('\n'));
  console.log('PASS map');
}).catch(e => { console.error(e.message); process.exitCode = 1; });

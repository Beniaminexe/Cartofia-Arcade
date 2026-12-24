// Home and arcade with a busy, quiet, broken and slow API, for every kind of visitor.
const assert = require('node:assert/strict');
const { fixture, account, delay } = require('./browser.cjs');
const iso = hours => new Date(Date.now() - hours * 3600000).toISOString();
const evil = '<img src=x onerror="window.hacked=1">';
const thread = (id, title, hours) => ({ id, title, created_at: iso(hours + 1), last_post_at: iso(hours), reply_count: 2, author: { username: 'dan', display_name: evil } });
const busy = {
  '/api/online': { count: 7 }, '/api/online/games': { games: { ludo: 3, rummy: 2, [evil]: 9 } },
  '/api/homepage/feed': { items: [{ icon: '🎮', text: evil + ' played today' }, { icon: '📦', text: '1 file added to the archive' }] },
  '/api/minecraft/worlds': { hub: { open: true }, worlds: [{ id: 'public', state: 'awake', players: 2 }, { id: 'main', state: 'asleep', players: null }] },
  '/api/minecraft/info': { version: evil, running: false },
  '/api/forum/threads': { threads: [thread(9, evil, 2), thread(8, 'A much longer title that has to wrap onto a second and even a third line on a phone', 30)] },
  '/api/arcade/games': [{ slug: 'snake', primary_metric: 'best_score', score_label: 'Score', top: [{ username: 'dan', display_name: evil, value: 1240 }] }],
  '/api/ludo/leaderboard': { entries: [{ username: 'mara', display_name: 'Mara', wins: 3 }] },
  '/api/arcade/stats/me': { games: [{ game: 'ludo', total_sessions: 2, last_played: iso(5) }] },
};
const quiet = { '/api/online': { count: 1 }, '/api/minecraft/info': { running: false }, '/api/arcade/games': [] };
const member = { ...account, can_view_archive: false };
const cases = {
  guest: { api: busy }, 'guest, quiet': { api: quiet }, down: { down: true }, slow: { api: busy, slow: 700 },
  member: { api: busy, user: member }, admin: { api: busy, user: { ...member, is_admin: true } }, 'archive member': { api: busy, user: account },
};
fixture(async (ctx, state) => {
  const failures = [], page = await ctx.newPage();
  let errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|status of 503/.test(m.text())) errors.push(m.text()); });
  state.wait = 10;
  for (const [who, setup] of Object.entries(cases)) {
    Object.assign(state, { user: null, down: false, slow: 0, api: {} }, setup);
    for (const path of ['/', '/arcade/']) for (const width of who === 'guest' ? [320, 360, 390, 768, 1024, 1440] : [390, 1440]) {
      errors = [];
      await page.setViewportSize({ width, height: width < 768 ? 740 : 900 });
      await page.goto(path, { waitUntil: 'domcontentloaded' });
      await delay(who === 'slow' ? 2400 : 900);
      const seen = await page.evaluate(() => {
        document.querySelector('footer').scrollIntoView({ behavior: 'instant' });
        return { over: document.documentElement.scrollWidth - document.documentElement.clientWidth, hacked: window.hacked, injected: document.querySelectorAll('img[src="x"]').length,
          archive: /archive/i.test(document.documentElement.outerHTML), counts: [...document.querySelectorAll('.cnt dd')].map(e => e.textContent).join(), feed: document.querySelector('[data-feed]')?.textContent, tiles: document.querySelectorAll('.tl[data-id]').length };
      });
      const issues = [...errors];
      if (seen.over > 0) issues.push('sideways ' + seen.over);
      if (seen.hacked || seen.injected) issues.push('text became HTML');
      if (seen.archive !== (who === 'archive member')) issues.push('archive in the page: ' + seen.archive);
      if (path === '/') {
        const want = { down: null, 'guest, quiet': '1,0,Asleep' }[who];
        if (want !== null && seen.counts !== (want || '7,5,2 online')) issues.push('counters ' + seen.counts);
        if (who === 'down' && !/can't be reached/.test(seen.feed)) issues.push('no word about the outage');
      } else if (seen.tiles !== 16) issues.push(seen.tiles + ' games');
      if (issues.length) failures.push(`${who} ${path} ${width}: ${issues.join('; ')}`);
    }
  }
  Object.assign(state, { user: null, down: false, slow: 0, api: busy });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/arcade/');
  for (const href of await page.locator('.tl[data-id]').evaluateAll(list => list.map(a => a.getAttribute('href')))) {
    assert.equal((await ctx.request.get(href)).status(), 200, href);
  }
  await page.locator('.finder input').fill('ludo');
  assert.equal(await page.locator('.tl').count(), 1);
  await page.locator('.finder input').fill('');
  await page.locator('.pk').click();
  await page.locator('.land').waitFor();
  assert.match(await page.locator('.land a').getAttribute('href'), /\/arcade\/[\w-]+\/$/);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.land').count(), 0);
  // Old links to parts of the home page.
  for (const id of ['tab-messages', 'tab-arcade', 'about', 'how', 'explore']) { await page.goto('/#' + id); assert.ok(await page.locator('#' + id).count(), id); }
  // Reduced motion: nothing moves, everything works.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await delay(600);
  assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0);
  await page.locator('.words button').nth(1).click();
  assert.equal(await page.locator('.cap .btn').getAttribute('href'), '/minecraft/');
  if (failures.length) throw Error(failures.join('\n'));
  console.log('PASS home and arcade');
}).catch(e => { console.error(e.message); process.exitCode = 1; });

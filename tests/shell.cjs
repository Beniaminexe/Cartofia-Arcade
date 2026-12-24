// The shared header and bottom bar on every normal page, for each kind of visitor and at each width.
// The profile editor sends guests to sign in, and the trophy page needs a fuller answer than the fixture gives.
const assert = require('node:assert/strict');
const { fixture, account, pages, delay } = require('./browser.cjs');
const shots = process.env.SHOTS;
const only = process.env.ONLY?.split(',');
const site = pages.filter(p => !/^\/arcade\/[^/]+\/$/.test(p) && p !== '/admin/' && p !== '/achievements/' && p !== '/account/profile/' && (!only || only.includes(p)));
const sizes = [[320,568],[360,740],[390,844],[768,1024],[1024,768],[1440,900]];
const viewers = {
  guest: { user: null },
  member: { user: { ...account, can_view_archive: false } },
  admin: { user: { ...account, can_view_archive: false, is_admin: true } },
  archive: { user: { ...account } },
  down: { user: null, down: true },
};
function inspect() {
  const issues = [], w = document.documentElement.clientWidth, wide = innerWidth >= 1024;
  const seen = s => [...document.querySelectorAll(s)].filter(e => e.getClientRects().length);
  if (document.documentElement.scrollWidth > w + 1) issues.push('sideways ' + document.documentElement.scrollWidth);
  const dock = seen('.dock')[0], bar = seen('header.nav')[0];
  if (!bar) return ['no header'];
  if (wide === !!dock) issues.push('bottom bar ' + !!dock);
  if (seen('.nav .nav-links').length !== (wide ? 1 : 0)) issues.push('header links');
  if (seen('.mapb').length !== 1) issues.push('map button');
  const parts = seen('header.nav .nav-brand, header.nav .notif-bell, header.nav .nav-avatar, header.nav .nav-signin, header.nav .nav-links').map(e => e.getBoundingClientRect());
  parts.forEach((a, i) => {
    if (a.left < 0 || a.right > w) issues.push('header part off the page');
    parts.slice(i + 1).forEach(b => { if (a.left < b.right - 1 && b.left < a.right - 1) issues.push('header parts overlap'); });
  });
  scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  if (dock) {
    const edge = dock.getBoundingClientRect().top;
    const last = seen('footer.site-footer a, footer.foot a, main a, main button').map(e => e.getBoundingClientRect()).filter(r => r.height > 2 && r.bottom > edge + 1 && r.top < innerHeight);
    if (last.length) issues.push(last.length + ' links under the bottom bar at the end of the page');
  }
  scrollTo({ top: 0, behavior: 'instant' });
  return issues;
}
fixture(async (ctx, state) => {
  const failures = [], page = await ctx.newPage();
  let errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|status of (401|404|503)|WebSocket/.test(m.text())) errors.push(m.text()); });
  state.wait = 10;
  state.api = { '/api/online': { count: 3 } };
  for (const [who, setup] of Object.entries(viewers)) {
    Object.assign(state, { user: null, down: false }, setup);
    for (const path of who === 'guest' || who === 'archive' ? site : site.slice(0, 40).filter(p => ['/', '/arcade/', '/forum/', '/account/'].includes(p))) {
      for (const [width, height] of who === 'guest' ? sizes : [[390,844],[1440,900]]) {
        errors = [];
        await page.setViewportSize({ width, height });
        await page.goto(path, { waitUntil: 'domcontentloaded' });
        await delay(550);
        const issues = [...await page.evaluate(inspect), ...errors];
        const has = await page.evaluate(() => ({ member: document.querySelectorAll('[data-member-only]').length, admin: document.querySelectorAll('.nav-admin').length, plant: document.documentElement.dataset.plant, signin: !!document.querySelector('.nav-signin')?.getClientRects().length }));
        if (!!has.member !== (who === 'archive')) issues.push('archive links ' + has.member);
        if (!!has.admin !== (who === 'admin')) issues.push('admin link ' + has.admin);
        if (who === 'guest' && !has.signin) issues.push('no sign in');
        if (who !== 'guest' && has.signin) issues.push('sign in shown');
        if (who !== 'down' && has.plant !== 'few') issues.push('plant ' + has.plant);
        if (issues.length) failures.push(`${who} ${path} ${width} ${issues.join(', ')}`);
        if (shots) await page.screenshot({ path: `${shots}/${who}-${path.replace(/\W+/g, '_')}-${width}.png` });
      }
    }
    console.log(who, 'checked');
  }

  if (!only) {
    // Install and Admin live in the account menu where there is no menu button.
    Object.assign(state, { down: false, user: { ...account, is_admin: true } });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/forum/');
    await page.waitForSelector('[data-logout]', { state: 'attached' });
    await page.locator('[data-account-toggle]').click();
    assert.ok(await page.locator('.account-item.is-admin').isVisible(), 'admin in the menu');
    await page.locator('[data-install]').click();
    assert.ok(await page.locator('.site-menu-install-help').isVisible(), 'install help');
    await page.locator('.site-menu-close').click();
    await page.locator('.notif-bell').click();
    const box = await page.locator('.notif-pop').boundingBox();
    assert.ok(box.x >= 0 && box.x + box.width <= 390, 'notifications fit');
    await page.keyboard.press('Escape');
    // Plant: the count includes you.
    for (const [count, plant] of [[0,'quiet'],[1,'quiet'],[2,'few'],[4,'few'],[5,'busy'],[40,'busy']]) {
      state.api = { '/api/online': { count } };
      await page.goto('/privacy/');
      await page.waitForFunction(p => (document.documentElement.dataset.plant || 'quiet') === p, plant, { timeout: 3000 });
    }
    await page.goto('/privacy/');
    await page.keyboard.press('Tab');
    assert.equal(await page.evaluate(() => document.activeElement.className), 'shell-skip');
    await page.keyboard.press('Enter');
    assert.equal(await page.evaluate(() => document.activeElement.tagName), 'MAIN');
  }
  if (failures.length) throw Error(failures.length + ' problems\n' + failures.join('\n'));
  console.log('PASS shell on', site.length, 'pages');
}).catch(e => { console.error(e.message); process.exitCode = 1; });

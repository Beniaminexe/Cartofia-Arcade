const assert = require('node:assert/strict');
const {fixture, account, pages, delay} = require('./browser.cjs');
const measure = process.argv.includes('--measure');
const core = ['/','/arcade/','/minecraft/','/forum/','/account/','/archive/'];

function observe() {
  const events = window.navEvents = {};
  const start = performance.now.bind(performance);
  new MutationObserver(() => {
    const button = document.querySelector('[data-account-toggle]');
    if (!button) return;
    events.button ??= start();
    if (button.textContent==='RI' || button.querySelector('img')) events.preview ??= start();
    if (document.querySelector('.account-name')?.textContent==='River Bank') events.ready ??= start();
    if (document.querySelector('.account-name')?.textContent==='Guest') events.guest = true;
    if (document.querySelector('.nav-admin')) events.admin = true;
  }).observe(document,{childList:true,subtree:true});
}
function metrics() {
  const entries = [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')];
  const calls = entries.map(e=>new URL(e.name).pathname).filter(p=>p.startsWith('/api/'));
  const count = path => calls.filter(p=>p===path).length;
  return {auth:count('/api/auth/me'),profile:count('/api/profile/me'),api:calls.length,
    bytes:entries.reduce((sum,e)=>sum+e.transferSize,0), ...window.navEvents};
}
fixture(async (ctx,state) => {
  await ctx.addInitScript(observe);
  const page = await ctx.newPage();
  page.setDefaultTimeout(4500);
  const failures = [];
  if (measure) state.wait=400;
  await page.goto('/');
  await page.waitForSelector('[data-logout]', {state:'attached'});
  for (const width of measure ? [390] : [390,1440]) {
    await page.setViewportSize({width,height:width===390?844:900});
    for (const path of measure ? core : pages) {
      try {
        await page.goto(path, {waitUntil:'domcontentloaded'});
        if (path !== '/admin/') await page.waitForSelector('[data-logout]',{state:'attached'});
        await delay(measure ? 1000 : path === '/admin/' ? 600 : 100); // the dashboard reads its session last
        const m = await page.evaluate(metrics);
        if (measure) { console.log(path,JSON.stringify(m)); continue; }
        assert.equal(m.auth,1,'session checks');
        assert.ok(m.profile <= (['/account/','/account/profile/','/u/','/forum/thread/'].includes(path) ? 1 : 0),'extra profile reads');
        assert.ok(!m.guest && !m.admin,'transient guest or admin');
        if (path === '/admin/') continue;
        assert.ok(m.preview-m.button<100, 'slow preview '+JSON.stringify(m));
        assert.ok(m.ready>0,'no verified account');
        if (core.includes(path)) {
          await page.locator('[data-account-toggle]').click();
          await page.locator('[data-logout]').waitFor({state:'visible'});
          await page.keyboard.press('Escape');
          await page.locator('[data-logout]').waitFor({state:'hidden'});
        }
      } catch(e) { failures.push(width+' '+path+' '+e.message.slice(0,210)); }
    }
    console.log(width, 'checked', measure ? core.length : pages.length, 'pages');
  }
  if (failures.length) throw Error(failures.join('\n'));
  if (measure) return;
  state.wait=900;
  state.user={...account,is_admin:true,avatar_url:'/media/profiles/avatars/test.webp'};
  await page.goto('/');
  await page.locator('.nav-admin').waitFor({state:'attached'});
  await page.goto('/arcade/',{waitUntil:'domcontentloaded'});
  await page.locator('[data-account-toggle] img').waitFor({state:'attached',timeout:400});
  assert.equal(await page.locator('.nav-admin,.account-email,[data-logout]').count(),0);
  // The profile pages kept in the tab are what every visitor sees; tests/profile.cjs checks that signing out drops them.
  const storage = await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage].map(s=>Object.entries(s).filter(([k])=>!k.startsWith('cartofia:page:')))));
  for (const key of ['fixture@example.test','is_admin','River Bank','can_view_archive']) assert.ok(!storage.includes(key));
  await page.locator('.nav-admin').waitFor({state:'attached'});
  state.user=null;
  await page.goto('/');
  await page.locator('.account-item.accent').waitFor({state:'attached'});
  assert.equal(await page.locator('.nav-admin,[data-account-toggle] img,[data-logout]').count(),0);
  await page.goto('/arcade/');
  assert.equal(await page.locator('[data-account-toggle] img').count(),0);
  state.user={...account,display_name:'New Person'};
  await page.goto('/');
  await page.locator('[data-logout]').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-account-toggle]').textContent(),'NE');
  await page.locator('[data-account-toggle]').click();
  await page.locator('[data-logout]').click();
  await page.waitForURL('**/');
  await page.locator('.account-item.accent').waitFor({state:'attached'});
  await page.goBack();
  await page.locator('.account-item.accent').waitFor({state:'attached'});
  assert.equal(await page.locator('[data-logout],.nav-admin').count(),0);
  state.status=503;
  await page.goto('/');
  await delay(500);
  assert.equal(await page.locator('.nav-admin,[data-logout],.account-item.accent').count(),0);
  console.log('PASS navigation, expiry, switching, logout, back and unavailable server');
}).catch(e=>{console.error(e);process.exitCode=1});

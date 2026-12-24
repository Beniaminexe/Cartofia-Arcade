// Spud Siege: the page before it, starts, gives a fight, a guest needs no server, keeps the village, and there is a way out.
const assert = require('node:assert/strict');
const { fixture, delay } = require('./browser.cjs');
fixture(async (ctx) => {
  for (const [width, height] of [[390, 844], [844, 390], [1440, 900], [2255, 1100]]) {
    const page = await ctx.newPage(), errors = [], asked = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/\/api\/siege/.test(r.url())) asked.push(r.url()); });
    await page.setViewportSize({ width, height });
    await page.goto('/arcade/spud-siege/');
    await page.evaluate(() => localStorage.clear());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(await page.locator('#sgTro a').count(), 8);
    assert.equal(await page.locator('.sg-mid h1').innerText().then(t => t.replace(/\s+/g, ' ')), 'Spud Siege');
    for (const src of await page.locator('.sgp img').evaluateAll(l => l.map(i => i.src))) assert.equal((await page.request.get(src)).status(), 200, src);
    await page.locator('#preGameStart').click();
    const game = page.frameLocator('.sg-frame');
    await game.locator('#s-fight').waitFor({ state: 'visible', timeout: 15000 });      // a new player lands in the first fight
    const box = await page.locator('.sg-frame').boundingBox();
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, width, height]);
    if (process.env.SHOTS) { await delay(1500); await page.screenshot({ path: `${process.env.SHOTS}/siege-${width}.png` }); }
    // somebody who has won a level gets the village, with a way back to the arcade
    const inside = page.frames().find(f => /game\.html/.test(f.url()));
    await inside.evaluate(() => { const s = SpudStore.state; s.levels[1] = { stars: 3, score: 100 }; s.seq = 1; localStorage.setItem('spud-siege-1', JSON.stringify(s)); });
    await page.reload();
    await page.locator('#preGameStart').click();
    await game.locator('#h-doors').waitFor({ state: 'visible', timeout: 15000 });
    await delay(700);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/siege-home-${width}.png` });
    await game.locator('#h-doors .d-people').click();
    assert.match(await game.locator('#p-pane').innerText(), /house base/i);
    const sign = game.locator('#s-people a', { hasText: 'Sign in' }).first();                // out of the frame, and back to this page
    assert.deepEqual(await sign.evaluate(a => [a.target, a.getAttribute('href')]), ['_top', '/api/auth/start?next=%2Farcade%2Fspud-siege%2F']);
    await page.evaluate(() => history.back());                                       // the phone's back button
    await game.locator('#h-doors').waitFor({ state: 'visible' });
    await game.locator('#h-top a.backbtn').click();
    await page.waitForURL('**/arcade/');
    asked.length = 0;
    assert.deepEqual([errors, asked], [[], []]);
    console.log('OK ' + width + 'x' + height);
    await page.close();
  }
}).catch(e => { console.error(e); process.exitCode = 1; });

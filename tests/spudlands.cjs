// Spudlands: the page before it, the game starts and fills the window, the pictures come, a village is kept, and there is a way out.
const assert = require('node:assert/strict');
const { fixture, delay } = require('./browser.cjs');
fixture(async (ctx) => {
  for (const [width, height] of [[390, 844], [844, 390], [1440, 900], [2255, 1100]]) {
    const page = await ctx.newPage(), errors = [], missing = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('response', r => { if (r.status() === 404 && /spudlands/.test(r.url()) && !/\/api\//.test(r.url())) missing.push(r.url()); });
    await page.setViewportSize({ width, height });
    await page.goto('/arcade/spudlands/');
    await page.evaluate(() => localStorage.clear());
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    assert.equal(await page.locator('#slTro a').count(), 17);
    assert.equal(await page.locator('#slTitle').innerText(), 'Spudlands');
    for (const src of await page.locator('.slp img').evaluateAll(l => l.map(i => i.src))) assert.equal((await page.request.get(src)).status(), 200, src);
    await page.locator('#preGameStart').click();
    const game = page.frameLocator('.sl-frame');
    await game.locator('#attack').waitFor({ state: 'visible', timeout: 20000 });
    const box = await page.locator('.sl-frame').boundingBox();
    assert.deepEqual([box.x, box.y, box.width, box.height], [0, 0, width, height]);
    await delay(1500);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/spudlands-${width}.png` });
    // a trophy that the game tells about is shown by the page
    const inside = page.frames().find(f => /game\.html/.test(f.url()));
    await inside.evaluate(() => { window.parent.postMessage({ spudlands: 'trophies', list: [{ id: 'spudlands_first_win', name: 'Muddy Boots', icon: 'x', rarity: 'common', description: 'Win your first fight in Spudlands.' }] }, location.origin); });
    await page.locator('.gs-toast').first().waitFor({ state: 'visible', timeout: 5000 });
    // the first thing done is kept, and the page says how far it is
    await inside.evaluate(() => { const y = spudlands.yard; y.act({ do: 'collect', id: y.state.base.items.find(i => i[0] === 'heap')[3] }); });
    await delay(400);
    await game.locator('#again').click();
    const out = game.locator('a', { hasText: 'Leave the game' });
    await out.waitFor({ state: 'visible' });
    assert.deepEqual(await game.locator('a', { hasText: 'Sign in' }).evaluate(a => [a.target, a.getAttribute('href')]), ['_top', '/api/auth/start?next=%2Farcade%2Fspudlands%2F']);
    await out.click();
    await page.waitForURL('**/arcade/');
    await page.goto('/arcade/spudlands/');
    assert.match(await page.locator('#slYou').innerText(), /Farmhouse level 1/);
    assert.equal(await page.locator('#preGameStart').innerText(), 'Carry on');
    assert.deepEqual([errors, missing], [[], []]);
    console.log('OK ' + width + 'x' + height);
    await page.close();
  }
});

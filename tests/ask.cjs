// The question in the announcement bar: shown once, answered once, gone, never on a game, and nothing breaks without a server.
const assert = require('node:assert/strict');
const { fixture, delay } = require('./browser.cjs');
const shots = process.env.SHOTS;
fixture(async (ctx, state) => {
  const poll = { id: 7, question: 'Which game would you want next? <b>x</b>', options: ['Kart racing', 'Tower defence', 'Mini golf', 'More levels for the games that are there'] };
  let sent = [], asked = 0, fail = false, answered = false;
  state.api['/api/site/display'] = { revision: 3, announcement: 'Merry Christmas!', maintenance: false, warning: '', featured: [], poll: 7 };
  state.api['/api/site/poll'] = () => { asked++; return [200, { poll: answered ? null : poll }]; };
  state.api['/api/site/poll/7/vote'] = (method, body) => { sent.push([method, JSON.parse(body)]); if (fail) return [503, {}]; answered = true; return [200, { ok: true, shares: [40, 30, 20, 10] }]; };
  for (const [width, height, path] of [[390, 844, '/'], [1440, 900, '/arcade/'], [2255, 1100, '/forum/'], [360, 640, '/minecraft/']]) {
    answered = false; sent = [];
    const page = await ctx.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.setViewportSize({ width, height });
    await page.goto(path);
    await page.evaluate(() => { localStorage.clear(); sessionStorage.clear(); });
    await page.reload();
    const box = page.locator('.ask');
    await box.waitFor();
    assert.equal(await box.locator('p').innerText(), poll.question, 'words, never markup');
    assert.equal(await box.locator('ul button').count(), 4);
    for (const b of await box.locator('button').all()) { const r = await b.boundingBox(); assert.ok(r.height >= 44, 'big enough for a thumb'); }
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    if (shots) await page.screenshot({ path: `${shots}/ask-${width}.png` });
    fail = true;
    await box.locator('ul button').nth(1).click();
    await box.locator('small', { hasText: 'did not get through' }).waitFor();
    fail = false;
    await box.locator('ul button').nth(1).click();
    await box.locator('.mine', { hasText: '30%' }).waitFor();
    assert.deepEqual(sent, [['POST', { option: 1 }], ['POST', { option: 1 }]]);
    if (shots) await page.screenshot({ path: `${shots}/ask-${width}-after.png` });
    await box.waitFor({ state: 'detached', timeout: 9000 });
    assert.equal(await page.locator('#cartofia-notices').count(), 1, 'the announcement stays');
    asked = 0;
    await page.reload(); await delay(900);
    assert.deepEqual([await box.count(), asked], [0, 0], 'gone for good, without asking the server again');
    assert.deepEqual(errors, []);
    console.log('OK ' + width + ' ' + path);
    await page.close();
  }
  answered = false;
  const page = await ctx.newPage();
  await page.goto('/arcade/snake/');
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await delay(1200);
  assert.equal(await page.locator('.ask').count(), 0, 'not on a game');
  await page.goto('/'); await page.locator('.ask .ask-x').click(); await page.locator('.ask').waitFor({ state: 'detached' });
  await page.reload(); await delay(900);
  assert.equal(await page.locator('.ask').count(), 0, '"not now" holds for this visit');
  console.log('OK games stay free, not now');
}).catch(e => { console.error(e); process.exitCode = 1; });

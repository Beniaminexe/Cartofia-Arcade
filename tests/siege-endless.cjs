const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const game = pathToFileURL(resolve(__dirname, '../arcade/spud-siege/game.html')).href;
const saveKey = 'spud-siege-1';

async function checkViewport(browser, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, serviceWorkers: 'block' });
  try {
    await context.route(/^https?:\/\//, route => route.abort());
    await context.routeWebSocket(/^wss?:\/\//, socket => socket.close());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));

    await page.goto(game);
    const originalLevels = await page.evaluate(key => {
      const state = SpudModel.fresh();
      delete state.endless;
      state.cellar = 6;
      state.tiers.baker = state.tiers.spud = 3;
      state.army = {order:['baker','spud'], units:{baker:3, spud:24}, tiers:{baker:3, spud:3}};
      for (let id = 1; id <= 24; id++) {
        state.levels[id] = { stars: id % 2 === 1 ? 3 : 2, score: id % 2 === 1 ? 100 : 60 };
      }
      localStorage.setItem(key, JSON.stringify(state));
      return state.levels;
    }, saveKey);

    const levels = page.locator('#s-levels');
    const road = levels.locator('.road .stone.next');
    const originalBoss = levels.getByRole('button', { name: /^Level 24, .*, 2 of 3 stars$/ });
    const openLevels = async () => {
      await page.reload();
      await page.locator('#h-doors .d-levels').click();
      await originalBoss.waitFor({ state: 'visible' });
      await road.waitFor({ state: 'visible' });
    };

    await openLevels();
    await levels.locator('.stone.next[data-id="25"]').waitFor();
    await levels.locator('.stone.boss.locked[data-id="30"]').waitFor();
    await levels.locator('.stone.locked[data-id="26"]').click();
    assert.equal(await levels.getByRole('dialog').count(), 0);
    const stage25 = await page.evaluate(() => SpudLevels.get(25).name);
    await page.evaluate(() => { const begin = SpudStore.begin; SpudStore.begin = async q => ({...await begin(q), seed:1}); });
    await road.click();
    const attack = levels.getByRole('dialog').getByRole('button', { name: 'Attack', exact: true });
    await levels.getByRole('dialog').getByRole('heading', { name: `25. ${stage25}`, exact: true }).waitFor();
    await attack.click();
    const setup = page.locator('#s-fight.setup #setup');
    await setup.getByRole('heading', { name: stage25, exact: true }).waitFor();
    await setup.getByRole('button', { name: 'Fight', exact: true }).waitFor();

    if (width === 390) {
      await page.click('#fight');
      await page.click('#speed');
      await page.click('#speed');
      await page.locator('#result').waitFor({timeout: 70000});
      console.log(await page.locator('#result').innerText());
      await page.getByRole('button',{name:'Level 26',exact:true}).click({timeout:4000});
      await levels.getByRole('heading',{name:/^26\./}).waitFor({timeout:4000});
      assert.equal(await page.evaluate(() => SpudStore.state.endless),1);
    } else {
      await page.evaluate(key => {
        const state = JSON.parse(localStorage.getItem(key));
        state.endless = 1;
        localStorage.setItem(key, JSON.stringify(state));
      }, saveKey);
    }
    await openLevels();
    assert.deepEqual(await page.evaluate(() => SpudStore.state.levels), originalLevels);
    await levels.locator('.stone.done[data-id="25"] .cleared').waitFor();
    await levels.locator('.stone.next[data-id="26"]').waitFor();
    const stage26 = await page.evaluate(() => SpudLevels.get(26).name);
    await road.click();
    await levels.getByRole('dialog').getByRole('heading', { name: `26. ${stage26}`, exact: true }).waitFor();
    await attack.waitFor();
    assert.deepEqual(errors, []);
    console.log(`OK ${width}x${height}`);
  } finally {
    await context.close();
  }
}

async function main() {
  const browser = await chromium.launch({
    channel: 'chrome',
    args: ['--mute-audio', '--disable-background-networking', '--host-resolver-rules=MAP * ~NOTFOUND'],
  });
  try {
    for (const [width, height] of [[390, 844], [1440, 900]]) {
      await checkViewport(browser, width, height);
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

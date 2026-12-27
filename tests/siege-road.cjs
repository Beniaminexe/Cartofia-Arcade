const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const game = require('node:url').pathToFileURL(require('node:path').resolve(__dirname, '../arcade/spud-siege/game.html')).href;

(async () => {
  const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await page.route(/^https?:/, r => r.abort());
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
    await page.goto(game);
    for (const id of [24,25,30,31,300025,10025]) {
      await page.evaluate(id => {
        const s = SpudModel.fresh();
        for (let i = 1; i < Math.min(id,25); i++) s.levels[i] = {stars:2,score:60};
        s.endless = Math.max(0,id-25);
        localStorage.setItem('spud-siege-1',JSON.stringify(s));
      }, id);
      await page.reload();
      await page.click('#h-doors .d-levels');
      const current = page.locator('.road .next[data-id="'+id+'"]');
      await current.waitFor();
      const box = await current.boundingBox();
      assert.ok(box.y > 50 && box.y + box.height < 844);
      if (id === 24) assert.equal(await page.locator('.stone').count(),24);
      if (id === 30) assert.match(await current.getAttribute('class'), /boss/);
      if (id === 300025) {
        await page.locator('.road').evaluate(e => { e.scrollTop = 0; });
        await page.waitForTimeout(200);
        assert.ok(await page.locator('.road').evaluate(e => e.scrollTop > 0));
        await page.reload();
        await page.click('#h-doors .d-levels');
        await current.waitFor();
      }
      await current.focus();
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(()=>+document.activeElement.dataset.id),id-1);
      if (id > 25) {
        await page.keyboard.press('Enter');
        assert.equal(await page.getByRole('dialog').count(),0);
      }
      if (id === 10025) {
        await current.click();
        await page.setViewportSize({width:844,height:390});
        await page.waitForTimeout(350);
        await page.getByRole('heading',{name:/^10025\./}).waitFor();
        await page.keyboard.press('Escape');
        await page.locator('.road').evaluate(e => { e.scrollTop = 0; });
        await page.waitForTimeout(200);
        await page.locator('.stone[data-id="1"]').click();
        await page.getByRole('heading',{name:/^1\./}).waitFor();
        assert.ok(await page.locator('.stone').count() <= 60);
      }
      assert.deepEqual(errors,[]);
      console.log('Map OK at level',id);
    }
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });

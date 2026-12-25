const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const game = require('node:url').pathToFileURL(require('node:path').resolve(__dirname, '../arcade/spud-siege/game.html')).href;
(async () => {
  const browser = await chromium.launch({channel:'chrome', args:['--mute-audio']});
  try {
    for (const [width,height] of [[390,844],[844,390],[1440,900]]) {
      const page = await browser.newPage({viewport:{width,height},hasTouch:width<1000});
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on('pageerror', e => errors.push(String(e)));
      await page.route(/^https?:/,r=>r.abort());
      await page.goto(game);
      await page.evaluate(()=>{
        const s = SpudModel.fresh();
        s.levels[1]={stars:2,score:60}; s.seq=1;
        localStorage.setItem('spud-siege-1',JSON.stringify(s));
      });
      await page.reload();
      await page.click('#h-doors .d-build');
      const stage = page.locator('.bs-stage');
      await stage.focus();
      const key = k => page.keyboard.press(k);
      await key('Enter'); await key('Enter');
      for(let n=0;n<14;n++) await key('ArrowLeft');
      for(let n=0;n<14;n++) await key('ArrowUp');
      await key('Enter');
      await page.waitForFunction(()=>SpudStore.state.base.items.some(q=>q[0]==='cellar'&&q[1]===2&&q[2]===3),null,{timeout:4000});
      await page.waitForTimeout(280);
      if(process.env.SIEGE_SHOTS) await page.screenshot({path:'../garden-'+width+'.png'});
      await page.reload();
      assert.deepEqual(await page.evaluate(()=>SpudStore.state.base.items.find(q=>q[0]==='cellar')),['cellar',2,3]);
      assert.deepEqual(errors,[]);
      console.log('Saved corner at',width,height);
      await page.close();
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});

// Maze Chase: starts, arrow keys eat pellets, pause button freezes the run, phone joystick layer, keys do not scroll, no page errors.
const { fixture, delay } = require('./browser.cjs');

const SIZES = [[390, 844], [1440, 900]];

fixture(async (ctx) => {
  const failures = [];
  const check = (name, fn) => Promise.resolve().then(fn).then(
    detail => { console.log('OK ' + name + (detail ? ': ' + detail : '')); },
    err => {
      failures.push(name);
      console.log('FAIL ' + name + ': ' + String(err && err.message || err).split('\n')[0]);
    }
  );

  for (const [width, height] of SIZES) {
    const tag = width + 'x' + height;
    const phone = width <= 980;
    const errors = [];
    let page = null, setup = null;

    try {
      try {
        page = await ctx.newPage();
        page.on('pageerror', e => errors.push(e.message || String(e)));
        await page.setViewportSize({ width, height });
        await page.goto('/arcade/maze-chase/', { waitUntil: 'domcontentloaded' });
        await page.locator('#preGameStart').waitFor({ state: 'visible', timeout: 15000 });
      } catch (e) { setup = e; }

      await check(tag + ' starting works', async () => {
        if (setup) throw setup;
        await page.locator('#preGameStart').click({ timeout: 15000 });
        await page.waitForFunction(() => document.getElementById('state').textContent.trim() === 'Live', null, { timeout: 5000 });
        const s = await page.evaluate(() => ({
          state: document.getElementById('state').textContent.trim(),
          preHidden: getComputedStyle(document.getElementById('preGame')).display === 'none',
          pageShown: getComputedStyle(document.getElementById('gamePage')).display !== 'none',
          headerShown: getComputedStyle(document.getElementById('gameHeader')).display !== 'none',
          overlayHidden: getComputedStyle(document.getElementById('overlay')).display === 'none',
          score: document.getElementById('score').textContent.trim(),
          pellets: document.getElementById('pellets').textContent.trim()
        }));
        if (!s.preHidden) throw Error('pre-game screen still shown');
        if (!s.pageShown || !s.headerShown) throw Error('game page or header hidden');
        if (!s.overlayHidden) throw Error('start overlay still shown');
        if (s.state !== 'Live') throw Error('state is ' + s.state);
        if (!(Number(s.pellets) > 0)) throw Error('pellet counter is ' + s.pellets);
        return 'state ' + s.state + ', overlay hidden, score ' + s.score + ', pellets ' + s.pellets;
      });

      await check(tag + ' pause button freezes the board', async () => {
        if (setup) throw setup;
        await page.keyboard.press('ArrowLeft');
        await page.waitForFunction(() => Number(document.getElementById('score').textContent) > 0, null, { timeout: 5000 });
        const clicked = await page.evaluate(() => {
          const btn = document.getElementById('pause-btn');
          if (!btn) return false;
          btn.click();
          return true;
        });
        if (!clicked) throw Error('no #pause-btn');
        await page.waitForFunction(() => document.getElementById('state').textContent.trim() === 'Paused', null, { timeout: 5000 });
        const snap = () => page.evaluate(() => {
          const overlay = document.getElementById('overlay');
          return {
            state: document.getElementById('state').textContent.trim(),
            overlayText: overlay.textContent.trim(),
            overlayShown: getComputedStyle(overlay).display !== 'none',
            score: Number(document.getElementById('score').textContent),
            headerScore: Number(document.getElementById('headerScore').textContent),
            pellets: Number(document.getElementById('pellets').textContent)
          };
        });
        const a = await snap();
        if (a.overlayText !== 'Paused' || !a.overlayShown) throw Error('overlay is "' + a.overlayText + '" shown=' + a.overlayShown);
        await delay(900);
        const b = await snap();
        if (b.state !== 'Paused') throw Error('state after 900ms is ' + b.state);
        if (b.score !== a.score || b.headerScore !== a.headerScore || b.pellets !== a.pellets) {
          throw Error('changed while paused: score ' + a.score + ' -> ' + b.score + ', pellets ' + a.pellets + ' -> ' + b.pellets);
        }
        await page.locator('#start-btn').click({ timeout: 5000 });
        await page.waitForFunction(() => document.getElementById('state').textContent.trim() === 'Live', null, { timeout: 5000 });
        return 'Paused 900ms: score ' + a.score + ' -> ' + b.score + ', pellets ' + a.pellets + ' -> ' + b.pellets + '; resumed';
      });

      await check(tag + ' score or pellets change after arrow keys', async () => {
        if (setup) throw setup;
        const hud = () => page.evaluate(() => ({
          score: Number(document.getElementById('score').textContent),
          pellets: Number(document.getElementById('pellets').textContent),
          state: document.getElementById('state').textContent.trim()
        }));
        const before = await hud();
        const t0 = Date.now();
        await page.keyboard.press('ArrowLeft');
        await delay(900);
        await page.keyboard.press('ArrowRight');
        await delay(1100);
        await page.keyboard.press('ArrowUp');
        await delay(400);
        const after = await hud();
        const secs = ((Date.now() - t0) / 1000).toFixed(1);
        if (after.score === before.score && after.pellets === before.pellets) {
          throw Error('unchanged after ' + secs + 's: score ' + before.score + ', pellets ' + before.pellets + ' (' + after.state + ')');
        }
        return 'after ' + secs + 's: score ' + before.score + ' -> ' + after.score + ', pellets ' + before.pellets + ' -> ' + after.pellets + ' (' + after.state + ')';
      });

      await check(tag + (phone ? ' joystick is visible' : ' joystick hidden on desktop'), async () => {
        if (setup) throw setup;
        const j = await page.evaluate(() => {
          const layer = document.querySelector('.inframe-joystick');
          if (!layer) return null;
          const r = layer.getBoundingClientRect();
          const frame = document.querySelector('.board-frame');
          return {
            display: getComputedStyle(layer).display,
            width: Math.round(r.width),
            height: Math.round(r.height),
            hasBase: !!document.getElementById('joy-base'),
            hasThumb: !!document.getElementById('joy-thumb'),
            inside: !!(frame && frame.contains(layer))
          };
        });
        if (!j) throw Error('no .inframe-joystick');
        if (phone) {
          if (j.display === 'none') throw Error('joystick layer display none at ' + tag);
          if (!(j.width > 0 && j.height > 0)) throw Error('joystick layer size ' + j.width + 'x' + j.height);
          if (!j.hasBase || !j.hasThumb) throw Error('joystick base or thumb missing');
          if (!j.inside) throw Error('joystick layer not inside board frame');
          return 'touch layer display ' + j.display + ', ' + j.width + 'x' + j.height + ' over board';
        }
        if (j.display !== 'none') throw Error('joystick layer display ' + j.display + ' at ' + tag);
        return 'touch layer display none';
      });

      await check(tag + ' keys do not scroll the page', async () => {
        if (setup) throw setup;
        await page.evaluate(() => {
          document.documentElement.style.scrollBehavior = 'auto';
          const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
          window.scrollTo(0, Math.floor(max / 2));
        });
        await delay(50);
        const before = await page.evaluate(() => ({
          x: window.scrollX,
          y: window.scrollY,
          max: Math.max(0, document.documentElement.scrollHeight - window.innerHeight)
        }));
        for (const key of ['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight']) {
          await page.keyboard.press(key);
          await delay(60);
        }
        await delay(250);
        const after = await page.evaluate(() => ({ x: window.scrollX, y: window.scrollY }));
        if (after.x !== before.x || after.y !== before.y) {
          throw Error('scroll moved ' + before.x + ',' + before.y + ' -> ' + after.x + ',' + after.y);
        }
        const room = before.max > 0 ? 'page scrollable by ' + Math.round(before.max) + 'px, held at y=' + Math.round(before.y) : 'page fits viewport';
        return 'scroll ' + before.x + '/' + before.y + ' unchanged (' + room + ')';
      });

      await check(tag + ' no page errors', async () => {
        const parts = [];
        if (setup) parts.push(String(setup && setup.message || setup).split('\n')[0]);
        if (errors.length) parts.push(errors.join('; '));
        if (parts.length) throw Error(parts.join('; '));
        return 'none';
      });
    } finally {
      if (page) await page.close().catch(() => {});
    }
  }

  if (failures.length) process.exitCode = 1;
}).catch(e => {
  console.error(String(e && e.message || e).split('\n')[0]);
  process.exitCode = 1;
});

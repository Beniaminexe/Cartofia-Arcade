// Pip Dash: no sideways scroll, starts and runs, hudDist grows, stage fills the window, pause and resume panels, no page errors.
const { fixture } = require('./browser.cjs');

const SIZES = [[390, 844], [844, 390], [1440, 900], [2576, 1110]];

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
    const errors = [];
    let page = null, setup = null;

    try {
      try {
        page = await ctx.newPage();
        page.on('pageerror', e => errors.push(e.message || String(e)));
        await page.setViewportSize({ width, height });
        await page.goto('/arcade/pip-dash/', { waitUntil: 'domcontentloaded' });
        await page.waitForFunction(() => !!window.PipDash && !!window.PipDash.run(), null, { timeout: 15000 });
        await page.locator('#preGameStart').waitFor({ state: 'visible', timeout: 15000 });
      } catch (e) { setup = e; }

      await check(tag + ' no sideways scroll', async () => {
        if (setup) throw setup;
        const m = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: window.innerWidth }));
        if (m.sw > m.iw) throw Error('scrollWidth ' + m.sw + ' > innerWidth ' + m.iw);
        return 'scrollWidth ' + m.sw + ' <= innerWidth ' + m.iw;
      });

      if (!setup) {
        try {
          await page.locator('#preGameStart').click({ timeout: 15000 });
          await page.waitForFunction(() => window.PipDash.state() === 'play' && document.getElementById('count').hidden, null, { timeout: 15000 });
        } catch (e) { setup = e; }
      }

      await check(tag + ' hudDist grows while running', async () => {
        if (setup) throw setup;
        const read = () => page.evaluate(() => {
          const text = document.getElementById('hudDist').textContent;
          const digits = text.match(/\d+/g);
          return { text: text.trim(), n: digits ? Number(digits.join('')) : NaN };
        });
        const before = await read();
        if (!Number.isFinite(before.n)) throw Error('unreadable #hudDist "' + before.text + '"');
        await page.waitForFunction(start => {
          const el = document.getElementById('hudDist');
          const digits = el && el.textContent.match(/\d+/g);
          return !!digits && Number(digits.join('')) > start;
        }, before.n, { timeout: 10000 });
        const after = await read();
        if (!(after.n > before.n)) throw Error('#hudDist ' + before.text + ' -> ' + after.text);
        return before.text + ' -> ' + after.text;
      });

      await check(tag + ' stage is at least 90% of window width', async () => {
        if (setup) throw setup;
        const m = await page.evaluate(() => {
          const r = document.getElementById('stage').getBoundingClientRect();
          return { w: r.width, iw: window.innerWidth };
        });
        const pct = m.w / m.iw * 100;
        if (!(m.w >= m.iw * 0.9)) throw Error('#stage ' + Math.round(m.w) + 'px = ' + pct.toFixed(1) + '% of ' + m.iw + 'px');
        return Math.round(m.w) + 'px = ' + pct.toFixed(1) + '% of ' + m.iw + 'px';
      });

      await check(tag + ' pauseBtn shows pausePanel', async () => {
        if (setup) throw setup;
        await page.locator('#pauseBtn').click({ timeout: 10000 });
        await page.locator('#pausePanel').waitFor({ state: 'visible', timeout: 5000 });
        const state = await page.evaluate(() => window.PipDash.state());
        if (state !== 'paused') throw Error('state is ' + state);
        return 'panel visible, state paused';
      });

      await check(tag + ' resumeBtn hides pausePanel', async () => {
        if (setup) throw setup;
        if (!(await page.locator('#pausePanel').isVisible())) throw Error('#pausePanel is not visible before #resumeBtn');
        await page.locator('#resumeBtn').click({ timeout: 10000 });
        await page.locator('#pausePanel').waitFor({ state: 'hidden', timeout: 5000 });
        await page.waitForFunction(() => window.PipDash.state() === 'play', null, { timeout: 15000 });
        return 'panel hidden, countdown over, state play';
      });

      await check(tag + ' no page errors', async () => {
        const parts = [];
        if (setup) parts.push(String(setup.message || setup).split('\n')[0]);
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

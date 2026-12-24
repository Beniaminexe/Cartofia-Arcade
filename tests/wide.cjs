// Every main page at phone, desktop and ultrawide widths: no sideways scroll, no page errors.
const { fixture, delay } = require('./browser.cjs');
const paths = ['/', '/arcade/', '/minecraft/', '/forum/'];
const widths = [390, 1280, 2255, 3840];
fixture(async (ctx, state) => {
  const failures = [], page = await ctx.newPage();
  let errors = [];
  page.on('pageerror', e => errors.push(e.message));
  state.wait = 10;
  for (const path of paths) for (const width of widths) {
    errors = [];
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(path, { waitUntil: 'domcontentloaded' });
    await delay(1500);
    const seen = await page.evaluate(() => ({ width: window.innerWidth, scroll: document.documentElement.scrollWidth }));
    const issues = [...errors];
    if (seen.scroll > seen.width) issues.push('sideways ' + (seen.scroll - seen.width));
    if (issues.length) failures.push(`${path} ${width}: ${issues.join('; ')}`);
    console.log(`${issues.length ? 'FAIL' : 'OK'} ${path} ${width}: ${issues.length ? issues.join('; ') : 'no sideways scroll, no page errors'}`);
  }
  if (failures.length) process.exitCode = 1;
}).catch(e => { console.error(e.message); process.exitCode = 1; });

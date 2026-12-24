// Every arcade game opens at three widths without page errors, sideways scroll, a missing title or landmark, or broken images.
const { readdirSync, existsSync } = require('node:fs');
const { resolve } = require('node:path');
const { fixture, delay } = require('./browser.cjs');

const arcade = resolve(__dirname, '..', 'arcade');
const games = readdirSync(arcade, { withFileTypes: true })
  .filter(d => d.isDirectory() && existsSync(resolve(arcade, d.name, 'index.html')))
  .map(d => d.name)
  .sort();
const sizes = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
  { width: 2576, height: 1110 },
];

fixture(async (ctx) => {
  let failed = false;
  for (const size of sizes) {
    const page = await ctx.newPage();
    let errors = [];
    page.on('pageerror', e => errors.push(e.message));
    for (const game of games) {
      errors = [];
      const label = game + ' ' + size.width + 'x' + size.height;
      const reasons = [];
      try {
        await page.setViewportSize(size);
        await page.goto('/arcade/' + game + '/', { waitUntil: 'domcontentloaded' });
        await delay(1500);
        const report = await page.evaluate(() => {
          const problems = [];
          if (!document.title.trim()) problems.push('empty title');
          if (!document.querySelector('main, [role="main"], #main, #gamePage')) problems.push('no main landmark');
          if (document.documentElement.scrollWidth > window.innerWidth) {
            problems.push('sideways scroll ' + document.documentElement.scrollWidth + ' > ' + window.innerWidth);
          }
          const broken = [...document.images]
            .filter(img => img.loading !== 'lazy')
            .filter(img => !img.complete || img.naturalWidth === 0)
            .map(img => img.getAttribute('src') || '(no src)');
          if (broken.length) problems.push('images not loaded: ' + broken.join(', '));
          return problems;
        });
        reasons.push(...report);
        if (errors.length) reasons.push('page errors: ' + errors.join('; '));
      } catch (e) {
        reasons.push(e.message);
        if (errors.length) reasons.push('page errors: ' + errors.join('; '));
      }
      if (reasons.length) {
        failed = true;
        console.log('FAIL ' + label + ': ' + reasons.join('; '));
      } else {
        console.log('OK ' + label);
      }
    }
    await page.close();
  }
  if (failed) process.exitCode = 1;
  // Each game known to the profile page needs its two small pictures there.
  const { readFileSync, existsSync } = require('node:fs');
  const known = [...readFileSync('assets/profile/core.js', 'utf8').match(/export const G = \{([^}]*)\}/)[1].matchAll(/'?([a-z-]+)'?:/g)].map(m => m[1]);
  const bare = known.filter(k => !existsSync(`assets/profile/g-${k}.webp`) || !existsSync(`assets/profile/g-${k}-s.webp`));
  console.log(`${bare.length ? 'FAIL' : 'OK'} profile pictures of ${known.length} games${bare.length ? ', missing: ' + bare.join(', ') : ''}`);
  if (bare.length) process.exitCode = 1;
}).catch(e => { console.error(e.message); process.exitCode = 1; });

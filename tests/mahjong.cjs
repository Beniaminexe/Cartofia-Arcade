// Mahjong Solitaire: map, start, hint, match, undo and menu at three screen sizes; no page errors.
const { fixture, delay } = require('./browser.cjs');

fixture(async (ctx) => {
  const failures = [];
  const errors = [];
  const sizes = [
    { width: 390, height: 844 },
    { width: 844, height: 390 },
    { width: 1440, height: 900 }
  ];

  const check = (name, fn) => Promise.resolve().then(fn).then(
    detail => { console.log('OK ' + name + (detail ? ': ' + detail : '')); },
    err => { failures.push(name); console.log('FAIL ' + name + ': ' + err.message); }
  );

  for (const size of sizes) {
    const tag = size.width + 'x' + size.height;
    const page = await ctx.newPage();
    await page.setViewportSize(size);
    page.on('pageerror', e => errors.push(tag + ': ' + e.message));
    let setup = null;
    let hinted = null;
    let pairsBefore = null;

    try {
      await page.addInitScript(() => { try { localStorage.clear(); } catch (_) {} });
      await page.goto('/arcade/mahjong/', { waitUntil: 'domcontentloaded' });
      await delay(150);
    } catch (e) { setup = e; }

    await check(tag + ' level map opens', async () => {
      if (setup) throw setup;
      if (!(await page.locator('#mjMap').isVisible())) throw Error('#mjMap is not visible');
      if (await page.locator('#mjGame').isVisible()) throw Error('#mjGame is already visible');
      if (!(await page.locator('#mjPlay').isVisible())) throw Error('#mjPlay is not visible');
      const levels = await page.locator('#mjLevels .mj-lv').count();
      if (!levels) throw Error('no level buttons in #mjLevels');
      return 'map visible, game hidden, #mjPlay visible, ' + levels + ' level buttons';
    });

    await check(tag + ' first level starts through #mjPlay and #mjStartGo', async () => {
      if (setup) throw setup;
      await page.locator('#mjPlay').click();
      await delay(150);
      if (!(await page.locator('#mjStartSheet').isVisible())) throw Error('#mjStartSheet did not open');
      const title = (await page.locator('#mjStartTitle').textContent()).trim();
      const sub = (await page.locator('#mjStartSub').textContent()).trim();
      if (title !== 'Level 1') throw Error('#mjStartTitle is "' + title + '"');
      if (!(await page.locator('#mjStartGo').isVisible())) throw Error('#mjStartGo is not visible');
      await page.locator('#mjStartGo').click();
      await delay(1100);
      if (await page.locator('#mjHowSheet').isVisible()) {
        await page.locator('#mjHowOk').click();
        await delay(150);
      }
      if (await page.locator('#mjMap').isVisible()) throw Error('#mjMap is still visible');
      if (!(await page.locator('#mjGame').isVisible())) throw Error('#mjGame did not show');
      const lv = (await page.locator('#mjLvTitle').textContent()).trim();
      if (lv !== 'Level 1') throw Error('#mjLvTitle is "' + lv + '"');
      return '#mjPlay opened "' + title + '" (' + sub + '), #mjStartGo showed game ' + lv;
    });

    await check(tag + ' board shows an even number of tiles', async () => {
      if (setup) throw setup;
      const b = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('#mjBoard .mj-tile')];
        return {
          total: tiles.length,
          present: tiles.filter(t => !t.classList.contains('is-gone')).length,
          pairs: document.getElementById('mjPairs').textContent.trim()
        };
      });
      if (!b.total) throw Error('no .mj-tile elements in #mjBoard');
      if (b.total % 2 !== 0) throw Error('tile count ' + b.total + ' is odd');
      if (b.present !== b.total) throw Error((b.total - b.present) + ' tiles are already gone');
      if (Number(b.pairs) * 2 !== b.total) throw Error('#mjPairs is ' + b.pairs + ' for ' + b.total + ' tiles');
      return b.total + ' tiles (even), #mjPairs ' + b.pairs;
    });

    await check(tag + ' #mjHint marks a pair', async () => {
      if (setup) throw setup;
      if (!(await page.locator('#mjHint').isVisible())) throw Error('#mjHint is not visible');
      pairsBefore = Number((await page.locator('#mjPairs').textContent()).trim());
      await page.locator('#mjHint').click();
      await delay(250);
      hinted = await page.evaluate(() => [...document.querySelectorAll('#mjBoard .mj-tile.is-hint')].map(t => {
        const u = t.querySelector('use');
        return {
          i: Number(t.dataset.i),
          gone: t.classList.contains('is-gone'),
          href: u ? (u.getAttribute('href') || '') : ''
        };
      }));
      if (hinted.length !== 2) throw Error(hinted.length + ' tiles marked is-hint');
      if (hinted[0].i === hinted[1].i) throw Error('same tile marked twice');
      if (hinted.some(h => h.gone)) throw Error('a removed tile is marked');
      return 'tiles ' + hinted.map(h => h.i).join(' and ') + ' marked (' + hinted.map(h => h.href.replace(/^#mj-/, '')).join(', ') + ')';
    });

    await check(tag + ' choosing the hinted pair lowers #mjPairs by one', async () => {
      if (setup) throw setup;
      if (!hinted || hinted.length !== 2) throw Error('no hinted pair available');
      const ids = hinted.map(h => h.i);
      for (const i of ids) {
        await page.locator('#mjBoard .mj-tile[data-i="' + i + '"]').evaluate(el => el.click());
        await delay(40);
      }
      await delay(450);
      const s = await page.evaluate((is) => ({
        pairs: Number(document.getElementById('mjPairs').textContent.trim()),
        gone: is.map(i => document.querySelector('#mjBoard .mj-tile[data-i="' + i + '"]').classList.contains('is-gone')),
        undoEnabled: !document.getElementById('mjUndo').disabled
      }), ids);
      if (s.pairs !== pairsBefore - 1) throw Error('#mjPairs went from ' + pairsBefore + ' to ' + s.pairs);
      if (!s.gone[0] || !s.gone[1]) throw Error('the two tiles are not marked is-gone');
      if (!s.undoEnabled) throw Error('#mjUndo is still disabled');
      return '#mjPairs ' + pairsBefore + ' -> ' + s.pairs + ', tiles ' + ids.join(' and ') + ' gone';
    });

    await check(tag + ' undo brings the pair back', async () => {
      if (setup) throw setup;
      if (!hinted || hinted.length !== 2) throw Error('no hinted pair to restore');
      const undo = page.locator('#mjUndo');
      if ((await undo.count()) === 0 || !(await undo.isVisible())) return 'no undo button shown';
      if (await undo.isDisabled()) throw Error('#mjUndo is disabled after the match');
      await undo.click();
      await delay(150);
      const s = await page.evaluate((is) => ({
        pairs: Number(document.getElementById('mjPairs').textContent.trim()),
        present: is.map(i => !document.querySelector('#mjBoard .mj-tile[data-i="' + i + '"]').classList.contains('is-gone')),
        undoDisabled: document.getElementById('mjUndo').disabled
      }), hinted.map(h => h.i));
      if (s.pairs !== pairsBefore) throw Error('#mjPairs is ' + s.pairs + ', expected ' + pairsBefore);
      if (!s.present[0] || !s.present[1]) throw Error('the two tiles are still gone');
      return '#mjPairs back to ' + s.pairs + ', tiles restored, #mjUndo disabled: ' + s.undoDisabled;
    });

    await check(tag + ' menu opens and closes', async () => {
      if (setup) throw setup;
      if (!(await page.locator('#mjMenuBtn').isVisible())) throw Error('#mjMenuBtn is not visible');
      await page.locator('#mjMenuBtn').click();
      await delay(150);
      if (!(await page.locator('#mjMenuSheet').isVisible())) throw Error('#mjMenuSheet did not open');
      const heading = (await page.locator('#mjMenuTitle').textContent()).trim();
      if (heading !== 'Paused') throw Error('#mjMenuTitle is "' + heading + '"');
      await page.locator('#mjMenuResume').click();
      await delay(150);
      if (await page.locator('#mjMenuSheet').isVisible()) throw Error('#mjMenuSheet did not close');
      if (!(await page.locator('#mjGame').isVisible())) throw Error('#mjGame disappeared after closing the menu');
      return 'opened "' + heading + '" and closed with #mjMenuResume';
    });

    await page.close();
  }

  await check('no uncaught page errors', async () => {
    if (errors.length) throw Error(errors.join('; '));
    return 'none';
  });

  if (failures.length) process.exitCode = 1;
}).catch(e => { console.error(e.message); process.exitCode = 1; });

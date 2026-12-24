// Minesweeper: default board, flag counter, timer reset, custom size, first-click safety, no page errors.
const { fixture, delay } = require('./browser.cjs');

const VIEWPORTS = [
  { width: 390, height: 844 },
  { width: 1440, height: 900 }
];

fixture(async (ctx) => {
  const failures = [];

  for (const vp of VIEWPORTS) {
    const tag = vp.width + 'x' + vp.height;
    const page = await ctx.newPage();
    await page.setViewportSize(vp);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    let setup = null;
    let flagXY = null;
    let flagBefore = null;
    let flagAfter = null;

    const check = (name, fn) => Promise.resolve().then(fn).then(
      detail => { console.log('OK [' + tag + '] ' + name + ': ' + detail); },
      err => { failures.push(tag + ' ' + name); console.log('FAIL [' + tag + '] ' + name + ': ' + err.message); }
    );

    const readState = () => page.evaluate(() => {
      const cells = [...document.querySelectorAll('#board .cell')];
      const text = id => {
        const el = document.getElementById(id);
        return el ? el.textContent.trim() : null;
      };
      return {
        count: cells.length,
        cols: new Set(cells.map(c => Number(c.dataset.x))).size,
        rows: new Set(cells.map(c => Number(c.dataset.y))).size,
        minesTotal: text('mines-total'),
        flagsLeft: text('flags-left'),
        mineCounter: text('mine-counter'),
        timeSeconds: text('time-seconds'),
        timeCounter: text('time-counter'),
        headerMines: text('headerMines'),
        headerTime: text('headerTime'),
        diffLabel: text('diff-label')
      };
    });

    const applyCustom = async (w, h, m) => {
      await page.locator('#custom-width').fill(String(w));
      await page.locator('#custom-height').fill(String(h));
      await page.locator('#custom-mines').fill(String(m));
      await page.locator('#apply-custom').click();
      await delay(60);
    };

    try {
      await page.goto('/arcade/minesweeper/', { waitUntil: 'domcontentloaded' });
      await delay(100);
      if (await page.locator('#preGame').isVisible()) await page.locator('#preGameStart').click();
      await delay(150);
    } catch (e) { setup = e; }

    await check('default board has 81 cells for Beginner', async () => {
      if (setup) throw setup;
      const s = await readState();
      if (s.diffLabel !== 'Beginner') throw Error('difficulty label is ' + s.diffLabel);
      if (s.count !== 81) throw Error('found ' + s.count + ' cells');
      if (s.cols !== 9 || s.rows !== 9) throw Error('grid is ' + s.cols + 'x' + s.rows);
      if (s.minesTotal !== '10' || s.flagsLeft !== '10' || s.mineCounter !== '010') {
        throw Error('mines ' + s.minesTotal + ', flags-left ' + s.flagsLeft + ', counter ' + s.mineCounter);
      }
      return s.count + ' cells (' + s.cols + 'x' + s.rows + '), ' + s.minesTotal + ' mines';
    });

    await check('putting a flag changes #flags-left', async () => {
      if (setup) throw setup;
      const cell = page.locator('#board .cell').first();
      flagXY = await cell.evaluate(el => ({ x: el.dataset.x, y: el.dataset.y }));
      flagBefore = (await page.locator('#flags-left').textContent()).trim();
      await cell.click({ button: 'right' });
      const after = await page.evaluate(({ x, y }) => {
        const el = document.querySelector('#board .cell[data-x="' + x + '"][data-y="' + y + '"]');
        return {
          flags: document.getElementById('flags-left').textContent.trim(),
          flagged: !!el && el.classList.contains('flagged')
        };
      }, flagXY);
      flagAfter = after.flags;
      if (!after.flagged) throw Error('cell (' + flagXY.x + ',' + flagXY.y + ') not flagged');
      if (Number(after.flags) !== Number(flagBefore) - 1) throw Error('#flags-left ' + flagBefore + ' -> ' + after.flags);
      return '#flags-left ' + flagBefore + ' -> ' + after.flags + ' at cell (' + flagXY.x + ',' + flagXY.y + ')';
    });

    await check('taking the flag away changes #flags-left back', async () => {
      if (setup) throw setup;
      if (!flagXY || flagBefore === null) throw Error('flag was not placed');
      const cell = page.locator('#board .cell[data-x="' + flagXY.x + '"][data-y="' + flagXY.y + '"]');
      await cell.click({ button: 'right' });
      const after = await page.evaluate(({ x, y }) => {
        const el = document.querySelector('#board .cell[data-x="' + x + '"][data-y="' + y + '"]');
        return {
          flags: document.getElementById('flags-left').textContent.trim(),
          flagged: !!el && el.classList.contains('flagged')
        };
      }, flagXY);
      if (after.flagged) throw Error('cell (' + flagXY.x + ',' + flagXY.y + ') is still flagged');
      if (Number(after.flags) !== Number(flagBefore)) throw Error('#flags-left ' + flagAfter + ' -> ' + after.flags + ', expected ' + flagBefore);
      return '#flags-left ' + flagAfter + ' -> ' + after.flags + ', flag removed';
    });

    await check('a new board resets the timer', async () => {
      if (setup) throw setup;
      await applyCustom(10, 8, 70);
      await page.locator('#board .cell[data-x="4"][data-y="3"]').click();
      const over = await page.evaluate(() => document.getElementById('board').classList.contains('is-over'));
      if (over) throw Error('probe board ended on its first click');
      let ran = 0;
      for (let i = 0; i < 30 && ran < 1; i++) {
        await delay(120);
        ran = Number((await page.locator('#time-seconds').textContent()).trim());
      }
      if (!(ran >= 1)) throw Error('timer did not advance, #time-seconds ' + ran);
      await page.locator('#new-board').click();
      const reset = await page.evaluate(() => ({
        seconds: document.getElementById('time-seconds').textContent.trim(),
        counter: document.getElementById('time-counter').textContent.trim(),
        header: document.getElementById('headerTime').textContent.trim()
      }));
      if (reset.seconds !== '0' || reset.counter !== '000' || reset.header !== '0:00') {
        throw Error('after New Board: #time-seconds ' + reset.seconds + ', #time-counter ' + reset.counter + ', #headerTime ' + reset.header);
      }
      await delay(1150);
      const still = (await page.locator('#time-seconds').textContent()).trim();
      if (still !== '0') throw Error('timer kept running after New Board: ' + still);
      return 'ran to ' + ran + 's, reset to 0 and stayed 0 after New Board';
    });

    await check('custom 10 by 8 with 12 mines gets those sizes', async () => {
      if (setup) throw setup;
      await applyCustom(10, 8, 12);
      const s = await readState();
      if (s.count !== 80) throw Error('found ' + s.count + ' cells');
      if (s.cols !== 10 || s.rows !== 8) throw Error('grid is ' + s.cols + 'x' + s.rows);
      if (s.minesTotal !== '12' || s.flagsLeft !== '12' || s.mineCounter !== '012' || s.headerMines !== '12') {
        throw Error('mines ' + s.minesTotal + ', flags-left ' + s.flagsLeft + ', counter ' + s.mineCounter + ', header ' + s.headerMines);
      }
      if (s.diffLabel !== 'Custom') throw Error('difficulty label is ' + s.diffLabel);
      return 'grid ' + s.cols + 'x' + s.rows + ', ' + s.count + ' cells, ' + s.minesTotal + ' mines';
    });

    await check('first opened cell is never a mine', async () => {
      if (setup) throw setup;
      await page.locator('[data-preset="beginner"]').click();
      await delay(60);
      const cell = page.locator('#board .cell[data-x="4"][data-y="4"]');
      const beforeCls = (await cell.getAttribute('class')) || '';
      if (beforeCls.split(/\s+/).includes('revealed')) throw Error('cell (4,4) was already revealed');
      await cell.click();
      const r = await page.evaluate(() => {
        const el = document.querySelector('#board .cell[data-x="4"][data-y="4"]');
        const cls = el ? el.className.split(/\s+/) : [];
        const cells = [...document.querySelectorAll('#board .cell')];
        return {
          total: cells.length,
          revealed: cls.includes('revealed'),
          mine: cls.includes('mine'),
          exploded: cls.includes('exploded'),
          mineCells: cells.filter(c => c.classList.contains('mine')).length,
          explodedCells: cells.filter(c => c.classList.contains('exploded')).length,
          opened: cells.filter(c => c.classList.contains('revealed')).length
        };
      });
      if (r.total !== 81) throw Error('Beginner board has ' + r.total + ' cells');
      if (!r.revealed) throw Error('cell (4,4) was not revealed after the click');
      if (r.mine || r.exploded || r.mineCells > 0 || r.explodedCells > 0) throw Error('first click hit a mine');
      return 'clicked (4,4) is revealed and not a mine, ' + r.opened + ' cells opened';
    });

    await check('no uncaught page errors', async () => {
      await delay(50);
      if (errors.length) throw Error(errors.join('; '));
      return 'none';
    });
  }

  if (failures.length) process.exitCode = 1;
}).catch(e => { console.error(e.message); process.exitCode = 1; });

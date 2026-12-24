// Word Puzzle: typed guesses on the page, valid and refused words, no page errors.
const { fixture, delay } = require('./browser.cjs');

fixture(async (ctx) => {
  const failures = [];
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let setup = null;

  const snapshot = () => page.evaluate(() => {
    const rows = [...document.querySelectorAll('#board .board-row')];
    return {
      header: document.getElementById('headerGuess').textContent,
      notice: document.getElementById('puzzleNotice').textContent,
      rows: rows.map(row => {
        const cells = [...row.querySelectorAll('.cell')];
        return {
          text: cells.map(c => c.textContent).join(''),
          marked: cells.filter(c => c.classList.contains('correct') || c.classList.contains('present') || c.classList.contains('absent')).length
        };
      })
    };
  });

  const check = (name, fn) => Promise.resolve().then(fn).then(
    detail => { console.log('OK ' + name + (detail ? ': ' + detail : '')); },
    err => { failures.push(name); console.log('FAIL ' + name + ': ' + err.message); }
  );

  try {
    await page.goto('/arcade/word-puzzle/', { waitUntil: 'domcontentloaded' });
    await delay(100);
    if (await page.locator('#preGame').isVisible()) await page.locator('#preGameStart').click();
    await delay(100);
  } catch (e) { setup = e; }

  await check('SLATE then Enter fills one row (accepted)', async () => {
    if (setup) throw setup;
    await page.keyboard.type('SLATE');
    await page.keyboard.press('Enter');
    const s = await snapshot();
    if (s.rows[0].text !== 'SLATE') throw Error('row 1 is "' + s.rows[0].text + '"');
    if (s.rows[0].marked !== 5) throw Error('row 1 not marked');
    if (s.header !== '1/6') throw Error('header is ' + s.header);
    return 'row 1 = SLATE, header ' + s.header;
  });

  await check('ZZZZZ then Enter refused, not in dictionary, uses no row', async () => {
    if (setup) throw setup;
    await page.keyboard.type('ZZZZZ');
    await page.keyboard.press('Enter');
    const s = await snapshot();
    if (!/not in .*dictionary/i.test(s.notice)) throw Error('notice is "' + s.notice + '"');
    if (s.header !== '1/6') throw Error('header is ' + s.header);
    if (s.rows.filter(r => r.marked > 0).length !== 1 || s.rows[1].marked !== 0) throw Error('a row was used');
    return 'notice "' + s.notice + '", no new row, header ' + s.header;
  });

  await check('ABOUT then Enter accepted', async () => {
    if (setup) throw setup;
    for (let i = 0; i < 5; i++) await page.keyboard.press('Backspace');
    await page.keyboard.type('ABOUT');
    await page.keyboard.press('Enter');
    const s = await snapshot();
    if (s.rows[1].text !== 'ABOUT') throw Error('row 2 is "' + s.rows[1].text + '"');
    if (s.rows[1].marked !== 5) throw Error('row 2 not marked');
    if (s.header !== '2/6') throw Error('header is ' + s.header);
    return 'row 2 = ABOUT, header ' + s.header;
  });

  await check('no uncaught page errors', async () => {
    if (setup) throw setup;
    if (errors.length) throw Error(errors.join('; '));
    return 'none';
  });

  if (failures.length) process.exitCode = 1;
}).catch(e => { console.error(e.message); process.exitCode = 1; });

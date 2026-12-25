// Chess vs Bot: board count, White's e2-e4 and its log entry, the bot's reply, an illegal try, New Game, no page errors.
const { fixture, delay } = require('./browser.cjs');

const FILES = 'abcdefgh';
const sqName = (r, c) => FILES[c] + (8 - r);
const START = [];
for (let c = 0; c < 8; c++) {
  const back = 'rnbqkbnr'[c];
  START.push('0,' + c + '=' + back, '1,' + c + '=p', '6,' + c + '=P', '7,' + c + '=' + back.toUpperCase());
}
START.sort();

fixture(async (ctx) => {
  const failures = [];
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  let setup = null;

  const snapshot = () => page.evaluate(() => {
    const squares = [...document.querySelectorAll('#board .sq')];
    const pieces = [...document.querySelectorAll('#board .cb-pc')]
      .map(pc => {
        const sq = pc.closest('.sq');
        return sq.dataset.r + ',' + sq.dataset.c + '=' + (sq.dataset.piece || '');
      })
      .sort();
    const log = [...document.querySelectorAll('#moveLog .cb-log-m')]
      .filter(cell => !cell.classList.contains('is-empty'))
      .map(cell => cell.title || cell.textContent);
    return {
      squares: squares.length,
      pieces,
      log,
      logText: document.getElementById('moveLog').textContent.replace(/\u2013/g, '-'),
      turn: document.getElementById('chessStatusBar').dataset.turn,
      status: document.getElementById('statusLine').textContent
    };
  });

  const check = (name, fn) => Promise.resolve().then(fn).then(
    detail => { console.log('OK ' + name + (detail ? ': ' + detail : '')); },
    err => { failures.push(name); console.log('FAIL ' + name + ': ' + err.message); }
  );

  try {
    await page.goto('/arcade/chess/', { waitUntil: 'domcontentloaded' });
    await delay(150);
    await page.locator('#card-bot').click();
    await page.locator('#board .sq').first().waitFor();
  } catch (e) { setup = e; }

  await check('board has 64 squares and 32 pieces', async () => {
    if (setup) throw setup;
    const s = await snapshot();
    if (s.squares !== 64) throw Error('found ' + s.squares + ' squares');
    if (s.pieces.length !== 32) throw Error('found ' + s.pieces.length + ' pieces');
    return s.squares + ' squares, ' + s.pieces.length + ' pieces';
  });

  let movedAt = 0;
  await check('e2 to e4 is accepted for white and appears in #moveLog', async () => {
    if (setup) throw setup;
    await page.locator('#board .sq[data-r="6"][data-c="4"]').click();
    await page.locator('#board .sq[data-r="4"][data-c="4"]').click();
    movedAt = Date.now();
    const s = await snapshot();
    const entry = s.log.find(t => /e2-e4/.test(t) && /White/.test(t));
    if (!entry) throw Error('log is ' + JSON.stringify(s.log));
    if (!/e2-e4/.test(s.logText)) throw Error('#moveLog text is "' + s.logText + '"');
    if (!s.pieces.includes('4,4=P')) throw Error('e4 has no white pawn');
    if (s.pieces.some(x => x.startsWith('6,4='))) throw Error('e2 is not empty');
    return entry;
  });

  await check('computer answers within 10 seconds', async () => {
    if (setup) throw setup;
    if (!movedAt) throw Error('white move was not made');
    let s = await snapshot();
    while (!(s.log.length >= 2 && s.turn === 'w')) {
      if (Date.now() - movedAt >= 10000) {
        throw Error('no reply after 10s (' + s.log.length + ' moves, turn ' + s.turn + ')');
      }
      await delay(50);
      s = await snapshot();
    }
    const ms = Date.now() - movedAt;
    if (ms > 10000) throw Error('reply took ' + ms + 'ms');
    if (!/Black/.test(s.log[1])) throw Error('second move is "' + s.log[1] + '"');
    return s.log[1] + ' in ' + ms + 'ms';
  });

  await check('an illegal move changes nothing', async () => {
    if (setup) throw setup;
    const before = await snapshot();
    if (before.turn !== 'w') throw Error('not White\'s turn (turn ' + before.turn + ')');
    const whites = await page.evaluate(() =>
      [...document.querySelectorAll('#board .sq')]
        .filter(el => {
          const p = el.dataset.piece || '';
          return p && p === p.toUpperCase();
        })
        .map(el => [Number(el.dataset.r), Number(el.dataset.c)])
    );
    if (!whites.length) throw Error('no white pieces on the board');
    let from = null, to = null;
    for (const [r, c] of whites) {
      await page.locator('#board .sq[data-r="' + r + '"][data-c="' + c + '"]').click();
      const options = await page.evaluate(([sr, sc]) => {
        const legal = [...document.querySelectorAll('#board .sq.move, #board .sq.capture')]
          .map(el => el.dataset.r + ',' + el.dataset.c);
        const target = [...document.querySelectorAll('#board .sq')].find(el => {
          const key = el.dataset.r + ',' + el.dataset.c;
          return !el.dataset.piece && key !== sr + ',' + sc && !legal.includes(key);
        });
        return { legal: legal.length, target: target ? [Number(target.dataset.r), Number(target.dataset.c)] : null };
      }, [r, c]);
      if (options.legal > 0 && options.target) {
        from = [r, c];
        to = options.target;
        break;
      }
    }
    if (!from) throw Error('no white piece with legal moves to try');
    await page.locator('#board .sq[data-r="' + to[0] + '"][data-c="' + to[1] + '"]').click();
    await delay(120);
    const after = await snapshot();
    if (JSON.stringify(after) !== JSON.stringify(before)) {
      const changed = ['squares', 'pieces', 'log', 'logText', 'turn', 'status']
        .filter(k => JSON.stringify(after[k]) !== JSON.stringify(before[k]));
      throw Error('state changed: ' + changed.join(', '));
    }
    return sqName(from[0], from[1]) + ' to ' + sqName(to[0], to[1]) + ' refused, board and log unchanged';
  });

  await check('#newGameBtn puts all 32 pieces back', async () => {
    if (setup) throw setup;
    await page.locator('#newGameBtn').click();
    await delay(100);
    const s = await snapshot();
    if (s.pieces.length !== 32) throw Error('found ' + s.pieces.length + ' pieces');
    if (JSON.stringify(s.pieces) !== JSON.stringify(START)) throw Error('pieces are not in the starting layout');
    return '32 pieces back in the starting layout';
  });

  await check('no uncaught page errors', async () => {
    if (errors.length) throw Error(errors.join('; '));
    if (setup) throw setup;
    return 'none';
  });

  if (failures.length) process.exitCode = 1;
}).catch(e => { console.error(e.message); process.exitCode = 1; });

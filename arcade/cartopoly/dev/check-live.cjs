// Run with Node.js, local API dependencies and an installed Chromium browser.
// CHROMIUM_PATH, CHROMIUM_NO_SANDBOX and CARTOPOLY_PYTHON can override discovery.
const assert = require('node:assert/strict');
const { mkdirSync, writeFileSync } = require('node:fs');
const { dirname, join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const { startBrowser, waitFor } = require('./browser.cjs');
const { startStack } = require('./stack.cjs');
const { assertBoardLayout, assertOwnership, assertTextLayout, assertVisibility } = require('./visibility.cjs');
const { assertPanel, assertPrices, priceSizes } = require('./interface.cjs');
const { hitTest } = require('./hit-test.cjs');
const { assertLandscape, assertInstallable, assertFullscreen } = require('./landscape.cjs');
const { checkBuild } = require('./stamp-build.cjs');

checkBuild();

const shots = process.env.CARTOPOLY_SCREENSHOTS_DIR || join(__dirname, 'shots', 'live');
const verifyOnly = process.argv.includes('--verify-only');
const pawnPreview = process.env.CARTOPOLY_PAWN_PREVIEW || 'crew';
assert.match(pawnPreview, /^[a-z][a-z0-9-]*$/, 'Invalid pawn skin id');
const gamePath = '/arcade/cartopoly/';
const action = (type) => `[data-action="${type}"]`;
const close = `#sheet ${action('close')}`;
const help = '#overlay[data-view="help"]:not([hidden])';
const intro = '.piece-intro:not([hidden])';
const matchView = (message) => message.type === 'match_start' || message.type === 'events';
const event = (type) => (message) => message.type === 'events' && message.events.some((entry) => entry.type === type);
const visible = (selector) => `(${hitTest})(document.querySelector(${JSON.stringify(selector)}))`;
const landscapeSizes = [[915, 412], [915, 318], [844, 390], [667, 375]];

function latest(page, predicate) {
  return page.messages.findLast(predicate);
}

function waitMessage(page, predicate, description, after = 0, timeout) {
  return waitFor(() => {
    assert.deepEqual(page.exceptions, [], 'Uncaught browser errors');
    const received = page.messages.slice(after);
    const errors = received.filter(({ type }) => type === 'error');
    assert.deepEqual(errors, [], 'Unexpected Cartopoly protocol errors');
    return received.find(predicate);
  }, description, timeout);
}

async function input(page, selector, value) {
  await page.wait(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    if (!field?.checkVisibility()) return false;
    field.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    return (${hitTest})(field);
  })()`, selector);
  await page.evaluate(`(() => {
    const field = document.querySelector(${JSON.stringify(selector)});
    field.value = ${JSON.stringify(value)};
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
}

async function save(page, name) {
  const batch = name.startsWith('game/') || name.startsWith('site/') || name.startsWith('site-');
  if (verifyOnly || (!batch && !name.startsWith('v3/') && !process.env.CARTOPOLY_SCREENSHOTS_DIR)) return;
  await page.evaluate('document.fonts.ready.then(() => true)');
  const path = join(batch && !process.env.CARTOPOLY_SCREENSHOTS_DIR ? join(shots, 'v4') : shots, `${name}.png`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, Buffer.from(await page.screenshot(), 'base64'));
}

async function saveSheet(page, name) {
  await page.wait(`${visible('#sheet')} &&
    document.querySelector('#sheet').getAnimations().every(animation => animation.playState !== 'running')`, 'settled decision sheet');
  await save(page, name);
}

async function captureLandscape(page, state) {
  for (const [width, height] of landscapeSizes) {
    const size = `${width}x${height}`;
    await settleBoard(page, width, height);
    console.log(`PASS landscape ${size} ${state}: ${await assertLandscape(page, 6, state)}`);
    await save(page, `game/landscape-${size}-${state}`);
    if (state !== 'turn') continue;
    await page.click('#table-options-toggle');
    console.log(`PASS landscape ${size} menu: ${await assertLandscape(page, 6, 'menu')}`);
    await save(page, `game/landscape-${size}-menu`);
    await page.click('#close-table-options');
  }
}

async function login(page, origin, name) {
  await page.resize(1280, 800);
  await page.navigate(`${origin}/__dev/login/${encodeURIComponent(name)}`);
  const welcome = await waitMessage(page, ({ type }) => type === 'welcome', `${name} welcome`);
  assert.equal(welcome.guest, false);
  assert.equal(welcome.name, name);
  await page.wait(`location.pathname === '${gamePath}' && ${visible('#create-room')}`, `${name} home screen`);
}

async function createRoom(page) {
  const mark = page.messages.length;
  await page.click('#create-room');
  const room = await waitMessage(page, ({ type }) => type === 'room_update', 'new room', mark);
  assert.match(room.code, /^[A-Z0-9]{4}$/);
  assert.equal(room.you_seat, 0);
  assert.equal(room.you_host, true);
  await page.wait(`document.querySelector('#room-code')?.textContent === ${JSON.stringify(room.code)}`, 'room code in lobby');
  return room;
}

async function assertBoard(page) {
  await page.wait(`document.querySelectorAll('#table-board .square[data-space]').length === 32`, '32 playable board spaces');
}

async function dismissOnboarding(page) {
  if (await page.evaluate(visible(help))) await page.click(close);
  if (await page.evaluate(visible(intro))) await page.click(intro);
}

async function assertPlayerAmounts(page, view) {
  const amounts = view.state.players.map(({ cash, net_worth }) =>
    [cash, net_worth].map((amount) => amount.toLocaleString('en-GB')));
  await page.wait(`(() => {
    const onTop = ${hitTest};
    const rows = [...document.querySelectorAll('.player')].sort((a, b) =>
      Number(a.dataset.socialPlayer) - Number(b.dataset.socialPlayer));
    const received = rows.map(row => [...row.querySelectorAll('.cash-value, .worth-value')]
      .map(value => onTop(value, undefined, true) ? value.textContent : null));
    return JSON.stringify(received) === ${JSON.stringify(JSON.stringify(amounts))};
  })()`, 'visible cash and net worth for each seat').catch(async error => {
    const received = await page.evaluate(`(() => {
      const onTop = ${hitTest};
      return [...document.querySelectorAll('.player .cash-value, .player .worth-value')].map(value => {
        const rect = value.getBoundingClientRect();
        const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        return [value.textContent, onTop(value, undefined, true), hit?.className];
      });
    })()`);
    throw new Error(`Player figures expected ${JSON.stringify(amounts)}; saw ${JSON.stringify(received)}`, { cause: error });
  });
}

async function assertTurnOrder(page, view) {
  const players = view.state.players;
  const seats = players.map((_, index) => (view.state.current_seat + index) % players.length)
    .filter(seat => !players[seat].bankrupt);
  const order = await page.evaluate(`(() => {
    const onTop = ${hitTest};
    return [...document.querySelectorAll('.player[data-bankrupt="false"]')].map(row => {
      const tag = row.querySelector('.turn-tag:not([hidden])');
      return [Number(row.dataset.socialPlayer), onTop(tag, undefined, true) ? tag.textContent : null];
    });
  })()`);
  assert.deepEqual(order, seats.map((seat, index) => [seat, ['Turn', 'Next'][index] ?? null]));
}

async function assertRoomCode(page, code, lobby = false) {
  const selector = lobby ? '#copy-invite' : '#header-room-code .room-code-button';
  for (const [width, height] of [[390, 844], [360, 780], [844, 390]]) {
    await settleBoard(page, width, height);
    const button = await page.evaluate(`(() => {
      const button = document.querySelector(${JSON.stringify(selector)});
      const code = button.querySelector('.room-code');
      const style = getComputedStyle(code);
      const { height, width } = button.getBoundingClientRect();
      return { text: code.textContent, label: button.getAttribute('aria-label'),
        font: style.fontFamily, size: parseFloat(style.fontSize), weight: Number(style.fontWeight),
        spacing: parseFloat(style.letterSpacing), height, width, onTop: (${hitTest})(button) };
    })()`);
    assert.equal(button.text, code);
    assert.equal(button.label, `Room code ${code}, copy invite link`);
    assert.ok(button.onTop, `${width}×${height} room code centre is unobstructed`);
    assert.ok(button.height >= 44 && button.width >= 44 && button.size >= 16 && button.weight >= 700 &&
      button.spacing > 1 && button.font.includes('monospace'), `${width}×${height} room code: ${JSON.stringify(button)}`);
    if (!lobby && width > height) {
      assert.ok(await page.evaluate(visible('.board-wordmark')), 'the room code clears the landscape board title');
    } else if (!lobby) {
      assert.equal(await page.evaluate(`(() => {
        const heading = document.querySelector('#page-title');
        const title = document.createRange();
        title.selectNodeContents(heading);
        return (${hitTest})(heading) ? title.getClientRects().length : 0;
      })()`), 1, 'the room code leaves the game title on one line');
    }
    if (width === 390 && !lobby) await save(page, 'v3/room-code-390x844');
  }
  await page.click(selector);
  await page.wait(`document.querySelector(${JSON.stringify(selector)}).textContent.includes('Copied')`, 'copy invite confirmation');
  await settleBoard(page, 1280, 800);
}

async function readActivity(page) {
  await page.click(action('history'));
  await page.wait(visible('.table-activity li'), 'activity lines');
  return page.evaluate(`[...document.querySelectorAll('.table-activity li')].map(line => line.textContent)`);
}

async function assertRent(page, value) {
  await page.wait(`[...document.querySelectorAll('.property-values .readout')].some(row =>
    row.firstElementChild.textContent === 'Rent now' && row.lastElementChild.textContent === ${JSON.stringify(value)})`,
    `property card shows Rent now of ${value}`);
}

async function addBots(page, seats) {
  for (const seat of seats) {
    const mark = page.messages.length;
    await page.click(`[data-add-bot="${seat}"]`);
    await waitMessage(page, (message) => message.seats?.[seat]?.kind === 'bot', `bot in seat ${seat}`, mark);
  }
}

async function withStack(browser, options, run) {
  const stack = await startStack(options);
  const pages = [];
  try {
    await run(stack.origin, async () => {
      const page = await browser.newPage();
      pages.push(page);
      await page.call('Page.addScriptToEvaluateOnNewDocument', {
        source: `globalThis.cartopolyTestSpeed = ${options.animationScale || 0.1}`,
      });
      if (options.animationScale === 0) {
        await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      }
      if (pawnPreview !== 'crew') await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `
        if (location.pathname === '${gamePath}') {
          const url = new URL(location.href);
          url.searchParams.set('pawns', '${pawnPreview}');
          history.replaceState(null, '', url);
        }
      ` });
      return page;
    });
    for (const page of pages) {
      assert.deepEqual(page.exceptions, [], 'Uncaught browser errors');
      assert.deepEqual(page.messages.filter(({ type }) => type === 'error'), [], 'Cartopoly protocol errors');
    }
  } catch (error) {
    error.message += `\nDev stack output:\n${stack.diagnostics()}`;
    throw error;
  } finally {
    try { await Promise.all(pages.map((page) => page.dispose())); }
    finally { await stack.close(); }
  }
}

async function quickGame(origin, newPage, count = 4) {
  const page = await newPage();
  await login(page, origin, count === 3 ? 'Stefan' : 'Quick Tester');
  const gamesPlayed = () => page.evaluate(`fetch('/api/cartopoly/stats/me').then(r => r.json())
    .then(data => data.presets.quick.games_played)`);
  const before = await gamesPlayed();
  const room = await createRoom(page);
  assert.equal(room.preset, 'quick');
  assert.equal(room.settings.round_limit, null);
  assert.equal(room.seats.length, 6);
  await page.wait(`document.querySelector('#start-match').disabled &&
    document.querySelector('#seat-count').textContent === '1 / 6 players' &&
    document.querySelector('.room-status').textContent === 'Add at least 1 more player.'`, 'one-player start blocker');
  const botSeats = count === 3 ? [1, 5] : [1, 2, 3];
  const lastBot = botSeats.at(-1);
  await addBots(page, botSeats);
  let mark = page.messages.length;
  await page.click(`[data-remove-bot="${lastBot}"]`);
  await waitMessage(page, (message) => message.seats?.[lastBot] === null, 'bot removed', mark);
  await page.wait(`!document.querySelector('#start-match').disabled`, 'start stays enabled with an open seat');
  mark = page.messages.length;
  await page.click(`[data-add-bot="${lastBot}"]`);
  await waitMessage(page, (message) => message.can_start, 'Quick ready to start', mark);
  await page.wait(`document.querySelector('#seat-count').textContent === '${count} / 6 players'`, 'seated player count');
  mark = page.messages.length;
  await page.click('[data-pick-pawn="crown"]');
  await waitMessage(page, (message) => message.seats?.[0]?.pawn === 'crown', 'host chooses the crown', mark);
  await page.click('#start-match');
  const start = await waitMessage(page, (message) => message.type === 'match_start', 'Quick match start');
  const limit = count === 3 ? 20 : 15;
  assert.equal(start.settings.round_limit, limit);
  assert.equal(start.state.seats[0].pawn, 'crown');
  assert.equal(start.state.seats.length, count);
  assert.equal(start.state.seats.filter(({ kind }) => kind === 'bot').length, count - 1);
  assert.ok(start.state.market, 'Opening Market card');
  await assertBoard(page);
  await dismissOnboarding(page);
  await waitMessage(page, (message) => message.you?.legal_actions.some(({ type }) => type === 'roll'),
    'first Quick human roll', 0, 20000);
  mark = page.messages.length;
  await page.click(action('roll'), 2000);
  await waitMessage(page, (message) => event('rolled')(message) && !message.automatic, 'human roll event', mark);
  await waitMessage(page, (message) => message.state?.seats[0].autopilot, 'timeout bot takeover', mark, 15000);
  await page.wait(`document.querySelector('.player[data-social-player="0"]')?.dataset.autopilot === 'true'`, 'bot takeover is shown');
  const result = await waitMessage(page, ({ type }) => type === 'match_end', 'Quick game results', mark, 60000);
  assert.equal(result.reason, 'round_limit');
  assert.equal(result.net_worth.length, count);
  assert.ok(result.winners.length);
  const lastView = latest(page, matchView);
  assert.equal(lastView.state.round, limit);
  assert.equal(lastView.state.phase, 'finished');
  assert.deepEqual(lastView.state.players.map(({ net_worth }) => net_worth), result.net_worth);
  assert.ok(latest(page, event('market_opened')), 'Market changed during the game');
  await page.wait(visible('#match-results'), 'Quick results screen');
  assert.equal(await page.evaluate(`document.querySelectorAll('#match-results tbody tr').length`), count);
  const winners = result.winners.map((seat) => lastView.state.seats[seat].name);
  const title = await page.evaluate(`document.querySelector('#match-winner').textContent`);
  for (const name of winners) assert.ok(title.includes(name));
  await waitFor(async () => await gamesPlayed() === before + 1, 'signed-in Quick results recorded');
  await save(page, count === 3 ? 'quick-three-player-results-1280x800' : 'quick-results-1280x800');
  console.log(`PASS Quick with 1 human and ${count - 1} bots, human roll, timeout takeover and results (round ${lastView.state.round})`);
}

async function classicGame(origin, newPage) {
  const page = await newPage();
  await login(page, origin, 'Classic Tester');
  await createRoom(page);
  let mark = page.messages.length;
  await page.click('#room-settings input[name="preset"][value="classic"] + span');
  await waitMessage(page, (message) => message.settings?.end_mode === 'last_standing', 'Classic last-standing rules', mark);
  mark = page.messages.length;
  await page.click('#watch-table');
  await waitMessage(page, (message) => message.you_host && message.you_seat === null, 'host spectates Classic table', mark);
  await addBots(page, [0, 1, 2, 3]);
  await page.click('#start-match');
  const start = await waitMessage(page, (message) => message.type === 'match_start', 'Classic match start');
  assert.equal(start.you_seat, null);
  assert.equal(start.seat_token, null);
  await assertBoard(page);
  const result = await waitMessage(page, ({ type }) => type === 'match_end', 'Classic game results', mark, 60000);
  assert.equal(result.reason, 'last_standing');
  assert.equal(result.winners.length, 1);
  const lastView = latest(page, matchView);
  assert.equal(lastView.state.players.filter(({ bankrupt }) => bankrupt).length, 3);
  const events = page.messages.flatMap((message) => message.events ?? []);
  for (const type of ['card_drawn', 'mortgaged', 'bankrupt']) assert.ok(events.some((entry) => entry.type === type), type);
  assert.ok(events.some(({ type, level }) => type === 'built' && level === 1), 'Built a Sprout');
  assert.ok(events.some(({ type, level }) => type === 'built' && level === 5), 'Built a Spud Tower');
  await page.wait(`document.querySelector('#match-results .winner .eyebrow')?.textContent === 'Last player standing'`, 'Classic results screen');
  await save(page, 'classic-results-1280x800');
  const markReload = page.messages.length;
  await page.call('Page.reload');
  const restored = await waitMessage(page, (message) => message.type === 'match_start', 'finished match rejoin', markReload);
  const activity = events.filter(({ type, bonus }) => type !== 'turn_started' || bonus).slice(-35);
  assert.deepEqual(restored.activity_history, activity);
  await page.click('#finished-board');
  const lines = await readActivity(page);
  assert.equal(lines.length, 35);
  assert.equal(lines[0], 'The match is complete.');
  await page.click(`#sheet ${action('close')}`);
  for (const [deck, kind] of [['spud_luck', 'luck'], ['tofis_pick', 'pick']]) {
    const card = events.findLast((entry) => entry.type === 'card_drawn' && entry.deck === deck);
    assert.ok(card, `${deck} drawn during Classic`);
    assert.deepEqual(restored.latest_cards[deck], card);
    await page.click(`.deck[data-view="${kind}"]`);
    await page.wait(`document.querySelector('.reveal-body p:last-child')?.textContent === ${JSON.stringify(card.text)}`,
      `restored ${deck} card in the deck view`);
    await page.click(`#sheet ${action('close')}`);
  }
  console.log(`PASS Classic last-standing game, spectator host, improvements, bankruptcies, and restored activity and cards (round ${lastView.state.round})`);
}

async function phoneLayouts(page) {
  await settleBoard(page, 390, 844);
  assert.equal(await page.evaluate('innerWidth'), 390, '390×844 portrait viewport');
  assert.equal(await page.evaluate(`getComputedStyle(document.querySelector('.game')).flexDirection`), 'column');
  assert.ok(await page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Portrait must fit viewport width');
  assert.ok(await page.evaluate(`document.querySelector('.turn').getBoundingClientRect().top >
    document.querySelector('#table-board').getBoundingClientRect().top`), 'Portrait stacks the turn below the board');
  await assertPlayerAmounts(page, latest(page, matchView));
  await save(page, 'board-390x844');

  await settleBoard(page, 844, 390);
  assert.equal(await page.evaluate('innerWidth'), 844, '844×390 landscape viewport');
  assert.ok(await page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1'), 'Landscape must fit viewport width');
  assert.ok(await page.evaluate(`document.querySelector('.turn').getBoundingClientRect().left >=
    document.querySelector('#table-board').getBoundingClientRect().right`), 'Landscape positions the turn to the right of the board');
  await assertPlayerAmounts(page, latest(page, matchView));
  await save(page, 'board-844x390');
  await page.resize(1280, 800);
}

async function manageTitle(page) {
  const before = latest(page, matchView);
  const { space } = before.you.legal_actions.find(({ type }) => type === 'mortgage');
  const square = `#table-board .square[data-space="${space}"]`;
  await page.click(square);
  await assertRent(page, `${before.state.properties[space].rent_now} G`);
  await page.click(`#sheet ${action('close')}`);
  await page.click(action('assets'));
  let mark = page.messages.length;
  await page.click(`form[data-asset="mortgage"][data-ref="${space}"] button[type="submit"]`);
  const mortgaged = await waitMessage(page, event('mortgaged'), 'mortgage intent accepted', mark);
  assert.equal(mortgaged.state.properties[space].mortgaged, true);
  assert.equal(mortgaged.state.properties[space].rent_now, 0);
  assert.ok(mortgaged.state.players[before.you_seat].net_worth < before.state.players[before.you_seat].net_worth);
  await page.click(`#sheet ${action('close')}`);
  await assertPlayerAmounts(page, mortgaged);
  await page.wait(visible(`${square}.mortgaged`), 'mortgage marker on the board');
  await assertOwnership(page, mortgaged, 'mortgaged title keeps its owner mark and has a muted finish');
  await page.click(square);
  await assertRent(page, '0 G');
  await page.click(`#sheet ${action('close')}`);
  await page.click(action('assets'));
  mark = page.messages.length;
  await page.click(`form[data-asset="unmortgage"][data-ref="${space}"] button[type="submit"]`);
  const lifted = await waitMessage(page, event('unmortgaged'), 'mortgage lifted', mark);
  assert.equal(lifted.state.properties[space].mortgaged, false);
  assert.equal(lifted.state.properties[space].rent_now, before.state.properties[space].rent_now);
  await page.wait(`!${visible(`${square}.mortgaged`)}`, 'mortgage marker removed');
  await page.click(`#sheet ${action('close')}`);
}

async function trade(initiator, responder, target) {
  const initial = latest(initiator, message => message.type === 'match_start');
  const before = latest(initiator, matchView);
  const indexOfTitle = (seat) => Number(Object.entries(before.state.properties).find(([, title]) => title.owner === seat)[0]);
  const give = indexOfTitle(before.you_seat);
  const get = indexOfTitle(target);
  const [given, requested] = [initial.board.spaces[give], initial.board.spaces[get]];
  const lift = given.mortgage + Math.ceil(given.mortgage * initial.board.economy.mortgage_interest_percent / 100);
  const mortgage = { type: 'mortgage', space: give };
  assert.ok(before.you.legal_actions.some(({ type, space }) => type === mortgage.type && space === give));
  let mark = responder.messages.length;
  assert.ok(await initiator.evaluate(`cartopolyClient.action(${JSON.stringify(mortgage)})`));
  await waitMessage(responder, event('mortgaged'), 'offer contains a mortgaged title', mark);
  await initiator.wait(visible(`.square[data-space="${give}"].mortgaged`), 'mortgaged title settled');

  async function assertValues(page, giveValue, getValue) {
    const value = amount => `${amount.toLocaleString('en-GB')} G`;
    const difference = getValue - giveValue;
    const summary = `You give ${value(giveValue)} of value and get ${value(getValue)} (${difference < 0 ? '−' : '+'}${value(Math.abs(difference))})`;
    await page.wait(`document.querySelector('.trade-comparison')?.textContent === ${JSON.stringify(summary)}`, summary);
    await page.wait(`document.querySelector('#sheet').getAnimations().every(animation => animation.playState !== 'running')`,
      'trade sheet entrance settles');
    const details = await page.evaluate(`(() => {
      const fields = [...document.querySelectorAll('.trade-lot')];
      return {
        amounts: fields.map(line => [line.querySelector('.trade-title strong').textContent, line.querySelector('.trade-price').textContent]),
        totals: [...document.querySelectorAll('.trade-value')].map(total => total.textContent),
        mortgage: fields.some(line => line.querySelector('.trade-title').textContent.includes('Mortgaged · Lift for ${value(lift)}')),
        fits: [...document.querySelectorAll('.trade-price, .trade-value, .trade-comparison')].every(element => {
          const bounds = element.getBoundingClientRect();
          const dialog = element.closest('#sheet').getBoundingClientRect();
          return bounds.width > 0 && bounds.left >= dialog.left && bounds.right <= dialog.right &&
            element.scrollWidth <= element.clientWidth + 1;
        }),
      };
    })()`);
    assert.ok(details.mortgage && details.fits, 'trade figures and mortgage amount fit the sheet');
    assert.ok(details.amounts.some(([name, amount]) => name === given.name && amount === value(given.price)));
    assert.ok(details.amounts.some(([name, amount]) => name === requested.name && amount === value(requested.price)));
    assert.deepEqual(details.totals.sort(), [`Value ${value(giveValue)}`, `Value ${value(getValue)}`].sort());
    await assertPanel(page, '#sheet', 'Trade values meet AA', 0);
  }

  await initiator.click(action('trade'));
  const mortgaged = latest(initiator, matchView);
  const otherTitle = Object.entries(mortgaged.state.properties).find(([index, title]) =>
    title.owner === before.you_seat && Number(index) !== give && initial.board.spaces[index].build_cost);
  assert.ok(otherTitle, 'proposer has a second title for the building display check');
  const [improved, asset] = otherTitle;
  const improvedView = { ...mortgaged, state: { ...mortgaged.state, properties: {
    ...mortgaged.state.properties, [improved]: { ...asset, level: 2 },
  } } };
  await initiator.evaluate(`cartopolyGame.render(${JSON.stringify(improvedView)}, ${JSON.stringify(initial.board)})`);
  const building = await initiator.evaluate(`(() => {
    const checkbox = document.querySelector('[name="giveProperty"][value="${improved}"]');
    return [checkbox.disabled, checkbox.closest('.trade-lot').querySelector('.trade-title small:last-child').textContent];
  })()`);
  assert.deepEqual(building, [true, `2 Sprouts · ${2 * initial.board.spaces[improved].build_cost} G build value`]);
  await initiator.evaluate(`cartopolyGame.render(${JSON.stringify(mortgaged)}, ${JSON.stringify(initial.board)})`);
  await input(initiator, '#trade-form [name="target"]', target);
  await input(initiator, '#trade-form [name="giveCash"]', 40);
  await input(initiator, '#trade-form [name="getCash"]', 70);
  await initiator.click(`#trade-form [name="giveProperty"][value="${give}"]`);
  await initiator.click(`#trade-form [name="getProperty"][value="${get}"]`);
  await assertValues(initiator, 40 + given.price, 70 + requested.price);
  mark = responder.messages.length;
  await initiator.click('#trade-form button[type="submit"]');
  const proposed = await waitMessage(responder, event('trade_proposed'), 'trade proposal at other browser', mark);
  assert.deepEqual(proposed.state.trade.offer, { cash: 40, properties: [give] });
  assert.deepEqual(proposed.state.trade.request, { cash: 70, properties: [get] });
  for (const [width, height] of [[1280, 800], [390, 844]]) {
    await settleBoard(responder, width, height);
    await assertValues(responder, 70 + requested.price, 40 + given.price);
    await saveSheet(responder, `v3/trade-offer-${width}x${height}`);
  }
  await settleBoard(responder, 1280, 800);
  await responder.click(action('counter_trade'));
  await input(responder, '#trade-form [name="giveCash"]', 55);
  await input(responder, '#trade-form [name="getCash"]', 40);
  await assertValues(responder, 55 + requested.price, 40 + given.price);
  await saveSheet(responder, 'trade-counter-1280x800');
  mark = initiator.messages.length;
  await responder.click('#trade-form button[type="submit"]');
  const countered = await waitMessage(initiator, event('trade_countered'), 'trade counter at other browser', mark);
  assert.deepEqual(countered.state.trade.offer, { cash: 55, properties: [get] });
  assert.deepEqual(countered.state.trade.request, { cash: 40, properties: [give] });
  assert.ok(Math.abs(countered.state.deadline_ms - proposed.state.deadline_ms) <= 100, 'Counter preserves the trade deadline');
  mark = responder.messages.length;
  await initiator.click(action('accept_trade'));
  const accepted = await waitMessage(responder, event('trade_accepted'), 'trade accepted', mark);
  assert.equal(accepted.state.players[target].cash, proposed.state.players[target].cash - 15);
  assert.equal(accepted.state.players[proposed.state.trade.proposer].cash,
    proposed.state.players[proposed.state.trade.proposer].cash + 15);
  assert.equal(accepted.state.properties[give].owner, target);
  assert.equal(accepted.state.properties[get].owner, before.you_seat);
  await assertOwnership(responder, accepted, 'both title badges follow the accepted trade');
  await waitMessage(responder, (message) => message.type === 'chat' && message.system && message.text.startsWith('Trade: '),
    'system line from accepted trade', mark);
  return accepted;
}

async function social(alice, bob, room) {
  const literal = '<strong>Hullo from Alice!</strong>';
  await alice.click('[data-social="chat"]');
  await bob.click('[data-social="chat"]');
  await input(alice, '#table-chat [name="message"]', literal);
  let mark = bob.messages.length;
  let senderMark = alice.messages.length;
  await alice.click('#table-chat button[type="submit"]');
  const chat = await waitMessage(bob, (message) => message.type === 'chat' && message.name === 'Alice' && message.text === literal,
    'plain text chat to Bob', mark);
  assert.equal(chat.pawn, latest(alice, matchView).state.seats[room.you_seat].pawn);
  await bob.wait(`document.querySelector('.social-line[data-pawn="${chat.pawn}"] .social-pawn-mark')`,
    'player chat uses the chosen pawn mark');
  const line = await bob.wait(`Array.from(document.querySelectorAll('.social-line-text')).find(node =>
    node.textContent === ${JSON.stringify(literal)})?.outerHTML`, 'rendered plain text chat');
  assert.ok(line.includes('&lt;strong&gt;'));
  await waitMessage(alice, message => message.type === 'chat' && message.text === literal, 'plain text chat echoed to Alice', senderMark);
  await alice.wait(`[...document.querySelectorAll('.social-line-text')].some(node =>
    node.textContent === ${JSON.stringify(literal)} && !node.children.length)`, 'plain text chat rendered for Alice');
  for (const [page, text] of [[bob, 'Anyone saving up for a Sprout?'], [alice, 'I’m keeping some gold for rent.']]) {
    if (page === alice) await delay(1500);
    await input(page, '#table-chat [name="message"]', text);
    mark = bob.messages.length;
    await page.click('#table-chat button[type="submit"]');
    await waitMessage(bob, message => message.type === 'chat' && message.text === text, 'player chat', mark);
  }
  assert.equal(bob.messages.filter(message => message.type === 'chat' && message.system).length, 1);
  await bob.wait(`Array.from(document.querySelectorAll('.social-line-text')).some(node => node.textContent.startsWith('Trade: '))`,
    'rendered completed trade');
  await bob.click('[data-social="close-chat"]');
  for (const [theme, width, height] of [['christmas', 1280, 800], ['christmas', 390, 844], ['tabletop', 1280, 800]]) {
    await settleBoard(bob, width, height);
    await pickTheme(bob, theme);
    await bob.click('[data-social="chat"]');
    await bob.evaluate("document.querySelector('#table-chat').scrollIntoView({ block: 'nearest', behavior: 'instant' })");
    await assertPanel(bob, '#table-chat', theme);
    assert.equal(await bob.evaluate('document.querySelectorAll(".social-line[data-event]").length'), 1);
    await save(bob, `v3/chat-open-${theme}-${width}x${height}`);
    await bob.click('[data-social="close-chat"]');
  }
  await alice.click('[data-social="close-chat"]');

  await alice.click('[data-social="emotes"]');
  mark = bob.messages.length;
  senderMark = alice.messages.length;
  await alice.click('.social-choice[aria-label="Celebrate"]');
  await waitMessage(bob, (message) => message.type === 'emote' && message.seat === room.you_seat && message.emote === '🎉',
    'emote from Alice at Bob’s browser', mark);
  await waitMessage(bob, message => message.type === 'chat' && message.reaction === 'emote' && message.text === '🎉',
    'emote in Table chat', mark);
  await bob.wait(`Array.from(document.querySelectorAll('.social-reaction')).some(node =>
    parseFloat(getComputedStyle(node).opacity) > .8)`, 'rendered emote');
  await waitMessage(alice, message => message.type === 'emote' && message.emote === '🎉', 'emote echoed to Alice', senderMark);
  await alice.wait(`[...document.querySelectorAll('.social-reaction')].some(node =>
    node.textContent === '🎉' && +getComputedStyle(node).opacity > .8)`, 'rendered emote for Alice');
  await save(bob, 'emote-1280x800');
  await alice.click('[data-social="close-chat"]');

  const bobSeat = latest(bob, matchView).you_seat;
  await alice.click(`[data-social-target="${bobSeat}"]`);
  mark = bob.messages.length;
  senderMark = alice.messages.length;
  await alice.click('.social-choice[data-item="tomato"]');
  await waitMessage(bob, (message) => message.type === 'throw' && message.item === 'tomato' && message.target_seat === bobSeat,
    'throwable at Bob’s seat', mark);
  await waitMessage(bob, message => message.type === 'chat' && message.reaction === 'throw' && message.text === 'Threw a tomato at Bob.',
    'throw in Table chat', mark);
  await bob.wait(`Array.from(document.querySelectorAll('.throwables-splat')).some(node =>
    parseFloat(getComputedStyle(node).opacity) > .8)`, 'rendered throwable impact');
  await waitMessage(alice, message => message.type === 'throw' && message.item === 'tomato',
    'throw echoed to Alice', senderMark);
  await alice.wait(`[...document.querySelectorAll('.throwables-splat')].some(node =>
    +getComputedStyle(node).opacity > .8)`, 'rendered throwable impact for Alice');
  await save(bob, 'throwable-1280x800');
  await alice.wait(`!document.querySelector('.social-reaction, .throwables-effect')`, 'social effects cleared');
}

async function auction(origin, initiator, responder) {
  let mark = initiator.messages.length;
  await initiator.click(action('roll'));
  const landed = await waitMessage(initiator, (message) => message.state?.phase === 'buy', 'pending normal purchase', mark);
  mark = responder.messages.length;
  await initiator.click(action('decline'));
  const opened = await waitMessage(responder, event('auction_opened'), 'bank title auction', mark);
  assert.equal(opened.state.auction.space, landed.state.buy_space);
  await input(responder, '#bid-form [name="amount"]', opened.state.auction.minimum_bid + 17);
  mark = initiator.messages.length;
  await responder.click('#bid-form button[type="submit"]');
  const firstBid = await waitMessage(initiator, event('bid_placed'), 'first live bid', mark);
  assert.equal(firstBid.state.auction.high_seat, opened.you_seat);
  assert.equal(firstBid.state.auction.high_bid, opened.state.auction.minimum_bid + 17);
  assert.equal(firstBid.state.decision_seat, landed.you_seat);
  await saveSheet(initiator, 'auction-1280x800');
  await initiator.click(`#sheet ${action('close')}`);
  const activity = await readActivity(initiator);
  assert.match(activity[0], /bid/);

  mark = initiator.messages.length;
  await initiator.call('Page.reload');
  const resumed = await waitMessage(initiator, (message) => message.type === 'match_start', 'reload resumes private seat', mark);
  assert.equal(resumed.match_id, firstBid.match_id);
  assert.equal(resumed.you_seat, landed.you_seat);
  assert.ok(resumed.seat_token && resumed.seat_token === latestBefore(initiator, mark, 'match_start').seat_token);
  assert.equal(resumed.seq, firstBid.seq);
  assert.deepEqual(resumed.state.auction, firstBid.state.auction);
  assert.ok(Math.abs(resumed.state.deadline_ms - firstBid.state.deadline_ms) <= 100, 'Reload preserves auction deadline');
  assert.ok(resumed.chat_history.some(({ text }) => text === '<strong>Hullo from Alice!</strong>'));
  assert.deepEqual(resumed.chat_history.filter(line => line.reaction).map(line => line.reaction), ['emote', 'throw']);
  assert.equal(resumed.chat_history.filter(line => line.system).length, 1);
  assert.deepEqual(resumed.activity_history.at(-1), firstBid.events.at(-1));
  assert.equal(await initiator.evaluate('location.origin'), origin);
  await assertBoard(initiator);
  await initiator.click(`#sheet ${action('close')}`);
  assert.deepEqual(await readActivity(initiator), activity);
  await initiator.click(`#sheet ${action('close')}`);
  await initiator.click(action('auction_sheet'));
  const raise = resumed.state.auction.minimum_bid + 11;
  await input(initiator, '#bid-form [name="amount"]', raise);
  mark = responder.messages.length;
  await initiator.click('#bid-form button[type="submit"]');
  const raised = await waitMessage(responder, event('bid_placed'), 'raise after reload', mark);
  assert.equal(raised.state.auction.high_bid, raise);
  mark = initiator.messages.length;
  await responder.click(action('pass_bid'));
  const closed = await waitMessage(initiator, event('auction_closed'), 'auction closes after pass', mark);
  assert.equal(closed.state.properties[landed.state.buy_space].owner, landed.you_seat);
  assert.equal(closed.state.players[landed.you_seat].cash, landed.state.players[landed.you_seat].cash - raise);
}

function latestBefore(page, mark, type) {
  return page.messages.slice(0, mark).findLast((message) => message.type === type);
}

async function multiplayer(origin, newPage) {
  const [alice, bob] = await Promise.all([newPage(), newPage()]);
  await bob.call('Page.addScriptToEvaluateOnNewDocument', { source: `
    Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : ['2026-12-25T12:00:00'])); }
    };
  ` });
  await Promise.all([login(alice, origin, 'Alice'), login(bob, origin, 'Bob')]);
  const room = await createRoom(alice);
  await assertRoomCode(alice, room.code, true);
  let mark = alice.messages.length;
  // Presets stay editable: switching market events off turns Quick into custom rules at once.
  await alice.click('#room-settings input[name="twist"] ~ .switch');
  const custom = await waitMessage(alice, (message) => message.preset === 'custom', 'custom settings', mark);
  await alice.wait(`!document.querySelector('#room-settings .rules-edited').hidden
    && document.querySelector('#room-settings .edited-text').textContent.includes('Edited from Quick')
    && document.querySelector('#room-settings .rules-saved').textContent === 'Saved'`, 'edited badge and saved note');
  assert.equal(custom.seats.length, 6);
  assert.equal(custom.settings.round_limit, null);
  assert.equal(custom.settings.twist, 'classic');
  assert.equal(custom.settings.turn_timer, 45);

  await input(bob, '#join-room [name="code"]', room.code.toLowerCase());
  await bob.click('#join-room button[type="submit"]');
  const joined = await waitMessage(bob, (message) => message.type === 'room_update', 'second signed-in player joins');
  assert.equal(joined.code, room.code);
  assert.equal(joined.you_seat, 1);
  assert.deepEqual(joined.seats.filter(Boolean).map(({ name }) => name), ['Alice', 'Bob']);
  assert.equal(joined.can_start, false);
  assert.deepEqual(joined.seats.filter(Boolean).map(({ pawn }) => pawn), ['sprout', 'wedge']);
  await alice.wait(`document.querySelector('#start-match').disabled &&
    document.querySelector('.room-status').textContent === 'Waiting for Bob to be ready.'`, 'named readiness blocker');
  await alice.wait(`[...document.querySelectorAll('.pawn-picker .pawn-preview img')].filter(img => img.naturalWidth && img.alt.endsWith(' pawn')).length === 6`, 'six illustrated lobby choices');
  for (const [page, seat, pawn] of [[alice, 0, 'crown'], [bob, 1, 'tractor']]) {
    const change = page.messages.length;
    await page.click(`[data-pick-pawn="${pawn}"]`);
    await waitMessage(page, (message) => message.seats?.[seat]?.pawn === pawn, `seat ${seat} picks ${pawn}`, change);
    await page.wait(`document.querySelector('[data-pick-pawn="${pawn}"]').getAttribute('aria-pressed') === 'true'`,
      'the new pawn is selected after server confirmation');
  }
  await alice.wait(`(() => {
    const choice = document.querySelector('[data-pick-pawn="tractor"]');
    return choice.getAttribute('aria-disabled') === 'true' && choice.querySelector('.pawn-holder').textContent === 'Bob';
  })()`, 'pawn held by Bob is marked with his name');
  await save(alice, 'pawns/lobby-picker-1280x800');
  await save(alice, 'lobby-1280x800');

  mark = alice.messages.length;
  await bob.click('[data-ready]');
  await waitMessage(alice, (message) => message.can_start, 'everyone ready', mark);
  for (const [page, previous] of [[alice, custom], [bob, joined]]) {
    mark = page.messages.length;
    await page.call('Page.reload');
    const welcome = await waitMessage(page, ({ type }) => type === 'welcome', 'lobby reload handshake', mark);
    const restored = await waitMessage(page, ({ type }) => type === 'room_update', 'lobby reload',
      page.messages.indexOf(welcome) + 1);
    assert.deepEqual([restored.code, restored.you_seat, restored.you_host, restored.seat_token],
      [previous.code, previous.you_seat, previous.you_host, previous.seat_token]);
    assert.ok(restored.can_start && restored.seats.filter(Boolean).every(({ ready, connected }) => ready && connected));
    assert.deepEqual(restored.seats.filter(Boolean).map(({ pawn }) => pawn), ['crown', 'tractor']);
  }
  await alice.click('#start-match');
  const start = await waitMessage(alice, (message) => message.type === 'match_start', 'custom match start');
  await waitMessage(bob, (message) => message.type === 'match_start', 'Bob joined match');
  await Promise.all([assertBoard(alice), assertBoard(bob)]);
  await Promise.all([alice, bob].map(dismissOnboarding));
  await assertPlayerAmounts(alice, start);
  await assertTurnOrder(alice, start);
  await assertRoomCode(alice, room.code);
  for (const [width, height] of priceSizes) {
    await settleBoard(alice, width, height);
    await assertPrices(alice, start, `Live prices ${width}×${height}`);
    if (width === 360) await save(alice, 'v3/all-figures-360x780');
  }
  await settleBoard(alice, 1280, 800);
  assert.equal(start.settings_locked, true);
  assert.equal(start.settings.round_limit, 20);
  assert.deepEqual(start.state.seats.map(({ pawn }) => pawn), ['crown', 'tractor']);
  assert.equal(await alice.evaluate(`document.querySelector('.pawn-picker')`), null);
  await assertOwnership(alice, start, 'the board uses the chosen pawns for ownership');
  await alice.click('#table-options-toggle');
  await alice.click('#sound-mute');
  await input(alice, '#sound-volume', 27);
  assert.deepEqual(await alice.evaluate('[cartopolySfx.muted, cartopolySfx.volume]'), [true, .27]);
  await alice.click('#sound-mute');
  await alice.click('#close-table-options');
  assert.ok(start.state.deadline_ms - Date.now() >= 40000 && start.state.deadline_ms - Date.now() <= 45000,
    'Ordinary game starts with a 45-second clock');
  await save(alice, 'board-1280x800');
  const [initiator, responder] = start.state.decision_seat === 0 ? [alice, bob] : [bob, alice];
  await manageTitle(initiator);
  await trade(initiator, responder, latest(responder, matchView).you_seat);
  await social(alice, bob, room);
  await phoneLayouts(alice);
  await auction(origin, initiator, responder);
  console.log('PASS two signed-in browser contexts, lobby refresh, live net worth and rent, trade, chat, emote, throwable, auction, match refresh and both phone layouts');
}

async function joinTable(page, code) {
  const mark = page.messages.length;
  await input(page, '#join-room [name="code"]', code);
  await page.click('#join-room button[type="submit"]');
  return waitMessage(page, message => message.type === 'room_update' && message.code === code, 'joined table', mark);
}

function emulateLegacyWelcome(page) {
  return page.call('Page.addScriptToEvaluateOnNewDocument', {
    source: `const originalParse = JSON.parse;
      JSON.parse = function (...args) {
        const message = originalParse.apply(this, args);
        if (message?.type === 'welcome') delete message.capabilities;
        return message;
      };`,
  });
}

async function openTwoPlayerTable(origin, newPage, { legacyFriend = false } = {}) {
  const host = await newPage();
  const friend = await newPage();
  if (legacyFriend) await emulateLegacyWelcome(friend);
  await Promise.all([login(host, origin, 'Alice'), login(friend, origin, 'Bob')]);
  const room = await createRoom(host);
  await joinTable(friend, room.code);
  await host.click('[data-pick-pawn="crown"]');
  await friend.click('[data-pick-pawn="tractor"]');
  const mark = host.messages.length;
  await friend.click('[data-ready="true"]');
  await waitMessage(host, message => message.type === 'room_update' && message.seats[1]?.ready, 'Bob is ready', mark);
  return { host, friend, room };
}

async function startTable(host, friend) {
  const marks = [host.messages.length, friend.messages.length];
  await host.click('#start-match');
  const starts = await Promise.all([host, friend].map((page, index) =>
    waitMessage(page, message => message.type === 'match_start', 'match starts', marks[index])));
  await Promise.all([host, friend].map(async page => {
    await assertBoard(page);
    await dismissOnboarding(page);
  }));
  return starts;
}

async function building(origin, newPage) {
  const { host, friend } = await openTwoPlayerTable(origin, newPage, { legacyFriend: true });
  const [start] = await startTable(host, friend);
  await friend.click('#table-options-toggle');
  assert.equal(await friend.evaluate(visible('#resign-match')), false, 'legacy welcome keeps Resign hidden');
  await friend.click('#close-table-options');
  const group = 'Mash Quarter';
  const [first, second, last] = start.board.spaces.flatMap((space, index) => space.group === group ? [index] : []);
  assert.equal(start.state.current_seat, start.you_seat);
  assert.deepEqual([first, second, last].map(index => start.state.properties[index].owner), [0, 0, 1]);
  assert.ok(await host.evaluate(`cartopolyClient.action(${JSON.stringify({
    type: 'propose_trade', target: 1, offer: { cash: 40, properties: [] }, request: { cash: 0, properties: [last] },
  })})`));
  await friend.click(action('accept_trade'));
  const completed = await waitMessage(host, event('trade_accepted'), 'trade completes a colour group');
  assert.equal(completed.state.properties[first].rent_now, 2 * start.state.properties[first].rent_now);
  await host.wait(`document.querySelector('.group-complete-notice')?.textContent.includes(
    'You can now build. Rent is already doubled.')`, 'colour group completion notice');
  assert.match(await host.evaluate("document.querySelector('.group-complete-notice').textContent"), /You own all of Mash Quarter/);
  for (const [width, height] of [[390, 844], [360, 780]]) {
    await settleBoard(host, width, height);
    assert.ok(await host.evaluate(`${visible(action('build_now'))} && ${visible(action('build_mode'))} && scrollY === 0`),
      `Build controls are reachable without scrolling at ${width}x${height}`);
  }
  await settleBoard(host, 1280, 800);
  await save(host, 'v3/group-complete-notice-1280x800');
  await host.click(action('build_now'));
  for (const [width, height] of [[1280, 800], [390, 844], [915, 412]]) {
    await settleBoard(host, width, height);
    assert.equal(await host.evaluate(`document.querySelector('${square(first)}[data-buildable] .build-price')?.textContent`), '+80 G');
    assert.ok(await host.evaluate(`getComputedStyle(document.querySelector('${square(second)}')).filter.includes('brightness')`));
    assert.equal(await host.evaluate("document.querySelectorAll('.build-levels [data-next]').length"), 1);
    assert.ok(await host.evaluate(`[...document.querySelectorAll('.square[data-buildable]')].every(tile => {
      const badge = tile.querySelector('.build-price').getBoundingClientRect();
      return ['.square-price', '.square-owner'].every(selector => {
        const figure = tile.querySelector(selector).getBoundingClientRect();
        return badge.right <= figure.left || figure.right <= badge.left ||
          badge.bottom <= figure.top || figure.bottom <= badge.top;
      });
    })`), 'build badges leave the prices and owner flags clear');
    // Badges ignore pointer events, which hit-testing honours, so enable them just for this probe.
    assert.equal(await host.evaluate(`(() => {
      const badges = [...document.querySelectorAll('.square[data-buildable] .build-price')];
      const hidden = badges.filter(badge => {
        badge.style.pointerEvents = 'auto';
        const box = badge.getBoundingClientRect();
        const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        badge.style.pointerEvents = '';
        return !badge.contains(hit);
      }).map(badge => badge.closest('.square').dataset.space);
      return (badges.length ? 'badges' : 'no badges') + '; hidden: ' + hidden.join(',');
    })()`), 'badges; hidden: ', `every build badge is on top at ${width}x${height}`);
    if (width === 915) {
      await assertLandscape(host, 2, 'build');
      await save(host, 'v3/landscape-915x412-build-mode');
    } else {
      await save(host, `v3/build-mode-${width}x${height}`);
    }
  }
  await settleBoard(host, 1280, 800);
  await tap(host, ...await tilePoint(host, second));
  await host.wait(`document.querySelector('.build-hint').textContent.includes('Gravy Lane comes first in board order')`,
    'explanation of which title builds first');
  await tap(host, ...await tilePoint(host, first));
  await host.click(close);
  assert.equal(latest(host, matchView).seq, completed.seq, 'Cancelling does not send a build');
  await tap(host, ...await tilePoint(host, first));
  await host.click(action('confirm_building'));
  const built = await waitMessage(host, event('built'), 'server accepted the building');
  assert.equal(built.state.properties[first].level, 1);
  await host.wait(visible(`${square(second)}[data-buildable]`), 'next even build is marked');
  await tap(host, ...await tilePoint(host, first));
  await host.wait(`document.querySelector('.build-hint').textContent.includes('Build evenly: put a building on Butter Bridge first')`,
    'even-building explanation');
  await host.click(action('exit_build'));
  await host.click(action('build_mode'));
  await host.wait(visible(`${square(second)}[data-buildable]`), 'next even build is marked');
  await host.click(action('exit_build'));
  await host.click(square(first));
  assert.match(await host.evaluate("document.querySelector('.deed-rents [aria-current=true]').textContent"), /1 Sprout/);
  assert.equal(await host.evaluate(`document.querySelector('${action('build_confirm')}').textContent`), 'Build (80 G)');
  await host.click(action('sell_building_confirm'));
  await host.click(action('confirm_building'));
  const sold = await waitMessage(host, event('building_sold'), 'server accepted the building sale');
  assert.equal(sold.state.properties[first].level, 0);
  console.log('PASS group completion, desktop and phone build mode, even building, cancel, confirmation and deed sale');
}

async function resignAndRematch(origin, newPage) {
  const { host, friend, room } = await openTwoPlayerTable(origin, newPage);
  await addBots(host, [2]);
  await host.evaluate(`cartopolyClient.send({ type: 'set_settings', preset: 'custom',
    settings: { round_limit: 20, turn_timer: null, twist: 'market', dealt_properties: 2 } })`);
  await host.wait(`!document.querySelector('#room-settings .rules-edited').hidden`, 'custom rematch settings');
  await friend.click('[data-ready="true"]');
  const [start] = await startTable(host, friend);
  for (const page of [host, friend]) {
    assert.deepEqual(latest(page, message => message.type === 'welcome').capabilities, { play_again: true, resign: true });
  }
  const confirm = '#resign-dialog';
  async function openResign(page) {
    await page.click('#table-options-toggle');
    await page.click('#resign-match');
    await page.wait(visible(`${confirm}[open]`), 'resignation confirmation dialog');
  }
  await settleBoard(friend, 1280, 800);
  await openResign(friend);
  assert.equal(await friend.evaluate("document.querySelector('#resign-description').textContent"),
    'Your titles go back to the bank and you can keep watching.');
  await save(friend, 'v3/resign-confirm-1280x800');
  await friend.click(`${confirm} [value="cancel"]`);
  assert.equal(latest(friend, matchView).seq, start.seq);
  await openResign(friend);
  await friend.click(`${confirm} [value="resign"]`);
  const resigned = await waitMessage(friend, event('resigned'), 'Bob resigns');
  assert.equal(resigned.state.players[resigned.you_seat].resigned, true);
  assert.equal(resigned.state.players[resigned.you_seat].cash, 0);
  assert.equal(resigned.state.seats[resigned.you_seat].autopilot, false);
  await friend.wait(`document.querySelector('#match-meta').textContent.includes('You resigned') &&
    document.querySelector('#resign-match').hidden && !document.querySelector('.board-piece.is-you:not([hidden])')`, 'resigned spectator state');
  await settleBoard(friend, 390, 844);
  await save(friend, 'v3/resigned-spectator-390x844');
  await friend.click('[data-social="chat"]');
  await friend.wait(`[...document.querySelectorAll('.social-line-text')].filter(line => line.textContent === 'Bob resigned.').length === 1`,
    'one resignation line in chat');
  await input(friend, '#table-chat [name="message"]', 'Still watching!');
  await friend.click('#table-chat button[type="submit"]');
  await waitMessage(host, message => message.type === 'chat' && message.text === 'Still watching!', 'resigned player can chat');
  await friend.click('[data-social="close-chat"]');
  await friend.click('[data-social="emotes"]');
  await friend.click('.social-choice[aria-label="Celebrate"]');
  await waitMessage(host, message => message.type === 'emote' && message.seat === resigned.you_seat, 'resigned player can emote');
  assert.equal((await readActivity(host)).filter(line => line === 'Bob resigned.').length, 1);
  await host.click(close);
  await openResign(host);
  await host.click(`${confirm} [value="resign"]`);
  const finished = await waitMessage(host, message => message.type === 'match_end', 'last opponent resignation ends the match');
  assert.deepEqual(finished.winners, [2]);
  for (const page of [host, friend]) await page.wait(visible('#play-again'), 'Play again on results');
  const legacyWelcome = await emulateLegacyWelcome(friend);
  await friend.call('Page.reload');
  await friend.wait(`${visible('#match-results')} && !${visible('#play-again')}`, 'legacy welcome keeps Play again hidden');
  await friend.call('Page.removeScriptToEvaluateOnNewDocument', legacyWelcome);
  await friend.call('Page.reload');
  await friend.wait(visible('#play-again'), 'capabilities restored on the finished match');
  await save(host, 'v3/end-screen-play-again-1280x800');
  await host.click('#play-again');
  await host.wait(`document.querySelector('#rematch-progress')?.textContent === '1 of 2 back' &&
    document.querySelector('#start-match').disabled`, 'host waits for the returning player and ready marks');
  await friend.click('#play-again');
  await host.wait(`document.querySelector('#rematch-progress')?.textContent === '2 of 2 back'`, 'both humans returned');
  const returned = latest(host, message => message.type === 'room_update');
  assert.equal(returned.code, room.code);
  assert.equal(returned.preset, start.preset);
  assert.deepEqual(returned.settings, start.settings);
  assert.deepEqual(returned.seats.map(seat => seat?.pawn).slice(0, 3), start.state.seats.map(seat => seat.pawn));
  assert.equal(latest(friend, message => message.type === 'room_update').you_seat, resigned.you_seat);
  assert.equal(returned.seats[2].kind, 'bot');
  await save(host, 'v3/lobby-rematch-1280x800');
  const mark = friend.messages.length;
  await friend.call('Page.reload');
  await waitMessage(friend, message => message.type === 'room_update' && message.code === room.code,
    'resume rematch lobby with the same seat token', mark);
  await Promise.all([host, friend].map(page => page.click('[data-ready="true"]')));
  await host.wait("!document.querySelector('#start-match').disabled", 'host can start after everyone is ready');
  assert.equal(latest(host, matchView).match_id, start.match_id);
  const [rematch] = await startTable(host, friend);
  assert.notEqual(rematch.match_id, start.match_id);
  assert.equal(rematch.code, start.code);
  assert.deepEqual(rematch.state.seats, start.state.seats);
  console.log('PASS resign confirmation, spectator chat and emotes, same-room rematch, lobby refresh and manual start');
}

async function resignDuringPlayback(origin, newPage) {
  const page = await newPage();
  await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `
    const probe = window.resignProbe = { sends: 0, syncs: 0, toasts: [] };
    window.WebSocket = class extends WebSocket {
      constructor(...args) {
        super(...args);
        this.addEventListener('message', ({ data }) => {
          const message = JSON.parse(data);
          if (!message.events?.some(event => event.type === 'resigned' && event.seat === message.you_seat)) return;
          const confirmed = performance.now();
          const resign = document.querySelector('#resign-match');
          probe.playbackAtConfirmation = !!document.querySelector('.game[data-playing]');
          probe.sheetAtConfirmation = !document.querySelector('#overlay').hidden;
          const check = () => {
            const out = document.querySelector('#match-meta').textContent.includes('You resigned');
            const controls = document.querySelector('.turn-actions button, .turn-extra button:not([data-action="history"]), [data-action="build_now"]');
            if (out && resign.hidden && !controls && document.querySelector('#overlay').hidden) {
              probe.ms = performance.now() - confirmed;
              probe.playbackAtFeedback = !!document.querySelector('.game[data-playing]');
              resign.click();
              this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify({ type: 'error', code: 'wrong_player' }) }));
            } else if (performance.now() - confirmed <= 300) requestAnimationFrame(check);
          };
          requestAnimationFrame(check);
        });
      }
      send(data) {
        const message = JSON.parse(data);
        if (message.type === 'sync') probe.syncs++;
        if (message.action?.type === 'resign' && ++probe.sends === 1) {
          probe.playbackAtSend = !!document.querySelector('.game[data-playing]');
          queueMicrotask(() => {
            const resign = document.querySelector('#resign-match');
            probe.pending = resign.disabled && resign.textContent === 'Resigning???' &&
              document.querySelector('#match-meta').textContent.includes('Resigning???');
            resign.click();
            document.querySelector('.square[data-space="1"]').click();
          });
        }
        super.send(data);
      }
    };
    window.addEventListener('DOMContentLoaded', () => {
      const error = document.querySelector('#game-error');
      if (error) new MutationObserver(() => {
        if (!error.hidden) probe.toasts.push(error.textContent.trim());
      }).observe(error, { attributes: true, childList: true, subtree: true });
    });
  ` });
  await login(page, origin, 'Playback Tester');
  await createRoom(page);
  await addBots(page, [1, 2]);
  await page.evaluate(`cartopolyClient.send({ type: 'set_settings', preset: 'custom',
    settings: { twist: 'classic', dealt_properties: 0, turn_timer: null, speed_die: false } })`);
  await waitMessage(page, message => message.preset === 'custom', 'resignation fixture settings');
  await page.click('#start-match');
  const start = await waitMessage(page, message => message.type === 'match_start', 'bot starts the match');
  assert.notEqual(start.state.current_seat, start.you_seat);
  await assertBoard(page);
  await dismissOnboarding(page);
  await page.click('#table-options-toggle');
  await page.click('#resign-match');
  await page.wait(`document.querySelector('.game[data-playing]')`, 'bot roll playback');
  await page.click('#resign-dialog [value="resign"]');
  await waitMessage(page, event('resigned'), 'server confirms resignation');
  const probe = await page.wait('window.resignProbe.ms !== undefined && window.resignProbe', 'resignation feedback by the next paint');
  assert.ok(probe.playbackAtSend && probe.playbackAtConfirmation && probe.playbackAtFeedback && probe.sheetAtConfirmation, JSON.stringify(probe));
  assert.ok(probe.ms <= 300 && probe.pending, JSON.stringify(probe));
  assert.equal(probe.sends, 1, 'repeated taps send exactly one resignation');
  assert.equal(probe.syncs, 1, 'out-of-game action rejection requests a sync');
  assert.deepEqual(probe.toasts, []);
  console.log(`PASS resign during bot playback: ${probe.ms.toFixed(1)}ms to visible feedback, ${probe.sends} request, ${probe.toasts.length} toasts`);
}

async function doublesFeedback(origin, newPage) {
  const { host, friend } = await openTwoPlayerTable(origin, newPage);
  await host.evaluate(`cartopolyClient.send({ type: 'set_settings', preset: 'custom',
    settings: { twist: 'classic', dealt_properties: 0, turn_timer: null, speed_die: false } })`);
  await waitMessage(friend, message => message.preset === 'custom', 'doubles fixture settings');
  await friend.click('[data-ready="true"]');
  const [start] = await startTable(host, friend);
  assert.equal(start.state.current_seat, start.you_seat);
  await checkHeaderChips(host);
  let view = start;
  for (const count of [1, 2, 3]) {
    const mark = host.messages.length;
    await host.click(action('roll'));
    const rolled = await waitMessage(host, event('rolled'), `doubles roll ${count}`, mark);
    const { dice } = rolled.events.find(({ type }) => type === 'rolled');
    assert.equal(dice[0], dice[1]);
    assert.equal(rolled.state.extra_roll, count < 3);
    const copy = count === 3 ? ['Third doubles: off to the Compost'] : ['Doubles! Roll again', `${count} of 2 bonus rolls`];
    if (count === 2) copy.push('A third doubles sends you to the Compost.');
    await Promise.all([host, friend].map(page => page.wait(`JSON.stringify([...document.querySelector('.turn-doubles').children]
      .map(node => node.textContent)) === ${JSON.stringify(JSON.stringify(copy))}`, `turn panel shows doubles ${count}`)));
    assert.equal(await host.evaluate(`document.querySelector('.board-doubles').textContent`), copy.join(''));
    assert.equal(await friend.evaluate(`document.querySelector('.board-doubles').textContent`), '');
    if (count === 3) {
      assert.deepEqual(rolled.events.map(({ type }) => type), ['rolled', 'compost_entered']);
      break;
    }
    view = await playUntil([host, friend], host, { ...rolled, board: view.board }, `bonus roll ${count}`,
      state => state.phase === 'roll' && state.current_seat === start.you_seat, 5);
    await host.wait(`document.querySelector('[data-action="roll"]')?.textContent === 'Bonus roll'`, 'bonus roll button');
    if (await host.evaluate(visible(close))) await host.click(close);
    if (count === 2) {
      for (const [width, height] of [[1280, 800], [915, 412]]) {
        await settleBoard(host, width, height);
        for (const selector of ['.board-doubles', '.turn-doubles', action('roll')]) {
          assert.ok(await host.evaluate(visible(selector)), `${selector} at ${width}x${height}`);
        }
        if (width === 915) {
          const strip = await host.evaluate(`(() => {
            const bounds = selector => document.querySelector(selector).getBoundingClientRect();
            const notice = bounds('.turn-doubles'), roll = bounds('.turn .roll');
            const title = bounds('.turn-doubles strong'), count = bounds('.turn-doubles > span');
            const warning = bounds('.turn-doubles .doubles-warning');
            return { width: notice.width, height: notice.height, full: notice.width === roll.width,
              above: notice.bottom <= roll.top && roll.top - notice.bottom <= 4,
              sameLine: Math.abs(title.top - count.top) <= 1,
              warningBelow: warning.top >= title.bottom && warning.height <= 16 };
          })()`);
          assert.ok(strip.full && strip.above && strip.sameLine && strip.warningBelow, JSON.stringify(strip));
          console.log(`PASS landscape doubles strip: ${Math.round(strip.width)}×${Math.round(strip.height)}px above Bonus roll`);
        }
        await save(host, `game/doubles-banner-${width}x${height}`);
      }
      await settleBoard(host, 1280, 800);
    }
  }
  console.log('PASS all three doubles outcomes on the roller and other player, 2 banner viewport checks');
}

async function achievementsFilters(origin, newPage) {
  const page = await newPage();
  await login(page, origin, 'Achievements Tester');
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  const left = '[data-direction="-1"]';
  const right = '[data-direction="1"]';
  const bar = '#achGameFilter';
  const scrollLeft = `document.querySelector('${bar}').scrollLeft`;
  const point = (game) => `(() => {
    const chip = document.querySelector(${JSON.stringify(`${bar} [data-game="${game}"]`)});
    const row = chip.parentElement.getBoundingClientRect();
    const { left, right, top, height } = chip.getBoundingClientRect();
    const x = Math.round((left + right) / 2), y = Math.round(top + height / 2);
    return left >= row.left - 1 && right <= row.right + 1 && chip.contains(document.elementFromPoint(x, y)) ? { x, y } : false;
  })()`;

  for (const [width, height] of [[1456, 720], [1280, 800], [768, 1024], [390, 844]]) {
    const size = `${width}x${height}`;
    const narrow = width <= 900;
    await page.resize(width, height, narrow);
    await page.navigate(`${origin}/achievements/`);
    await page.wait(`document.querySelectorAll('${bar} button').length > 8`, 'achievement game catalog');
    await page.evaluate('document.fonts.ready.then(() => true)');
    const games = await page.evaluate(`[...document.querySelectorAll('${bar} button')].map(chip => chip.dataset.game)`);
    assert.ok(games.includes('cartopoly'), 'Cartopoly is listed in the game chips');
    const rows = await page.evaluate(`new Set([...document.querySelectorAll('${bar} button')].map(chip => chip.offsetTop)).size`);
    assert.equal(rows === 1, narrow, `${size} chip wrapping`);
    if (width === 1456 || width === 390) await save(page, `site/achievements-${size}`);
    if (narrow) {
      assert.ok(await page.evaluate(`document.querySelector('.ach-game-viewport').hasAttribute('data-more-right')`));
      assert.equal(await page.evaluate(point(games.at(-1))), false, `${size} last chip starts outside the row`);
    }
    for (const game of games) {
      let hit = await page.evaluate(point(game));
      for (let step = 0; narrow && !hit && step < games.length; step++) {
        assert.equal(await page.evaluate(`document.querySelector('${right}').getAttribute('aria-disabled')`), 'false', `${size} needs another scroll for ${game}`);
        await page.click(right);
        hit = await page.evaluate(point(game));
      }
      assert.ok(hit, `${size} ${game} chip hit test`);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await page.call('Input.dispatchMouseEvent', { type, ...hit, button: 'left', clickCount: 1 });
      }
      assert.equal(await page.evaluate(`document.querySelector('${bar} [aria-pressed="true"]').dataset.game`), game);
    }
    if (narrow) {
      await page.wait(`document.querySelector('${right}').getAttribute('aria-disabled') === 'true'`, 'right scroll limit');
      const end = await page.evaluate(scrollLeft);
      await page.click(left);
      const middle = await page.wait(`${scrollLeft} < ${end} && ${scrollLeft}`, 'left arrow moves the chips');
      const at = await page.evaluate(`(() => { const r = document.querySelector('${bar}').getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; })()`);
      for (const [deltaX, deltaY] of [[0, -100], [-100, 0]]) {
        const before = await page.evaluate(scrollLeft);
        await page.call('Input.dispatchMouseEvent', { type: 'mouseWheel', ...at, deltaX, deltaY });
        await page.wait(`${scrollLeft} < ${before}`, deltaX ? 'horizontal trackpad scroll' : 'vertical mouse wheel scroll');
      }
      assert.ok(await page.evaluate(scrollLeft) < middle);
      await page.evaluate(`document.querySelector('${bar} button').focus()`);
      for (const game of games.slice(1)) {
        await key(page, 'Tab', 9);
        assert.equal(await page.evaluate('document.activeElement.dataset.game'), game);
        assert.ok(await page.evaluate(point(game)), `${size} Tab reveals ${game}`);
      }
      await page.call('Emulation.setTouchEmulationEnabled', { enabled: true });
      const touch = await page.evaluate(`(() => { const r = document.querySelector('${bar}').getBoundingClientRect();
        return { x: Math.round(r.left + r.width / 3), y: Math.round(r.top + r.height / 2) }; })()`);
      const beforeTouch = await page.evaluate(scrollLeft);
      await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] });
      for (const dx of [20, 45, 80, 120]) {
        await page.call('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: touch.x + dx, y: touch.y }] });
      }
      await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await page.wait(`${scrollLeft} < ${beforeTouch}`, 'touch swipe scrolls the chip row');
      await page.call('Emulation.setTouchEmulationEnabled', { enabled: false });
    }
    console.log(`PASS achievements ${size}: ${games.length} chip clicks via elementFromPoint, ${rows} row(s)`);
  }
}

async function achievementsMatch(origin, newPage) {
  const { host, friend } = await openTwoPlayerTable(origin, newPage);
  await startTable(host, friend);
  await friend.click('#table-options-toggle');
  await friend.click('#resign-match');
  await friend.click('#resign-dialog [value="resign"]');

  const [won, lost] = await Promise.all([host, friend].map(page =>
    waitMessage(page, ({ type }) => type === 'match_end', 'achievement match results')));
  const names = ['Fresh Spud', 'First Harvest', 'Last Spud Standing'];
  assert.deepEqual(won.achievements_unlocked.map(({ name }) => name), names);
  assert.deepEqual(lost.achievements_unlocked.map(({ name }) => name), ['Fresh Spud']);
  const list = '.result-achievements';
  await host.wait(`${visible(list)} && document.querySelector('${list} li')`, 'winner unlocks on results');
  assert.equal(await host.evaluate("document.querySelector('#result-achievements-title').textContent"), 'Achievements unlocked');
  assert.deepEqual(await host.evaluate(`[...document.querySelectorAll('${list} li')].map(item => item.textContent)`), names);
  await friend.wait(`document.querySelector('${list} li')?.textContent === 'Fresh Spud'`, 'resigning player sees own unlock');
  for (const [width, height] of [[390, 844], [915, 412], [1280, 800]]) {
    await host.resize(width, height, width < 1000);
    await host.wait(`${visible(list)} && ${visible('#match-winner')}`, `result unlocks visible at ${width}x${height}`);
    assert.ok(await host.evaluate(`(() => {
      const list = document.querySelector('${list}');
      const bounds = list.getBoundingClientRect();
      return bounds.left >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight
        && document.documentElement.scrollWidth <= innerWidth && list.scrollWidth <= list.clientWidth;
    })()`), `${width}x${height} result unlocks fit in the viewport`);
    await save(host, `game/achievements-${width}x${height}`);
    console.log(`PASS match unlocks ${width}x${height}: ${names.join(', ')}`);
  }

  await host.resize(390, 844, true);
  await host.navigate(`${origin}/achievements/`);
  const chip = '#achGameFilter [data-game="cartopoly"]';
  await host.wait(`document.querySelector('${chip}')`, 'Cartopoly achievement chip');
  await host.evaluate(`document.querySelector('${chip}').scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'instant' })`);
  await host.click(chip);
  await host.wait(`document.querySelector('${chip}').getAttribute('aria-pressed') === 'true'
    && document.querySelector('${chip} img').naturalWidth > 0
    && document.querySelectorAll('#game-cartopoly .ach-card').length === 26
    && document.querySelectorAll('#game-cartopoly .ach-card.earned').length === 3
    && ${visible('#g-cartopoly')}`, 'Cartopoly catalog and persisted wins');
  await save(host, 'site-achievements-390x844');
  console.log('PASS Cartopoly chip and three earned achievements on the mobile site');
}

async function checkHeaderChips(page) {
  let total = 0;
  for (const [width, height] of [[1920, 1080], [1440, 900], [1366, 768], [1280, 720]]) {
    await settleBoard(page, width, height);
    const chips = await page.evaluate(`(() => {
      const bar = document.querySelector('#match-meta');
      const header = bar.closest('.page-head').getBoundingClientRect();
      const box = bar.getBoundingClientRect();
      return [...bar.querySelectorAll('.tag')].map(chip => {
        const rect = chip.getBoundingClientRect();
        return { text: chip.textContent, fits: chip.scrollWidth <= chip.clientWidth &&
          [box, header].every(b => rect.left >= b.left && rect.right <= b.right && rect.top >= b.top && rect.bottom <= b.bottom) };
      });
    })()`);
    assert.ok(chips.length >= 2 && chips.every(chip => chip.fits), `${width}x${height}: ${JSON.stringify(chips)}`);
    total += chips.length;
  }
  await settleBoard(page, 1280, 800);
  console.log(`PASS desktop header: ${total} unclipped chip measurements across four viewports`);
}

async function checkChatBoard(page, seat) {
  const sizes = [[390, 844], [360, 740], [412, 915], [915, 412], [844, 390], [740, 360], [667, 375],
    [932, 430], [1024, 600], [1280, 800]];
  const measure = () => page.evaluate(`(() => {
    const chat = document.querySelector('#table-chat');
    const picker = document.querySelector('#social-popover:not([hidden])');
    const board = document.querySelector('#table-board').getBoundingClientRect();
    const protectedControls = '#table-board, #dice, [data-social-piece="${seat}"], .turn button, .header-table-tools button';
    const targets = [...document.querySelectorAll(protectedControls)].filter(node => node.checkVisibility());
    const overlaps = [chat.open ? chat : null, picker].filter(Boolean).flatMap(panel => {
      const a = panel.getBoundingClientRect();
      return targets.filter(node => {
        const b = node.getBoundingClientRect();
        return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 &&
          Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1;
      }).map(node => node.id || node.dataset.action || node.className);
    });
    return { rect: [board.x, board.y, board.width, board.height], overlaps, open: chat.open,
      expanded: chat.hasAttribute('data-expanded'), picker: picker?.dataset.kind };
  })()`);
  const activate = selector => page.evaluate(`document.querySelector(${JSON.stringify(selector)}).click()`);
  for (const [width, height] of sizes) {
    await settleBoard(page, width, height);
    const dimensions = `${width}x${height}`;
    const closed = await measure();
    assert.equal(closed.open, false, `${dimensions} chat starts closed`);
    await activate(await page.evaluate(`${visible('#chat-tab')}`) ? '#chat-tab' : '[data-social="chat"]');
    const open = await measure();
    assert.equal(open.open, true, `${dimensions} chat is open`);
    const composer = await page.evaluate(`(() => {
      const hit = ${hitTest};
      return ['#table-chat input', '#table-chat button[type="submit"]'].map(selector =>
        hit(document.querySelector(selector), undefined, true));
    })()`);
    assert.deepEqual(composer, [true, true], `${dimensions} chat input and Send are reachable`);
    await activate('#table-chat .chat-expand');
    const expanded = await measure();
    assert.equal(expanded.expanded, true, `${dimensions} chat is expanded`);
    await activate('.chat-emotes');
    const picker = await measure();
    assert.equal(picker.picker, 'emotes', `${dimensions} emote picker is open`);
    await activate('#social-popover .close-button');
    await activate('[data-social="close-chat"]');
    const reclosed = await measure();
    assert.equal(reclosed.open, false, `${dimensions} chat reclosed`);
    const assertBoardRect = (reference, state, measurement) => {
      assert.ok(measurement.rect.every((value, index) => Math.abs(value - reference.rect[index]) <= 1),
        `${dimensions} ${state} moved or resized the board: ${reference.rect} → ${measurement.rect}`);
      assert.deepEqual(measurement.overlaps, [], `${dimensions} ${state} overlaps the board or match controls`);
    };
    for (const [state, measurement] of Object.entries({ open, expanded, picker, reclosed })) {
      assertBoardRect(closed, state, measurement);
    }
    if (width < height) {
      await activate('[data-social="chat"]');
      await activate('#table-chat .chat-expand');
      await page.evaluate("scrollTo({ top: document.scrollingElement.scrollHeight, behavior: 'instant' })");
      assert.ok(await page.evaluate('scrollY > 0'), `${dimensions} expanded chat allows scrolling`);
      const atBottom = await measure();
      await page.click('#table-chat .chat-expand');
      await page.evaluate('new Promise(done => requestAnimationFrame(done))');
      const collapsed = await measure();
      assert.equal(collapsed.expanded, false);
      assertBoardRect(atBottom, 'collapse at the bottom of the page', collapsed);
      await page.click('[data-social="close-chat"]');
      await page.evaluate('new Promise(done => requestAnimationFrame(done))');
      const closedWhileScrolled = await measure();
      assert.equal(closedWhileScrolled.open, false);
      assertBoardRect(atBottom, 'close at the bottom of the page', closedWhileScrolled);
    }
    const size = ({ rect }) => rect.slice(2).map(value => value.toFixed(2)).join('x');
    console.log(`PASS Cartopoly board ${dimensions}: closed ${size(closed)}, open ${size(open)}, expanded ${size(expanded)}, picker ${size(picker)}`);
  }
}

async function phoneChat(origin, newPage) {
  const { host, friend } = await openTwoPlayerTable(origin, newPage);
  const [start] = await startTable(host, friend);
  const chat = '#table-chat';
  const field = `${chat} input`;
  const closeChat = '[data-social="close-chat"]';
  const openChat = '[data-social="chat"]';
  const sample = [
    { seat: 1, name: 'Bob', text: 'Good luck!' },
    { seat: 1, name: 'Bob', text: 'See you at Harvest.' },
    { seat: 0, name: 'Alice', text: '🎉', reaction: 'emote' },
    ...[0, 3000, 6000, 11000].map(ts => ({ seat: 1, name: 'Bob', text: 'Threw a tomato at Alice.', reaction: 'throw', ts })),
  ].map(line => ({ ...line, pawn: start.state.seats[line.seat].pawn }));
  await host.evaluate(`cartopolySocial.setHistory(${JSON.stringify(sample)})`);
  await checkChatBoard(host, start.you_seat);
  await settleBoard(host, 390, 844);
  await host.click(openChat);
  const portrait = await host.evaluate(`(() => {
    const hit = ${hitTest};
    const get = selector => document.querySelector(selector);
    const bounds = node => node.getBoundingClientRect();
    const board = bounds(get('.board'));
    const topTiles = [...document.querySelectorAll('.board .square')].filter(tile => {
      const r = bounds(tile);
      return r.top + r.height / 2 < board.top + board.height / 2;
    });
    return { height: bounds(get('${chat}')).height, viewport: innerHeight, modal: get('${chat}').matches(':modal'),
      topTiles: topTiles.length, reachable: topTiles.filter(tile => hit(tile)).length,
      turn: hit(get('.turn .roll')), compose: bounds(get('.social-chat-form')).height,
      heights: [...document.querySelectorAll('.social-line')].map(line => bounds(line).height),
      gap: getComputedStyle(get('.social-chat-list')).rowGap, font: getComputedStyle(get('.social-line')).fontSize,
      continued: get('.social-line[data-continued] .social-line-text')?.textContent,
      lines: [...document.querySelectorAll('.social-line-text')].map(line => line.textContent) };
  })()`);
  assert.ok(!portrait.modal && portrait.height <= portrait.viewport * 0.4, JSON.stringify(portrait));
  assert.ok(portrait.topTiles > 0 && portrait.topTiles === portrait.reachable && portrait.turn, JSON.stringify(portrait));
  assert.ok(portrait.compose >= 38 && portrait.compose <= 43 && portrait.heights.every(height => height <= 20), JSON.stringify(portrait));
  assert.equal(portrait.gap, '5px');
  assert.equal(portrait.font, '13px');
  assert.equal(portrait.continued, 'See you at Harvest.');
  assert.deepEqual(portrait.lines.slice(-3), ['🎉', '🍅 → Alice ×3', '🍅 → Alice']);
  await host.evaluate("document.querySelector('#table-chat').scrollIntoView({ block: 'nearest', behavior: 'instant' })");
  await save(host, 'game/chat-phone-390x844');
  assert.equal(await host.evaluate(visible('#chat-limit')), false);
  await input(host, field, 'a'.repeat(151));
  assert.equal(await host.evaluate(visible('#chat-limit')), true);
  await input(host, field, '');
  await host.click('.chat-expand');
  assert.equal(await host.evaluate(`document.querySelector('${chat}').offsetHeight`), 633);
  await host.click('.chat-expand');
  await host.call('Emulation.setTouchEmulationEnabled', { enabled: true });
  const y = await host.evaluate("Math.ceil(document.querySelector('.social-chat-head').getBoundingClientRect().top) + 12");
  for (const [type, touchPoints] of [['touchStart', [{ x: 36, y }]], ['touchMove', [{ x: 38, y: y + 60 }]], ['touchEnd', []]]) {
    await host.call('Input.dispatchTouchEvent', { type, touchPoints });
  }
  await host.wait(`!document.querySelector('${chat}').open`, 'swipe closes compact chat');
  await host.click(openChat);
  const outside = await host.evaluate(`(() => {
    const dice = document.querySelector('#dice');
    dice.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    const { left, top, width, height } = dice.getBoundingClientRect();
    return [left + width / 2, top + height / 2];
  })()`);
  await tap(host, ...outside);
  await host.wait(`!document.querySelector('${chat}').open`, 'outside tap closes compact chat');
  await host.call('Emulation.setTouchEmulationEnabled', { enabled: false });
  await host.click(openChat);
  await host.click(closeChat);
  console.log(`PASS portrait chat: ${portrait.height.toFixed(1)}px panel, ${portrait.compose}px compose, ${portrait.reachable} top-half tiles and Roll reachable`);

  await settleBoard(host, 915, 412);
  await host.click('#chat-tab');
  const landscape = await host.evaluate(`(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect();
    const sidebar = rect('.game-sidebar'), chat = rect('${chat}'), board = rect('.board');
    return { width: chat.width, height: chat.height, clears: chat.right <= board.left && chat.left >= sidebar.left &&
      chat.right <= sidebar.right && chat.top >= sidebar.top && chat.bottom <= sidebar.bottom,
      playersHidden: !document.querySelector('.players').checkVisibility(), roll: ${visible('.turn .roll')},
      tabs: ${visible('#players-tab')} && ${visible('#chat-tab')}, send: ${visible('#table-chat button[type="submit"]')},
      emoteSize: [rect('.chat-emotes').width, rect('.chat-emotes').height],
      emotes: ${visible('.chat-emotes')} && rect('.chat-emotes').width >= 40 && rect('.chat-emotes').height >= 40 };
  })()`);
  assert.ok(landscape.clears && landscape.playersHidden && landscape.roll && landscape.tabs && landscape.send && landscape.emotes, JSON.stringify(landscape));
  await save(host, 'game/chat-phone-915x412');
  await host.click('#players-tab');
  assert.ok(await host.evaluate(visible('.players')));
  assert.equal(await host.evaluate(visible(chat)), false);
  await host.click('#chat-tab');
  await host.click(closeChat);
  console.log(`PASS landscape chat: ${Math.round(landscape.width)}×${Math.round(landscape.height)}px in left column, Players and Chat tabs`);
}

async function phonePages(origin, newPage) {
  const host = await newPage();
  await login(host, origin, 'ajba');
  await pickTheme(host, 'spud-farm');
  const surface = await host.evaluate('getComputedStyle(document.body).background');
  assert.ok(!surface.includes('78, 122, 44'), 'Board theme does not colour the page');
  const toast = '#game-error';
  const expectError = async (page, code, mark) => {
    const received = await waitFor(() => page.messages.slice(mark).find(message => message.code === code), code);
    page.messages.splice(page.messages.indexOf(received), 1);
  };
  for (const [width, height] of [[390, 844], [915, 412], [667, 375], [1280, 800]]) {
    await settleBoard(host, width, height);
    for (const selector of ['#create-room', '#join-room input[name="code"]', '#join-room button', '.room-identity', '.room-help-link']) {
      assert.ok(await host.evaluate(visible(selector)), `${width}x${height} home ${selector}`);
    }
    if (width !== 667) {
      await save(host, `site/start-${width}x${height}`);
      const mark = host.messages.length;
      await host.evaluate(`cartopolyClient.send({type: 'join_room', code: 'ZZZZ'})`);
      await expectError(host, 'room_not_found', mark);
      await host.wait(visible('#dismiss-error'), 'unobstructed toast dismiss button');
      const clearance = await host.evaluate(`(() => {
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const banner = rect('${toast}');
        return { gap: banner.top - rect('#site-bar').bottom, bottom: banner.bottom,
          title: rect('#page-title').top, viewport: innerHeight };
      })()`);
      assert.ok(clearance.gap >= 8 && clearance.bottom <= clearance.title && clearance.bottom < clearance.viewport,
        JSON.stringify(clearance));
      console.log(`PASS ${width}x${height} toast: ${clearance.gap}px below header, close button hit-testable`);
      if (width === 390) {
        await save(host, 'site/start-toast-390x844');
        const start = Date.now();
        await host.wait(`document.querySelector('${toast}').hidden`, 'toast auto-dismisses', 6200);
        console.log(`PASS toast automatically dismissed after ${Date.now() - start}ms`);
      } else {
        await host.click('#dismiss-error');
        assert.equal(await host.evaluate(visible(toast)), false);
      }
    }
  }
  await host.click('.room-help-link');
  assert.ok(await host.evaluate(`document.querySelector('#room-help').textContent.includes('Three doubles')`));
  await host.click('#room-help button');

  const stale = await newPage();
  await stale.call('Page.addScriptToEvaluateOnNewDocument', { source: `
    sessionStorage.setItem('cartopoly-seat', JSON.stringify({ match_id: 'expired', seat_token: 'x'.repeat(32) }));
    sessionStorage.setItem('cartopoly-room', JSON.stringify({code: 'ZZZZ'}));
    window.sawResumeToast = false;
    new MutationObserver(() => {
      if (document.querySelector('#game-error:not([hidden])')) window.sawResumeToast = true;
    }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  ` });
  await stale.navigate(origin + gamePath);
  await expectError(stale, 'resume_failed', 0);
  await stale.wait(`sessionStorage.getItem('cartopoly-seat') === null && !window.sawResumeToast && ${visible('#create-room')}`,
    'expired saved seat clears silently');
  await input(stale, '.room-guest input', 'Guest Tester');
  const nameMark = stale.messages.length;
  await stale.click('.room-guest button');
  await waitMessage(stale, message => message.type === 'welcome' && message.name === 'Guest Tester', 'inline guest name saved', nameMark);

  await settleBoard(host, 390, 844);
  const room = await createRoom(host);
  const checkLobby = async (page, width, height, primary, shot) => {
    await settleBoard(page, width, height);
    assert.equal(await page.evaluate('getComputedStyle(document.body).background'), surface);
    const layout = await page.evaluate(`(() => {
      const rect = selector => document.querySelector(selector).getBoundingClientRect();
      const content = document.querySelector('.lobby-content');
      const primary = rect('${primary}');
      return { codes: document.querySelectorAll('.room-code').length, dock: ${visible('.live-dock')},
        rulesOpen: document.querySelector('.lobby-rules').open, footer: rect('.lobby-footer').top,
        primaryBottom: primary.bottom, viewport: innerHeight, contentBottom: content.getBoundingClientRect().bottom,
        primaryHit: ${visible(primary)}, statusHit: ${visible('#room-start-status')} };
    })()`);
    const phone = width <= 680 || (width > height && width <= 1000 && height <= 500);
    assert.ok(layout.codes === 1 && !layout.dock && layout.primaryHit && layout.statusHit &&
      (phone || layout.contentBottom <= layout.footer) && layout.primaryBottom <= height, JSON.stringify(layout));
    if (phone) {
      // On phones the page itself scrolls, with the footer pinned, and the end of the room clears the footer.
      const scrolled = await page.evaluate(`(() => {
        for (const part of document.querySelectorAll('.lobby details')) { part.dataset.was = part.open; part.open = true; }
        const content = document.querySelector('.lobby-content'), root = document.scrollingElement;
        const before = root.scrollTop;
        scrollTo({ top: root.scrollHeight, behavior: 'instant' });
        const rect = selector => document.querySelector(selector).getBoundingClientRect();
        const result = { inner: content.scrollHeight - content.clientHeight, page: root.scrollTop,
          end: rect('.lobby-content').bottom, footer: rect('.lobby-footer').top, footerBottom: rect('.lobby-footer').bottom,
          primaryHit: ${visible(primary)}, statusHit: ${visible('#room-start-status')} };
        for (const part of document.querySelectorAll('.lobby details')) { part.open = part.dataset.was === 'true'; delete part.dataset.was; }
        scrollTo({ top: before, behavior: 'instant' });
        return result;
      })()`);
      assert.ok(scrolled.inner <= 1 && scrolled.page > 100 && scrolled.end <= scrolled.footer + 1 &&
        scrolled.footerBottom <= height + 1 && scrolled.primaryHit && scrolled.statusHit,
      `${width}x${height} room page scroll ${JSON.stringify(scrolled)}`);
    }
    await save(page, `site/${shot}`);
    console.log(`PASS ${width}x${height} lobby: ${Math.round(layout.footer - layout.contentBottom)}px between scroll area and footer, primary hit-testable`);
  };
  await checkLobby(host, 390, 844, '#start-match', 'lobby-host-390x844');
  assert.match(await host.evaluate(`document.querySelector('#rules-summary').textContent`), /Quick · Compact 32 · 20 rounds · Market events/);
  // The host edits the rules, so they start open for the host on phones; guests get them folded.
  assert.ok(await host.evaluate(`document.querySelector('.lobby-rules').open && document.querySelector('#start-match').disabled`));
  await checkLobby(host, 915, 412, '#start-match', 'lobby-915x412');
  await checkLobby(host, 1280, 800, '#start-match', 'lobby-1280x800');
  const friend = await newPage();
  await login(friend, origin, 'Bob');
  await settleBoard(friend, 390, 844);
  await joinTable(friend, room.code);
  await pickTheme(friend, 'spud-farm');
  await checkLobby(friend, 390, 844, '[data-ready]', 'lobby-guest-390x844');
  await friend.click('.lobby-rules summary');
  assert.ok(await friend.evaluate(`[...document.querySelectorAll('#room-settings input')].every(field => field.matches(':disabled'))`));
  await friend.click('[data-ready="true"]');

  await settleBoard(host, 390, 844);
  const filled = host.messages.length;
  await host.click('#fill-bots');
  await waitMessage(host, message => message.type === 'room_update' && message.seats.every(Boolean), 'Fill with bots', filled);
  const [start] = await startTable(host, friend);
  const roller = start.state.current_seat === start.you_seat ? host : friend;
  await roller.wait(visible(action('roll')), 'human can roll');
  for (const [width, height] of [[390, 844], [360, 780]]) {
    await settleBoard(roller, width, height);
    const layout = await roller.evaluate(`(() => {
      const hit = ${hitTest};
      const controls = [...document.querySelectorAll('#main :is(button, input, select, summary, a[href])')]
        .filter(control => !control.disabled && control.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
      return { controls: controls.length, blocked: controls.filter(control => !hit(control))
        .map(control => control.id || control.className || control.textContent.trim()),
        rollBottom: document.querySelector('${action('roll')}').getBoundingClientRect().bottom,
        boardBottom: document.querySelector('.board').getBoundingClientRect().bottom,
        scroll: scrollY, background: getComputedStyle(document.body).background, dock: ${visible('.live-dock')} };
    })()`);
    assert.ok(!layout.scroll && !layout.dock && layout.background === surface && layout.boardBottom <= height &&
      layout.rollBottom <= height && layout.blocked.length === 0, JSON.stringify(layout));
    await save(roller, `game/game-portrait-${width}x${height}`);
    await roller.click('#table-options-toggle');
    for (const selector of ['#board-palette', '#pawn-style-menu summary']) {
      assert.ok(await roller.evaluate(visible(selector)), `Portrait menu ${selector}`);
    }
    await roller.click('#close-table-options');
    console.log(`PASS ${width}x${height} portrait game: ${layout.controls} controls, board and Roll on-screen at scrollY 0`);
  }
  const managing = await playUntil([host, friend], host, start, 'portrait End turn',
    state => state.phase === 'manage' && state.current_seat === start.state.current_seat, 5);
  await roller.wait(`document.querySelector('.game:not([data-playing])')?.dataset.seq === '${managing.seq}'`, 'manage turn settled');
  if (await roller.evaluate(visible(close))) await roller.click(close);
  for (const [width, height] of [[390, 844], [360, 780]]) {
    await settleBoard(roller, width, height);
    assert.ok(await roller.evaluate(`${visible(action('end_turn'))} && scrollY === 0`),
      `End turn is reachable without scrolling at ${width}x${height}`);
  }
  const resumed = host.messages.length;
  await host.navigate(`${origin}${gamePath}?entry=home`);
  await waitMessage(host, message => message.type === 'match_start' && message.match_id === start.match_id, 'saved seat validated', resumed);
  await host.wait(visible('#rejoin-table'), 'live seat rejoin card');
  await host.click('#rejoin-table');
  await assertBoard(host);
  console.log('PASS live seat rejoin card, silent expired seat, guest rename and Fill with bots');
}

async function harvest(origin, newPage, fixture) {
  const page = await newPage();
  await login(page, origin, 'Stefan');
  await createRoom(page);
  await addBots(page, [1]);
  await page.evaluate(`cartopolyClient.send({ type: 'set_settings', preset: 'custom',
    settings: { twist: 'classic', dealt_properties: 0, turn_timer: null } })`);
  await waitMessage(page, message => message.preset === 'custom' && message.settings.turn_timer === null,
    'clock-free classic settings');
  await page.click('#start-match');
  const before = await waitMessage(page, message => message.type === 'match_start', 'Harvest fixture ready');
  const seat = before.you_seat;
  assert.equal(seat, before.state.current_seat);
  const cash = before.state.players[seat].cash;
  const payout = before.board.economy.harvest_payout;
  const amount = `${payout.toLocaleString('en-GB')} G`;
  const balance = `.player[data-social-player="${seat}"] .cash-value`;
  const gain = '.square[data-harvest] .harvest-gain';
  await assertBoard(page);
  await dismissOnboarding(page);
  await assertPlayerAmounts(page, before);
  if (fixture === 'land') {
    await page.click('#table-options-toggle');
    await page.click('#sound-mute');
    await page.click('#close-table-options');
  }
  await page.evaluate(`(() => {
    const audio = cartopolySfx.play;
    window.harvestSounds = [];
    cartopolySfx.play = (cue, options) => {
      const played = audio(cue, options);
      if (cue === 'harvest') window.harvestSounds.push(played);
      return played;
    };
    window.harvestFrame = new Promise(resolve => {
      const board = document.querySelector('.game');
      const observer = new MutationObserver(() => {
        const popup = board.querySelector(${JSON.stringify(gain)});
        if (!popup) return;
        observer.disconnect();
        const amount = board.querySelector(${JSON.stringify(balance)});
        resolve({
          gain: popup.textContent,
          visible: (${hitTest})(popup),
          cash: amount.textContent,
          flash: amount.getAnimations().some(animation => animation.id === 'harvest-cash'),
          playing: board.hasAttribute('data-playing'),
          pawn: Boolean(popup.parentElement.querySelector('.board-piece.is-you')),
        });
      });
      observer.observe(board, { subtree: true, childList: true });
    });
  })()`);
  const mark = page.messages.length;
  await page.click(action('roll'));
  const after = await waitMessage(page, event('harvest_collected'), `${fixture} Harvest payout`, mark);
  assert.equal(after.state.players[seat].cash, cash + payout);
  const payment = after.events.findIndex(entry => entry.type === 'harvest_collected');
  assert.deepEqual(after.events[payment], { type: 'harvest_collected', seat, amount: payout, laps: 1 });
  assert.equal(after.events[payment - 1].type, 'moved');
  assert.equal(after.events[payment - 1].destination, { pass: 1, land: 0, card: 12 }[fixture]);
  assert.equal(after.events.some(entry => entry.type === 'card_drawn'), fixture === 'card');
  await page.wait(visible(gain), 'visible Harvest tile payout');
  if (fixture === 'pass') await save(page, 'v3/harvest-payout-1280x800');
  assert.deepEqual(await page.evaluate('window.harvestFrame'), {
    gain: `+${amount}`, visible: true, cash: (cash + payout).toLocaleString('en-GB'),
    flash: true, playing: true, pawn: true,
  });
  assert.deepEqual(await page.evaluate('window.harvestSounds'), [fixture !== 'land']);
  await page.wait(`document.querySelector('.game:not([data-playing])')?.dataset.seq === '${after.seq}'`, 'Harvest playback settles');
  if (await page.evaluate(`!document.getElementById('overlay').hidden`)) await page.click(close);
  await assertPlayerAmounts(page, after);
  const activity = await readActivity(page);
  assert.ok(activity.includes(`Stefan collected ${amount} at Harvest.`));
  assert.equal(page.messages.slice(mark).some(entry => entry.type === 'chat'), false);
  console.log(`PASS Harvest payout on ${fixture}: server balance, board popup, cash flash, audio and Activity`);
}

async function twoPawnStart(origin, newPage) {
  const page = await newPage();
  await login(page, origin, 'Two Pawn Tester');
  await createRoom(page);
  await addBots(page, [1]);
  await page.click('#start-match');
  const start = await waitMessage(page, ({ type }) => type === 'match_start', 'two-player match starts');
  assert.deepEqual(start.state.players.map(({ position }) => position), [0, 0]);
  await assertBoard(page);
  await dismissOnboarding(page);
  for (const [width, height] of [[1280, 800], [390, 844], [844, 390]]) {
    await page.resize(width, height, width < 1000);
    await page.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
    await assertVisibility(page, start, `Two pawns on Harvest at ${width}×${height}`);
    assert.equal(await page.evaluate(`document.querySelectorAll('.square[data-space="0"] .board-piece:not([hidden])').length`), 2);
  }
}

async function checkDesktopChat(host, friend) {
  const chatToggle = '[data-social="chat"]';
  const closeChat = '[data-social="close-chat"]';
  const inspect = () => host.evaluate(`(() => {
    const hit = ${hitTest};
    const get = selector => document.querySelector(selector);
    const rect = selector => get(selector).getBoundingClientRect().toJSON();
    const controls = [...document.querySelectorAll('.board .square, .turn :is(button, input), .players .player, .players .player button')]
      .filter(node => node.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
    return {
      board: rect('.board'), turn: rect('.turn'), players: rect('.players'), dock: rect('.live-dock'),
      sidebar: rect('.game-sidebar'), chat: rect('#table-chat'),
      tabs: hit(get('#players-tab')) && hit(get('#chat-tab')),
      hitChat: hit(get('#table-chat')) && hit(get('.social-chat-form input')) && hit(get('.social-chat-form button')),
      rows: [...document.querySelectorAll('.players .player')].filter(node => hit(node)).length,
      checked: controls.length,
      blocked: controls.filter(node => !hit(node)).map(node => node.dataset.space ?? node.dataset.action ?? node.className),
    };
  })()`);
  await host.click(chatToggle);
  await host.click(closeChat);
  await friend.click(chatToggle);
  await input(friend, '#table-chat [name="message"]', 'Anyone want to trade after this round?');
  await friend.click('#table-chat button[type="submit"]');
  await host.wait(visible(`${chatToggle} .social-unread`), 'Unread badge on closed chat');
  await friend.click(closeChat);

  const sizes = [[1920, 1080], [1440, 900], [1366, 768], [1280, 720], [1280, 1296]];
  for (const [width, height] of sizes) {
    const size = `${width}x${height}`;
    await settleBoard(host, width, height);
    const before = await inspect();
    assert.deepEqual(before.blocked, [], `${size} with chat closed`);
    assert.equal(before.rows, 6);
    assert.equal(before.tabs, before.sidebar.bottom - before.players.height - before.sidebar.top - 8 < 220, `${size} uses the free-space threshold`);
    await host.click(chatToggle);
    const opened = await inspect();
    assert.ok(opened.hitChat, `${size} chat and its compose controls are reachable`);
    assert.deepEqual(opened.blocked, [], `${size} board and turn controls with chat open`);
    assert.deepEqual(opened.board, before.board, `${size} board stays fixed`);
    assert.deepEqual(opened.turn, before.turn, `${size} turn panel stays fixed`);
    assert.deepEqual(opened.players, before.players, `${size} Players panel keeps its bounds`);
    assert.ok(opened.chat.left >= opened.board.right && Math.abs(opened.chat.bottom - opened.dock.top) < 1,
      `${size} chat fits above the bottom bar and clears the board`);
    if (opened.tabs) {
      await host.click('#players-tab');
      const roster = await inspect();
      assert.equal(await host.evaluate("document.querySelector('#table-chat').open"), true);
      assert.equal(roster.rows, 6, `${size} Players tab shows all six rows with chat open`);
      assert.deepEqual(roster.blocked, [], `${size} board, turn and roster controls with Players selected`);
      await host.click('#chat-tab');
    } else {
      assert.ok(opened.chat.top > opened.players.bottom && opened.rows === 6, `${size} chat docks below the full roster`);
    }
    const shots = { '1920x1080': 'chat-docked-1920x1080', '1366x768': 'chat-docked-1366x768', '1280x720': 'chat-tabs-1280x720' };
    if (shots[size]) await save(host, `game/${shots[size]}`);
    console.log(`PASS desktop chat ${size}: ${opened.tabs ? 'tabs' : 'docked'}, ${opened.chat.height}px chat, ${before.checked} simultaneous board and panel targets`);
    await host.click(closeChat);
  }

  await host.click(chatToggle);
  await host.evaluate(`(() => {
    for (let index = 1; index <= 30; index++) {
      cartopolySocial.receiveLine({ seat: 1, name: 'Bob', text: 'Message ' + index + ' from the table.' });
    }
  })()`);
  assert.ok(await host.evaluate(`(() => {
    const log = document.querySelector('.social-chat-log');
    const form = document.querySelector('.social-chat-form');
    const bottom = form.getBoundingClientRect().bottom;
    log.scrollTop = 0;
    return log.scrollHeight > log.clientHeight && bottom === form.getBoundingClientRect().bottom && (${hitTest})(form);
  })()`), 'Scrolling messages keeps the compose box at the bottom');

  for (const open of [true, false]) {
    const mark = host.messages.length;
    await host.call('Page.reload');
    await waitMessage(host, message => message.type === 'match_start', 'resumed six-player match', mark);
    await host.wait(`${visible('.board')} && ${visible('#table-chat')} === ${open}`, `chat stays ${open ? 'open' : 'closed'} after reload`);
    if (open) await host.click(closeChat);
  }
}

async function visibilityGame(origin, newPage) {
  await twoPawnStart(origin, newPage);
  const stefan = await newPage();
  const bob = await newPage();
  const spectator = await newPage();
  await Promise.all([stefan, bob].map(page => page.call('Page.addScriptToEvaluateOnNewDocument', { source: `
    Date = class extends Date {
      constructor(...args) { super(...(args.length ? args : ['2026-12-25T12:00:00'])); }
    };
  ` })));
  await login(stefan, origin, 'Stefan');
  await login(bob, origin, 'Bob');
  await login(spectator, origin, 'Board Watcher');
  const { code } = await createRoom(stefan);
  let mark = stefan.messages.length;
  await stefan.click('#room-settings input[name="preset"][value="party"] + span');
  await waitMessage(stefan, (message) => message.preset === 'party', 'Party rules', mark);
  for (const page of [bob, spectator]) {
    await input(page, '#join-room [name="code"]', code);
    await page.click(page === spectator ? '#join-room [name="spectate"]' : '#join-room button[type="submit"]');
    await waitMessage(page, ({ type }) => type === 'room_update', 'joined the visibility table');
  }
  await bob.click('[data-ready]');
  await addBots(stefan, [2, 3, 4, 5]);
  await stefan.click('#start-match');
  const start = await waitMessage(stefan, ({ type }) => type === 'match_start', 'visibility match starts');
  const bobView = await waitMessage(bob, ({ type }) => type === 'match_start', 'Bob sees the visibility match');
  const spectatorView = await waitMessage(spectator, ({ type }) => type === 'match_start', 'spectator sees the visibility match');
  assert.equal(start.state.current_seat, start.you_seat);
  assert.equal(start.settings.round_limit, 12);
  assert.equal(spectatorView.you_seat, null);
  assert.equal(new Set(start.state.seats.map(({ pawn }) => pawn)).size, 6);
  assert.ok(start.state.players.every(({ position }) => position === 0), 'six pawns begin on Harvest');
  await Promise.all([stefan, bob, spectator].map(assertBoard));
  await Promise.all([stefan, bob].map(dismissOnboarding));
  await assertVisibility(spectator, spectatorView, 'Spectator board');

  await assertInstallable(stefan, origin, gamePath);
  await checkDesktopChat(stefan, bob);
  await captureLandscape(stefan, 'turn');
  const group = 'Mash Quarter';
  const buildingView = structuredClone(start);
  for (const [index, space] of start.board.spaces.entries()) {
    if (space.group === group) buildingView.state.properties[index].owner = start.you_seat;
  }
  buildingView.you.legal_actions = [{ type: 'build', group, count: 1 },
    ...buildingView.you.legal_actions.filter(action => action.type !== 'build')];
  await stefan.evaluate(`cartopolyGame.render(${JSON.stringify(buildingView)}, ${JSON.stringify(start.board)})`);
  await stefan.click('.turn [data-action="build_mode"]');
  await captureLandscape(stefan, 'build');
  await stefan.click('.build-guide [data-action="exit_build"]');
  await stefan.evaluate(`cartopolyGame.render(${JSON.stringify(start)}, ${JSON.stringify(start.board)})`);
  await settleBoard(stefan, 667, 375);
  await stefan.click('#table-options-toggle');
  for (const type of ['keyDown', 'keyUp']) {
    await stefan.call('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9, modifiers: 8 });
  }
  assert.equal(await stefan.evaluate('document.activeElement.id'), 'leave-match', 'Shift+Tab wraps inside the table menu');
  for (const type of ['keyDown', 'keyUp']) {
    await stefan.call('Input.dispatchKeyEvent', { type, key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  }
  await stefan.wait(`!${visible('#table-options')} && document.activeElement.id === 'table-options-toggle'`, 'Escape restores focus');
  await stefan.click('#table-options-toggle');
  assert.equal(await stefan.evaluate("document.elementFromPoint(2, 2).id"), 'table-options');
  await tap(stefan, 2, 2);
  await stefan.wait(`!${visible('#table-options')}`, 'tapping outside dismisses the table menu');
  await stefan.click('#table-options-toggle');
  await stefan.click('#menu-site');
  await stefan.wait(`${visible('#cartofia-menu')} && ${visible('#cartofia-menu a[href="/arcade/"]')}`, 'shared navigation opens from the table menu');
  await stefan.click('#cartofia-menu .site-menu-close');
  await stefan.wait(`${visible('#table-options-toggle')} && document.activeElement.id === 'table-options-toggle'`, 'site menu restores focus to the table');
  await settleBoard(stefan, 390, 844);
  await stefan.click('#table-options-toggle');
  await assertLandscape(stefan, 6, 'menu');
  await save(stefan, 'game/portrait-menu-390x844');
  await stefan.click('#close-table-options');
  await stefan.call('Emulation.setSafeAreaInsetsOverride', { insets: { top: 8, right: 34, bottom: 12, left: 34 } });
  try {
    await settleBoard(stefan, 915, 412);
    console.log(`PASS simulated safe areas ${await assertLandscape(stefan, 6, 'turn', { safeHeight: 392 })}`);
  } finally {
    await stefan.call('Emulation.setSafeAreaInsetsOverride', { insets: {} });
  }
  await settleBoard(stefan, 915, 412);
  await stefan.click('#table-options-toggle');
  await assertLandscape(stefan, 6, 'menu');
  await stefan.click('#pawn-style-menu summary');
  await stefan.click('.pawn-style-menu-options button[aria-pressed="true"]');
  await stefan.click('#close-table-options');

  const selectTheme = (page, theme) => page.evaluate(`(() => {
    const picker = document.getElementById('board-palette');
    picker.value = ${JSON.stringify(theme)};
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    return document.body.dataset.palette;
  })()`);
  await bob.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const theme of ['midnight-teal', 'christmas', 'chip-shop-neon', 'daylight']) {
    assert.equal(await selectTheme(stefan, theme), theme);
    const onBothPhones = ['midnight-teal', 'christmas'].includes(theme);
    const sizes = onBothPhones ? [[1280, 800], [844, 390], [390, 844]] : [[1280, 800]];
    if (onBothPhones) assert.equal(await selectTheme(bob, theme), theme);
    for (const [width, height] of sizes) {
      await stefan.resize(width, height, width < 1000);
      await stefan.wait(`document.querySelector('.board').getBoundingClientRect().bottom <= innerHeight`, 'full board in the viewport');
      await stefan.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
      await assertVisibility(stefan, start, `${theme} ${width}×${height}, shared Harvest corner`);
      if (onBothPhones) {
        await bob.resize(width, height);
        await bob.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
        await assertVisibility(bob, bobView, `${theme} ${width}×${height}, distinct ownership and turn with a static ring`, true);
      }
      if ((theme === 'christmas' && width === 390) || ['chip-shop-neon', 'daylight'].includes(theme)) {
        await save(stefan, `visibility/shared-harvest-${theme}-${width}x${height}`);
      }
      if (theme === 'midnight-teal') {
        await save(stefan, `pawns/six-on-harvest-${width}x${height}`);
        if (width !== 844) await save(stefan, `pawns/start-six-midnight-teal-${width}x${height}`);
        const bounds = await stefan.evaluate(`(() => {
          const { x, y, width, height } = document.querySelector('.square[data-space="0"] .board-piece.is-you').getBoundingClientRect();
          return { x: x + width / 2, y: y + height / 2 };
        })()`);
        await stefan.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [bounds] });
        await stefan.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await stefan.wait(`(() => {
          const name = document.querySelector('.board-piece.is-you[data-name-open] .piece-name');
          return name?.textContent === 'Stefan' && (${hitTest})(name);
        })()`, 'tapping a crowded pawn reveals its name');
        await tap(stefan, bounds.x, bounds.y);
        await stefan.wait(`document.querySelectorAll('.visit-line li').length === 6`, 'tapping the crowded tile reveals all visitors');
        await stefan.click(`#sheet ${action('close')}`);
      }
    }
  }
  await bob.resize(1280, 800);
  await bob.evaluate(`(() => {
    window.reducedMotionAnimated = false;
    new MutationObserver(records => {
      if (records.some(({ attributeName }) => ['data-moving', 'data-tumbling'].includes(attributeName))) reducedMotionAnimated = true;
    }).observe(document.querySelector('.game'), { attributes: true, subtree: true });
  })()`);
  await selectTheme(stefan, 'midnight-teal');
  await stefan.resize(1280, 800);
  await stefan.evaluate(`(() => {
    const piece = document.querySelector('.board-piece.is-you');
    window.visitedSpaces = [Number(piece.dataset.pieceSpace)];
    new MutationObserver(() => {
      const index = Number(piece.dataset.pieceSpace);
      if (index !== visitedSpaces.at(-1)) visitedSpaces.push(index);
    }).observe(piece, { attributes: true, attributeFilter: ['data-piece-space'] });
    new MutationObserver(records => {
      if (records.some(record => record.oldValue === null)) window.landingHighlighted = true;
    }).observe(document.querySelector('.board'), {
      attributes: true, attributeOldValue: true, attributeFilter: ['data-landing'], subtree: true,
    });
    window.initialBoard = [scrollX, scrollY, ...['x', 'y'].map(axis => document.querySelector('.board').getBoundingClientRect()[axis])];
  })()`);
  mark = stefan.messages.length;
  await stefan.click(action('roll'));
  const landed = await waitMessage(stefan, event('moved'), 'server movement received', mark);
  await stefan.wait(visible('#dice[data-tumbling]'), 'dice tumble before the first hop');
  assert.ok(await stefan.evaluate(`document.querySelector('[data-action="roll"]').disabled &&
    !document.querySelector('[data-moving]') && !cartopolyClient.action({ type: 'end_turn' })`));
  await stefan.wait(`${visible('#dice')} && document.querySelector('#dice').getAttribute('aria-label').startsWith('Dice:') &&
    !document.querySelector('[data-moving]')`, 'dice result is visible before the pawn moves');
  const syncMark = stefan.messages.length;
  await stefan.evaluate(`cartopolyClient.send({ type: 'sync' })`);
  await waitMessage(stefan, message => message.type === 'match_start' && message.seq === landed.seq, 'newer snapshot arrives during playback', syncMark);
  const { origin: from, destination } = landed.events.find(({ type }) => type === 'moved');
  const pathLength = (destination - from + start.board.spaces.length) % start.board.spaces.length;
  await stefan.wait(`(() => {
    const piece = document.querySelector('.board-piece.is-you[data-moving]');
    const name = piece?.querySelector('.piece-name');
    const named = name?.textContent === 'Stefan' && (${hitTest})(name);
    return visitedSpaces.length >= Math.min(${pathLength}, 5) && piece && named &&
      [...document.querySelectorAll('.piece-trail')].some(trail => (${hitTest})(trail));
  })()`, 'piece steps with a visible trail and preview name');
  await save(stefan, 'visibility/mid-move-midnight-teal-1280x800');
  await stefan.wait(`document.querySelector('.game:not([data-playing])')?.dataset.seq === '${landed.seq}'`, 'piece lands and the queue settles');
  assert.ok(await stefan.evaluate('landingHighlighted'), 'destination highlights before playback ends');
  assert.deepEqual(await stefan.evaluate('visitedSpaces'),
    Array.from({ length: pathLength + 1 }, (_, index) => (from + index) % start.board.spaces.length));
  assert.ok(await stefan.evaluate(`JSON.stringify(initialBoard) === JSON.stringify([scrollX, scrollY,
    ...['x', 'y'].map(axis => document.querySelector('.board').getBoundingClientRect()[axis])])`), 'Board stays still during the roll');
  const final = { ...landed, board: start.board };
  await assertVisibility(stefan, final, 'Landed piece and location');
  await save(stefan, 'visibility/own-piece-midnight-teal-1280x800');
  const flash = `document.querySelector('.board-piece.is-you .pawn-ring').getAnimations().some(a => a.id === 'locate-piece' && a.playState === 'running')`;
  await stefan.click('.player.is-you .locate-avatar');
  await stefan.wait(flash, 'avatar locates own piece');
  await stefan.click(intro);
  await stefan.wait(`!(${flash})`, 'avatar flash ends');
  await stefan.click('.player.is-you .player-location');
  await stefan.wait(flash, 'player panel locates own piece');
  await stefan.click(intro);
  const destinationName = start.board.spaces[destination].name;
  const announcement = `Stefan moved to ${destinationName}.`;
  for (const page of [stefan, bob, spectator]) {
    await page.wait(`document.querySelector('#announcement[role="status"]').textContent === ${JSON.stringify(announcement)}`,
      'movement announcement names the player and destination');
  }
  assert.ok(await bob.evaluate(`!reducedMotionAnimated && !document.querySelector('.board-piece[data-moving], .piece-trail')`),
    'reduced motion skips dice tumbling and pawn hops');
  await assertVisibility(bob, { ...final, you_seat: bobView.you_seat }, 'Bob sees Stefan on the landed corner', true);
  const lines = await readActivity(spectator);
  assert.ok(lines.includes(announcement), 'Spectator activity keeps the movement');
  // Replay the six-player live roster on a short tile and a narrow tile.
  for (const position of [1, 25]) {
    const side = {
      ...start,
      state: {
        ...start.state,
        current_seat: bobView.you_seat,
        players: start.state.players.map(player => ({ ...player, position })),
      },
    };
    await stefan.evaluate(`cartopolyGame.render(${JSON.stringify(side)}, ${JSON.stringify(start.board)})`);
    for (const [width, height] of [[1280, 800], [390, 844], [844, 390]]) {
      await stefan.resize(width, height, width < 1000);
      await stefan.evaluate('new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))');
      await assertPawns(stefan, side, `Six pawns on side tile ${position} at ${width}×${height}`);
    }
  }
  await settleBoard(stefan, 915, 412);
  await assertFullscreen(stefan);
  console.log('PASS two- and six-player Harvest starts, crowded side tiles, turn and piece visibility, locating, movement, reduced motion, spectator activity and fullscreen');
}

const viewportSizes = [[1280, 800], [1366, 768], [1920, 1080], [1024, 768], [390, 844], [844, 390]];
const tileSheet = '#overlay[data-view="property"]:not([hidden])';
const square = (index) => `#table-board .square[data-space="${index}"]`;
const money = (amount) => `${amount.toLocaleString('en-GB')} G`;

async function key(page, key, windowsVirtualKeyCode) {
  const event = { key, code: key, windowsVirtualKeyCode };
  await page.call('Input.dispatchKeyEvent', { ...event, type: 'keyDown', text: key === 'Enter' ? '\r' : '' });
  await page.call('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
}

async function tap(page, x, y) {
  await page.call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await page.call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

function tilePoint(page, index) {
  return page.evaluate(`(() => {
    const tile = document.querySelector('${square(index)}');
    const { x, y, width, height } = tile.getBoundingClientRect();
    for (const column of [.5, .28, .72]) for (const row of [.5, .28, .72]) {
      const at = [x + column * width, y + row * height];
      const hit = document.elementFromPoint(...at);
      if (tile.contains(hit) && !hit.closest('.board-piece')) return at;
    }
    throw new Error('Space ${index} has no area outside the pawn controls');
  })()`);
}

async function pickTheme(page, theme) {
  assert.equal(await page.evaluate(`(() => {
    const picker = document.getElementById('board-palette');
    picker.value = ${JSON.stringify(theme)};
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    return document.body.dataset.palette;
  })()`), theme);
}

async function settleBoard(page, width, height) {
  await page.resize(width, height, width < 1000);
  await page.call('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
  await page.evaluate(`(async () => {
    scrollTo(0, 0);
    await new Promise(done => requestAnimationFrame(done));
    await document.fonts.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  })()`);
}

async function measurePawnHeights(page, context) {
  const measurements = await page.evaluate(`(async () => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    return Promise.all([...document.querySelectorAll('.board-piece:not([hidden]) .piece-face')].map(async img => {
      await img.decode();
      const { width, height } = img.getBoundingClientRect();
      const scale = 4;
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let first = canvas.height;
      let last = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 180) continue;
        const y = Math.floor(i / (4 * canvas.width));
        first = Math.min(first, y);
        last = Math.max(last, y);
      }
      const square = img.closest('.square');
      const target = Number(square.dataset.occupants) >= 3 ? 28 : img.closest('.is-you') ? 40 : 36;
      return { pawn: img.dataset.pawnArt, space: Number(square.dataset.space), art: (last - first + 1) / scale, target };
    }));
  })()`);
  assert.ok(measurements.every(({ art }) => art > 0), `${context}: every visible pawn has drawn art`);
  console.log(`${context} pawn heights (actual / target px): ${measurements.map(({ pawn, space, art, target }) =>
    `${pawn} on ${space} ${art}/${target}`).join(', ')}`);
  for (const { pawn, art, target } of measurements) {
    if (pawnPreview === 'crew' || target === 28) {
      assert.ok(art >= target - .25, `${context}: ${pawn} measures ${art}px against ${target}px`);
    }
  }
}

async function assertPawns(page, view, context) {
  try {
    await assertVisibility(page, view, context);
  } catch (error) {
    console.error('Pawn zones:', await page.evaluate(`[...document.querySelectorAll('.board-piece')].map(piece => {
      const zone = piece.parentElement.getBoundingClientRect();
      const art = piece.getBoundingClientRect();
      return [piece.dataset.pieceSpace, piece.hidden, [zone.x, zone.y, zone.width, zone.height],
        [art.x, art.y, art.width, art.height]];
    })`));
    throw error;
  }
}

async function assertThreePawns(page, view) {
  // Use controlled occupancies only after capturing the actual live match.
  const sizeCases = [[1280, 800], [1366, 768], [1920, 1080], [390, 844], [320, 640], [540, 844],
    [1280, 800, 'christmas']];
  for (const [width, height, theme = 'midnight-teal'] of sizeCases) {
    await pickTheme(page, theme);
    await settleBoard(page, width, height);
    const context = `${theme} ${width}x${height}`;
    for (const [position] of view.board.spaces.entries()) {
      const players = view.state.players.map((player, seat) =>
        ({ ...player, position: seat === 2 ? (position + 16) % view.board.spaces.length : position }));
      const crowded = { ...view, state: { ...view.state, players } };
      await page.evaluate(`cartopolyGame.render(${JSON.stringify({ ...crowded, board: undefined })}, ${JSON.stringify(view.board)})`);
      await assertPawns(page, crowded, `Three pawns on space ${position} at ${context}`);
      await assertBoardLayout(page, `Reserved name zone on space ${position} at ${context}`);
      await assertOwnership(page, crowded, `Visible owner flags around space ${position} at ${context}`);
    }
  }
  await pickTheme(page, 'midnight-teal');
  await page.evaluate(`cartopolyGame.render(${JSON.stringify({ ...view, board: undefined })}, ${JSON.stringify(view.board)})`);
}

async function playUntil(players, host, start, description, reached, limit, inspect) {
  let view = start;
  for (let move = 0; move < limit; move++) {
    await inspect?.({ ...view, board: start.board });
    if (reached(view.state)) return { ...view, board: start.board };
    const page = players[view.state.decision_seat];
    const sequence = view.seq;
    const decision = await waitMessage(page, (message) => matchView(message) && message.seq === sequence, 'live decision');
    const actions = decision.you.legal_actions;
    const intent = actions.find(({ type }) => ['roll', 'buy', 'end_turn'].includes(type))
      ?? actions.find(({ type }) => ['decline', 'pass_bid'].includes(type));
    assert.ok(intent, `Expected an action during ${view.state.phase} while playing to ${description}`);
    await page.wait(`document.querySelector('.game:not([data-playing])')?.dataset.seq === '${sequence}'`, 'animation and decision settle');
    const mark = host.messages.length;
    assert.ok(await page.evaluate(`cartopolyClient.action(${JSON.stringify(intent)})`));
    view = await waitMessage(host, (message) => matchView(message) && message.seq > sequence, 'live move', mark);
  }
  throw new Error(`The four-player match did not reach ${description}.`);
}

// A short laptop window: every position that the match itself reaches keeps its street names, title and pawns.
async function assertLaptopBoard(page, view) {
  await page.wait(`document.querySelector('.game:not([data-playing])')?.dataset.seq === '${view.seq}'`, 'board settles');
  if (await page.evaluate(`!document.querySelector('#overlay').hidden`)) return false;
  const sizes = [[1366, 650], [1440, 700], [1536, 730], [1366, 768]];
  if (view.board.spaces.length === 40) sizes.push([1280, 600]);
  for (const [width, height] of sizes) {
    await settleBoard(page, width, height);
    const context = `Laptop ${width}x${height}, turn ${view.state.turn}, move ${view.seq}`;
    await assertBoardLayout(page, context);
    await assertTextLayout(page, context);
    const corners = view.board.spaces.length / 4;
    if (corners === 10) await assertOwnership(page, view, context);
    assert.deepEqual(await page.evaluate(`[...document.querySelectorAll('.board-piece')].filter(piece =>
      piece.hidden && piece.dataset.pieceSpace % ${corners}).map(piece => piece.dataset.pieceSpace)`), [], `${context} shows every pawn`);
  }
  await settleBoard(page, 1280, 800);
  return true;
}

async function grandLaptop(origin, newPage) {
  const names = ['Stefan', 'Maya', 'Rob', 'Alex'];
  const pawns = ['crown', 'wedge', 'sprout', 'tractor'];
  const players = await Promise.all(names.map(newPage));
  const [host] = players;
  await Promise.all(players.map((page, seat) => login(page, origin, names[seat])));
  await pickTheme(host, 'midnight-teal');
  const { code } = await createRoom(host);
  await host.evaluate(`cartopolyClient.send({ type: 'set_settings', preset: 'custom', settings: { board: 'grand', turn_timer: null } })`);
  await waitMessage(host, m => m.settings?.board === 'grand' && m.settings.turn_timer === null, 'untimed Grand table');
  for (const [seat, page] of players.entries()) {
    if (seat) await joinTable(page, code);
    await page.click(`[data-pick-pawn="${pawns[seat]}"]`);
    if (seat) await page.click('[data-ready="true"]');
  }
  await waitMessage(host, m => m.type === 'room_update' && m.seats[3]?.ready, 'Grand players ready');
  await host.click('#start-match');
  const start = await waitMessage(host, m => m.type === 'match_start', 'live Grand match');
  assert.equal(start.board.spaces.length, 40);
  await Promise.all(players.map(dismissOnboarding));
  // Seed 19 shares Tractor first, then puts three pawns on Weigh Station.
  let checked = 0;
  const crowded = await playUntil(players, host, start, 'three pawns on an owned Grand street', state =>
    state.players.some(({ position }) => start.board.spaces[position].kind === 'property' &&
      state.properties[position]?.owner != null && state.players.filter(p => p.position === position).length === 3),
  64, async view => { checked += await assertLaptopBoard(host, view); });
  assert.ok(checked >= 10, 'Enough live Grand positions were checked in a laptop window');
  await assertPlants(host, crowded);
  console.log(`PASS ${checked} live Grand positions at five laptop sizes`);
}

// Four plants on every street, after capturing the actual live match.
async function assertPlants(page, view) {
  const properties = Object.fromEntries(Object.entries(view.state.properties).map(([index, property]) =>
    [index, view.board.spaces[index].kind === 'property' ? { ...property, owner: property.owner ?? 0, level: 4, mortgaged: false } : property]));
  await page.evaluate(`cartopolyGame.render(${JSON.stringify({ ...view, board: undefined, state: { ...view.state, properties } })},
    ${JSON.stringify(view.board)})`);
  const sizes = [[1366, 650], [1280, 800], [1366, 768]];
  if (view.board.spaces.length === 40) sizes.push([1280, 600], [1440, 700], [1536, 730]);
  for (const [width, height] of sizes) {
    await settleBoard(page, width, height);
    await assertBoardLayout(page, `Four plants on every street at ${width}x${height}`);
  }
  await page.evaluate(`cartopolyGame.render(${JSON.stringify({ ...view, board: undefined })}, ${JSON.stringify(view.board)})`);
}

async function assertDeed(page, view, index) {
  const space = view.board.spaces[index];
  const asset = view.state.properties[index];
  const visitors = view.state.players.flatMap(({ bankrupt, position }, seat) =>
    !bankrupt && position === index ? [view.state.seats[seat].name] : []);
  await page.wait(visible(tileSheet), `title deed for ${space.name}`);
  const deed = await page.evaluate(`(() => {
    const sheet = document.querySelector('#sheet');
    const band = sheet.querySelector('.deed-band');
    const rows = [...sheet.querySelectorAll('.property-values .readout')];
    const clipped = rows.filter(row => {
      const bounds = row.getBoundingClientRect();
      const range = document.createRange();
      range.selectNodeContents(row.lastElementChild);
      return [...range.getClientRects()].some(rect => rect.left < bounds.left - .5 || rect.right > bounds.right + .5);
    }).map(row => row.firstElementChild.textContent);
    const text = document.createTreeWalker(sheet, NodeFilter.SHOW_TEXT);
    const small = [];
    for (let node = text.nextNode(); node; node = text.nextNode()) {
      if (!node.textContent.trim()) continue;
      const element = node.parentElement;
      const style = getComputedStyle(element);
      if (element.getClientRects().length && style.visibility === 'visible' && parseFloat(style.fontSize) < 14) {
        small.push(node.textContent.trim());
      }
    }
    return {
      name: sheet.querySelector('#sheet-title').textContent,
      role: sheet.querySelector('.sheet-head .eyebrow').textContent,
      groupBand: band && getComputedStyle(band).backgroundColor,
      owner: sheet.querySelector('.sheet-owner strong')?.textContent,
      pawn: sheet.querySelector('.sheet-owner .pawn-image')?.src,
      values: Object.fromEntries(rows.map(row => [row.firstElementChild.textContent, row.lastElementChild.textContent])),
      rents: [...sheet.querySelectorAll('.deed-rents tbody tr')].map(row =>
        [row.firstElementChild.textContent.trim(), row.lastElementChild.textContent.trim()]),
      visitors: [...sheet.querySelectorAll('.visit-line [data-seat-name]')].map(node => node.textContent),
      small,
      clipped,
    };
  })()`);
  assert.equal(deed.name, space.name);
  const roles = { transport: 'Station', utility: 'Utility' };
  assert.equal(deed.role, roles[space.kind] || space.group);
  assert.ok(deed.groupBand && deed.groupBand !== 'rgba(0, 0, 0, 0)', `${space.name} shows a colour band`);
  const owner = view.state.seats[asset.owner];
  assert.equal(deed.owner, owner?.name ?? 'Bank');
  assert.equal(deed.pawn, owner ? await page.evaluate(`cartopolyPawnSkins.render(${JSON.stringify(owner.pawn)}).src`) : undefined);
  const rentAmount = space.kind === 'utility' ? (amount) => `${amount}× dice` : money;
  assert.equal(deed.values['List price'], money(space.price));
  assert.equal(deed.values['Rent now'], asset.rent_now == null ? undefined : rentAmount(asset.rent_now));
  if (space.build_cost) assert.match(deed.values['Build cost'], new RegExp(`^${money(space.build_cost)}(?:$|\\s)`));
  else assert.equal(deed.values['Build cost'], 'No buildings');
  assert.equal(deed.values['Mortgage value'], money(space.mortgage));
  const expectedRents = space.rents.map(rentAmount);
  if (space.kind === 'property') {
    expectedRents.splice(1, 0, money(space.rents[0] * view.board.economy.bare_group_rent_multiplier));
    assert.deepEqual(deed.rents.slice(2).map(([name]) => name), ['1 Sprout', '2 Sprouts', '3 Sprouts', '4 Sprouts', 'Spud Tower']);
  }
  assert.deepEqual(deed.rents.map(([, amount]) => amount), expectedRents, `${space.name} uses the server rent schedule`);
  assert.deepEqual(deed.visitors, visitors);
  assert.deepEqual(deed.small, [], `${space.name} title deed uses at least 14px text`);
  assert.deepEqual(deed.clipped, [], `${space.name} title deed fits its summary values`);
}

async function assertHowToPlay(page) {
  await page.wait(visible(help), 'How to play card');
  const steps = await page.evaluate(`[...document.querySelectorAll('#sheet .help-steps > li')].map(step => step.textContent)`);
  assert.equal(steps.length, 3);
  assert.match(steps[0], /roll.+(move|clockwise)/is);
  assert.match(steps[1], /buy.+rent.+(group|build)/is);
  assert.ok(steps[1].includes('Own a whole colour group to build. Tap Build.'));
  assert.match(steps[2], /net worth/i);
  assert.match(steps[2], /last.+standing|one player remains/is);
}

async function assertBoardContext(page, view) {
  const ownPosition = view.state.players[view.you_seat].position;
  const roles = {
    harvest: 'GO', compost: 'Jail', thrown: 'Go to Jail',
    picnic: 'Free Parking', tax: 'Tax', transport: 'Station', utility: 'Utility',
  };
  const captions = await page.evaluate(`[...document.querySelectorAll('.board .square')].map(tile =>
    [Number(tile.dataset.space), tile.querySelector('.square-name').textContent.replaceAll('\\u00ad', '').trim(),
      tile.querySelector('.square-role')?.textContent.replaceAll('\\u00ad', '').trim() ?? null, tile.getAttribute('aria-label')])`);
  for (const [index, name, role, label] of captions) {
    const space = view.board.spaces[index];
    assert.ok(label.includes(space.name) && name && space.name.includes(name), `Name of space ${index}`);
    const familiar = space.kind === 'card' ? space.deck === 'spud_luck' ? 'Chance' : 'Community Chest' : roles[space.kind];
    if (familiar) assert.match(role, new RegExp(familiar.replace('+', '\\+'), 'i'), `Role of space ${index}`);
  }
  const centre = await page.evaluate(`(() => {
    const spot = document.querySelector('.board-spotlight');
    const turn = document.querySelector('.board-turn');
    return {
      name: spot.querySelector('.spotlight-name').textContent,
      turn: turn.textContent.trim(),
      pawn: turn.querySelector('.pawn-image')?.src,
      last: document.querySelector('.board-last').textContent.trim(),
    };
  })()`);
  const chair = view.state.seats[view.state.current_seat];
  assert.equal(centre.name, view.board.spaces[ownPosition].name);
  assert.ok(centre.turn.includes(chair.name));
  assert.equal(centre.pawn, await page.evaluate(`cartopolyPawnSkins.render(${JSON.stringify(chair.pawn)}).src`));
  const market = view.events?.find(({ type }) => type === 'market_opened');
  if (market) assert.equal(centre.last, market.text);
  else assert.match(centre.last, /moved|paid|rolled|bought|drew|collected/i);
}

async function boardV2(origin, newPage) {
  const players = await Promise.all(Array.from({ length: 4 }, newPage));
  const [host, ...friends] = players;
  await host.call('Page.addScriptToEvaluateOnNewDocument', { source: `Date = class extends Date {
    constructor(...args) { super(...(args.length ? args : ['2026-12-25T12:00:00'])); }
  };` });
  for (const [page, name] of [[friends[1], 'getItem'], [friends[2], 'setItem']]) {
    await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `{
    const original = Storage.prototype.${name};
    Storage.prototype.${name} = function (key, ...args) {
      if (key === 'cartopoly-how-to-play') throw new DOMException('Storage unavailable', 'SecurityError');
      return original.call(this, key, ...args);
    };
  }` });
  }
  const names = ['Stefan', 'Maya', 'Rob', 'Alex'];
  const pawns = ['crown', 'wedge', 'sprout', 'tractor'];
  await Promise.all(players.map((page, i) => login(page, origin, names[i])));
  await pickTheme(host, 'midnight-teal');
  const { code } = await createRoom(host);
  const mark = host.messages.length;
  await host.click('#room-settings input[name="turn_timer"] ~ .switch');
  await waitMessage(host, ({ settings }) => settings?.turn_timer === null, 'untimed live capture table', mark);
  for (const [seat, page] of players.entries()) {
    if (seat) {
      await input(page, '#join-room [name="code"]', code);
      await page.click('#join-room button[type="submit"]');
      await waitMessage(page, ({ type }) => type === 'room_update', `${names[seat]} joins`);
    }
    const choice = `[data-pick-pawn="${pawns[seat]}"]`;
    await page.click(choice);
    await page.wait(`document.querySelector('${choice}')?.getAttribute('aria-pressed') === 'true'`, `${pawns[seat]} reserved`);
    if (seat) await page.click('[data-ready]');
  }
  await host.wait(`(() => {
    const images = [...document.querySelectorAll('.pawn-picker img')];
    return images.length === 6 && images.every((img, index) => {
      const pawn = cartopolyVisuals.pieces[index];
      return img.naturalWidth && img.alt === pawn.alt && img.src === cartopolyPawnSkins.render(pawn.id).src &&
        img.dataset.pawnSkin === '${pawnPreview}';
    });
  })()`, 'six accessible pawn previews in the selected set');
  await host.wait(`(() => {
    const styles = [...document.querySelectorAll('.pawn-style-choice')];
    return styles.length === Object.keys(cartopolyPawnSkins.skins).length && styles.every(choice => {
      const art = [...choice.querySelectorAll('img')];
      return art.length === 6 && new Set(art.map(img => img.dataset.pawnArt)).size === 6 &&
        art.every(img => img.naturalWidth && img.dataset.pawnSkin === choice.dataset.pawnStyle);
    });
  })()`, 'all six pawns previewed in all four skins');
  if (pawnPreview === 'crew') {
    await settleBoard(host, 1280, 800);
    await host.evaluate(`(() => {
      const previews = [...document.querySelectorAll('.pawn-picker, .pawn-style-options')];
      const bottom = Math.max(...previews.map(preview => preview.getBoundingClientRect().bottom));
      scrollBy(0, bottom - document.querySelector('.live-dock').getBoundingClientRect().top + 4);
    })()`);
    await save(host, 'v3/lobby-skins-1280x800');
  }
  await host.click('#start-match');
  const start = await waitMessage(host, ({ type }) => type === 'match_start', 'live board-v2 match');
  assert.deepEqual(start.state.seats.map(({ pawn }) => pawn), pawns);
  assert.ok(start.state.seats.every(({ kind }) => kind === 'human'));
  await Promise.all(players.map(assertHowToPlay));
  await host.click(close);
  await host.wait(`document.querySelector('${intro}')?.textContent.includes('Gold Gilded Crown')`, 'first match introduces the local pawn');
  assert.ok(await host.evaluate(`document.querySelector('.board-piece.is-you').getAnimations({ subtree: true })
    .some(({ id }) => id === 'piece-turn-pulse')`), 'A local turn opens with a pawn pulse');
  await Promise.all(players.map(dismissOnboarding));
  assert.equal(await host.evaluate(`localStorage.getItem('cartopoly-how-to-play')`), 'seen');
  const goldenTitles = start.board.spaces.flatMap(({ group }, index) => group === 'Golden Fry Heights' ? [index] : []);
  let laptopBoards = 0;
  const spread = await playUntil(players, host, start, 'two players sharing the host’s title', state => {
    const ownSpace = state.players[start.you_seat].position;
    return state.phase === 'roll' && start.board.spaces[ownSpace].kind === 'transport' &&
      state.properties[ownSpace]?.owner === start.you_seat &&
      state.players.filter(player => player.position === ownSpace).length === 2 &&
      goldenTitles.some(index => state.properties[index].owner === start.you_seat);
  }, 64, async view => { laptopBoards += await assertLaptopBoard(host, view); });
  assert.ok(laptopBoards >= 10, 'Enough live positions were checked in a laptop window');
  const sharedSpace = spread.state.players[spread.you_seat].position;
  const ownership = new Set(Object.values(spread.state.properties).map(({ owner }) => owner).filter(owner => owner !== null));
  assert.equal(ownership.size, 4, 'Every player owns titles in the live capture');
  await host.wait(`document.querySelector('.game').dataset.seq === '${spread.seq}' &&
    !document.querySelector('.board-piece[data-moving], .piece-trail')`, 'settled live pieces');
  if (await host.evaluate(visible(close))) await host.click(close);
  await host.wait(`document.querySelector('.bank-medallion img').naturalWidth > 0`, 'Tofi artwork loads');
  await assertBoardContext(host, spread);
  await assertTurnOrder(host, spread);
  for (const [width, height] of viewportSizes) {
    await settleBoard(host, width, height);
    const size = `${width}x${height}`;
    await assertBoardLayout(host, `Live Midnight Teal ${size}`);
    await assertTextLayout(host, `Live Midnight Teal text ${size}`);
    await assertOwnership(host, spread, `Live Midnight Teal ownership ${size}`);
    await assertPawns(host, spread, `Live Midnight Teal mid-game ${size}`);
    await assertPlayerAmounts(host, spread);
    assert.equal(await host.evaluate(`document.querySelectorAll('${square(sharedSpace)} .board-piece:not([hidden])').length`), 2);
    if (width === 1920) {
      const plaza = start.board.spaces.findIndex(({ name }) => name === 'Golden Fry Plaza');
      assert.ok(await host.evaluate(visible(`${square(plaza)} .square-name`)), 'A large tile keeps its full name');
    }
    if (width !== 1024) await save(host, `board-v2/board-midnight-teal-${size}`);
    if (width === 844) {
      const index = await host.evaluate(`Number(document.querySelector(
        '.square[data-district][data-occupants="0"]'
      )?.dataset.space)`);
      assert.ok(Number.isInteger(index), 'Landscape shows an unoccupied property');
      await tap(host, ...await tilePoint(host, index));
      await assertDeed(host, spread, index);
      await host.click(close);
    }
  }

  const captures = [['tabletop', 1280, 800], ['tabletop', 390, 844], ['tabletop', 844, 390], ['spud-farm', 1280, 800],
    ...[[1280, 800], [1366, 768], [390, 844], [844, 390]].map(size => ['christmas', ...size])];
  for (const [theme, width, height] of captures) {
    await pickTheme(host, theme);
    await settleBoard(host, width, height);
    const menuToggle = '#table-options-toggle';
    await host.click(menuToggle);
    for (const selector of ['#leave-match', '#board-palette', '#pawn-style-menu > summary']) {
      assert.ok(await host.evaluate(visible(selector)), `${selector} is unobstructed at ${width}×${height}`);
    }
    await host.click('#close-table-options');
    const name = `${theme}-${width}x${height}${pawnPreview === 'crew' ? '' : '-' + pawnPreview}`;
    await assertBoardLayout(host, name);
    await assertTextLayout(host, name);
    await assertPawns(host, spread, name);
    await assertOwnership(host, spread, name);
    if (width === 1280) await measurePawnHeights(host, name);
    if (pawnPreview === 'crew' || (theme === 'tabletop' && width === 1280)) await save(host, `v3/${name}`);
  }
  if (pawnPreview === 'crew') {
    await pickTheme(host, 'tabletop');
    await settleBoard(host, 1280, 800);
    await host.click('#pawn-style-menu > summary');
    await save(host, 'v3/game-skin-menu-1280x800');
    const messageCount = host.messages.length;
    await host.click('#pawn-style-menu [data-pawn-style="classic"]');
    assert.equal(await host.evaluate(`localStorage.getItem('cartopoly-pawn-style')`), 'classic');
    assert.equal(await friends[0].evaluate('cartopolyPawnSkins.current'), 'crew');
    assert.equal(host.messages.length, messageCount, 'Changing style leaves the shared match alone');
    await host.wait(`[...document.querySelectorAll('[data-pawn-art]')].every(img => img.dataset.pawnSkin === 'classic' && img.naturalWidth)`,
      'all game pawn instances update immediately');
    await host.click('#pawn-style-menu > summary');
    await host.click('#pawn-style-menu [data-pawn-style="crew"]');
  }

  if (!verifyOnly) {
    const reference = await newPage();
    await reference.resize(900, 900);
    await reference.navigate(`${origin}${gamePath}dev/design/christmas/christmas-reference.html`);
    await reference.wait(`document.readyState === 'complete' && document.title.includes('design reference')`, 'Christmas design reference');
    await save(reference, 'v3/christmas-reference-900');
  }
  await settleBoard(host, 1280, 800);
  await pickTheme(host, 'midnight-teal');

  await host.click('.board-spotlight');
  await assertDeed(host, spread, spread.state.players[spread.you_seat].position);
  await host.click(close);
  const utility = spread.board.spaces.findIndex(({ kind }) => kind === 'utility');
  await host.click(square(utility));
  await assertDeed(host, spread, utility);
  await host.click(close);

  const deedIndex = spread.state.players.find(({ position }) => start.board.spaces[position].kind === 'property').position;
  const deedTile = square(deedIndex);
  await host.evaluate(`document.querySelector('${deedTile}').focus()`);
  assert.ok(await host.evaluate(`document.activeElement.matches('${deedTile}')`), 'Tile is keyboard focusable');
  await key(host, 'Enter', 13);
  await assertDeed(host, spread, deedIndex);
  assert.equal(await host.evaluate(`document.querySelector('.board-spotlight .spotlight-name').textContent`), start.board.spaces[deedIndex].name);
  await saveSheet(host, 'board-v2/tile-card-1280x800');
  await key(host, 'Escape', 27);
  await host.wait(`!${visible(tileSheet)} && document.activeElement.matches('${deedTile}')`, 'Escape closes the title and returns keyboard focus');

  await host.click(action('help'));
  await assertHowToPlay(host);
  await saveSheet(host, 'board-v2/how-to-play-1280x800');
  await host.click(close);
  await host.click(`${action('locate')}:not(.locate-avatar)`);
  await host.wait(`document.querySelector('${intro}')?.textContent.includes('Gold Gilded Crown')`, 'Where am I replays the start card');
  await save(host, 'board-v2/start-card-1280x800');
  await host.click(intro);

  await settleBoard(host, 390, 844);
  const touchDeed = spread.board.spaces.findIndex(({ kind }, index) => kind === 'property' &&
    spread.state.properties[index]?.owner !== null &&
    spread.state.players.every(({ position }) => index !== position));
  assert.ok(touchDeed >= 0, 'An owned title has space for a tap away from the pawn controls');
  await tap(host, ...await tilePoint(host, touchDeed));
  await assertDeed(host, spread, touchDeed);
  await saveSheet(host, 'board-v2/tile-card-390x844');
  assert.ok(await host.evaluate(`document.elementFromPoint(5, 5).matches('.scrim')`), 'Outside the title card is the dismiss target');
  await tap(host, 5, 5);
  await host.wait(`!${visible(tileSheet)}`, 'Tap outside closes the title card');
  await host.click(action('help'));
  await assertHowToPlay(host);
  await saveSheet(host, 'board-v2/how-to-play-390x844');
  await host.click(close);
  await assertThreePawns(host, spread);
  await assertPlants(host, spread);
  const resumeMark = host.messages.length;
  await host.call('Page.reload');
  await waitMessage(host, ({ type }) => type === 'match_start', 'resume the board-v2 match', resumeMark);
  await assertBoard(host);
  assert.ok(!await host.evaluate(visible(help)), 'How to play stays dismissed on return');
  assert.equal(latest(host, matchView).match_id, start.match_id);
  // Capture a second turn of the same match for three pawns on another space.
  const tripleSpace = ({ players }) => players.find(({ position }) =>
    players.filter(player => !player.bankrupt && player.position === position).length === 3)?.position;
  const crowded = await playUntil(players, host, spread, 'three pawns sharing a live space',
    state => tripleSpace(state) !== undefined && tripleSpace(state) !== sharedSpace, 160);
  await pickTheme(host, 'tabletop');
  await settleBoard(host, 1280, 800);
  await host.wait(`document.querySelector('.game').dataset.seq === '${crowded.seq}' &&
    !document.querySelector('.board-piece[data-moving], .piece-trail')`, 'settled live trio');
  if (await host.evaluate(visible(close))) await host.click(close);
  await assertPawns(host, crowded, 'three pawns sharing a live space');
  await assertBoardLayout(host, 'three pawns sharing a live space');
  await assertOwnership(host, crowded, 'ownership in the live trio capture');
  await measurePawnHeights(host, `tabletop-trio-${pawnPreview}`);
  if (pawnPreview === 'crew') await save(host, 'v3/tabletop-three-pawns-1280x800');
  console.log('PASS four-player live board layouts, ownership, title data, keyboard and touch, first-match help and start card');
}

async function main() {
  const cases = [
    ['--quick-only', { fast: true, animationScale: 0 }, quickGame],
    ['--three-player-only', { fast: true, animationScale: 0 }, (origin, newPage) => quickGame(origin, newPage, 3)],
    ['--classic-only', { fast: true, animationScale: 0 }, classicGame],
    ['--multiplayer-only', {}, multiplayer],
    ['--building-only', { seed: 446, animationScale: 0 }, building],
    // The host opens, so bot actions cannot race the rematch fixture's resignations.
    ['--rematch-only', { seed: 3, animationScale: 0 }, resignAndRematch],
    ['--resign-playback-only', { seed: 9, animationScale: 1 }, resignDuringPlayback],
    ['--doubles-only', { seed: 512, animationScale: 0 }, doublesFeedback],
    ['--achievements-only', {}, achievementsFilters],
    ['--achievement-match-only', { seed: 3, animationScale: 0, isolatedData: true }, achievementsMatch],
    ['--phone-chat-only', { seed: 512, animationScale: 0 }, phoneChat],
    ['--phone-pages-only', { seed: 19, animationScale: 0 }, phonePages],
    ...['pass', 'land', 'card'].map(fixture => [`--harvest-${fixture}`,
      { seed: 9, animationScale: fixture === 'pass' ? 1 : 0.4, harvestFixture: fixture },
      (origin, newPage) => harvest(origin, newPage, fixture)]),
    ['--visibility-only', { seed: 19, animationScale: 0.4 }, visibilityGame],
    ['--board-v2-only', { seed: 1275 }, boardV2],
    ['--grand-laptop-only', { seed: 19, animationScale: 0 }, grandLaptop],
  ];
  const args = process.argv.slice(2).filter(argument => argument !== '--verify-only');
  if (args.some((argument) => !cases.some(([flag]) => flag === argument))) {
    throw new Error(`Expected one of ${cases.map(([flag]) => flag).join(', ')}.`);
  }
  const browser = await startBrowser();
  try {
    for (const [flag, options, run] of cases) {
      if (!args.length || args.includes(flag)) await withStack(browser, options, run);
    }
    if (!verifyOnly && (!args.length || args.includes('--board-v2-only'))) console.log(`Screenshots saved in ${join(shots, 'v3')}`);
  } finally {
    await browser.close();
  }
}

if (require.main === module) main().catch((error) => { console.error(error); process.exitCode = 1; });

module.exports = { login, createRoom, input, latest, matchView, waitMessage, withStack };

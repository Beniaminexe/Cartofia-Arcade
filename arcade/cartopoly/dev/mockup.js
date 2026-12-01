const tofi = '../../../assets/icons/icon-512.png';
const previews = [
  ['board', 'Board'], ['property', 'Property'], ['mortgage', 'Mortgage'], ['trade', 'Trade'],
  ['auction', 'Auction'], ['market', 'Market'], ['luck', 'Spud Luck'], ['pick', 'Tofi’s Pick'],
  ['lobby', 'Lobby'], ['results', 'Results'], ...cartopolySocial.previews
];
const byId = (id) => document.getElementById(id);
const scene = byId('scene');
const overlay = byId('overlay');
const sheet = byId('sheet');
const previewPicker = byId('preview-state');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const number = (value) => value.toLocaleString('en-GB');
const gold = (value) => number(value) + ' G';
const stateButton = (view, label, style = 'secondary', art = '') =>
  `<button type="button" class="button ${style}" data-view="${view}">${art ? mark(art) : ''}${label}</button>`;
const actionButton = (action, label, style = 'secondary', art = '') =>
  `<button type="button" class="button ${style}" data-action="${action}">${art ? mark(art) : ''}${label}</button>`;
const badge = (copy, style = '') => `<span class="tag ${style}">${copy}</span>`;
const readout = (label, value) => `<div class="readout"><span>${label}</span><strong>${value}</strong></div>`;
const token = (player, seat) => `<span class="token"${seat === undefined ? '' : ` data-social-piece="${seat}"`} style="--player:${player.color}" title="${player.piece}" aria-hidden="true">${mark(player.token)}</span>`;
const area = (space) => districts[space.group] || spaceKinds[space.kind];
const lot = (space) => `<span class="lot-icon" style="--area:${area(space).color}">${mark(space.art)}</span>`;
const visitors = (index) => players.filter((player) => player.space === index);
const presets = {
  Quick: { board: 'Compact', ending: 'Round limit', twist: 'Market events', rounds: 15, players: 6, timer: true, speed: false, dealt: true },
  Classic: { board: 'Classic', ending: 'Last player standing', twist: 'Classic', rounds: 20, players: 4, timer: true, speed: false, dealt: false },
  Party: { board: 'Compact', ending: 'Round limit', twist: 'Characters', rounds: 12, players: 6, timer: true, speed: true, dealt: true }
};

let view;
let lastFocus;
let sceneName;
let activeSpace = 14;
let auctionSpace = 25;
let settings = { ...presets.Quick, preset: 'Quick' };
const seats = ['Host', 'Bot', 'Bot', 'Bot', 'Bot', 'Bot'];
let bid = 210;
let bidder = 'Rösti';
let lastBid = 200;
let lastBidder = 'Gnocchi';
let auctionPassed = false;
let auctionWinner;
let auctionTimer;
let dice = [3, 4];
let rollIndex = 0;
let rolling = false;
let moveMessage = 'Ready to roll';
let timerEnd = Date.now() + 28_000;
const demoRolls = [[2, 3], [4, 5], [1, 4], [2, 4]];
const facePips = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

function boardCoordinates(index) {
  if (index < 8) return [9 - index, 1];
  if (index < 16) return [1, index - 7];
  if (index < 24) return [index - 15, 9];
  return [9, 33 - index];
}

function square(space, index) {
  const [row, column] = boardCoordinates(index);
  const group = area(space);
  const colourKey = space.art === 'thrown' ? 'thrown' : space.group || space.kind;
  const people = visitors(index);
  const playerNames = people.map(({ name }) => name).join(', ');
  const owner = players[space.owner];
  const corner = index % 8 === 0;
  const building = space.tower ? 'Spud Tower' : space.sprouts ? space.sprouts + ' Sprouts' : '';
  const description = [
    space.name, space.group && group.name, space.mortgaged ? 'mortgaged' : building, playerNames && 'On this space: ' + playerNames
  ].filter(Boolean).join('. ').replaceAll('"', '&quot;');
  const footer = space.mortgaged ? `<span class="square-lock">${mark('lock')}<span>Loan</span></span>`
    : space.tower ? `<span class="buildings tower">${mark('tower')}</span>`
    : space.sprouts ? `<span class="buildings">${mark('sprout').repeat(space.sprouts)}</span>`
    : space.price ? `<span class="square-price">${number(space.price)}</span>`
    : index === 0 ? '<span class="square-price">+180</span>' : '';
  const label = (space.label || space.name).replaceAll('|', '<br>');
  return `<button class="square ${corner ? 'corner' : ''} ${space.mortgaged ? 'mortgaged' : ''} ${space.group ? 'district' : ''}"
    type="button" style="--row:${row};--column:${column};--area:var(--tile-${colourKey}, ${group.color})" data-space="${index}"
    ${space.group ? `data-district="${space.group}"` : ''} aria-label="${description}" aria-haspopup="dialog">
      <span class="square-visual">${mark(space.art, 'square-art')}
        ${people.length ? `<span class="token-stack">${people.map((player) => token(player, players.indexOf(player))).join('')}</span>` : ''}
      </span>
      <span class="square-name">${label}</span>
      <span class="square-footer">${footer}${owner ? `<i style="--owner:${owner.color}" title="Owned by ${owner.name}"></i>` : ''}</span>
      ${space.price ? `<span class="portrait-only portrait-price">${number(space.price)}</span>` : ''}
    </button>`;
}

function bank() {
  return `<div class="bank">
    <div class="bank-content">
      <button type="button" class="deck deck-luck" data-view="luck" aria-label="Reveal Spud Luck card">
        <span class="deck-art">${mark('luck')}</span><span>Spud Luck</span>
      </button>
      <div class="banker">
        <div class="bank-medallion"><img src="${tofi}" alt="Tofi, the banker" width="512" height="512"></div>
        <div class="bank-name">Tofi’s Bank</div>
      </div>
      <button type="button" class="deck deck-pick" data-view="pick" aria-label="Reveal Tofi’s Pick card">
        <span class="deck-art">${mark('pick')}</span><span>Tofi’s Pick</span>
      </button>
    </div>
    <div class="district-key" aria-label="Property districts">
      ${Object.entries(districts).map(([key, district]) =>
        `<span data-district="${key}" style="--area:var(--tile-${key}, ${district.color})"><i aria-hidden="true"></i>${district.name}</span>`).join('')}
    </div>
  </div>`;
}

function eventBanner() {
  return `<button type="button" class="event-banner" data-view="market" aria-haspopup="dialog">
    <span class="event-icon">${mark('festival')}</span>
    <span class="event-copy"><span class="eyebrow">Round 7 market event</span><strong>Chip Festival</strong></span>
    <span class="event-rate"><strong>2×</strong><span>Chip Shop Row rent</span></span>
  </button>`;
}

function diceMarkup(values) {
  return values.map((value) => `<span class="die">${Array.from({ length: 9 }, (_, pip) =>
    `<i${facePips[value].includes(pip) ? ' class="pip"' : ''}></i>`).join('')}</span>`).join('');
}

function turnPanel() {
  return `<section class="panel turn" aria-labelledby="turn-title">
    <div class="turn-head">
      ${token(players[0])}
      <div><div class="eyebrow">Now playing</div><h2 id="turn-title">Your turn</h2></div>
      <div class="turn-clock">${mark('clock')}<span id="turn-time" role="timer">0:28</span></div>
    </div>
    <progress class="turn-timer" id="turn-progress" max="45" value="28" aria-label="Turn time remaining"></progress>
    <div class="turn-actions">
      <div class="dice" role="img" id="dice" aria-label="Dice: ${dice.join(' and ')}">${diceMarkup(dice)}</div>
      <button type="button" class="button primary roll" data-action="roll" aria-disabled="${rolling}">${rolling ? 'Rolling…' : 'Roll dice'}</button>
      ${stateButton('trade', 'Trade', 'secondary turn-trade', 'trade')}
    </div>
    <p class="turn-note" id="turn-note">${moveMessage}</p>
  </section>`;
}

function playerPanel() {
  const rows = players.map((player, index) => `<li class="player ${index === 0 ? 'is-active' : ''}" data-social-player="${index}" style="--player:${player.color}">
    ${index === 0 ? token(player) : `<button type="button" class="social-avatar" data-social-target="${index}" aria-label="Throw at ${player.name}" aria-haspopup="dialog" aria-controls="social-popover" aria-expanded="false">${token(player)}</button>`}
    <span class="player-name">${player.name}<small>${player.seat}</small></span>
    <span class="amount cash"><span class="amount-label">Cash</span>${number(player.cash)}</span>
    <span class="amount worth"><span class="amount-label">Net worth</span>${number(player.worth)}</span>
  </li>`).join('');
  return `<section class="panel players" aria-labelledby="players-title">
    <div class="players-head"><h2 id="players-title">Players <span>${players.length}</span></h2>
      <div class="social-tools">
        <button type="button" class="social-tool" data-social="emotes" aria-haspopup="dialog" aria-controls="social-popover" aria-expanded="false">${mark('smile')} Emotes</button>
        <button type="button" class="social-tool" data-social="chat" aria-controls="table-chat" aria-expanded="false">${mark('chat')} Chat <span class="social-unread" hidden></span></button>
      </div>
      <span>Cash</span><span>Net worth</span>
    </div>
    <ul class="players-list">${rows}</ul>
  </section>`;
}

function renderBoard() {
  scene.innerHTML = `<div class="game">
    <section class="stage" aria-labelledby="board-label">
      <header class="stage-head"><h2 id="board-label">${mark('grid')} Compact board</h2><span>32 spaces</span></header>
      <div class="board" id="table-board">${bank()}${spaces.map(square).join('')}</div>
      <footer class="stage-foot">
        <span class="legend-sprout">${mark('sprout')} Sprout</span>
        <span class="legend-tower">${mark('tower')} Spud Tower</span>
        <span>${mark('lock')} Mortgaged</span>
      </footer>
    </section>
    ${eventBanner()}${turnPanel()}${playerPanel()}
  </div>`;
  cartopolySocial.mount(scene.firstElementChild);
  updateClock();
}

function sheetHead(title, section, artwork, tone) {
  return `<header class="sheet-head" style="--tone:${tone}">
    ${artwork}
    <div><p class="eyebrow">${section}</p><h2 id="sheet-title">${title}</h2></div>
    <button type="button" class="close-button" aria-label="Close" data-action="close">${mark('close')}</button>
  </header>`;
}

function sheetFoot(...actions) {
  return `<footer class="sheet-foot">${actions.join('')}</footer>`;
}

function propertySheet() {
  const space = spaces[activeSpace];
  const group = area(space);
  const owner = players[space.owner];
  const people = visitors(activeSpace);
  const improvement = space.tower ? `${mark('tower')} 1 Spud Tower`
    : space.sprouts ? `${mark('sprout').repeat(space.sprouts)} ${space.sprouts} ${space.sprouts === 1 ? 'Sprout' : 'Sprouts'}`
    : 'Unbuilt';
  const event = space.group === 'chip';
  const builtRent = space.rent * (space.tower ? 6 : 1 + (space.sprouts || 0));
  const rentNow = space.mortgaged ? 0 : builtRent * (event ? 2 : 1);
  const rent = space.rent ? readout('Base rent', gold(space.rent)) + readout('Rent now', gold(rentNow))
    : readout('Type', space.kind === 'utility' ? 'Utility' : 'Transport');
  const ownerLine = `<div class="sheet-owner"><span>Owner</span><strong>${owner ? token(owner) + owner.name : 'Unowned'}</strong></div>`;
  const visitLine = `<div class="visit-line"><h3>On this space</h3>
    ${people.length ? `<ul>${people.map((player) => `<li>${token(player)}${player.name}</li>`).join('')}</ul>` : '<p>No players here</p>'}
  </div>`;
  const note = space.mortgaged ? `<p class="detail-note warn">${mark('lock')}<span><strong>Mortgaged</strong> · Rent is paused. Lift for ${gold(Math.ceil(space.price * .55))}.</span></p>`
    : event ? `<p class="detail-note event">${mark('festival')}<span><strong>Chip Festival</strong> · Double rent this round.</span></p>` : '';
  const details = space.price ? `${ownerLine}<div class="readouts property-values">${readout('Price', gold(space.price))}${rent}</div>
    ${space.group && !space.mortgaged ? `<div class="improvement">${improvement}</div>` : ''}${note}`
    : `<p class="space-note">${space.note}</p>`;
  const related = space.price && !owner ? actionButton('lot-auction', 'Preview auction', 'primary', 'auction')
    : ['luck', 'pick'].includes(space.kind) ? stateButton(space.kind, 'Reveal card', 'primary') : '';
  const title = space.kind === 'transport'
    ? `<span class="wide-space-name">${space.label}</span><span class="portrait-only">${space.name}</span>`
    : space.name;
  return sheetHead(title, group.name, lot(space), group.color) +
    `<div class="sheet-body">${details}${visitLine}</div>` +
    sheetFoot(actionButton('close', 'Back to board'), related);
}

function tradeSide(player, properties, value, give) {
  return `<fieldset class="trade-side">
    <legend>${give ? 'You offer' : 'You request'}</legend>
    <div class="trade-person">${token(player)}<strong>${player.name}</strong>${badge(player.seat)}</div>
    ${properties.map((index, order) => {
      const space = spaces[index];
      return `<label class="trade-lot">
        ${lot(space)}<span><strong>${space.name}</strong><small>${area(space).name}</small></span>
        <input type="checkbox" name="property" value="${index}" aria-label="${space.name}" ${order === 0 ? 'checked' : ''}>
      </label>`;
    }).join('')}
    <label class="trade-cash"><span>${mark('coin')} Cash</span><input type="number" min="0" max="${player.cash}" required name="${give ? 'giveCash' : 'getCash'}" value="${value}"><span>G</span></label>
  </fieldset>`;
}

function tradeSheet() {
  return sheetHead('Propose a trade', 'Stefan & Rösti', `<span class="sheet-icon">${mark('trade')}</span>`, '#b7a0ff') +
    `<form id="trade-form" class="trade-form">
      <div class="sheet-body trade-body">
        ${tradeSide(players[0], [6, 11], 120, true)}${tradeSide(players[1], [12, 22], 40, false)}
      </div>
      <p class="form-note" id="trade-note" role="status">Rösti can accept, decline or counter this offer.</p>
      ${sheetFoot(actionButton('close', 'Cancel'), '<button class="button primary" type="submit">Send offer</button>')}
    </form>`;
}

function auctionSheet() {
  const space = spaces[auctionSpace];
  const group = area(space);
  const topBidder = players.find((player) => player.name === bidder);
  const timing = auctionWinner ? readout('Auction', 'Closed')
    : auctionPassed || bidder === 'Stefan' ? readout('Auction', 'Closing…') : readout('Bid closes in', '0:12');
  return sheetHead(space.name, 'Property auction', lot(space), group.color) +
    `<div class="sheet-body">
      <div class="readouts auction-values">${readout(auctionWinner ? 'Winning bid' : 'Current bid', gold(bid))}${timing}</div>
      <div class="sheet-owner"><span>Highest bidder</span><strong>${token(topBidder)}${bidder}</strong></div>
      <div class="bid-ladder"><span>Previous bid</span><strong>${gold(lastBid)} · ${lastBidder}</strong></div>
      <p class="detail-note" role="status">${mark('auction')} ${auctionWinner ? auctionWinner + ' won ' + space.name + '.' : auctionPassed ? 'You passed. The other bidders can continue.' : bidder === 'Stefan' ? 'You have the highest bid.' : 'The next bid is ' + gold(bid + 10) + '.'}</p>
    </div>` + sheetFoot(
      actionButton(auctionPassed || auctionWinner ? 'close' : 'pass', auctionPassed || auctionWinner ? 'Back to board' : 'Pass'),
      auctionPassed || auctionWinner || bidder === 'Stefan' ? '' : actionButton('bid', 'Bid ' + gold(bid + 10), 'primary', 'auction'));
}

function demoAuctionResult() {
  clearTimeout(auctionTimer);
  const space = spaces[auctionSpace];
  const winner = bidder;
  const amount = gold(bid);
  const note = sheet.querySelector('.detail-note');
  auctionTimer = setTimeout(() => {
    cartopolySocial.receiveLine({ kind: 'auction', text: `${winner} won ${space.name} for ${amount}.` });
    if (view !== 'auction' || !note.isConnected) return;
    auctionWinner = winner;
    sheet.innerHTML = auctionSheet();
    sheet.querySelector('.sheet-foot [data-action="close"]').focus({ preventScroll: true });
  }, 1800);
}

function marketSheet() {
  const group = districts.chip;
  return sheetHead('Chip Festival', 'Round 7 market event', `<span class="sheet-icon">${mark('festival')}</span>`, group.color) +
    `<div class="sheet-body">
      <div class="market-effect"><strong>2×</strong><div><h3>Rent on Chip Shop Row</h3><p>Ends when round 8 begins.</p></div></div>
      <ul class="market-lots">${spaces.filter((space) => space.group === 'chip').map((space) =>
        `<li>${lot(space)}<strong>${space.name}</strong><span>Double rent</span></li>`).join('')}</ul>
    </div>` + sheetFoot(actionButton('close', 'Back to board', 'primary'));
}

function revealSheet(type) {
  const isLuck = type === 'luck';
  const heading = isLuck ? 'Night Shift' : 'A Bumper Crop';
  const tone = spaceKinds[type].color;
  const art = isLuck ? mark('airship') : `<img src="${tofi}" alt="Tofi" width="512" height="512">`;
  return sheetHead(isLuck ? 'Spud Luck' : 'Tofi’s Pick', 'Card draw', `<span class="sheet-icon">${mark(type)}</span>`, tone) +
    `<div class="sheet-body reveal-body">
      <div class="reveal-art ${type}">${art}</div>
      <h3>${heading}</h3>
      <p>${isLuck ? 'Your late delivery saved the night market. The stallholders send you a tip.' : 'Tofi has sold the season’s biggest crop and saved you a share.'}</p>
      <div class="reward">${mark('coin')} Collect ${gold(isLuck ? 60 : 100)}</div>
    </div>` + sheetFoot(actionButton('close', 'Continue', 'primary'));
}

function optionGroup(key, label, choices) {
  return `<fieldset class="setting"><legend>${label}</legend><div class="segments">
    ${choices.map((choice) => `<label><input type="radio" name="${key}" value="${choice}" ${settings[key] === choice ? 'checked' : ''}><span>${choice}${key === 'board' ? (choice === 'Compact' ? ' · 32' : ' · 40') : ''}</span></label>`).join('')}
  </div></fieldset>`;
}

function renderLobby() {
  const selectSetting = (key, label, choices, disabled = false) =>
    `<label class="select-setting">${label}<select name="${key}"${disabled ? ' disabled' : ''}>${choices.map((choice) =>
      `<option${settings[key] === choice ? ' selected' : ''}>${choice}</option>`).join('')}</select></label>`;
  const extras = [['timer', '45-second turn timer'], ['speed', 'Speed die'], ['dealt', 'Deal 2 properties each']];
  const seatList = players.slice(0, settings.players).map((player, index) => `<li>${token(player)}<strong>${player.name}</strong>
    ${index === 0 ? badge('Host', 'coral') : `<select data-seat="${index}" aria-label="${player.name} seat type">
      <option${seats[index] === 'Bot' ? ' selected' : ''}>Bot</option><option${seats[index] === 'Human' ? ' selected' : ''}>Human</option>
    </select>`}</li>`).join('');
  scene.innerHTML = `<div class="lobby scene-grid">
    <section class="panel scene-panel lobby-settings">
      <h2>Table rules</h2>
      ${optionGroup('preset', 'Preset', ['Quick', 'Classic', 'Party', 'Custom'])}
      ${optionGroup('board', 'Board', ['Compact', 'Classic'])}
      ${optionGroup('ending', 'Game ends', ['Round limit', 'Last player standing'])}
      ${optionGroup('twist', 'Twist', ['Classic', 'Market events', 'Characters'])}
      <div class="select-settings">${selectSetting('players', 'Players', [2, 3, 4, 5, 6])}
      ${selectSetting('rounds', 'Round limit', [12, 15, 20], settings.ending === 'Last player standing')}</div>
      <fieldset class="setting"><legend>Extras</legend><div class="extras">
        ${extras.map(([key, label]) => `<label><input type="checkbox" name="${key}"${settings[key] ? ' checked' : ''}>${label}</label>`).join('')}
      </div></fieldset>
    </section>
    <section class="panel scene-panel seats">
      <div class="scene-section-head"><h2>At the table</h2>${badge(settings.players + ' seats')}</div>
      <ul>${seatList}</ul>
      ${stateButton('board', 'Preview compact match', 'primary')}
    </section>
  </div>`;
}

function renderResults() {
  const ranking = [
    { player: players[2], worth: 3420, assets: 2340 }, { player: players[0], worth: 3180, assets: 2200 },
    { player: players[3], worth: 2910, assets: 2050 }, { player: players[1], worth: 2740, assets: 2030 },
    { player: players[5], worth: 2510, assets: 1410 }, { player: players[4], worth: 1960, assets: 1420 }
  ];
  const [winner] = ranking;
  scene.innerHTML = `<div class="results scene-grid">
    <section class="panel scene-panel winner">
      <div class="winner-art">${mark('trophy')}${token(winner.player)}</div>
      <p class="eyebrow">Richest at the table</p>
      <h2>${winner.player.name} wins</h2>
      <div class="winner-worth">${gold(winner.worth)}</div>
      <p>Final net worth</p>
    </section>
    <section class="panel scene-panel placements">
      <div class="scene-section-head"><h2>Final standings</h2>${badge('15 rounds')}</div>
      <table>
        <thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">Cash</th><th scope="col">Assets</th><th scope="col">Net worth</th></tr></thead>
        <tbody>${ranking.map(({ player, worth, assets }, index) => `<tr>
          <td>${index + 1}</td><th scope="row"><span>${token(player)}${player.name}</span></th><td>${number(worth - assets)}</td><td>${number(assets)}</td><td>${gold(worth)}</td>
        </tr>`).join('')}</tbody>
      </table>
      <div class="results-actions">${stateButton('board', 'Back to board')}${stateButton('lobby', 'New table', 'primary')}</div>
    </section>
  </div>`;
}

function updateClock() {
  const time = byId('turn-time');
  if (!time) return;
  const seconds = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
  const caption = '0:' + String(seconds).padStart(2, '0');
  if (time.textContent === caption) return;
  time.textContent = caption;
  time.parentElement.classList.toggle('urgent', seconds <= 8);
  byId('turn-progress').value = seconds;
}

function rollDice(button) {
  if (rolling) return;
  rolling = true;
  button.setAttribute('aria-disabled', 'true');
  button.textContent = 'Rolling…';
  const display = byId('dice');
  const [first, second] = demoRolls[rollIndex++ % demoRolls.length];
  display.classList.add('rolling');
  if (!reducedMotion.matches) display.innerHTML = diceMarkup([6, 2]);
  window.setTimeout(() => {
    dice = [first, second];
    const from = players[0].space;
    const next = (from + first + second) % spaces.length;
    players[0].space = next;
    moveMessage = `Rolled ${first + second} · ${spaces[next].name}`;
    timerEnd = Date.now() + 45_000;
    rolling = false;
    const currentDisplay = byId('dice');
    if (currentDisplay) {
      currentDisplay.innerHTML = diceMarkup(dice);
      currentDisplay.classList.remove('rolling');
      currentDisplay.setAttribute('aria-label', 'Dice: ' + dice.join(' and '));
      const rollControl = scene.querySelector('[data-action="roll"]');
      rollControl.setAttribute('aria-disabled', 'false');
      rollControl.textContent = 'Roll dice';
      const tiles = byId('table-board');
      for (const index of [from, next]) {
        const selector = `[data-space="${index}"]`;
        const tile = tiles.querySelector(selector);
        const selected = tile.classList.contains('selected');
        tile.outerHTML = square(spaces[index], index);
        if (selected) tiles.querySelector(selector).classList.add('selected');
      }
      byId('turn-note').textContent = moveMessage;
      updateClock();
    }
    if (view === 'board') byId('announcement').textContent = moveMessage;
  }, reducedMotion.matches ? 0 : 560);
}

function renderRoute() {
  const [requestedView, tile] = location.hash.slice(1).split('/');
  const next = previews.some(([key]) => key === requestedView) ? requestedView : 'board';
  const nextScene = ['lobby', 'results'].includes(next) ? next : 'board';
  const open = nextScene !== next && !cartopolySocial.isPreview(next);
  const wasOpen = !overlay.hidden;
  const sameScene = sceneName === nextScene;
  cartopolySocial.leavePreview(view, nextScene, open);
  view = next;
  document.body.dataset.scene = nextScene;
  if (!sameScene) {
    sceneName = nextScene;
    byId('page-section').textContent = { board: 'Property trading', lobby: 'Set up your match', results: 'Round limit reached' }[sceneName];
    byId('page-title').textContent = { board: 'Cartopoly', lobby: 'Cartopoly Lobby', results: 'Match Results' }[sceneName];
    byId('match-meta').innerHTML = {
      board: badge('Quick preset', 'violet') + badge('Round 7 / 15'),
      lobby: badge('Table settings', 'violet'),
      results: badge('Quick preset', 'violet') + badge('28 min')
    }[sceneName];
    ({ board: renderBoard, lobby: renderLobby, results: renderResults })[sceneName]();
    window.scrollTo({ top: 0, behavior: 'instant' });
  }
  for (const button of byId('preview-buttons').children) {
    button.setAttribute('aria-pressed', button.dataset.view === next);
  }
  previewPicker.value = next;
  overlay.hidden = !open;
  byId('main').inert = open;
  byId('site-bar').inert = open;
  if (!open) {
    byId('table-board')?.querySelector('.selected')?.classList.remove('selected');
    if (wasOpen && sameScene) {
      const boardPreview = previewPicker.offsetWidth ? previewPicker : byId('preview-buttons').firstElementChild;
      (lastFocus?.getClientRects().length ? lastFocus : boardPreview).focus({ preventScroll: true });
    }
    if (cartopolySocial.isPreview(next)) cartopolySocial.showPreview(next);
    lastFocus = null;
    return;
  }
  overlay.dataset.view = next;
  const selected = tile !== undefined && /^\d+$/.test(tile) && spaces[Number(tile)] ? Number(tile) : undefined;
  activeSpace = selected ?? (next === 'mortgage' ? 5 : 14);
  byId('table-board').querySelector('.selected')?.classList.remove('selected');
  if (next === 'property' || next === 'mortgage') {
    byId('table-board').querySelector(`[data-space="${activeSpace}"]`).classList.add('selected');
    sheet.innerHTML = propertySheet();
  } else if (next === 'auction') {
    const lotIsOpen = selected !== undefined && spaces[selected].price && spaces[selected].owner === undefined;
    auctionSpace = lotIsOpen ? selected : 25;
    bid = Math.max(30, spaces[auctionSpace].price - 70);
    bidder = 'Rösti';
    lastBid = bid - 10;
    lastBidder = 'Gnocchi';
    auctionPassed = false;
    auctionWinner = undefined;
    sheet.innerHTML = auctionSheet();
  } else if (next === 'trade') {
    sheet.innerHTML = tradeSheet();
  } else if (next === 'market') {
    sheet.innerHTML = marketSheet();
  } else {
    sheet.innerHTML = revealSheet(next);
  }
  sheet.focus({ preventScroll: true });
}

function navigate(next, index) {
  const hash = next + (index === undefined ? '' : '/' + index);
  if (location.hash.slice(1) !== hash) location.hash = hash;
}

function updateLobby(event) {
  const input = event.target;
  if (input.dataset.seat) {
    seats[input.dataset.seat] = input.value;
    return;
  }
  if (input.name === 'preset') {
    settings = { ...settings, ...presets[input.value], preset: input.value };
  } else {
    settings.preset = 'Custom';
    settings[input.name] = input.type === 'checkbox' ? input.checked
      : ['players', 'rounds'].includes(input.name) ? Number(input.value) : input.value;
  }
  renderLobby();
  const inputs = Array.from(scene.querySelectorAll(`[name="${input.name}"]`));
  (inputs.find((field) => field.checked) || inputs[0])?.focus({ preventScroll: true });
}

byId('brand-mark').innerHTML = mark('grid');
byId('preview-buttons').innerHTML = previews.map(([key, label]) =>
  `<button type="button" data-view="${key}" aria-pressed="false">${label}</button>`).join('');
previewPicker.innerHTML = previews.map(([key, label]) => `<option value="${key}">${label}</option>`).join('');
previewPicker.addEventListener('change', () => {
  if (overlay.hidden) lastFocus = previewPicker;
  navigate(previewPicker.value);
});

const rotationTip = byId('rotation-tip');
const dismissRotationTip = byId('dismiss-rotation-tip');
const rotationTipKey = 'cartopoly-rotation-tip';
const phonePortrait = matchMedia('(orientation: portrait) and (max-width: 680px)');
let rotationTipDismissed = false;

function showRotationTip() {
  if (!phonePortrait.matches || rotationTipDismissed) return;
  try {
    if (localStorage.getItem(rotationTipKey) === 'dismissed') return;
    localStorage.setItem(rotationTipKey, 'available');
    rotationTip.hidden = false;
  } catch {
    rotationTip.hidden = true;
  }
}

dismissRotationTip.innerHTML = mark('close');
dismissRotationTip.addEventListener('click', () => {
  rotationTipDismissed = true;
  rotationTip.hidden = true;
  try {
    localStorage.setItem(rotationTipKey, 'dismissed');
  } catch {
    // The tip is already dismissed for this page.
  }
});
phonePortrait.addEventListener('change', showRotationTip);
showRotationTip();

window.addEventListener('hashchange', renderRoute);
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !overlay.hidden) {
    event.preventDefault();
    navigate('board');
  }
});
scene.addEventListener('change', (event) => {
  if (sceneName === 'lobby') updateLobby(event);
});
document.addEventListener('click', (event) => {
  const target = event.target.closest('button, [data-action="close"]');
  if (!target) return;
  const { view: next, action, space } = target.dataset;
  if (next || space !== undefined) {
    if (overlay.hidden) lastFocus = target;
    if (space !== undefined) {
      navigate(spaces[space].mortgaged ? 'mortgage' : 'property', space);
    } else {
      navigate(next);
    }
  } else if (action === 'close') {
    navigate('board');
  } else if (action === 'roll') {
    rollDice(target);
  } else if (action === 'lot-auction') {
    navigate('auction', activeSpace);
  } else if (action === 'bid' || action === 'pass') {
    if (action === 'bid') {
      lastBid = bid;
      lastBidder = bidder;
      bid += 10;
      bidder = 'Stefan';
    } else {
      auctionPassed = true;
    }
    sheet.innerHTML = auctionSheet();
    sheet.querySelector(auctionPassed ? '.sheet-foot [data-action="close"]' : '[data-action="pass"]').focus({ preventScroll: true });
    demoAuctionResult();
  }
});
sheet.addEventListener('submit', (event) => {
  if (event.target.id !== 'trade-form') return;
  event.preventDefault();
  const form = event.target;
  const offer = new FormData(form);
  const count = offer.getAll('property').length;
  const cash = Number(offer.get('giveCash')) + Number(offer.get('getCash'));
  if (count === 0 && cash === 0) {
    byId('trade-note').textContent = 'Choose property or add cash to make an offer.';
    return;
  }
  byId('trade-note').textContent = 'Offer sent to Rösti in this preview.';
  cartopolySocial.demoTrade(form);
  for (const field of form.elements) {
    if (field.dataset.action !== 'close') field.disabled = true;
  }
  form.querySelector('button[data-action="close"]').textContent = 'Back to board';
  form.querySelector('button[data-action="close"]').focus();
});

renderRoute();
window.setInterval(updateClock, 250);

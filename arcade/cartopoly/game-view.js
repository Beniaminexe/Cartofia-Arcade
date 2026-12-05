const cartopolyGame = (() => {
  const visuals = cartopolyVisuals;
  const { actionButton, area, badge, diceMarkup, gold, lot, number, readout, sheetFoot, sheetHead, token } = visuals;
  const { movementTiming, movementMs, movementWait } = visuals;
  const scene = document.getElementById('scene');
  const overlay = document.getElementById('overlay');
  const sheet = document.getElementById('sheet');
  const main = document.getElementById('main');
  const siteBar = document.getElementById('site-bar');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const previousMarkup = new WeakMap();
  const reasons = { rent: 'rent', tax: 'the Sorting Levy', card: 'a card', compost: 'the Compost fee' };
  const assets = new Set(['build', 'sell', 'mortgage', 'unmortgage']);
  const deckTitles = { luck: 'Spud Luck', pick: 'Tofi’s Pick' };
  const deckIds = { luck: 'spud_luck', pick: 'tofis_pick' };
  const helpKey = 'cartopoly-how-to-play';
  let online = false;
  let board;
  let view;
  let state;
  let spaces = [];
  let players = [];
  let game;
  let pieces;
  let sale;
  let roll;
  let bonusRolls = 0;
  let bonusTurn;
  let doubles;
  let playerOut = false;
  let cards = {};
  let history = [];
  let active;
  let focusReturn;
  let decisionKey;
  let draft;
  let bidEntry;
  let squareKeys = [];
  let introTimer;
  let introAfterHelp = false;
  let helpSeen = false;
  let playback = false;
  let noticeTimer;
  let propertyGroups = new Map();
  let groupNotices = [];
  let buildMode;

  const html = (value) => String(value ?? '').replace(/[&<>"']/g, (char) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const names = (seat) => state?.seats[seat]?.name || 'Bank';
  const nameSlot = (seat) => `<span class="pawn-name" data-seat-name="${seat}" style="${visuals.pawnStyle(players[seat])}"></span>`;
  const titleCase = (id) => id.replaceAll('_', ' ').replace(/\b\w/g, (letter) => letter.toUpperCase());
  const legalActions = () => playerOut ? [] : view.you.legal_actions;
  const has = (type) => legalActions().some((action) => action.type === type);
  const ownDecision = () => !playerOut && view.you_seat !== null && view.you_seat === state.decision_seat;
  const button = (action, label, style = 'secondary', art = '', disabled = false) =>
    actionButton(action, label, style, art).replace('<button ',
      `<button ${disabled || playback && !['close', 'locate', 'help', 'history'].includes(action) ? 'disabled ' : ''}`);
  const compactButton = (action, label, short, style, art) => button(action, label, style, art)
    .replace('<button ', `<button aria-label="${label}" `)
    .replace(`>${label}</button>`, `><span class="full-label">${label}</span><span class="short-label" aria-hidden="true">${short}</span></button>`);
  const icon = (art) => `<span class="sheet-icon">${mark(art)}</span>`;
  const ownLocation = () => playerOut ? '' : visuals.locationText(spaces[players[view.you_seat]?.space]);

  function paint(node, markup) {
    if (previousMarkup.get(node) === markup) return false;
    const focused = node.contains(document.activeElement) ? document.activeElement : null;
    const key = (target) => [target.name, target.type, target.type === 'checkbox' ? target.value : '',
      target.dataset.action, target.closest('[data-asset]')?.dataset.ref, target.getAttribute('aria-label')].join('|');
    const selector = 'button, input, select, [tabindex="0"]';
    const oldKey = focused && key(focused);
    const scroll = node.querySelector('.sheet-body')?.scrollTop;
    previousMarkup.set(node, markup);
    node.innerHTML = markup;
    if (scroll) node.querySelector('.sheet-body')?.scrollTo(0, scroll);
    if (focused) {
      const replacement = [...node.querySelectorAll(selector)].find((target) => !target.disabled && key(target) === oldKey);
      (replacement || (node === sheet ? sheet : null))?.focus({ preventScroll: true });
    }
    return true;
  }

  function fillNames(root) {
    for (const slot of root.querySelectorAll('[data-seat-name]')) {
      const name = names(Number(slot.dataset.seatName));
      if (slot.textContent !== name) slot.textContent = name;
    }
  }

  function buildingTile(group, type) {
    let next;
    // The server breaks ties in board order for its group-based build and sell intents.
    for (const space of propertyGroups.get(group)) {
      if (type === 'build' && space.level < space.rents.length - 1 && (!next || space.level < next.level)) next = space;
      if (type === 'sell' && space.level > 0 && (!next || space.level > next.level)) next = space;
    }
    return next;
  }

  function buildingAction(space, type) {
    const action = legalActions().find((legal) => legal.type === type && legal.group === space.rulesGroup);
    return action && buildingTile(action.group, type)?.index === space.index ? action : null;
  }

  function buildingBlocker(space) {
    const group = propertyGroups.get(space.rulesGroup);
    if (!space.build_cost || !group) return 'Buildings go on colour-group properties.';
    if (view.you_seat === null || group.some((title) => title.owner !== view.you_seat)) {
      return `Own all ${group.length} ${space.rulesGroup} titles first.`;
    }
    const mortgaged = group.find((title) => title.mortgaged);
    if (mortgaged) return mortgaged === space ? 'Lift the mortgage first.' : `Lift the mortgage on ${mortgaged.name} first.`;
    if (space.level === space.rents.length - 1) return 'This title already has a Spud Tower.';
    const first = buildingTile(space.rulesGroup, 'build');
    if (first !== space) {
      return space.level > first.level
        ? `Build evenly: put a building on ${first.name} first.`
        : `${first.name} comes first in board order at this level.`;
    }
    if (players[view.you_seat].cash < space.build_cost) return `Not enough cash (need ${gold(space.build_cost)}).`;
    if (!online) return 'Reconnecting…';
    if (state.current_seat !== view.you_seat) return 'You can build on your turn.';
    return 'Finish the current decision before building.';
  }

  function renderBuildGuide() {
    const selected = spaces[buildMode.index];
    const groupName = selected?.rulesGroup || buildMode.group;
    const group = propertyGroups.get(groupName);
    const tiles = group?.map((space) => `<span class="build-level"${buildingAction(space, 'build') ? ' data-next' : ''}
      style="--group-colour:${visuals.spaceColor(space)}">
      <span>${html(space.name)}</span><strong>${space.level}<span class="sr-only"> building levels</span></strong>
    </span>`).join('') || '';
    const inspected = selected || buildingTile(buildMode.group, 'build');
    const showBlocker = inspected && (!online || !buildingAction(inspected, 'build')) && (selected || !has('build'));
    const hint = showBlocker ? buildingBlocker(inspected)
      : !online ? 'Reconnecting…' : 'Tap a glowing tile to build.';
    return `<section class="build-guide" aria-label="Build mode">
      <div class="build-guide-head"><strong>Build evenly</strong>${button('exit_build', 'Done')}</div>
      <p>Keep each title within one level of the others.</p>
      ${tiles ? `<div class="build-levels">${tiles}</div>` : ''}
      <p class="build-hint" role="status">${html(hint)}</p>
    </section>`;
  }

  function renderGroupNotice() {
    const name = groupNotices[0];
    const mortgaged = propertyGroups.get(name).some((space) => space.mortgaged);
    return `<section class="build-guide group-complete-notice" aria-label="Colour group complete">
      <p role="status"><strong>You own all of ${html(name)}.</strong>
        ${mortgaged ? 'Lift any mortgages in this group to build and unlock double rent.' : 'You can now build. Rent is already doubled.'}</p>
      <div class="build-guide-actions">${button('build_now', 'Build now', 'primary')}${button('dismiss_group_notice', 'Dismiss')}</div>
    </section>`;
  }

  function setBuildMode(group) {
    buildMode = group ? { group, turn: state.turn } : undefined;
    updateBoard();
    if (buildMode) {
      const boardNode = game.querySelector('#table-board');
      boardNode.scrollIntoView({ block: 'nearest' });
      (boardNode.querySelector('.square[data-buildable]') || boardNode.querySelector('[data-action="exit_build"]'))
        ?.focus({ preventScroll: true });
    } else {
      (game.querySelector('[data-action="build_mode"]') || game.querySelector('.board-help'))?.focus({ preventScroll: true });
    }
  }

  function updatePropertyGroups(previousSeat, starting) {
    const owns = (group, seat) => seat != null && group.every((space) => space.owner === seat);
    const previous = propertyGroups;
    propertyGroups = new Map();
    for (const space of spaces) {
      if (!space.build_cost) continue;
      if (!propertyGroups.has(space.rulesGroup)) propertyGroups.set(space.rulesGroup, []);
      propertyGroups.get(space.rulesGroup).push(space);
    }
    if (buildMode && (buildMode.turn !== state.turn || state.phase === 'finished' || playerOut)) {
      buildMode = undefined;
    }
    groupNotices = playerOut || state.phase === 'finished' ? [] : [...propertyGroups.keys()].filter((name) => {
      if (!owns(propertyGroups.get(name), view.you_seat)) return false;
      return starting || groupNotices.includes(name) || previousSeat === view.you_seat && previous.has(name) &&
        !owns(previous.get(name), previousSeat);
    });
  }

  function updateBoard() {
    const table = game.querySelector('#table-board');
    table.toggleAttribute('data-build-mode', Boolean(buildMode));
    for (const [index, space] of spaces.entries()) {
      const key = JSON.stringify([space.owner, space.level, space.mortgaged, space.amount]);
      let square = table.querySelector(`.square[data-space="${index}"]`);
      if (squareKeys[index] !== key) {
        if (squareKeys[index] !== undefined) {
          const focused = square === document.activeElement;
          const pawnLayer = square.querySelector('.tile-pawns');
          square.outerHTML = visuals.square(space, index, players, spaces.length);
          square = table.querySelector(`.square[data-space="${index}"]`);
          square.querySelector('.tile-pawns').replaceWith(pawnLayer);
          if (focused) square.focus({ preventScroll: true });
        }
        squareKeys[index] = key;
      }
      square.classList.toggle('selected', active?.type === 'property' && active.index === index);
      const buildable = Boolean(buildMode && online && !playback && buildingAction(space, 'build'));
      square.toggleAttribute('data-buildable', buildable);
      if (buildable) square.setAttribute('aria-description', `Build for ${gold(space.build_cost)}`);
      else square.removeAttribute('aria-description');
      const badge = square.querySelector('.build-price');
      if (!buildable) badge?.remove();
      else if (!badge) {
        square.insertAdjacentHTML('beforeend', `<span class="build-price">+${gold(space.build_cost)}</span>`);
      }
    }
    updateBoardFocus();
  }

  function updateBoardFocus() {
    const focus = game.querySelector('.board-focus');
    if (buildMode) {
      paint(focus, renderBuildGuide());
      return;
    }
    if (groupNotices.length) {
      paint(focus, renderGroupNotice());
      return;
    }
    const ownSpace = playerOut ? null : players[view.you_seat]?.space;
    const inspecting = active?.type === 'property';
    const index = inspecting ? active.index : ownSpace ?? players[state.current_seat]?.space;
    const label = inspecting ? 'Inspecting' : ownSpace != null ? 'Your space' : 'Current space';
    const chair = state.phase === 'finished' ? null : players[state.current_seat];
    paint(focus, visuals.boardFocus(spaces[index], index, label, chair, history[0] || 'The match has started.',
      players, view.you_seat));
  }

  function seatStatus(seat, player) {
    const parts = [];
    if (seat.seat === view.you_seat) parts.push('You');
    if (player.resigned) parts.push('Resigned');
    else if (player.bankrupt) parts.push('Bankrupt');
    else if (seat.kind === 'bot') parts.push('Bot');
    else if (seat.autopilot) parts.push(seat.connected ? 'Bot takeover' : 'Away · bot takeover');
    else if (player.compost !== null) parts.push('In Compost');
    return parts.join(' · ');
  }

  function updatePlayers() {
    const panel = game.querySelector('.players');
    const list = panel.querySelector('.players-list');
    if (!list.childElementCount) {
      const toolbar = cartopolySocial.tools({ seated: view.you_seat !== null });
      panel.querySelector('.players-head').innerHTML = `<h2 id="players-title">Players <span>${players.length}</span></h2>${toolbar}<span>Cash</span><span>Net worth</span>`;
      list.innerHTML = players.map((player, index) => {
        const piece = token(player);
        const avatar = view.you_seat === index ? visuals.locateButton(player) : view.you_seat !== null
          ? `<button type="button" class="social-avatar" data-social-target="${index}" aria-haspopup="dialog" aria-controls="social-popover" aria-expanded="false">${piece}</button>`
          : piece;
        return `<li class="player" data-social-player="${index}" data-pawn="${player.id}" style="${visuals.pawnStyle(player)}">${avatar}
          <span class="player-name">${nameSlot(index)}<small></small><span class="turn-tag" hidden></span>
            <span class="player-location" hidden></span></span>
          <span class="amount cash"><span class="amount-label">Cash</span><span class="cash-value"></span></span>
          <span class="amount worth"><span class="amount-label">Net worth</span><span class="worth-value"></span></span></li>`;
      }).join('');
    }
    const order = players.map((_, offset) => (state.current_seat + offset) % players.length);
    const eliminated = (index) => players[index].bankrupt || playerOut && index === view.you_seat;
    const activeOrder = order.filter(index => !eliminated(index));
    const next = activeOrder.find(index => index !== state.current_seat);
    const rows = new Map(Array.from(list.children, row => [Number(row.dataset.socialPlayer), row]));
    const displayOrder = state.phase === 'finished' ? players.map(({ index }) => index)
      : [...activeOrder, ...order.filter(eliminated)];
    for (const [position, index] of displayOrder.entries()) {
      const row = rows.get(index);
      const previous = list.children[position];
      if (row !== previous) {
        if (list.moveBefore) list.moveBefore(row, previous);
        else list.insertBefore(row, previous);
      }
    }
    fillNames(panel);
    for (const [index, row] of rows) {
      const seat = state.seats[index];
      const player = players[index];
      const isTurn = index === state.current_seat && state.phase !== 'finished' && !eliminated(index);
      const isYou = index === view.you_seat;
      row.classList.toggle('is-active', isTurn);
      row.classList.toggle('is-you', isYou);
      const tag = row.querySelector('.turn-tag');
      tag.hidden = !isTurn && (index !== next || state.phase === 'finished');
      tag.textContent = isTurn ? 'Turn' : 'Next';
      const location = row.querySelector('.player-location');
      location.textContent = isYou ? ownLocation() : '';
      location.hidden = !location.textContent;
      const locate = row.querySelector('.locate-avatar');
      if (locate) locate.disabled = eliminated(index);
      row.dataset.autopilot = String(seat.autopilot);
      row.dataset.connected = String(seat.connected);
      row.dataset.bankrupt = String(eliminated(index));
      const status = row.querySelector('.player-name small');
      status.textContent = seatStatus(seat, player);
      status.toggleAttribute('data-compact-hide', status.textContent === 'Bot' || status.textContent === 'You');
      row.querySelector('.cash-value').textContent = number(player.cash);
      row.querySelector('.worth-value').textContent = number(player.net_worth);
      const avatar = row.querySelector('.social-avatar');
      if (avatar) {
        avatar.disabled = !online;
        avatar.setAttribute('aria-label', `Throw at ${row.querySelector('[data-seat-name]').textContent}`);
      }
    }
  }

  function marketRate(market) {
    return market.denominator ? `${number(market.numerator / market.denominator)}×` : 'Standard';
  }

  function updateMarket() {
    const market = state.market;
    const banner = game.querySelector('.event-banner');
    banner.hidden = !market;
    game.classList.toggle('without-market', !market);
    if (!market) return;
    paint(banner, `<span class="event-icon">${mark('festival')}</span>
      <span class="event-copy"><span class="eyebrow">Round ${state.round} market event</span><strong>${html(titleCase(market.id))}</strong></span>
      <span class="event-rate"><strong>${marketRate(market)}</strong><span>${html(market.group || (market.effect === 'harvest' ? 'Harvest payout' : 'Rates'))}</span></span>`);
  }

  function mainAction() {
    if (playerOut) return '';
    if (state.phase === 'buy') return button('buy_sheet', 'View purchase', ownDecision() ? 'primary' : 'secondary');
    if (state.phase === 'auction') return button('auction_sheet', 'View auction', ownDecision() ? 'primary' : 'secondary', 'auction');
    if (state.phase === 'trade') return button('trade_sheet', 'View trade', ownDecision() ? 'primary' : 'secondary', 'trade');
    if (has('roll')) return button('roll', doublesNotice() ? 'Bonus roll' : 'Roll dice', 'primary roll', '', !online);
    if (has('end_turn')) return button('end_turn', 'End turn', 'primary turn-main', '', !online);
    if (state.phase === 'debt') return button('debt_sheet', 'View debt', ownDecision() ? 'primary' : 'secondary');
    return '';
  }

  function turnTitle() {
    const seat = state.decision_seat;
    if (seat === null) return 'Match complete';
    if (seat !== view.you_seat || playerOut) return names(seat);
    return ({ auction: 'Your bid', trade: 'Your response', debt: 'Your debt' })[state.phase] || 'Your turn';
  }

  function turnNote() {
    const seat = state.decision_seat;
    if (!online) return 'Reconnecting…';
    if (seat === null) return '';
    switch (state.phase) {
      case 'auction': return `Auction · ${spaces[state.auction.space].name}`;
      case 'trade': return 'Trade negotiation';
      case 'buy': return `Purchase · ${spaces[state.buy_space].name}`;
      case 'debt': return `Owes ${gold(state.debt.amount)}`;
      default:
        if (players[seat].compost !== null) return 'Roll doubles to leave the Compost';
        return history[0] || (state.phase === 'roll' ? 'Ready to roll' : 'Manage titles or end the turn');
    }
  }

  function recordDoubles(events) {
    for (const [index, event] of events.entries()) {
      if (event.type === 'turn_started') {
        bonusRolls = event.bonus ? (event.turn === bonusTurn + 1 ? bonusRolls + 1 : 1) : 0;
        bonusTurn = event.bonus ? event.turn : undefined;
        if (!event.bonus) doubles = undefined;
      } else if (event.type === 'rolled') {
        const entered = events[index + 1];
        // Only the third doubles sends the roller straight to the Compost before movement.
        doubles = event.dice[0] === event.dice[1] ? {
          seat: event.seat, count: bonusRolls + 1, third: entered?.type === 'compost_entered' && entered.seat === event.seat,
        } : undefined;
      }
    }
  }

  function doublesNotice() {
    if (!doubles || doubles.seat !== state.current_seat || state.phase === 'finished') return '';
    if (doubles.third) return state.phase === 'roll' ? '' : '<strong>Third doubles: off to the Compost</strong>';
    if (!state.extra_roll && !(state.phase === 'roll' && bonusTurn === state.turn)) return '';
    const max = board.economy.doubles_limit - 1;
    return `<strong>Doubles!<span class="doubles-detail"> Roll again</span></strong><span>${doubles.count} of ${max} bonus rolls</span>${
      doubles.count === max ? '<span class="doubles-warning">A third doubles<span class="doubles-detail"> sends you to the </span><span class="doubles-arrow" aria-hidden="true"></span>Compost.</span>' : ''}`;
  }

  function updateTurn() {
    const chair = players[state.decision_seat];
    const takingOver = !playerOut && state.phase !== 'finished' && state.seats[view.you_seat]?.autopilot;
    const hasPawn = !playerOut && players[view.you_seat]?.space != null;
    const canManage = legalActions().some((action) => assets.has(action.type));
    const controls = [
      hasPawn ? compactButton('locate', 'Where am I?', 'Locate', 'secondary', 'compass') : '',
      has('pay_compost') ? button('pay_compost', `Pay ${gold(board.economy.compost_fee)} to leave`, 'secondary', '', !online) : '',
      hasPawn && state.phase !== 'finished'
        ? compactButton('assets', 'Manage titles', 'Titles', canManage ? 'secondary' : 'secondary landscape-only', 'grid') : '',
      takingOver ? button('reclaim', 'Reclaim seat', 'primary', '', !online) : '',
      history.length ? button('history', 'Activity', 'secondary') : ''
    ].filter(Boolean);
    const dice = roll ? `<div class="dice" role="img" id="dice" aria-label="Dice: ${roll.dice.join(' and ')}${roll.speed === null ? '' : `; speed bonus ${roll.speed}`}">
      ${diceMarkup(roll.dice)}${roll.speed === null ? '' : `<span class="speed-bonus">+${roll.speed}</span>`}</div>`
      : `<div class="dice" role="img" id="dice" aria-label="No dice rolled yet">${diceMarkup([0, 0])}</div>`;
    const turn = game.querySelector('.turn-body');
    paint(turn, `<div class="turn-head">${chair ? token(chair) : ''}
      <div class="turn-identity"><div class="eyebrow">${state.phase === 'finished' ? 'Results' : 'Now playing'}</div><h2 id="turn-title"></h2>
        <span class="turn-location" hidden></span></div>
      <div class="turn-clock"${state.deadline_ms === null ? ' hidden' : ''}>${mark('clock')}<span id="turn-time" role="timer"></span></div>
      <button type="button" class="board-help" data-action="help" aria-label="How to play and title groups" aria-haspopup="dialog">?</button></div>
      <progress class="turn-timer" id="turn-progress" max="45" value="0" aria-label="Decision time remaining"${state.deadline_ms === null ? ' hidden' : ''}></progress>
      <div class="turn-actions${has('build') ? ' can-build' : ''}">${dice}${mainAction()}${has('build') ? button('build_mode', 'Build', 'build-trigger', '', !online) : ''}
        ${playerOut ? '' : view.you.trade_targets.length ? button('trade', 'Trade', 'secondary turn-trade', 'trade', !online)
          : view.you_seat !== null && state.phase !== 'finished' ? button('trade', 'Trade', 'secondary turn-trade landscape-only', 'trade', true) : ''}</div>
      <p class="turn-note" id="turn-note"></p><div class="doubles-notice turn-doubles" role="status"></div>
      ${controls.length ? `<div class="turn-extra">${controls.join('')}</div>` : ''}`);
    const heading = turn.querySelector('#turn-title');
    heading.textContent = turnTitle();
    heading.style.cssText = chair ? visuals.pawnStyle(chair) : '';
    const notice = doublesNotice();
    const note = turn.querySelector('#turn-note');
    note.textContent = turnNote();
    note.hidden = Boolean(notice);
    paint(turn.querySelector('.turn-doubles'), notice);
    paint(game.querySelector('.board-doubles'), !playerOut && doubles?.seat === view.you_seat ? notice : '');
    const location = turn.querySelector('.turn-location');
    location.textContent = ownLocation();
    location.hidden = !location.textContent;
  }

  function hidePieceCard() {
    clearTimeout(introTimer);
    const card = game?.querySelector('.piece-intro');
    if (card) {
      card.hidden = true;
      game.querySelector('.piece-intro-status').textContent = '';
    }
  }

  function showPieceCard() {
    const card = game.querySelector('.piece-intro');
    const player = players[view.you_seat];
    if (!card || player?.space == null) return;
    clearTimeout(introTimer);
    card.style.cssText = visuals.pawnStyle(player);
    card.innerHTML = `${visuals.pieceFace(player)}<span class="piece-intro-copy"><span>You are the</span>
      <strong><span>${player.colourName}</span> ${player.piece}</strong><small>Tap to dismiss</small></span>`;
    card.hidden = false;
    introTimer = setTimeout(hidePieceCard, 4000);
    game.querySelector('.piece-intro-status').textContent = `You are the ${player.colourName} ${player.piece}.`;
  }

  function showFirstHelp(starting) {
    if (helpSeen || view.you_seat === null || state.phase === 'finished') return false;
    helpSeen = true;
    try {
      if (localStorage.getItem(helpKey) === 'seen') return false;
      localStorage.setItem(helpKey, 'seen');
    } catch {
      // Keep the in-page reminder state when storage is unavailable.
    }
    introAfterHelp = starting;
    setSheet('help', undefined, game.querySelector('.board-help'));
    return true;
  }

  function updateClock() {
    if (!game?.isConnected || !state || playback) return;
    const seconds = state.deadline_ms === null ? 0 : Math.min(45, Math.max(0, Math.ceil((state.deadline_ms - Date.now()) / 1000)));
    const caption = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const clock = game.querySelector('#turn-time');
    if (clock.textContent !== caption) {
      clock.textContent = caption;
      game.querySelector('.turn-clock').classList.toggle('urgent', seconds <= 8);
      game.querySelector('#turn-progress').value = seconds;
    }
    if (!overlay.hidden) for (const timer of sheet.querySelectorAll('[data-deadline] strong')) {
      if (timer.textContent !== caption) timer.textContent = caption;
    }
  }

  function describeEvent(event) {
    const { type, seat, space, amount } = event;
    const player = names(seat);
    const tile = spaces[space]?.name;
    switch (type) {
      case 'rolled': return `${player} rolled ${event.total}.`;
      case 'moved': return `${player} moved to ${spaces[event.destination].name}.`;
      case 'compost_wait': return `${player} is still in the Compost (${event.attempts}/${board.economy.compost_attempts} attempts).`;
      case 'compost_entered': return `${player} was sent to ${tile}.`;
      case 'compost_left': return `${player} left the Compost.`;
      case 'harvest_collected': return `${player} collected ${gold(amount)} at Harvest.`;
      case 'purchase_offered': return `${player} can buy ${tile} for ${gold(event.price)}.`;
      case 'card_drawn': return `${player} drew ${deckTitles[deckKind(event.deck)]}. ${event.text}`;
      case 'card_paid': return `${player} collected ${gold(amount)} from a card.`;
      case 'payment': return `${player} paid ${gold(amount)} to ${event.creditor === null ? 'Tofi’s Bank' : names(event.creditor)} for ${reasons[event.reason] || 'a charge'}.`;
      case 'debt_opened': return `${player} owes ${gold(amount)} for ${reasons[event.reason] || 'a charge'}.`;
      case 'built': return `${player} built ${event.level === 5 ? 'a Spud Tower' : 'a Sprout'} at ${tile} for ${gold(amount)}.`;
      case 'building_sold': return `${player} sold a building level at ${tile} for ${gold(amount)}.`;
      case 'mortgaged': return `${player} mortgaged ${tile} for ${gold(amount)}.`;
      case 'unmortgaged': return `${player} lifted the mortgage on ${tile} for ${gold(amount)}.`;
      case 'purchased': return `${player} bought ${tile} for ${gold(amount)}${event.method === 'auction' ? ' at auction' : ''}.`;
      case 'auction_opened': return `${tile} is up for auction.`;
      case 'bid_placed': return `${player} bid ${gold(amount)} on ${tile}.`;
      case 'bid_passed': return `${player} passed on ${tile}.`;
      case 'auction_closed': return seat === null ? `${tile} went unsold.` : `${player} won ${tile} for ${gold(amount)}.`;
      case 'trade_proposed': return `${names(event.proposer)} offered ${names(event.target)} a trade.`;
      case 'trade_countered': return `${names(event.proposer)} countered ${names(event.target)}’s offer.`;
      case 'trade_accepted': return `${names(event.target)} accepted ${names(event.proposer)}’s trade.`;
      case 'trade_rejected': return `${names(event.target)} declined ${names(event.proposer)}’s trade.`;
      case 'trade_expired': return `The trade between ${names(event.proposer)} and ${names(event.target)} expired.`;
      case 'bankrupt': return `${player} went bankrupt.`;
      case 'resigned': return `${player} resigned.`;
      case 'market_opened': return event.text;
      case 'turn_started': return event.bonus ? `${player} earned another roll.` : '';
      case 'game_over': return 'The match is complete.';
      default: return '';
    }
  }

  function deckKind(deck) {
    return deck === deckIds.luck ? 'luck' : 'pick';
  }

  function absorb(events) {
    for (const event of events) {
      if (event.type === 'rolled') roll = event;
      if (event.type === 'card_drawn') cards[event.deck] = event;
      if (event.type === 'auction_opened') sale = null;
      if (event.type === 'bid_placed') sale = { high: event, previous: sale?.high };
      const message = describeEvent(event);
      if (message) history.unshift(message);
      if ((event.type === 'auction_closed' && event.seat !== null) || event.type === 'bankrupt') {
        cartopolySocial.receiveLine({ seat: null, system: true, name: 'Tofi',
          kind: event.type === 'bankrupt' ? 'bankruptcy' : 'auction', text: message });
      }
    }
    history = history.slice(0, 35);
  }

  function person(owner, fallback = 'Bank') {
    return owner === null ? fallback : token(players[owner]) + nameSlot(owner);
  }

  function visitors(index) {
    const present = players.filter((player) => player.space === index);
    return `<div class="visit-line"><h3>On this space</h3>${present.length ? `<ul>${present.map((player) =>
      `<li>${token(player)}${nameSlot(player.index)}</li>`).join('')}</ul>` : '<p>No players here</p>'}</div>`;
  }

  function nonPropertyNote(space) {
    const economy = board.economy;
    switch (space.rulesKind) {
      case 'harvest': return `The standard payout for reaching or passing Harvest is ${gold(economy.harvest_payout)}.`;
      case 'compost': return `Visiting is free. If you’re stuck, pay ${gold(economy.compost_fee)} before rolling or try to roll doubles.`;
      case 'thrown': return 'Go straight to the Compost without collecting Harvest.';
      case 'picnic': return 'Take a break at Tofi’s Picnic.';
      case 'tax': {
        if (!space.rise_per_round) return `Pay ${gold(space.amount)}.`;
        return `Pay ${gold(space.amount)}. The levy rises by ${gold(space.rise_per_round)} each round after round ${space.rise_after_round}.`;
      }
      case 'card': return `Landing here draws a ${deckTitles[space.kind]} card.`;
      default: return '';
    }
  }

  function renderProperty(index) {
    const space = spaces[index];
    const district = area(space);
    const actions = legalActions().filter((action) => assets.has(action.type) && action.space === index);
    const ownTitle = view.you_seat !== null && space.owner === view.you_seat && space.build_cost;
    const canBuild = ownTitle && Boolean(buildingAction(space, 'build'));
    const canSell = ownTitle && Boolean(buildingAction(space, 'sell'));
    const buildingControls = ownTitle ? `<div class="deed-building-controls">
      ${button('build_confirm', `Build (${gold(space.build_cost)})`, 'build-trigger', '', !online || !canBuild)}
      ${button('sell_building_confirm', 'Sell building', 'secondary', '', !online || !canSell)}
      ${canBuild ? '' : `<p>${html(buildingBlocker(space))}</p>`}
    </div>` : '';
    const improvement = space.tower ? `${mark('tower')} Spud Tower` : space.sprouts ?
      `${mark('sprout').repeat(space.sprouts)} ${space.sprouts} ${space.sprouts === 1 ? 'Sprout' : 'Sprouts'}` : 'Unbuilt';
    const utility = space.rulesKind === 'utility';
    const rentNow = space.rentNow == null ? '' : readout('Rent now',
      utility ? `${number(space.rentNow)}× dice` : gold(space.rentNow));
    const mortgage = space.mortgaged ? `<p class="detail-note warn">${mark('lock')}<span><strong>Mortgaged</strong> · Rent is paused. Lift for ${gold(space.mortgage)} plus ${board.economy.mortgage_interest_percent}% interest, rounded up.</span></p>` : '';
    const market = state.market?.group === space.rulesGroup && state.market ?
      `<p class="detail-note event">${mark('festival')} <span>${html(state.market.text)}</span></p>` : '';
    const group = space.rulesGroup || district.name;
    const role = visuals.spaceRole(space) || group;
    const details = space.price ? `<div class="deed-band" style="--area:${visuals.spaceColor(space)}"><span>${html(group)}</span></div>
      <div class="sheet-owner"><span>Owner</span><strong>${person(space.owner)}</strong></div>
      <div class="readouts property-values">${readout('List price', gold(space.price))}
        ${readout('Build cost', space.build_cost ? gold(space.build_cost) + ' per level' : 'No buildings')}
        ${readout('Mortgage value', gold(space.mortgage))}${rentNow}</div>
      ${buildingControls}${renderRentTable(space)}${space.rulesKind === 'property' ? `<div class="improvement">${improvement}</div>` : ''}${mortgage}${market}` :
      `<p class="space-note">${html(nonPropertyNote(space))}</p>`;
    const assetControls = actions.map(assetForm).join('');
    let related = '';
    if (state.buy_space === index) related = button('buy_sheet', 'View purchase', 'primary');
    if (state.auction?.space === index) related = button('auction_sheet', 'View auction', 'primary', 'auction');
    if (space.rulesKind === 'card') related = button(space.kind, 'View latest card', 'primary');
    return sheetHead(html(space.name), html(role), lot(space), district.color) +
      `<div class="sheet-body">${details}${visitors(index)}${assetControls}</div>` + sheetFoot(button('close', 'Back to board'), related);
  }

  function renderRentTable(space) {
    const property = space.rulesKind === 'property';
    const utility = space.rulesKind === 'utility';
    const label = (index) => property
      ? ['Empty lot', '1 Sprout', '2 Sprouts', '3 Sprouts', '4 Sprouts', 'Spud Tower'][index]
      : `${index + 1} clear ${utility ? (index ? 'utilities' : 'utility') : (index ? 'stations' : 'station')}`;
    const fullClearGroup = property && space.owner !== null &&
      propertyGroups.get(space.rulesGroup).every((title) => title.owner === space.owner && !title.mortgaged);
    const rows = space.rents.map((rent, index) => [label(index), utility ? `${number(rent)}× dice` : gold(rent),
      property && space.owner !== null && index === space.level && (index > 0 || !fullClearGroup)]);
    if (property) rows.splice(1, 0, ['Empty lot, full clear group',
      gold(space.rents[0] * board.economy.bare_group_rent_multiplier), fullClearGroup && space.level === 0]);
    return `<table class="deed-rents"><caption>Rent schedule</caption><tbody>${rows.map(([name, amount, current]) =>
      `<tr${current ? ' aria-current="true"' : ''}><th scope="row">${name}</th><td>${amount}</td></tr>`).join('')}</tbody></table>`;
  }

  function renderBuildingConfirm(index, type) {
    const space = spaces[index];
    const building = type === 'build';
    const verb = building ? 'Build' : 'Sell building';
    const cost = gold(building ? space.build_cost : Math.floor(space.build_cost / 2));
    const action = buildingAction(space, type);
    return sheetHead(verb, html(space.name), lot(space), area(space).color) +
      `<div class="sheet-body"><p>${action
        ? building ? `Add one building level for ${cost}?` : `Sell one building level for ${cost}?`
        : 'This action is no longer available.'}</p></div>` +
      sheetFoot(button('close', 'Cancel'), button('confirm_building', `Confirm ${verb.toLowerCase()}`, 'primary', '', !action || !online));
  }

  function renderHelp() {
    return sheetHead('How to play', 'Cartopoly', icon('grid'), 'var(--lemon)') +
      `<div class="sheet-body">
        <ol class="help-steps">
          <li><strong>Roll and move</strong><p>Roll two dice and move clockwise by the total. Reach or pass Harvest to collect ${gold(board.economy.harvest_payout)} at the standard rate.</p><p>Outside the Compost, doubles can grant up to two bonus rolls in a turn. A third doubles sends you straight to the Compost.</p></li>
          <li><strong>Buy, collect rent and build</strong><p>Buy an available title when you land on it, or decline to send it to auction. Pay rent if another player owns the title and it’s clear.</p><p>Own a whole colour group to build. Tap Build.</p></li>
          <li><strong>Win the match</strong><p>The last player standing wins. At the round limit, remaining players compare cash, title values after mortgage costs, and building resale value. The highest net worth wins. Tied leaders share the win.</p></li>
        </ol>
        <h3 class="help-groups-title">Title groups</h3>${visuals.groupKey(spaces)}
      </div>` + sheetFoot(button('close', 'Back to board', 'primary'));
  }

  function assetForm(action) {
    if (action.space !== undefined) {
      const space = spaces[action.space];
      const mortgage = action.type === 'mortgage';
      return `<form class="asset-action" data-asset="${action.type}" data-ref="${action.space}">
        <div><strong>${html(space.name)}</strong><small>${mortgage ? `Mortgage value ${gold(space.mortgage)}` : `${gold(space.mortgage)} plus interest`}</small></div>
        <button class="button secondary" type="submit"${online ? '' : ' disabled'}>${mortgage ? 'Mortgage' : 'Lift mortgage'}</button></form>`;
    }
    const members = spaces.filter((space) => space.rulesGroup === action.group);
    const build = action.type === 'build';
    const max = members.reduce((sum, space) => sum + (build ? space.rents.length - 1 - space.level : space.level), 0);
    return `<form class="asset-action" data-asset="${action.type}" data-ref="${members[0].index}">
      <div><strong>${html(action.group)}</strong><small>${build ? `${gold(members[0].build_cost)} per level` : 'Half build cost per level, rounded down'}</small></div>
      <label class="trade-cash"><span>Levels</span><input type="number" name="count" required min="1" max="${max}" value="1"></label>
      <button class="button secondary" type="submit"${online ? '' : ' disabled'}>${build ? 'Build' : 'Sell'}</button></form>`;
  }

  function renderAssets(debt = false) {
    const actions = legalActions().filter((action) => assets.has(action.type));
    const due = state.debt;
    const dueMessage = debt && due ? `<div class="readouts">${readout('Amount due', gold(due.amount))}</div>
      <div class="sheet-owner"><span>Pay to</span><strong>${person(due.creditor, 'Tofi’s Bank')}</strong></div>
      <p class="detail-note warn">${mark('coin')} ${ownDecision() ? 'Mortgage titles or sell improvements to raise cash. Payment is automatic once you have enough.' : 'The player can raise cash by mortgaging titles or selling improvements.'}</p>` : '';
    return sheetHead(debt ? 'Outstanding debt' : 'Manage titles', debt ? 'Raise cash' : 'Property assets', icon(debt ? 'coin' : 'grid'), '#ffd084') +
      `<div class="sheet-body">${dueMessage}${actions.map(assetForm).join('')}${!actions.length && !debt ? '<p>No title actions are available right now.</p>' : ''}</div>` +
      sheetFoot(button('close', 'Back to board'), debt && has('declare_bankruptcy') ?
        button('bankruptcy_confirm', 'Declare bankruptcy', 'primary', '', !online) : '');
  }

  function renderBankruptcy() {
    const consequence = state.debt.creditor === null
      ? 'The bank takes your assets and auctions recovered titles if the match continues.'
      : 'Your remaining assets go to the player you owe.';
    return sheetHead('Declare bankruptcy?', 'Outstanding debt', icon('coin'), '#ffd084') +
      `<div class="sheet-body"><p>Declaring bankruptcy removes your seat from play. ${consequence}</p></div>` +
      sheetFoot(button('debt_sheet', 'Back'), button('declare_bankruptcy', 'Declare bankruptcy', 'primary', '', !online));
  }

  function renderBuy() {
    const space = spaces[state.buy_space];
    return sheetHead(html(space.name), 'Available title', lot(space), area(space).color) +
      `<div class="sheet-body"><div class="readouts">${readout('List price', gold(space.price))}
        ${readout('Buyer’s cash', gold(players[state.decision_seat].cash))}</div>
        <div class="sheet-owner"><span>Offer to</span><strong>${person(state.decision_seat)}</strong></div>
        <p class="detail-note">${mark('auction')} Declining opens an auction for every active player.</p></div>` +
      sheetFoot(button('close', 'Back to board'), has('decline') ? button('decline', 'Decline and auction', 'secondary', 'auction', !online) : '',
        has('buy') ? button('buy', 'Buy title', 'primary', '', !online) : '');
  }

  function renderAuction() {
    const auction = state.auction;
    const space = spaces[auction.space];
    const canBid = has('bid');
    const previous = sale?.previous;
    const cash = players[state.decision_seat].cash;
    const entry = bidEntry ?? auction.minimum_bid;
    return sheetHead(html(space.name), 'Property auction', lot(space), area(space).color) +
      `<form id="bid-form" class="trade-form"><div class="sheet-body">
        <div class="readouts auction-values">${readout('Current bid', auction.high_seat === null ? '—' : gold(auction.high_bid))}
          <div class="readout" data-deadline><span>Bid closes in</span><strong>—</strong></div></div>
        <div class="sheet-owner"><span>Highest bidder</span><strong>${person(auction.high_seat, 'No bids yet')}</strong></div>
        ${previous ? `<div class="bid-ladder"><span>Previous bid</span><strong>${gold(previous.amount)} · ${nameSlot(previous.seat)}</strong></div>` : ''}
        <div class="sheet-owner"><span>Waiting for</span><strong>${person(state.decision_seat)}</strong></div>
        ${canBid ? `<label class="trade-cash"><span>Bid · minimum ${gold(auction.minimum_bid)}</span><input type="number" name="amount" min="${auction.minimum_bid}" max="${cash}" step="1" required value="${html(entry)}"><span>G</span></label>` : ''}
        ${auction.passed.includes(view.you_seat) ? '<p class="detail-note">You passed. The other bidders can continue.</p>' : ''}</div>
        ${sheetFoot(button('close', 'Back to board'), has('pass_bid') ? button('pass_bid', 'Pass', 'secondary', '', !online) : '',
          canBid ? `<button class="button primary" type="submit"${online ? '' : ' disabled'}>${mark('auction')} Place bid</button>` : '')}</form>`;
  }

  function tradeTitle(space) {
    const lift = space.mortgage + Math.ceil(space.mortgage * board.economy.mortgage_interest_percent / 100);
    const improvements = space.tower ? '1 Spud Tower' : `${space.sprouts} ${space.sprouts === 1 ? 'Sprout' : 'Sprouts'}`;
    return `${lot(space)}<span class="trade-title"><strong>${html(space.name)}</strong>
      <small>${space.mortgaged ? `Mortgaged · Lift for ${gold(lift)}` : html(space.rulesGroup)}</small>
      ${space.level ? `<small>${improvements} · ${gold(space.level * space.build_cost)} build value</small>` : ''}</span>
      <strong class="trade-price">${gold(space.price)}</strong>`;
  }

  function tradeValue(bundle) {
    return (Math.max(0, Number(bundle.cash)) || 0) + bundle.properties.reduce((sum, index) => sum + spaces[index].price, 0);
  }

  function tradeComparison(give, get) {
    const difference = get - give;
    return `You give ${gold(give)} of value and get ${gold(get)} (${difference >= 0 ? '+' : '−'}${gold(Math.abs(difference))})`;
  }

  function tradeEditor(side, player, bundle, developed) {
    const give = side === 'give';
    const titles = spaces.filter((space) => space.owner === player.index);
    return `<fieldset class="trade-side"><legend>${give ? 'You offer' : 'You request'}</legend>
      <div class="trade-person">${token(player)}<strong>${nameSlot(player.index)}</strong></div>
      ${titles.map((space) => {
        const blocked = developed.has(space.rulesGroup);
        return `<label class="trade-lot">${tradeTitle(space)}
          <input type="checkbox" name="${side}Property" value="${space.index}" aria-label="${html(space.name)}"${blocked ? ' disabled' : bundle.properties.includes(space.index) ? ' checked' : ''}>
          ${blocked ? '<small class="trade-unavailable">Groups with buildings cannot be traded.</small>' : ''}</label>`;
      }).join('')}
      <label class="trade-cash"><span>${mark('coin')} Cash</span><input type="number" min="0" max="${player.cash}" required name="${side}Cash" value="${html(bundle.cash)}"><span>G</span></label>
      <strong class="trade-value" data-value-side="${side}">Value ${gold(tradeValue(bundle))}</strong></fieldset>`;
  }

  function tradeBundle(label, seat, bundle) {
    return `<section class="trade-side"><div class="trade-person">${token(players[seat])}<strong>${nameSlot(seat)}</strong>${badge(label)}</div>
      ${bundle.properties.map((index) => `<div class="trade-lot">${tradeTitle(spaces[index])}</div>`).join('')}
      ${bundle.cash ? `<div class="trade-cash">${mark('coin')} ${gold(bundle.cash)}</div>` : ''}
      <strong class="trade-value">Value ${gold(tradeValue(bundle))}</strong></section>`;
  }

  function renderTradeEditor() {
    const { target, counter, offer, request } = draft;
    const developed = new Set(spaces.filter((space) => space.level > 0).map((space) => space.rulesGroup));
    const targetPicker = counter ? '<p class="trade-target" data-deadline>Offer expires in <strong>—</strong></p>' : `<label class="trade-target select-setting">Trade with
      <select name="target">${view.you.trade_targets.map((seat) => `<option value="${seat}" data-seat-name="${seat}"${seat === target ? ' selected' : ''}></option>`).join('')}</select></label>`;
    return sheetHead(counter ? 'Counter a trade' : 'Propose a trade', 'Exchange titles and cash', icon('trade'), '#b7a0ff') +
      `<form id="trade-form" class="trade-form">${targetPicker}<div class="sheet-body trade-body">
      ${tradeEditor('give', players[view.you_seat], offer, developed)}${tradeEditor('get', players[target], request, developed)}
      <p class="trade-comparison">${tradeComparison(tradeValue(offer), tradeValue(request))}</p></div>
      <p class="form-note" id="trade-note" role="status"></p>
      ${sheetFoot(button(counter ? 'trade_sheet' : 'close', 'Cancel'), `<button class="button primary" type="submit"${online ? '' : ' disabled'}>${counter ? 'Send counter' : 'Send offer'}</button>`)}</form>`;
  }

  function renderTrade() {
    const trade = state.trade;
    const offer = tradeValue(trade.offer);
    const request = tradeValue(trade.request);
    const comparison = view.you_seat === trade.proposer ? tradeComparison(offer, request)
      : view.you_seat === trade.target ? tradeComparison(request, offer) : '';
    return sheetHead('Trade offer', 'Trade negotiation', icon('trade'), '#b7a0ff') +
      `<div class="sheet-body trade-body">${tradeBundle('Offers', trade.proposer, trade.offer)}${tradeBundle('In exchange', trade.target, trade.request)}
      ${comparison ? `<p class="trade-comparison">${comparison}</p>` : ''}
      <div class="readout trade-deadline" data-deadline><span>Offer expires in</span><strong>—</strong></div></div>` +
      sheetFoot(button('close', 'Back to board'), has('reject_trade') ? button('reject_trade', 'Decline', 'secondary', '', !online) : '',
        view.you.can_counter_trade ? button('counter_trade', 'Counter', 'secondary', '', !online) : '',
        has('accept_trade') ? button('accept_trade', 'Accept', 'primary', '', !online) : '');
  }

  function renderMarket() {
    const market = state.market;
    const summary = market.group ? `Rent on ${market.group}` : market.effect === 'harvest' ? 'Harvest payout' : 'Standard rates';
    return sheetHead(html(titleCase(market.id)), `Round ${state.round} market event`, icon('festival'), '#ffab93') +
      `<div class="sheet-body"><div class="market-effect"><strong>${marketRate(market)}</strong><div><h3>${html(summary)}</h3>
        <p>${html(market.text)}</p></div></div>${market.group ? `<ul class="market-lots">${spaces.filter((space) => space.rulesGroup === market.group).map((space) =>
        `<li>${lot(space)}<strong>${html(space.name)}</strong></li>`).join('')}</ul>` : ''}</div>` + sheetFoot(button('close', 'Back to board', 'primary'));
  }

  function renderCard(kind) {
    const card = cards[deckIds[kind]];
    const art = kind === 'luck' ? mark('airship') : `<img src="${visuals.tofi}" alt="Tofi" width="512" height="512">`;
    return sheetHead(deckTitles[kind], 'Card draw', icon(kind), visuals.spaceKinds[kind].color) +
      `<div class="sheet-body reveal-body"><div class="reveal-art ${kind}">${art}</div>
        <h3>${card ? html(titleCase(card.card)) : 'No card revealed yet'}</h3>
        ${card ? `<p>${nameSlot(card.seat)}</p><p>${html(card.text)}</p>` : '<p>Cards are revealed when a player lands on this deck.</p>'}</div>` +
      sheetFoot(button('close', 'Back to board', 'primary'));
  }

  function renderHistory() {
    return sheetHead('Table activity', 'Game updates', icon('clock'), '#b7a0ff') +
      `<div class="sheet-body"><ol class="table-activity">${history.map((event, index) => `<li data-event-index="${index}"></li>`).join('')}</ol></div>` +
      sheetFoot(button('close', 'Back to board', 'primary'));
  }

  function drawSheet() {
    if (!active) return;
    const { type, index } = active;
    const renderers = {
      property: () => renderProperty(index), buy: renderBuy, auction: renderAuction, trade: renderTrade,
      'build-confirm': () => renderBuildingConfirm(index, 'build'),
      'sell-building-confirm': () => renderBuildingConfirm(index, 'sell'),
      'trade-editor': renderTradeEditor, assets: renderAssets, debt: () => renderAssets(true),
      bankruptcy: renderBankruptcy, market: renderMarket, luck: () => renderCard('luck'),
      pick: () => renderCard('pick'), history: renderHistory, help: renderHelp
    };
    overlay.dataset.view = type === 'trade-editor' ? 'trade' : type === 'property' && spaces[index].mortgaged ? 'mortgage' : type;
    paint(sheet, renderers[type]());
    sheet.querySelectorAll('form').forEach(form => { form.inert = playback; });
    fillNames(sheet);
    for (const [index, line] of [...sheet.querySelectorAll('[data-event-index]')].entries()) line.textContent = history[index];
    updateClock();
  }

  function setSheet(type, index, opener) {
    if (!active) focusReturn = opener || document.activeElement;
    cartopolySocial.dismiss({ keepDock: true });
    active = { type, index };
    overlay.hidden = false;
    main.inert = true;
    siteBar.inert = true;
    sheet.setAttribute('aria-modal', 'true');
    drawSheet();
    sheet.focus({ preventScroll: true });
    updateBoard();
  }

  function closeSheet(restore = true) {
    if (!active) return;
    active = null;
    overlay.hidden = true;
    main.inert = false;
    siteBar.inert = false;
    sheet.removeAttribute('aria-modal');
    if (restore) {
      const replacement = focusReturn?.matches('.square') ? game?.querySelector(`.square[data-space="${focusReturn.dataset.space}"]`)
        : focusReturn?.matches('.board-spotlight') ? game?.querySelector('.board-spotlight') : null;
      const focus = focusReturn?.isConnected && focusReturn.getClientRects().length && !focusReturn.disabled
        ? focusReturn : replacement || game?.querySelector('.board-help');
      focus?.focus({ preventScroll: true });
    }
    focusReturn = null;
    game?.querySelector('.square.selected')?.classList.remove('selected');
    if (game?.isConnected) updateBoardFocus();
    if (introAfterHelp) {
      introAfterHelp = false;
      if (restore) {
        showPieceCard();
        if (view.you_seat === state.current_seat) pieces.cueTurn();
      }
    }
  }

  function emptyBundle() {
    return { cash: 0, properties: [] };
  }

  function openTrade(counter, opener) {
    if (counter) {
      const { proposer, request, offer } = state.trade;
      if (draft?.key !== decisionKey) draft = { key: decisionKey, target: proposer, counter, offer: { ...request }, request: { ...offer } };
    } else if (!draft || draft.key !== `propose:${state.turn}`) {
      draft = { key: `propose:${state.turn}`, target: view.you.trade_targets[0], counter, offer: emptyBundle(), request: emptyBundle() };
    }
    setSheet('trade-editor', undefined, opener);
  }

  function readDraft(form) {
    const data = new FormData(form);
    for (const [key, side] of [['offer', 'give'], ['request', 'get']]) {
      draft[key] = { cash: data.get(`${side}Cash`), properties: data.getAll(`${side}Property`).map(Number) };
    }
  }

  function refreshDecision(events) {
    if (playerOut) return;
    const previous = decisionKey;
    decisionKey = ({ buy: `buy:${state.turn}:${state.buy_space}`, auction: `auction:${state.auction?.space}:${state.decision_seat}`,
      trade: `trade:${view.seq}`, debt: `debt:${state.turn}` })[state.phase];
    if (state.phase === 'auction' && previous !== decisionKey) bidEntry = undefined;
    const phaseSheets = { buy: 'buy', auction: 'auction', trade: 'trade', debt: 'debt', bankruptcy: 'debt' };
    const mode = phaseSheets[active?.type];
    if (mode && state.phase !== mode) closeSheet();
    if (active?.type === 'trade-editor' && (!draft || (draft.counter ? !view.you.can_counter_trade || draft.key !== decisionKey : !view.you.trade_targets.includes(draft.target)))) {
      draft = undefined;
      closeSheet();
    }
    if (active?.type === 'market' && !state.market) closeSheet();
    if (ownDecision() && decisionKey && previous !== decisionKey) {
      if (!active || phaseSheets[active.type]) setSheet(state.phase);
    } else if (!active && view.you_seat !== null) {
      const card = events.findLast((event) => event.type === 'card_drawn' && event.seat === view.you_seat);
      if (card) setSheet(deckKind(card.deck));
    }
  }

  function setPlaying(value) {
    if (playback === value) return;
    playback = value;
    if (!game?.isConnected) return;
    game.toggleAttribute('data-playing', value);
    updateTurn();
    if (buildMode || groupNotices.length) updateBoard();
    drawSheet();
    updateClock();
  }

  function showNotice(text, duration = movementTiming.notice) {
    const notice = game.querySelector('.move-notice');
    clearTimeout(noticeTimer);
    notice.textContent = text;
    notice.hidden = false;
    noticeTimer = setTimeout(() => { notice.hidden = true; }, movementMs(duration));
  }

  function showHarvest({ seat, amount }, cash, automatic) {
    const tile = game.querySelector('.square[data-harvest]');
    tile.querySelector('.harvest-gain')?.remove();
    const gain = document.createElement('span');
    gain.className = 'harvest-gain';
    gain.setAttribute('aria-hidden', 'true');
    gain.textContent = `+${gold(amount)}`;
    tile.append(gain);
    setTimeout(() => gain.remove(), movementMs(movementTiming.payout));

    const balance = game.querySelector(`.player[data-social-player="${seat}"] .cash-value`);
    balance.textContent = number(cash);
    balance.getAnimations().filter(({ id }) => id === 'harvest-cash').forEach(animation => animation.cancel());
    balance.animate([
      { color: '#b7ffcf', backgroundColor: '#23583a', offset: 0 },
      { color: '#b7ffcf', backgroundColor: '#23583a', offset: .45 },
      { color: getComputedStyle(balance).color, backgroundColor: 'transparent', offset: 1 },
    ], { id: 'harvest-cash', duration: movementMs(movementTiming.payout) });
    const level = automatic ? 'bot' : seat === view.you_seat ? 'self' : 'other';
    cartopolySfx.play('harvest', { level });
    document.getElementById('announcement').textContent = describeEvent({ type: 'harvest_collected', seat, amount });
  }

  async function playRoll(event, signal) {
    const dice = game.querySelector('#dice');
    if (!motion.matches) {
      previousMarkup.delete(dice.closest('.turn-body'));
      dice.setAttribute('aria-label', 'Rolling dice');
      dice.querySelector('.speed-bonus')?.remove();
      dice.style.setProperty('--dice-tumble-cycle', `${movementMs(movementTiming.diceCycle)}ms`);
      const finish = performance.now() + movementMs(movementTiming.dice);
      dice.dataset.tumbling = '';
      while (!signal.aborted && !motion.matches && performance.now() < finish) {
        visuals.setDiceFaces(dice, event.dice.map(() => 1 + Math.floor(Math.random() * 6)));
        const remaining = (finish - performance.now()) / movementMs(1);
        await movementWait(Math.min(movementTiming.diceFace, remaining), signal);
      }
      delete dice.dataset.tumbling;
    }
    if (signal.aborted) return;
    roll = event;
    updateTurn();
    if (!motion.matches) await movementWait(movementTiming.dicePause, signal);
  }

  async function play(events, automatic, signal, cue) {
    let direction = 1;
    const cash = players.map(player => player.cash);
    let shownPayout;
    for (const [index, event] of events.entries()) {
      if (signal.aborted) return;
      const next = events[index + 1];
      if (event.type === 'rolled') {
        cue(event, 'roll');
        await playRoll(event, signal);
      } else if (event.type === 'card_drawn') {
        cue(event, 'card');
        direction = event.card === 'wrong_row' ? -1 : 1;
        const continues = next && visuals.moving(next);
        showNotice(`${deckTitles[deckKind(event.deck)]} · ${event.text}`, continues ? movementTiming.card : movementTiming.notice);
        if (continues && !motion.matches) await movementWait(movementTiming.card, signal);
      } else if (visuals.moving(event)) {
        const payout = event.type === 'moved' && next?.type === 'harvest_collected' && next.seat === event.seat ? next : null;
        await pieces.travel(event, direction, signal, (space, step) => {
          const level = automatic ? 'bot' : event.seat === view.you_seat ? 'self' : 'other';
          cartopolySfx.play('step', { level, step });
          if (payout && spaces[space].rulesKind === 'harvest' && shownPayout !== payout) {
            showHarvest(payout, cash[event.seat] + payout.amount, automatic);
            shownPayout = payout;
            return movementWait(movementTiming.harvestPause, signal);
          }
        });
        direction = 1;
      } else if (event.type === 'harvest_collected') {
        cash[event.seat] += event.amount;
        // Reduced motion and instantaneous moves still display the payment on the tile.
        if (shownPayout !== event) showHarvest(event, cash[event.seat], automatic);
      } else if (event.type === 'payment') {
        cash[event.seat] -= event.amount;
        if (event.creditor !== null) cash[event.creditor] += event.amount;
      } else if (event.type === 'card_paid') {
        cash[event.seat] += event.amount;
      }
    }
  }

  function render(message, publicBoard, events = [], starting = false, caughtUp = false, out = false) {
    if (view && view.match_id !== message.match_id) reset();
    playerOut = out;
    const previousSeat = view?.you_seat;
    board = publicBoard;
    view = message;
    state = view.state;
    const economy = board.economy;
    const market = state.market;
    const harvest = market?.effect === 'harvest'
      ? Math.floor(economy.harvest_payout * market.numerator / market.denominator)
      : economy.harvest_payout;
    spaces = board.spaces.map((space, index) => {
      const style = visuals.spaceStylesFor(publicBoard.id)[index];
      const asset = state.properties[index];
      let amount = space.amount;
      if (space.rise_after_round !== undefined) {
        amount += Math.max(0, state.round - space.rise_after_round) * space.rise_per_round;
      } else if (space.kind === 'harvest') {
        amount = harvest;
      } else if (space.kind === 'compost') {
        amount = economy.compost_fee;
      }
      return { ...space, ...style, amount, group: style.group, index, rulesKind: space.kind, rulesGroup: space.group,
        owner: asset?.owner ?? null, mortgaged: asset?.mortgaged ?? false, level: asset?.level ?? 0, rentNow: asset?.rent_now,
        sprouts: asset?.level < 5 ? asset.level : 0, tower: asset?.level === 5 };
    });
    players = state.players.map((player, index) => ({ ...visuals.pawn(state.seats[index].pawn),
      ...player, index, name: names(index), space: player.bankrupt ? null : player.position }));
    updatePropertyGroups(previousSeat, starting);
    if (message.type === 'match_start') {
      history = [...message.activity_history].reverse().map(describeEvent);
      cards = { ...message.latest_cards };
      roll = message.activity_history.findLast((event) => event.type === 'rolled');
      [bonusRolls, bonusTurn, doubles] = [0, undefined, undefined];
      recordDoubles(message.activity_history);
      if (bonusTurn !== state.turn) bonusRolls = 0;
      if (doubles && state.extra_roll) doubles.count = bonusRolls + 1;
    }
    absorb(events);
    recordDoubles(events);
    if (!game?.isConnected) {
      pieces?.dispose();
      scene.innerHTML = `<div class="game">${visuals.stage(spaces, players)}
        <button type="button" class="event-banner" data-action="market" aria-haspopup="dialog"></button>
        <section class="panel turn" aria-labelledby="turn-title"><div class="turn-body"></div><p class="move-notice" role="status" hidden></p></section>
        <aside class="game-sidebar" aria-label="Table players and chat">
          <div class="game-sidebar-tabs" role="tablist" aria-label="Table sidebar" hidden>
            <button class="button" id="players-tab" type="button" role="tab" aria-controls="table-players" aria-selected="true">Players</button>
            <button class="button" id="chat-tab" type="button" role="tab" aria-controls="table-chat" aria-selected="false" tabindex="-1">Chat <span class="social-unread" hidden></span></button>
          </div>
          <section class="panel players" id="table-players" aria-labelledby="players-title"><div class="players-head"></div><ul class="players-list"></ul></section>
        </aside>
        <button type="button" class="piece-intro" data-action="dismiss_piece_intro" hidden></button>
        <p class="piece-intro-status sr-only" role="status"></p></div>`;
      game = scene.firstElementChild;
      pieces = visuals.boardPieces(game.querySelector('#table-board'));
      squareKeys = [];
      for (const [kind, name] of Object.entries(deckTitles)) {
        game.querySelector(`.deck-${kind}`).setAttribute('aria-label', `View latest ${name} card`);
      }
      updatePlayers();
      cartopolySocial.mount(game.querySelector('.game-sidebar'));
    }
    game.dataset.phase = state.phase;
    game.dataset.seq = String(view.seq);
    game.toggleAttribute('data-playing', playback);
    game.toggleAttribute('data-player-out', playerOut);
    if (caughtUp) {
      clearTimeout(noticeTimer);
      game.querySelector('.move-notice').hidden = true;
    }
    updateMarket();
    updateBoard();
    pieces.update(spaces, players, view.you_seat, state.phase === 'finished' ? null : state.current_seat);
    updatePlayers();
    updateTurn();
    if (playerOut) hidePieceCard();
    else if (view.you_seat !== null && !showFirstHelp(starting)) {
      if (starting) showPieceCard();
      if ((starting && view.you_seat === state.current_seat) ||
          !caughtUp && events.some(({ type, seat, bonus }) => type === 'turn_started' && seat === view.you_seat && !bonus)) pieces.cueTurn();
    }
    const payments = events.filter(({ type }) => type === 'payment');
    if (!caughtUp && payments.length) showNotice(payments.map(describeEvent).join(' '));
    refreshDecision(caughtUp ? [] : events);
    drawSheet();
    updateClock();
    cartopolySocial.refresh();
  }

  function setPlayerOut() {
    playerOut = true;
    if (!game?.isConnected) return;
    buildMode = undefined;
    groupNotices = [];
    draft = undefined;
    game.setAttribute('data-player-out', '');
    closeSheet(false);
    hidePieceCard();
    updateBoard();
    updatePlayers();
    updateTurn();
  }

  function setOnline(connected) {
    online = connected;
    if (!game?.isConnected || playback) return;
    updatePlayers();
    updateTurn();
    if (buildMode) updateBoard();
    drawSheet();
    updateClock();
  }

  function reset() {
    clearTimeout(noticeTimer);
    playback = false;
    hidePieceCard();
    closeSheet(false);
    pieces?.dispose();
    pieces = undefined;
    game = undefined;
    view = undefined;
    state = undefined;
    board = undefined;
    decisionKey = undefined;
    draft = undefined;
    bidEntry = undefined;
    sale = undefined;
    roll = undefined;
    [bonusRolls, bonusTurn, doubles] = [0, undefined, undefined];
    playerOut = false;
    cards = {};
    history = [];
    squareKeys = [];
    propertyGroups = new Map();
    groupNotices = [];
    buildMode = undefined;
  }

  document.addEventListener('click', (event) => {
    if (!game?.isConnected) return;
    if (!playerOut && !event.target.closest('button') && event.target.closest('.game .player.is-you[data-bankrupt="false"]')) {
      pieces.locate();
      showPieceCard();
      return;
    }
    const target = event.target.closest('button, .scrim');
    if (!target || target.disabled || (!game.contains(target) && !overlay.contains(target))) return;
    const { action, space, view: deck } = target.dataset;
    if (playerOut && action && !['inspect', 'close', 'market', 'history', 'luck', 'pick', 'help'].includes(action)) return;
    if (space !== undefined) {
      const index = Number(space);
      if (!buildMode) setSheet('property', index, target);
      else if (!playback) {
        buildMode.index = index;
        if (buildingAction(spaces[index], 'build') && online) setSheet('build-confirm', index, target);
        else updateBoardFocus();
      }
      return;
    }
    if (deck === 'luck' || deck === 'pick') { setSheet(deck, undefined, target); return; }
    switch (action) {
      case 'inspect': setSheet('property', Number(target.dataset.inspect), target); break;
      case 'build_mode': setBuildMode(legalActions().find((legal) => legal.type === 'build')?.group); break;
      case 'build_now': {
        const group = groupNotices.shift();
        setBuildMode(group);
        break;
      }
      case 'dismiss_group_notice':
        groupNotices.shift();
        updateBoardFocus();
        game.querySelector('.board-focus button')?.focus({ preventScroll: true });
        break;
      case 'exit_build': setBuildMode(); break;
      case 'build_confirm': setSheet('build-confirm', active.index); break;
      case 'sell_building_confirm': setSheet('sell-building-confirm', active.index); break;
      case 'confirm_building': {
        const type = active.type === 'build-confirm' ? 'build' : 'sell';
        const intent = buildingAction(spaces[active.index], type);
        if (intent && cartopolyClient.action(intent)) closeSheet();
        break;
      }
      case 'locate': pieces.locate(); showPieceCard(); break;
      case 'dismiss_piece_intro': hidePieceCard(); break;
      case 'close': closeSheet(); break;
      case 'trade': if (view.you.trade_targets.length) openTrade(false, target); break;
      case 'counter_trade': if (view.you.can_counter_trade) openTrade(true, target); break;
      case 'buy_sheet': if (state.phase === 'buy') setSheet('buy', undefined, target); break;
      case 'auction_sheet': if (state.phase === 'auction') setSheet('auction', undefined, target); break;
      case 'trade_sheet': if (state.phase === 'trade') setSheet('trade', undefined, target); break;
      case 'debt_sheet': if (state.phase === 'debt') setSheet('debt', undefined, target); break;
      case 'bankruptcy_confirm': if (has('declare_bankruptcy')) setSheet('bankruptcy', undefined, target); break;
      case 'reclaim': cartopolyClient.send({ type: 'reclaim' }); break;
      case 'assets': case 'market': case 'history': case 'luck': case 'pick': case 'help': setSheet(action, undefined, target); break;
      default: if (action && has(action)) cartopolyClient.action({ type: action });
    }
  });

  sheet.addEventListener('input', (event) => {
    if (event.target.form?.id === 'bid-form') bidEntry = event.target.value;
    const form = event.target.form;
    if (form?.id === 'trade-form' && draft) {
      readDraft(form);
      const give = tradeValue(draft.offer);
      const get = tradeValue(draft.request);
      form.querySelector('[data-value-side="give"]').textContent = `Value ${gold(give)}`;
      form.querySelector('[data-value-side="get"]').textContent = `Value ${gold(get)}`;
      form.querySelector('.trade-comparison').textContent = tradeComparison(give, get);
    }
  });
  sheet.addEventListener('change', (event) => {
    if (event.target.name !== 'target' || !draft) return;
    draft.target = Number(event.target.value);
    draft.request = emptyBundle();
    drawSheet();
  });

  sheet.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!online || !view || playback || playerOut) return;
    const form = event.target;
    if (form.id === 'bid-form' && has('bid')) {
      cartopolyClient.action({ type: 'bid', amount: Number(form.elements.amount.value) });
    } else if (form.id === 'trade-form' && draft) {
      readDraft(form);
      const { target, counter, offer, request } = draft;
      const bundles = { offer: { ...offer, cash: Number(offer.cash) }, request: { ...request, cash: Number(request.cash) } };
      if (Object.values(bundles).some((bundle) => !bundle.cash && !bundle.properties.length)) {
        form.querySelector('#trade-note').textContent = 'Each side must offer cash or at least one title.';
        return;
      }
      if (counter ? !view.you.can_counter_trade : !view.you.trade_targets.includes(target)) return;
      const intent = counter ? { type: 'counter_trade', ...bundles } : { type: 'propose_trade', target, ...bundles };
      cartopolyClient.action(intent);
    } else if (form.dataset.asset) {
      const space = spaces[Number(form.dataset.ref)];
      const type = form.dataset.asset;
      const action = legalActions().find((legal) => legal.type === type && (legal.space === space.index || legal.group === space.rulesGroup));
      if (action) cartopolyClient.action(form.elements.count ? { ...action, count: Number(form.elements.count.value) } : action);
    }
  });

  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') hidePieceCard();
    if (!game?.isConnected) return;
    if (!active) {
      if (event.key === 'Escape' && buildMode) setBuildMode();
      return;
    }
    if (event.key === 'Escape') { event.preventDefault(); closeSheet(); }
    if (event.key !== 'Tab') return;
    const controls = [...sheet.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled)')];
    const first = controls[0];
    const last = controls.at(-1);
    if (event.shiftKey && [first, sheet].includes(document.activeElement)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });

  window.setInterval(updateClock, 250);
  return { render, play, setPlaying, setPlayerOut, reset, setOnline, describeEvent,
    showHelp: (opener) => setSheet('help', undefined, opener),
    suspend: () => { hidePieceCard(); pieces?.dispose(); closeSheet(false); } };
})();

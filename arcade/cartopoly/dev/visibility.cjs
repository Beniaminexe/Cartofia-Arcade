const assert = require('node:assert/strict');

function inspectVisibility(seat, turn, positions, pawns, location, reduced) {
  const issues = [];
  const check = (success, detail) => { if (!success) issues.push(detail); };
  const visible = (node) => node?.getBoundingClientRect().width > 0;
  const own = document.querySelector('.board-piece.is-you');
  const current = document.querySelector('.board-piece.is-turn');
  const panel = document.querySelector('.player.is-you');
  const active = document.querySelector('.player.is-active');
  const space = document.querySelector('.square.is-your-space');
  const pieces = [...document.querySelectorAll('.board-piece')];
  const part = (piece, selector) => piece?.querySelector(selector);
  const seatOf = (piece) => piece?.dataset.socialPiece;
  check(pieces.length === positions.filter(position => position !== null).length, 'visible pieces match the server roster');
  if (seat === null) {
    check(!own && !panel && !space && !visible(document.querySelector('.turn-location')), 'spectator has no personal markers');
  } else {
    check(seatOf(own) === String(seat) && own.dataset.pawn === pawns[seat], 'own piece uses the chosen pawn');
    check(panel?.dataset.socialPlayer === String(seat) && panel.querySelector('.player-location').textContent === location,
      'own player panel shows the server location');
    check(document.querySelector('.turn-location').textContent === location &&
      visible(document.querySelector('.turn-location')), 'turn bar shows the server location');
    check(space?.dataset.space === String(positions[seat]) && getComputedStyle(space).boxShadow !== 'none' &&
      getComputedStyle(space).borderTopColor === 'rgb(255, 245, 218)', 'own location has a glowing border');
    const ring = part(own, '.pawn-ring');
    check(visible(ring) && getComputedStyle(ring).borderTopColor === getComputedStyle(own).color &&
      getComputedStyle(ring).animationName === (reduced ? 'none' : 'piece-ring-pulse'), 'player-colour ring respects motion preference');
    check(pieces.filter(piece => piece !== own && piece.dataset.pieceSpace === own.dataset.pieceSpace)
      .every(piece => piece.offsetWidth < own.offsetWidth), 'own piece is larger than the other pieces on its tile');
  }
  check(seatOf(current) === String(turn) && visible(part(current, '.pawn-turn')) &&
    getComputedStyle(part(current, '.pawn-turn')).rotate === '45deg', 'current piece uses a gold diamond');
  check(active?.dataset.socialPlayer === String(turn) && visible(active.querySelector('.turn-tag')) &&
    active.querySelector('.turn-tag').textContent === 'Turn', 'current player panel uses the Turn badge');
  for (const piece of pieces) {
    const playerSeat = Number(seatOf(piece));
    const position = positions[playerSeat];
    check(piece.dataset.pieceSpace === String(position), `piece ${seatOf(piece)} is on server space ${position}`);
    const tile = document.querySelector(`.square[data-space="${position}"]`);
    const bounds = piece.getBoundingClientRect();
    const tileBounds = tile.getBoundingClientRect();
    check(bounds.width >= 16 && bounds.height >= 16, 'pawn art keeps its minimum size');
    check(piece.closest('.square') === tile && bounds.left >= tileBounds.left - .1 && bounds.right <= tileBounds.right + .1 &&
      bounds.top >= tileBounds.top - .1 && bounds.bottom <= tileBounds.bottom + .1, 'the entire pawn is inside its tile');
    check(piece.dataset.pawn === pawns[playerSeat] && part(piece, '.pawn-art')?.naturalWidth > 0,
      'the correct pawn illustration loads for each seat');
    check(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.closest('.square') === tile,
      `tapping pawn ${seatOf(piece)} targets its tile`);
    if (own && own !== piece && own.dataset.pieceSpace === piece.dataset.pieceSpace) {
      check(Number(getComputedStyle(own).zIndex) > Number(getComputedStyle(piece).zIndex), 'own piece stacks above its neighbours');
    }
    check(visible(tile.querySelector('.square-name')) || tile.getAttribute('aria-label'),
      'occupied space keeps its tile name');
    const prices = [...tile.querySelectorAll('.portrait-price, .square-price')];
    check(!prices.length || prices.some(visible) || visible(tile.querySelector('.buildings, .square-lock')),
      'occupied space keeps its printed price, payout or property marker');
  }
  return issues;
}

async function assertVisibility(page, view, context, reduced = false) {
  const { you_seat: seat, state } = view;
  const positions = state.players.map(({ bankrupt, position }) => bankrupt ? null : position);
  const index = positions[seat];
  const location = index == null ? '' : `On: ${view.board.spaces[index].name}`;
  const pawns = state.seats.map(({ pawn }) => pawn);
  const args = [seat, state.current_seat, positions, pawns, location, reduced].map(value => JSON.stringify(value)).join(', ');
  const issues = await page.evaluate(`(${inspectVisibility})(${args})`);
  assert.deepEqual(issues, [], context);
}

function inspectOwnership(properties, pawns) {
  const issues = [];
  for (const [index, { owner, mortgaged }] of Object.entries(properties)) {
    const tile = document.querySelector(`.square[data-space="${index}"]`);
    const badge = tile.querySelector('.square-owner .pawn-mark path');
    if (owner === null) {
      if (tile.hasAttribute('data-owner') || badge) issues.push(`Unowned space ${index} has an owner badge`);
      continue;
    }
    const pawn = cartopolyVisuals.pawn(pawns[owner]);
    const style = getComputedStyle(tile);
    const frame = getComputedStyle(tile, '::after');
    const pawnColor = `rgb(${pawn.color.slice(1).match(/../g).map(hex => parseInt(hex, 16)).join(', ')})`;
    const framed = ['Top', 'Right', 'Bottom', 'Left'].every(side =>
      parseFloat(frame[`${side.toLowerCase()}`]) === 0 &&
      parseFloat(frame[`border${side}Width`]) >= 2 && frame[`border${side}Style`] === 'solid');
    if (tile.dataset.owner !== String(owner) || tile.dataset.ownerPawn !== pawn.id ||
        badge?.getAttribute('d') !== pawn.mark || !framed ||
        style.getPropertyValue('--player').trim() !== pawn.color ||
        ((frame.borderTopColor !== pawnColor) !== mortgaged) ||
        !style.backgroundImage.startsWith(mortgaged ? 'repeating-linear-gradient' : 'linear-gradient')) {
      issues.push(`Space ${index} does not show its owner's pawn, frame, or mortgage state`);
    }
    if (tile.matches('.district')) {
      const stripe = getComputedStyle(tile, '::before');
      if (parseFloat(stripe.top) <= parseFloat(frame.borderTopWidth) || stripe.backgroundColor === frame.borderTopColor) {
        issues.push(`Space ${index} does not show a separate district stripe inside the ownership frame`);
      }
    }
  }
  return issues;
}

async function assertOwnership(page, view, context) {
  const values = [view.state.properties, view.state.seats.map(({ pawn }) => pawn)].map(value => JSON.stringify(value));
  assert.deepEqual(await page.evaluate(`(${inspectOwnership})(${values.join(', ')})`), [], context);
}

module.exports = { assertVisibility, assertOwnership };

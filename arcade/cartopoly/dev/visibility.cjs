const assert = require('node:assert/strict');

function inspectVisibility(seat, turn, positions, pawns, names, location, reduced) {
  const issues = [];
  const check = (success, detail) => { if (!success) issues.push(detail); };
  const visible = (node) => node?.getBoundingClientRect().width > 0;
  const own = document.querySelector('.board-piece.is-you:not([hidden])');
  const current = document.querySelector('.board-piece.is-turn:not([hidden])');
  const panel = document.querySelector('.player.is-you');
  const active = document.querySelector('.player.is-active');
  const space = document.querySelector('.square.is-your-space');
  const pieces = [...document.querySelectorAll('.board-piece')];
  const part = (piece, selector) => piece?.querySelector(selector);
  const seatOf = (piece) => piece?.dataset.socialPiece;
  const area = (rect) => rect.width * rect.height;
  const intersection = (a, b) => {
    const left = Math.max(a.left, b.left);
    const right = Math.min(a.right, b.right);
    const top = Math.max(a.top, b.top);
    const bottom = Math.min(a.bottom, b.bottom);
    return { left, right, top, bottom, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
  };
  const inside = (a, b) => a.left >= b.left - .1 && a.right <= b.right + .1 &&
    a.top >= b.top - .1 && a.bottom <= b.bottom + .1;
  const coveredArea = (rect, blockers) => {
    const overlaps = blockers.map(blocker => intersection(rect, blocker)).filter(area);
    const edges = (start, end) => [...new Set(overlaps.flatMap(box => [box[start], box[end]]))].sort((a, b) => a - b);
    const x = edges('left', 'right');
    const y = edges('top', 'bottom');
    let covered = 0;
    for (let col = 1; col < x.length; col++) {
      for (let row = 1; row < y.length; row++) {
        if (overlaps.some(box => box.left <= x[col - 1] && box.right >= x[col] &&
          box.top <= y[row - 1] && box.bottom >= y[row])) covered += (x[col] - x[col - 1]) * (y[row] - y[row - 1]);
      }
    }
    return covered;
  };
  check(pieces.length === positions.filter(position => position !== null).length &&
    new Set(pieces.map(seatOf)).size === pieces.length, 'piece nodes match the server roster');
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
    if (own) {
      check(pieces.filter(piece => piece !== own && visible(piece) && piece.dataset.pieceSpace === own.dataset.pieceSpace)
        .every(piece => piece.offsetWidth < own.offsetWidth), 'own piece is larger than the other pieces on its tile');
    }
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
    check(piece.closest('.square') === tile, `piece ${playerSeat} belongs to space ${position}`);
    if (!visible(piece)) continue;
    const bounds = piece.getBoundingClientRect();
    const tileBounds = tile.getBoundingClientRect();
    check(bounds.width >= 16 && bounds.height >= 16, 'pawn art keeps its minimum size');
    check(inside(bounds, tileBounds) && inside(bounds, piece.parentElement.getBoundingClientRect()), 'the entire pawn is inside its tile and layer');
    check(piece.dataset.pawn === pawns[playerSeat] && part(piece, '.pawn-art')?.naturalWidth > 0,
      'the correct pawn illustration loads for each seat');
    check(document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2)?.closest('.square') === tile,
      `tapping pawn ${seatOf(piece)} targets its tile`);
    if (own && own !== piece && own.dataset.pieceSpace === piece.dataset.pieceSpace) {
      check(Number(getComputedStyle(own).zIndex) > Number(getComputedStyle(piece).zIndex), 'own piece stacks above its neighbours');
    }
    const name = tile.querySelector('.square-name');
    check(name.getBoundingClientRect().height + .1 >= parseFloat(getComputedStyle(name).lineHeight),
      `space ${position} keeps at least one readable line of its name`);
    check(area(intersection(bounds, tile.querySelector('.square-caption').getBoundingClientRect())) < .1,
      `pawn ${playerSeat} stays clear of the tile caption`);
    const prices = [...tile.querySelectorAll('.portrait-price, .square-price')];
    check(!prices.length || prices.some(visible) || visible(tile.querySelector('.buildings, .square-lock')),
      'occupied space keeps its printed price, payout or property marker');
  }
  for (const tile of document.querySelectorAll('.square')) {
    const index = Number(tile.dataset.space);
    const count = positions.filter(position => position === index).length;
    const drawn = [...tile.querySelectorAll('.board-piece')].filter(visible)
      .sort((a, b) => Number(getComputedStyle(b).zIndex) - Number(getComputedStyle(a).zIndex));
    const badge = tile.querySelector('.pawn-overflow');
    const hidden = badge && /^\+[1-6]$/.test(badge.textContent) ? Number(badge.textContent.slice(1)) : 0;
    check(drawn.length + hidden === count && tile.dataset.occupants === String(count), `space ${index} accounts for every occupant`);
    if (badge) {
      check(hidden && visible(badge) && inside(badge.getBoundingClientRect(), tile.getBoundingClientRect()),
        `space ${index} has a visible overflow count`);
      const hiddenNames = positions.flatMap((position, i) => position === index && !drawn.some(piece => Number(seatOf(piece)) === i) ? [names[i]] : []);
      for (const label of [tile.getAttribute('aria-label'), tile.title]) {
        check(label?.endsWith('Hidden pawns: ' + hiddenNames.join(', ')), `space ${index} names its hidden players`);
      }
    }
    const bounds = drawn.map(piece => piece.getBoundingClientRect());
    for (const [i, rect] of bounds.entries()) {
      const above = bounds.slice(0, i);
      if (!badge) {
        check(above.every(other => area(intersection(rect, other)) <= .4 * Math.min(area(rect), area(other)) + .1),
          `space ${index}: pawn ${seatOf(drawn[i])} overlaps another pawn by more than 40%`);
      }
      if (badge) above.push(badge.getBoundingClientRect());
      check(coveredArea(rect, above) <= .4 * area(rect) + .1, `space ${index}: pawn ${seatOf(drawn[i])} is less than 60% visible`);
    }
  }
  return issues;
}

async function assertVisibility(page, view, context, reduced = false) {
  const { you_seat: seat, state } = view;
  const positions = state.players.map(({ bankrupt, position }) => bankrupt ? null : position);
  const index = positions[seat];
  const location = index == null ? '' : `On: ${view.board.spaces[index].name}`;
  const pawns = state.seats.map(({ pawn }) => pawn);
  const names = state.seats.map(({ name }) => name);
  const args = [seat, state.current_seat, positions, pawns, names, location, reduced].map(value => JSON.stringify(value)).join(', ');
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
    const swatch = getComputedStyle(document.querySelector(`.player[data-social-player="${owner}"] .pawn-token`));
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
    if (!mortgaged && (parseFloat(swatch.borderTopWidth) < 2 || !style.backgroundImage.includes(swatch.borderTopColor))) {
      issues.push(`Space ${index} does not match its owner's token ring`);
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

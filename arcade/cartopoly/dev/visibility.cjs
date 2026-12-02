const assert = require('node:assert/strict');

function inspectVisibility(seat, turn, positions, location, reduced) {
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
    check(seatOf(own) === String(seat) && visible(part(own, '.pawn-you')), 'own piece shows the You tag');
    check(panel?.dataset.socialPlayer === String(seat) && panel.querySelector('.player-location').textContent === location,
      'own player panel shows the server location');
    check(document.querySelector('.turn-location').textContent === location &&
      visible(document.querySelector('.turn-location')), 'turn bar shows the server location');
    check(space?.dataset.space === String(positions[seat]) && getComputedStyle(space).boxShadow !== 'none' &&
      getComputedStyle(space).borderTopColor === 'rgb(255, 245, 218)', 'own location has a glowing border');
    const ring = part(own, '.pawn-ring');
    check(visible(ring) && getComputedStyle(ring).borderTopColor === getComputedStyle(own).color &&
      getComputedStyle(ring).animationName === (reduced ? 'none' : 'piece-ring-pulse'), 'player-colour ring respects motion preference');
    check(pieces.filter(piece => piece !== own).every(piece => piece.offsetWidth < own.offsetWidth),
      'own piece is larger than all other pieces');
  }
  check(seatOf(current) === String(turn) && visible(part(current, '.pawn-turn')) &&
    getComputedStyle(part(current, '.pawn-turn')).rotate === '45deg', 'current piece uses a gold diamond');
  check(active?.dataset.socialPlayer === String(turn) && visible(active.querySelector('.turn-tag')) &&
    active.querySelector('.turn-tag').textContent === 'Turn', 'current player panel uses the Turn badge');
  for (const piece of pieces) {
    const position = positions[Number(seatOf(piece))];
    check(piece.dataset.pieceSpace === String(position), `piece ${seatOf(piece)} is on server space ${position}`);
    const tile = document.querySelector(`.square[data-space="${position}"]`);
    const bounds = piece.getBoundingClientRect();
    const tileBounds = tile.getBoundingClientRect();
    check(bounds.width >= 29 && bounds.height >= 29 &&
      bounds.width > tile.querySelector('.square-art').getBoundingClientRect().width, 'piece is larger than the artwork and keeps its touch size');
    check(bounds.left < tileBounds.right && bounds.right > tileBounds.left &&
      bounds.top < tileBounds.bottom && bounds.bottom > tileBounds.top ||
        pieces.some(other => other !== piece && other.dataset.pieceSpace === piece.dataset.pieceSpace),
      'single piece stands at the edge of its space');
    const body = part(piece, '.pawn-body');
    check(getComputedStyle(body).filter.includes('drop-shadow') &&
      getComputedStyle(body.querySelector('path')).stroke === 'rgb(255, 246, 232)', 'piece has a light outline and a raised shadow');
    const clickable = [0.2, 0.4, 0.6, 0.8].some(x => [0.2, 0.4, 0.6, 0.8].some(y =>
      document.elementFromPoint(bounds.left + bounds.width * x, bounds.top + bounds.height * y) === piece));
    check(clickable, `fanned piece ${seatOf(piece)} has a visible hit target`);
    if (own && own !== piece && own.dataset.pieceSpace === piece.dataset.pieceSpace) {
      check(Number(getComputedStyle(own).zIndex) > Number(getComputedStyle(piece).zIndex), 'own piece stacks above its neighbours');
    }
    check(visible(tile.querySelector('.square-name')), 'occupied space keeps its tile name');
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
  const args = [seat, state.current_seat, positions, location, reduced].map(value => JSON.stringify(value)).join(', ');
  const issues = await page.evaluate(`(${inspectVisibility})(${args})`);
  assert.deepEqual(issues, [], context);
}

module.exports = { assertVisibility };

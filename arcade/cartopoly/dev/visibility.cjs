const assert = require('node:assert/strict');
const { hitTest } = require('./hit-test.cjs');

async function inspectVisibility(seat, turn, positions, pawns, names, location, reduced, onTop) {
  const issues = [];
  const check = (success, detail) => { if (!success) issues.push(detail); };
  const drawnOnBoard = (node) => node?.getBoundingClientRect().width > 0 &&
    node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const own = document.querySelector('.board-piece.is-you:not([hidden])');
  const current = document.querySelector('.board-piece.is-turn:not([hidden])');
  const panel = document.querySelector('.player.is-you');
  const active = document.querySelector('.player.is-active');
  const space = document.querySelector('.square.is-your-space');
  const pieces = [...document.querySelectorAll('.board-piece')];
  const board = document.querySelector('.board').getBoundingClientRect();
  const wideLandscape = innerWidth > innerHeight && innerWidth >= 1280;
  const phonePortrait = innerWidth <= 680 && innerHeight >= innerWidth;
  const phoneLandscape = innerWidth <= 1000 && innerHeight <= 500 && innerWidth > innerHeight;
  const fallbackMinimum = board.width < 536 ? 12 : 16;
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
    check(!own && !panel && !space && !onTop(document.querySelector('.turn-location')), 'spectator has no personal markers');
  } else {
    check(seatOf(own) === String(seat) && own.dataset.pawn === pawns[seat], 'own piece uses the chosen pawn');
    check(panel?.dataset.socialPlayer === String(seat) && panel.querySelector('.player-location').textContent === location,
      'own player panel shows the server location');
    const turnLocation = document.querySelector('.turn-location');
    const spotlightName = document.querySelector('.spotlight-name');
    check(turnLocation.textContent === location &&
      ((spotlightName?.textContent === location.slice('On: '.length) && onTop(spotlightName)) || onTop(turnLocation, undefined, true)),
      'turn bar or spotlight shows the server location');
    check(space?.dataset.space === String(positions[seat]), 'own location is marked');
    const flag = part(own, '.piece-you');
    check(onTop(flag) && flag.textContent === 'YOU', 'the local piece has a visible YOU flag');
    if (drawnOnBoard(flag)) {
      const { boundingClientRect: box, intersectionRect: clipped, isIntersecting } = await new Promise(resolve => {
        const observer = new IntersectionObserver(([entry]) => {
          observer.disconnect();
          resolve(entry);
        });
        observer.observe(flag);
      });
      check(isIntersecting && inside(box, clipped), `space ${positions[seat]}: the whole YOU flag clears ancestor clipping and the viewport`);
      const face = part(own, '.piece-face').getBoundingClientRect();
      check(area(intersection(box, face)) < .1, `space ${positions[seat]}: the YOU flag clears the local pawn art`);
      const side = own.dataset.youSide;
      check(side === 'above' ? box.bottom < face.top : side === 'left' ? box.right < face.left :
        side === 'below' ? box.top > face.bottom : side === 'right' && box.left > face.right,
      `space ${positions[seat]}: the YOU flag points to the local pawn from outside its art`);
      if (phonePortrait || phoneLandscape) {
        for (const piece of pieces.filter(piece => piece !== own && drawnOnBoard(piece))) {
          check(area(intersection(box, part(piece, '.piece-face').getBoundingClientRect())) < .1,
            `space ${positions[seat]}: the YOU flag clears pawn ${seatOf(piece)}`);
        }
      }
      const corners = [box.left + 2, box.right - 2].flatMap(x => [box.top + 2, box.bottom - 2].map(y => [x, y]));
      const hits = corners.map(([x, y]) => document.elementFromPoint(x, y));
      check(hits.every(hit => flag.contains(hit)),
        `space ${positions[seat]}: all four inner corners hit the YOU flag (${hits.map(hit => hit?.className).join(', ')})`);
    }
    if (reduced && own) check(!own.getAnimations({ subtree: true }).some(({ id }) => id.startsWith('piece-turn-')),
      'turn pulse and flag bounce respect reduced motion');
  }
  check(seatOf(current) === String(turn) && onTop(part(current, '.pawn-turn')) &&
    getComputedStyle(part(current, '.pawn-turn')).rotate === '45deg', 'current piece uses a gold diamond');
  check(active?.dataset.socialPlayer === String(turn) && onTop(active.querySelector('.turn-tag'), undefined, true) &&
    active.querySelector('.turn-tag').textContent === 'Turn', 'current player panel uses the Turn badge');
  for (const piece of pieces) {
    const playerSeat = Number(seatOf(piece));
    const position = positions[playerSeat];
    check(piece.dataset.pieceSpace === String(position), `piece ${seatOf(piece)} is on server space ${position}`);
    const tile = document.querySelector(`.square[data-space="${position}"]`);
    check(piece.closest('.square') === tile, `piece ${playerSeat} belongs to space ${position}`);
    const count = positions.filter(index => index === position).length;
    const regularSize = count <= 3 && (wideLandscape || phonePortrait);
    if (regularSize) check(drawnOnBoard(piece), `space ${position} fits a pawn for player ${playerSeat} with ${count} present`);
    if (!drawnOnBoard(piece)) continue;
    const bounds = piece.getBoundingClientRect();
    const tileBounds = tile.getBoundingClientRect();
    const layerBounds = piece.parentElement.getBoundingClientRect();
    check(inside(bounds, tileBounds) && inside(bounds, layerBounds),
      `pawn ${playerSeat} on space ${position} stays inside its tile and layer`);
    const pawn = cartopolyVisuals.pawn(pawns[playerSeat]);
    const face = part(piece, '.piece-face');
    let minimum = fallbackMinimum;
    if (wideLandscape) minimum = count >= 3 ? 18 : 22;
    if (phonePortrait) minimum = count === 3 ? 15 : piece === own ? 20 : 18;
    const faceBounds = face.getBoundingClientRect();
    const ratio = cartopolyPawnSkins.ratio;
    check(faceBounds.height >= minimum - .1 && Math.abs(faceBounds.width - faceBounds.height * ratio) < .1,
      `piece ${playerSeat} on space ${position} is ${faceBounds.width.toFixed(2)}×${faceBounds.height.toFixed(2)}px (target height ${minimum}px)`);
    const row = document.querySelector(`.player[data-social-player="${playerSeat}"] .pawn-token`);
    const { src } = cartopolyPawnSkins.render(pawn.id);
    check(piece.dataset.pawn === pawn.id && face?.src === src &&
      part(row, '.pawn-image')?.src === src &&
      getComputedStyle(face).getPropertyValue('--player') === getComputedStyle(row).getPropertyValue('--player'),
      `piece ${playerSeat} matches its player-list counterpart`);
    check(face?.naturalWidth > 0 && face.alt === pawn.alt && part(row, '.pawn-image')?.alt === pawn.alt,
      `piece ${playerSeat} uses loaded SVG artwork with alt text on the board and in the roster`);
    check(part(piece, '.piece-name')?.textContent === names[playerSeat], `piece ${playerSeat} carries its player name`);
    const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    check(piece.contains(hit) && hit?.closest('.square') === tile,
      `tapping pawn ${playerSeat} on ${position} hits its centre and targets its tile (hit ${hit?.tagName}.${hit?.className} for player ${hit?.closest('.board-piece')?.dataset.socialPiece})`);
    if (own && own !== piece && own.dataset.pieceSpace === piece.dataset.pieceSpace) {
      check(Number(getComputedStyle(own).zIndex) > Number(getComputedStyle(piece).zIndex), 'own piece stacks above its neighbours');
    }
  }
  for (const tile of document.querySelectorAll('.square')) {
    const index = Number(tile.dataset.space);
    const count = positions.filter(position => position === index).length;
    const drawn = [...tile.querySelectorAll('.board-piece')].filter(drawnOnBoard)
      .sort((a, b) => Number(getComputedStyle(b).zIndex) - Number(getComputedStyle(a).zIndex));
    const badge = tile.querySelector('.pawn-overflow');
    const hidden = badge && /^\+[1-6]$/.test(badge.textContent) ? Number(badge.textContent.slice(1)) : 0;
    check(drawn.length + hidden === count && tile.dataset.occupants === String(count), `space ${index} accounts for every occupant`);
    if (badge) {
      check(hidden && onTop(badge) && inside(badge.getBoundingClientRect(), tile.getBoundingClientRect()),
        `space ${index} has a visible overflow count`);
      const hiddenNames = positions.flatMap((position, i) => position === index && !drawn.some(piece => Number(seatOf(piece)) === i) ? [names[i]] : []);
      check(tile.getAttribute('aria-label')?.endsWith('Hidden pawns: ' + hiddenNames.join(', ')),
        `space ${index} names its hidden players`);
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
  const issues = await page.evaluate(`(${inspectVisibility})(${args}, ${hitTest})`);
  assert.deepEqual(issues, [], context);
}

function inspectOwnership(properties, pawns, onTop) {
  const issues = [];
  const swatch = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  function showsPawnFlag(tile, flag) {
    if (!flag?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return false;
    const { left, top, right, bottom } = flag.getBoundingClientRect();
    const bounds = tile.getBoundingClientRect();
    if (right <= left || bottom <= top || left < bounds.left || top < bounds.top ||
        right > bounds.right || bottom > bounds.bottom) return false;
    return onTop(flag, flag.querySelector('.piece-face').getBoundingClientRect());
  }
  for (const [index, { owner, mortgaged }] of Object.entries(properties)) {
    const tile = document.querySelector(`.square[data-space="${index}"]`);
    if (!tile.querySelector('.square-group')) issues.push(`Purchasable space ${index} has no group bar`);
    const flag = tile.querySelector('.square-owner');
    const badge = flag?.querySelector('.pawn-image');
    if (owner === null) {
      if (tile.hasAttribute('data-owner') || flag) issues.push(`Unowned space ${index} has an owner flag`);
      continue;
    }
    const pawn = cartopolyVisuals.pawn(pawns[owner]);
    const style = getComputedStyle(tile);
    const frame = getComputedStyle(tile, '::after');
    const channels = pawn.color.slice(1).match(/../g).map(hex => parseInt(hex, 16));
    const pawnColor = `rgb(${channels.join(', ')})`;
    const framed = ['Top', 'Right', 'Bottom', 'Left'].every(side => parseFloat(frame[`border${side}Width`]) >= 3 &&
      frame[`border${side}Style`] === 'solid' && frame[`border${side}Color`] === pawnColor);
    if (tile.dataset.owner !== String(owner) || tile.dataset.ownerPawn !== pawn.id ||
        badge?.src !== cartopolyPawnSkins.render(pawn.id).src || badge.alt !== pawn.alt || !badge.getBoundingClientRect().width || !framed ||
        style.getPropertyValue('--player').trim().toLowerCase() !== pawn.color.toLowerCase() ||
        tile.classList.contains('mortgaged') !== mortgaged ||
        style.backgroundImage.includes('repeating-linear-gradient') !== mortgaged) {
      issues.push(`Space ${index} does not show its owner's pawn, frame, or mortgage state`);
    }
    const frameEdge = [...frame.boxShadow.matchAll(/rgb\((\d+), (\d+), (\d+)\) 0px 0px 0px ([\d.]+)px inset/g)]
      .some(([, red, green, blue, width]) => Number(width) >= 1 && [red, green, blue].every(value => Number(value) <= 65));
    if (!frameEdge) issues.push(`Space ${index} has no dark edge to distinguish ownership from the group bar`);
    if (badge && !showsPawnFlag(tile, flag)) issues.push(`Space ${index} has an obscured owner flag`);

    const fills = `${style.backgroundColor} ${style.backgroundImage}`;
    // Computed colors can include gradients, named syntaxes, or CSS Color 4 functions.
    const colorValues = fills.match(/(?:rgba?|oklch|oklab|lch|lab|hwb|hsla?|color)\([^()]+\)|#[0-9a-f]+/gi) || [];
    const ownerFill = colorValues.some((color) => {
      swatch.clearRect(0, 0, 1, 1);
      swatch.fillStyle = color;
      swatch.fillRect(0, 0, 1, 1);
      const sample = swatch.getImageData(0, 0, 1, 1).data;
      return sample[3] === 255 && channels.every((channel, n) => Math.abs(sample[n] - channel) <= 1);
    });
    if (ownerFill) {
      issues.push(`Owned space ${index} uses full owner colour in its background`);
    }
  }
  return issues;
}

async function assertOwnership(page, view, context) {
  const values = [view.state.properties, view.state.seats.map(({ pawn }) => pawn)].map(value => JSON.stringify(value));
  assert.deepEqual(await page.evaluate(`(${inspectOwnership})(${values.join(', ')}, ${hitTest})`), [], context);
}

function inspectBoardLayout(dockOnly, onTop) {
  const issues = [];
  const board = document.querySelector('.board');
  if (!board) return ['Live board is missing'];
  const boardRect = board.getBoundingClientRect();
  const landscape = innerWidth > innerHeight;
  const phoneLandscape = document.body.hasAttribute('data-live') && landscape && innerWidth <= 1000 && innerHeight <= 500;
  const narrowLandscape = landscape && innerHeight <= 500 && innerWidth <= 689;
  const wideLandscape = landscape && innerWidth >= 1280;
  const compactPortrait = !landscape && innerWidth <= 680;
  const check = (pass, detail) => { if (!pass) issues.push(detail); };
  const hasBox = (node) => node?.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
  const overlap = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > .5 &&
    Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > .5;

  const dock = document.querySelector('.live-dock');
  for (const control of dock ? [dock, ...dock.querySelectorAll('.preview-inner > *:not([hidden])')] : []) {
    check(!overlap(boardRect, control.getBoundingClientRect()),
      `the bottom bar (${control.id || control.className}) clears the board`);
  }
  if (dockOnly) return issues;
  if (wideLandscape && board.dataset.spaces === '40') {
    const title = board.querySelector('.board-wordmark');
    const bank = board.querySelector('.bank').getBoundingClientRect();
    const box = title.getBoundingClientRect();
    check(onTop(title) && box.top >= bank.top - .5 && box.bottom <= bank.bottom + .5 &&
      box.left >= bank.left - .5 && box.right <= bank.right + .5, 'Grand keeps its title inside the centre');
  }
  check(phoneLandscape ? boardRect.width > boardRect.height && boardRect.width / boardRect.height <= 1.901
    : Math.abs(boardRect.width - boardRect.height) < 1, 'the board fits its responsive aspect ratio');
  check(boardRect.left >= 0 && boardRect.right <= innerWidth + .1, 'the board fits the viewport width');
  if (landscape) {
    check(boardRect.top >= 0 && boardRect.bottom <= innerHeight + .1, 'the board fits the landscape viewport height');
    for (const panel of phoneLandscape ? [] : document.querySelectorAll('.game .turn, .game .players')) {
      const minimum = narrowLandscape ? 220 : 340;
      check(panel.getBoundingClientRect().width >= minimum, `the landscape turn and players panels are at least ${minimum}px wide`);
    }
  }
  if (innerWidth === 1280 && innerHeight === 800) {
    check(boardRect.width >= 660 && boardRect.height >= 660, 'the board is at least 660px square at 1280×800');
  }
  if (compactPortrait) {
    check(boardRect.width >= innerWidth - 2, 'the portrait board spans the viewport width');
  }

  const texts = document.createTreeWalker(board, NodeFilter.SHOW_TEXT);
  const names = new Map();
  const range = document.createRange();
  while (texts.nextNode()) {
    const text = texts.currentNode;
    if (!text.nodeValue.trim() || !hasBox(text.parentElement)) continue;
    range.selectNodeContents(text);
    const lines = [...range.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);
    if (!lines.length) continue;
    const name = text.parentElement.closest('.square-name');
    const minimum = name && (compactPortrait || phoneLandscape) ? 8 : 10;
    const size = parseFloat(getComputedStyle(text.parentElement).fontSize);
    check(size >= minimum, `"${text.nodeValue.trim()}" is ${size}px (minimum ${minimum}px)`);
    if (name) {
      const tile = name.closest('.square');
      names.set(tile, lines);
      const bounds = name.getBoundingClientRect();
      const hyphens = [...text.nodeValue.matchAll(/\u00ad/g)].flatMap(({ index }) => {
        range.setStart(text, index);
        range.setEnd(text, index + 1);
        return [...range.getClientRects()].filter(({ width }) => width > 0);
      });
      for (const { 0: word, index } of text.nodeValue.matchAll(/[\p{L}\p{M}\p{N}'’]+/gu)) {
        range.setStart(text, index);
        range.setEnd(text, index + word.length);
        // Chromium can include the preceding rendered soft hyphen in this range.
        const fragments = [...range.getClientRects()].filter(rect => rect.width > 0 && rect.height > 0 &&
          !hyphens.some(hyphen => rect.x === hyphen.x && rect.y === hyphen.y && rect.width === hyphen.width));
        check(fragments.every(rect => Math.abs(rect.top - fragments[0].top) <= .5),
          `space ${tile.dataset.space} breaks "${word}" without a hyphen`);
        check(fragments.every(rect => rect.left >= bounds.left - .5 && rect.right <= bounds.right + .5),
          `space ${tile.dataset.space} clips "${word}" horizontally`);
      }
    }
  }

  const pieceParts = [...board.querySelectorAll('.board-piece:not([hidden]), .board-piece:not([hidden]) .piece-you, .board-piece:not([hidden]) .piece-name, .pawn-overflow')]
    .filter(hasBox).map(node => ({
      seat: node.closest('.board-piece')?.dataset.socialPiece ?? 'overflow badge',
      part: node.className,
      rect: node.getBoundingClientRect(),
    }));
  for (const tile of board.querySelectorAll('.square')) {
    const index = tile.dataset.space;
    const lines = names.get(tile) || [];
    check(tile.matches('[data-icon-only]:not([data-fitted-overlay]), [data-name-obstructed]') === !lines.length,
      `space ${index} has a name or uses the icon-only treatment`);
    if (wideLandscape) {
      const title = tile.querySelector('.square-name');
      const label = title.textContent.replaceAll('\u00ad', '');
      check(lines.length > 0 && lines.every(line => onTop(title, line)), `space ${index} (${label}) keeps its name at desktop width`);
      const badge = tile.querySelector('.square-owner')?.getBoundingClientRect();
      check(!badge || lines.every(line => !overlap(line, badge)), `space ${index} (${label}) keeps its name clear of the owner's badge`);
      if (badge && board.dataset.spaces === '40') {
        const plants = tile.querySelector('.buildings')?.getBoundingClientRect();
        check(!plants || !overlap(plants, badge), `space ${index} keeps its buildings clear of the owner's badge`);
        const price = tile.querySelector('.square-price');
        if (price) {
          range.selectNodeContents(price);
          check([...range.getClientRects()].every(line => !overlap(line, badge)), `space ${index} keeps its price clear of the owner's badge`);
        }
      }
      // In a short laptop window the street name and both pawns come before the word Station.
      if (label === 'Tractor' && Number(tile.dataset.occupants) === 2 && boardRect.width >= 660) {
        for (const caption of ['.square-role', '.square-price']) {
          const node = tile.querySelector(caption);
          check(onTop(node), `Tractor keeps its ${node.textContent} caption with two pawns`);
          if (!hasBox(node)) continue;
          range.selectNodeContents(node);
          check([...range.getClientRects()].every(line => pieceParts.every(({ rect }) => !overlap(rect, line))),
            `pawns clear the Tractor ${node.textContent} caption`);
        }
      }
    }
    const icon = tile.querySelector('.square-art');
    if (tile.dataset.occupants === '0') {
      check(onTop(icon) || (compactPortrait || phoneLandscape) && lines.length > 0,
        `space ${index} shows its icon or readable name`);
    }
    else if (!lines.length) check(hasBox(icon), `space ${index} keeps its icon behind its pawns`);
    for (const line of lines) {
      for (const { seat, part, rect } of pieceParts) {
        check(!overlap(rect, line), `piece ${seat} (${part}) covers the name of space ${index}`);
      }
    }
    const bar = tile.querySelector('.square-group');
    if (!bar) continue;
    const rect = tile.getBoundingClientRect();
    const group = bar.getBoundingClientRect();
    const edge = tile.dataset.edge;
    const horizontal = edge === 'top' || edge === 'bottom';
    const depth = horizontal ? group.height / rect.height : group.width / rect.width;
    const distances = {
      left: rect.right - group.right, right: group.left - rect.left,
      top: rect.bottom - group.bottom, bottom: group.top - rect.top,
    };
    check(depth >= .18 && distances[edge] >= -.1 && distances[edge] <= 3.5,
      `space ${index} has an inset group bar on its center-facing edge at least 18% of the tile depth`);
    check(!['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(bar).backgroundColor),
      `space ${index} has a solid group colour`);
  }
  return issues;
}

async function assertBoardLayout(page, context, { dockOnly = false } = {}) {
  assert.deepEqual(await page.evaluate(`(${inspectBoardLayout})(${dockOnly}, ${hitTest})`), [], context);
}

function inspectTextLayout(hit) {
  const issues = [];
  const range = document.createRange();
  const boxes = [];
  const tolerance = .5;
  const fits = (line, bounds) => line.left >= bounds.left - tolerance && line.right <= bounds.right + tolerance &&
    line.top >= bounds.top - tolerance && line.bottom <= bounds.bottom + tolerance;
  for (const root of document.querySelectorAll('#table-board, .players')) {
    const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) {
      const text = texts.currentNode;
      const label = text.nodeValue.trim();
      const element = text.parentElement;
      if (!label || !element.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
      if (element.closest('.sr-only') || getComputedStyle(element).clipPath === 'inset(50%)') continue;

      range.selectNodeContents(text);
      let lines = [...range.getClientRects()].filter(({ width, height }) => width > 0 && height > 0);
      if (!lines.length) continue;
      const nearest = element.closest('.square, .player, .players-head, .bank');
      const container = nearest?.getClientRects().length ? nearest : root;
      const context = JSON.stringify(label) + (container.matches('.square') ? ` on space ${container.dataset.space}`
        : container.matches('.player') ? ` in player row ${container.dataset.socialPlayer}` : '');
      const allowed = element.matches('.piece-you') &&
        matchMedia('(max-width: 680px), (orientation: landscape) and (max-width: 1000px) and (max-height: 500px)').matches
        ? root : container;
      const bounds = allowed.getBoundingClientRect();
      const ellipsis = getComputedStyle(element).textOverflow === 'ellipsis' && element.scrollWidth > element.clientWidth;
      if (ellipsis) {
        const box = element.getBoundingClientRect();
        if (!hit(element, box, true)) issues.push(`${context} hides its ellipsis`);
        lines = lines.map(line => ({ left: Math.max(line.left, box.left), right: Math.min(line.right, box.right),
          top: line.top, bottom: line.bottom }));
      }
      if (!fits(element.getBoundingClientRect(), bounds)) issues.push(`${context} has a box outside its container`);
      for (const line of lines.filter(line => !fits(line, bounds))) {
        const outside = [bounds.left - line.left, line.right - bounds.right, bounds.top - line.top, line.bottom - bounds.bottom];
        issues.push(`${context} extends past its container by ${Math.max(...outside).toFixed(2)}px`);
      }
      for (let node = element; node; node = node.parentElement) {
        const style = getComputedStyle(node);
        if (node.clientWidth && node.scrollWidth > node.clientWidth && !(ellipsis && node === element) &&
            (node === element || style.overflowX !== 'visible')) {
          issues.push(`${context} overflows ${node.className} horizontally`);
        }
        if (node.clientHeight && style.overflowY !== 'visible' && node.scrollHeight > node.clientHeight) {
          issues.push(`${context} overflows ${node.className} vertically`);
        }
        if (node === container) break;
      }
      boxes.push({ context, lines });
    }
  }
  for (const [index, a] of boxes.entries()) {
    for (const b of boxes.slice(index + 1)) {
      if (a.lines.some(line => b.lines.some(other =>
        Math.min(line.right, other.right) - Math.max(line.left, other.left) > tolerance &&
        Math.min(line.bottom, other.bottom) - Math.max(line.top, other.top) > tolerance))) {
        issues.push(`${a.context} overlaps ${b.context}`);
      }
    }
  }
  return [...new Set(issues)];
}

async function assertTextLayout(page, context) {
  assert.deepEqual(await page.evaluate(`(${inspectTextLayout})(${hitTest})`), [], context);
}

module.exports = { assertBoardLayout, assertVisibility, assertOwnership, assertTextLayout };

const cartopolyVisuals = (() => {
  const tofi = new URL('../../assets/icons/icon-512.png', document.currentScript.src).href;

  const districts = {
    field: { name: 'The Field', color: '#a8d378' },
    market: { name: 'Market Lane', color: '#ffad73' },
    chip: { name: 'Chip Shop Row', color: '#f98ca6' },
    mash: { name: 'Mash Quarter', color: '#b7a0ff' },
    riviera: { name: 'Rösti Riviera', color: '#6ddedb' },
    golden: { name: 'Golden Fry Heights', color: '#ffda75' }
  };

  const spaceKinds = {
    corner: { name: 'Start', color: '#ffda75' },
    compost: { name: 'Compost', color: '#f59b8f' },
    picnic: { name: 'Rest space', color: '#87ddae' },
    transport: { name: 'Spud Express', color: '#a9bce6' },
    utility: { name: 'Utility', color: '#86dff9' },
    luck: { name: 'Spud Luck deck', color: '#bfacff' },
    pick: { name: 'Tofi’s Pick deck', color: '#ffd084' },
    tax: { name: 'Tax', color: '#ffab93' }
  };

  const pieces = [
    { token: 'seedling', piece: 'Seedling', color: '#ff9079' },
    { token: 'rosti', piece: 'Rösti Cake', color: '#ffd276' },
    { token: 'gnocchi', piece: 'Gnocchi Shell', color: '#82ddff' },
    { token: 'cone', piece: 'Chip Cone', color: '#75e6b3' },
    { token: 'wedge', piece: 'Wedge Slice', color: '#ff9bdb' },
    { token: 'sack', piece: 'Spud Sack', color: '#bfa5ff' },
  ];
  // Display artwork in the Compact board's server order. Board rules come from the snapshot.
  const spaceStyles = [
    {"art": "harvest", "kind": "corner"},
    {"art": "seed-plot", "group": "field"},
    {"art": "luck", "kind": "luck"},
    {"art": "cellar", "group": "field"},
    {"art": "irrigation", "kind": "utility"},
    {"art": "ridge", "group": "field"},
    {"art": "tractor", "kind": "transport", "label": "Tractor"},
    {"art": "stall", "group": "market"},
    {"art": "compost", "kind": "compost", "label": "Stuck in|the Compost"},
    {"art": "scale", "group": "market"},
    {"art": "tax", "kind": "tax"},
    {"art": "market-stall", "group": "market"},
    {"art": "fryer", "group": "chip"},
    {"art": "truck", "kind": "transport", "label": "Truck"},
    {"art": "vinegar", "group": "chip"},
    {"art": "chippy", "group": "chip"},
    {"art": "picnic", "kind": "picnic"},
    {"art": "gravy", "group": "mash"},
    {"art": "pick", "kind": "pick"},
    {"art": "bridge", "group": "mash"},
    {"art": "server", "kind": "utility", "label": "Homelab|Datacentre"},
    {"art": "hall", "group": "mash"},
    {"art": "train", "kind": "transport", "label": "Train"},
    {"art": "terrace", "group": "riviera"},
    {"art": "thrown", "kind": "compost", "label": "Thrown in|the Compost"},
    {"art": "promenade", "group": "riviera"},
    {"art": "luck", "kind": "luck"},
    {"art": "pier", "group": "riviera", "label": "Hash|Brown Pier"},
    {"art": "palace", "group": "golden"},
    {"art": "airship", "kind": "transport", "label": "Airship"},
    {"art": "truffle", "group": "golden"},
    {"art": "plaza", "group": "golden"},
  ];

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const number = (value) => value.toLocaleString('en-GB');
  const gold = (value) => number(value) + ' G';
  const stateButton = (view, label, style = 'secondary', art = '') =>
    `<button type="button" class="button ${style}" data-view="${view}">${art ? mark(art) : ''}${label}</button>`;
  const actionButton = (action, label, style = 'secondary', art = '') =>
    `<button type="button" class="button ${style}" data-action="${action}">${art ? mark(art) : ''}${label}</button>`;
  const badge = (copy, style = '') => `<span class="tag ${style}">${copy}</span>`;
  const readout = (label, value) => `<div class="readout"><span>${label}</span><strong>${value}</strong></div>`;
  const token = (player) => `<span class="token" style="--player:${player.color}" title="${player.piece}" aria-hidden="true">${mark(player.token)}</span>`;
  const locateButton = (player) => `<button type="button" class="locate-avatar" data-action="locate" aria-label="Find your piece on the board">${token(player)}</button>`;
  const locationText = (space) => space ? `On: ${space.name}` : '';
  const area = (space) => districts[space.tileGroup ?? space.group] || spaceKinds[space.kind] || spaceKinds.corner;
  const lot = (space) => `<span class="lot-icon" style="--area:${area(space).color}">${mark(space.art || 'grid')}</span>`;

  function boardCoordinates(index) {
    if (index < 8) return [9 - index, 1];
    if (index < 16) return [1, index - 7];
    if (index < 24) return [index - 15, 9];
    return [9, 33 - index];
  }

  function square(space, index, players, payout) {
    const [row, column] = boardCoordinates(index);
    const group = area(space);
    const tileGroup = space.tileGroup ?? space.group;
    const district = Object.hasOwn(districts, tileGroup) ? tileGroup : null;
    const colourKey = space.art === 'thrown' ? 'thrown' : district || space.kind;
    const owner = players[space.owner];
    const corner = index % 8 === 0;
    const footer = space.mortgaged ? `<span class="square-lock">${mark('lock')}<span>Loan</span></span>`
      : space.tower ? `<span class="buildings tower">${mark('tower')}</span>`
      : space.sprouts ? `<span class="buildings">${mark('sprout').repeat(space.sprouts)}</span>`
      : space.price ? `<span class="square-price">${number(space.price)}</span>`
      : index === 0 ? '<span class="square-price">+' + number(payout) + '</span>' : '';
    const label = escapeHtml(space.label || space.name).replaceAll('|', '<br>');
    return `<button class="square ${corner ? 'corner' : ''} ${space.mortgaged ? 'mortgaged' : ''} ${district ? 'district' : ''}"
      type="button" style="--row:${row};--column:${column};--area:var(--tile-${colourKey}, ${group.color})" data-space="${index}"
      ${district ? `data-district="${district}"` : ''} aria-haspopup="dialog">
        <span class="square-visual">${mark(space.art || 'grid', 'square-art')}</span>
        <span class="square-name">${label}</span>
        <span class="square-footer">${footer}${owner ? `<i style="--owner:${owner.color}"></i>` : ''}</span>
        ${space.price || index === 0 ? `<span class="portrait-only portrait-price">${index === 0 ? '+' + number(payout) : number(space.price)}</span>` : ''}
      </button>`;
  }

  function describeSquare(button, space, index, players) {
    const building = space.tower ? 'Spud Tower' : space.sprouts ? space.sprouts + ' Sprouts' : '';
    const visitors = players.filter((player) => !player.bankrupt && player.space === index);
    const names = visitors.map((player) => player.name).join(', ');
    button.setAttribute('aria-label', [space.name, (space.tileGroup ?? space.group) && area(space).name,
      space.price && gold(space.price), space.mortgaged ? 'mortgaged' : building, names && 'On this space: ' + names]
      .filter(Boolean).join('. '));
    const ownerMark = button.querySelector('.square-footer > i');
    if (ownerMark) {
      ownerMark.title = 'Owned by ' + players[space.owner].name;
    }
  }

  function describeStage(stage, spaces, players) {
    for (const [index, button] of stage.querySelectorAll('.square').entries()) {
      describeSquare(button, spaces[index], index, players);
    }
  }

  const moving = (event) => event.type === 'moved' || event.type === 'compost_entered';
  const moveDuration = 86;
  const fans = [
    [], [[0, 0]], [[-11, 10], [8, 0]], [[-17, 10], [17, 10], [0, 0]],
    [[0, 24], [-17, 10], [17, 10], [0, 0]],
    [[-13, 24], [13, 24], [-17, 10], [17, 10], [0, 0]],
    [[-17, 24], [0, 31], [17, 24], [-17, 10], [17, 10], [0, 0]],
  ];

  function placePiece(node, index, spread = 0, depth = 0) {
    const [row, column] = boardCoordinates(index);
    const x = column === 1 ? 1 : column === 9 ? -1 : 0;
    const y = row === 1 ? 1 : row === 9 ? -1 : 0;
    const corner = x && y;
    const inward = corner ? 16 : 13;
    const offsetX = corner ? spread * .55 : y ? spread : 0;
    const offsetY = corner ? -x * y * spread * .55 : x ? spread : 0;
    node.style.gridArea = `${row} / ${column} / span 1 / span 1`;
    node.style.left = `calc(${50 + x * 50}% + ${x * (inward + depth) + offsetX}px)`;
    node.style.top = `calc(${50 + y * 50}% + ${y * (inward + depth) + offsetY}px)`;
    if (node.dataset.pieceSpace !== String(index)) node.dataset.pieceSpace = index;
  }

  function movementPaths(events, size) {
    const paths = new Map();
    const cards = new Map();
    for (const event of events) {
      if (event.type === 'card_drawn') cards.set(event.seat, event.card);
      if (!moving(event)) continue;
      const { seat, origin, destination, space } = event;
      const path = paths.get(seat) || [];
      if (event.type === 'compost_entered') path.push({ space, fade: true });
      else {
        // The protocol sends endpoints. Wrong Row is the Compact board's backward move.
        const direction = cards.get(seat) === 'wrong_row' ? -1 : 1;
        const count = ((destination - origin) * direction + size) % size;
        if (!path.length) path.push({ space: origin });
        for (let step = 1; step <= count; step++) {
          path.push({ space: (origin + direction * step + size) % size });
        }
        cards.delete(seat);
      }
      paths.set(seat, path);
    }
    return paths;
  }

  function boardPieces(table) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const pieces = new Map();
    const trails = new Set();
    let own;
    let turn;

    function layout() {
      const groups = new Map();
      for (const piece of pieces.values()) {
        if (!groups.has(piece.space)) groups.set(piece.space, []);
        groups.get(piece.space).push(piece);
      }
      for (const [index, group] of groups) {
        group.sort((a, b) => Number(a.seat === own) - Number(b.seat === own) ||
          Number(a.seat === turn) - Number(b.seat === turn));
        for (const [order, { node, seat }] of group.entries()) {
          placePiece(node, index, ...fans[group.length][order]);
          node.style.zIndex = seat === own ? 20 : 5 + order;
        }
      }
    }

    function stop(piece) {
      piece.track = null;
      piece.animation?.cancel();
      delete piece.node.dataset.moving;
    }

    function trail(piece) {
      const dot = document.createElement('span');
      dot.className = 'piece-trail';
      dot.setAttribute('aria-hidden', 'true');
      dot.style.setProperty('--player', piece.player.color);
      placePiece(dot, piece.space);
      table.append(dot);
      trails.add(dot);
      dot.animate([{ opacity: 1 }, { opacity: 0, scale: .7 }], 320).finished.finally(() => {
        dot.remove();
        trails.delete(dot);
      }).catch(() => {});
    }

    async function walk(piece, track) {
      const { node } = piece;
      for (const step of track.steps) {
        if (piece.track !== track || !table.isConnected) return;
        if (motion.matches) break;
        const before = node.getBoundingClientRect();
        if (!step.fade) trail(piece);
        piece.space = step.space;
        layout();
        const after = node.getBoundingClientRect();
        piece.animation = node.animate(step.fade ? [{ opacity: .2 }, { opacity: 1 }] : [
          { transform: `translate(${before.x - after.x}px, ${before.y - after.y}px)` },
          { transform: 'none' },
        ], { duration: step.fade ? 150 : track.duration, easing: 'ease-out' });
        try { await piece.animation.finished; } catch { return; }
      }
      if (piece.track !== track) return;
      stop(piece);
      piece.space = piece.destination;
      layout();
    }

    function update(spaces, players, you, current, events = [], sync = false) {
      own = you;
      turn = current;
      const paths = movementPaths(events, spaces.length);
      const animations = [];
      let ownMovement;
      for (const [seat, player] of players.entries()) {
        let piece = pieces.get(seat);
        const destination = player.space;
        if (destination == null) {
          if (piece) { stop(piece); piece.node.remove(); pieces.delete(seat); }
          continue;
        }
        if (!piece) {
          const node = document.createElement('button');
          node.type = 'button';
          node.tabIndex = -1;
          node.className = 'board-piece';
          node.dataset.socialPiece = seat;
          node.style.setProperty('--player', player.color);
          node.innerHTML = `<span class="pawn-base"></span><span class="pawn-ring"></span><span class="pawn-body">
            <svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 2C9 2 6 6 6 11c0 5 4 8 4 11l-5 4v4h22v-4l-5-4c0-3 4-6 4-11 0-5-3-9-10-9Z"/></svg>
            ${mark(player.token)}</span><span class="pawn-you" aria-hidden="true">You</span><span class="pawn-turn" aria-hidden="true"></span>`;
          table.append(node);
          piece = { seat, player, node, space: destination };
          pieces.set(seat, piece);
        }
        const { node } = piece;
        const path = paths.get(seat);
        node.classList.toggle('is-you', seat === own);
        node.classList.toggle('is-turn', seat === turn);
        const label = [seat === own ? 'Your piece' : player.name, spaces[destination].name, seat === turn && 'Current turn']
          .filter(Boolean).join(' · ');
        if (node.getAttribute('aria-label') !== label) node.setAttribute('aria-label', label);
        const previousDestination = piece.destination;
        const origin = path?.length && !path[0].fade ? path.shift().space : undefined;
        piece.destination = destination;
        if (sync || motion.matches || (piece.track && (origin === undefined
          ? !path?.length && previousDestination !== destination : origin !== previousDestination))) stop(piece);
        if (path?.length && !sync) {
          if (motion.matches) {
            piece.space = destination;
            node.animate([{ opacity: .45 }, { opacity: 1 }], 135);
          } else {
            if (piece.track) {
              piece.track.steps.push(...path);
              if (seat === own) ownMovement = piece.track.finished;
            } else {
              piece.space = origin ?? piece.space;
              const track = { steps: path, duration: Math.min(moveDuration, 1300 / path.length) };
              piece.track = track;
              node.dataset.moving = '';
              animations.push([piece, track]);
            }
          }
        } else if (!piece.track) piece.space = destination;
      }
      const location = own == null ? null : players[own]?.space;
      for (const square of table.querySelectorAll('.square')) {
        square.classList.toggle('is-your-space', location === Number(square.dataset.space));
      }
      layout();
      for (const [piece, track] of animations) {
        track.finished = walk(piece, track);
        if (piece.seat === own) ownMovement = track.finished;
      }
      return ownMovement;
    }

    function locate() {
      const node = pieces.get(own)?.node;
      if (!node) return;
      // Explicit activation can bring the piece into view on a scrolled phone.
      node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      const ring = node.querySelector('.pawn-ring');
      ring.getAnimations().filter((animation) => animation.id === 'locate-piece').forEach((animation) => animation.cancel());
      const flash = ring.animate([
        { boxShadow: '0 0 0 3px #fff, 0 0 14px 7px var(--player)' },
        { boxShadow: '0 0 0 2px #fff, 0 0 8px var(--player)' },
        { boxShadow: '0 0 0 3px #fff, 0 0 14px 7px var(--player)', offset: .54 },
        { boxShadow: '0 0 0 2px var(--player), 0 0 5px var(--player)' },
      ], motion.matches ? 280 : 880);
      flash.id = 'locate-piece';
    }

    table.addEventListener('click', (event) => {
      const piece = event.target.closest('.board-piece');
      if (piece) table.querySelector(`.square[data-space="${piece.dataset.pieceSpace}"]`).click();
    });
    return { update, locate, dispose() {
      for (const piece of pieces.values()) stop(piece);
      for (const dot of trails) dot.getAnimations().forEach((animation) => animation.cancel());
    } };
  }

  function bank() {
    return `<div class="bank">
      <div class="bank-content">
        <button type="button" class="deck deck-luck" data-view="luck" aria-label="Spud Luck cards">
          <span class="deck-art">${mark('luck')}</span><span>Spud Luck</span>
        </button>
        <div class="banker">
          <div class="bank-medallion"><img src="${tofi}" alt="Tofi, the banker" width="512" height="512"></div>
          <div class="bank-name">Tofi’s Bank</div>
        </div>
        <button type="button" class="deck deck-pick" data-view="pick" aria-label="Tofi’s Pick cards">
          <span class="deck-art">${mark('pick')}</span><span>Tofi’s Pick</span>
        </button>
      </div>
      <div class="district-key" aria-label="Property districts">
        ${Object.entries(districts).map(([key, district]) =>
          `<span data-district="${key}" style="--area:var(--tile-${key}, ${district.color})"><i aria-hidden="true"></i>${district.name}</span>`).join('')}
      </div>
    </div>`;
  }

  function stage(spaces, players, payout) {
    return `<section class="stage" aria-labelledby="board-label">
        <header class="stage-head"><h2 id="board-label">${mark('grid')} Compact board</h2><span>${spaces.length} spaces</span></header>
        <div class="board" id="table-board">${bank()}${spaces.map((space, index) => square(space, index, players, payout)).join('')}</div>
        <footer class="stage-foot">
          <span class="legend-sprout">${mark('sprout')} Sprout</span>
          <span class="legend-tower">${mark('tower')} Spud Tower</span>
          <span>${mark('lock')} Mortgaged</span>
        </footer>
      </section>`;
  }

  const facePips = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

  function diceMarkup(values) {
    return values.map((value) => `<span class="die">${Array.from({ length: 9 }, (_, pip) =>
      `<i${facePips[value].includes(pip) ? ' class="pip"' : ''}></i>`).join('')}</span>`).join('');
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

  function setupRotationTip() {
    const rotationTip = document.getElementById('rotation-tip');
    const dismissRotationTip = document.getElementById('dismiss-rotation-tip');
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
  }

  return { tofi, districts, spaceKinds, pieces, spaceStyles, number, gold, stateButton, actionButton,
    badge, readout, token, locateButton, locationText, area, lot, square, describeSquare, describeStage, boardPieces, moving, bank, stage, diceMarkup,
    sheetHead, sheetFoot, setupRotationTip };
})();

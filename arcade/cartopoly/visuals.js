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
    { id: 'sprout', piece: 'First Sprout', color: '#26895e', ink: '#92edb3',
      mark: 'M11 22v-8C4 14 1 10 2 5c6 0 10 2 11 7 1-6 5-9 10-10 0 6-3 11-9 12v8z' },
    { id: 'wedge', piece: 'Paprika Wedge', color: '#ba4c38', ink: '#ffab92',
      mark: 'M2 17C6 13 10 7 13 2c5 4 8 9 9 16-5 5-14 6-20-1zm4 1c4 2 10 2 14-1l-1-2c-4 3-8 4-13 3z' },
    { id: 'fries', piece: 'Fry Carton', color: '#c2389e', ink: '#ffabec',
      mark: 'm3 9-1-5 4-1 1 7h2V1h4v9h2l2-8 4 1-2 7h2l-3 12H6L3 9z' },
    { id: 'sack', piece: 'Harvest Sack', color: '#9aa8b7', ink: '#dce6f1',
      mark: 'M9 7 6 2h12l-3 5c3 3 7 6 7 11 0 4-5 4-10 4S2 22 2 18c0-5 4-8 7-11zm0 2h6V7H9z' },
    { id: 'tractor', piece: 'Blue Tractor', color: '#3f62db', ink: '#b6c8ff',
      mark: 'M1 11h3V4h6l3 6h3V5h2v5h4v6h-2a4 4 0 0 0-7 3h-2a5 5 0 0 0-10-1zm5-5v4h5L9 6zM6 15a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm11 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z' },
    { id: 'crown', piece: 'Gilded Crown', color: '#ab781c', ink: '#ffde91',
      mark: 'm1 5 6 5 5-8 5 8 6-5-3 13H4zm3 15h16v3H4z' },
  ].map((piece) => ({ ...piece, art: new URL(`art/pawns/${piece.id}.svg`, document.currentScript.src).href }));
  const pawn = (id) => pieces.find((piece) => piece.id === id) ?? null;
  const pawnArt = (player) => player?.art ? `<img class="pawn-art" src="${player.art}" alt="" draggable="false">` : '';
  const pawnMark = (player) => player?.mark ? `<svg class="pawn-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${player.mark}"/></svg>` : '';
  const pawnStyle = (player) => player?.color ? `--player:${player.color};--player-ink:${player.ink ?? player.color}` : '';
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
  const token = (player) => `<span class="token${player?.id ? ' pawn-token' : ''}" style="${pawnStyle(player)}" ${player?.id ? `data-pawn="${player.id}" title="${player.piece}"` : ''} aria-hidden="true">${pawnArt(player)}</span>`;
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
    const verticalSide = !corner && (column === 1 || column === 9);
    const footer = space.mortgaged ? `<span class="square-lock">${mark('lock')}<span>Loan</span></span>`
      : space.tower ? `<span class="buildings tower">${mark('tower')}</span>`
      : space.sprouts ? `<span class="buildings">${mark('sprout').repeat(space.sprouts)}</span>`
      : space.price ? `<span class="square-price">${number(space.price)}</span>`
      : index === 0 ? '<span class="square-price">+' + number(payout) + '</span>' : '';
    const label = escapeHtml(space.label || space.name).replaceAll('|', '<br> ');
    return `<button class="square ${corner ? 'corner' : verticalSide ? 'vertical-side' : ''} ${space.mortgaged ? 'mortgaged' : ''} ${district ? 'district' : ''}"
      type="button" style="--row:${row};--column:${column};--area:var(--tile-${colourKey}, ${group.color})${owner ? ';' + pawnStyle(owner) : ''}" data-space="${index}"
      ${owner ? `data-owner="${space.owner}" data-owner-pawn="${owner.id}"` : ''}
      ${district ? `data-district="${district}"` : ''} aria-haspopup="dialog">
        <span class="square-visual">${mark(space.art || 'grid', 'square-art')}
          <span class="tile-pawns" aria-hidden="true"></span>
        </span>
        <span class="square-caption">
          <span class="square-name">${label}</span>
          <span class="square-footer">${footer}</span>
          ${space.price || index === 0 ? `<span class="portrait-only portrait-price">${index === 0 ? '+' + number(payout) : number(space.price)}</span>` : ''}
        </span>
        ${owner ? `<span class="square-owner" aria-hidden="true">${pawnMark(owner)}</span>` : ''}
      </button>`;
  }

  function describeSquare(button, space, players, visitors, hidden) {
    const building = space.tower ? 'Spud Tower' : space.sprouts ? space.sprouts + ' Sprouts' : '';
    const names = visitors.map(({ seat }) => players[seat].name).join(', ');
    const overflow = hidden.length ? 'Hidden pawns: ' + hidden.map(({ seat }) => players[seat].name).join(', ') : '';
    const owner = players[space.owner];
    const ownerLabel = owner && 'Owned by ' + owner.name;
    const label = [space.name, (space.tileGroup ?? space.group) && area(space).name, space.price && gold(space.price),
      ownerLabel, space.mortgaged ? 'mortgaged' : building, names && 'On this space: ' + names, overflow].filter(Boolean).join('. ');
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    const tooltip = overflow ? space.name + '. ' + overflow : space.name;
    if (button.title !== tooltip) button.title = tooltip;
    if (owner) button.querySelector('.square-owner').title = ownerLabel;
  }

  const moving = (event) => event.type === 'moved' || event.type === 'compost_entered';
  const moveDuration = 86;
  const minimumPawnSize = 16;
  const counterSize = { width: 14, height: 8 };
  const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
  const overlap = (...boxes) => Math.max(0, Math.min(...boxes.map(box => box.x + box.width)) - Math.max(...boxes.map(box => box.x))) *
    Math.max(0, Math.min(...boxes.map(box => box.y + box.height)) - Math.max(...boxes.map(box => box.y)));

  function pawnSlots(sizes, width, height, columns) {
    const rows = [];
    for (let start = 0; start < sizes.length; start += columns) {
      const items = sizes.slice(start, start + columns);
      const rowWidth = sum(items.map(item => item.width));
      const gap = items.length === 1 ? 0 : Math.min(2, (width - rowWidth) / (items.length - 1));
      rows.push({ items, gap, width: rowWidth + gap * (items.length - 1), height: Math.max(...items.map(item => item.height)) });
    }
    const rowHeight = sum(rows.map(row => row.height));
    const gap = rows.length === 1 ? 0 : Math.min(2, (height - rowHeight) / (rows.length - 1));
    const totalHeight = rowHeight + gap * (rows.length - 1);
    // Only the preceding column and row can cover a pawn. Leave at least 60% visible.
    const intrusion = Math.max(0, -gap) + Math.max(0, ...rows.map(row => -row.gap));
    if (intrusion > 6 || totalHeight > height || rows.some(row => row.width > width || row.items.some(item => item.width > width))) return null;
    let y = (height - totalHeight) / 2;
    const slots = rows.flatMap(row => {
      let x = (width - row.width) / 2;
      const slots = row.items.map(item => {
        const slot = { ...item, x, y: y + (row.height - item.height) / 2 };
        x += item.width + row.gap;
        return slot;
      });
      y += row.height + gap;
      return slots;
    });
    return { slots, intrusion };
  }

  function placePawns(group, own, width, height, preferredSize) {
    for (let count = group.length; count > 0; count--) {
      const hidden = count < group.length;
      const pieces = group.slice(0, count);
      for (let size = preferredSize; size >= minimumPawnSize; size--) {
        const sizes = pieces.map(({ seat }) => {
          const edge = seat === own ? size + (size === minimumPawnSize ? 1 : 3) : size;
          return { width: edge, height: edge };
        });
        let best;
        for (const items of hidden ? [[...sizes, counterSize], sizes] : [sizes]) {
          for (let columns = 1; columns <= items.length; columns++) {
            const layout = pawnSlots(items, width, height, columns);
            if (!layout || (size > minimumPawnSize && layout.intrusion > 0)) continue;
            const slots = layout.slots.slice(0, count);
            let counter = layout.slots[count];
            if (counter && slots.some(slot => overlap(slot, counter))) continue;
            if (hidden && !counter) {
              // On a short tile, tuck the badge below a corner of the pawn row.
              counter = [0, width - counterSize.width].map(x => ({ ...counterSize, x, y: height - counterSize.height }))
                .find(badge => badge.y >= 8 && slots.every((slot, index) => {
                  const above = slots.slice(0, index);
                  const doubleCounted = Math.max(0, ...above.map(other => overlap(slot, badge, other)));
                  const covered = sum(above.map(other => overlap(slot, other))) + overlap(slot, badge) - doubleCounted;
                  return covered <= .4 * slot.width * slot.height;
                }));
              if (!counter) continue;
            }
            const score = layout.intrusion + (counter ? sum(slots.map(slot => overlap(slot, counter))) / 16 : 0);
            if (!best || score < best.score) best = { slots, counter, score };
          }
        }
        if (best) return best;
      }
    }
    return { slots: [], counter: { ...counterSize, x: 0, y: 0 } };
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
    const resize = new ResizeObserver(layout);
    let spaces;
    let players;
    let own;
    let turn;

    function position(node, { x, y, width, height }) {
      Object.assign(node.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
    }

    function layout() {
      const groups = new Map();
      for (const piece of pieces.values()) {
        if (!groups.has(piece.space)) groups.set(piece.space, []);
        groups.get(piece.space).push(piece);
      }
      const preferredSize = Math.min(25, Math.max(minimumPawnSize, Math.round(table.clientWidth * .045)));
      const tiles = Array.from(table.querySelectorAll('.square'), square => {
        const index = Number(square.dataset.space);
        const group = groups.get(index) || [];
        if (square.dataset.occupants !== String(group.length)) square.dataset.occupants = group.length;
        const layer = square.querySelector('.tile-pawns');
        return { index, square, layer, group };
      });
      const sizes = tiles.map(({ group, layer }) => group.length ? layer.getBoundingClientRect() : null);
      for (const [i, { index, square, layer, group }] of tiles.entries()) {
        group.sort((a, b) => Number(b.seat === own) - Number(a.seat === own) ||
          Number(b.seat === turn) - Number(a.seat === turn) || a.seat - b.seat);
        const size = sizes[i];
        const { slots, counter } = size?.width && size.height ?
          placePawns(group, own, Math.floor(size.width), Math.floor(size.height), preferredSize) : { slots: [] };
        for (const [order, { node }] of group.entries()) {
          if (node.parentElement !== layer) layer.append(node);
          node.hidden = !slots[order];
          if (slots[order]) position(node, slots[order]);
          if (node.dataset.pieceSpace !== String(index)) node.dataset.pieceSpace = index;
          node.style.zIndex = 20 - order;
        }
        let badge = layer.querySelector('.pawn-overflow');
        if (counter) {
          if (!badge) {
            badge = document.createElement('span');
            badge.className = 'pawn-overflow';
            layer.append(badge);
          }
          position(badge, counter);
          const count = '+' + (group.length - slots.length);
          if (badge.textContent !== count) badge.textContent = count;
        } else badge?.remove();
        describeSquare(square, spaces[index], players, counter ? group.slice(0, slots.length) : group,
          counter ? group.slice(slots.length) : []);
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
      piece.node.parentElement.append(dot);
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
        if (!step.fade) trail(piece);
        piece.space = step.space;
        layout();
        if (!step.fade) step.sound?.();
        piece.animation = node.animate([{ opacity: step.fade ? .2 : .62 }, { opacity: 1 }],
          { duration: step.fade ? 150 : track.duration, easing: 'ease-out' });
        try { await piece.animation.finished; } catch { return; }
      }
      if (piece.track !== track) return;
      stop(piece);
      piece.space = piece.destination;
      layout();
    }

    function update(boardSpaces, roster, you, current, events = [], sync = false, onStep) {
      spaces = boardSpaces;
      players = roster;
      own = you;
      turn = current;
      for (const layer of table.querySelectorAll('.tile-pawns')) resize.observe(layer);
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
          const node = document.createElement('span');
          node.className = 'board-piece';
          node.dataset.socialPiece = seat;
          node.dataset.pawn = player.id;
          node.style.cssText = pawnStyle(player);
          node.innerHTML = `<span class="pawn-ring"></span>${pawnArt(player)}<span class="pawn-turn"></span>`;
          piece = { seat, player, node, space: destination };
          pieces.set(seat, piece);
        }
        const { node } = piece;
        const path = paths.get(seat);
        node.classList.toggle('is-you', seat === own);
        node.classList.toggle('is-turn', seat === turn);
        const previousDestination = piece.destination;
        const origin = path?.length && !path[0].fade ? path.shift().space : undefined;
        piece.destination = destination;
        if (sync || motion.matches || (piece.track && (origin === undefined
          ? !path?.length && previousDestination !== destination : origin !== previousDestination))) stop(piece);
        if (path?.length && !sync) {
          const duration = Math.min(moveDuration, 1300 / path.length);
          let stepIndex = 0;
          for (const step of path) {
            if (step.fade) continue;
            const index = stepIndex++;
            step.sound = (delay) => onStep?.(seat, index, delay);
          }
          if (motion.matches) {
            piece.space = destination;
            node.animate([{ opacity: .45 }, { opacity: 1 }], 135);
            path.forEach((step, index) => step.sound?.(index * duration / 1000));
          } else {
            if (piece.track) {
              piece.track.steps.push(...path);
              if (seat === own) ownMovement = piece.track.finished;
            } else {
              piece.space = origin ?? piece.space;
              const track = { steps: path, duration };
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

    return { update, locate, dispose() {
      resize.disconnect();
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

  return { tofi, districts, spaceKinds, pieces, pawn, pawnArt, pawnMark, pawnStyle, spaceStyles, number, gold, stateButton, actionButton,
    badge, readout, token, locateButton, locationText, area, lot, square, boardPieces, moving, bank, stage, diceMarkup,
    sheetHead, sheetFoot, setupRotationTip };
})();

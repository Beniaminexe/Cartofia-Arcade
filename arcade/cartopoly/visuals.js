const cartopolyVisuals = (() => {
  const tofi = cartopolyAssetUrl('../../assets/icons/icon-512.png', document.currentScript.src);


  const districts = {
    peel: { name: 'The Peelings', color: '#d9ad86' },
    field: { name: 'The Field', color: '#a8d378' },
    market: { name: 'Market Lane', color: '#ffad73' },
    chip: { name: 'Chip Shop Row', color: '#f98ca6' },
    mash: { name: 'Mash Quarter', color: '#b7a0ff' },
    riviera: { name: 'Rösti Riviera', color: '#6ddedb' },
    golden: { name: 'Golden Fry Heights', color: '#ffda75' },
    gratin: { name: 'Gratin Estate', color: '#8d9fdc' }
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
    { id: 'sprout', piece: 'First Sprout', colourName: 'Green', color: '#1f9d55' },
    { id: 'wedge', piece: 'Paprika Wedge', colourName: 'Red', color: '#e5383b' },
    { id: 'fries', piece: 'Fry Carton', colourName: 'Purple', color: '#8b4fd8' },
    { id: 'sack', piece: 'Harvest Sack', colourName: 'Orange', color: '#f07a1a' },
    { id: 'tractor', piece: 'Blue Tractor', colourName: 'Blue', color: '#2f6fe4' },
    { id: 'crown', piece: 'Gilded Crown', colourName: 'Gold', color: '#f5b800' },
  ].map((piece) => ({ ...piece, alt: cartopolyPawnSkins.altText(piece.id),
    ink: `color-mix(in srgb, ${piece.color} 65%, white)` }));
  const pawn = (id) => pieces.find((piece) => piece.id === id) ?? null;
  const pawnImage = (player, className = '') => player?.id ? cartopolyPawnSkins.markup(player.id, className) : '';
  const pawnStyle = (player) => player?.color ? `--player:${player.color};--player-ink:${player.ink}` : '';
  // Display names and artwork in the Compact board's server order. Board rules come from the snapshot.
  const spaceStyles = [
    { fullName: 'Harvest', shortName: 'Harvest', art: 'harvest', kind: 'corner' },
    { fullName: 'Seed Plot', shortName: 'Seed', art: 'seed-plot', group: 'field' },
    { fullName: 'Spud Luck', shortName: 'Luck 1', art: 'luck', kind: 'luck' },
    { fullName: 'Root Cellar', shortName: 'Cellar', art: 'cellar', group: 'field' },
    { fullName: 'Irrigation Works', shortName: 'Irrigate', art: 'irrigation', kind: 'utility' },
    { fullName: 'Compost Ridge', shortName: 'Ridge', art: 'ridge', group: 'field' },
    { fullName: 'Spud Express – Tractor', shortName: 'Tractor', art: 'tractor', kind: 'transport' },
    { fullName: 'Sack Stall', shortName: 'Sack', art: 'stall', group: 'market' },
    { fullName: 'Stuck in the Compost', shortName: 'Compost', art: 'compost', kind: 'compost' },
    { fullName: 'Weigh Station', shortName: 'Weigh', art: 'scale', group: 'market' },
    { fullName: 'Sorting Levy', shortName: 'Levy', art: 'tax', kind: 'tax' },
    { fullName: "Farmers' Market", shortName: 'Market', art: 'market-stall', group: 'market' },
    { fullName: 'Fryer Alley', shortName: 'Fryer', art: 'fryer', group: 'chip' },
    { fullName: 'Spud Express – Truck', shortName: 'Truck', art: 'truck', kind: 'transport' },
    { fullName: 'Vinegar Square', shortName: 'Vinegar', art: 'vinegar', group: 'chip' },
    { fullName: 'The Chippy', shortName: 'Chippy', art: 'chippy', group: 'chip' },
    { fullName: "Tofi's Picnic", shortName: 'Picnic', art: 'picnic', kind: 'picnic' },
    { fullName: 'Gravy Lane', shortName: 'Gravy', art: 'gravy', group: 'mash' },
    { fullName: "Tofi's Pick", shortName: 'Pick', art: 'pick', kind: 'pick' },
    { fullName: 'Butter Bridge', shortName: 'Butter', art: 'bridge', group: 'mash' },
    { fullName: 'Homelab Datacentre', shortName: 'Homelab', art: 'server', kind: 'utility' },
    { fullName: 'Mash Hall', shortName: 'Mash H.', art: 'hall', group: 'mash' },
    { fullName: 'Spud Express – Train', shortName: 'Train', art: 'train', kind: 'transport' },
    { fullName: 'Gnocchi Terrace', shortName: 'Gnocchi', art: 'terrace', group: 'riviera' },
    { fullName: 'Thrown in the Compost', shortName: 'Thrown', art: 'thrown', kind: 'compost' },
    { fullName: 'Rösti Promenade', shortName: 'Rösti', art: 'promenade', group: 'riviera' },
    { fullName: 'Spud Luck', shortName: 'Luck 2', art: 'luck', kind: 'luck' },
    { fullName: 'Hash Brown Pier', shortName: 'Hash B.', art: 'pier', group: 'riviera' },
    { fullName: 'Crisp Palace', shortName: 'Crisp', art: 'palace', group: 'golden' },
    { fullName: 'Spud Express – Airship', shortName: 'Airship', art: 'airship', kind: 'transport' },
    { fullName: 'Truffle Tower', shortName: 'Truffle', art: 'truffle', group: 'golden' },
    { fullName: 'Golden Fry Plaza', shortName: 'Fry Plz', art: 'plaza', group: 'golden' },
  ];
  // The Grand board (40 spaces) in its server order: the Compact spaces plus 8 new ones.
  const compactStyle = (fullName) => spaceStyles.find(style => style.fullName === fullName);
  const grandStyles = [
    'Harvest', { fullName: 'Skin Alley', shortName: 'Skin', art: 'peeler', group: 'peel' },
    { fullName: "Tofi's Pick", shortName: 'Pick 1', art: 'pick', kind: 'pick' },
    { fullName: 'Peel Street', shortName: 'Peel', art: 'sign', group: 'peel' },
    'Sorting Levy', 'Spud Express – Tractor', 'Seed Plot', { fullName: 'Spud Luck', shortName: 'Luck 1', art: 'luck', kind: 'luck' },
    'Root Cellar', 'Compost Ridge', 'Stuck in the Compost', 'Sack Stall', 'Irrigation Works', 'Weigh Station',
    "Farmers' Market", 'Spud Express – Truck', 'Fryer Alley', { fullName: "Tofi's Pick", shortName: 'Pick 2', art: 'pick', kind: 'pick' },
    'Vinegar Square', 'The Chippy', "Tofi's Picnic", 'Gravy Lane', { fullName: 'Spud Luck', shortName: 'Luck 2', art: 'luck', kind: 'luck' },
    'Butter Bridge', 'Mash Hall', 'Spud Express – Train', 'Gnocchi Terrace', 'Rösti Promenade', 'Homelab Datacentre',
    'Hash Brown Pier', 'Thrown in the Compost', 'Crisp Palace', 'Truffle Tower',
    { fullName: "Tofi's Pick", shortName: 'Pick 3', art: 'pick', kind: 'pick' }, 'Golden Fry Plaza', 'Spud Express – Airship',
    { fullName: 'Spud Luck', shortName: 'Luck 3', art: 'luck', kind: 'luck' },
    { fullName: 'Duchesse Drive', shortName: 'Duchesse', art: 'rosette', group: 'gratin' },
    { fullName: 'Salt Tax', shortName: 'Salt', art: 'salt', kind: 'tax' },
    { fullName: 'Dauphinoise Manor', shortName: 'Manor', art: 'manor', group: 'gratin' },
  ].map(style => typeof style === 'string' ? compactStyle(style) : style);
  const spaceStylesFor = (boardId) => boardId === 'grand' ? grandStyles : spaceStyles;

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const pieceFace = (player) => pawnImage(player, 'piece-face');
  const number = (value) => value.toLocaleString('en-GB');
  const gold = (value) => number(value) + ' G';
  const stateButton = (view, label, style = 'secondary', art = '') =>
    `<button type="button" class="button ${style}" data-view="${view}">${art ? mark(art) : ''}${label}</button>`;
  const actionButton = (action, label, style = 'secondary', art = '') =>
    `<button type="button" class="button ${style}" data-action="${action}">${art ? mark(art) : ''}${label}</button>`;
  const badge = (copy, style = '') => `<span class="tag ${style}">${copy}</span>`;
  const readout = (label, value) => `<div class="readout"><span>${label}</span><strong>${value}</strong></div>`;
  const token = (player) => `<span class="token${player?.id ? ' pawn-token' : ''}" style="${pawnStyle(player)}" ${player?.id ? `data-pawn="${player.id}" title="${player.piece}"` : 'aria-hidden="true"'}>${pieceFace(player)}</span>`;
  const locateButton = (player) => `<button type="button" class="locate-avatar" data-action="locate" aria-label="Find your piece on the board">${token(player)}</button>`;
  const locationText = (space) => space ? `On: ${space.name}` : '';
  const area = (space) => districts[space.tileGroup ?? space.group] || spaceKinds[space.kind] || spaceKinds.corner;
  const spaceColor = (space) => `var(--tile-${space.rulesKind === 'thrown' ? 'thrown' : space.tileGroup ?? space.group ?? space.kind}, ${area(space).color})`;
  const lot = (space) => `<span class="lot-icon" style="--area:${spaceColor(space)}">${mark(space.art || 'grid')}</span>`;

  function spaceRole(space) {
    switch (space.rulesKind ?? space.kind) {
      case 'harvest': case 'corner': return 'GO';
      case 'compost': return 'Jail';
      case 'thrown': return 'Go to Jail';
      case 'picnic': return 'Free Parking';
      case 'card': return ({ spud_luck: 'Chance', tofis_pick: 'Com\u00admu\u00adnity Chest' })[space.deck] ?? '';
      case 'luck': return 'Chance';
      case 'pick': return 'Community Chest';
      case 'tax': return 'Tax';
      case 'transport': return 'Station';
      case 'utility': return 'Utility';
      default: return '';
    }
  }

  function spaceFigure(space) {
    const amount = space.price ?? space.amount;
    if (amount === undefined) return '';
    return ((space.rulesKind ?? space.kind) === 'harvest' || space.kind === 'corner' ? '+' : '') + number(amount);
  }

  // Grid row and column of a space. Each side holds count / 4 spaces from one corner to the next.
  function boardCoordinates(index, count = 32) {
    const side = count / 4;
    const last = side + 1;
    if (index < side) return [last - index, 1];
    if (index < 2 * side) return [1, index - side + 1];
    if (index < 3 * side) return [index - 2 * side + 1, last];
    return [last, 4 * side + 1 - index];
  }

  function square(space, index, players, count = 32) {
    const [row, column] = boardCoordinates(index, count);
    const last = count / 4 + 1;
    const tileGroup = space.tileGroup ?? space.group;
    const district = Object.hasOwn(districts, tileGroup) ? tileGroup : null;
    const owner = players[space.owner];
    const corner = index % (count / 4) === 0;
    const edge = corner ? 'corner' : column === 1 ? 'left' : column === last ? 'right' : row === 1 ? 'top' : 'bottom';
    const status = space.mortgaged ? `<span class="square-lock" aria-hidden="true">${mark('lock')}</span>`
      : space.tower ? `<span class="buildings tower" aria-hidden="true">${mark('tower')}</span>`
      : space.sprouts ? `<span class="buildings" aria-hidden="true">${mark('sprout').repeat(space.sprouts)}</span>` : '';
    const name = space.kind === 'transport' ? space.shortName : space.name;
    const role = spaceRole(space);
    const figure = spaceFigure(space);
    const verticalSide = edge === 'left' || edge === 'right';
    return `<button class="square ${corner ? 'corner' : verticalSide ? 'vertical-side' : ''} ${space.mortgaged ? 'mortgaged' : ''} ${district ? 'district' : ''}"
      type="button" style="--row:${row};--column:${column};--area:${spaceColor(space)}${owner ? ';' + pawnStyle(owner) : ''}" data-space="${index}" data-edge="${edge}" data-kind="${space.kind}"
      ${(space.rulesKind ?? space.kind) === 'harvest' ? 'data-harvest' : ''}
      ${owner ? `data-owner="${space.owner}" data-owner-pawn="${owner.id}"` : ''}
      ${district ? `data-district="${district}"` : ''} aria-haspopup="dialog">
        ${space.price ? '<span class="square-group" aria-hidden="true"></span>' : ''}
        <span class="square-visual">${mark(space.art || 'grid', 'square-art')}
          <span class="tile-pawns"></span>
        </span>
        <span class="square-caption" aria-hidden="true">
          <span class="square-name">${escapeHtml(name)}</span>
          ${role ? `<span class="square-role">${role}</span>` : ''}
          ${figure ? `<span class="square-footer"><span class="square-price">${figure}</span>${status}</span>` : ''}
        </span>
        ${owner ? `<span class="square-owner" aria-hidden="true">${pieceFace(owner)}</span>` : ''}
      </button>`;
  }

  function describeSquare(button, space, players, visitors, hidden) {
    const building = space.tower ? 'Spud Tower' : space.sprouts ? space.sprouts + ' Sprouts' : '';
    const names = visitors.map(({ seat }) => players[seat].name).join(', ');
    const overflow = hidden.length ? 'Hidden pawns: ' + hidden.map(({ seat }) => players[seat].name).join(', ') : '';
    const owner = players[space.owner];
    const ownerLabel = owner && 'Owned by ' + owner.name;
    const figure = spaceFigure(space);
    const label = [space.name, button.querySelector('.square-role')?.textContent.replaceAll('\u00ad', ''), space.rulesGroup || space.group && area(space).name, figure && `${figure} G`,
      ownerLabel, space.mortgaged ? 'mortgaged' : building, names && 'On this space: ' + names, overflow].filter(Boolean).join('. ');
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
  }

  const moving = (event) => event.type === 'moved' || event.type === 'compost_entered';
  // Keep the roll, pause, hop, slide, landing and card timings in sync with cartopoly/server.py.
  const movementTiming = Object.freeze({
    dice: 700, dicePause: 250, diceFace: 80, diceCycle: 230, step: 250, slide: 450, landing: 150, card: 450,
    trail: 320, harvestPause: 250, payout: 1050, notice: 2400, backlog: 6000,
  });
  const movementMs = (ms) => ms * (globalThis.cartopolyTestSpeed ?? 1);
  function movementWait(ms, signal) {
    if (signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        clearTimeout(timer);
        signal.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, movementMs(ms));
      signal.addEventListener('abort', done, { once: true });
    });
  }
  const counterSize = { width: 12, height: 12 };
  const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
  const overlap = (...boxes) => Math.max(0, Math.min(...boxes.map(box => box.x + box.width)) - Math.max(...boxes.map(box => box.x))) *
    Math.max(0, Math.min(...boxes.map(box => box.y + box.height)) - Math.max(...boxes.map(box => box.y)));
  // Keep a pixel of clearance when projected positions land between pixels.
  const coversPoint = (box, x, y) => x >= box.x - 1 && x <= box.x + box.width + 1 &&
    y >= box.y - 1 && y <= box.y + box.height + 1;
  const coversCentre = (slot, blocker) => coversPoint(blocker, slot.x + slot.width / 2, slot.y + slot.height / 2);
  const contains = (outer, inner) => inner.left >= outer.left - .5 && inner.right <= outer.right + .5 &&
    inner.top >= outer.top - .5 && inner.bottom <= outer.bottom + .5;

  function pawnSlots(sizes, width, height, columns, allowStagger, rowAlignment = 0) {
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
    if (totalHeight > height || rows.some(row => row.height > height || row.width > width ||
        row.items.some(item => item.width > width))) return null;
    // Stagger a tight single column to keep more of each pawn visible.
    const stagger = allowStagger && columns === 1 && gap < 0;
    let y = (height - totalHeight) / 2;
    const slots = rows.flatMap((row, index) => {
      let x = stagger ? (index % 2 ? width - row.width : 0)
        : rowAlignment && rows.length > 1 ? (rowAlignment > 0 ? 0 : width - row.width) : (width - row.width) / 2;
      const slots = row.items.map((item, column) => {
        const lean = rowAlignment && rows.length === 1;
        const top = lean ? ((column % 2 === 0) === (rowAlignment > 0) ? height - item.height : 0)
          : y + (row.height - item.height) / 2;
        const slot = { ...item, x, y: top };
        x += item.width + row.gap;
        return slot;
      });
      y += row.height + gap;
      return slots;
    });
    if (slots.some(slot => slot.x < -.01 || slot.y < -.01 || slot.x + slot.width > width + .01 ||
        slot.y + slot.height > height + .01)) return null;
    const intrusion = Math.max(0, -gap) + Math.max(0, ...rows.map(row => -row.gap));
    return { slots, intrusion };
  }

  function pawnCoverage(slots) {
    return Math.max(...slots.map((slot, index) => {
      const above = slots.slice(0, index);
      const areas = above.map(other => overlap(slot, other));
      const shared = above.length === 2 ? overlap(slot, ...above) : 0;
      const total = (sum(areas) - shared) / (slot.width * slot.height);
      return Math.max(total, ...areas.map((area, i) => area /
        Math.min(slot.width * slot.height, above[i].width * above[i].height)));
    }));
  }

  function placePawns(group, width, height, preferredSize, minimumSize, fixedSizes, evaluateLayout) {
    for (let count = group.length; count > 0; count--) {
      const hidden = count < group.length;
      for (let size = preferredSize; size >= minimumSize; size--) {
        const sizes = Array.from({ length: count }, (_, index) => {
          const pawnHeight = fixedSizes
            ? Math.min(fixedSizes[index], Math.max(minimumSize, fixedSizes[index] - (preferredSize - size))) : size;
          return { width: pawnHeight * cartopolyPawnSkins.ratio, height: pawnHeight };
        });
        let best;
        const options = [{ items: sizes, laneWidth: width }];
        if (hidden) {
          options.unshift({ items: [...sizes, counterSize], laneWidth: width });
          if (height >= counterSize.height) {
            const laneWidth = width - counterSize.width;
            options.push({ items: sizes, laneWidth, badge: { ...counterSize, x: laneWidth, y: (height - counterSize.height) / 2 } });
          }
        }
        const stagger = Boolean(fixedSizes) && count > 1 && count <= 3;
        // Try the larger local pawn on either row, without changing which pawn stacks on top.
        if (stagger) options.push({ items: [...sizes].reverse(), laneWidth: width, reverse: true });
        if (evaluateLayout && count <= 3 && !hidden) {
          options.push({ items: sizes, laneWidth: width, lean: 1 }, { items: sizes, laneWidth: width, lean: -1 });
          if (stagger) options.push({ items: [...sizes].reverse(), laneWidth: width, reverse: true, lean: 1 },
            { items: [...sizes].reverse(), laneWidth: width, reverse: true, lean: -1 });
        }
        // Flexible pawns can swap ends of the row to open a lane for the local flag.
        if (evaluateLayout && !fixedSizes && count > 1) {
          options.push(...options.map(option => ({ ...option, reverse: true })));
        }
        for (const { items, laneWidth, badge, reverse, lean } of options) {
          for (let columns = items.length; columns >= 1; columns--) {
            const layout = pawnSlots(items, laneWidth, height, columns, stagger, lean);
            if (!layout) continue;
            const smallest = Math.min(...sizes.map(item => item.width));
            const slots = layout.slots.slice(0, count);
            if (reverse) slots.reverse();
            if (slots.some((slot, index) => slots.slice(0, index).some(blocker => coversCentre(slot, blocker)))) continue;
            const intrusion = stagger || lean ? pawnCoverage(slots) * smallest : layout.intrusion;
            if (intrusion > smallest * .4) continue;
            let counter = badge ?? layout.slots[count];
            if (counter && slots.some(slot => overlap(slot, counter))) continue;
            if (hidden && !counter) {
              // On a short tile, tuck the badge below a corner of the pawn row.
              counter = [0, width - counterSize.width].map(x => ({ ...counterSize, x, y: height - counterSize.height }))
                .find(badge => badge.y >= 8 && slots.every((slot, index) => {
                  const above = slots.slice(0, index);
                  const doubleCounted = Math.max(0, ...above.map(other => overlap(slot, badge, other)));
                  const covered = sum(above.map(other => overlap(slot, other))) + overlap(slot, badge) - doubleCounted;
                  return !coversCentre(slot, badge) && covered <= .4 * slot.width * slot.height;
                }));
              if (!counter) continue;
            }
            const fit = evaluateLayout ? evaluateLayout(slots, counter) : {};
            if (!fit) continue;
            const score = intrusion + (fit.flag && fit.flag.side !== 'above' ? 2 : 0) +
              (counter ? sum(slots.map(slot => overlap(slot, counter))) / 16 : 0);
            if (!best || score < best.score) best = { slots, counter, score, ...fit };
          }
        }
        if (best) return best;
      }
    }
    return { slots: [], counter: { ...counterSize, x: 0, y: 0 } };
  }

  function flagPlacement(slot, zone, width, height, blockers, allowBelow = false) {
    const clamp = (value, start, end) => Math.max(start, Math.min(value, end));
    const center = slot.x + slot.width / 2;
    const middle = slot.y + slot.height / 2;
    const left = zone.x;
    const top = zone.y;
    const right = left + zone.width - width;
    const bottom = top + zone.height - height;
    const attempts = [];
    for (const preferred of [center - width / 2, center - width + 4, center - 4]) {
      const x = clamp(preferred, left, right);
      attempts.push({ side: 'above', x, y: slot.y - height - 4, pointer: clamp(center - x, 4, width - 4) });
      if (allowBelow) attempts.push({ side: 'below', x, y: slot.y + slot.height + 4, pointer: clamp(center - x, 4, width - 4) });
    }
    for (const preferred of [middle - height / 2, slot.y - height + 4, slot.y + slot.height - 4]) {
      const y = clamp(preferred, top, bottom);
      const pointer = clamp(middle - y, 4, height - 4);
      attempts.push({ side: 'left', x: slot.x - width - 3.5, y, pointer });
      attempts.push({ side: 'right', x: slot.x + slot.width + 3.5, y, pointer });
    }
    for (const attempt of attempts) {
      const rect = { ...attempt, width, height };
      if (overlap(rect, zone) >= width * height - .1 && blockers.every(blocker => overlap(rect, blocker) <= .1)) return attempt;
    }
    return null;
  }

  const nameBreaks = {
    Airship: 'Air|ship',
    Butter: 'But|ter',
    Chippy: 'Chip|py',
    Compost: 'Com|post',
    Datacentre: 'Data|centre',
    "Farmers'": "Farm|ers'",
    Gnocchi: 'Gnoc|chi',
    Homelab: 'Home|lab',
    Irrigate: 'Irri|gate',
    Irrigation: 'Irri|ga|tion',
    Market: 'Mar|ket',
    Promenade: 'Prom|e|nade',
    Dauphinoise: 'Dau|phin|oise',
    Duchesse: 'Duch|esse',
    Sorting: 'Sort|ing',
    Station: 'Sta|tion',
    Terrace: 'Ter|race',
    Tractor: 'Trac|tor',
    Truffle: 'Truf|fle',
    Vinegar: 'Vin|e|gar',
  };

  function boardPeek(table, readTile) {
    const lifetime = new AbortController();
    const options = { signal: lifetime.signal };
    const tooltip = document.createElement('div');
    tooltip.className = 'tile-peek';
    tooltip.hidden = true;
    tooltip.setAttribute('aria-hidden', 'true');
    tooltip.innerHTML = '<strong></strong><span></span>';
    document.body.append(tooltip);
    let pending;
    let blockedClick;

    function hide() {
      clearTimeout(pending?.timer);
      pending = null;
      tooltip.hidden = true;
    }

    function show(tile) {
      if (!tile.isConnected || tile.closest('[inert]')) return false;
      const { space, owner } = readTile(Number(tile.dataset.space));
      tooltip.firstElementChild.textContent = space.name;
      const figure = spaceFigure(space);
      tooltip.lastElementChild.textContent = `${figure ? figure + ' G' : 'No price'} · ${owner ?? (space.price ? 'Unowned' : 'No owner')}`;
      tooltip.style.left = tooltip.style.top = '0px';
      tooltip.hidden = false;
      const { width, height } = tooltip.getBoundingClientRect();
      const { left, top, right, bottom } = tile.getBoundingClientRect();
      const viewport = window.visualViewport;
      const minX = (viewport?.offsetLeft ?? 0) + 8;
      const minY = (viewport?.offsetTop ?? 0) + 8;
      const maxX = minX + (viewport?.width ?? innerWidth) - 16;
      const maxY = minY + (viewport?.height ?? innerHeight) - 16;
      const clampTo = (value, min, max) => Math.max(min, Math.min(max, value));
      const fitsBeside = right + 6 + width <= maxX || left - 6 - width >= minX;
      const x = fitsBeside ? (right + 6 + width <= maxX ? right + 6 : left - 6 - width)
        : clampTo((left + right - width) / 2, minX, maxX - width);
      const y = fitsBeside ? clampTo((top + bottom - height) / 2, minY, maxY - height)
        : clampTo(bottom + 6 + height <= maxY ? bottom + 6 : top - 6 - height, minY, maxY - height);
      tooltip.style.left = `${x}px`;
      tooltip.style.top = `${y}px`;
      return true;
    }

    const square = target => target instanceof Element ? target.closest('.square') : null;
    table.addEventListener('pointerover', (event) => {
      const tile = square(event.target);
      if (event.pointerType === 'mouse' && !pending && tile && tile !== square(event.relatedTarget)) show(tile);
    }, options);
    table.addEventListener('pointerout', (event) => {
      const tile = square(event.target);
      if (event.pointerType === 'mouse' && tile && tile !== square(event.relatedTarget)) hide();
    }, options);
    table.addEventListener('pointerdown', (event) => {
      const tile = square(event.target);
      if (!tile || !event.isPrimary || event.button !== 0) return;
      clearTimeout(pending?.timer);
      blockedClick = null;
      const timer = setTimeout(() => {
        if (show(tile)) blockedClick = tile;
      }, 350);
      pending = { timer, id: event.pointerId, x: event.clientX, y: event.clientY };
    }, options);
    window.addEventListener('pointermove', (event) => {
      if (event.pointerId === pending?.id &&
          Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 10) hide();
    }, options);
    for (const type of ['pointerup', 'pointercancel']) {
      window.addEventListener(type, (event) => {
        if (event.pointerId === pending?.id) hide();
      }, options);
    }
    table.addEventListener('contextmenu', (event) => {
      if (square(event.target)) event.preventDefault();
    }, options);
    document.addEventListener('click', (event) => {
      hide();
      const block = blockedClick && event.detail && square(event.target) === blockedClick;
      blockedClick = null;
      if (block) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, { ...options, capture: true });
    window.addEventListener('resize', hide, options);
    window.addEventListener('scroll', hide, { ...options, capture: true });
    window.visualViewport?.addEventListener('resize', hide, options);
    return () => { hide(); lifetime.abort(); tooltip.remove(); };
  }

  function boardPieces(table) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const desktop = matchMedia('(min-width: 1280px) and (orientation: landscape)');
    const phone = matchMedia('(max-width: 680px) and (orientation: portrait)');
    const landscapePhone = matchMedia('(orientation: landscape) and (max-width: 1000px) and (max-height: 500px)');
    const smallScreen = matchMedia('(max-width: 680px), (orientation: landscape) and (max-width: 1000px) and (max-height: 500px)');
    const pieces = new Map();
    const trails = new Set();
    const resize = new ResizeObserver(() => layout());
    const names = new WeakMap();
    const measure = document.createElement('canvas').getContext('2d');
    const labelRange = document.createRange();
    let spaces;
    let players;
    let own;
    let turn;
    let named;
    let fontRevision = 0;
    const disposePeek = boardPeek(table, index => {
      const space = spaces[index];
      return { space, owner: players[space.owner]?.name };
    });
    const refitAfterFonts = () => {
      fontRevision++;
      layout();
    };
    document.fonts.addEventListener('loadingdone', refitAfterFonts);
    const refreshLayout = () => layout();
    document.addEventListener('pawnstylechange', refreshLayout);

    function position(node, { x, y, width, height }) {
      Object.assign(node.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
    }

    function positionName(node, slot, layer, tile, row, column) {
      const x = layer.left + slot.x;
      const y = layer.top + slot.y;
      const last = spaces.length / 4 + 1;
      if (column === 1 || column === last) {
        const distance = column === 1 ? tile.right - x : x + slot.width - tile.left;
        node.style.setProperty('--name-inline', `${distance + 3}px`);
      }
      if (row === 1 || row === last) {
        const distance = row === 1 ? tile.bottom - y : y + slot.height - tile.top;
        node.style.setProperty('--name-block', `${distance + 3}px`);
      }
    }

    function fitName(tile, text, atMinimum = false) {
      const name = tile.querySelector('.square-name');
      const compact = phone.matches || landscapePhone.matches;
      const width = (compact ? name.parentElement : name).getBoundingClientRect().width;
      if (!width) return;
      const style = getComputedStyle(name);
      const base = getComputedStyle(name.parentElement);
      const minimum = parseFloat(base.getPropertyValue('--minimum-name-size'));
      const size = atMinimum ? minimum : parseFloat(base.fontSize);
      const spacing = Math.round((parseFloat(style.letterSpacing) || 0) / parseFloat(style.fontSize) * 10000) / 10000;
      const { fontFamily, fontWeight } = style;
      const key = [text, width, size, minimum, spacing, fontFamily, fontWeight, fontRevision].join('/');
      if (names.get(name) === key) return;
      names.set(name, key);
      const words = text.split(/\s+/);
      function measureAt(fontSize) {
        measure.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
        measure.letterSpacing = `${spacing * fontSize}px`;
      }
      measureAt(size);
      const widest = Math.max(...words.map(word => measure.measureText(word).width));
      const textWidth = desktop.matches ? width - 1 : width;
      const fitted = widest <= textWidth ? size : Math.max(minimum, Math.floor(size * textWidth / widest * 100) / 100);
      const fittedSize = fitted === parseFloat(base.fontSize) ? '' : `${fitted}px`;
      if (name.style.getPropertyValue('--fitted-name-size') !== fittedSize) {
        name.style.setProperty('--fitted-name-size', fittedSize);
      }
      measureAt(fitted);
      // Discretionary hyphens appear only on a line that actually breaks there.
      const label = words.map(word => measure.measureText(word).width > textWidth && Object.hasOwn(nameBreaks, word)
        ? nameBreaks[word].replaceAll('|', '\u00ad') : word).join(' ');
      if (name.textContent !== label) name.textContent = label;
    }

    function fitsLabel(label, tile, zone = tile) {
      if (!label?.getClientRects().length) return true;
      if (label.scrollWidth > label.clientWidth || label.scrollHeight > label.clientHeight) return false;
      const box = label.getBoundingClientRect();
      if (!contains(tile, box) || box.top < zone.top - .5 || box.bottom > zone.bottom + .5) return false;
      labelRange.selectNodeContents(label);
      return [...labelRange.getClientRects()].every(line => contains(tile, line) &&
        line.left >= box.left - .5 && line.right <= box.right + .5);
    }

    const shortGrand = () => desktop.matches && spaces.length === 40 && table.clientWidth < 660;

    // Grand's nine spaces per side need smaller pawns even on a slightly taller laptop.
    function boardScale() {
      if (shortGrand()) return table.clientWidth / 780;
      return spaces.length === 32 && table.clientWidth < 600 ? table.clientWidth / 650 : 1;
    }

    // On a short board, keep a label off its owner's badge and frame.
    function clearsOwner(square, label) {
      const badge = desktop.matches && table.clientWidth < (spaces.length === 40 ? 660 : 650) &&
        square.querySelector('.square-owner')?.getBoundingClientRect();
      if (!badge || !label?.getClientRects().length) return true;
      const tile = square.getBoundingClientRect();
      // A line has about 3px of air above and below its letters, and may use 1px of it.
      const inset = square.clientTop + parseFloat(getComputedStyle(square).getPropertyValue('--owner-frame')) - 1;
      labelRange.selectNodeContents(label);
      return [...labelRange.getClientRects()].every(line => line.top >= tile.top + inset - .5 &&
        line.bottom <= tile.bottom - inset + .5 && (Math.min(line.right, badge.right) - Math.max(line.left, badge.left) <= .5 ||
        Math.min(line.bottom, badge.bottom) - Math.max(line.top, badge.top) <= .5));
    }

    function fitCaption(square, space, shortOnly = false) {
      square.removeAttribute('data-icon-only');
      square.removeAttribute('data-hide-role');
      const caption = square.querySelector('.square-caption');
      const name = square.querySelector('.square-name');
      const role = square.querySelector('.square-role');
      const price = square.querySelector('.square-price');
      const tile = square.getBoundingClientRect();
      const available = () => caption.getBoundingClientRect();
      const inside = () => fitsLabel(name, tile, available()) && fitsLabel(price, tile, available());
      const fits = () => inside() && clearsOwner(square, name) && clearsOwner(square, price) &&
        (!shortGrand() || square.querySelector('.square-visual').offsetHeight >= 10);
      if (phone.matches || landscapePhone.matches) {
        square.setAttribute('data-hide-role', '');
        const owner = square.querySelector('.square-owner');
        const band = square.querySelector('.square-group');
        const clear = (a, b) => !a || !b || overlap(a.getBoundingClientRect(), b.getBoundingClientRect()) <= .1;
        const longEdge = ['top', 'bottom'].includes(square.dataset.edge);
        const labels = landscapePhone.matches && longEdge && !shortOnly ? [space.name, space.shortName] : [space.shortName];
        for (const label of new Set(labels)) {
          for (const atMinimum of [false, true]) {
            fitName(square, label, atMinimum);
            if (inside() && clear(name, band) && clear(name, owner) && clear(name, price) && clear(price, owner)) return;
          }
        }
        square.setAttribute('data-icon-only', '');
        return;
      }
      const text = (shortOnly || space.kind === 'transport') && space.shortName || space.name;
      fitName(square, text);
      if (desktop.matches && [name, role, price].some(label => !fitsLabel(label, tile, available()))) {
        fitName(square, text, true);
      }
      if (!fitsLabel(role, tile, available()) || !clearsOwner(square, role) || (shortOnly && shortGrand())) {
        square.setAttribute('data-hide-role', '');
      }
      if (fits()) return;
      fitName(square, text, true);
      if (fits()) return;
      if (role) {
        square.setAttribute('data-hide-role', '');
        if (fits()) return;
      }
      // Text drawn larger than planned (browser zoom, a "never use font sizes smaller
      // than" setting, older Safari metrics) gets the phone's short name, not a bare icon.
      if (space.shortName && space.shortName !== text) {
        for (const atMinimum of [false, true]) {
          fitName(square, space.shortName, atMinimum);
          if (fits()) return;
        }
      }
      if (inside()) return;
      square.setAttribute('data-icon-only', '');
    }

    function fitOverlayName(square, pawns, keepIcon = true) {
      const name = square.querySelector('.square-name');
      const tile = square.getBoundingClientRect();
      const x0 = tile.left + square.clientLeft;
      const y0 = tile.top + square.clientTop;
      const ownerInset = parseFloat(getComputedStyle(square).getPropertyValue('--owner-frame')) || 0;
      const inset = (keepIcon ? ownerInset : 0) + 2;
      const zone = { left: x0 + inset, top: y0 + inset, right: tile.right - square.clientLeft - inset,
        bottom: tile.bottom - square.clientTop - inset };
      const art = keepIcon && square.dataset.occupants === '0' ? ', .square-art' : '';
      const obstructions = [...pawns, ...[...square.querySelectorAll('.square-price, .square-owner, .build-price' + art)]
        .filter(node => node.checkVisibility({ checkVisibilityCSS: true })).map(node => node.getBoundingClientRect())]
        .filter(rect => overlap(tile, rect) > .1);
      const width = zone.right - zone.left;
      const text = spaces[Number(square.dataset.space)].shortName;
      name.textContent = text.split(' ').map(word => Object.hasOwn(nameBreaks, word)
        ? nameBreaks[word].replaceAll('|', '\u00ad') : word).join(' ');
      names.delete(name);
      square.setAttribute('data-fitted-overlay', '');
      const widths = [width, ...obstructions.flatMap(rect => [rect.left - zone.left - 1, zone.right - rect.right - 1])]
        .filter(size => size >= 8);
      for (const size of new Set(widths)) {
        name.style.setProperty('--fitted-name-width', `${size}px`);
        const box = name.getBoundingClientRect();
        if (name.scrollWidth > name.clientWidth || name.scrollHeight > name.clientHeight) continue;
        const right = zone.right - box.width;
        const bottom = zone.bottom - box.height;
        const middle = (zone.left + right) / 2;
        const xs = [middle, zone.left, right, ...obstructions.flatMap(rect => [rect.left - box.width - 1, rect.right + 1])];
        const ys = [bottom, zone.top, (zone.top + bottom) / 2,
          ...obstructions.flatMap(rect => [rect.top - box.height - 1, rect.bottom + 1])];
        for (const y of ys) {
          for (const x of xs) {
            const slot = { x, y, width: box.width, height: box.height };
            if (x < zone.left || x > right || y < zone.top || y > bottom ||
                obstructions.some(rect => overlap(slot, rect) > .1)) continue;
            name.style.setProperty('--fitted-name-x', `${x - x0}px`);
            name.style.setProperty('--fitted-name-y', `${y - y0}px`);
            if (fitsLabel(name, tile) && [...labelRange.getClientRects()].every(line =>
              obstructions.every(rect => overlap(line, rect) <= .1))) return true;
          }
        }
      }
      square.removeAttribute('data-fitted-overlay');
      return false;
    }

    function layout(indices) {
      const groups = new Map();
      for (const piece of pieces.values()) {
        if (!groups.has(piece.space)) groups.set(piece.space, []);
        groups.get(piece.space).push(piece);
      }
      const compact = table.offsetWidth < 536;
      const preferredSize = Math.min(36, Math.round(table.clientWidth * .06));
      const shrink = boardScale();
      const tiles = indices ? indices.map(index => table.querySelector(`.square[data-space="${index}"]`))
        : [...table.querySelectorAll('.square')];
      // Position the local flag after neighbouring titles and prices are settled.
      const localIndex = pieces.get(own)?.space;
      const localTile = tiles.findIndex(tile => Number(tile.dataset.space) === localIndex);
      if (localTile >= 0) tiles.push(...tiles.splice(localTile, 1));
      for (const square of tiles) {
        const index = Number(square.dataset.space);
        const group = groups.get(index) || [];
        if (square.dataset.occupants !== String(group.length)) square.dataset.occupants = group.length;
        square.removeAttribute('data-pawn-room');
        square.removeAttribute('data-fitted-overlay');
        square.removeAttribute('data-name-instead-of-icon');
        square.removeAttribute('data-name-obstructed');
        fitCaption(square, spaces[index]);

        group.sort((a, b) => Number(b.seat === own) - Number(a.seat === own) ||
          Number(b.seat === turn) - Number(a.seat === turn) || a.seat - b.seat);
        const tile = square.getBoundingClientRect();
        const layer = square.querySelector('.tile-pawns');
        const sizes = desktop.matches ? (group.length >= 3 ? [28, 28] : [40 * shrink, 36 * shrink]) : phone.matches ? [20, 18] : null;
        const fixedSizes = sizes && group.map(({ seat }) => {
          const target = sizes[Number(seat !== own)];
          return desktop.matches ? Math.ceil(target / cartopolyPawnSkins.heightRatio(players[seat].id)) : target;
        });
        const available = () => placeOnTile(index, group, layer, tile, fixedSizes, preferredSize, compact);
        let placement = available();
        const name = square.querySelector('.square-name');
        const crowded = () => placement.slots.length < group.length || overlapsPawns(name, group, placement.badge);
        if (!desktop.matches && placement.slots.length < group.length && (fixedSizes || landscapePhone.matches)) {
          square.setAttribute('data-pawn-room', '');
          placement = available();
        }
        if (shrink < 1 && placement.slots.length < group.length) {
          // A shorter name leaves room for a pawn that would otherwise be hidden.
          fitCaption(square, spaces[index], true);
          placement = available();
        }
        if (landscapePhone.matches && name.getClientRects().length && crowded()) {
          fitCaption(square, spaces[index], true);
          placement = available();
        }
        if (!desktop.matches && name.getClientRects().length && crowded()) {
          square.setAttribute('data-icon-only', '');
          placement = available();
        }
        const price = square.querySelector('.square-price');
        if (!desktop.matches && !square.hasAttribute('data-icon-only') && price && (!fitsLabel(price, tile) ||
            overlapsPawns(price, group, placement.badge, square.querySelector('.square-owner')))) {
          square.setAttribute('data-icon-only', '');
          placement = available();
        }
        if (!desktop.matches && name.getClientRects().length && overlapsPawns(name, group, placement.badge)) {
          square.setAttribute('data-icon-only', '');
          placement = available();
        }
        if (square.hasAttribute('data-pawn-room') && placement.slots.length < group.length) {
          // Without the caption, the normal lane can be wider than the reserved lane on a narrow owned tile.
          square.removeAttribute('data-pawn-room');
          const normal = available();
          if (normal.slots.length > placement.slots.length) placement = normal;
          else {
            square.setAttribute('data-pawn-room', '');
            placement = available();
          }
        }
        const { slots, counter } = placement;
        describeSquare(square, spaces[index], players, counter ? group.slice(0, slots.length) : group,
          counter ? group.slice(slots.length) : []);
      }
      if (phone.matches || landscapePhone.matches) {
        const pawnBounds = [...table.querySelectorAll('.board-piece, .piece-you, .piece-name, .pawn-overflow')]
          .filter(node => node.checkVisibility({ checkVisibilityCSS: true })).map(node => node.getBoundingClientRect());
        // A flag can reach into the next tile, and glyphs can extend outside their line box.
        for (const square of table.querySelectorAll('.square')) {
          const name = square.querySelector('.square-name');
          labelRange.selectNodeContents(name);
          const bounds = [name.getBoundingClientRect(), ...labelRange.getClientRects()];
          const obstructed = bounds.some(box => pawnBounds.some(pawn => overlap(box, pawn) > .1));
          const empty = square.dataset.occupants === '0';
          if ((obstructed && empty) || (tiles.includes(square) && square.hasAttribute('data-icon-only'))) {
            square.setAttribute('data-icon-only', '');
            square.removeAttribute('data-name-obstructed');
            square.removeAttribute('data-name-instead-of-icon');
            if (!fitOverlayName(square, pawnBounds) && empty && fitOverlayName(square, pawnBounds, false)) {
              square.setAttribute('data-name-instead-of-icon', '');
            }
          } else square.toggleAttribute('data-name-obstructed', obstructed);
        }
      }
    }

    function overlapsPawns(label, group, ...markers) {
      labelRange.selectNodeContents(label);
      const lines = label.matches('.square-name') && (phone.matches || landscapePhone.matches)
        ? [label.getBoundingClientRect()] : [...labelRange.getClientRects()];
      const obstructions = [...markers, ...group.flatMap(({ node }) => [node, node.querySelector('.piece-you')])]
        .filter(node => node?.getClientRects().length).map(node => node.getBoundingClientRect());
      return lines.some(line => obstructions.some(rect => overlap(line, rect) > .5));
    }

    function placeOnTile(index, group, layer, tile, fixedSizes, preferredSize, compact) {
      const size = group.length && layer.getBoundingClientRect();
      const [row, column] = boardCoordinates(index, spaces.length);
      let placement = { slots: [] };
      for (const { node } of group) if (node.parentElement !== layer) layer.append(node);
      const flag = group[0]?.seat === own ? group[0].node.querySelector('.piece-you') : null;
      let chooseFlag;
      if (size?.width && size.height) {
        const { width, height } = size;
        const relative = (rect) => ({ x: rect.left - size.left, y: rect.top - size.top, width: rect.width, height: rect.height });
        const zone = relative({ left: tile.left + 1, top: tile.top + 1, width: tile.width - 2, height: tile.height - 2 });
        const square = layer.closest('.square');
        const owner = square.querySelector('.square-owner');
        const ownership = owner && relative(owner.getBoundingClientRect());
        const labels = [...square.querySelectorAll('.square-name, .square-role, .square-footer')].flatMap(label => {
          if (!label.getClientRects().length) return [];
          labelRange.selectNodeContents(label);
          return [...labelRange.getClientRects()].map(relative);
        });
        const price = square.querySelector('.square-price');
        const priceZone = price?.getClientRects().length ? relative(price.getBoundingClientRect()) : null;
        const name = square.querySelector('.square-name');
        const nameZone = (phone.matches || landscapePhone.matches) && name.getClientRects().length
          ? relative(name.getBoundingClientRect()) : null;
        const flagWidth = flag?.offsetWidth || 23;
        const flagHeight = flag?.offsetHeight || 12;
        // Small tiles can use the inner edge of the track to clear every pawn.
        const extension = flagWidth + 4;
        const inward = square.dataset.edge || ({ 0: 'bottom', 8: 'left', 16: 'top', 24: 'right' }[index]);
        const extend = edge => ['left', 'right'].includes(edge)
          ? { ...zone, width: zone.width + extension, x: zone.x - (edge === 'right' ? extension : 0) }
          : { ...zone, height: zone.height + extension, y: zone.y - (edge === 'bottom' ? extension : 0) };
        const corner = square.classList.contains('corner');
        const crowdedSide = smallScreen.matches && square.classList.contains('vertical-side') && group.length >= 3;
        const flagSpaces = corner
          ? [extend(column === 1 ? 'left' : 'right'), extend(row === 1 ? 'top' : 'bottom')]
          : [extend(inward), ...(crowdedSide ? [extend('top'), extend('bottom')] : [])];
        const adjacent = flag && (corner || crowdedSide) ? [index - 1, index + 1].flatMap(next => {
          const tile = table.querySelector(`.square[data-space="${(next + spaces.length) % spaces.length}"]`);
          return [...tile.querySelectorAll('.square-price, .square-owner, .square-name, .square-art, .board-piece')]
            .filter(node => node.checkVisibility({ checkVisibilityCSS: true })).map(node => relative(node.getBoundingClientRect()));
        }) : [];
        const extendedFlag = (slot, blockers) => flagSpaces.reduce((found, space) => found ||
          flagPlacement(slot, space, flagWidth, flagHeight, [...blockers, ...adjacent], true), null);
        const allowBelow = smallScreen.matches || shortGrand();
        chooseFlag = (slots, counter, strict) => {
          if (!flag) return null;
          const blockers = [...slots.slice(1), ...labels, priceZone, counter, ownership].filter(Boolean);
          return flagPlacement(slots[0], zone, flagWidth, flagHeight, blockers, allowBelow) ||
            (smallScreen.matches && extendedFlag(slots[0], blockers)) ||
            (!strict && (smallScreen.matches ? extendedFlag(slots[0], [...slots.slice(1), priceZone, ownership].filter(Boolean))
              : flagPlacement(slots[0], zone, flagWidth, flagHeight, [], false)));
        };
        const turnIndex = group.findIndex(({ seat }) => seat === turn);
        const clearTurnMark = (slots, counter) => {
          const current = slots[turnIndex];
          if (current && [...slots.slice(0, turnIndex), counter].some(blocker =>
            blocker && coversPoint(blocker, current.x + current.width - 4, current.y + 4))) return null;
          return {};
        };
        const evaluateLayout = desktop.matches || flag || nameZone || turnIndex !== -1 ? (slots, counter) => {
          if (!clearTurnMark(slots, counter)) return null;
          if (nameZone && [...slots, counter].filter(Boolean).some(slot => overlap(slot, nameZone) > .1)) return null;
          if (desktop.matches && [...slots, counter].filter(Boolean).some(slot => [...labels, ownership].filter(Boolean)
            .some(blocker => overlap(slot, blocker) > .1))) return null;
          const flagPos = chooseFlag(slots, counter, true);
          return !flag || flagPos ? { flag: flagPos } : null;
        } : undefined;
        const preferred = fixedSizes && Math.max(...fixedSizes);
        let minimum = preferred;
        if (desktop.matches && group.length <= 3) {
          minimum = group.length === 3 ? 18 : 22 * boardScale();
          if (shortGrand()) minimum = (group.length === 3 ? 17 : 19) * boardScale();
        }
        if (phone.matches && group.length === 3) minimum = 15;
        placement = fixedSizes
          ? placePawns(group, width, height, preferred, minimum, fixedSizes, evaluateLayout)
          : placePawns(group, width, height, preferredSize, compact ? 12 : 16, null, evaluateLayout);
        const important = turnIndex + 1;
        if (desktop.matches && group.length > 3 && placement.slots.length < important) {
          placement = placePawns(group, width, height, preferred, 22, fixedSizes, evaluateLayout);
        }
        const localPawns = phone.matches ? group.length : Math.max(1, important);
        if (!desktop.matches && flag && placement.slots.length < localPawns) {
          const compactFit = fixedSizes
            ? placePawns(group, width, height, preferred, minimum, fixedSizes, clearTurnMark)
            : placePawns(group, width, height, preferredSize, compact ? 12 : 16, null, clearTurnMark);
          if (compactFit.slots.length > placement.slots.length) {
            const flagPosition = chooseFlag(compactFit.slots, compactFit.counter, false);
            if (flagPosition || !priceZone || !placement.slots.length) placement = { ...compactFit, flag: flagPosition };
          }
        }
      }
      const { slots, counter } = placement;
      if (!desktop.matches && flag && !placement.flag && slots[0] && slots.every(slot => slot.width === slots[0].width)) {
        // Leave clear space above the local pawn for its flag.
        const highest = slots.reduce((best, slot, order) => slot.y < slots[best].y ? order : best, 0);
        [slots[0], slots[highest]] = [slots[highest], slots[0]];
      }
      if (flag && slots[0]) {
        const slot = slots[0];
        const top = Math.min(...slots.map(({ y }) => y));
        const position = placement.flag || chooseFlag(slots, counter, false) ||
          { x: slot.x + (slot.width - 23) / 2, y: top - 16, side: 'above', pointer: 11.5 };
        const ownNode = group[0].node;
        ownNode.dataset.youSide = position.side;
        ownNode.style.setProperty('--you-x', `${position.x - slot.x}px`);
        ownNode.style.setProperty('--you-y', `${position.y - slot.y}px`);
        ownNode.style.setProperty('--you-pointer', `${position.pointer}px`);
      }
      for (const [order, { node }] of group.entries()) {
        node.hidden = !slots[order];
        const slot = slots[order];
        if (slot) {
          position(node, slot);
          positionName(node, slot, size, tile, row, column);
        }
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
      return { slots, counter, badge };
    }

    function stop(piece) {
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
      dot.animate([{ opacity: 1 }, { opacity: 0, scale: .7 }], movementMs(movementTiming.trail)).finished.finally(() => {
        dot.remove();
        trails.delete(dot);
      }).catch(() => {});
    }

    async function travel({ seat, origin, destination, space }, direction, signal, onStep) {
      const piece = pieces.get(seat);
      if (!piece || signal.aborted) return;
      const { node } = piece;
      const slide = space !== undefined;
      const end = slide ? space : destination;
      const size = spaces.length;
      const count = slide ? 1 : ((end - origin) * direction + size) % size;
      if (!motion.matches) node.dataset.moving = '';
      for (let step = 1; step <= count && !motion.matches; step++) {
        const next = slide ? end : (origin + direction * step + size) % size;
        const previous = piece.space;
        const from = node.getBoundingClientRect();
        if (!slide) trail(piece);
        piece.space = next;
        layout([previous, next]);
        const to = node.getBoundingClientRect();
        const x = from.left - to.left + (from.width - to.width) / 2;
        const y = from.bottom - to.bottom;
        const arc = Math.min(13, Math.max(6, Math.hypot(x, y) * .24));
        const translation = (x, y) => `translate(${x}px, ${y}px)`;
        const keyframes = slide ? [{ transform: translation(x, y) }, { transform: 'none' }] : [
          { transform: translation(x, y), offset: 0 },
          { transform: translation(x / 2, y / 2 - arc), offset: .47 },
          { transform: 'scale(1.09, .89)', offset: .84 },
          { transform: 'none', offset: 1 },
        ];
        piece.animation = node.animate(keyframes, {
          id: slide ? 'pawn-slide' : 'pawn-hop',
          duration: movementMs(slide ? movementTiming.slide : movementTiming.step),
          easing: slide ? 'ease-in-out' : 'linear',
        });
        const cancel = () => piece.animation.cancel();
        signal.addEventListener('abort', cancel, { once: true });
        try { await piece.animation.finished; }
        catch { stop(piece); return; }
        finally { signal.removeEventListener('abort', cancel); }
        if (!slide) {
          const pause = onStep(next, step - 1);
          if (pause) await pause;
          if (signal.aborted) return;
        }
      }
      if (signal.aborted) return;
      delete node.dataset.moving;
      if (piece.space !== end) {
        const previous = piece.space;
        piece.space = end;
        layout([previous, end]);
      }
      const tile = node.closest('.square');
      tile.dataset.landing = '';
      await movementWait(motion.matches ? 0 : movementTiming.landing, signal);
      delete tile.dataset.landing;
    }

    function update(boardSpaces, roster, you, current) {
      spaces = boardSpaces;
      players = roster;
      own = you;
      turn = current;
      resize.observe(table);
      for (const layer of table.querySelectorAll('.tile-pawns')) resize.observe(layer);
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
          const presentation = `${pieceFace(player)}<span class="piece-you">YOU</span><span class="piece-name">${escapeHtml(player.name)}</span>`;
          node.innerHTML = `<span class="pawn-ring"></span>${presentation}<span class="pawn-turn"></span>`;
          piece = { seat, player, node, space: destination };
          pieces.set(seat, piece);
        }
        const { node } = piece;
        if (piece.player.name !== player.name) node.querySelector('.piece-name').textContent = player.name;
        piece.player = player;
        node.classList.toggle('is-you', seat === own);
        node.classList.toggle('is-turn', seat === turn);
        piece.space = destination;
      }
      const location = own == null ? null : players[own]?.space;
      for (const square of table.querySelectorAll('.square')) {
        square.classList.toggle('is-your-space', location === Number(square.dataset.space));
      }
      layout();
    }

    function locate() {
      const node = pieces.get(own)?.node;
      if (!node) return;
      // Explicit activation can bring the piece into view on a scrolled phone.
      node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      const ring = node.querySelector('.pawn-ring');
      ring.getAnimations().filter((animation) => animation.id === 'locate-piece').forEach((animation) => animation.cancel());
      const steady = '0 0 0 3px #fff, 0 0 0 5px #1c2331';
      const flash = ring.animate(motion.matches ? [{ boxShadow: steady }] : [
        { boxShadow: '0 0 0 3px #fff, 0 0 14px 7px var(--player)' },
        { boxShadow: '0 0 0 2px #fff, 0 0 8px var(--player)' },
        { boxShadow: '0 0 0 3px #fff, 0 0 14px 7px var(--player)', offset: .54 },
        { boxShadow: '0 0 0 2px var(--player), 0 0 5px var(--player)' },
      ], 880);
      flash.id = 'locate-piece';
    }

    function cueTurn() {
      const node = pieces.get(own)?.node;
      if (!node || motion.matches) return;
      const face = node.querySelector('.piece-face');
      const flag = node.querySelector('.piece-you');
      for (const part of [face, flag]) part.getAnimations().forEach((animation) => animation.cancel());
      const glow = getComputedStyle(face).filter;
      const brightness = (level, offset) => ({ filter: `${glow} brightness(${level})`, offset });
      face.animate([brightness(1, 0), brightness(1.4, .43), brightness(1, .63), brightness(1.25, .82), brightness(1, 1)],
        { duration: 540, easing: 'ease-in-out' }).id = 'piece-turn-pulse';
      flag.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.7)', offset: .43 }, { filter: 'brightness(1)' }],
        { duration: 540, easing: 'ease-in-out' }).id = 'piece-turn-flag';
    }

    function showName(event) {
      const target = event.target.closest('.board-piece');
      const next = target && table.contains(target) && target !== named ? target : null;
      named?.removeAttribute('data-name-open');
      named = next;
      named?.setAttribute('data-name-open', '');
      if (next) event.stopPropagation();
    }

    document.addEventListener('click', showName, true);
    return { update, travel, locate, cueTurn, dispose() {
      disposePeek();
      document.removeEventListener('click', showName, true);
      document.fonts.removeEventListener('loadingdone', refitAfterFonts);
      document.removeEventListener('pawnstylechange', refreshLayout);
      resize.disconnect();
      for (const piece of pieces.values()) stop(piece);
      for (const dot of trails) dot.getAnimations().forEach((animation) => animation.cancel());
    } };
  }

  function bank() {
    return `<div class="bank">
      <div class="bank-content">
        <div class="board-wordmark">Cartopoly</div>
        <div class="banker">
          <div class="bank-medallion"><img src="${tofi}" alt="Tofi, the banker" width="512" height="512"></div>
          <div class="bank-name">Tofi’s Bank</div>
        </div>
        <button type="button" class="deck deck-luck" data-view="luck" aria-label="Spud Luck cards (Chance)">
          <span class="deck-art">${mark('luck')}</span><strong>Spud Luck</strong><span>Chance</span>
        </button>
        <button type="button" class="deck deck-pick" data-view="pick" aria-label="Tofi’s Pick cards (Community Chest)">
          <span class="deck-art">${mark('pick')}</span><strong>Tofi’s Pick</strong><span>Community Chest</span>
        </button>
      </div>
      <div class="doubles-notice board-doubles" aria-hidden="true"></div>
      <div class="board-focus"></div>
    </div>`;
  }

  function boardFocus(space, index, label, chair, last, players, own) {
    const group = space?.tileGroup ?? space?.group;
    const district = districts[group];
    const role = space && spaceRole(space);
    const band = district ? (space.rulesGroup || district.name) : role === 'GO' ? `${role} ${spaceFigure(space)}` : role;
    const owner = players[space?.owner];
    const visitors = players.filter((player) => player.space === index).map((player) =>
      `<span class="spotlight-pawn${player === chair ? ' is-turn' : ''}" style="${pawnStyle(player)}" title="${escapeHtml(player.name)}">
        ${player.index === own ? '<span class="spotlight-you">YOU</span>' : ''}${pieceFace(player)}</span>`).join('');
    const spotlight = space ? `<button type="button" class="board-spotlight" data-action="inspect" data-inspect="${index}" aria-haspopup="dialog">
      <span class="spotlight-band"${district ? ` data-district="${group}" style="--spotlight-band:${spaceColor(space)}"` : ''}>${escapeHtml(band || space.name)}</span>
      <span class="spotlight-copy"><span class="spotlight-label">${label}</span>
        <strong class="spotlight-name">${escapeHtml(space.name)}</strong>
        <span class="spotlight-row"><span>Price</span><strong>${space.price ? gold(space.price) : '—'}</strong></span>
        <span class="spotlight-row"><span>Owner</span><strong${owner ? ` class="spotlight-owner" style="${pawnStyle(owner)}"` : ''}>${owner ? escapeHtml(owner.index === own ? 'You' : owner.name) : space.price ? 'Bank' : '—'}</strong></span>
        <span class="spotlight-row"><span>Standing here</span><span class="spotlight-pawns">${visitors || '—'}</span></span>
      </span></button>` : '';
    return `${spotlight}
      <div class="board-turn">${chair ? `${token(chair)}<span><strong style="${pawnStyle(chair)}">${escapeHtml(chair.name)}</strong>’s turn</span>` : 'Match complete'}</div>
      <p class="board-last">${escapeHtml(last)}</p>`;
  }

  function groupKey(spaces) {
    // List only the groups on the board being played.
    const present = new Set(spaces?.map(space => space.tileGroup ?? space.group));
    const onBoard = Object.fromEntries(Object.entries(districts).filter(([key]) => !spaces || present.has(key)));
    const groups = { ...onBoard, transport: { ...spaceKinds.transport, name: 'Stations' },
      utility: { ...spaceKinds.utility, name: 'Utilities' } };
    return `<div class="district-key" aria-label="Title groups">${Object.entries(groups).map(([key, group]) =>
      `<span data-district="${key}" style="--area:var(--tile-${key}, ${group.color})"><i aria-hidden="true"></i>${group.name}</span>`).join('')}</div>`;
  }

  function stage(spaces, players) {
    const rim = ['top', 'right', 'bottom', 'left', 'top-left', 'top-right', 'bottom-right', 'bottom-left']
      .map(side => `<span class="board-rim-accent" data-rim-side="${side}" aria-hidden="true"></span>`).join('');
    return `<section class="stage" aria-labelledby="board-label">
        <h2 class="sr-only" id="board-label">${spaces.length === 40 ? 'Grand' : 'Compact'} board</h2>
        <div class="board" id="table-board" data-spaces="${spaces.length}" style="--side-spaces:${spaces.length / 4 - 1}">${bank()}${
          spaces.map((space, index) => square(space, index, players, spaces.length)).join('')}${rim}</div>
      </section>`;
  }

  const facePips = [[], [4], [2, 6], [2, 4, 6], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]];

  function diceMarkup(values) {
    return values.map((value) => `<span class="die">${Array.from({ length: 9 }, (_, pip) =>
      `<i${facePips[value].includes(pip) ? ' class="pip"' : ''}></i>`).join('')}</span>`).join('');
  }

  function setDiceFaces(dice, values) {
    for (const [index, die] of [...dice.querySelectorAll('.die')].entries()) {
      const pips = facePips[values[index]];
      for (const [pip, dot] of [...die.children].entries()) dot.classList.toggle('pip', pips.includes(pip));
    }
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

  return { tofi, districts, spaceKinds, pieces, pawn, pawnImage, pawnStyle, pieceFace, spaceStyles, spaceStylesFor, number, gold, stateButton, actionButton,
    badge, readout, token, locateButton, locationText, area, lot, square, boardPieces, boardFocus, moving, groupKey, stage, spaceRole, spaceColor,
    diceMarkup, setDiceFaces, sheetHead, sheetFoot, movementTiming, movementMs, movementWait };
})();

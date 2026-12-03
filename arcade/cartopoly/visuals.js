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
    { id: 'sprout', piece: 'First Sprout', colourName: 'Mint', color: '#00e7b0',
      mark: 'M11 22v-8C4 14 1 10 2 5c6 0 10 2 11 7 1-6 5-9 10-10 0 6-3 11-9 12v8z' },
    { id: 'wedge', piece: 'Paprika Wedge', colourName: 'Vermilion', color: '#ff583c',
      mark: 'M2 17C6 13 10 7 13 2c5 4 8 9 9 16-5 5-14 6-20-1zm4 1c4 2 10 2 14-1l-1-2c-4 3-8 4-13 3z' },
    { id: 'fries', piece: 'Fry Carton', colourName: 'Magenta', color: '#ed4eba',
      mark: 'm3 9-1-5 4-1 1 7h2V1h4v9h2l2-8 4 1-2 7h2l-3 12H6L3 9z' },
    { id: 'sack', piece: 'Harvest Sack', colourName: 'Ice Blue', color: '#a4ebff',
      mark: 'M9 7 6 2h12l-3 5c3 3 7 6 7 11 0 4-5 4-10 4S2 22 2 18c0-5 4-8 7-11zm0 2h6V7H9z' },
    { id: 'tractor', piece: 'Blue Tractor', colourName: 'Cobalt', color: '#527bff',
      mark: 'M1 11h3V4h6l3 6h3V5h2v5h4v6h-2a4 4 0 0 0-7 3h-2a5 5 0 0 0-10-1zm5-5v4h5L9 6zM6 15a4 4 0 1 1 0 8 4 4 0 0 1 0-8zm11 2a3 3 0 1 1 0 6 3 3 0 0 1 0-6z' },
    { id: 'crown', piece: 'Gilded Crown', colourName: 'Gold', color: '#ffda38',
      mark: 'm1 5 6 5 5-8 5 8 6-5-3 13H4zm3 15h16v3H4z' },
  ];
  const pawn = (id) => pieces.find((piece) => piece.id === id) ?? null;
  const pawnMark = (player) => player?.mark ? `<svg class="pawn-mark" viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="${player.mark}"/></svg>` : '';
  const pawnStyle = (player) => player?.color ? `--player:${player.color};--player-ink:${player.color}` : '';
  // Display artwork in the Compact board's server order. Board rules come from the snapshot.
  const spaceStyles = [
    {"art": "harvest", "kind": "corner"},
    {"art": "seed-plot", "group": "field"},
    {"art": "luck", "kind": "luck"},
    {"art": "cellar", "group": "field"},
    {"art": "irrigation", "kind": "utility"},
    {"art": "ridge", "group": "field"},
    {"art": "tractor", "kind": "transport"},
    {"art": "stall", "group": "market"},
    {"art": "compost", "kind": "compost"},
    {"art": "scale", "group": "market"},
    {"art": "tax", "kind": "tax"},
    {"art": "market-stall", "group": "market"},
    {"art": "fryer", "group": "chip"},
    {"art": "truck", "kind": "transport"},
    {"art": "vinegar", "group": "chip"},
    {"art": "chippy", "group": "chip"},
    {"art": "picnic", "kind": "picnic"},
    {"art": "gravy", "group": "mash"},
    {"art": "pick", "kind": "pick"},
    {"art": "bridge", "group": "mash"},
    {"art": "server", "kind": "utility"},
    {"art": "hall", "group": "mash"},
    {"art": "train", "kind": "transport"},
    {"art": "terrace", "group": "riviera"},
    {"art": "thrown", "kind": "compost"},
    {"art": "promenade", "group": "riviera"},
    {"art": "luck", "kind": "luck"},
    {"art": "pier", "group": "riviera"},
    {"art": "palace", "group": "golden"},
    {"art": "airship", "kind": "transport"},
    {"art": "truffle", "group": "golden"},
    {"art": "plaza", "group": "golden"},
  ];

  const escapeHtml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[char]);
  const pieceFace = (player) => `<span class="piece-face" aria-hidden="true">${pawnMark(player)}</span>`;
  const number = (value) => value.toLocaleString('en-GB');
  const gold = (value) => number(value) + ' G';
  const stateButton = (view, label, style = 'secondary', art = '') =>
    `<button type="button" class="button ${style}" data-view="${view}">${art ? mark(art) : ''}${label}</button>`;
  const actionButton = (action, label, style = 'secondary', art = '') =>
    `<button type="button" class="button ${style}" data-action="${action}">${art ? mark(art) : ''}${label}</button>`;
  const badge = (copy, style = '') => `<span class="tag ${style}">${copy}</span>`;
  const readout = (label, value) => `<div class="readout"><span>${label}</span><strong>${value}</strong></div>`;
  const token = (player) => `<span class="token${player?.id ? ' pawn-token' : ''}" style="${pawnStyle(player)}" ${player?.id ? `data-pawn="${player.id}" title="${player.piece}"` : ''} aria-hidden="true">${player?.id ? pieceFace(player) : ''}</span>`;
  const locateButton = (player) => `<button type="button" class="locate-avatar" data-action="locate" aria-label="Find your piece on the board">${token(player)}</button>`;
  const locationText = (space) => space ? `On: ${space.name}` : '';
  const area = (space) => districts[space.tileGroup ?? space.group] || spaceKinds[space.kind] || spaceKinds.corner;
  const spaceColor = (space) => `var(--tile-${space.rulesKind === 'thrown' ? 'thrown' : space.tileGroup ?? space.group ?? space.kind}, ${area(space).color})`;
  const lot = (space) => `<span class="lot-icon" style="--area:${spaceColor(space)}">${mark(space.art || 'grid')}</span>`;

  function spaceRole(space, payout) {
    switch (space.rulesKind ?? space.kind) {
      case 'harvest': case 'corner': return `GO +${number(payout)}`;
      case 'compost': return 'Jail';
      case 'thrown': return 'Go to Jail';
      case 'picnic': return 'Free Parking';
      case 'card': return ({ spud_luck: 'Chance', tofis_pick: 'Community Chest' })[space.deck] ?? '';
      case 'luck': return 'Chance';
      case 'pick': return 'Community Chest';
      case 'tax': return 'Tax';
      case 'transport': return 'Station';
      case 'utility': return 'Utility';
      default: return '';
    }
  }

  function boardCoordinates(index) {
    if (index < 8) return [9 - index, 1];
    if (index < 16) return [1, index - 7];
    if (index < 24) return [index - 15, 9];
    return [9, 33 - index];
  }

  function square(space, index, players, payout) {
    const [row, column] = boardCoordinates(index);
    const tileGroup = space.tileGroup ?? space.group;
    const district = Object.hasOwn(districts, tileGroup) ? tileGroup : null;
    const owner = players[space.owner];
    const corner = index % 8 === 0;
    const edge = corner ? 'corner' : column === 1 ? 'left' : column === 9 ? 'right' : row === 1 ? 'top' : 'bottom';
    const status = space.mortgaged ? `<span class="square-lock" aria-hidden="true">${mark('lock')}</span>`
      : space.tower ? `<span class="buildings tower" aria-hidden="true">${mark('tower')}</span>`
      : space.sprouts ? `<span class="buildings" aria-hidden="true">${mark('sprout').repeat(space.sprouts)}</span>` : '';
    const name = space.kind === 'transport' ? space.name.split(/\s[–—·]\s/).at(-1) : space.name;
    const role = spaceRole(space, payout);
    const verticalSide = edge === 'left' || edge === 'right';
    return `<button class="square ${corner ? 'corner' : verticalSide ? 'vertical-side' : ''} ${space.mortgaged ? 'mortgaged' : ''} ${district ? 'district' : ''}"
      type="button" style="--row:${row};--column:${column};--area:${spaceColor(space)}${owner ? ';' + pawnStyle(owner) : ''}" data-space="${index}" data-edge="${edge}"
      ${owner ? `data-owner="${space.owner}" data-owner-pawn="${owner.id}"` : ''}
      ${district ? `data-district="${district}"` : ''} aria-haspopup="dialog">
        ${space.price ? '<span class="square-group" aria-hidden="true"></span>' : ''}
        <span class="square-visual">${mark(space.art || 'grid', 'square-art')}
          <span class="tile-pawns" aria-hidden="true"></span>
        </span>
        <span class="square-caption">
          <span class="square-name">${escapeHtml(name)}</span>
          ${role ? `<span class="square-role">${role}</span>` : ''}
          ${space.price ? `<span class="square-footer"><span class="square-price">${number(space.price)}</span>${status}</span>` : ''}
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
    const label = [space.name, button.querySelector('.square-role')?.textContent, space.rulesGroup || space.group && area(space).name, space.price && gold(space.price),
      ownerLabel, space.mortgaged ? 'mortgaged' : building, names && 'On this space: ' + names, overflow].filter(Boolean).join('. ');
    if (button.getAttribute('aria-label') !== label) button.setAttribute('aria-label', label);
    const tooltip = overflow ? space.name + '. ' + overflow : space.name;
    if (button.title !== tooltip) button.title = tooltip;
    if (owner) button.querySelector('.square-owner').title = ownerLabel;
  }

  const moving = (event) => event.type === 'moved' || event.type === 'compost_entered';
  const moveDuration = 86;
  const counterSize = { width: 12, height: 12 };
  const sum = (numbers) => numbers.reduce((total, number) => total + number, 0);
  const overlap = (...boxes) => Math.max(0, Math.min(...boxes.map(box => box.x + box.width)) - Math.max(...boxes.map(box => box.x))) *
    Math.max(0, Math.min(...boxes.map(box => box.y + box.height)) - Math.max(...boxes.map(box => box.y)));
  const contains = (outer, inner) => inner.left >= outer.left - .5 && inner.right <= outer.right + .5 &&
    inner.top >= outer.top - .5 && inner.bottom <= outer.bottom + .5;

  function pawnSlots(sizes, width, height, columns, allowStagger) {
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
    if (totalHeight > height || rows.some(row => row.width > width || row.items.some(item => item.width > width))) return null;
    // Stagger a tight single column to keep more of each disc visible.
    const stagger = allowStagger && columns === 1 && gap < 0;
    let y = (height - totalHeight) / 2;
    const slots = rows.flatMap((row, index) => {
      let x = stagger ? (index % 2 ? width - row.width : 0) : (width - row.width) / 2;
      const slots = row.items.map(item => {
        const slot = { ...item, x, y: y + (row.height - item.height) / 2 };
        x += item.width + row.gap;
        return slot;
      });
      y += row.height + gap;
      return slots;
    });
    const intrusion = Math.max(0, -gap) + Math.max(0, ...rows.map(row => -row.gap));
    return { slots, intrusion };
  }

  function threePawnCoverage(slots) {
    return Math.max(...slots.map((slot, index) => {
      const above = slots.slice(0, index);
      const areas = above.map(other => overlap(slot, other));
      const shared = above.length === 2 ? overlap(slot, ...above) : 0;
      const total = (sum(areas) - shared) / (slot.width * slot.height);
      return Math.max(total, ...areas.map((area, i) => area / Math.min(slot.width, above[i].width) ** 2));
    }));
  }

  function placePawns(group, width, height, preferredSize, minimumSize, fixedSizes) {
    for (let count = group.length; count > 0; count--) {
      const hidden = count < group.length;
      for (let size = preferredSize; size >= minimumSize; size--) {
        const sizes = Array.from({ length: count }, (_, index) => {
          const diameter = fixedSizes?.[index] ?? size;
          return { width: diameter, height: diameter };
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
        const trio = fixedSizes?.length === 3 && count === 3;
        // Try the larger local pawn on either row, without changing which pawn stacks on top.
        if (trio) options.push({ items: [...sizes].reverse(), laneWidth: width, reverse: true });
        for (const { items, laneWidth, badge, reverse } of options) {
          for (let columns = 1; columns <= items.length; columns++) {
            const layout = pawnSlots(items, laneWidth, height, columns, trio);
            if (!layout) continue;
            const smallest = Math.min(...sizes.map(item => item.width));
            const slots = layout.slots.slice(0, count);
            if (reverse) slots.reverse();
            const intrusion = trio ? threePawnCoverage(slots) * smallest : layout.intrusion;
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
                  return covered <= .4 * slot.width * slot.height;
                }));
              if (!counter) continue;
            }
            const score = intrusion + (counter ? sum(slots.map(slot => overlap(slot, counter))) / 16 : 0);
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

  const nameBreaks = {
    Butter: 'But|ter',
    Compost: 'Com|post',
    Datacentre: 'Data|centre',
    "Farmers'": "Farm|ers'",
    Gnocchi: 'Gnoc|chi',
    Homelab: 'Home|lab',
    Irrigation: 'Irri|ga|tion',
    Market: 'Mar|ket',
    Promenade: 'Prom|e|nade',
    Sorting: 'Sort|ing',
    Station: 'Sta|tion',
    Terrace: 'Ter|race',
    Tractor: 'Trac|tor',
    Vinegar: 'Vin|e|gar',
  };

  function boardPieces(table) {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const desktop = matchMedia('(min-width: 1280px) and (orientation: landscape)');
    const phone = matchMedia('(max-width: 680px) and (orientation: portrait)');
    const pieces = new Map();
    const trails = new Set();
    const resize = new ResizeObserver(layout);
    const names = new WeakMap();
    const measure = document.createElement('canvas').getContext('2d');
    const labelRange = document.createRange();
    let spaces;
    let players;
    let own;
    let turn;
    let named;

    function position(node, { x, y, width, height }) {
      Object.assign(node.style, { left: x + 'px', top: y + 'px', width: width + 'px', height: height + 'px' });
    }

    function positionName(node, slot, layer, tile, row, column) {
      const x = layer.left + slot.x;
      const y = layer.top + slot.y;
      if (column === 1 || column === 9) {
        const distance = column === 1 ? tile.right - x : x + slot.width - tile.left;
        node.style.setProperty('--name-inline', `${distance + 3}px`);
      }
      if (row === 1 || row === 9) {
        const distance = row === 1 ? tile.bottom - y : y + slot.height - tile.top;
        node.style.setProperty('--name-block', `${distance + 3}px`);
      }
    }

    function fitName(tile, atMinimum = false) {
      const name = tile.querySelector('.square-name');
      const width = name.getBoundingClientRect().width;
      if (!width) return;
      const style = getComputedStyle(name);
      const base = getComputedStyle(name.parentElement);
      const size = atMinimum ? 10 : parseFloat(base.fontSize);
      const minimum = atMinimum ? 10 : parseFloat(base.getPropertyValue('--minimum-name-size'));
      const spacing = Math.round((parseFloat(style.letterSpacing) || 0) / parseFloat(style.fontSize) * 10000) / 10000;
      const { fontFamily, fontWeight } = style;
      const key = [width, size, minimum, spacing, fontFamily, fontWeight].join('/');
      const saved = names.get(name);
      if (saved?.key === key) return;
      const text = saved?.text ?? name.textContent;
      names.set(name, { key, text });
      const words = text.split(/\s+/);
      function measureAt(fontSize) {
        measure.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
        measure.letterSpacing = `${spacing * fontSize}px`;
      }
      measureAt(size);
      const widest = Math.max(...words.map(word => measure.measureText(word).width));
      const fitted = widest <= width ? size : Math.max(minimum, Math.floor(size * width / widest * 100) / 100);
      const fittedSize = fitted === size ? '' : `${fitted}px`;
      if (name.style.getPropertyValue('--fitted-name-size') !== fittedSize) {
        name.style.setProperty('--fitted-name-size', fittedSize);
      }
      measureAt(fitted);
      // Discretionary hyphens appear only on a line that actually breaks there.
      const label = words.map(word => measure.measureText(word).width > width && Object.hasOwn(nameBreaks, word)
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

    function fitCaption(square) {
      square.removeAttribute('data-icon-only');
      square.removeAttribute('data-hide-role');
      square.removeAttribute('data-hide-price');
      fitName(square);
      const caption = square.querySelector('.square-caption');
      const name = square.querySelector('.square-name');
      const role = square.querySelector('.square-role');
      const price = square.querySelector('.square-price');
      const tile = square.getBoundingClientRect();
      const available = () => caption.getBoundingClientRect();
      if (!fitsLabel(role, tile, available())) square.setAttribute('data-hide-role', '');
      if (!fitsLabel(price, tile, available())) square.setAttribute('data-hide-price', '');
      if (fitsLabel(name, tile, available())) return;
      fitName(square, true);
      if (fitsLabel(name, tile, available())) return;
      if (role) {
        square.setAttribute('data-hide-role', '');
        if (fitsLabel(name, tile, available())) return;
      }
      if (price) {
        square.setAttribute('data-hide-price', '');
        if (fitsLabel(name, tile, available())) return;
      }
      square.setAttribute('data-icon-only', '');
      square.removeAttribute('data-hide-price');
    }

    function layout() {
      const groups = new Map();
      for (const piece of pieces.values()) {
        if (!groups.has(piece.space)) groups.set(piece.space, []);
        groups.get(piece.space).push(piece);
      }
      const compact = table.clientWidth < 536;
      const preferredSize = Math.min(36, Math.round(table.clientWidth * .06));
      const minimums = desktop.matches ? [30, 26] : phone.matches ? [20, 18] : null;
      for (const square of table.querySelectorAll('.square')) {
        const index = Number(square.dataset.space);
        const group = groups.get(index) || [];
        if (square.dataset.occupants !== String(group.length)) square.dataset.occupants = group.length;
        fitCaption(square);

        group.sort((a, b) => Number(b.seat === own) - Number(a.seat === own) ||
          Number(b.seat === turn) - Number(a.seat === turn) || a.seat - b.seat);
        const tile = square.getBoundingClientRect();
        const layer = square.querySelector('.tile-pawns');
        const fixedSizes = minimums && group.length <= 3
          ? group.map(({ seat }) => minimums[Number(seat !== own)]) : null;
        const available = () => placeOnTile(index, group, layer, tile, fixedSizes, preferredSize, compact);
        let placement = available();
        const name = square.querySelector('.square-name');
        if (name.getClientRects().length && (placement.slots.length < group.length ||
            overlapsPawns(name, group, placement.badge))) {
          square.setAttribute('data-icon-only', '');
          square.removeAttribute('data-hide-price');
          placement = available();
        }
        const { slots, counter, badge } = placement;
        const price = square.querySelector('.square-price');
        if (price?.getClientRects().length && (!fitsLabel(price, tile) ||
            overlapsPawns(price, group, badge, square.querySelector('.square-owner')))) {
          square.setAttribute('data-hide-price', '');
        }
        describeSquare(square, spaces[index], players, counter ? group.slice(0, slots.length) : group,
          counter ? group.slice(slots.length) : []);
      }
    }

    function overlapsPawns(label, group, ...markers) {
      labelRange.selectNodeContents(label);
      const lines = [...labelRange.getClientRects()];
      const obstructions = [...markers, ...group.flatMap(({ node }) => [node, node.querySelector('.piece-you')])]
        .filter(Boolean).map(node => node.getBoundingClientRect());
      return lines.some(line => obstructions.some(rect => overlap(line, rect) > .5));
    }

    function placeOnTile(index, group, layer, tile, fixedSizes, preferredSize, compact) {
      const size = group.length && layer.getBoundingClientRect();
      const [row, column] = boardCoordinates(index);
      let placement = { slots: [] };
      if (size?.width && size.height) {
        const { width, height } = size;
        placement = fixedSizes
          ? placePawns(group, width, height, fixedSizes[0], fixedSizes[0], fixedSizes)
          : placePawns(group, width, height, preferredSize, compact ? 12 : 15);
      }
      const { slots, counter } = placement;
      if (group[0]?.seat === own && slots[0] && slots.every(slot => slot.width === slots[0].width)) {
        // Keep the YOU flag clear of the other pieces when there is more than one row.
        const lowest = slots.reduce((best, slot, order) => slot.y > slots[best].y ? order : best, 0);
        [slots[0], slots[lowest]] = [slots[lowest], slots[0]];
      }
      for (const [order, { node }] of group.entries()) {
        if (node.parentElement !== layer) layer.append(node);
        node.hidden = !slots[order];
        const slot = slots[order];
        if (slot) {
          position(node, slot);
          positionName(node, slot, size, tile, row, column);
          if (order === 0 && group[0].seat === own) {
            const flag = node.querySelector('.piece-you');
            const halfWidth = flag.offsetWidth / 2;
            const center = size.left + slot.x + slot.width / 2;
            const left = tile.left + halfWidth + 1;
            const right = tile.right - halfWidth - 1;
            const shift = Math.max(left, Math.min(center, right)) - center;
            // Keep the flag text within its tile, including during the turn bounce.
            const top = tile.top + 7;
            const overlap = Math.max(0, top + flag.offsetHeight + 1 - size.top - slot.y);
            flag.style.setProperty('--you-flag-shift', `${shift}px`);
            flag.style.setProperty('--you-flag-overlap', `${overlap}px`);
          }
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
      resize.observe(table);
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
          const presentation = `${pieceFace(player)}<span class="piece-you">YOU</span><span class="piece-name">${escapeHtml(player.name)}</span>`;
          node.innerHTML = `<span class="pawn-ring"></span>${presentation}<span class="pawn-turn"></span>`;
          piece = { seat, player, node, space: destination };
          pieces.set(seat, piece);
        }
        const { node } = piece;
        if (piece.player.name !== player.name) node.querySelector('.piece-name').textContent = player.name;
        piece.player = player;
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
      face.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(1.4)', offset: .43 },
        { filter: 'brightness(1)' }, { filter: 'brightness(1.25)', offset: .82 }, { filter: 'brightness(1)' }],
        { duration: 540, easing: 'ease-in-out' }).id = 'piece-turn-pulse';
      flag.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-5px)', offset: .43 }, { transform: 'translateY(0)' }],
        { duration: 540, easing: 'ease-in-out' }).id = 'piece-turn-bounce';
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
    return { update, locate, cueTurn, dispose() {
      document.removeEventListener('click', showName, true);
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
      <div class="board-focus"></div>
    </div>`;
  }

  function boardFocus(space, index, label, chair, last, payout) {
    const role = space && (spaceRole(space, payout) || space.rulesGroup || districts[space.group]?.name);
    const spotlight = space ? `<button type="button" class="board-spotlight" data-action="inspect" data-inspect="${index}" aria-haspopup="dialog">
      <span class="spotlight-icon" style="--area:${spaceColor(space)}">${mark(space.art || 'grid')}</span>
      <span class="spotlight-copy"><span class="spotlight-label">${label}</span>
        <strong class="spotlight-name">${escapeHtml(space.name)}</strong>
        ${role ? `<span class="spotlight-role">${escapeHtml(role)}</span>` : ''}</span></button>` : '';
    return `${spotlight}
      <div class="board-turn">${chair ? `${token(chair)}<span><strong>${escapeHtml(chair.name)}</strong>’s turn</span>` : 'Match complete'}</div>
      <p class="board-last">${escapeHtml(last)}</p>`;
  }

  function groupKey() {
    const groups = { ...districts, transport: { ...spaceKinds.transport, name: 'Stations' },
      utility: { ...spaceKinds.utility, name: 'Utilities' } };
    return `<div class="district-key" aria-label="Title groups">${Object.entries(groups).map(([key, group]) =>
      `<span data-district="${key}" style="--area:var(--tile-${key}, ${group.color})"><i aria-hidden="true"></i>${group.name}</span>`).join('')}</div>`;
  }

  function stage(spaces, players, payout) {
    return `<section class="stage" aria-labelledby="board-label">
        <h2 class="sr-only" id="board-label">Compact board</h2>
        <div class="board" id="table-board">${bank()}${spaces.map((space, index) => square(space, index, players, payout)).join('')}</div>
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

  return { tofi, districts, spaceKinds, pieces, pawn, pawnMark, pawnStyle, pieceFace, spaceStyles, number, gold, stateButton, actionButton,
    badge, readout, token, locateButton, locationText, area, lot, square, boardPieces, boardFocus, moving, groupKey, stage, spaceRole, spaceColor,
    diceMarkup, sheetHead, sheetFoot };
})();

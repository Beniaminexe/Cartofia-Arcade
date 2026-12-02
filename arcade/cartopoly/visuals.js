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
  const token = (player, seat) => `<span class="token"${seat === undefined ? '' : ` data-social-piece="${seat}"`} style="--player:${player.color}" title="${player.piece}" aria-hidden="true">${mark(player.token)}</span>`;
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
    const people = players.filter((player) => !player.bankrupt && player.space === index);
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
        <span class="square-visual">${mark(space.art || 'grid', 'square-art')}
          ${people.length ? `<span class="token-stack">${people.map((player) => token(player, players.indexOf(player))).join('')}</span>` : ''}
        </span>
        <span class="square-name">${label}</span>
        <span class="square-footer">${footer}${owner ? `<i style="--owner:${owner.color}"></i>` : ''}</span>
        ${space.price ? `<span class="portrait-only portrait-price">${number(space.price)}</span>` : ''}
      </button>`;
  }

  function describeSquare(button, space, index, players) {
    const building = space.tower ? 'Spud Tower' : space.sprouts ? space.sprouts + ' Sprouts' : '';
    const visitors = players.filter((player) => !player.bankrupt && player.space === index);
    const names = document.createElement('span');
    names.textContent = visitors.map((player) => player.name).join(', ');
    button.setAttribute('aria-label', [space.name, (space.tileGroup ?? space.group) && area(space).name,
      space.mortgaged ? 'mortgaged' : building, names.textContent && 'On this space: ' + names.textContent]
      .filter(Boolean).join('. '));
    const ownerMark = button.querySelector('.square-footer > i');
    if (ownerMark) {
      names.textContent = players[space.owner].name;
      ownerMark.title = 'Owned by ' + names.textContent;
    }
  }

  function describeStage(stage, spaces, players) {
    for (const [index, button] of stage.querySelectorAll('.square').entries()) {
      describeSquare(button, spaces[index], index, players);
    }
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
    badge, readout, token, area, lot, square, describeSquare, describeStage, bank, stage, diceMarkup,
    sheetHead, sheetFoot, setupRotationTip };
})();

const cartopolyRooms = (() => {
  const scene = document.getElementById('scene');
  const presets = [['quick', 'Quick'], ['classic', 'Classic'], ['party', 'Party'], ['custom', 'Custom']];
  const endModes = [['round_limit', 'Round limit'], ['last_standing', 'Last player standing']];
  const seatKeys = new WeakMap();
  let lobbyCode;
  let seated;
  const compactLobby = matchMedia('(max-width: 680px), (orientation: landscape) and (max-width: 1000px) and (max-height: 500px)');

  function updateIdentity(home, identity, savedCode) {
    home.querySelector('.room-identity').hidden = !identity;
    home.querySelector('.room-guest').hidden = !identity?.guest;
    home.querySelector('.room-signed-in').hidden = Boolean(identity?.guest);
    home.querySelector('#room-identity-name').textContent = identity?.name ?? '';
    const avatar = home.querySelector('.room-avatar');
    const avatarUrl = identity?.user?.avatar_url;
    if (avatar.dataset.url !== (avatarUrl ?? '')) {
      avatar.dataset.url = avatarUrl ?? '';
      avatar.replaceChildren();
      if (avatarUrl) {
        const image = document.createElement('img');
        image.alt = '';
        image.addEventListener('error', () => image.remove());
        image.src = avatarUrl;
        avatar.append(image);
      }
    }
    avatar.dataset.initials = (identity?.name ?? '').trim().split(/\s+/).slice(0, 2).map(part => part[0] ?? '').join('').toUpperCase();
    const field = home.querySelector('.room-guest [name="name"]');
    if (identity?.guest && document.activeElement !== field) field.value = identity.name;
    home.querySelector('.room-rejoin').hidden = !savedCode;
    home.querySelector('.room-rejoin-code').textContent = savedCode ? `Table ${savedCode}` : '';
  }

  const art = (piece) => cartopolyAssetUrl('art/pawns-v3/crew/' + piece + '.svg');
  const sorts = [['wins', 'Wins'], ['richest_finish', 'Richest finish'], ['fastest_win', 'Fastest win']];
  let homeData;

  function closeHome() {
    homeData?.stop();
    homeData = null;
    document.querySelector('.cp-shortcuts')?.remove();
  }

  function tabs(label, options, key) {
    return `<div class="cp-tabs" role="tablist" aria-label="${label}" data-filter="${key}">
      ${options.map(([value, text], i) => `<button role="tab" data-value="${value}" id="filter-${value}"
        aria-controls="cp-ranks" aria-selected="${i === 0}" tabindex="${i ? -1 : 0}">${text}</button>`).join('')}
    </div>`;
  }

  function track() {
    const spaces = [['field', 'seed-plot'], ['market', 'wedge'], ['chip', 'chippy'],
      ['mash', 'fries'], ['riviera', 'pier'], ['golden', 'sprout']];
    return `<div class="cp-track" aria-hidden="true">${spaces.map(([group, id], i) =>
      `<span style="--district:${cartopolyVisuals.districts[group].color}">${i % 2
        ? `<img src="${art(id)}" alt="">` : mark(id)}</span>`).join('')}</div>`;
  }

  function guide() {
    return [
      ['tractor', 'Roll & move', 'Move clockwise by the dice total. Collect 165 G when you reach or pass Harvest.'],
      ['sack', 'Buy & trade', 'Buy a street or let it go to auction. Trade titles and gold to complete a colour group.'],
      ['sprout', 'Build & collect', 'Build Sprouts and Spud Towers on a clear set. Other players pay rent when they land there.'],
      ['crown', 'Win the game', 'Be the last player standing or have the highest net worth after the final round. Ties share the win.'],
    ].map(([id, title, text]) => `<li><img loading="lazy" src="${art(id)}" alt="" width="58" height="62">
      <div><h3>${title}</h3><p>${text}</p></div></li>`).join('');
  }

  function home(identity, prefillCode = '', savedCode) {
    const code = /^[a-z0-9]{4}$/i.test(prefillCode) ? prefillCode.toUpperCase() : '';
    const existing = scene.querySelector('.room-home');
    if (existing) {
      updateIdentity(existing, identity, savedCode);
      homeData.identify(identity);
      homeData.own(savedCode);
      const field = existing.querySelector('#join-room [name="code"]');
      if (!field.value) field.value = code;
      return;
    }
    const shortcuts = document.createElement('nav');
    shortcuts.className = 'cp-shortcuts';
    shortcuts.setAttribute('aria-label', 'Cartopoly');
    shortcuts.innerHTML = `<a href="#my-stats">${mark('coin')}My stats</a>
      <a href="#leaderboard">${mark('trophy')}Leaderboard</a>
      <button type="button" class="room-help-link" aria-haspopup="dialog">${mark('compass')}How to play</button>`;
    document.querySelector('.page-head').append(shortcuts);
    shortcuts.querySelector('.room-help-link').onclick = () => document.getElementById('room-help').showModal();
    // Jump without changing the invite URL or polluting browser history.
    shortcuts.querySelectorAll('a').forEach(link => link.onclick = event => {
      event.preventDefault();
      const section = scene.querySelector(link.hash);
      section.focus({ preventScroll: true });
      section.scrollIntoView({ block: 'start' });
    });
    scene.innerHTML = `<div class="room-home">
      <section class="room-rejoin cp-deed" hidden>
        <div><h2>Rejoin your table</h2><p class="room-rejoin-code"></p></div>
        <button type="button" class="button primary" id="rejoin-table">Rejoin</button>
      </section>
      <div class="cp-column">
        <section class="cp-play cp-deed" aria-labelledby="play-title">
          <header><h2 id="play-title">Play</h2><span class="dice" aria-hidden="true">${cartopolyVisuals.diceMarkup([5, 3])}</span>${track()}</header>
          <div class="cp-controls">
            <div class="cp-create">
              <button type="button" class="button primary" id="create-room">Create room</button>
              <button type="button" class="button" id="practice">Practice vs bots</button>
              <select aria-label="Number of practice bots" id="bot-count">
                ${cartopolyVisuals.pieces.slice(1).map((_, i) => `<option value="${i+1}" ${i === 1 ? 'selected' : ''}>${i+1} bot${i ? 's' : ''}</option>`).join('')}
              </select>
            </div>
            <form id="join-room">
              <label for="cp-code">Room code</label>
              <input id="cp-code" name="code" type="text" maxlength="4" minlength="4" pattern="[A-Za-z0-9]{4}"
                placeholder="Room code" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
              <button class="button" type="submit">Join</button>
              <button class="button" type="submit" name="spectate">Watch</button>
            </form>
            <div class="cp-player">
              <div class="room-identity" hidden>
                <span class="room-avatar" aria-hidden="true"></span>
                <p class="room-signed-in">Playing as <strong id="room-identity-name"></strong></p>
                <form class="room-guest" hidden>
                  <label>Playing as <input name="name" type="text" maxlength="20" autocomplete="off" required></label>
                  <button type="submit" class="button">Save</button>
                </form>
              </div>
            </div>
          </div>
        </section>
        <section class="cp-deed cp-open" aria-labelledby="open-title">
          <header><h2 id="open-title">${mark('grid')}Open tables</h2><span id="cp-table-count"></span></header>
          <div class="cp-body" id="cp-tables"></div>
        </section>
      </div>
      <div class="cp-column">
        <section class="cp-deed" id="my-stats" aria-labelledby="stats-title" tabindex="-1">
          <header><h2 id="stats-title">${mark('coin')}My stats</h2>
            <select id="stats-preset" aria-label="Stats by preset" hidden><option value="totals">All presets</option>
              ${presets.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
            </select>
          </header><div class="cp-body" id="cp-stats"></div>
        </section>
        <section class="cp-deed" id="leaderboard" aria-labelledby="rank-title" tabindex="-1">
          <header><h2 id="rank-title">${mark('trophy')}Leaderboard</h2><span>Top 10</span></header>
          ${tabs('Leaderboard preset', presets, 'preset')}${tabs('Rank by', sorts, 'sort')}
          <div class="cp-body" id="cp-ranks" role="tabpanel" tabindex="0"></div>
        </section>
      </div>
      <section class="cp-deed cp-wide" id="achievements" aria-labelledby="awards-title">
        <header><h2 id="awards-title">${mark('rosette')}Achievements</h2>
          <button id="cp-expand" aria-expanded="false" aria-controls="cp-awards" hidden>View all</button></header>
        <div class="cp-body" id="cp-awards"></div>
      </section>
      <section class="cp-deed cp-wide" id="how-to-play" aria-labelledby="guide-title">
        <header><h2 id="guide-title">${mark('compass')}How to play</h2>
          <button type="button" id="cp-rules" aria-haspopup="dialog">Full rules</button></header>
        <ol>${guide()}</ol>
      </section>
    </div>`;
    updateIdentity(scene, identity, savedCode);
    const create = () => cartopolyClient.openTable({ type: 'create_room' });
    const enter = (code, spectate) => cartopolyClient.openTable({ type: 'join_room', code, spectate });
    scene.querySelector('#create-room').onclick = create;
    scene.querySelector('#practice').onclick = () => cartopolyClient.openTable({ type: 'create_room' },
      Number(scene.querySelector('#bot-count').value));
    scene.querySelector('#rejoin-table').onclick = () => cartopolyClient.rejoinSavedTable();
    scene.querySelector('#cp-rules').onclick = shortcuts.querySelector('.room-help-link').onclick;
    const join = scene.querySelector('#join-room');
    join.elements.code.value = code;
    join.onsubmit = event => {
      event.preventDefault();
      enter(join.elements.code.value.toUpperCase(), event.submitter?.name === 'spectate');
    };
    const guest = scene.querySelector('.room-guest');
    guest.onsubmit = event => {
      event.preventDefault();
      const name = guest.elements.name.value.trim();
      if (name) cartopolyClient.setGuestName(name);
    };
    homeData = cartopolyLobbyData(scene.querySelector('.room-home'), create, enter);
    homeData.identify(identity);
    homeData.own(savedCode);
  }

  function autoRounds(room) {
    return [20, 20, 20, 20, 15, 12, 12][room.seats.filter(Boolean).length];
  }

  function updateStart(table, room) {
    const start = table.querySelector('#start-match');
    start.disabled = !room.can_start;
    const yourSeat = room.seats[room.you_seat];
    table.querySelector('#room-start-status').textContent = !yourSeat && !room.you_host ? 'You are watching as a spectator.'
      : room.start_blocker?.message
        ?? (room.you_host ? 'Everyone is ready to play.' : 'Waiting for the host to start the match.');
  }

  // Presets are starting points: picking one fills in every rule, and the host can
  // still change any rule afterwards. The server names the result: if the rules
  // match a preset exactly it is that preset, otherwise "custom" (own leaderboard).
  const styleCards = [
    ['quick', 'Quick', 'clock', 'Rounds and market events'],
    ['classic', 'Classic', 'tower', 'Last tycoon standing'],
    ['party', 'Party', 'festival', 'Speed die, 12 wild rounds']
  ];
  // The board is a free choice under every style and never makes the rules "custom".
  const boards = [
    ['compact', 'Compact · 32', 'Quicker laps around 32 spaces', 18],
    ['grand', 'Grand · 40', 'The full 40-space loop', 22],
  ];
  const boardOf = (rules) => boards.find(([key]) => key === (rules.board ?? 'compact')) ?? boards[0];
  let rulesDraft = null;
  let rulesTimer = null;
  let rulesBase = null;

  function ruleSwitch(name, icon, title, help) {
    return `<label class="rule-row rule-switch"><span class="rule-icon">${mark(icon)}</span>
      <span class="rule-text"><strong>${title}</strong><small>${help}</small></span>
      <input type="checkbox" role="switch" name="${name}"><span class="switch" aria-hidden="true"></span></label>`;
  }

  function ruleStepper(name, icon, title, fewer, more) {
    return `<div class="rule-row" data-rule="${name}"><span class="rule-icon">${mark(icon)}</span>
      <span class="rule-text"><strong>${title}</strong><small data-help></small></span>
      <span class="stepper"><button type="button" data-step="${name}" data-dir="-1" aria-label="${fewer}">−</button>
      <output data-value aria-live="polite"></output>
      <button type="button" data-step="${name}" data-dir="1" aria-label="${more}">+</button></span></div>`;
  }

  function buildRules(form, canEdit) {
    form.dataset.host = String(canEdit);
    form.innerHTML = `<div class="style-cards" role="radiogroup" aria-label="Game style">
        ${styleCards.map(([key, label, icon, blurb]) => `<label class="style-card" data-style="${key}">
          <input type="radio" name="preset" value="${key}"><span class="style-face">
          <span class="style-icon">${mark(icon)}</span><strong>${label}</strong><small>${blurb}</small></span></label>`).join('')}
      </div>
      <p class="rules-edited" hidden><span class="edited-badge">Edited</span><span class="edited-text"></span>
        <button type="button" class="link-button" data-reset hidden></button></p>
      <div class="rule-list">
        <div class="rule-row"><span class="rule-icon">${mark('grid')}</span>
          <span class="rule-text"><strong>Board</strong><small data-board-help></small></span>
          <span class="segments">${boards.map(([value, label]) => `<label><input type="radio" name="board"
            value="${value}"><span>${label}</span></label>`).join('')}</span></div>
        <div class="rule-row"><span class="rule-icon">${mark('trophy')}</span>
          <span class="rule-text"><strong>Game ends</strong><small data-ends-help></small></span>
          <span class="segments">${endModes.map(([value, caption]) => `<label><input type="radio" name="end_mode"
            value="${value}"><span>${value === 'round_limit' ? 'Rounds' : 'Last one standing'}</span></label>`).join('')}</span></div>
        ${ruleStepper('round_limit', 'clock', 'Rounds', 'Fewer rounds', 'More rounds')}
        ${ruleStepper('dealt_properties', 'pick', 'Titles dealt each', 'Fewer titles', 'More titles')}
        ${ruleSwitch('twist', 'coin', 'Market events', 'Prices swing every round')}
        ${ruleSwitch('turn_timer', 'clock', '45-second turns', 'Keeps the game moving')}
        ${ruleSwitch('speed_die', 'luck', 'Speed die', 'An extra die for faster laps')}
      </div>
      <p class="rules-note">${canEdit ? '<span class="rules-saved" role="status"></span>' : 'The host picks the rules.'}</p>`;
    for (const field of form.querySelectorAll('input, button')) field.disabled = !canEdit;
    if (!canEdit) return;
    const send = (message) => cartopolyClient.send({ type: 'set_settings', ...message });
    const queue = () => {
      clearTimeout(rulesTimer);
      form.querySelector('.rules-saved').textContent = 'Saving…';
      rulesTimer = setTimeout(() => {
        rulesTimer = null;
        const { board, end_mode, round_limit, twist, dealt_properties, turn_timer, speed_die } = rulesDraft;
        send({ preset: 'custom', settings: { board, end_mode, round_limit, twist, dealt_properties, turn_timer, speed_die } });
      }, 250);
    };
    form.onchange = (event) => {
      const { name, value, checked } = event.target;
      if (name === 'preset') {
        clearTimeout(rulesTimer);
        rulesTimer = null;
        rulesDraft = null;
        rulesBase = value;
        form.querySelector('.rules-saved').textContent = 'Saving…';
        send({ preset: value });
        return;
      }
      const draft = rulesDraft;
      if (name === 'board') {
        draft.board = value;
        if (form.room.preset !== 'custom' && rulesTimer === null) {
          // Keep the chosen style: only the board changes.
          form.querySelector('.rules-saved').textContent = 'Saving…';
          syncRules(form, form.room, draft);
          send({ preset: form.room.preset, settings: { board: value } });
          return;
        }
      }
      if (name === 'end_mode') {
        draft.end_mode = value;
        if (value === 'last_standing') draft.round_limit = null;
      }
      if (name === 'twist') draft.twist = checked ? 'market' : 'classic';
      if (name === 'turn_timer') draft.turn_timer = checked ? 45 : null;
      if (name === 'speed_die') draft.speed_die = checked;
      syncRules(form, form.room, draft);
      queue();
    };
    form.onclick = (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      const draft = rulesDraft;
      if (button.dataset.reset !== undefined) {
        form.querySelector(`[name="preset"][value="${rulesBase}"]`).click();
        return;
      }
      const dir = Number(button.dataset.dir);
      if (button.dataset.step === 'round_limit') {
        const current = draft.round_limit ?? autoRounds(form.room);
        const next = current + dir * 5;
        draft.round_limit = next < 5 ? null : Math.min(60, next);
      } else if (button.dataset.step === 'dealt_properties') {
        draft.dealt_properties = Math.max(0, Math.min(3, draft.dealt_properties + dir));
      } else {
        return;
      }
      syncRules(form, form.room, draft);
      queue();
    };
    form.onsubmit = (event) => event.preventDefault();
  }

  function syncRules(form, room, rules) {
    const fields = form.elements;
    const custom = room.preset === 'custom' || rulesTimer !== null;
    for (const input of form.querySelectorAll('[name="preset"]')) {
      input.checked = !custom && input.value === room.preset;
      input.closest('.style-card').classList.toggle('is-base', custom && input.value === rulesBase);
    }
    const edited = form.querySelector('.rules-edited');
    edited.hidden = !custom;
    const baseName = styleCards.find(([key]) => key === rulesBase)?.[1];
    form.querySelector('.edited-text').textContent = baseName
      ? `Edited from ${baseName}. These games count on the Custom leaderboard.`
      : 'Custom rules. These games count on the Custom leaderboard.';
    const reset = form.querySelector('[data-reset]');
    reset.hidden = !room.you_host || !baseName;
    reset.textContent = baseName ? `Back to ${baseName}` : '';
    const [boardKey, , boardHelp, boardTitles] = boardOf(rules);
    for (const input of form.querySelectorAll('[name="board"]')) input.checked = input.value === boardKey;
    form.querySelector('[data-board-help]').textContent = boardHelp;
    const lastStanding = rules.end_mode === 'last_standing';
    for (const input of form.querySelectorAll('[name="end_mode"]')) input.checked = input.value === rules.end_mode;
    form.querySelector('[data-ends-help]').textContent = lastStanding ? 'When one tycoon is left' : 'After a set number of rounds';
    const rounds = form.querySelector('[data-rule="round_limit"]');
    rounds.hidden = lastStanding;
    rounds.querySelector('[data-value]').textContent = rules.round_limit ?? `Auto · ${autoRounds(room)}`;
    rounds.querySelector('[data-help]').textContent = rules.round_limit === null
      ? 'Auto fits the table size' : 'Tap − past 5 to go back to Auto';
    const titles = form.querySelector('[data-rule="dealt_properties"]');
    const seated = Math.max(2, room.seats.filter(Boolean).length);
    const left = boardTitles - rules.dealt_properties * seated;
    titles.querySelector('[data-value]').textContent = rules.dealt_properties;
    titles.querySelector('[data-help]').textContent = rules.dealt_properties
      ? `${Math.max(0, left)} of ${boardTitles} left to buy at ${seated} players` : 'Everyone starts with cash only';
    titles.classList.toggle('is-warning', left < 6);
    fields.twist.checked = rules.twist === 'market';
    fields.turn_timer.checked = rules.turn_timer === 45;
    fields.speed_die.checked = Boolean(rules.speed_die);
  }

  function settings(form, room) {
    const canEdit = Boolean(room.you_host);
    if (form.dataset.host !== String(canEdit)) buildRules(form, canEdit);
    form.room = room;
    if (rulesTimer === null) {
      rulesDraft = { ...room.settings };
      if (room.preset !== 'custom') rulesBase = room.preset;
      const saved = form.querySelector('.rules-saved');
      if (saved && saved.textContent === 'Saving…') {
        saved.textContent = 'Saved';
        saved.classList.remove('pulse');
        void saved.offsetWidth;
        saved.classList.add('pulse');
      }
    }
    syncRules(form, room, rulesDraft);
  }

  function seatButton(text, intent, key, value, label = text) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button';
    button.dataset[key] = value;
    button.textContent = text;
    button.setAttribute('aria-label', label);
    button.addEventListener('click', () => cartopolyClient.send(intent));
    return button;
  }

  function seatRow(player, index, room) {
    const row = document.createElement('li');
    const pawn = cartopolyVisuals.pawn(player?.pawn);
    row.dataset.seat = index;
    row.style.cssText = cartopolyVisuals.pawnStyle(pawn);
    // Bots get their piece when the match starts; until then a bot chip shows the seat is taken.
    row.innerHTML = `${player?.kind === 'bot' && !pawn ? `<span class="token cp-bot-token" aria-hidden="true">${mark('server')}</span>`
      : cartopolyVisuals.token(pawn)}
      <div class="seat-name"><strong></strong><small></small></div><div class="seat-actions"></div>`;
    row.querySelector('strong').textContent = player?.name ?? 'Open seat';
    const status = row.querySelector('small');
    const actions = row.querySelector('.seat-actions');
    if (!player) {
      status.textContent = `Seat ${index + 1}`;
      if (room.you_host) actions.append(seatButton('Add bot', { type: 'add_bot', seat: index }, 'addBot', index, `Add bot to seat ${index + 1}`));
      actions.append(seatButton('Sit', { type: 'pick_seat', seat: index }, 'pickSeat', index, `Sit in seat ${index + 1}`));
    } else if (player.kind === 'bot') {
      status.textContent = 'Bot';
      if (room.you_host) actions.append(seatButton('Remove', { type: 'remove_bot', seat: index }, 'removeBot', index, `Remove bot from seat ${index + 1}`));
    } else {
      status.textContent = [
        room.you_seat === index && 'You',
        room.host_seat === index ? 'Host' : player.ready ? 'Ready' : 'Getting ready',
        !player.connected && 'Reconnecting'
      ].filter(Boolean).join(' · ');
    }
    return row;
  }

  function updateSeats(list, room) {
    room.seats.forEach((player, index) => {
      const current = list.children[index];
      const key = JSON.stringify([player?.name, player?.kind, player?.ready, player?.connected, player?.pawn,
        room.you_host, room.host_seat === index, room.you_seat === index]);
      if (seatKeys.get(current) === key) return;
      const row = seatRow(player, index, room);
      seatKeys.set(row, key);
      if (current) {
        const hadFocus = current.contains(document.activeElement);
        current.replaceWith(row);
        if (hadFocus) row.querySelector('button')?.focus({ preventScroll: true });
      } else {
        list.append(row);
      }
    });
    while (list.children.length > room.seats.length) list.lastElementChild.remove();
  }

  function pawnPicker(list) {
    const { pieces, pieceFace, pawnStyle } = cartopolyVisuals;
    list.innerHTML = pieces.map((pawn) => `<button type="button" class="pawn-choice" data-pick-pawn="${pawn.id}"
      style="${pawnStyle(pawn)}" aria-pressed="false" aria-disabled="true"
      aria-labelledby="pawn-name-${pawn.id}" aria-describedby="pawn-holder-${pawn.id}">
      <span class="pawn-preview">${pieceFace(pawn)}</span>
      <strong id="pawn-name-${pawn.id}">${pawn.piece}</strong>
      <span class="pawn-holder" id="pawn-holder-${pawn.id}"></span>
    </button>`).join('');
    list.addEventListener('click', (event) => {
      const button = event.target.closest('[data-pick-pawn]');
      if (button?.getAttribute('aria-disabled') === 'false') {
        cartopolyClient.send({ type: 'pick_pawn', pawn: button.dataset.pickPawn });
      }
    });
  }

  function updatePawns(list, room) {
    const held = new Map(room.seats.filter((seat) => seat?.pawn).map((seat) => [seat.pawn, seat]));
    const spectator = room.you_seat === null;
    for (const button of list.children) {
      const holder = held.get(button.dataset.pickPawn);
      const own = Boolean(holder && holder.seat === room.you_seat);
      const label = button.querySelector('.pawn-holder');
      button.setAttribute('aria-pressed', String(own));
      button.setAttribute('aria-disabled', String(spectator || Boolean(holder)));
      button.classList.toggle('is-taken', Boolean(holder && !own));
      label.textContent = own ? 'Your pawn' : holder?.name ?? 'Available';
      label.title = holder?.name ?? '';
    }
  }

  function inviteButton(code, lobby = false) {
    const invite = inviteUrl(code);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button room-code-button';
    button.setAttribute('aria-label', `Room code ${code}, copy invite link`);
    button.innerHTML = '<strong class="room-code"></strong><span class="room-code-label" aria-hidden="true"></span><span class="sr-only" role="status"></span>';
    const roomCode = button.querySelector('.room-code');
    if (lobby) roomCode.id = 'room-code';
    roomCode.textContent = code;
    const label = button.querySelector('.room-code-label');
    const status = button.querySelector('[role="status"]');
    const idle = lobby ? 'Copy' : 'Room';
    label.textContent = idle;
    let reset;
    button.addEventListener('click', async () => {
      clearTimeout(reset);
      try {
        await navigator.clipboard.writeText(invite);
        label.textContent = 'Copied';
        status.textContent = 'Invite link copied.';
      } catch {
        label.textContent = idle;
        status.textContent = 'Could not copy the link. Share the displayed room code with guests.';
      }
      reset = setTimeout(() => {
        label.textContent = idle;
        status.textContent = '';
      }, 1800);
    });
    return button;
  }

  function inviteUrl(code) {
    const invite = new URL(location.pathname, location.origin);
    invite.searchParams.set('join', code);
    return invite.href;
  }

  function lobby(room) {
    let table = scene.querySelector('#room-lobby');
    if (!table || lobbyCode !== room.code) {
      lobbyCode = room.code;
      clearTimeout(rulesTimer);
      rulesTimer = null;
      rulesDraft = null;
      rulesBase = null;
      seated = null;
      scene.innerHTML = `<div class="lobby" id="room-lobby">
        <div class="lobby-content scene-grid">
          <section class="panel scene-panel lobby-invite" aria-label="Invite players">
            <div class="room-actions">
              <button type="button" class="button primary" id="lobby-invite-friends" aria-haspopup="dialog" aria-expanded="false">Invite friends</button>
            </div>
            <label class="rule-switch cp-private" hidden>
              <input type="checkbox" role="switch" id="private-room"><span class="switch" aria-hidden="true"></span>
              Private: code only
            </label>
            <div id="lobby-social-tools"></div>
          </section>
          <section class="panel scene-panel seats">
            <div class="scene-section-head"><h2>At the table</h2><span class="tag" id="seat-count"></span></div>
            <ul id="room-seats"></ul>
            <p id="rematch-progress" role="status" hidden></p>
            <div class="room-actions">
              <button type="button" class="button" id="fill-bots" hidden>Fill with bots</button>
              <button type="button" class="button" id="watch-table" hidden>Switch to spectator</button>
            </div>
          </section>
          <details class="panel scene-panel lobby-rules" ${compactLobby.matches && !room.you_host ? '' : 'open'}>
            <summary><strong>Table rules</strong><span id="rules-summary"></span></summary>
            <form class="lobby-settings" id="room-settings"></form>
          </details>
          <details class="panel scene-panel lobby-appearance" ${compactLobby.matches ? '' : 'open'}>
            <summary><strong>Board and pawns</strong></summary>
            <div class="lobby-look"></div>
            <section class="pawn-select" aria-labelledby="pawn-select-title">
              <h2 id="pawn-select-title">Choose your pawn</h2>
              <div class="pawn-picker" role="group" aria-labelledby="pawn-select-title"></div>
            </section>
            <section class="pawn-select lobby-style-previews" aria-labelledby="pawn-style-title">
              <h2 id="pawn-style-title">Pawn style previews</h2>
              <div class="pawn-style-options" role="group" aria-labelledby="pawn-style-title"></div>
            </section>
          </details>
        </div>
        <footer class="panel lobby-footer">
          <p class="room-status" id="room-start-status" role="status"></p>
          <div class="room-actions">
            <button type="button" class="button" id="leave-room">Leave table</button>
            <button type="button" class="button primary" data-ready hidden></button>
            <button type="button" class="button primary" id="start-match" hidden>Start match</button>
          </div>
        </footer>
      </div>`;
      table = scene.querySelector('#room-lobby');
      table.querySelector('#private-room').onchange = ({ target }) => {
        if (!cartopolyClient.send({ type: 'set_listed', listed: !target.checked })) target.checked = !target.checked;
      };
      pawnPicker(table.querySelector('.pawn-picker'));
      cartopolyPawnSkins.mountPreviews(table.querySelector('.pawn-style-options'), cartopolyVisuals.pieces.map(({ id }) => id));
      const invite = inviteButton(room.code, true);
      invite.id = 'copy-invite';
      table.querySelector('.room-actions').prepend(invite);
      table.querySelector('#lobby-invite-friends').addEventListener('click', ({ currentTarget }) => {
        window.CartofiaInvite.open({ game: 'cartopoly', code: room.code }, currentTarget);
      });
      table.querySelector('#fill-bots').addEventListener('click', ({ currentTarget }) => {
        currentTarget.disabled = true;
        for (const seat of table.querySelectorAll('#room-seats [data-add-bot]')) {
          if (!cartopolyClient.send({ type: 'add_bot', seat: Number(seat.dataset.addBot) })) {
            currentTarget.disabled = false;
            break;
          }
        }
      });
      table.querySelector('#leave-room').addEventListener('click', () => cartopolyClient.leave());
      table.querySelector('#watch-table').addEventListener('click', () => cartopolyClient.send({ type: 'pick_seat', seat: null }));
      table.querySelector('#start-match').addEventListener('click', () => cartopolyClient.send({ type: 'start' }));
      const ready = table.querySelector('[data-ready]');
      ready.addEventListener('click', () => cartopolyClient.send({ type: 'set_ready', ready: ready.dataset.ready === 'true' }));
    }

    table.querySelector('.cp-private').hidden = !room.you_host;
    table.querySelector('#private-room').checked = !room.listed;
    settings(table.querySelector('#room-settings'), room);
    const occupied = room.seats.filter(Boolean).length;
    const roundLimit = room.settings.round_limit ?? autoRounds(room);
    table.querySelector('#rules-summary').textContent = [
      presets.find(([key]) => key === room.preset)?.[1], boardOf(room.settings)[1].replace(' · ', ' '),
      room.settings.end_mode === 'last_standing' ? 'Last player standing' : `${roundLimit} rounds`,
      room.settings.twist === 'market' ? 'Market events' : 'Classic rules'
    ].join(' · ');
    table.querySelector('#seat-count').textContent = `${occupied} / ${room.seats.length} players`;
    const fill = table.querySelector('#fill-bots');
    fill.hidden = !room.you_host || occupied === room.seats.length;
    fill.disabled = false;
    const progress = table.querySelector('#rematch-progress');
    progress.hidden = !room.rematch || !room.you_host;
    progress.textContent = room.rematch ? `${room.rematch.back} of ${room.rematch.total} back` : '';
    updateSeats(table.querySelector('#room-seats'), room);
    updatePawns(table.querySelector('.pawn-picker'), room);
    table.querySelector('#pawn-select-title').textContent = room.you_seat === null ? 'Table pawns' : 'Choose your pawn';

    const yourSeat = room.seats[room.you_seat];
    if (Boolean(yourSeat) !== seated) {
      seated = Boolean(yourSeat);
      table.querySelector('#lobby-social-tools').innerHTML = cartopolySocial.tools({ seated, emotes: false });
      cartopolySocial.mount(table.querySelector('.lobby-content'));
    }
    table.querySelector('#watch-table').hidden = !yourSeat;
    const ready = table.querySelector('[data-ready]');
    ready.hidden = !yourSeat || room.you_host && !room.rematch;
    ready.dataset.ready = String(!yourSeat?.ready);
    ready.textContent = yourSeat?.ready ? 'Mark not ready' : 'Ready to play';
    table.querySelector('#start-match').hidden = !room.you_host;
    updateStart(table, room);
  }

  function results(view, result) {
    const existing = scene.querySelector('#match-results');
    if (existing && existing.dataset.matchId === result.match_id) return;
    const { state } = view;
    const { badge, gold, number, pawn, pawnStyle, token } = cartopolyVisuals;
    const winners = new Set(result.winners);
    const ranking = state.players.map((player, seat) => ({ ...player, seat, worth: result.net_worth[seat] }));
    ranking.sort((a, b) => Number(winners.has(b.seat)) - Number(winners.has(a.seat))
      || Number(a.bankrupt) - Number(b.bankrupt) || b.worth - a.worth || a.seat - b.seat);
    const headline = result.reason === 'last_standing' ? 'Last player standing'
      : winners.size > 1 ? 'Joint richest at the table' : 'Richest at the table';
    scene.innerHTML = `<div class="results scene-grid" id="match-results">
      <section class="panel scene-panel winner">
        <div class="winner-art">${mark('trophy')}${token(pawn(state.seats[ranking[0].seat].pawn))}</div>
        <p class="eyebrow">${headline}</p>
        <h2 id="match-winner"></h2>
        <div class="winner-worth"></div>
        <p class="winner-label">Final net worth</p>
        <section class="result-achievements" aria-labelledby="result-achievements-title" hidden>
          <h3 id="result-achievements-title">Achievements unlocked</h3>
          <ul></ul>
        </section>
      </section>
      <section class="panel scene-panel placements">
        <div class="scene-section-head"><h2>Final standings</h2>${badge(`${number(state.round)} ${state.round === 1 ? 'round' : 'rounds'}`)}</div>
        <div class="placements-table">
          <table>
            <thead><tr><th scope="col">Place</th><th scope="col">Player</th><th scope="col">Cash</th><th scope="col">Assets</th><th scope="col">Net worth</th></tr></thead>
            <tbody></tbody>
          </table>
        </div>
        <div class="results-actions">
          ${cartopolySocial.tools({ seated: view.you_seat !== null, emotes: false })}
          <button type="button" class="button" id="finished-board">Back to board</button>
          <button type="button" class="button primary" id="new-table">New table</button>
          <button type="button" class="button primary" id="play-again" hidden>Play again</button>
        </div>
      </section>
    </div>`;
    const resultsPanel = scene.querySelector('#match-results');
    resultsPanel.dataset.matchId = result.match_id;
    const winnerName = scene.querySelector('#match-winner');
    result.winners.forEach((seat, index) => {
      if (index) winnerName.append(' · ');
      const player = state.seats[seat];
      const name = document.createElement('span');
      name.className = 'result-name';
      name.style.cssText = pawnStyle(pawn(player.pawn));
      name.textContent = player.name;
      winnerName.append(name);
    });
    winnerName.append(result.winners.length === 1 ? ' wins' : ' tie');
    scene.querySelector('.winner-worth').textContent = gold(ranking[0].worth);
    if (result.achievements_unlocked?.length) {
      const achievements = resultsPanel.querySelector('.result-achievements');
      for (const { name } of result.achievements_unlocked) {
        const item = document.createElement('li');
        item.textContent = name;
        achievements.querySelector('ul').append(item);
      }
      achievements.hidden = false;
    }
    let place;
    const rows = ranking.map((player, index) => {
      const previous = ranking[index - 1];
      if (!previous || player.bankrupt !== previous.bankrupt || player.worth !== previous.worth
          || winners.has(player.seat) !== winners.has(previous.seat)) place = index + 1;
      const row = document.createElement('tr');
      const chosen = pawn(state.seats[player.seat].pawn);
      row.style.cssText = pawnStyle(chosen);
      row.innerHTML = `<td></td><th scope="row"><span>${token(chosen)}<strong class="result-name"></strong></span></th><td></td><td></td><td></td>`;
      row.querySelector('strong').textContent = state.seats[player.seat].name;
      const values = [place, number(player.cash), number(player.worth - player.cash), gold(player.worth)];
      row.querySelectorAll('td').forEach((cell, i) => { cell.textContent = values[i]; });
      if (player.bankrupt) {
        const tag = document.createElement('small');
        tag.className = 'result-bankrupt';
        tag.textContent = player.resigned ? 'Resigned' : 'Bankrupt';
        row.querySelector('th > span').append(tag);
      }
      return row;
    });
    scene.querySelector('tbody').replaceChildren(...rows);
    scene.querySelector('#finished-board').addEventListener('click', () => cartopolyClient.showBoard());
    scene.querySelector('#new-table').addEventListener('click', () => cartopolyClient.leave());
    scene.querySelector('#play-again').addEventListener('click', ({ currentTarget }) => {
      if (cartopolyClient.send({ type: 'play_again' })) currentTarget.disabled = true;
    });
    cartopolySocial.mount(resultsPanel);
  }

  return { home, closeHome, inviteButton, lobby, results };
})();

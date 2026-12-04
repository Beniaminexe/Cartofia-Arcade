const cartopolyRooms = (() => {
  const scene = document.getElementById('scene');
  const presets = [['quick', 'Quick'], ['classic', 'Classic'], ['party', 'Party'], ['custom', 'Custom']];
  const endModes = [['round_limit', 'Round limit'], ['last_standing', 'Last player standing']];
  const twists = [['classic', 'Classic'], ['market', 'Market events']];
  const seatKeys = new WeakMap();
  let lobbyCode;
  let settingsKey;
  let settingsSubmission;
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

  function home(identity, prefillCode = '', savedCode) {
    const code = /^[a-z0-9]{4}$/i.test(prefillCode) ? prefillCode.toUpperCase() : '';
    const existing = scene.querySelector('.room-home');
    if (existing) {
      updateIdentity(existing, identity, savedCode);
      const field = existing.querySelector('#join-room [name="code"]');
      if (!field.value) field.value = code;
      return;
    }
    scene.innerHTML = `<div class="room-home scene-grid">
      <section class="panel scene-panel room-rejoin" hidden>
        <div><h2>Rejoin your table</h2><p class="room-rejoin-code"></p></div>
        <button type="button" class="button primary" id="rejoin-table">Rejoin</button>
      </section>
      <section class="panel scene-panel room-create">
        <h2>Create a table</h2>
        <button type="button" class="button primary" id="create-room">Create room</button>
      </section>
      <section class="panel scene-panel room-join">
        <form id="join-room">
          <label class="select-setting">Join with code
            <input name="code" type="text" maxlength="4" minlength="4" pattern="[A-Za-z0-9]{4}"
              placeholder="ABCD" autocomplete="off" autocapitalize="characters" spellcheck="false" required>
          </label>
          <button class="button secondary" type="submit">Join room</button>
          <label class="room-checkbox"><input type="checkbox" name="spectate"> Watch as a spectator</label>
        </form>
      </section>
      <section class="panel scene-panel room-identity" hidden>
        <span class="room-avatar" aria-hidden="true"></span>
        <p class="room-signed-in">Playing as <strong id="room-identity-name"></strong></p>
        <form class="room-guest" hidden>
          <label class="select-setting">Playing as <input name="name" type="text" maxlength="20" autocomplete="off" required></label>
          <button type="submit" class="button">Save</button>
        </form>
      </section>
      <button type="button" class="button room-help-link" aria-haspopup="dialog">How to play</button>
    </div>`;
    updateIdentity(scene, identity, savedCode);
    scene.querySelector('#create-room').addEventListener('click', () => cartopolyClient.openTable({ type: 'create_room' }));
    scene.querySelector('#rejoin-table').addEventListener('click', () => cartopolyClient.rejoinSavedTable());
    scene.querySelector('.room-help-link').addEventListener('click', () => {
      document.getElementById('room-help').showModal();
    });
    const join = scene.querySelector('#join-room');
    join.elements.code.value = code;
    join.addEventListener('submit', (event) => {
      event.preventDefault();
      cartopolyClient.openTable({ type: 'join_room', code: join.elements.code.value.toUpperCase(), spectate: join.elements.spectate.checked });
    });
    const guest = scene.querySelector('.room-guest');
    guest.addEventListener('submit', (event) => {
      event.preventDefault();
      const name = guest.elements.name.value.trim();
      if (name) cartopolyClient.setGuestName(name);
    });
  }

  function options(key, label, choices, value, disabled = false) {
    return `<fieldset class="setting" ${disabled ? 'disabled' : ''}><legend>${label}</legend><div class="segments">
      ${choices.map(([choice, caption]) => `<label><input type="radio" name="${key}" value="${choice}"
        ${value === choice ? 'checked' : ''}><span>${caption}</span></label>`).join('')}
    </div></fieldset>`;
  }

  function customSettings(form) {
    const fields = form.elements;
    return {
      board: 'compact', end_mode: fields.end_mode.value,
      round_limit: fields.end_mode.value === 'last_standing' || fields.round_limit.value === ''
        ? null : Number(fields.round_limit.value),
      twist: fields.twist.value, dealt_properties: Number(fields.dealt_properties.value),
      turn_timer: fields.turn_timer.checked ? 45 : null, speed_die: fields.speed_die.checked
    };
  }

  function customEdits(form, room) {
    if (!room.you_host || form.elements.preset.value !== 'custom') return false;
    const { dealt_properties: titles, round_limit: rounds } = form.elements;
    return room.preset !== 'custom' || !titles.validity.valid || (!rounds.disabled && !rounds.validity.valid)
      || Object.entries(customSettings(form))
      .some(([key, value]) => room.settings[key] !== value);
  }

  function updateStart(table, room) {
    const start = table.querySelector('#start-match');
    const dirty = customEdits(table.querySelector('#room-settings'), room);
    start.disabled = !room.can_start || dirty;
    table.querySelector('#apply-settings').disabled = !dirty;
    const yourSeat = room.seats[room.you_seat];
    table.querySelector('#room-start-status').textContent = dirty ? 'Apply your settings before starting the match.'
      : !yourSeat && !room.you_host ? 'You are watching as a spectator.'
      : room.start_blocker?.message
        ?? (room.you_host ? 'Everyone is ready to play.' : 'Waiting for the host to start the match.');
  }

  function settings(form, room) {
    const current = room.settings;
    const canEdit = room.you_host;
    form.innerHTML = `${options('preset', 'Preset', presets, room.preset, !canEdit)}
      ${options('board', 'Board', [['compact', 'Compact · 32']], 'compact', true)}
      <div class="room-custom">
        ${options('end_mode', 'Game ends', endModes, current.end_mode)}
        ${options('twist', 'Twist', twists, current.twist)}
        <div class="select-settings">
          <label class="select-setting">Round limit<input type="number" name="round_limit" min="1"
            max="${Number.MAX_SAFE_INTEGER}" step="1" placeholder="Auto" aria-describedby="round-setting-help"></label>
          <label class="select-setting">Titles per player<input type="number" name="dealt_properties" min="0"
            max="${Number.MAX_SAFE_INTEGER}" step="1" required></label>
        </div>
        <fieldset class="setting settings-extras"><legend>Extras</legend><div class="extras">
          <label><input name="turn_timer" type="checkbox" ${current.turn_timer === 45 ? 'checked' : ''}>45-second turn timer</label>
          <label><input name="speed_die" type="checkbox" ${current.speed_die ? 'checked' : ''}>Speed die</label>
        </div></fieldset>
        <p class="setting-help" id="round-setting-help" hidden>Leave the round limit blank to scale it by table size.</p>
      </div>
      <button type="submit" class="button primary" id="apply-settings" hidden>Apply settings</button>`;
    form.elements.round_limit.value = current.round_limit ?? '';
    form.elements.dealt_properties.value = current.dealt_properties;
    const editable = form.querySelectorAll('.room-custom fieldset, .room-custom input[type="number"]');
    const apply = form.querySelector('#apply-settings');
    const hint = form.querySelector('#round-setting-help');
    function setMode() {
      const custom = canEdit && form.elements.preset.value === 'custom';
      for (const field of editable) field.disabled = !custom;
      const hasLimit = form.elements.end_mode.value === 'round_limit';
      form.elements.round_limit.disabled = !custom || !hasLimit;
      hint.hidden = !custom || !hasLimit;
      apply.hidden = !custom;
    }
    setMode();
    form.onchange = (event) => {
      if (event.target.name === 'preset' && event.target.value !== 'custom') {
        const preset = event.target.value;
        settingsSubmission = null;
        // The checked preset follows the last settings confirmed by the server.
        form.elements.preset.value = room.preset;
        if (preset !== room.preset) cartopolyClient.send({ type: 'set_settings', preset });
      }
      setMode();
      form.oninput();
    };
    form.onsubmit = (event) => {
      event.preventDefault();
      if (form.elements.preset.value !== 'custom' || !canEdit) return;
      settingsSubmission = customSettings(form);
      cartopolyClient.send({ type: 'set_settings', preset: 'custom', settings: settingsSubmission });
    };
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
    row.innerHTML = `${cartopolyVisuals.token(pawn)}
      <div class="seat-name"><strong></strong><small></small></div><div class="seat-actions"></div>`;
    row.querySelector('strong').textContent = player?.name ?? 'Open seat';
    const status = row.querySelector('small');
    const actions = row.querySelector('.seat-actions');
    if (!player) {
      status.textContent = `Seat ${index + 1}`;
      actions.append(seatButton('Sit', { type: 'pick_seat', seat: index }, 'pickSeat', index, `Sit in seat ${index + 1}`));
      if (room.you_host) actions.append(seatButton('Add bot', { type: 'add_bot', seat: index }, 'addBot', index, `Add bot to seat ${index + 1}`));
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
    invite.searchParams.set('room', code);
    return invite.href;
  }

  function lobby(room) {
    let table = scene.querySelector('#room-lobby');
    if (!table || lobbyCode !== room.code) {
      lobbyCode = room.code;
      settingsKey = null;
      settingsSubmission = null;
      seated = null;
      scene.innerHTML = `<div class="lobby" id="room-lobby">
        <div class="lobby-content scene-grid">
          <section class="panel scene-panel lobby-invite" aria-label="Invite players">
            <div class="room-actions"><button type="button" class="button" id="share-invite" hidden>Share</button></div>
            <div id="lobby-social-tools"></div>
          </section>
          <details class="panel scene-panel lobby-rules" ${compactLobby.matches ? '' : 'open'}>
            <summary><strong>Table rules</strong><span id="rules-summary"></span></summary>
            <form class="lobby-settings" id="room-settings"></form>
          </details>
          <section class="panel scene-panel seats">
            <div class="scene-section-head"><h2>At the table</h2><span class="tag" id="seat-count"></span></div>
            <ul id="room-seats"></ul>
            <p id="rematch-progress" role="status" hidden></p>
            <div class="room-actions">
              <button type="button" class="button" id="fill-bots" hidden>Fill with bots</button>
              <button type="button" class="button" id="watch-table" hidden>Switch to spectator</button>
            </div>
          </section>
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
      pawnPicker(table.querySelector('.pawn-picker'));
      cartopolyPawnSkins.mountPreviews(table.querySelector('.pawn-style-options'), cartopolyVisuals.pieces.map(({ id }) => id));
      const invite = inviteButton(room.code, true);
      invite.id = 'copy-invite';
      table.querySelector('.room-actions').prepend(invite);
      const share = table.querySelector('#share-invite');
      const shareData = { title: 'Cartopoly', url: inviteUrl(room.code) };
      share.hidden = !navigator.share || navigator.canShare?.(shareData) === false;
      share.addEventListener('click', async () => {
        try { await navigator.share(shareData); }
        catch (error) { if (error.name !== 'AbortError') invite.click(); }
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

    const form = table.querySelector('#room-settings');
    const incomingKey = JSON.stringify([room.preset, room.settings, room.you_host]);
    const saved = settingsSubmission && room.preset === 'custom' && Object.entries(settingsSubmission)
      .every(([key, value]) => room.settings[key] === value);
    if (settingsKey !== incomingKey || saved) {
      const focusSettings = form.contains(document.activeElement);
      settingsKey = incomingKey;
      settingsSubmission = null;
      settings(form, room);
      if (focusSettings) form.querySelector('[name="preset"]:checked').focus({ preventScroll: true });
    }
    form.oninput = () => updateStart(table, room);
    const occupied = room.seats.filter(Boolean).length;
    const roundLimit = room.settings.round_limit ?? [20, 20, 20, 20, 15, 12, 12][occupied];
    table.querySelector('#rules-summary').textContent = [
      presets.find(([key]) => key === room.preset)?.[1], 'Compact 32',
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
        <p>Final net worth</p>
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

  return { home, inviteButton, lobby, results };
})();

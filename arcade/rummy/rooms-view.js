const rummyRooms = (() => {
  'use strict';
  const scene = document.getElementById('scene');
  const byId = id => document.getElementById(id);
  const presets = [
    ['quick', 'Quick', '1 hand · 45 s'], ['classic', 'Classic', '3 hands · 60 s'],
    ['custom', 'Custom', 'Your rules'], ['party', 'Party', 'Coming soon'],
  ];
  // RULES §12. A row without choices is a switch. Keep the wire values typed,
  // including the no-clock option. The server supplies all current values.
  const rules = [
    ['hand_limit', 'Hands per match', [1, 2, 3, 4, 5]],
    ['turn_timer', 'Time per turn', [45, 60, 90, null], n => n == null ? 'No limit' : n + ' sec'],
    ['opening_min', 'Opening minimum', [45, 50]],
    ['opening_needs_run', 'Open with a run or a set of 1s'],
    ['discard_in_opening', 'Use the last discard to open'],
    ['wait_first_round', 'Nobody opens in the first round'],
    ['atu', 'Atu bonus and double hands'],
    ['no_meld_penalty', 'Not opening costs', [100, 200]],
    ['close_bonus', 'Closing is worth', [50, 100]],
    ['joker_close_doubles', 'Closing on a joker doubles your score'],
    ['reshuffle_wall', 'Reshuffle the discards when the wall runs out (5–6 players)'],
  ];
  const avatars = ['sprout', 'wedge', 'fries', 'sack', 'tractor', 'crown'];
  const send = message => rummyClient.send(message);

  // Only static markup goes into the templates. Player and API text use DOM nodes.
  const icons = {
    plus: 'M12 5v14M5 12h14',
    watch: 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
    tables: 'M3 6h18v11H3zM8 3h8M8 20h8M8 10h2m4 0h2',
    stats: 'M3 20h18M6 16v-5m6 5V4m6 12V8',
    board: 'M7 3h10v6a5 5 0 0 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7M12 14v6m-4 0h8',
    awards: 'M5 9a7 7 0 1 0 14 0a7 7 0 1 0-14 0M8 15l-2 7 6-3 6 3-2-7M10 9l1.5 1.5L15 7',
    book: 'M12 6Q7 3 2 5v14q5-2 10 1q5-3 10-1V5q-5-2-10 1v14',
    crew: 'M3 20v-2a6 5 0 0 1 12 0v2M5 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M17 4q6 4 0 7m1 3q4 1 3 6',
    settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 4h4v6H7zM13 14h4v6h-4z',
  };
  const icon = key => `<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[key]}"/></svg>`;
  const create = () => send({ type: 'create_room', preset: 'quick', listed: true });
  const joinTable = (code, spectate) => send({ type: 'join_room', code, spectate });
  let dashboard;

  function decorate(root) {
    const felt = RummyThemes.current().felt.id;
    root.dataset.felt = felt;
    RummyTiles.ready.then(() => {
      if (!root.isConnected) return;
      const art = RummyTiles.art;
      root.style.setProperty('--felt', 'url("' + RummyTiles.url(art.tables[felt]) + '")');
      root.style.setProperty('--shelf', 'url("' + RummyTiles.url(art.rack_shelf.file) + '")');
      // "R7*" rings a tile. data-labels puts a caption under each tile ("" for none).
      for (const group of root.querySelectorAll('[data-faces]')) {
        const labels = group.dataset.labels?.split('|');
        group.dataset.faces.split(' ').forEach((token, index) => {
          const img = RummyTiles.tile(token.replace('*', ''), 'classic');
          img.className = 'rr-tile' + (token.endsWith('*') ? ' rr-pick' : '');
          if (!group.closest('.rr-hero')) img.loading = 'lazy';
          if (!labels) return group.append(img);
          const face = document.createElement('span');
          face.className = 'rr-face';
          face.append(img, document.createElement('small'));
          face.lastChild.textContent = labels[index];
          group.append(face);
        });
      }
    });
  }

  function home(identity, code = '') {
    byId('page-section').textContent = 'Cartofia Arcade';
    if (!byId('room-home')) {
      scene.innerHTML = `<div class="rr" id="room-home">
        <section class="rr-play" aria-label="Play">
          <div class="rr-hero">
            <div><h1>Spud <span>Rummy</span></h1><p>Remi etalat · 2–6 players</p></div>
            <div class="rr-shelf" data-faces="R5 R6 R7 B7 Y7 JK" aria-hidden="true"></div>
          </div>
          <div class="rr-actions">
            <button class="primary" id="create-room">${icon('plus')}Create room</button>
            <div class="rr-practice"><button id="practice">Practice</button>
              <select id="bot-count" aria-label="Practice opponents">
                <option value="1">1 bot</option><option value="2">2 bots</option>
                <option value="3">3 bots</option><option value="4">4 bots</option><option value="5">5 bots</option>
              </select>
            </div>
          </div>
          <form id="join-room">
            <input name="code" type="text" aria-label="Room code" maxlength="4" pattern="[A-Za-z0-9]{4}"
              placeholder="Room code" autocomplete="off" autocapitalize="characters" required>
            <button type="submit">Join</button>
            <button type="submit" name="spectate" id="watch-room">${icon('watch')}Watch</button>
          </form>
          <div id="room-identity">
            <form id="room-guest" hidden><label for="guest-name">Playing as</label>
              <input id="guest-name" name="name" type="text" maxlength="20" required autocomplete="off">
              <button>Save</button></form>
            <p id="room-account"></p>
            <a href="#how-to-play">${icon('book')}How to play</a>
          </div>
          <nav aria-label="Jump to"><a href="#my-stats">${icon('stats')}My stats</a>
            <a href="#leaderboard">${icon('board')}Leaderboard</a></nav>
        </section>
        <section id="open-tables">
          <div class="rr-row rr-split"><h2>${icon('tables')}Open tables</h2><span id="tables-count"></span></div>
          <div id="tables-list" class="rr-list" aria-label="Open tables" role="region"></div>
        </section>
        <section id="my-stats"><h2>${icon('stats')}My stats</h2><div id="stats-body"></div></section>
        <section id="leaderboard">
          <div class="rr-row rr-split"><h2>${icon('board')}Leaderboard</h2><span class="rr-tag">Top 10</span></div>
          <div id="board-tabs"></div>
          <div id="board-list" aria-live="polite"></div>
        </section>
        <section id="achievements">
          <div class="rr-row rr-split"><h2>${icon('awards')}Achievements</h2><span id="awards-count"></span></div>
          <div id="awards-body"></div>
          <button id="awards-more" aria-expanded="false" aria-controls="awards-body" hidden>Show all</button>
        </section>
        <section id="how-to-play">
          <h2>${icon('book')}How to play</h2>
          <p>Draw or take a discard, play your tiles, then discard one. The first player starts by discarding.</p>
          <div class="rr-guide">
            <article><div data-faces="R10 R11 R12 B7 Y7 K7"></div><h3>Open at 45</h3>
              <p>After the first round, lay at least 45 points including a run or a set of 1s. This run and set score 30 + 15 toward opening.</p></article>
            <article><div data-faces="B5* B5" data-labels="Face-up|Your twin"></div><h3>Spot the atu</h3>
              <p>A tile lies face up at the end of the wall. If you were dealt its twin, you hold the atu: +50 if you open before the hand ends. A face-up 1 or joker doubles every score in the hand.</p></article>
            <article><div data-faces="Y7* B4" data-note="Take both. Add 8 and 9 from your rack"></div><h3>Break the row</h3>
              <p>After opening, take an older live discard and everything after it. Immediately group it with at least two tiles from your own rack. Other taken tiles can join in. Keep the rest.</p></article>
            <article><div data-faces="JK"></div><h3>Close for +50</h3>
              <p>On a turn after opening, discard your last tile face down or add it to any formation on the table. You can’t lay your last tiles as a new group. Discard Tofi, the joker, last to double your hand score.</p></article>
          </div>
        </section>
      </div>`;
      byId('create-room').onclick = create;
      byId('practice').onclick = () => rummyClient.practice(Number(byId('bot-count').value));
      const join = byId('join-room');
      join.elements.code.value = code;
      join.onsubmit = event => {
        event.preventDefault();
        joinTable(join.elements.code.value.toUpperCase(), event.submitter === join.elements.spectate);
      };
      byId('room-guest').onsubmit = event => {
        event.preventDefault();
        const name = byId('guest-name').value.trim();
        if (name) rummyClient.setGuestName(name);
      };
      decorate(byId('room-home'));
      dashboard = RummyLobbyData.mount(byId('room-home'), create, joinTable);
    }
    if (!identity) return;
    dashboard.identify(identity);
    byId('room-guest').hidden = !identity.guest;
    byId('room-account').hidden = identity.guest;
    byId('room-account').textContent = 'Playing as ' + identity.name;
    if (document.activeElement !== byId('guest-name')) byId('guest-name').value = identity.name;
  }

  function buildRules(form) {
    const styles = document.createElement('div');
    styles.className = 'rr-options';
    for (const [preset, name, caption] of presets) {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.preset = preset;
      button.textContent = name;
      button.append(document.createElement('small'));
      button.lastChild.textContent = caption;
      button.onclick = () => send({ type: 'set_settings', preset });
      styles.append(button);
    }
    form.append(styles);
    for (const [key, label, choices, format = String] of rules) {
      const row = document.createElement('label');
      row.className = 'rr-rule';
      const field = document.createElement(choices ? 'select' : 'input');
      if (choices) {
        for (const choice of choices) field.add(new Option(format(choice), String(choice)));
      } else {
        field.type = 'checkbox';
        field.setAttribute('role', 'switch');
      }
      field.name = key;
      row.append(document.createElement('span'), field);
      row.firstChild.textContent = label;
      form.append(row);
    }
    form.onchange = () => {
      const settings = {};
      for (const [key, , choices] of rules) {
        const field = form.elements[key];
        settings[key] = choices ? choices[field.selectedIndex] : field.checked;
      }
      send({ type: 'set_settings', preset: 'custom', settings });
    };
  }

  function seatRow(player, seat, room) {
    const row = document.createElement('li');
    row.dataset.seat = seat;
    row.dataset.socialPlayer = seat;
    function action(text, type, dataKey) {
      const button = document.createElement('button');
      button.textContent = text;
      button.dataset[dataKey] = seat;
      button.setAttribute('aria-label', text + ' · seat ' + (seat + 1));
      button.onclick = () => send({ type, seat });
      row.append(button);
    }
    const target = player && room.you_seat != null && room.you_seat !== seat;
    const circle = document.createElement(target ? 'button' : 'span');
    circle.className = player ? 'social-avatar' : 'rr-seat-number';
    if (target) {
      circle.dataset.socialTarget = seat;
      circle.setAttribute('aria-label', 'Throw at ' + player.name);
      circle.setAttribute('aria-haspopup', 'dialog');
    }
    if (avatars.includes(player?.avatar)) circle.append(RummyTiles.image('avatars/' + player.avatar + '.svg'));
    else if (player?.kind === 'bot') {
      // Bots sit as Tofi, the joker tile, in the same circle as the spud avatars.
      circle.classList.add('rr-bot');
      circle.append(RummyTiles.image('tiles/classic/JK.svg'));
    } else circle.textContent = player ? player.name.trim().slice(0, 1).toUpperCase() : seat + 1;
    const info = document.createElement('div');
    const who = document.createElement('strong');
    who.textContent = player?.name ?? 'Open seat';
    const status = document.createElement('small');
    info.append(who, status);
    row.append(circle, info);
    if (!player) {
      if (room.you_host) action('Add bot', 'add_bot', 'addBot');
      action('Sit', 'pick_seat', 'pickSeat');
    } else if (player.kind === 'bot') {
      status.textContent = 'Bot';
      if (room.you_host) action('Remove', 'remove_bot', 'removeBot');
    } else {
      status.textContent = [room.you_seat === seat && 'You', room.host_seat === seat && 'Host',
        !player.connected ? 'Reconnecting' : player.ready ? 'Ready' : 'Getting ready'].filter(Boolean).join(' · ');
    }
    return row;
  }

  function buildLobby(code) {
    dashboard?.stop();
    dashboard = null;
    byId('page-section').textContent = 'Table lobby';
    scene.innerHTML = `<div id="room-lobby" class="rr">
      <section class="rr-row rr-banner">
        <h1>Spud <span>Rummy</span></h1>
        <div class="rr-row">
          <button id="copy-invite"><strong id="room-code"></strong> · <span>Copy link</span></button>
          <button id="lobby-invite-friends" aria-haspopup="dialog">Invite friends</button>
          <input id="invite-link" type="text" readonly hidden aria-label="Share this room link">
        </div>
        <label class="rr-row" id="privacy-control"><input type="checkbox" role="switch" id="private-room">Private: code only</label>
        <div class="rr-row">
          <button data-social="emotes" aria-haspopup="dialog">Emotes</button>
          <button data-social="chat" aria-controls="table-chat">Chat <span class="social-unread" hidden></span></button>
        </div>
      </section>
      <div class="rr-grid">
        <section class="rr-stack">
          <div class="rr-row rr-split"><h2>${icon('crew')}At the table</h2><span id="seat-count"></span></div>
          <ul id="room-seats"></ul>
          <p id="rematch-progress" role="status" hidden></p>
          <h2 id="crew-title">Choose your avatar</h2>
          <div class="rr-crew" role="group" aria-labelledby="crew-title"></div>
          <button id="watch-table">Switch to spectator</button>
        </section>
        <section class="rr-stack">
          <h2>${icon('settings')}House rules</h2>
          <form class="rr-stack" id="room-settings"></form>
          <p id="rules-note"></p>
        </section>
      </div>
      <footer>
        <p role="status" id="room-start-status"></p>
        <button id="leave-room">Leave table</button><button data-ready></button>
        <button id="start-match" class="primary">Start match</button>
      </footer>
    </div>`;
    decorate(byId('room-lobby'));
    byId('room-lobby').dataset.code = code;
    byId('private-room').onchange = event => send({ type: 'set_listed', listed: !event.target.checked });
    byId('room-code').textContent = code;
    const invite = new URL(location.pathname, location.origin);
    invite.searchParams.set('join', code);
    const link = byId('invite-link');
    link.value = invite.href;
    function showLink() {
      link.hidden = false;
      link.focus();
      link.select();
    }
    byId('copy-invite').onclick = async () => {
      const label = byId('copy-invite').querySelector('span');
      try {
        await navigator.clipboard.writeText(invite.href);
        label.textContent = 'Copied';
      } catch { showLink(); }
      setTimeout(() => { label.textContent = 'Copy link'; }, 2000);
    };
    byId('lobby-invite-friends').onclick = ({ currentTarget }) => {
      window.CartofiaInvite?.open({ game: 'rummy', code }, currentTarget);
      // Older cached copies of the shared invite script lack the Rummy entry.
      if (!byId('cartofia-invite')?.open) showLink();
    };
    byId('watch-table').onclick = () => send({ type: 'pick_seat', seat: null });
    byId('leave-room').onclick = () => rummyClient.leave();
    byId('start-match').onclick = () => send({ type: 'start' });
    for (const avatar of avatars) {
      const button = document.createElement('button');
      button.dataset.pickAvatar = avatar;
      button.append(RummyTiles.image('avatars/' + avatar + '.svg'), avatar[0].toUpperCase() + avatar.slice(1));
      button.onclick = () => send({ type: 'pick_avatar', avatar });
      scene.querySelector('.rr-crew').append(button);
    }
    buildRules(byId('room-settings'));
  }

  function lobby(room) {
    if (byId('room-lobby')?.dataset.code !== room.code) buildLobby(room.code);
    byId('privacy-control').hidden = !room.you_host;
    byId('private-room').checked = !room.listed;
    const me = room.seats[room.you_seat];
    const form = byId('room-settings');
    for (const button of form.querySelectorAll('[data-preset]')) {
      button.disabled = !room.you_host || button.dataset.preset === 'party';
      button.setAttribute('aria-pressed', String(button.dataset.preset === room.preset));
    }
    for (const [key, , choices] of rules) {
      const field = form.elements[key];
      field.disabled = !room.you_host;
      if (choices) field.value = String(room.settings[key]);
      else field.checked = room.settings[key];
    }
    byId('rules-note').textContent = room.you_host ? 'Change any preset to make your own rules.' : 'The host picks the rules.';
    byId('seat-count').textContent = room.seats.filter(Boolean).length + ' / 6 players';
    const list = byId('room-seats');
    room.seats.forEach((player, seat) => {
      const key = JSON.stringify([player, room.you_host, room.host_seat, room.you_seat]);
      const current = list.children[seat];
      if (current?.seatKey === key) return;
      const next = seatRow(player, seat, room);
      next.seatKey = key;
      if (current) current.replaceWith(next);
      else list.append(next);
    });
    for (const button of scene.querySelectorAll('[data-pick-avatar]')) {
      const holder = room.seats.find(p => p?.avatar === button.dataset.pickAvatar);
      button.disabled = !me || !!holder;
      button.setAttribute('aria-pressed', String(!!me && holder === me));
      button.title = holder?.name ?? 'Available';
    }
    byId('crew-title').textContent = me ? 'Choose your avatar' : 'Spud crew';
    byId('watch-table').hidden = !me;
    scene.querySelector('[data-social="emotes"]').hidden = !me;
    byId('rematch-progress').hidden = !room.rematch;
    if (room.rematch) byId('rematch-progress').textContent = room.rematch.back + ' of ' + room.rematch.total + ' back';
    const ready = scene.querySelector('[data-ready]');
    ready.hidden = !me || (room.you_host && me.ready && !room.rematch);
    ready.dataset.ready = String(!me?.ready);
    ready.textContent = me?.ready ? 'Mark not ready' : 'Ready to play';
    ready.classList.toggle('primary', !me?.ready);
    ready.onclick = () => send({ type: 'set_ready', ready: !me.ready });
    byId('start-match').hidden = !room.you_host;
    byId('start-match').disabled = !room.can_start;
    byId('room-start-status').textContent = room.start_blocker?.message ??
      (room.you_host ? 'Everyone is ready.' : me ? 'Waiting for the host to start.' : 'Watching as a spectator.');
  }

  return { home, lobby };
})();

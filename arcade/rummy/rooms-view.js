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

  // The table's .rt styles belong to game-view. Scope these to the room screens.
  const css = document.createElement('style');
  css.textContent = `
    .rummy .layout { max-width: 1080px; margin: auto; padding: 20px clamp(12px,3vw,32px); }
    .rummy .page-head { margin-bottom: 18px; }
    .rummy .page-head h1 { margin: 3px 0; font: 38px 'Lilita One',sans-serif; }
    .rummy .page-head p, .rummy .eyebrow { margin: 0; color: var(--text-secondary); }
    .rummy .eyebrow { font-size: 12px; text-transform: uppercase; letter-spacing: .14em; }
    .rummy .game-feedback [hidden], .rr [hidden] { display: none !important; }
    .rummy #game-error { border-radius: 12px; }
    .rummy #error-message { display: inline; }
    .rummy #dismiss-error { margin-left: 10px; background: none; border: 0; color: inherit; cursor: pointer; }
    .rr { font: 700 15px/1.32 Nunito,sans-serif; color: #fff8e6; display: grid; gap: 14px; }
    .rr h2 { font: 23px 'Lilita One',sans-serif; margin: 0; }
    .rr p, .rr ul { margin: 0; padding: 0; }
    .rr small, .rr p { display: block; font-size: 13px; color: #c3d6cc; }
    .rr section, .rr footer { min-width: 0; border: 1px solid #375347; background: #192722; padding: 16px; border-radius: 18px; }
    .rr button, .rr input, .rr select, #rummy-reclaim { font: inherit; color: inherit; background: #101c18; padding: 8px 12px; border: 1px solid #506a5d; border-radius: 10px; min-height: 40px; min-width: 0; }
    .rr :is(button,select):enabled, #rummy-reclaim { cursor: pointer; }
    .rr :is(button,input,select) { scroll-margin-block: 90px 130px; }
    .rr :is(button,select):enabled:hover { border-color: #ffc743; }
    .rr button:disabled { opacity: .48; }
    .rr button[aria-pressed=true] { opacity: 1; border-color: #ffc743; background: #31563d; color: #ffe3a3; }
    .rr .primary, #rummy-reclaim { background: #ffbf28; color: #261904; border-color: #f5c150; font-weight: 900; }
    .rr .rr-row, .rr footer, .rr li, .rr-rule, .rr form:not(#room-settings) { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .rr .rr-split, .rr footer, .rr-rule { justify-content: space-between; }
    .rr .rr-grid { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 14px; align-items: start; }
    .rr .rr-stack { display: grid; gap: 12px; min-width: 0; }
    .rr .rr-create { background: radial-gradient(ellipse at top,#266545,#153c2b); }
    .rr .rr-create img { width: 48px; height: auto; }
    .rr input[type=text] { flex: 1; width: 9em; font-size: 16px; }
    .rr input[name=code], .rr #room-code { text-transform: uppercase; letter-spacing: .15em; }
    .rr input[type=checkbox] { min-height: auto; width: 20px; height: 20px; accent-color: #ffc743; margin: 0; }
    .rr .rr-options { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 5px; }
    .rr .rr-options button { padding: 9px 2px; }
    .rr .rr-options small { margin-top: 4px; font-size: 11px; }
    .rr .rr-rule { border-top: 1px solid #32453d; padding: 7px 0; margin: 0; min-height: 42px; color: inherit; font: inherit; }
    .rr .rr-rule span { flex: 1; }
    .rr select { font-size: 14px; min-height: 34px; padding: 4px 6px; }
    .rr select:disabled { opacity: 1; }
    .rr li { position: relative; padding: 5px 0; min-height: 55px; border-bottom: 1px solid #32453d; }
    .rr li > div { flex: 1; min-width: 0; overflow-wrap: anywhere; }
    .rr .social-avatar, .rr .rr-seat-number { display: grid; place-items: center; width: 42px; height: 42px; padding: 2px; border-radius: 50%; background: #294338; }
    .rr .rr-seat-number { border: 1px dashed #719080; color: #cbdbd2; background: transparent; }
    .rr .rr-crew { display: grid; grid-template-columns: repeat(6,minmax(0,1fr)); gap: 4px; }
    .rr .rr-crew button { padding: 3px; font-size: 11px; }
    .rr .rr-crew img, .rr .social-avatar img { display: block; margin: auto; width: 100%; max-width: 48px; }
    .rr footer { position: sticky; bottom: 6px; box-shadow: 0 6px 18px #0005; z-index: 2; }
    .rr footer p { flex: 1 1 160px; }
    .rr [data-social=chat] { display: flex; align-items: center; gap: 5px; }
    @media (max-width: 820px) {
      .rr .rr-grid { grid-template-columns: 1fr; }
      .rr section, .rr footer { padding: 12px; }
      .rr footer { bottom: env(safe-area-inset-bottom,0); }
      .rr button { padding: 8px; }
      .rr footer p { flex-basis: 100%; }
      .rr .rr-options { grid-template-columns: repeat(2,minmax(0,1fr)); }
    }
  `;
  document.head.append(css);

  function home(identity, code = '') {
    byId('page-section').textContent = 'Cartofia Arcade';
    if (!byId('room-home')) {
      scene.innerHTML = `<div class="rr" id="room-home">
        <div class="rr-grid">
          <section class="rr-stack rr-create">
            <div class="rr-row rr-art"></div>
            <h2>Start a table</h2>
            <p>Invite friends or fill empty seats with bots.</p>
            <div class="rr-row"><button class="primary" id="create-room">Create room</button>
              <button id="practice">Practice vs 1 bot</button></div>
          </section>
          <section class="rr-stack">
            <h2>Join a table</h2>
            <form id="join-room">
              <input name="code" type="text" aria-label="Room code" maxlength="4" pattern="[A-Za-z0-9]{4}"
                placeholder="Code" autocomplete="off" autocapitalize="characters" required>
              <button type="submit">Join room</button>
              <label class="rr-row"><input type="checkbox" name="spectate"> Watch as a spectator</label>
            </form>
          </section>
        </div>
        <section id="room-identity" hidden>
          <form id="room-guest"><label for="guest-name">Playing as</label>
          <input id="guest-name" name="name" type="text" maxlength="20" required autocomplete="off"><button>Save</button></form>
          <p id="room-account"></p>
        </section>
      </div>`;
      const art = scene.querySelector('.rr-art');
      RummyTiles.ready.then(() => art.append(...['R5', 'JK', 'R7'].map(id => RummyTiles.tile(id))));
      byId('create-room').onclick = () => send({ type: 'create_room', preset: 'quick' });
      byId('practice').onclick = () => rummyClient.practice();
      const join = byId('join-room');
      join.elements.code.value = code;
      join.onsubmit = event => {
        event.preventDefault();
        send({ type: 'join_room', code: join.elements.code.value.toUpperCase(), spectate: join.elements.spectate.checked });
      };
      byId('room-guest').onsubmit = event => {
        event.preventDefault();
        const name = byId('guest-name').value.trim();
        if (name) rummyClient.setGuestName(name);
      };
    }
    byId('room-identity').hidden = !identity;
    byId('room-guest').hidden = !identity?.guest;
    byId('room-account').hidden = !!identity?.guest;
    byId('room-account').textContent = 'Playing as ' + (identity?.name || '');
    if (document.activeElement !== byId('guest-name')) byId('guest-name').value = identity?.name || '';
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
    else circle.textContent = player ? 'Bot' : seat + 1;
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
    byId('page-section').textContent = 'Table lobby';
    scene.innerHTML = `<div id="room-lobby" class="rr">
      <section class="rr-row rr-split">
        <div class="rr-row">
          <button id="copy-invite"><strong id="room-code"></strong> · <span>Copy link</span></button>
          <button id="lobby-invite-friends" aria-haspopup="dialog">Invite friends</button>
          <input id="invite-link" type="text" readonly hidden aria-label="Share this room link">
        </div>
        <div class="rr-row">
          <button data-social="emotes" aria-haspopup="dialog">Emotes</button>
          <button data-social="chat" aria-controls="table-chat">Chat <span class="social-unread" hidden></span></button>
        </div>
      </section>
      <div class="rr-grid">
        <section class="rr-stack">
          <div class="rr-row rr-split"><h2>At the table</h2><span id="seat-count"></span></div>
          <ul id="room-seats"></ul>
          <p id="rematch-progress" role="status" hidden></p>
          <h2 id="crew-title">Choose your avatar</h2>
          <div class="rr-crew" role="group" aria-labelledby="crew-title"></div>
          <button id="watch-table">Switch to spectator</button>
        </section>
        <section class="rr-stack">
          <h2>House rules</h2>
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
    byId('room-lobby').dataset.code = code;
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

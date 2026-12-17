const rummyClient = (() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const url = window.CARTOFIA_RUMMY_WS_URL ||
    (location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws/rooms/rummy';
  const params = new URLSearchParams(location.search);
  const code = params.get('join')?.trim().toUpperCase() || '';
  let invite = /^[A-Z0-9]{4}$/.test(code) ? code : '';
  let socket, identity, welcomed, returning, lastFrame, reconnectTimer, errorTimer;
  let attempts = 0;
  let room, latest, displayed, pending, retry, practiceStep, rematchClosed;
  let playback = Promise.resolve();
  const reclaim = document.createElement('button');
  reclaim.id = 'rummy-reclaim';
  reclaim.hidden = true;
  reclaim.onclick = () => send({ type: 'reclaim' });
  reclaim.textContent = 'Autopilot on · Reclaim seat';
  byId('connection-status').after(reclaim);

  function recall(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
  }
  function remember(key, value) {
    try {
      if (value == null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    } catch { /* Socket reconnects can still use the in-memory token. */ }
  }
  let saved = recall('rummy-seat');
  let guest = recall('rummy-guest');
  if (invite && saved?.code !== invite) saved = null;

  function saveSeat(message) {
    const { code, match_id, seat_token, you_seat } = message;
    const resume = seat_token ? { ...(match_id ? { match_id } : { room_code: code }), seat_token } : null;
    saved = { code, resume, spectate: you_seat == null };
    remember('rummy-seat', saved);
  }

  function feedback(message = '') {
    clearTimeout(errorTimer);
    byId('error-message').textContent = message;
    byId('game-error').hidden = !message;
    rummySocial.report(message);
    if (message) errorTimer = setTimeout(feedback, 6000);
  }

  const online = () => welcomed && !returning && socket?.readyState === WebSocket.OPEN;
  function status(text = '') {
    const banner = byId('connection-status');
    banner.textContent = text;
    banner.hidden = !text;
    const table = latest || room;
    const seat = table?.you_seat;
    const seats = table?.seats || [];
    reclaim.hidden = !(online() && latest && seats[seat]?.autopilot &&
      !latest.state.players[seat]?.resigned && latest.state.phase !== 'finished');
    rummySocial.setLive({ seats, seat: seat ?? null, online: online(), send });
  }
  function raw(message) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    try { socket.send(JSON.stringify(message)); return true; } catch { return false; }
  }
  function send(message) {
    if (online() && raw(message)) return true;
    feedback('Wait for the connection to return and try again.');
    return false;
  }

  function clearPending() {
    clearTimeout(pending?.timer);
    pending = null;
  }
  function action(intent, retried = false) {
    if (!displayed || pending || retry || displayed !== latest) {
      feedback('The table is updating. Try again in a moment.');
      return false;
    }
    if (!send({ type: 'action', seq: displayed.seq, action: intent })) return false;
    pending = { intent, before: displayed, retried, timer: setTimeout(() => {
      clearPending();
      if (online()) raw({ type: 'sync' });
    }, 5000) };
    return true;
  }

  // Rebind the player's choices to the synced projection once. Never guess a
  // different tile, a replacement joker, or a new target after the table moves.
  function rebuild({ intent, before }, fresh) {
    const a = before.state, b = fresh.state;
    if (before.match_id !== fresh.match_id || before.you_seat !== fresh.you_seat ||
        a.hand !== b.hand || !fresh.you.legal_actions.some(x => x.type === intent.type)) return;
    if (intent.type === 'resign' || intent.type === 'continue') return { type: intent.type };
    if (a.turn !== b.turn || a.phase !== b.phase || a.current_seat !== b.current_seat) return;
    const tiles = new Set(fresh.you.rack);
    const targets = [intent.meld, intent.use?.add?.meld].filter(Boolean);
    for (const id of targets) {
      const form = b.formations.find(f => f.id === id);
      if (!form || JSON.stringify(form) !== JSON.stringify(a.formations.find(f => f.id === id))) return;
      if (intent.type === 'swap' && id === intent.meld) {
        for (const { tile } of form.tiles) if (tile.startsWith('JK.')) tiles.add(tile);
      }
    }
    if (intent.type === 'take') {
      // A break (index) takes every tile from there on; never rebind it to a changed row.
      const at = intent.index ?? a.discard_row.length - 1;
      const was = a.discard_row.slice(at).map(e => e.tile), now = b.discard_row.slice(at).map(e => e.tile);
      if (!was.length || b.discard_row.length !== a.discard_row.length || was.join() !== now.join()) return;
      for (const id of was) tiles.add(id);
    }
    if (intent.tile && !fresh.you.rack?.includes(intent.tile)) return;
    const groups = intent.melds || intent.use?.open || [intent.use?.meld || intent];
    if (groups.some(group => group.tiles?.some(tile => !tiles.has(tile)))) return;
    const base = fresh.you.legal_actions.find(x => x.type === intent.type);
    return { ...structuredClone(intent), ...base };
  }

  function practice(bots = 1) {
    if (!practiceStep && Number.isInteger(bots) && bots >= 1 && bots <= 5 &&
        send({ type: 'create_room', preset: 'quick', listed: false })) practiceStep = bots;
  }
  function advancePractice(table) {
    if (!practiceStep) return;
    const occupied = table.seats.filter(Boolean);
    const me = table.seats[table.you_seat];
    if (!table.you_host || !me || table.listed || table.preset !== 'quick' ||
        occupied.some(p => p !== me && p.kind !== 'bot')) {
      practiceStep = null;
    } else if (occupied.length <= practiceStep) {
      // Wait for the server to confirm each seat before adding another bot.
      send({ type: 'add_bot' });
    } else if (!me.ready) {
      send({ type: 'set_ready', ready: true });
    } else {
      if (table.can_start && occupied.length === practiceStep + 1) send({ type: 'start' });
      practiceStep = null;
    }
  }

  function home() {
    const previousCode = saved?.code;
    remember('rummy-seat', null);
    room = saved = latest = displayed = retry = practiceStep = null;
    returning = rematchClosed = false;
    clearPending();
    rummySocial.reset();
    status();
    rummyRooms.home(identity, previousCode);
  }

  function handleError({ code, message }) {
    practiceStep = null;
    if (code === 'resume_failed' && saved?.spectate && saved.resume) {
      saved.resume = null;
      raw({ type: 'join_room', code: saved.code, spectate: true });
      return;
    }
    if (returning || code === 'resume_failed') home();
    if (code === 'rematch_expired') closeRematch();
    if (code === 'stale_action' && pending && !pending.retried) retry = pending;
    clearPending();
    if (['stale_action', 'autopilot', 'not_your_turn', 'wrong_phase', 'game_finished', 'bad_settings'].includes(code)) {
      if (!raw({ type: 'sync' })) retry = null;
    } else retry = null;
    if (['hello_required', 'already_hello'].includes(code)) socket.close();
    feedback(message || 'The server could not complete that action.');
  }

  function closeRematch() {
    rematchClosed = true;
    updatePodium();
  }
  function updatePodium() {
    const button = document.querySelector('.rt-podium .rt-btn:not(.secondary)');
    if (button) button.hidden = rematchClosed || latest?.you_seat == null || identity?.capabilities?.play_again === false;
  }

  // Capture positions before the view replaces the old discard strip. Only
  // backs travel to the wall. The new count and face-up top come from state.
  async function reshuffle(event) {
    rummySfx.play('shuffle');
    const strip = document.querySelector('.rt-discards');
    const wall = document.querySelector('.rt-wall')?.getBoundingClientRect();
    if (!strip || !wall) return;
    const bounds = strip.getBoundingClientRect();
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const flights = [];
    for (const tile of strip.querySelectorAll('img[data-tile]')) {
      if (tile.dataset.tile === event.discard_row[0]?.tile) continue;
      const rect = tile.getBoundingClientRect();
      if (rect.right <= bounds.left || rect.left >= bounds.right) continue;
      const back = RummyTiles.tile();
      back.setAttribute('aria-hidden', 'true');
      Object.assign(back.style, {
        position: 'fixed', zIndex: 51, pointerEvents: 'none',
        left: rect.left + 'px', top: rect.top + 'px', width: rect.width + 'px', height: rect.height + 'px',
      });
      document.body.append(back);
      const dx = wall.left + wall.width / 2 - rect.left - rect.width / 2;
      const dy = wall.top + wall.height / 2 - rect.top - rect.height / 2;
      const end = reduced ? { opacity: 0 } : { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.6)', opacity: 0 };
      const flight = back.animate([{ opacity: 1, transform: 'none' }, end], {
        duration: reduced ? 140 : 410, delay: reduced ? 0 : flights.length * 9, easing: 'ease-in',
      });
      flights.push(flight.finished.then(() => back.remove(), () => back.remove()));
    }
    await Promise.all(flights);
  }

  // Keep the current projection separate from what has completed animation.
  // Receiving a newer frame must never put a new seq on an older gesture.
  async function render(message) {
    if (latest?.match_id !== message.match_id) return;
    const events = message.events || [];
    const refill = events.find(e => e.type === 'wall_reshuffled');
    await Promise.all([refill && reshuffle(refill), RummyView.render(message, events)]);
    if (latest?.match_id !== message.match_id) return;
    displayed = message;
    byId('scene').dataset.renderedSeq = String(message.seq);
    rummySocial.refresh();
    for (const event of events) {
      if (event.type !== 'hand_ended') continue;
      const scores = Object.values(event.breakdown).map(p => p.score);
      if (event.breakdown[message.you_seat]?.score === Math.max(...scores)) rummySfx.play('hand_win');
    }
    if (message.type === 'match_start' && retry) {
      const attempt = retry;
      retry = null;
      const intent = rebuild(attempt, message);
      if (intent && latest === displayed) action(intent, true);
    }
    if (message.state.phase === 'finished') updatePodium();
  }
  function enqueue(task) {
    playback = playback.then(task).catch(error => {
      console.error(error);
      feedback('Could not display the table. Reload to rejoin.');
    });
  }

  function match(message) {
    const snapshot = message.type === 'match_start';
    if (!snapshot && latest?.match_id !== message.match_id) return;
    if (latest?.match_id === message.match_id && message.seq < latest.seq) return;
    const starting = snapshot && room?.code === message.code && message.seq === 0;
    if (snapshot) {
      if (latest?.match_id !== message.match_id) {
        if ((latest || room)?.code !== message.code) rummySocial.reset();
        rummySocial.dismiss();
        rematchClosed = false;
        displayed = null;
      }
      saveSeat(message);
      returning = false;
      room = practiceStep = null;
      clearPending();
    } else if (pending && message.seq > pending.before.seq) {
      const completed = pending.intent.type === 'continue'
        ? !message.you.legal_actions.some(a => a.type === 'continue')
        : message.events.some(e => e.seat === message.you_seat && e.type !== 'turn_started');
      if (completed) clearPending();
    }
    const seats = message.seats || message.state.seats || latest?.seats || message.state.players;
    latest = { ...message, seats };
    if (starting && !latest.events?.length) {
      latest.events = (message.activity_history || []).filter(e =>
        ['hand_started', 'turn_started', 'atu_announced'].includes(e.type));
      if (!latest.events.some(e => e.type === 'hand_started')) rummySfx.play('shuffle');
      if (!latest.events.some(e => e.type === 'turn_started') && message.you_seat === message.state.current_seat) {
        rummySfx.play('your_turn', { delay: .4 });
      }
    }
    status();
    if (snapshot) rummySocial.history(message.chat_history);
    const batch = latest;
    enqueue(() => render(batch));
  }

  function receive(message) {
    switch (message.type) {
      case 'welcome':
        identity = message;
        welcomed = true;
        attempts = 0;
        status(returning ? 'Rejoining table…' : '');
        if (returning && !saved.resume) raw({ type: 'join_room', code: saved.code, spectate: saved.spectate });
        if (!returning) {
          rummyRooms.home(identity, invite);
          if (invite) send({ type: 'join_room', code: invite });
        }
        if (invite) {
          invite = '';
          const clean = new URL(location.href);
          clean.searchParams.delete('join');
          history.replaceState(history.state, '', clean);
        }
        break;
      case 'room_update': {
        delete byId('scene').dataset.renderedSeq;
        const restore = returning || room?.code !== message.code;
        if ((latest || room)?.code !== message.code) rummySocial.reset();
        if (latest) rummySocial.dismiss();
        returning = false;
        latest = displayed = retry = null;
        clearPending();
        room = message;
        saveSeat(room);
        rummyRooms.lobby(room);
        status();
        if (restore) rummySocial.history(room.chat_history);
        advancePractice(room);
        break;
      }
      case 'match_start':
      case 'events':
        match(message);
        break;
      case 'match_end':
        enqueue(async () => {
          if (latest?.match_id !== message.match_id) return;
          if (message.winners.includes(latest.you_seat)) rummySfx.play('match_win', { delay: .5 });
          if (message.achievements_unlocked?.length) {
            latest.achievements_unlocked = message.achievements_unlocked;
            await RummyView.render(latest, []);
          }
          updatePodium();
        });
        break;
      case 'rematch_closed':
        if (message.match_id === latest?.match_id) closeRematch();
        break;
      case 'room_closed':
        home();
        feedback(({ replaced: 'You rejoined from another tab.', expired: 'This room has expired.' })[message.reason]);
        break;
      case 'chat':
      case 'throw':
      case 'emote':
        if (room || latest) rummySocial.receive(message);
        break;
      case 'error': handleError(message); break;
    }
  }

  function retryConnection() {
    clearPending();
    retry = practiceStep = null;
    welcomed = false;
    returning = !!saved;
    status(returning ? 'Connection lost. Rejoining table…' : 'Connection lost. Reconnecting…');
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connect, Math.min(700 * 2 ** attempts++, 10000));
  }
  function connect() {
    if (socket && socket.readyState < WebSocket.CLOSING) return;
    let connection;
    try { connection = new WebSocket(url); } catch { retryConnection(); return; }
    socket = connection;
    welcomed = false;
    returning = !!saved;
    lastFrame = Date.now();
    connection.onopen = () => {
      if (connection !== socket) return;
      const hello = { type: 'hello' };
      if (guest) hello.name = guest;
      if (saved?.resume) hello.resume = saved.resume;
      raw(hello);
    };
    connection.onmessage = ({ data }) => {
      if (connection !== socket) return;
      lastFrame = Date.now();
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (typeof message?.type === 'string') receive(message);
    };
    connection.onclose = () => {
      if (connection !== socket) return;
      socket = null;
      retryConnection();
    };
  }
  function leave() {
    if (online() && raw({ type: 'leave' })) return;
    socket?.close();
    socket = null;
    home();
    connect();
  }
  function setGuestName(name) {
    if (!identity?.guest || room || latest) return;
    guest = name;
    remember('rummy-guest', name);
    socket?.close();
    status('Updating guest name…');
    connect();
  }
  function checkConnection() {
    if (!socket || socket.readyState >= WebSocket.CLOSING) return connect();
    if (Date.now() - lastFrame > 40000) socket.close();
    else if (welcomed) raw({ type: 'ping' });
  }

  function init() {
    RummyView.onIntent(intent => action(intent));
    byId('dismiss-error').onclick = () => feedback();
    document.addEventListener('rummy:leave', leave);
    document.addEventListener('rummy:play_again', () => {
      if (!rematchClosed && latest?.you_seat != null) send({ type: 'play_again' });
    });
    // A saved seat resumes directly into its room or match. A failed resume calls home().
    if (!saved) rummyRooms.home(null, invite);
    status('Connecting…');
    connect();
    setInterval(checkConnection, 10000);
    window.addEventListener('online', checkConnection);
    window.addEventListener('pageshow', checkConnection);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkConnection(); });
  }
  return { init, send, action, practice, leave, setGuestName };
})();

rummyClient.init();

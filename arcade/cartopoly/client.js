const cartopolyClient = (() => {
  const byId = (id) => document.getElementById(id);
  const themeControl = byId('board-palette').closest('label');
  const pawnStyleControl = byId('pawn-style-menu');
  const url = window.CARTOFIA_CARTOPOLY_WS_URL
    || `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/ws/rooms/cartopoly`;
  const params = new URLSearchParams(location.search);
  const joinCode = params.get('join')?.trim().toUpperCase() ?? '';
  const invite = joinCode || params.get('room') || '';
  let pendingInvite = /^[A-Z0-9]{4}$/.test(joinCode) ? joinCode : '';
  const resumeKey = 'cartopoly-seat';
  const roomKey = 'cartopoly-room';
  const nameKey = 'cartopoly-guest';
  const fullscreenKey = 'cartopoly-fullscreen';
  const phoneLandscape = matchMedia('(orientation: landscape) and (max-width: 1000px) and (max-height: 500px)');
  const phonePortrait = matchMedia('(orientation: portrait) and (max-width: 680px)');
  const installedFullscreen = matchMedia('(display-mode: fullscreen)');
  const presets = { quick: 'Quick', classic: 'Classic', party: 'Party', custom: 'Custom' };
  const soundCues = {
    purchased: 'purchase', bid_placed: 'bid',
    auction_closed: 'gavel', trade_proposed: 'tradeProposed', trade_countered: 'tradeProposed',
    trade_accepted: 'tradeAccepted', trade_rejected: 'tradeDeclined', trade_expired: 'tradeDeclined',
    market_opened: 'market', built: 'build', mortgaged: 'mortgage',
    unmortgaged: 'mortgage', bankrupt: 'bankrupt', resigned: 'bankrupt', game_over: 'win',
  };
  const errorCopy = {
    bad_json: 'The server could not read that message. Try again.',
    bad_request: 'The server could not use that request. Check the fields and try again.',
    unknown_type: 'The server does not recognise this action. Refresh to get the latest client.',
    too_large: 'That message is too long. Shorten it and try again.',
    rate_limited: 'Slow down and try again in a moment.',
    flood: 'Too many messages were sent. Reconnecting to the table.',
    hello_required: 'The connection is still signing in. Try again after it reconnects.',
    already_hello: 'This connection is already signed in. Reconnecting to the table.',
    resume_failed: 'Your saved seat could not be restored. Check that you are signed in to the same account and that the match is still open.',
    busy: 'Leave your current table before joining another one.',
    bad_code: 'Enter a four-character room code as shown in the lobby.',
    room_not_found: 'This room has closed or the code is incorrect.',
    room_full: 'All seats are taken. You can try joining as a spectator.',
    not_in_room: 'Join a room to use this control.',
    not_in_match: 'Wait for the host to start the match.',
    already_seated: 'This account already has a seat at the table.',
    bad_seat: 'That seat is unavailable. Check the table and choose another seat.',
    seat_occupied: 'That seat is taken. Free any occupied seats outside the new table size before changing it.',
    not_host: 'Only the host can do that.',
    not_enough_players: 'Add at least one more player or bot.',
    players_not_ready: 'Wait for the seated players to mark themselves ready.',
    players_disconnected: 'Wait for the seated players to reconnect.',
    host_disconnected: 'Wait for the host to reconnect.',
    too_many_dealt_titles: 'Reduce titles per player to fit this table.',
    bad_settings: 'These table settings could not be applied.',
    settings_locked: 'Settings, seats and pawns lock when the match starts.',
    invalid_pawn: 'Choose one of the six pawns shown in the lobby.',
    pawn_taken: 'That pawn is taken. Choose a free pawn.',
    stale_action: 'The table changed before your action arrived. Review the current decision and try again.',
    autopilot: 'A bot is playing for you. Reclaim your seat to take over.',
    game_finished: 'The match has finished.',
    resign_pending: 'Your resignation will take effect after the auction.',
    wrong_player: 'Wait until the decision is yours.',
    wrong_phase: 'That action is unavailable at this stage of the turn.',
    invalid_intent: 'That action is incomplete or invalid. Check your choices.',
    not_enough_cash: 'There is not enough cash for that action.',
    bid_too_low: 'Enter a bid at or above the current minimum.',
    can_pay_debt: 'You can still cover the debt by selling improvements or mortgaging titles.',
    invalid_group: 'Choose a property district you can manage.',
    group_not_clear: 'You must own every title in the district and clear its mortgages.',
    building_limit: 'That district has reached its improvement limit.',
    uneven_building: 'Improvements must stay evenly spread across the district.',
    invalid_count: 'Enter an available whole number of improvements.',
    invalid_property: 'That title is unavailable. Check the board and try again.',
    not_owner: 'One of the selected titles has changed hands. Review the current owners.',
    cannot_mortgage: 'Sell the district’s improvements before mortgaging its titles.',
    not_mortgaged: 'That title is already clear.',
    invalid_target: 'Choose another player still in the match.',
    invalid_bundle: 'Enter whole gold amounts and choose the titles to exchange.',
    duplicate_property: 'Each title can appear only once in an offer.',
    group_has_buildings: 'Sell all improvements in the district before trading one of its titles.',
    empty_trade_side: 'Both sides of a trade must include gold or a title.',
    bad_target: 'Choose a different occupied seat for the throw.',
  };

  let socket;
  let welcomed = false;
  let awaitingReturn = false;
  let retryTimer;
  let retryCount = 0;
  let lastFrame = 0;
  let pendingAction;
  let latestSeq;
  let seatExit;
  let rematchUnavailable = false;
  let identity = null;
  let room = null;
  let view = null;
  let board = null;
  let result = null;
  let reviewingBoard = false;
  let currentScreen;
  let fullscreenActive = false;
  let lastClockTick;
  let playback;
  let activeAnimation;
  let backlogTimer;
  let errorTimer;
  let parked = false;
  let afterLeave;
  let practiceBots = 0;
  const frames = [];
  const playerOut = () => seatExit === 'resigned' || seatExit === 'bankrupt';

  function recall(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); }
    catch { return null; }
  }

  function remember(key, value) {
    try {
      if (value == null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    } catch {
      // The seat can still be recovered on a socket reconnect in this document.
    }
  }

  let resume = recall(resumeKey);
  let bookmark = recall(roomKey);
  if (pendingInvite && bookmark?.code !== pendingInvite) [resume, bookmark] = [null, null];
  let guestName = recall(nameKey);
  let offerResume = Boolean(resume?.match_id && !invite &&
    performance.getEntriesByType('navigation')[0]?.type === 'navigate');

  function alertPlayer(message = '') {
    clearTimeout(errorTimer);
    byId('error-message').textContent = message;
    byId('game-error').hidden = !message;
    cartopolySocial.serverFeedback(message);
    if (message) errorTimer = setTimeout(alertPlayer, 6000);
  }

  function positionFeedback() {
    const header = byId('site-bar').getBoundingClientRect();
    const bottom = header.height ? header.bottom : 0;
    document.body.style.setProperty('--site-header-bottom', `${Math.max(0, bottom)}px`);
    const feedback = document.querySelector('.game-feedback').offsetHeight;
    document.body.style.setProperty('--feedback-space', `${feedback ? feedback + 16 : 0}px`);
  }

  function online() {
    return welcomed && !awaitingReturn && socket?.readyState === WebSocket.OPEN;
  }

  function soundLevel(actor, recipient, automatic = false) {
    const you = (view ?? room)?.you_seat;
    if (you != null && actor === you && !automatic) return 'self';
    if (you != null && (actor === you || recipient === you)) return 'involved';
    return automatic ? 'bot' : 'other';
  }

  function isOwnTurn(message) {
    const { you_seat: you, state } = message;
    return you !== null && state.current_seat === you && state.decision_seat === you
      && !state.seats[you].autopilot && ['roll', 'buy', 'manage', 'debt'].includes(state.phase);
  }

  function playTurnCue(previous, delay = 0) {
    if (isOwnTurn(view) && (view.match_id !== previous?.match_id || view.state.turn !== previous.state.turn)) {
      cartopolySfx.play('turn', { delay });
    }
  }

  function playClockTick() {
    if (!view || playback || !online() || !isOwnTurn(view) || view.state.deadline_ms == null) return;
    const seconds = Math.ceil((view.state.deadline_ms - Date.now()) / 1000);
    if (seconds < 1 || seconds > 10) return;
    const tick = `${view.match_id}:${view.state.turn}:${seconds}`;
    if (tick !== lastClockTick) {
      lastClockTick = tick;
      cartopolySfx.play('tick');
    }
  }

  function playGameCues(events, previous) {
    const heard = new Set();
    let quietCues = 0;
    let delay = 0;
    for (const event of events) {
      let cue = soundCues[event.type];
      let actor = event.seat;
      let recipient;
      if (event.type === 'payment' && event.reason === 'rent') {
        recipient = event.creditor;
        cue = view.you_seat != null && recipient === view.you_seat ? 'rentReceived' : 'rentPaid';
      } else if (event.type.startsWith('trade_')) {
        const makingOffer = event.type === 'trade_proposed' || event.type === 'trade_countered';
        actor = makingOffer ? event.proposer : event.target;
        recipient = makingOffer ? event.target : event.proposer;
      } else if (event.type === 'auction_closed') {
        actor = previous.state.decision_seat;
        recipient = event.seat;
      } else if (event.type === 'game_over' && event.winners.includes(view.you_seat)) {
        cartopolySfx.play('win', { delay });
        continue;
      }
      if (!cue || heard.has(cue)) continue;
      const level = soundLevel(actor, recipient, view.automatic);
      // A single automated roll can trigger several effects. Keep consecutive bot turns quiet.
      if (level === 'bot' && quietCues++ >= 3 && cue !== 'win') continue;
      heard.add(cue);
      if (cartopolySfx.play(cue, { level, delay, lifted: event.type === 'unmortgaged' })) {
        delay += .115;
      }
    }
    return delay;
  }

  function updateSocial(table = view ?? room) {
    cartopolySocial.setLive({
      send, seats: table?.state?.seats ?? table?.seats ?? [],
      seat: table?.you_seat ?? null, online: online(),
    });
  }

  function connectionStatus(message) {
    const node = byId('connection-status');
    node.textContent = message;
    node.hidden = !message;
    updateSocial();
    cartopolyGame.setOnline?.(online());
    updateResignButton();
    const playAgain = byId('play-again');
    if (playAgain) playAgain.disabled = !online();
  }

  function badge(text, tone) {
    const node = document.createElement('span');
    node.className = tone ? `tag ${tone}` : 'tag';
    node.textContent = text;
    return node;
  }

  function screen(name, title, section, tags = [], code) {
    if (currentScreen !== name) {
      if (currentScreen === 'home') cartopolyRooms.closeHome();
      setTableOptions(false);
      cartopolySocial.dismiss();
      document.body.dataset.scene = name;
      currentScreen = name;
      window.scrollTo(0, 0);
    }
    byId('page-title').textContent = title;
    byId('page-section').textContent = section;
    byId('match-meta').replaceChildren(...tags);
    const roomCode = byId('header-room-code');
    if (roomCode.dataset.code !== code) {
      roomCode.replaceChildren(...(code ? [cartopolyRooms.inviteButton(code)] : []));
      if (code) roomCode.dataset.code = code;
      else delete roomCode.dataset.code;
    }
    byId('return-results').hidden = !(name === 'board' && result);
    byId('leave-match').hidden = name !== 'board' || Boolean(result);
    updateResignButton();
    placeTableTools();
    positionFeedback();
  }

  function updateResignButton() {
    const resign = byId('resign-match');
    const resigning = pendingAction?.type === 'resign';
    resign.textContent = resigning ? 'Resigning???' : 'Resign';
    resign.disabled = !online() || resigning;
    resign.hidden = currentScreen !== 'board' || !supports('resign') || !view || view.you_seat === null
      || view.state.phase === 'finished' || Boolean(seatExit);
    if (resign.hidden && byId('resign-dialog').open) byId('resign-dialog').close('cancel');
  }

  function matchTags() {
    const round = `Round ${view.state.round}${view.settings.round_limit ? ` / ${view.settings.round_limit}` : ''}`;
    const tags = [badge(presets[view.preset], 'violet'), badge(round)];
    const status = { resigned: 'You resigned', bankrupt: 'Bankrupt', queued: 'Resignation queued' }[seatExit]
      || (pendingAction?.type === 'resign' ? 'Resigning???' : '');
    if (status) tags.push(badge(status, 'seat-status'));
    return tags;
  }

  function updateSeatFeedback() {
    updateResignButton();
    if (currentScreen === 'board') byId('match-meta').replaceChildren(...matchTags());
  }

  function observeSeat(message) {
    const seat = message.you_seat;
    if (seat === null || playerOut()) return;
    const player = message.state.players[seat];
    const events = message.events ?? [];
    const next = player?.resigned || events.some(event => event.type === 'resigned' && event.seat === seat) ? 'resigned'
      : player?.bankrupt ? 'bankrupt' : message.state.pending_resignations?.includes(seat) ? 'queued' : undefined;
    if (!next || seatExit === next) return;
    seatExit = next;
    clearPending();
    if (playerOut()) {
      alertPlayer();
      cartopolyGame.setPlayerOut();
    }
    updateSeatFeedback();
  }

  const sideTools = () => currentScreen === 'board' && phoneLandscape.matches;

  function setTableOptions(open) {
    const dialog = byId('table-options');
    if (dialog.open === open) return;
    if (open) {
      placeLookControls(true);
      dialog.showModal();
      dialog.querySelector('.table-menu-body').scrollTop = 0;
    } else {
      dialog.close();
      byId('pawn-style-menu').open = false;
      placeLookControls(false);
    }
    byId('table-options-toggle').setAttribute('aria-expanded', String(open));
  }

  function placeLookControls(inMenu) {
    const target = document.querySelector(inMenu || sideTools() || phonePortrait.matches && currentScreen === 'board'
      ? '.table-menu-look' : currentScreen === 'lobby' ? '.lobby-look' : '.live-dock .preview-inner');
    if (!target) return;
    if (themeControl.parentElement !== target) target.append(themeControl, pawnStyleControl);
  }

  function placeTableTools() {
    const roomCode = byId('header-room-code');
    const target = document.querySelector(sideTools() ? '.landscape-room-code' : '.header-table-tools');
    if (roomCode.parentElement !== target) target.prepend(roomCode);
    placeLookControls(byId('table-options').open);
    document.querySelector('.live-dock').hidden = currentScreen !== 'board' || sideTools() || phonePortrait.matches;
    byId('table-options-toggle').hidden = currentScreen !== 'board';
    byId('menu-invite').hidden = currentScreen !== 'board' || !view?.code || !bookmark;
    updateFullscreenButtons();
  }

  function updateFullscreenButtons() {
    const active = Boolean(document.fullscreenElement);
    const supported = document.fullscreenEnabled && !(installedFullscreen.matches && !active);
    const label = active ? 'Exit full screen' : 'Full screen';
    for (const button of document.querySelectorAll('[data-fullscreen]')) {
      button.hidden = !supported || button.id === 'header-fullscreen' && currentScreen !== 'board';
      if (button.getAttribute('aria-label') === label) continue;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-pressed', String(active));
      button.title = label;
      button.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${
        active ? 'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5' : 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5'
      }"/></svg>${button.id === 'menu-fullscreen' ? `<span>${label}</span>` : ''}`;
    }
  }

  async function enterFullscreen() {
    await document.documentElement.requestFullscreen();
    if (/Android/i.test(navigator.userAgent)) {
      try { await window.screen.orientation.lock('landscape'); } catch {}
    }
  }

  function initFullscreen() {
    for (const button of document.querySelectorAll('[data-fullscreen]')) {
      button.addEventListener('click', async () => {
        try {
          if (document.fullscreenElement) await document.exitFullscreen();
          else await enterFullscreen();
        } catch {
          alertPlayer('Full screen is unavailable here.');
        }
      });
    }
    document.addEventListener('fullscreenchange', () => {
      const active = Boolean(document.fullscreenElement);
      if (active !== fullscreenActive) remember(fullscreenKey, active);
      fullscreenActive = active;
      updateFullscreenButtons();
    });
    installedFullscreen.addEventListener('change', updateFullscreenButtons);
    // Browsers require a fresh user gesture to re-enter fullscreen after a reload.
    if (recall(fullscreenKey)) {
      const restore = (event) => {
        if (!event.isTrusted || currentScreen !== 'board') return;
        document.removeEventListener('click', restore, true);
        if (event.target.closest('[data-fullscreen], a') || byId('header-fullscreen').hidden || document.fullscreenElement) return;
        if (byId('table-options').open) setTableOptions(false);
        if (event.target === byId('table-options-toggle')) event.stopImmediatePropagation();
        enterFullscreen().catch(() => {});
      };
      document.addEventListener('click', restore, true);
    }
  }

  const supports = (feature) => identity?.capabilities?.[feature] === true;

  function updatePlayAgain() {
    const button = byId('play-again');
    if (!button) return;
    button.hidden = !supports('play_again') || rematchUnavailable || view?.you_seat == null;
    byId('new-table').classList.toggle('primary', button.hidden);
  }

  function showHome(prefill = invite) {
    screen('home', 'Cartopoly', 'Cartofia Arcade');
    cartopolyRooms.home(identity, prefill, parked ? view?.code : null);
  }

  function rejoinSavedTable() {
    if (!parked || awaitingReturn || !online()) return;
    parked = false;
    showMatch();
    raw({ type: 'sync' });
  }

  function openTable(message, bots = 0) {
    if (practiceBots) return false;
    if (message.type === 'create_room') message = { ...message, listed: !bots };
    if (bots && online() && !afterLeave) practiceBots = bots;
    if (!parked) return send(message);
    if (afterLeave || !send({ type: 'leave' })) return false;
    afterLeave = message;
    return true;
  }

  function showMatch(events = [], starting = false, caughtUp = false) {
    if (!view || !board) return;
    if (parked && !result && !playerOut() && view.state.phase !== 'finished') {
      showHome();
      return;
    }
    parked = false;
    updateSocial(view);
    if (result && !reviewingBoard) {
      cartopolyGame.suspend();
      const minutes = Math.floor(result.duration_seconds / 60);
      const seconds = result.duration_seconds % 60;
      const elapsed = minutes ? `${minutes}m ${seconds}s` : `${seconds}s`;
      screen('results', 'Match Results',
        result.reason === 'round_limit' ? 'Round limit reached' : 'Last player standing',
        [badge(`${presets[view.preset]} preset`, 'violet'), badge(elapsed)], view.code);
      cartopolyRooms.results(view, result);
      updatePlayAgain();
      byId('play-again').disabled = !online();
      return;
    }
    screen('board', 'Cartopoly', 'Property trading', matchTags(), view.code);
    cartopolyGame.render(view, board, events, starting, caughtUp, playerOut());
  }

  function clearPending() {
    if (!pendingAction) return;
    const resigning = pendingAction.type === 'resign';
    clearTimeout(pendingAction?.timer);
    pendingAction = null;
    if (resigning) updateSeatFeedback();
  }

  function raw(message) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    try {
      socket.send(JSON.stringify(message));
      return true;
    } catch {
      return false;
    }
  }

  function send(message) {
    if (!online() || !raw(message)) {
      alertPlayer('Wait for the connection to return, then try again.');
      return false;
    }
    alertPlayer();
    return true;
  }

  function action(intent) {
    const resigning = intent.type === 'resign';
    if (!view || playerOut() || pendingAction || (resigning ? seatExit : playback)) return false;
    const seq = resigning ? latestSeq : view.seq;
    if (!send({ type: 'action', seq, action: intent })) return false;
    pendingAction = { seq, type: intent.type, timer: setTimeout(() => {
      clearPending();
      if (online()) raw({ type: 'sync' });
    }, 3500) };
    if (resigning) updateSeatFeedback();
    return true;
  }

  function storeReturn(nextResume, nextBookmark) {
    resume = nextResume;
    bookmark = nextBookmark;
    remember(resumeKey, resume);
    remember(roomKey, bookmark);
  }

  function resetTable() {
    const code = view?.code ?? room?.code;
    storeReturn(null, null);
    clearPending();
    stopPlayback();
    room = view = board = result = null;
    seatExit = undefined;
    parked = offerResume = false;
    rematchUnavailable = false;
    awaitingReturn = reviewingBoard = false;
    cartopolyGame.reset();
    cartopolySocial.setHistory([], true);
    connectionStatus(online() ? '' : 'Connecting…');
    showHome(code ?? invite);
  }

  function leave() {
    if (online() && raw({ type: 'leave' })) return;
    const previous = socket;
    socket = null;
    welcomed = false;
    clearTimeout(retryTimer);
    previous?.close();
    resetTable();
    alertPlayer();
    connect();
  }

  function showBoard() {
    if (!result) return;
    reviewingBoard = true;
    showMatch();
  }

  function rejoinRoom() {
    raw({ type: 'join_room', code: bookmark.code, spectate: bookmark.spectate });
  }

  function handleError({ code, message }) {
    practiceBots = 0;
    afterLeave = undefined;
    const wasPending = Boolean(pendingAction);
    clearPending();
    const resync = ['stale_action', 'wrong_player', 'game_finished', 'autopilot'].includes(code);
    if (playerOut() && (wasPending || resync || ['wrong_phase', 'resign_pending', 'invalid_intent'].includes(code))) {
      if (online()) raw({ type: 'sync' });
      return;
    }
    if (code === 'rematch_expired') {
      rematchUnavailable = true;
      updatePlayAgain();
    }
    if (code === 'resume_failed' && resume?.room_code && bookmark?.spectate) {
      storeReturn(null, bookmark);
      rejoinRoom();
      return;
    }
    const automaticReturn = awaitingReturn;
    if (code === 'resume_failed' || (awaitingReturn && bookmark && !resume)) {
      resetTable();
      if (automaticReturn) {
        alertPlayer();
        return;
      }
    }
    if (resync && online()) raw({ type: 'sync' });
    if (['hello_required', 'already_hello'].includes(code)) socket?.close();
    const detail = typeof message === 'string' && message !== code ? message : '';
    alertPlayer(detail || errorCopy[code] || 'The server could not complete that action. Try again.');
  }

  function stopPlayback() {
    clearTimeout(backlogTimer);
    backlogTimer = undefined;
    playback?.abort();
    activeAnimation?.controller.abort();
    activeAnimation = undefined;
    playback = undefined;
    frames.length = 0;
  }

  function showFrame(message, events = [], caughtUp = false) {
    const previous = view;
    view = message;
    if (events.length && !caughtUp) playTurnCue(previous, playGameCues(events, previous));
    showMatch(events, false, caughtUp);
    const movement = (caughtUp ? events.slice(-1) : events).filter(cartopolyVisuals.moving).map(cartopolyGame.describeEvent);
    if (movement.length) byId('announcement').textContent = movement.join(' ');
  }

  async function drainFrames() {
    const controller = new AbortController();
    playback = controller;
    const { signal } = controller;
    try {
      while (frames.length && !signal.aborted) {
        const { message, receivedAt } = frames.shift();
        if (performance.now() - receivedAt >= cartopolyVisuals.movementTiming.backlog) {
          // Keep the activity log, and expose only decisions from the newest state.
          const buffered = [message, ...frames.splice(0).map(frame => frame.message)];
          const snapshot = buffered.findLast(frame => frame.type === 'match_start');
          if (snapshot) receive(snapshot, true);
          const updates = buffered.slice(buffered.lastIndexOf(snapshot) + 1).filter(frame => frame.type === 'events');
          const events = updates.flatMap((frame, index) => frame.seq > (updates[index - 1]?.seq ?? view.seq) ? frame.events : []);
          if (updates.length) showFrame(updates.at(-1), events, true);
          const end = buffered.findLast(frame => frame.type === 'match_end');
          if (end) receive(end, true);
        } else if (message.type !== 'events') {
          receive(message, true);
        } else {
          const events = message.seq > view.seq ? message.events : [];
          if (events.some(event => cartopolyVisuals.moving(event) || ['rolled', 'card_drawn'].includes(event.type))) {
            cartopolyGame.setPlaying(true);
            const animation = new AbortController();
            activeAnimation = { controller: animation, seq: message.seq };
            armBacklog();
            await cartopolyGame.play(events, message.automatic, animation.signal, (event, cue) => cartopolySfx.play(cue, {
              level: soundLevel(event.seat, undefined, message.automatic),
            }));
            if (signal.aborted) return;
            activeAnimation = undefined;
            clearTimeout(backlogTimer);
            backlogTimer = undefined;
            if (animation.signal.aborted) {
              frames.unshift({ message, receivedAt: -Infinity });
              continue;
            }
          }
          showFrame(message, events);
        }
      }
    } finally {
      if (playback === controller) {
        playback = undefined;
        cartopolyGame.setPlaying(false);
      }
    }
  }

  function armBacklog() {
    if (!activeAnimation || backlogTimer !== undefined) return;
    const nextMove = frames.find(({ message }) => message.seq > activeAnimation.seq);
    if (!nextMove) return;
    const remaining = cartopolyVisuals.movementTiming.backlog - (performance.now() - nextMove.receivedAt);
    backlogTimer = setTimeout(() => { activeAnimation?.controller.abort(); }, Math.max(0, remaining));
  }

  function queueFrame(message) {
    const tail = frames.at(-1);
    if (message.type === 'events' && !message.events.length &&
        tail?.message.type === 'events' && !tail.message.events.length && tail.message.seq === message.seq) {
      tail.message = message;
    } else {
      frames.push({ message, receivedAt: performance.now() });
    }
    if (!playback) drainFrames();
    else armBacklog();
  }

  function receive(message, queued = false) {
    switch (message.type) {
      case 'welcome':
        identity = message;
        welcomed = true;
        retryCount = 0;
        connectionStatus(awaitingReturn ? 'Rejoining table…' : '');
        if (awaitingReturn && !resume) rejoinRoom();
        if (!awaitingReturn && !view && !room) showHome();
        if (pendingInvite) {
          if (!awaitingReturn) openTable({ type: 'join_room', code: pendingInvite });
          pendingInvite = '';
        }
        break;
      case 'room_update': {
        const changedTable = (room ?? view)?.code !== message.code;
        const restoreHistory = changedTable || awaitingReturn || Boolean(view);
        if (view) {
          clearPending();
          stopPlayback();
          cartopolyGame.reset();
          view = board = result = null;
          seatExit = undefined;
          reviewingBoard = rematchUnavailable = false;
        }
        room = message;
        awaitingReturn = false;
        storeReturn(message.seat_token ? { room_code: message.code, seat_token: message.seat_token } : null,
          { code: message.code, spectate: message.you_seat === null });
        connectionStatus('');
        if (restoreHistory) cartopolySocial.setHistory(message.chat_history, changedTable);
        // Hosts and bots are ready on arrival. Wait for the server to confirm each seat.
        if (practiceBots && message.you_host && !message.listed && !message.rematch) {
          const count = message.seats.filter(seat => seat?.kind === 'bot').length;
          if (count < practiceBots && send({ type: 'add_bot' })) break;
          if (count === practiceBots && message.can_start && send({ type: 'start' })) break;
        }
        practiceBots = 0;
        screen('lobby', 'Cartopoly Lobby', 'Set up your match');
        cartopolyRooms.lobby(message);
        placeLookControls(false);
        break;
      }
      case 'match_start': {
        practiceBots = 0;
        if (!queued && playback && !awaitingReturn && view?.match_id === message.match_id) {
          observeSeat(message);
          queueFrame(message);
          break;
        }
        if (!queued) {
          stopPlayback();
          cartopolyGame.setPlaying(false);
        }
        const previous = view;
        if (offerResume) parked = Boolean(message.seat_token && message.state.phase !== 'finished');
        offerResume = false;
        const starting = !previous && room?.code === message.code && message.seq === 0;
        const openingMarket = starting && message.state.market;
        const changedTable = (view ?? room)?.code !== message.code;
        if (view?.match_id !== message.match_id) {
          cartopolyGame.reset();
          seatExit = undefined;
          result = null;
          reviewingBoard = false;
        }
        view = message;
        latestSeq = message.seq;
        board = message.board;
        room = null;
        awaitingReturn = false;
        if (pendingAction?.type !== 'resign' || previous?.match_id !== message.match_id) clearPending();
        observeSeat(message);
        storeReturn(message.seat_token ? { match_id: message.match_id, seat_token: message.seat_token } : null,
          { code: message.code, spectate: message.you_seat === null });
        connectionStatus('');
        cartopolySocial.setHistory(message.chat_history, changedTable);
        if (openingMarket) cartopolySfx.play('market', { level: 'other' });
        playTurnCue(previous, openingMarket ? .25 : 0);
        showMatch([], starting);
        break;
      }
      case 'events': {
        if (view?.match_id !== message.match_id || message.seq < view.seq) break;
        latestSeq = Math.max(latestSeq, message.seq);
        observeSeat(message);
        if (pendingAction && pendingAction.type !== 'resign' && message.seq > pendingAction.seq) clearPending();
        if (parked) {
          view = message;
          showMatch();
          break;
        }
        queueFrame(message);
        break;
      }
      case 'match_end':
        if (view?.match_id !== message.match_id) break;
        if (!queued && playback) {
          queueFrame(message);
          break;
        }
        result = message;
        showMatch();
        break;
      case 'rematch_closed':
        if (view?.match_id === message.match_id) {
          rematchUnavailable = true;
          updatePlayAgain();
        }
        break;
      case 'chat':
        if (view || room) {
          cartopolySocial.receiveLine(message);
          if (!message.system && !message.reaction) cartopolySfx.play('chat', { level: soundLevel(message.seat) });
        }
        break;
      case 'emote':
        if (view || room) {
          cartopolySocial.receiveEmote(message.seat, message.emote, soundLevel(message.seat));
        }
        break;
      case 'throw':
        if (view || room) {
          const level = soundLevel(message.from_seat, message.target_seat);
          cartopolySocial.receiveThrow(message.from_seat, message.target_seat, message.item, { level });
        }
        break;
      case 'room_closed':
        if (message.reason === 'expired' && result) {
          storeReturn(null, null);
          byId('menu-invite').hidden = true;
          rematchUnavailable = true;
          updatePlayAgain();
          updateSocial(null);
          break;
        }
        resetTable();
        alertPlayer(({ replaced: 'You have rejoined this seat in another tab.', expired: 'This room has expired.' })[message.reason] ?? '');
        const nextTable = afterLeave;
        afterLeave = undefined;
        if (message.reason !== 'left' || !nextTable || !send(nextTable)) practiceBots = 0;
        break;
      case 'error':
        handleError(message);
        break;
    }
  }

  function retry() {
    practiceBots = 0;
    afterLeave = undefined;
    clearPending();
    welcomed = false;
    awaitingReturn = Boolean(resume || bookmark);
    connectionStatus(awaitingReturn ? 'Connection lost. Rejoining table…' : 'Connection lost. Reconnecting…');
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, Math.min(700 * 2 ** retryCount++, 10000));
  }

  function connect() {
    if (socket && socket.readyState < WebSocket.CLOSING) return;
    let connection;
    try { connection = new WebSocket(url); }
    catch { retry(); return; }
    socket = connection;
    welcomed = false;
    awaitingReturn = Boolean(resume || bookmark);
    lastFrame = Date.now();
    connection.addEventListener('open', () => {
      if (socket !== connection) return;
      const hello = { type: 'hello' };
      if (guestName) hello.name = guestName;
      if (resume) hello.resume = resume;
      raw(hello);
    });
    connection.addEventListener('message', ({ data }) => {
      if (socket !== connection) return;
      lastFrame = Date.now();
      let message;
      try { message = JSON.parse(data); } catch { return; }
      if (message && typeof message.type === 'string') receive(message);
    });
    connection.addEventListener('close', () => {
      if (socket !== connection) return;
      socket = null;
      retry();
    });
  }

  function reconnectOnReturn() {
    if (socket?.readyState === WebSocket.OPEN) {
      if (Date.now() - lastFrame <= 40000) {
        raw({ type: 'ping' });
        return;
      }
      socket.close();
    }
    clearTimeout(retryTimer);
    connect();
  }

  function setGuestName(name) {
    if (currentScreen !== 'home' || !identity?.guest) return;
    guestName = name;
    remember(nameKey, name);
    alertPlayer();
    const previous = socket;
    socket = null;
    previous?.close();
    welcomed = false;
    clearTimeout(retryTimer);
    connectionStatus('Updating guest name…');
    connect();
  }

  function init() {
    byId('dismiss-error').innerHTML = mark('close');
    byId('dismiss-error').addEventListener('click', () => alertPlayer());
    byId('return-results').addEventListener('click', () => {
      setTableOptions(false);
      reviewingBoard = false;
      showMatch();
    });
    byId('leave-match').addEventListener('click', () => {
      setTableOptions(false);
      leave();
    });
    phoneLandscape.addEventListener('change', placeTableTools);
    phonePortrait.addEventListener('change', placeTableTools);
    const feedbackObserver = new ResizeObserver(positionFeedback);
    feedbackObserver.observe(byId('site-bar'));
    feedbackObserver.observe(document.querySelector('.game-feedback'));
    window.addEventListener('scroll', positionFeedback, { passive: true });
    const optionsToggle = byId('table-options-toggle');
    const menu = byId('table-options');
    optionsToggle.addEventListener('click', () => setTableOptions(true));
    byId('close-table-options').addEventListener('click', () => setTableOptions(false));
    byId('menu-invite').addEventListener('click', ({ currentTarget }) => {
      if (!currentTarget.hidden && view?.code) window.CartofiaInvite.open({ game: 'cartopoly', code: view.code }, currentTarget);
    });
    menu.addEventListener('cancel', (event) => {
      event.preventDefault();
      setTableOptions(false);
    });
    menu.addEventListener('click', (event) => {
      if (event.target !== menu) return;
      const { left, top, right, bottom } = menu.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) setTableOptions(false);
    });
    menu.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        return;
      }
      if (event.key !== 'Tab') return;
      const controls = [...menu.querySelectorAll('button, select, input, summary')]
        .filter((control) => !control.disabled && control.getClientRects().length);
      const index = controls.indexOf(document.activeElement);
      if ((!event.shiftKey && index === controls.length - 1) || (event.shiftKey && index <= 0)) {
        event.preventDefault();
        controls[event.shiftKey ? controls.length - 1 : 0]?.focus();
      }
    });
    byId('menu-help').addEventListener('click', () => {
      setTableOptions(false);
      cartopolyGame.showHelp(optionsToggle);
    });
    byId('menu-site').addEventListener('click', () => {
      setTableOptions(false);
      window.cartofiaSite?.openMenu(optionsToggle);
    });
    const mute = byId('sound-mute');
    const volume = byId('sound-volume');
    const syncMute = () => {
      mute.setAttribute('aria-pressed', String(cartopolySfx.muted));
      mute.textContent = cartopolySfx.muted ? 'Unmute' : 'Mute';
    };
    mute.addEventListener('click', () => {
      cartopolySfx.setMuted(!cartopolySfx.muted);
      syncMute();
    });
    volume.addEventListener('input', () => cartopolySfx.setVolume(volume.valueAsNumber / 100));
    volume.value = Math.round(cartopolySfx.volume * 100);
    syncMute();
    const resign = byId('resign-dialog');
    const resignButton = byId('resign-match');
    resignButton.addEventListener('click', () => {
      if (resignButton.hidden || resignButton.disabled || resign.open) return;
      setTableOptions(false);
      resign.returnValue = '';
      resign.showModal();
    });
    resign.addEventListener('close', () => {
      if (resign.returnValue === 'resign' && !resignButton.hidden && !resignButton.disabled && !action({ type: 'resign' }) && online()) {
        alertPlayer('Wait for your last action to finish, then try again.');
      }
      if (!optionsToggle.hidden) optionsToggle.focus({ preventScroll: true });
    });
    initFullscreen();
    showHome();
    connectionStatus('Connecting…');
    connect();
    setInterval(playClockTick, 180);
    setInterval(() => {
      if (!socket || socket.readyState >= WebSocket.CLOSING) return;
      if (Date.now() - lastFrame > 40000) socket.close();
      else raw({ type: 'ping' });
    }, 10000);
    window.addEventListener('online', reconnectOnReturn);
    window.addEventListener('pageshow', reconnectOnReturn);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) reconnectOnReturn();
    });
  }

  return { init, action, send, openTable, rejoinSavedTable, leave, setGuestName, showBoard };
})();

cartopolyClient.init();

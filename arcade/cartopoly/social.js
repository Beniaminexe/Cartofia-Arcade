const cartopolySocial = (() => {
  const previews = [
    ['chat', 'Chat open'], ['chat-unread', 'Chat unread'], ['chat-slow', 'Chat slow'],
    ['emotes', 'Emote picker'], ['emote-pop', 'Emote pop'], ['emote-slow', 'Emote slow'],
    ['throw-menu', 'Throw menu'], ['throw-flight', 'Throw flight'], ['throw-impact', 'Throw impact'], ['throw-slow', 'Throw slow']
  ];
  const preview = document.body.hasAttribute('data-preview');
  const previewHistory = [
    { seat: 1, text: 'Anyone selling in Mash Quarter?' },
    { seat: 2, text: 'Worth a shot!' },
    { system: true, name: 'Tofi', text: 'Trade: Rösti gave Hash Brown Pier to Chip for 290 G.' },
    { seat: 3, text: 'That auction was close.' },
    { seat: 0, text: 'Good luck this round!' }
  ];
  const effects = document.querySelector('.throwables-overlay');
  const activeThrows = new Set();
  const announcement = document.querySelector('#announcement');
  const drawer = matchMedia('(max-width: 1079px)');
  const portrait = matchMedia('(orientation: portrait) and (max-width: 680px)');
  const landscape = matchMedia('(orientation: landscape) and (max-width: 1000px) and (max-height: 500px)');
  const wideMatch = matchMedia('(min-width: 900px) and (min-height: 501px), (width > 1000px) and (orientation: landscape)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const control = (key) => document.querySelector(`[data-social="${key}"]`);
  const playerRow = (seat) => document.querySelector(`[data-social-player="${seat}"]`);
  const boardPiece = (seat) => document.querySelector(`[data-social-piece="${seat}"]`);
  const avatar = (seat) => playerRow(seat)?.querySelector('.token');
  const targetButton = (seat) => document.querySelector(`[data-social-target="${seat}"]`);
  const chatPreference = 'cartopoly-chat-open';
  let live = { seats: [], seat: null, online: false };
  let container;
  let sidebar;
  let fixtureFeedback = false;
  let tradeOffers = 0;
  let replies = 0;
  let seededPreview = false;
  let naturalScrollEnd = null;

  function element(tag, className, content) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (content !== undefined) node.textContent = content;
    return node;
  }

  function symbol(text, className) {
    const icon = element('span', className, text);
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  const seatInfo = seat => preview ? players[seat] : live.seats[seat];
  const showLine = ({ system, text }) => !system || !/^Trade (proposed|declined):/.test(text);

  function layout() {
    const mode = sidebar ? landscape.matches ? 'landscape' : wideMatch.matches ? 'dock' : 'portrait' :
      portrait.matches ? 'portrait' : drawer.matches ? 'modal' : 'inline';
    return { mode, sidebar, playersPanel: sidebar?.querySelector('#table-players'),
      playersList: sidebar?.querySelector('.players-list'), tabBar: sidebar?.querySelector('.game-sidebar-tabs') };
  }

  function savedChatOpen() {
    try { return sessionStorage.getItem(chatPreference) === 'true'; } catch { return false; }
  }

  function setChat(open, user = false, focus = false) {
    if (open) {
      const restorePosition = preserveChatPosition();
      shared.open({ focus: focus && !drawer.matches, user });
      restorePosition?.();
    } else {
      shared.close({ restoreFocus: user });
    }
  }

  function clearScrollReserve() {
    if (naturalScrollEnd === null) return;
    document.body.style.removeProperty('--match-scroll-height');
    naturalScrollEnd = null;
  }

  function preserveChatPosition() {
    const top = window.scrollY;
    if (!top || !sidebar || layout().mode !== 'portrait') return;
    return () => {
      clearScrollReserve();
      const end = Math.max(0, document.scrollingElement.scrollHeight - innerHeight);
      // Keep enough space to preserve the viewport until the player scrolls back.
      if (top > end) {
        naturalScrollEnd = end;
        document.body.style.setProperty('--match-scroll-height', `${top + innerHeight}px`);
      }
      if (window.scrollY !== top) window.scrollTo({ top, behavior: 'instant' });
    };
  }

  const botReplies = [
    { seat: 1, text: 'See you on the board!' },
    { seat: 3, text: 'One more round?' },
    { seat: 2, text: 'Let’s see where the dice land.' }
  ];

  const icon = document.createElement('template');
  icon.innerHTML = mark('smile');
  const shared = Social.mount({
    layout, chatButton: () => control('chat'), emoteIcon: icon.content.firstElementChild,
    ownName: preview ? 'You' : undefined, dismissOutside: true,
    escapeCloses: () => !document.querySelector('.overlay:not([hidden])'),
    available: () => preview || live.seat !== null && live.online,
    chatEmotes: () => !preview && live.seat !== null,
    expandable: mode => Boolean(sidebar) || mode === 'portrait',
    preserveScroll: () => Boolean(sidebar),
    beforeResize: preserveChatPosition,
    pickerContainer: kind => sidebar && kind === 'emotes' ? sidebar.querySelector('.social-chat-log') : null,
    placeholder: () => preview || live.seat !== null && live.online ? 'Message the table…' :
      live.seat === null ? 'Spectators can read chat' : 'Connecting…',
    onOpenChange(open, user) {
      if (user && sidebar && !drawer.matches) {
        try { sessionStorage.setItem(chatPreference, String(open)); } catch {}
      }
    },
    stylePlayer(line, marker, { pawn }, player) {
      const piece = preview ? player : cartopolyVisuals.pawn(pawn);
      if (!piece) return;
      line.style.setProperty('--speaker', piece.ink);
      line.dataset.pawn = piece.id;
      marker.className = 'social-pawn-mark';
      marker.innerHTML = cartopolyVisuals.pawnImage(piece);
    },
    send: {
      chat(text) {
        if (!preview) return live.send({ type: 'chat', text });
        receiveLine({ seat: 0, text });
        const reply = botReplies[replies++ % botReplies.length];
        setTimeout(() => receiveLine(reply), 950);
      },
      emote(emote) {
        if (!preview) return live.send({ type: 'emote', emote });
        const item = SocialEmotes.get(emote);
        showEmote(0, item);
        announce(`You sent ${item.label}.`);
      },
      throw(to, item) {
        if (!preview) return live.send({ type: 'throw', target_seat: to, item });
        playThrow(0, to, item);
        announce(`You threw ${Throwables.get(item).label.toLowerCase()} at ${players[to].name}.`);
      }
    },
    onEmote(seat, item, { level }) {
      showEmote(seat, item);
      if (!preview) cartopolySfx.play(item.sound, { level });
      announce(`${seatInfo(seat)?.name ?? 'A player'} sent an emote.`);
    },
    onThrow: ({ from, to, item, options }) => showThrow(from, to, item, options)
  });

  function mount(next) {
    if (container === next) return;
    clearScrollReserve();
    container = next;
    sidebar = next.matches('.game-sidebar') ? next : null;
    shared.setContainer(next);
    if (preview) {
      shared.setPlayers(players);
      shared.setSelf(0);
      if (!seededPreview) {
        shared.setHistory(previewHistory);
        shared.setUnread(3);
        seededPreview = true;
      }
    }
    if (sidebar && !drawer.matches && savedChatOpen()) setChat(true);
    shared.refresh();
  }

  function setLive(context) {
    live = context;
    shared.setPlayers(live.seats);
    shared.setSelf(live.seat);
    if (!live.online || live.seat === null) shared.closePicker();
    shared.refresh();
  }

  function dismiss({ keepDock = false } = {}) {
    shared.closePicker();
    if (!(keepDock && sidebar && !drawer.matches)) shared.close();
  }

  function setHistory(lines, clearDraft = false) {
    shared.setHistory(lines.filter(showLine));
    if (clearDraft) {
      dismiss();
      clearEffects();
      shared.clearDraft();
    }
  }

  function receiveLine(line) {
    if (showLine(line)) shared.receive({ ...line, type: 'chat' });
  }

  function receiveEmote(seat, emote, level) {
    shared.receive({ type: 'emote', seat, emote, level });
  }

  function receiveThrow(from, to, item, options) {
    return shared.receive({ type: 'throw', from, to, item, options });
  }

  function clearReaction(anchor) {
    anchor.querySelector('.social-reaction')?.remove();
    anchor.classList.remove('is-reacting');
  }

  function showEmote(seat, item, hold = false) {
    for (const anchor of [playerRow(seat), boardPiece(seat)]) {
      if (!anchor) continue;
      clearReaction(anchor);
      anchor.classList.add('is-reacting');
      const bubble = symbol(item.emoji, 'social-reaction social-emoji');
      anchor.append(bubble);
      if (!hold) {
        const { keyframes, ...timing } = motion.matches ? item.animation.reduced : item.animation.bubble;
        bubble.animate(keyframes, timing).finished.then(() => {
          if (bubble.isConnected) clearReaction(anchor);
        });
      }
    }
  }

  function announce(message) {
    announcement.textContent = message;
  }

  for (const query of [drawer, portrait, landscape, wideMatch]) query.addEventListener('change', () => {
    clearScrollReserve();
    shared.setLayout();
    if (sidebar && !drawer.matches && savedChatOpen()) setChat(true);
  });
  window.addEventListener('scroll', () => {
    if (naturalScrollEnd !== null && scrollY <= naturalScrollEnd) clearScrollReserve();
  }, { passive: true });

  document.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { social, socialTarget } = button.dataset;
    if (social === 'chat') setChat(!shared.isOpen(), true, true);
    if (social === 'emotes' && !button.matches('.chat-emotes')) {
      if (sidebar) {
        if (!shared.isOpen()) setChat(true);
        shared.openPicker(sidebar.querySelector('.chat-emotes'), 'emotes');
      } else {
        shared.openPicker(button, 'emotes');
      }
    }
    if (socialTarget !== undefined) shared.openPicker(button, 'throw', Number(socialTarget));
  });

  function visiblePawn(seat) {
    const pawn = boardPiece(seat);
    if (!pawn || getComputedStyle(pawn).visibility === 'hidden') return null;
    const { left, top, right, bottom, width, height } = pawn.getBoundingClientRect();
    return width && height && left < innerWidth && right > 0 && top < innerHeight && bottom > 0 ? pawn : null;
  }

  function playThrow(from, to, item, { preview: phase, sound, level } = {}) {
    const target = () => visiblePawn(to) || avatar(to);
    sound ??= typeof cartopolySfx === 'undefined' ? true : cue => cartopolySfx.play(cue, { level });
    const playback = Throwables.play({
      from: visiblePawn(from) || avatar(from), to: target, item, layer: effects, field: document.querySelector('.board'),
      reactions: () => [target(), playerRow(to)], pulseOnBurst: true, preview: phase, sound,
    });
    if (playback) {
      activeThrows.add(playback);
      playback.finished.finally(() => activeThrows.delete(playback));
    }
    return playback;
  }

  function isPreview(view) {
    return previews.some(([key]) => key === view);
  }

  function clearEffects() {
    for (const playback of activeThrows) playback.cancel();
    activeThrows.clear();
    document.querySelectorAll('.is-reacting').forEach(clearReaction);
  }

  function leavePreview(previous, nextScene, overlayOpen) {
    shared.closePicker();
    clearEffects();
    if (previous === 'emote-slow') shared.showNotice('');
    if (isPreview(previous) || nextScene !== 'board' || overlayOpen) setChat(false);
    if (fixtureFeedback) {
      shared.setDraft('');
      shared.setStatus();
      fixtureFeedback = false;
    }
  }

  function showPreview(view) {
    if (view === 'chat' || view === 'chat-slow') setChat(true);
    if (view === 'chat-unread') {
      setChat(false);
      shared.setUnread(3);
    }
    if (view === 'chat-slow') {
      fixtureFeedback = true;
      shared.setDraft('Save a spot for me at the next auction!');
      shared.setStatus('Slow down · One line every 1.5 s');
    }
    if (view === 'emotes') shared.openPicker(control('emotes'), 'emotes', null, { focus: false });
    if (view === 'emote-pop') showEmote(2, SocialEmotes.get('🎉'), true);
    if (view === 'emote-slow') shared.showNotice('Slow down · One emote every 2 s', true);
    if (view === 'throw-menu' || view === 'throw-slow') {
      shared.openPicker(targetButton(1), 'throw', 1, { focus: false, cooldownPreview: view === 'throw-slow' });
    }
    if (view === 'throw-flight') playThrow(0, 3, 'tomato', { preview: 'flight' });
    if (view === 'throw-impact') playThrow(0, 1, 'tomato', { preview: 'impact' });
  }

  function demoTrade(tradeForm, summary) {
    const accepted = tradeOffers++ % 2 === 0;
    const text = accepted ? 'Rösti accepted your trade.' : 'Rösti declined your trade.';
    setTimeout(() => {
      if (accepted) receiveLine({ system: true, name: 'Tofi', text: summary });
      if (tradeForm.isConnected) tradeForm.querySelector('#trade-note').textContent = text;
    }, 1300);
  }

  function tools({ seated = true, emotes: withEmotes = true } = {}) {
    return `<div class="social-tools">
      ${withEmotes && seated ? `<button type="button" class="social-tool" data-social="emotes" aria-haspopup="dialog" aria-controls="social-popover" aria-expanded="false">${mark('smile')} Emotes</button>` : ''}
      <button type="button" class="social-tool" data-social="chat" aria-controls="table-chat" aria-expanded="false">${mark('chat')} Chat <span class="social-unread" hidden></span></button>
    </div>`;
  }

  function showThrow(from, to, id, options) {
    const item = Throwables.get(id);
    const playback = playThrow(from, to, id, options);
    announce(`${seatInfo(from)?.name ?? 'A player'} threw ${item.label.toLowerCase()} at ${seatInfo(to)?.name ?? 'another player'}.`);
    return playback;
  }

  return { previews, mount, refresh: shared.refresh, dismiss, tools, setLive, setHistory,
    serverFeedback: shared.report, isPreview, leavePreview, showPreview, demoTrade, receiveLine, receiveEmote, receiveThrow };
})();

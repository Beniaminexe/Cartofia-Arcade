const rummySocial = (() => {
  'use strict';
  const portrait = matchMedia('(orientation: portrait) and (max-width: 680px)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const effects = document.querySelector('.throwables-overlay');
  const announcement = document.getElementById('announcement');
  const activeThrows = new Set();
  const panel = seat => document.querySelector('[data-social-player="' + seat + '"]');
  const circle = seat => panel(seat)?.querySelector('.rt-avatar') || panel(seat)?.querySelector('.social-avatar');
  const colors = { sprout: '#9edb86', wedge: '#f6a678', fries: '#c2abff',
    sack: '#ffb5c8', tractor: '#78baff', crown: '#fed061' };
  let live = { seats: [], seat: null, online: false };
  const name = seat => live.seats[seat]?.name || 'A player';
  function level(actor, target) {
    if (live.seat != null && actor === live.seat) return 'self';
    if (live.seat != null && target === live.seat) return 'involved';
    return live.seats[actor]?.kind === 'bot' ? 'bot' : 'other';
  }

  const style = document.createElement('style');
  style.textContent = `
    .rummy { --social-surface: #192722; --social-border: #426053; --social-accent: #ffd469; --social-muted: #c3d6cc; }
    .rummy .social-chat:not([data-compact]) .social-line:not([data-event]) { grid-template-columns: 28px 1fr; }
    .rummy .social-pawn-mark { grid-row: span 2; align-self: center; }
    .rummy .social-pawn-mark img { width: 100%; display: block; }
    .rr .social-reaction { position: absolute; top: 0; left: 30px; font-size: 26px; pointer-events: none; }
    @media (prefers-reduced-motion: reduce) { .rummy .social-chat { animation: none; } }
  `;
  document.head.append(style);

  // Keep one chat outside #scene. RummyView replaces the entire scene on a deal.
  const shared = Social.mount({
    container: document.body, fallbackStyles: true,
    layout: () => portrait.matches ? 'portrait' : 'modal',
    chatButton: () => document.querySelector('#scene [data-social="chat"]'),
    dismissOutside: true, escapeCloses: () => true,
    available: () => live.seat != null && live.online,
    chatEmotes: () => live.seat != null,
    placeholder: () => live.seat == null ? 'Spectators can read chat' :
      live.online ? 'Message the table…' : 'Connecting…',
    stylePlayer(line, marker, entry, player) {
      const avatar = entry.avatar || player?.avatar;
      if (!Object.hasOwn(colors, avatar)) return;
      line.style.setProperty('--speaker', colors[avatar]);
      marker.className = 'social-pawn-mark';
      marker.append(RummyTiles.image('avatars/' + avatar + '.svg'));
    },
    send: {
      chat: text => live.send({ type: 'chat', text }),
      emote: emote => live.send({ type: 'emote', emote }),
      throw: (target_seat, item) => live.send({ type: 'throw', target_seat, item }),
    },
    onChat(message) {
      if (!message.system && !message.reaction) rummySfx.play('chat', { level: level(message.seat) });
    },
    onEmote(seat, item) {
      const anchor = panel(seat);
      if (!anchor) return;
      anchor.querySelector('.social-reaction')?.remove();
      const bubble = document.createElement('span');
      bubble.className = 'social-reaction social-emoji';
      bubble.textContent = item.emoji;
      bubble.setAttribute('aria-hidden', 'true');
      anchor.append(bubble);
      const { keyframes, ...timing } = motion.matches ? item.animation.reduced : item.animation.bubble;
      bubble.animate(keyframes, timing).finished.then(() => bubble.remove(), () => bubble.remove());
      announcement.textContent = name(seat) + ' sent ' + item.label + '.';
      rummySfx.play(item.sound, { level: level(seat) });
    },
    onThrow({ from, to, item }) {
      const playback = Throwables.play({
        from: circle(from), to: () => circle(to), item, layer: effects,
        field: document.querySelector('.rt-felt') || document.getElementById('room-seats'),
        reactions: () => [circle(to), panel(to)], pulseOnBurst: true,
        sound: cue => rummySfx.play(cue, { level: level(from, to) }),
      });
      if (!playback) return;
      activeThrows.add(playback);
      playback.finished.finally(() => activeThrows.delete(playback));
      announcement.textContent = name(from) + ' threw ' + Throwables.get(item).label.toLowerCase() + ' at ' + name(to) + '.';
      return playback;
    },
  });

  portrait.addEventListener('change', () => shared.setLayout());
  document.getElementById('scene').addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { social, socialTarget } = button.dataset;
    if (social === 'chat') {
      if (shared.isOpen()) shared.close({ restoreFocus: true });
      else shared.open({ focus: !portrait.matches, user: true });
    }
    if (social === 'emotes') shared.openPicker(button, 'emotes');
    if (socialTarget !== undefined) shared.openPicker(button, 'throw', Number(socialTarget));
  });

  function dismiss() {
    shared.closePicker();
    shared.close();
    for (const playback of activeThrows) playback.cancel();
    activeThrows.clear();
  }
  function setLive(context) {
    live = context;
    shared.setPlayers(live.seats);
    shared.setSelf(live.seat);
    if (!live.online || live.seat == null) shared.closePicker();
    shared.refresh();
  }
  function receive(message) {
    if (message.type === 'throw') {
      return shared.receive({ ...message, from: message.from_seat, to: message.target_seat });
    }
    return shared.receive(message);
  }
  return {
    setLive, receive, dismiss, report: shared.report, refresh: shared.refresh,
    history: lines => shared.setHistory(lines || []),
    reset() { dismiss(); shared.clear(); },
  };
})();

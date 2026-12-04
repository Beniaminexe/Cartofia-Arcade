const cartopolySocial = (() => {
  const previews = [
    ['chat', 'Chat open'], ['chat-unread', 'Chat unread'], ['chat-slow', 'Chat slow'],
    ['emotes', 'Emote picker'], ['emote-pop', 'Emote pop'], ['emote-slow', 'Emote slow'],
    ['throw-menu', 'Throw menu'], ['throw-flight', 'Throw flight'], ['throw-impact', 'Throw impact'], ['throw-slow', 'Throw slow']
  ];
  const emotes = [
    ['👍', 'Thumbs up'], ['😂', 'Laugh'], ['😮', 'Surprised'], ['😡', 'Angry'],
    ['🎉', 'Celebrate'], ['😭', 'Cry'], ['🔥', 'Fire'], ['🥔', 'Potato']
  ];
  const throws = {
    tomato: { label: 'Tomato', icon: '🍅', colors: ['#fb5d52', '#ff9f80', '#ffdb74'], splat: true },
    egg: { label: 'Egg', icon: '🥚', colors: ['#ffc14f', '#ffedcb', '#fff8e7'], splat: true },
    rose: { label: 'Rose', icon: '🌹', colors: ['#ff6482', '#ff97b7', '#f6d0ce'] },
    potato: { label: 'Potato', icon: '🥔', colors: ['#dc9b57', '#f8ca8a', '#fff2c0'] },
    water: { label: 'Water', icon: '💧', colors: ['#50b7ef', '#8fdfff', '#e0ffff'], splat: true },
    confetti: { label: 'Confetti', icon: '🎉', colors: ['#ff839c', '#ffdb74', '#76e8c4', '#c5a4ff'] }
  };
  const historyLimit = 30;
  const chatLimit = 200;
  const chatPreference = 'cartopoly-chat-open';
  const intervals = { chat: 1500, emotes: 2000, throw: 3000 };
  const nextSend = { chat: 0, emotes: 0, throw: 0 };
  const preview = document.body.hasAttribute('data-preview');
  const history = preview ? [
    { seat: 1, text: 'Anyone selling in Mash Quarter?' },
    { seat: 2, text: 'Worth a shot!' },
    { system: true, name: 'Tofi', text: 'Trade: Rösti gave Hash Brown Pier to Chip for 290 G.' },
    { seat: 3, text: 'That auction was close.' },
    { seat: 0, text: 'Good luck this round!' }
  ] : [];
  const chat = document.querySelector('#social-chat-template').content.firstElementChild.cloneNode(true);
  const form = chat.querySelector('form');
  const input = form.elements.message;
  const limit = chat.querySelector('#chat-limit');
  const chatStatus = chat.querySelector('.social-chat-status');
  const chatLog = chat.querySelector('.social-chat-log');
  const chatList = chat.querySelector('.social-chat-list');
  const expand = chat.querySelector('.chat-expand');
  const chatEmotes = chat.querySelector('.chat-emotes');
  if (chatEmotes) chatEmotes.innerHTML = mark('smile');
  const popup = document.querySelector('#social-popover');
  const effects = document.querySelector('.social-effects');
  const notice = document.querySelector('.social-notice');
  const announcement = document.querySelector('#announcement');
  const drawer = matchMedia('(max-width: 1079px)');
  const portrait = matchMedia('(orientation: portrait) and (max-width: 680px)');
  const landscape = matchMedia('(orientation: landscape) and (max-width: 1000px) and (max-height: 500px)');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const control = (key) => document.querySelector(`[data-social="${key}"]`);
  const playerRow = (seat) => document.querySelector(`[data-social-player="${seat}"]`);
  const boardPiece = (seat) => document.querySelector(`[data-social-piece="${seat}"]`);
  const avatar = (seat) => playerRow(seat)?.querySelector('.token');
  const targetButton = (seat) => document.querySelector(`[data-social-target="${seat}"]`);
  let unread = preview ? 3 : 0;
  let live = { seats: [], seat: null, online: false };
  let opener;
  let popupTimer;
  let noticeTimer;
  let chatStatusTimer;
  let fixtureFeedback = false;
  let tradeOffers = 0;
  let replies = 0;
  let sidebar;
  let playersPanel;
  let tabs;
  let swipeStart;
  const sidebarObserver = new ResizeObserver(measureSidebar);
  const sideChat = () => sidebar && landscape.matches;
  const modalChat = () => drawer.matches && !portrait.matches && !sideChat();
  const compactChat = () => portrait.matches || sideChat();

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

  const ownSeat = () => preview ? 0 : live.seat;
  const seatInfo = (seat) => preview ? players[seat] : live.seats[seat];
  function eventKind(text) {
    if (/^Trade(?::| accepted:)/.test(text)) return 'accepted';
    if (text.endsWith(' resigned.')) return 'resigned';
    return '';
  }

  const showLine = ({ system, text }) => !system || eventKind(text);

  function chatLine({ seat, text, name, system, pawn }) {
    const line = element('li', 'social-line');
    const body = element('span', 'social-line-text', text);
    if (system) {
      line.dataset.event = eventKind(text);
      line.append(symbol(line.dataset.event === 'resigned' ? '•' : '✓', 'social-event-icon'),
        element('strong', 'social-line-name', name), body);
    } else {
      const piece = preview ? players[seat] : cartopolyVisuals.pawn(pawn);
      line.style.setProperty('--speaker', piece?.ink ?? 'var(--social-accent)');
      const speaker = preview && seat === ownSeat() ? 'You' : name ?? seatInfo(seat)?.name ?? 'Player';
      const marker = element('span', piece ? 'social-pawn-mark' : 'social-line-dot');
      if (piece) {
        line.dataset.pawn = piece.id;
        marker.innerHTML = cartopolyVisuals.pawnImage(piece);
      }
      line.append(marker, element('strong', 'social-line-name', speaker), body);
    }
    return line;
  }

  function renderHistory() {
    if (!compactChat()) {
      chatList.replaceChildren(...history.map(chatLine));
      return;
    }
    const rows = [];
    const lastThrows = new Map();
    for (const entry of history) {
      const row = { entry, count: 1 };
      if (entry.reaction === 'throw') {
        const key = JSON.stringify([entry.seat, entry.text]);
        const previous = lastThrows.get(key);
        if (previous && entry.ts - previous.first <= 10_000) {
          previous.count++;
          continue;
        }
        row.first = entry.ts;
        lastThrows.set(key, row);
      }
      rows.push(row);
    }
    const shortThrow = Object.entries(throws).map(([kind, item]) => {
      const article = kind === 'egg' ? 'an ' : ['water', 'confetti'].includes(kind) ? '' : 'a ';
      return [`Threw ${article}${kind} at `, item.icon];
    });
    chatList.replaceChildren(...rows.map(({ entry, count }, index) => {
      const line = chatLine(entry);
      const previous = rows[index - 1]?.entry;
      if (!entry.system && !previous?.system && previous?.seat === entry.seat) line.dataset.continued = '';
      if (entry.reaction === 'throw') {
        const match = shortThrow.find(([prefix]) => entry.text.startsWith(prefix));
        if (match) {
          const [prefix, icon] = match;
          const target = entry.text.slice(prefix.length).replace(/\.$/, '');
          line.querySelector('.social-line-text').textContent = `${icon} → ${target}${count > 1 ? ` ×${count}` : ''}`;
        }
      }
      return line;
    }));
  }

  function updateUnread() {
    for (const button of [control('chat'), tabs?.querySelector('#chat-tab')]) {
      if (!button) continue;
      const badge = button.querySelector('.social-unread');
      badge.textContent = unread > 99 ? '99+' : String(unread);
      badge.hidden = unread === 0;
      button.setAttribute('aria-label', unread ? `Chat, ${unread} unread` : 'Chat');
    }
  }

  const chatVisible = () => chat.open && sidebar?.dataset.chatTab !== 'players';

  function savedChatOpen() {
    try { return sessionStorage.getItem(chatPreference) === 'true'; } catch { return false; }
  }

  function selectSidebarTab(showChat) {
    if (!tabs || tabs.hidden) return;
    sidebar.dataset.chatTab = showChat ? 'chat' : 'players';
    const [playersTab, chatTab] = tabs.children;
    playersTab.setAttribute('aria-selected', String(!showChat));
    chatTab.setAttribute('aria-selected', String(showChat));
    playersTab.tabIndex = showChat ? -1 : 0;
    chatTab.tabIndex = showChat ? 0 : -1;
    playersPanel.inert = showChat;
    chat.inert = !showChat;
    refresh();
  }

  function measureSidebar() {
    if (!sidebar?.isConnected) return;
    const list = playersPanel.querySelector('.players-list');
    const rosterHeight = playersPanel.offsetHeight + Math.max(0, list.scrollHeight - list.clientHeight);
    const needsTabs = sideChat() || !drawer.matches && sidebar.clientHeight - rosterHeight - 8 < 220;
    if (tabs.hidden === !needsTabs) return;
    const focused = document.activeElement;
    tabs.hidden = !needsTabs;
    sidebar.toggleAttribute('data-chat-tabs', needsTabs);
    if (needsTabs) {
      playersPanel.setAttribute('role', 'tabpanel');
      chat.setAttribute('role', 'tabpanel');
      selectSidebarTab(chat.open);
      if (chat.open && playersPanel.contains(focused)) tabs.querySelector('#chat-tab').focus({ preventScroll: true });
    } else {
      delete sidebar.dataset.chatTab;
      playersPanel.removeAttribute('role');
      chat.removeAttribute('role');
      playersPanel.inert = chat.inert = false;
      if (tabs.contains(focused)) (chat.open ? input : control('chat'))?.focus({ preventScroll: true });
      refresh();
    }
  }

  function receiveLine(line) {
    if (!showLine(line)) return;
    const scrollTop = chatLog.scrollTop;
    const nearBottom = chatLog.scrollHeight - chatLog.clientHeight - scrollTop < 40;
    history.push(line);
    const full = history.length > historyLimit;
    if (full) history.shift();
    if (compactChat()) {
      renderHistory();
      chatLog.scrollTop = scrollTop;
    } else {
      chatList.append(chatLine(line));
      if (full) chatList.firstElementChild.remove();
    }
    if (nearBottom || (!line.system && line.seat === ownSeat())) chatLog.scrollTop = chatLog.scrollHeight;
    if ((line.system || line.seat !== ownSeat()) && (!chatVisible() || document.hidden)) {
      unread += 1;
      updateUnread();
    }
  }

  function setChat(open, restoreFocus = false, focus = false) {
    const button = control('chat');
    if (!button || !chat.isConnected) return;
    if (sidebar && !drawer.matches && restoreFocus) {
      try { sessionStorage.setItem(chatPreference, String(open)); } catch {}
    }
    if (open) {
      closePopup();
      selectSidebarTab(true);
      if (!chat.open) {
        if (modalChat()) chat.showModal();
        else chat.show();
        if (portrait.matches && sidebar) {
          window.scrollTo({ top: 0, behavior: 'instant' });
        }
      }
      if (focus && !drawer.matches) input.focus({ preventScroll: true });
      unread = 0;
      updateUnread();
      chatLog.scrollTop = chatLog.scrollHeight;
    } else {
      chat.close();
      setExpanded(false);
      selectSidebarTab(false);
      if (restoreFocus) (tabs && !tabs.hidden ? tabs.children[0] : button).focus({ preventScroll: true });
    }
    refresh();
  }

  function updateCount() {
    limit.textContent = `${input.value.length} / ${chatLimit}`;
    form.toggleAttribute('data-near-limit', input.value.length > 150);
  }

  function setExpanded(expanded) {
    chat.toggleAttribute('data-expanded', expanded);
    expand.setAttribute('aria-expanded', String(expanded));
    expand.textContent = expanded ? 'Collapse' : 'Expand';
  }

  function setChatStatus(message = '', duration = 0) {
    clearTimeout(chatStatusTimer);
    chatStatus.textContent = message;
    if (duration) chatStatusTimer = setTimeout(() => setChatStatus(), duration);
  }

  function serverFeedback(message) {
    if (message && chat.open) setChatStatus(message, 6000);
  }

  function showNotice(message, hold = false) {
    clearTimeout(noticeTimer);
    notice.textContent = message;
    if (!hold) noticeTimer = setTimeout(() => { notice.textContent = ''; }, 2000);
  }

  function allowSend(kind) {
    const now = performance.now();
    if (now < nextSend[kind]) return false;
    nextSend[kind] = now + intervals[kind];
    return true;
  }

  chat.querySelector('.close-button').append(symbol('×', 'social-close-icon'));
  renderHistory();
  expand.addEventListener('click', () => setExpanded(!chat.hasAttribute('data-expanded')));
  chat.querySelector('.social-chat-head').addEventListener('pointerdown', event => {
    if (!portrait.matches || event.pointerType !== 'touch' || event.target.closest('button')) return;
    swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  });
  chat.querySelector('.social-chat-head').addEventListener('pointerup', event => {
    if (swipeStart?.id !== event.pointerId) return;
    if (event.clientY - swipeStart.y > 40 && Math.abs(event.clientX - swipeStart.x) < 40) setChat(false, true);
    swipeStart = undefined;
  });
  chat.querySelector('.social-chat-head').addEventListener('pointercancel', () => { swipeStart = undefined; });
  input.addEventListener('input', updateCount);
  const botReplies = [
    { seat: 1, text: 'See you on the board!' },
    { seat: 3, text: 'One more round?' },
    { seat: 2, text: 'Let’s see where the dice land.' }
  ];
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const message = input.value.replace(/\s+/g, ' ').trim().slice(0, chatLimit);
    if (!message || input.disabled) return;
    if (!allowSend('chat')) {
      setChatStatus('Slow down · One line every 1.5 s', intervals.chat);
      return;
    }
    if (!preview && !live.send({ type: 'chat', text: message })) {
      nextSend.chat = 0;
      return;
    }
    input.value = '';
    updateCount();
    setChatStatus();
    if (!preview) return;
    receiveLine({ seat: 0, text: message });
    const reply = botReplies[replies++ % botReplies.length];
    setTimeout(() => receiveLine(reply), 950);
  });

  chat.addEventListener('cancel', (event) => {
    event.preventDefault();
    setChat(false, true);
  });
  chat.addEventListener('click', (event) => {
    if (event.target !== chat || !modalChat()) return;
    const { left, right, top, bottom } = chat.getBoundingClientRect();
    if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
      setChat(false, true);
    }
  });
  function updateChatLayout() {
    const wasOpen = chatVisible();
    if (chat.open) setChat(false);
    expand.hidden = !portrait.matches;
    measureSidebar();
    renderHistory();
    if (wasOpen || (sidebar && !drawer.matches && savedChatOpen())) setChat(true);
  }
  expand.hidden = !portrait.matches;
  for (const query of [drawer, portrait, landscape]) query.addEventListener('change', updateChatLayout);

  function closePopup(restoreFocus = false) {
    if (!opener) return;
    const previous = opener;
    opener = null;
    popup.hidden = true;
    clearInterval(popupTimer);
    previous.setAttribute('aria-expanded', 'false');
    if (restoreFocus) previous.focus({ preventScroll: true });
  }

  function placePopup() {
    if (!opener) return;
    const anchor = opener.getBoundingClientRect();
    const { width, height } = popup.getBoundingClientRect();
    const left = Math.min(innerWidth - width - 8, Math.max(8, anchor.left + (anchor.width - width) / 2));
    const top = anchor.top - height - 8;
    popup.style.left = `${left}px`;
    popup.style.top = `${top >= 8 ? top : Math.max(8, Math.min(anchor.bottom + 8, innerHeight - height - 8))}px`;
  }

  function openPopup(button, kind, seat, { focus = true, cooldownPreview = false } = {}) {
    closePopup();
    opener = button;
    button.setAttribute('aria-expanded', 'true');
    popup.dataset.kind = kind;
    const header = element('header', 'social-popover-head');
    const title = element('h2', '', kind === 'emotes' ? 'Send an emote' : `Throw at ${seatInfo(seat)?.name ?? 'player'}`);
    title.id = 'social-popover-title';
    const close = element('button', 'close-button');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close picker');
    close.append(symbol('×', 'social-close-icon'));
    close.addEventListener('click', () => closePopup(true));
    header.append(title, close);
    const grid = element('div', 'social-options');
    const options = kind === 'emotes' ? emotes : Object.entries(throws);
    for (const [value, option] of options) {
      const choice = element('button', 'social-choice');
      choice.type = 'button';
      const isEmote = kind === 'emotes';
      const icon = element('span', 'social-emoji', isEmote ? value : option.icon);
      icon.setAttribute('aria-hidden', 'true');
      choice.append(icon);
      if (isEmote) {
        choice.setAttribute('aria-label', option);
        choice.title = option;
        choice.addEventListener('click', () => sendEmote(value));
      } else {
        choice.dataset.item = value;
        choice.append(element('span', '', option.label));
        choice.addEventListener('click', () => sendThrow(seat, value));
      }
      grid.append(choice);
    }
    popup.replaceChildren(header, grid);
    popup.hidden = false;
    if (kind === 'throw') {
      const cooldown = element('p', 'social-cooldown');
      cooldown.setAttribute('role', 'status');
      popup.append(cooldown);
      let lastSeconds;
      const update = () => {
        const seconds = cooldownPreview ? 3 : Math.max(0, Math.ceil((nextSend.throw - performance.now()) / 1000));
        if (lastSeconds === seconds) return;
        lastSeconds = seconds;
        cooldown.textContent = seconds ? `Slow down · Next throw in ${seconds} s` : '';
        for (const choice of grid.children) choice.disabled = seconds > 0;
        placePopup();
      };
      update();
      if (!cooldownPreview) popupTimer = setInterval(update, 200);
    }
    placePopup();
    if (focus) (grid.querySelector('button:not(:disabled)') || close).focus({ preventScroll: true });
  }

  function announce(message) {
    announcement.textContent = message;
  }

  const fade = [{ opacity: 0 }, { opacity: 1, offset: .22 }, { opacity: 1, offset: .65 }, { opacity: 0 }];

  function clearReaction(anchor) {
    anchor.querySelector('.social-reaction')?.remove();
    anchor.classList.remove('is-reacting');
  }

  function showEmote(seat, emoji, hold = false) {
    for (const anchor of [playerRow(seat), boardPiece(seat)]) {
      if (!anchor) continue;
      clearReaction(anchor);
      anchor.classList.add('is-reacting');
      const bubble = element('span', 'social-reaction social-emoji', emoji);
      bubble.setAttribute('aria-hidden', 'true');
      anchor.append(bubble);
      if (!hold) {
        const bounce = [
          { opacity: 0, transform: 'translateY(5px) scale(.45)' },
          { opacity: 1, transform: 'scale(1.13)', offset: .13 },
          { transform: 'scale(1)', offset: .22 },
          { opacity: 1, transform: 'translateY(-2px)', offset: .83 },
          { opacity: 0, transform: 'translateY(-12px) scale(.9)' }
        ];
        bubble.animate(motion.matches ? fade : bounce, motion.matches ? 650 : 2400).finished.then(() => {
          if (bubble.isConnected) clearReaction(anchor);
        });
      }
    }
  }

  function sendEmote(emoji) {
    closePopup(true);
    if (!allowSend('emotes')) {
      showNotice('Slow down · One emote every 2 s');
      return;
    }
    if (!preview) {
      if (!live.send({ type: 'emote', emote: emoji })) nextSend.emotes = 0;
      return;
    }
    showEmote(0, emoji);
    announce(`You sent ${emotes.find(([glyph]) => glyph === emoji)[1]}.`);
  }

  function center(node) {
    const { left, top, width, height } = node.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  }

  function effect(className, point, content) {
    const node = element('span', `social-effect ${className}`, content);
    node.style.left = `${point.x}px`;
    node.style.top = `${point.y}px`;
    effects.append(node);
    return node;
  }

  function impact(seat, kind, hold = false) {
    const target = avatar(seat);
    if (!target) return;
    const item = throws[kind];
    const flash = effect('social-impact', center(target));
    flash.dataset.item = kind;
    const core = element('span', item.splat ? 'social-splat' : 'social-impact-icon social-emoji',
      item.splat ? undefined : item.icon);
    core.style.setProperty('--particle', item.colors[0]);
    core.style.setProperty('--shine', item.colors[1]);
    flash.append(core);
    if (!motion.matches) {
      for (let i = 0; i < 10; i += 1) {
        const angle = (i / 10) * Math.PI * 2;
        const radius = 24 + (i % 3) * 7;
        const particle = element('i', 'social-particle');
        particle.style.setProperty('--particle', item.colors[i % item.colors.length]);
        const scatter = `translate(${Math.cos(angle) * radius}px, ${Math.sin(angle) * radius}px) rotate(${i * 39}deg)`;
        flash.append(particle);
        if (hold) particle.style.transform = scatter;
        else particle.animate([{ opacity: .15, transform: 'scale(.5)' }, { opacity: 1, offset: .35 },
          { opacity: 0, transform: scatter }], { duration: 650, easing: 'ease-out', fill: 'forwards' });
      }
    }
    if (!hold) {
      const burst = [{ opacity: 0, transform: 'scale(.35)' }, { opacity: 1, transform: 'scale(1.14)', offset: .16 },
        { opacity: 1, transform: 'scale(1)', offset: .6 }, { opacity: 0, transform: 'scale(.95)' }];
      flash.animate(motion.matches ? fade : burst, motion.matches ? 300 : 780).finished.then(() => flash.remove());
    }
  }

  function fly(from, to, kind, hold = false) {
    const start = avatar(from);
    const end = avatar(to);
    if (!start || !end) return 0;
    if (motion.matches) {
      impact(to, kind, hold);
      return 0;
    }
    const a = center(start);
    const b = center(end);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const distance = Math.hypot(dx, dy);
    const bow = Math.max(38, Math.min(80, distance * .3));
    const away = a.x < innerWidth * .65 ? 1 : -1;
    const path = Array.from({ length: 13 }, (_, index) => {
      const t = index / 12;
      const lift = 4 * t * (1 - t) * bow;
      const x = dx * t + lift * .75 * away;
      const y = dy * t - lift;
      const spin = (kind === 'potato' ? 640 : 380) * t;
      return { transform: `translate(${x}px, ${y}px) rotate(${spin}deg) scale(${.8 + .4 * Math.sin(Math.PI * t)})` };
    });
    const flying = effect('social-projectile social-emoji', a, throws[kind].icon);
    flying.dataset.item = kind;
    if (hold) {
      flying.style.transform = path[6].transform;
      return 0;
    }
    const duration = Math.min(850, 560 + distance * .5);
    flying.animate(path, { duration, easing: 'ease-in-out' }).finished.then(() => {
      if (!flying.isConnected) return;
      flying.remove();
      impact(to, kind);
    });
    return duration;
  }

  function sendThrow(seat, kind) {
    if (!allowSend('throw')) return;
    closePopup(true);
    if (!preview) {
      if (!live.send({ type: 'throw', target_seat: seat, item: kind })) nextSend.throw = 0;
      return;
    }
    fly(0, seat, kind);
    announce(`You threw ${throws[kind].label.toLowerCase()} at ${players[seat].name}.`);
  }

  function isPreview(view) {
    return previews.some(([key]) => key === view);
  }

  function clearEffects() {
    effects.replaceChildren();
    document.querySelectorAll('.is-reacting').forEach(clearReaction);
  }

  function leavePreview(previous, nextScene, overlayOpen) {
    closePopup();
    clearEffects();
    if (previous === 'emote-slow') notice.textContent = '';
    if (isPreview(previous) || nextScene !== 'board' || overlayOpen) setChat(false);
    if (fixtureFeedback) {
      input.value = '';
      updateCount();
      setChatStatus();
      fixtureFeedback = false;
    }
  }

  function showPreview(view) {
    if (view === 'chat' || view === 'chat-slow') setChat(true);
    if (view === 'chat-unread') {
      setChat(false);
      unread = Math.max(3, unread);
      updateUnread();
    }
    if (view === 'chat-slow') {
      fixtureFeedback = true;
      input.value = 'Save a spot for me at the next auction!';
      updateCount();
      setChatStatus('Slow down · One line every 1.5 s');
    }
    if (view === 'emotes') openPopup(control('emotes'), 'emotes', null, { focus: false });
    if (view === 'emote-pop') showEmote(2, '🎉', true);
    if (view === 'emote-slow') showNotice('Slow down · One emote every 2 s', true);
    if (view === 'throw-menu' || view === 'throw-slow') {
      openPopup(targetButton(1), 'throw', 1, { focus: false, cooldownPreview: view === 'throw-slow' });
    }
    if (view === 'throw-flight') fly(0, 3, 'tomato', true);
    if (view === 'throw-impact') impact(1, 'tomato', true);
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

  function refresh() {
    if (opener && !opener.isConnected) closePopup();
    const button = control('chat');
    button?.setAttribute('aria-expanded', String(chatVisible()));
    updateUnread();
  }

  function mount(container) {
    if (chat.parentElement === container) return;
    sidebarObserver.disconnect();
    sidebar = container.matches('.game-sidebar') ? container : null;
    playersPanel = sidebar?.querySelector('#table-players');
    tabs = sidebar?.querySelector('.game-sidebar-tabs');
    chat.removeAttribute('role');
    chat.inert = false;
    container.append(chat);
    renderHistory();
    if (sidebar) {
      sidebarObserver.observe(sidebar);
      sidebarObserver.observe(playersPanel);
      measureSidebar();
      if (!drawer.matches && savedChatOpen()) setChat(true);
    }
    refresh();
  }

  function dismiss({ keepDock = false } = {}) {
    closePopup();
    if (chat.open && !(keepDock && sidebar && !drawer.matches)) setChat(false);
  }

  function setLive(context) {
    live = context;
    const canSend = live.seat !== null && live.online;
    if (chatEmotes) {
      chatEmotes.hidden = live.seat === null;
      chatEmotes.disabled = !canSend;
    }
    input.disabled = !canSend;
    form.querySelector('[type="submit"]').disabled = !canSend;
    input.placeholder = canSend ? 'Message the table…' : live.seat === null ? 'Spectators can read chat' : 'Connecting…';
    if (!canSend) closePopup();
  }

  function setHistory(lines, clearDraft = false) {
    history.splice(0, history.length, ...lines.filter(showLine).slice(-historyLimit));
    renderHistory();
    chatLog.scrollTop = chatLog.scrollHeight;
    if (clearDraft) {
      dismiss();
      clearEffects();
      input.value = '';
      updateCount();
      setChatStatus();
      unread = 0;
    }
    refresh();
  }

  function outsidePortraitChat(target) {
    return portrait.matches && chat.open && !chat.contains(target) && !target.closest('[data-social="chat"]');
  }

  document.addEventListener('pointerup', (event) => {
    if (event.pointerType === 'touch' && outsidePortraitChat(event.target) &&
        !event.target.closest('button, a, input, select, textarea, label, summary')) setChat(false);
  }, true);
  document.addEventListener('click', (event) => {
    if (outsidePortraitChat(event.target)) setChat(false);
  }, true);
  document.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button) return;
    const { social, socialTarget } = button.dataset;
    if (social === 'chat') setChat(!chatVisible(), true, true);
    if (social === 'close-chat') setChat(false, true);
    if (button === tabs?.children[0]) selectSidebarTab(false);
    if (button === tabs?.children[1]) setChat(true, true);
    if (social === 'emotes' || socialTarget !== undefined) {
      if (!preview && (!live.online || live.seat === null)) return;
      if (opener === button) closePopup(true);
      else openPopup(button, social === 'emotes' ? 'emotes' : 'throw', Number(socialTarget));
    }
  });
  document.addEventListener('pointerdown', (event) => {
    if (opener && !popup.contains(event.target) && !opener.contains(event.target)) closePopup();
  });
  window.addEventListener('keydown', (event) => {
    if (tabs?.contains(event.target) && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
      event.preventDefault();
      const [playersTab, chatTab] = tabs.children;
      const target = event.key === 'Home' || (event.key !== 'End' && event.target === chatTab) ? playersTab : chatTab;
      target.click();
      target.focus();
    }
    if (event.key === 'Escape' && !event.defaultPrevented) {
      if (opener) closePopup(true);
      else if (chatVisible() && !modalChat() && !document.querySelector('.overlay:not([hidden])')) setChat(false, true);
    }
  });
  window.addEventListener('resize', placePopup);
  window.addEventListener('scroll', placePopup, { passive: true });

  function receiveEmote(seat, emoji) {
    if (!emotes.some(([glyph]) => glyph === emoji)) return;
    showEmote(seat, emoji);
    announce(`${seatInfo(seat)?.name ?? 'A player'} sent an emote.`);
  }

  function receiveThrow(from, to, item) {
    if (!Object.hasOwn(throws, item)) return 0;
    const duration = fly(from, to, item);
    announce(`${seatInfo(from)?.name ?? 'A player'} threw ${throws[item].label.toLowerCase()} at ${seatInfo(to)?.name ?? 'another player'}.`);
    return duration;
  }

  return { previews, mount, refresh, dismiss, tools, setLive, setHistory, serverFeedback, isPreview, leavePreview, showPreview,
    demoTrade, receiveLine, receiveEmote, receiveThrow };
})();

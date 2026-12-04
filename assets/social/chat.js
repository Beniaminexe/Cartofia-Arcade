(() => {
  const intervals = { chat: 1500, emotes: 2000, throw: 3000 };
  const limit = 200;
  const template = `
    <dialog class="social-chat panel" id="table-chat" aria-labelledby="chat-title">
      <header class="social-chat-head">
        <div><h2 id="chat-title">Table chat</h2><p>Players and game updates</p></div>
        <button type="button" class="social-tool chat-emotes" data-social="emotes" aria-label="Emotes" aria-haspopup="dialog" aria-controls="social-popover" aria-expanded="false" hidden>☺</button>
        <button type="button" class="button chat-expand" aria-controls="table-chat" aria-expanded="false" hidden>Expand</button>
        <button type="button" class="close-button" data-social="close-chat" aria-label="Close chat" autofocus><span class="social-close-icon" aria-hidden="true">×</span></button>
      </header>
      <div class="social-chat-log" role="log" aria-label="Table messages" tabindex="0">
        <ul class="social-chat-list"></ul>
        <p class="social-chat-empty" hidden></p>
      </div>
      <form class="social-chat-form">
        <div class="social-chat-compose">
          <input name="message" type="text" maxlength="${limit}" autocomplete="off" enterkeyhint="send" aria-label="Message the table" aria-describedby="chat-limit">
          <button class="button primary" type="submit">Send</button>
        </div>
        <div class="social-chat-meta"><span class="social-chat-status" role="status"></span><span id="chat-limit"></span></div>
      </form>
    </dialog>`;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function symbol(text, className) {
    const icon = element('span', className, text);
    icon.setAttribute('aria-hidden', 'true');
    return icon;
  }

  function mount(options = {}) {
    const fragment = document.createElement('template');
    fragment.innerHTML = template;
    const chat = fragment.content.firstElementChild;
    const form = chat.querySelector('form');
    const input = form.elements.message;
    const counter = chat.querySelector('#chat-limit');
    const status = chat.querySelector('.social-chat-status');
    const log = chat.querySelector('.social-chat-log');
    const list = chat.querySelector('.social-chat-list');
    const empty = chat.querySelector('.social-chat-empty');
    const expand = chat.querySelector('.chat-expand');
    const chatEmotes = chat.querySelector('.chat-emotes');
    if (options.emoteIcon) chatEmotes.replaceChildren(options.emoteIcon);
    const popup = element('section', 'social-popover panel');
    popup.id = 'social-popover';
    popup.hidden = true;
    popup.setAttribute('role', 'dialog');
    popup.setAttribute('aria-labelledby', 'social-popover-title');
    const popupHome = document.body;
    popupHome.append(popup);
    const notice = element('p', 'social-notice');
    notice.setAttribute('role', 'status');
    document.body.append(notice);
    if (options.fallbackStyles) {
      chat.classList.add('social-fallback');
      popup.classList.add('social-fallback');
    }
    const nextSend = { chat: 0, emotes: 0, throw: 0 };
    const historyLimit = options.historyLimit ?? 30;
    let history = [];
    let players = options.players ?? [];
    let self = options.self ?? null;
    let layout = {};
    let container;
    let unread = 0;
    let opener;
    let popupTimer;
    let noticeTimer;
    let statusTimer;
    let swipeStart;
    const sidebarObserver = new ResizeObserver(measureSidebar);
    const compact = () => options.compact || layout.mode === 'portrait' || layout.mode === 'landscape';
    const muted = seat => options.muted?.(seat) ?? false;
    const button = () => options.chatButton?.();
    const tabs = () => layout.tabBar;
    const info = seat => players[seat];
    const canSend = () => options.available?.() ?? true;
    const isOpen = () => chat.open && layout.sidebar?.dataset.chatTab !== 'players';
    const validLine = line => typeof line?.text === 'string' && line.text.length > 0;

    function chatLine(entry) {
      const { seat, text, name, system } = entry;
      const line = element('li', 'social-line');
      const glyph = entry.reaction === 'emote' ? SocialEmotes.get(text)?.emoji : undefined;
      const body = element('span', 'social-line-text', glyph ?? text);
      if (options.timestamps && Number.isFinite(entry.ts)) {
        line.title = new Date(entry.ts).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
      }
      if (system) {
        const event = /^Trade(?::| accepted:)/.test(text) ? 'accepted' :
          text.endsWith(' resigned.') ? 'resigned' : 'outcome';
        line.dataset.event = event;
        line.append(symbol(event === 'accepted' ? '✓' : '•', 'social-event-icon'),
          element('strong', 'social-line-name', name ?? 'Game'), body);
      } else {
        const player = info(seat);
        const marker = symbol('', 'social-line-dot');
        line.style.setProperty('--speaker', player?.color ?? 'var(--social-accent)');
        options.stylePlayer?.(line, marker, entry, player);
        const speaker = seat === self && options.ownName ? options.ownName : name || player?.name || 'Player';
        line.append(marker, element('strong', 'social-line-name', speaker), body);
      }
      return line;
    }

    function renderHistory() {
      const rows = [];
      const lastThrows = new Map();
      for (const entry of history) {
        if (!entry.system && muted(entry.seat)) continue;
        const row = { entry, count: 1 };
        if (entry.reaction === 'throw') {
          const key = JSON.stringify([entry.seat, entry.text]);
          const previous = lastThrows.get(key);
          if (previous && entry.ts >= previous.entry.ts && entry.ts - previous.entry.ts <= 10_000) {
            previous.count++;
            continue;
          }
          lastThrows.set(key, row);
        }
        rows.push(row);
      }
      list.replaceChildren(...rows.map(({ entry, count }, index) => {
        const line = chatLine(entry);
        const previous = rows[index - 1]?.entry;
        if (compact() && !entry.system && !previous?.system && previous?.seat === entry.seat) {
          line.dataset.continued = '';
        }
        if (entry.reaction === 'throw' && (compact() || count > 1)) {
          let text = entry.text;
          if (compact()) {
            for (const { id, article, icon } of Throwables.items) {
              const prefix = `Threw ${[article, id].filter(Boolean).join(' ')} at `;
              if (!text.startsWith(prefix)) continue;
              text = `${icon} → ${text.slice(prefix.length).replace(/\.$/, '')}`;
              break;
            }
          }
          line.lastElementChild.textContent = count > 1 ? `${text} ×${count}` : text;
        }
        return line;
      }));
      empty.textContent = options.empty ?? '';
      empty.hidden = !options.empty || rows.length > 0;
    }

    function refresh() {
      if (opener && !opener.isConnected) closePicker();
      button()?.setAttribute('aria-expanded', String(isOpen()));
      for (const control of [button(), tabs()?.children[1]]) {
        if (!control) continue;
        const badge = control.querySelector('.social-unread');
        if (badge) {
          badge.textContent = unread > 99 ? '99+' : String(unread);
          badge.hidden = unread === 0;
        }
        control.setAttribute('aria-label', unread ? `Chat, ${unread} unread` : 'Chat');
      }
      const enabled = options.canSendChat?.() ?? canSend();
      input.disabled = form.querySelector('[type="submit"]').disabled = !enabled;
      input.placeholder = options.placeholder?.() ?? 'Message the table…';
      chatEmotes.hidden = !(options.chatEmotes?.() ?? false);
      chatEmotes.disabled = !canSend();
    }

    function selectTab(showChat) {
      if (!tabs() || tabs().hidden) return;
      const { sidebar, playersPanel } = layout;
      sidebar.dataset.chatTab = showChat ? 'chat' : 'players';
      const [playersTab, chatTab] = tabs().children;
      playersTab.setAttribute('aria-selected', String(!showChat));
      chatTab.setAttribute('aria-selected', String(showChat));
      playersTab.tabIndex = showChat ? -1 : 0;
      chatTab.tabIndex = showChat ? 0 : -1;
      playersPanel.inert = showChat;
      chat.inert = !showChat;
      refresh();
    }

    function resetTabs() {
      const { sidebar, playersPanel } = layout;
      if (!sidebar || !playersPanel || !tabs()) return;
      tabs().hidden = true;
      delete sidebar.dataset.chatTab;
      delete sidebar.dataset.chatTabs;
      playersPanel.removeAttribute('role');
      chat.removeAttribute('role');
      playersPanel.inert = chat.inert = false;
    }

    function measureSidebar() {
      const { sidebar, playersPanel, playersList, mode } = layout;
      if (!sidebar?.isConnected || !playersPanel || !tabs()) return;
      const overflow = playersList ? Math.max(0, playersList.scrollHeight - playersList.clientHeight) : 0;
      const rosterHeight = playersPanel.offsetHeight + overflow;
      const needsTabs = mode === 'landscape' || mode === 'dock' && sidebar.clientHeight - rosterHeight - 8 < 220;
      if (tabs().hidden === !needsTabs) return;
      const focused = document.activeElement;
      if (needsTabs) {
        tabs().hidden = false;
        sidebar.setAttribute('data-chat-tabs', '');
        playersPanel.setAttribute('role', 'tabpanel');
        chat.setAttribute('role', 'tabpanel');
        selectTab(chat.open);
        if (chat.open && playersPanel.contains(focused)) tabs().children[1].focus({ preventScroll: true });
      } else {
        resetTabs();
        if (tabs().contains(focused)) (chat.open ? input : button())?.focus({ preventScroll: true });
        refresh();
      }
    }

    function setExpanded(expanded) {
      chat.toggleAttribute('data-expanded', expanded);
      expand.setAttribute('aria-expanded', String(expanded));
      expand.textContent = expanded ? 'Collapse' : 'Expand';
    }

    function open({ focus = false, user = false } = {}) {
      if (!chat.isConnected) return;
      closePicker();
      selectTab(true);
      if (!chat.open) {
        if (layout.mode === 'modal') chat.showModal();
        else if (options.preserveScroll?.()) chat.open = true;
        else chat.show();
        options.onOpenChange?.(true, user);
      }
      if (focus) input.focus({ preventScroll: true });
      unread = 0;
      log.scrollTop = log.scrollHeight;
      refresh();
    }

    function close({ restoreFocus = false } = {}) {
      if (!chat.open) return;
      const restorePosition = options.beforeResize?.();
      closePicker();
      chat.close();
      setExpanded(false);
      selectTab(false);
      options.onOpenChange?.(false, restoreFocus);
      if (restoreFocus) (tabs() && !tabs().hidden ? tabs().children[0] : button())?.focus({ preventScroll: true });
      refresh();
      restorePosition?.();
    }

    function setLayout(value = typeof options.layout === 'function' ? options.layout() : options.layout ?? 'inline') {
      const next = typeof value === 'string' ? { mode: value } : value;
      const sameSidebar = next.sidebar === layout.sidebar && next.tabBar === layout.tabBar;
      const changed = next.mode !== layout.mode || !sameSidebar;
      if (!changed) return;
      const visible = isOpen();
      const changeModal = chat.open && (next.mode === 'modal') !== (layout.mode === 'modal');
      if (chat.open && (!visible || changeModal)) chat.close();
      resetTabs();
      layout = next;
      chat.dataset.layout = layout.mode;
      chat.toggleAttribute('data-compact', compact());
      expand.hidden = !(options.expandable?.(layout.mode) ?? layout.mode === 'portrait');
      if (expand.hidden) setExpanded(false);
      if (!sameSidebar) {
        sidebarObserver.disconnect();
        if (layout.sidebar && layout.playersPanel) {
          sidebarObserver.observe(layout.sidebar);
          sidebarObserver.observe(layout.playersPanel);
        }
      }
      measureSidebar();
      renderHistory();
      if (visible && changeModal) open();
      refresh();
    }

    function setContainer(next) {
      if (!next || (next === container && chat.parentElement === next)) return;
      if (chat.open && chat.matches(':modal')) close();
      container = next;
      container.append(chat);
      setLayout();
      measureSidebar();
      refresh();
    }

    function updateCount() {
      counter.textContent = `${input.value.length} / ${limit}`;
      form.toggleAttribute('data-near-limit', input.value.length > 150);
    }

    function setStatus(message = '', duration = 0) {
      clearTimeout(statusTimer);
      status.textContent = message;
      if (duration) statusTimer = setTimeout(setStatus, duration);
    }

    function showNotice(message, hold = false) {
      clearTimeout(noticeTimer);
      notice.textContent = message;
      if (!hold) noticeTimer = setTimeout(() => { notice.textContent = ''; }, 2000);
    }

    function report(message) {
      if (message && isOpen()) setStatus(message, 6000);
    }

    const cooldown = kind => Math.max(0, nextSend[kind] - performance.now());
    function dispatch(kind, ...args) {
      const send = options.send?.[kind === 'emotes' ? 'emote' : kind];
      if (!send || send(...args) === false) return false;
      nextSend[kind] = performance.now() + intervals[kind];
      return true;
    }

    function slow(kind, message) {
      if (kind === 'chat') setStatus(message, intervals.chat);
      if (options.feedback) options.feedback(message, kind);
      else if (kind !== 'chat') showNotice(message);
    }

    function receive(message) {
      switch (message.type) {
        case 'emote': {
          const item = SocialEmotes.get(message.emote);
          if (item) return options.onEmote?.(message.seat, item, message);
          break;
        }
        case 'throw': {
          if (!muted(message.from) && Throwables.get(message.item)) return options.onThrow?.(message);
          break;
        }
        case 'chat': {
          if (!validLine(message)) return;
          const scroll = log.scrollTop;
          const nearBottom = log.scrollHeight - log.clientHeight - scroll < 40;
          history.push(message);
          if (history.length > historyLimit) history.shift();
          if (!message.system && muted(message.seat)) return;
          renderHistory();
          log.scrollTop = nearBottom || message.seat === self ? log.scrollHeight : scroll;
          if ((message.system || message.seat !== self) && (!isOpen() || document.hidden)) {
            unread++;
            refresh();
          }
          options.onChat?.(message);
          break;
        }
      }
    }

    function setHistory(lines) {
      const oldLast = history.at(-1)?.ts;
      history = lines.filter(validLine).slice(-historyLimit);
      if (options.trackHistoryUnread && !isOpen() && oldLast !== undefined) {
        unread += history.filter(line => line.ts > oldLast && line.seat !== self && !muted(line.seat)).length;
      }
      renderHistory();
      log.scrollTop = log.scrollHeight;
      refresh();
    }

    function clearDraft() {
      input.value = '';
      updateCount();
      setStatus();
      unread = 0;
      refresh();
    }

    function closePicker(restoreFocus = false) {
      if (!opener) return false;
      const previous = opener;
      opener = null;
      popup.hidden = true;
      if (popup.parentElement !== popupHome) popupHome.append(popup);
      clearInterval(popupTimer);
      previous.setAttribute('aria-expanded', 'false');
      if (restoreFocus) previous.focus({ preventScroll: true });
      return true;
    }

    function placePicker() {
      if (!opener || popup.parentElement !== popupHome && !chat.matches(':modal')) return;
      const anchor = opener.getBoundingClientRect();
      const { width, height } = popup.getBoundingClientRect();
      const left = Math.min(innerWidth - width - 8, Math.max(8, anchor.left + (anchor.width - width) / 2));
      const top = anchor.top - height - 8;
      popup.style.left = `${left}px`;
      popup.style.top = `${top >= 8 ? top : Math.max(8, Math.min(anchor.bottom + 8, innerHeight - height - 8))}px`;
    }

    function sendEmote(id) {
      const anchor = opener;
      closePicker(true);
      if (cooldown('emotes')) {
        slow('emotes', 'Slow down · One emote every 2 s');
      } else if (dispatch('emotes', id)) {
        options.onEmoteSent?.(anchor, intervals.emotes);
      }
    }

    function sendThrow(to, id) {
      if (cooldown('throw') || !Throwables.get(id)) return false;
      closePicker(true);
      return dispatch('throw', to, id);
    }

    function openPicker(anchor, kind, seat, { focus = true, cooldownPreview = false } = {}) {
      if (!anchor || !canSend()) return;
      if (opener === anchor) { closePicker(true); return; }
      closePicker();
      opener = anchor;
      anchor.setAttribute('aria-expanded', 'true');
      const isEmote = kind === 'emotes';
      popup.dataset.kind = kind;
      const head = element('header', 'social-popover-head');
      const title = element('h2', '', isEmote ? 'Send an emote' : `Throw at ${info(seat)?.name ?? 'player'}`);
      title.id = 'social-popover-title';
      const dismiss = element('button', 'close-button');
      dismiss.type = 'button';
      dismiss.setAttribute('aria-label', 'Close picker');
      dismiss.append(symbol('×', 'social-close-icon'));
      dismiss.addEventListener('click', () => closePicker(true));
      head.append(title, dismiss);
      const grid = element('div', 'social-options');
      for (const item of isEmote ? SocialEmotes.items : Throwables.items) {
        const choice = element('button', 'social-choice');
        choice.type = 'button';
        const icon = isEmote ? symbol(item.emoji, 'social-emoji') : symbol('', 'social-throw-art');
        choice.append(icon);
        if (isEmote) {
          choice.setAttribute('aria-label', item.label);
          choice.title = item.label;
          choice.dataset.emote = item.id;
          choice.addEventListener('click', () => sendEmote(item.id));
        } else {
          icon.innerHTML = item.pickerArt || item.flightArt;
          choice.dataset.item = item.id;
          choice.append(element('span', '', item.label));
          choice.addEventListener('click', () => sendThrow(seat, item.id));
        }
        grid.append(choice);
      }
      popup.replaceChildren(head, grid);
      const container = options.pickerContainer?.(kind, anchor);
      if (container) {
        popup.style.removeProperty('left');
        popup.style.removeProperty('top');
        container.append(popup);
      } else if (chat.matches(':modal')) chat.append(popup);
      popup.hidden = false;
      if (!isEmote) {
        const status = element('p', 'social-cooldown');
        status.setAttribute('role', 'status');
        popup.append(status);
        let lastSeconds;
        const update = () => {
          const seconds = cooldownPreview ? 3 : Math.ceil(cooldown('throw') / 1000);
          if (lastSeconds === seconds) return;
          lastSeconds = seconds;
          status.textContent = seconds ? `Slow down · Next throw in ${seconds} s` : '';
          for (const choice of grid.children) choice.disabled = seconds > 0;
          placePicker();
        };
        update();
        if (!cooldownPreview) popupTimer = setInterval(update, 200);
      }
      placePicker();
      if (focus) (grid.querySelector('button:not(:disabled)') || dismiss).focus({ preventScroll: true });
    }

    function outsidePortrait(target) {
      return options.dismissOutside && layout.mode === 'portrait' && isOpen() &&
        !chat.contains(target) && !popup.contains(target) && !button()?.contains(target);
    }

    expand.addEventListener('click', () => {
      const restorePosition = options.beforeResize?.();
      setExpanded(!chat.hasAttribute('data-expanded'));
      restorePosition?.();
    });
    chat.querySelector('.close-button').addEventListener('click', () => close({ restoreFocus: true }));
    chatEmotes.addEventListener('click', () => openPicker(chatEmotes, 'emotes'));
    const head = chat.querySelector('.social-chat-head');
    head.addEventListener('pointerdown', event => {
      if (layout.mode !== 'portrait' || event.pointerType !== 'touch' || event.target.closest('button')) return;
      swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
      head.setPointerCapture(event.pointerId);
    });
    head.addEventListener('pointerup', event => {
      if (swipeStart?.id !== event.pointerId) return;
      if (event.clientY - swipeStart.y > 40 && Math.abs(event.clientX - swipeStart.x) < 40) close({ restoreFocus: true });
      swipeStart = undefined;
    });
    head.addEventListener('pointercancel', () => { swipeStart = undefined; });
    input.addEventListener('input', updateCount);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const message = input.value.replace(/\s+/g, ' ').trim().slice(0, limit);
      if (!message || input.disabled) return;
      if (cooldown('chat')) {
        slow('chat', 'Slow down · One line every 1.5 s');
      } else if (dispatch('chat', message)) {
        input.value = '';
        updateCount();
        setStatus();
      }
    });
    chat.addEventListener('cancel', event => {
      event.preventDefault();
      if (!closePicker(true)) close({ restoreFocus: true });
    });
    chat.addEventListener('click', event => {
      if (event.target !== chat || layout.mode !== 'modal') return;
      const { left, right, top, bottom } = chat.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
        close({ restoreFocus: true });
      }
    });
    document.addEventListener('pointerup', event => {
      if (event.pointerType === 'touch' && outsidePortrait(event.target) &&
          !event.target.closest('button, a, input, select, textarea, label, summary')) close();
    }, true);
    document.addEventListener('click', event => {
      if (outsidePortrait(event.target)) close();
      if (event.target.closest('button') === tabs()?.children[0]) selectTab(false);
      if (event.target.closest('button') === tabs()?.children[1]) open({ user: true });
    }, true);
    document.addEventListener('pointerdown', event => {
      if (opener && !popup.contains(event.target) && !opener.contains(event.target)) closePicker();
    });
    window.addEventListener('keydown', event => {
      if (tabs()?.contains(event.target) && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const [playersTab, chatTab] = tabs().children;
        const target = event.key === 'Home' || (event.key !== 'End' && event.target === chatTab) ? playersTab : chatTab;
        target.click();
        target.focus();
      }
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (closePicker(true)) event.preventDefault();
      else if (options.escapeCloses?.() && isOpen() && layout.mode !== 'modal') close({ restoreFocus: true });
    });
    window.addEventListener('resize', placePicker);
    window.addEventListener('scroll', placePicker, { passive: true });
    setContainer(options.container);
    setLayout();
    updateCount();
    refresh();

    return {
      open, close, isOpen, setLayout, setContainer, receive, setHistory, renderHistory, refresh,
      setPlayers: list => { players = list; },
      setSelf: seat => { self = seat; },
      clear: () => { setHistory([]); clearDraft(); }, clearDraft,
      closePicker, openPicker, report, cooldown, sendThrow, showNotice, setStatus,
      setDraft: text => { input.value = text; updateCount(); },
      setUnread: count => { unread = count; refresh(); }
    };
  }

  window.Social = Object.freeze({ mount });
})();

(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const dashboard = byId('dashboard');
  const message = byId('message');
  const titles = { rummy: 'Spud Rummy', cartopoly: 'Cartopoly', ludo: 'Ludo', blackjack: 'Blackjack' };
  const pages = { '': 'Home', 'admin/online': 'Who’s online', 'u': 'Profile',
    'account/profile': 'Edit profile', 'forum/thread': 'Forum thread', 'minecraft/console': 'Minecraft console',
    'arcade/rummy': 'Spud Rummy', 'arcade/zuma': 'Zuma Temple', 'arcade/mahjong': 'Mahjong Solitaire', 'arcade/pip-dash': 'Pip Dash', 'arcade/spud-siege': 'Spud Siege', 'arcade/spudlands': 'Spudlands' };

  function node(tag, text, className) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (className) el.className = className;
    return el;
  }

  function label(path) {
    const key = path.replace(/index\.html$/, '').replace(/^\/|\/$/g, '');
    if (Object.hasOwn(pages, key)) return pages[key];
    if (key.startsWith('u/')) return 'Profile';
    return key.replace(/^arcade\//, '').replace(/[-_/]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }

  function duration(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    if (s < 60) return s + 's';
    if (s < 3600) return Math.floor(s / 60) + 'm';
    return Math.floor(s / 3600) + 'h ' + Math.floor(s % 3600 / 60) + 'm';
  }

  function personRow(person, now) {
    const tr = node('tr');
    const name = node('td');
    const guest = person.kind === 'guest';
    const avatar = node('span', guest ? '?' : Array.from(person.display_name)[0].toUpperCase(),
      guest ? 'avatar guest' : 'avatar');
    avatar.setAttribute('aria-hidden', 'true');
    const link = !guest && person.profile_url?.startsWith('/u/');
    const identity = node(link ? 'a' : 'span', person.display_name);
    if (link) identity.href = person.profile_url;
    name.append(avatar, identity);
    const where = node('td');
    for (const title of new Set(person.pages.map(label))) where.append(node('div', title));
    const elapsed = now - person.last_seen_ms;
    tr.append(name, where, node('td', elapsed < 5000 ? 'Just now' : duration(elapsed) + ' ago'),
      node('td', duration(now - person.first_seen_ms)));
    return tr;
  }

  function roomCard(room) {
    const card = node('div', null, 'room');
    const head = node('div', null, 'room-head');
    head.append(node('strong', room.code || 'Match'), node('span', label(room.state), room.state));
    if (room.preset) head.append(node('span', label(room.preset)));
    card.append(head);
    const seats = node('ul');
    for (const seat of room.seats) {
      const item = node('li', seat.name, seat.connected ? '' : 'offline');
      if (seat.kind === 'bot') item.append(node('small', 'Bot'));
      if (!seat.connected) item.append(node('small', 'Disconnected'));
      seats.append(item);
    }
    card.append(seats, node('p', room.spectators + (room.spectators === 1 ? ' spectator' : ' spectators')));
    return card;
  }

  function gamePanel(slug, rooms) {
    const panel = node('article');
    const head = node('h3');
    const art = node('img');
    art.alt = '';
    art.src = '/assets/games/' + slug + (slug === 'cartopoly' || slug === 'spudlands' ? '.webp' : '.svg');
    head.append(art, titles[slug], node('span', rooms.length
      ? rooms.length + (rooms.length === 1 ? ' room' : ' rooms') : 'No rooms'));
    panel.append(head, ...rooms.map(roomCard));
    return panel;
  }

  function render(data) {
    for (const id of ['total', 'signed_in', 'guests']) byId(id).textContent = data[id];
    const people = byId('people');
    const focused = people.contains(document.activeElement) && document.activeElement.href;
    people.replaceChildren(...data.visitors.map(p => personRow(p, data.generated_at)));
    if (!data.total) {
      const cell = people.insertRow().insertCell();
      cell.colSpan = 4;
      cell.textContent = 'Nobody is online.';
    }
    if (focused) [...people.querySelectorAll('a')].find(a => a.href === focused)?.focus({ preventScroll: true });
    const games = Object.keys(titles).filter(slug => data.games[slug]);
    const rooms = byId('games').closest('section');
    rooms.hidden = games.length === 0;
    rooms.previousElementSibling.style.gridColumn = rooms.hidden ? '1 / -1' : '';
    byId('games').replaceChildren(...games.map(slug => gamePanel(slug, data.games[slug].rooms)));
    byId('updated').textContent = 'Updated ' + new Date(data.generated_at).toLocaleTimeString('en-GB');
    message.hidden = true;
    dashboard.hidden = false;
  }

  function clear(text) {
    dashboard.hidden = true;
    byId('people').replaceChildren();
    byId('games').replaceChildren();
    for (const id of ['total', 'signed_in', 'guests', 'updated']) byId(id).textContent = '';
    message.replaceChildren(text);
    message.hidden = false;
  }

  let timer, pending;
  async function refresh() {
    if (document.hidden || pending) return;
    clearTimeout(timer);
    const controller = new AbortController();
    pending = controller;
    const timeout = setTimeout(() => controller.abort(), 9000);
    byId('refresh').disabled = true;
    try {
      const response = await fetch('/api/admin/online', { cache: 'no-store', signal: controller.signal });
      if (pending !== controller) return;
      if (response.status === 401) {
        const link = node('a', 'Sign in');
        link.href = '/account/#login';
        clear(link);
      } else if (response.status === 403) {
        clear('Admins only.');
      } else if (response.ok) {
        const data = await response.json();
        if (pending === controller) render(data);
      } else throw new Error('Presence unavailable');
    } catch {
      if (pending === controller) clear('Couldn’t load visitors. Retrying in 10 seconds.');
    } finally {
      clearTimeout(timeout);
      if (pending === controller) {
        pending = null;
        byId('refresh').disabled = false;
        timer = setTimeout(refresh, 10000);
      }
    }
  }

  function pause() {
    clearTimeout(timer);
    pending?.abort();
    pending = null;
    clear('Checking access…');
  }
  byId('refresh').addEventListener('click', refresh);
  document.addEventListener('visibilitychange', () => document.hidden ? pause() : refresh());
  window.addEventListener('pagehide', pause);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  refresh();
})();

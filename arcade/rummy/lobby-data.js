const RummyLobbyData = (() => {
  'use strict';
  const presets = { quick: 'Quick', classic: 'Classic', custom: 'Custom' };
  const sorts = { wins: 'Wins', best_hand: 'Best hand', closes: 'Closes' };
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    if (text != null) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function button(label, fn, cls) {
    const b = el('button', label, cls);
    b.onclick = fn;
    return b;
  }
  function loading(box) {
    box.setAttribute('aria-busy', 'true');
    box.replaceChildren(el('div', null, 'rr-skeleton'));
  }
  function show(box, ...children) {
    box.replaceChildren(...children);
    box.setAttribute('aria-busy', 'false');
  }
  function empty(box, message, action) {
    const note = el('div', message, 'rr-empty');
    if (action) note.append(' ', action);
    show(box, note);
  }
  function error(box, retry) {
    empty(box, "Couldn't load.", button('Retry', retry));
  }
  function signIn(text) {
    const link = el('a', text);
    link.href = '/account/#login';
    return link;
  }
  async function get(path) {
    const res = await fetch('/api/' + path, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (res.status === 401 && path.includes('/me')) return null;
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  function tabs(label, choices, panel, select) {
    const row = el('div', null, 'rr-tabs');
    row.setAttribute('role', 'tablist');
    row.setAttribute('aria-label', label);
    panel.setAttribute('role', 'tabpanel');
    panel.tabIndex = 0;
    const keys = Object.keys(choices);
    const buttons = keys.map((key, index) => {
      const tab = button(choices[key], () => {
        if (tab.tabIndex === 0) return;
        buttons.forEach(b => {
          b.tabIndex = b === tab ? 0 : -1;
          b.setAttribute('aria-selected', String(b === tab));
        });
        select(key);
      });
      tab.dataset.value = key;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(!index));
      tab.setAttribute('aria-controls', panel.id);
      tab.tabIndex = index ? -1 : 0;
      tab.onkeydown = event => {
        const next = { ArrowLeft: index - 1, ArrowRight: index + 1, Home: 0, End: keys.length - 1 }[event.key];
        if (next == null) return;
        event.preventDefault();
        const target = buttons[(next + keys.length) % keys.length];
        target.focus();
        target.click();
      };
      return tab;
    });
    row.append(...buttons);
    return row;
  }

  function portrait(entry) {
    const name = entry.display_name || entry.username;
    const letters = name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('');
    const circle = el('span', letters.toUpperCase(), 'rr-initials');
    circle.setAttribute('aria-hidden', 'true');
    if (entry.avatar_url) {
      const img = new Image();
      img.alt = '';
      img.loading = 'lazy';
      img.onerror = () => img.remove();
      img.src = entry.avatar_url;
      circle.append(img);
    }
    return circle;
  }

  function mount(root, create, join) {
    const find = id => root.querySelector('#' + id);
    const tables = find('tables-list'), count = find('tables-count');
    const stats = find('stats-body'), board = find('board-list'), awards = find('awards-body');
    const more = find('awards-more'), tally = find('awards-count');
    let identity, statsData, catalog, earned, preset = 'quick', sort = 'wins';
    let refreshing = false, lastTables, revision = 0, expanded = false;

    async function refreshTables() {
      if (document.hidden || refreshing || !root.isConnected) return;
      refreshing = true;
      try {
        const data = await get('rummy/tables');
        if (!root.isConnected) return;
        const rows = data.tables.filter(t => t.players < t.seats);
        const key = JSON.stringify(rows);
        if (key === lastTables) return; // Keep focus and scroll during polling.
        count.textContent = rows.length + ' open';
        if (!rows.length) empty(tables, 'No open tables.', button('Start one.', create, 'primary'));
        else show(tables, ...rows.map(table => {
          const row = el('div', null, 'rr-table-row');
          row.dataset.code = table.code;
          const host = el('div');
          host.append(el('strong', table.host), el('small', presets[table.preset] + ' · ' + table.code));
          const seats = el('span', table.players + '/' + table.seats, 'rr-capacity');
          seats.append(el('small', 'players'));
          row.append(host, seats, button('Join', () => join(table.code, false), 'primary'),
            button('Watch', () => join(table.code, true)));
          return row;
        }));
        lastTables = key;
      } catch {
        lastTables = null;
        count.textContent = '';
        error(tables, () => { loading(tables); refreshTables(); });
      } finally { refreshing = false; }
    }

    function markOwn() {
      const username = statsData?.username || identity?.user?.username;
      for (const row of board.querySelectorAll('[data-username]')) {
        row.classList.toggle('rr-own', row.dataset.username === username);
      }
    }
    async function leaders() {
      const request = ++revision;
      loading(board);
      board.setAttribute('aria-label', presets[preset] + ' by ' + sorts[sort]);
      try {
        const result = await get('rummy/leaderboard?preset=' + preset + '&sort=' + sort + '&limit=10');
        if (request !== revision || !root.isConnected) return;
        if (!result.entries.length) {
          const name = presets[preset];
          const note = el('div', null, 'rr-empty');
          const art = el('div', null, 'rr-empty-art');
          art.setAttribute('aria-hidden', 'true');
          for (const id of ['R7', 'JK', 'Y7']) {
            const img = RummyTiles.image('tiles/classic/' + id + '.svg');
            img.loading = 'lazy';
            art.append(img);
          }
          note.append(art, el('p', {
            wins: 'No ' + name + ' games finished yet. Win one to top the board.',
            best_hand: 'No ' + name + ' hands scored yet. Play one to set the best hand.',
            closes: 'Nobody has closed a ' + name + ' hand yet. Be the first.',
          }[sort]));
          show(board, note);
          return;
        }
        show(board, ...result.entries.map(entry => {
          const row = el('div', null, 'rr-leader');
          row.dataset.username = entry.username;
          // The name links to the player's profile; CSS stretches it over the row.
          const name = el('strong');
          const link = el('a', entry.display_name || entry.username, 'rr-profile');
          link.href = '/u/' + encodeURIComponent(entry.username);
          name.append(link);
          row.append(el('span', entry.rank, 'rr-rank'), portrait(entry), name, el('b', entry[sort]));
          return row;
        }));
        markOwn();
      } catch { if (request === revision) error(board, leaders); }
    }
    find('board-tabs').append(
      tabs('Leaderboard preset', presets, board, key => { preset = key; leaders(); }),
      tabs('Rank by', sorts, board, key => { sort = key; leaders(); }));

    function showStats(data) {
      if (!data) {
        const guest = el('div', null, 'rr-guest');
        const img = RummyTiles.image('avatars/sprout.svg');
        img.loading = 'lazy';
        guest.append(img, signIn('Sign in to keep your stats'), el('p', 'Track wins, best hands and more across all three presets.'));
        show(stats, guest);
        return;
      }
      const grid = el('div', null, 'rr-metrics');
      grid.id = 'stats-grid';
      function draw(key) {
        const s = key === 'all' ? data.totals : data.presets[key];
        grid.setAttribute('aria-label', presets[key] || 'All presets');
        const rate = s.games_played ? Math.round(100 * s.wins / s.games_played) + '%' : '—';
        grid.replaceChildren(...Object.entries({
          Games: s.games_played, Wins: s.wins, 'Win rate': rate, Closes: s.closes,
          'Best hand': s.best_hand ?? '—', Opens: s.opens, Breaks: s.breaks,
        }).map(([label, value]) => {
          const cell = el('div');
          cell.append(el('b', value), el('small', label));
          return cell;
        }));
      }
      draw('all');
      show(stats, tabs('Stats preset', { all: 'All', ...presets }, grid, draw), grid);
    }

    function awardCard(item) {
      const done = earned.has(item.id);
      const card = el('article', null, 'rr-award');
      card.dataset.rarity = item.rarity;
      card.dataset.earned = String(done);
      card.append(el('small', item.rarity + ' · ' + (done ? 'Earned' : 'Locked')),
        el('h3', item.name), el('p', item.description));
      const meter = statsData?.progress[item.id];
      if (meter) {
        const bar = el('progress');
        bar.max = meter.target;
        bar.value = Math.min(meter.value, meter.target);
        bar.setAttribute('aria-label', item.name);
        const line = el('div', null, 'rr-row');
        line.append(bar, el('small', meter.value + '/' + meter.target));
        card.append(line);
      }
      return card;
    }
    function drawAwards() {
      if (!root.isConnected || !catalog || !earned) return;
      const unlocked = catalog.filter(a => earned.has(a.id));
      if (!catalog.length) return empty(awards, 'No achievements yet.');
      if (identity.guest || earned.guest) tally.replaceChildren(signIn('Sign in to earn achievements'));
      else tally.textContent = unlocked.length + ' / ' + catalog.length + ' earned';
      const list = el('div', null, 'rr-awards');
      // Preview an earned badge and the next milestones. The full set stays in catalog order.
      const milestones = catalog.filter(a => statsData?.progress[a.id] && !earned.has(a.id));
      const preview = [...new Set([...unlocked.slice(0, 1), ...milestones, ...catalog])].slice(0, 4);
      list.append(...(expanded ? catalog : preview).map(awardCard));
      show(awards, list);
      more.hidden = catalog.length <= 4;
      more.textContent = expanded ? 'Show fewer' : 'Show all ' + catalog.length;
      more.setAttribute('aria-expanded', String(expanded));
    }
    more.onclick = () => {
      expanded = !expanded;
      drawAwards();
      if (!expanded) find('achievements').scrollIntoView({ block: 'start' });
    };

    async function loadStats(user) {
      loading(stats);
      try {
        const data = user.guest ? null : await get('rummy/stats/me');
        if (!root.isConnected || identity !== user) return;
        statsData = data;
        showStats(data);
        markOwn();
        drawAwards();
      } catch { if (identity === user) error(stats, () => loadStats(user)); }
    }
    async function loadCatalog() {
      loading(awards);
      try {
        const data = await get('achievements/catalog');
        catalog = data.achievements.filter(item => item.game === 'rummy');
        drawAwards();
      } catch { error(awards, loadCatalog); }
    }
    async function loadEarned(user) {
      try {
        const data = user.guest ? null : await get('profile/me/achievements');
        if (!root.isConnected || identity !== user) return;
        earned = new Set(data?.achievements.filter(a => a.game === 'rummy' && a.earned).map(a => a.id));
        earned.guest = !data;
        drawAwards();
      } catch {
        if (identity === user) error(awards, () => { loading(awards); loadEarned(user); });
      }
    }

    loading(tables);
    loading(stats);
    refreshTables();
    leaders();
    loadCatalog();
    const timer = setInterval(refreshTables, 10000);
    document.addEventListener('visibilitychange', refreshTables);
    return {
      identify(user) {
        // The socket already knows guest status. Avoid sending anonymous requests to private routes.
        if (identity && user.guest === identity.guest && user.user?.username === identity.user?.username) return;
        identity = user;
        statsData = earned = null;
        markOwn();
        loadStats(user);
        loadEarned(user);
      },
      stop() {
        clearInterval(timer);
        document.removeEventListener('visibilitychange', refreshTables);
      },
    };
  }
  return { mount };
})();

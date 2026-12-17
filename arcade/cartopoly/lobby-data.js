// A home screen owns its requests and refresh timer. Nothing here starts a match.
function cartopolyLobbyData(root, create, enter) {
  const find = selector => root.querySelector(selector);
  const tables = find('#cp-tables');
  const stats = find('#cp-stats');
  const picker = find('#stats-preset');
  const ranks = find('#cp-ranks');
  const awards = find('#cp-awards');
  const expand = find('#cp-expand');
  const filters = { preset: 'quick', sort: 'wins' };
  let player, catalog, earned, username, account;
  let rankingVersion = 0;
  let timer, previousTables, ownCode;
  let fetchingTables = false;
  let stopped = false;

  function node(tag, text, cls) {
    const el = document.createElement(tag);
    if (text != null) el.textContent = text;
    if (cls) el.className = cls;
    return el;
  }

  function button(text, click) {
    const el = node('button', text, 'button');
    el.type = 'button';
    el.onclick = click;
    return el;
  }

  function message(text, action) {
    const p = node('p', text, 'cp-message');
    if (action) p.append(action);
    return p;
  }

  function hint(text) {
    const link = node('a', 'Sign in');
    link.href = '/account/#login';
    const p = message();
    p.append(link, ' ' + text);
    return p;
  }

  function loading(box) {
    const shell = node('div', null, 'cp-skeleton');
    shell.append(node('span', 'Loading…', 'sr-only'));
    box.setAttribute('aria-busy', 'true');
    box.replaceChildren(shell);
  }

  function show(box, ...children) {
    box.replaceChildren(...children);
    box.setAttribute('aria-busy', 'false');
  }

  function failure(box, retry) {
    show(box, message("Couldn't load. ", button('Retry', retry)));
  }

  async function read(path, allowGuest = false) {
    const response = await fetch('/api/' + path, { cache: 'no-store', signal: AbortSignal.timeout(12000) });
    if (allowGuest && response.status === 401) return null;
    if (!response.ok) throw new Error('Lobby request failed');
    return response.json();
  }

  function tableRow(table) {
    const row = node('li');
    row.dataset.code = table.code;
    const info = node('div');
    const host = node('strong', table.host);
    host.title = table.host;
    const mode = node('small', table.preset + ' · ' + table.board);
    info.append(host, mode);
    const seats = node('span', table.players + '/' + table.seats, 'cp-count');
    seats.setAttribute('aria-label', table.players + ' of ' + table.seats + ' seats filled');
    row.append(info, seats);
    // Your own table is already offered above as "Rejoin your table".
    if (table.code === ownCode) {
      row.classList.add('cp-yours');
      row.append(node('span', 'Yours', 'cp-yours-tag'));
      return row;
    }
    for (const watch of [false, true]) {
      const action = button(watch ? 'Watch' : 'Join', () => enter(table.code, watch));
      action.setAttribute('aria-label', action.textContent + ' ' + table.host + ' at table ' + table.code);
      action.dataset.action = watch ? 'watch' : 'join';
      row.append(action);
    }
    return row;
  }

  async function refreshTables() {
    if (stopped || document.hidden || fetchingTables) return;
    fetchingTables = true;
    if (!previousTables) loading(tables);
    const count = find('#cp-table-count');
    try {
      const { tables: list } = await read('cartopoly/tables');
      if (stopped) return;
      const snapshot = JSON.stringify([ownCode, list]);
      if (snapshot === previousTables) return;
      const focused = tables.contains(document.activeElement) ? document.activeElement : null;
      const code = focused?.closest('li')?.dataset.code;
      const scroll = tables.scrollTop;
      if (list.length) {
        const ul = node('ul');
        ul.append(...list.map(tableRow));
        show(tables, ul);
      } else {
        const start = button('Start one.', create);
        start.classList.add('primary');
        show(tables, message('No open tables. ', start));
      }
      count.textContent = list.length + ' open';
      previousTables = snapshot;
      tables.scrollTop = scroll;
      if (focused) {
        const next = [...tables.querySelectorAll('button')].find(el =>
          el.closest('li')?.dataset.code === code && el.dataset.action === focused.dataset.action);
        (next || tables.querySelector('button')).focus({ preventScroll: true });
      }
    } catch {
      previousTables = null;
      count.textContent = '';
      failure(tables, refreshTables);
    } finally {
      fetchingTables = false;
    }
  }

  function visibility() {
    clearInterval(timer);
    if (!document.hidden) {
      refreshTables();
      timer = setInterval(refreshTables, 10000);
    }
  }

  const time = seconds => seconds == null ? '—'
    : seconds < 60 ? seconds + ' s' : Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s';
  const gold = value => value.toLocaleString('en-GB') + ' G';

  function drawStats() {
    const s = picker.value === 'totals' ? player.totals : player.presets[picker.value];
    const metrics = [['Games', s.games_played], ['Wins', s.wins],
      ['Win rate', s.games_played ? Math.round(100 * s.wins / s.games_played) + '%' : '—'],
      ['Richest finish', s.games_played ? gold(s.richest_finish) : '—'], ['Fastest win', time(s.fastest_win_seconds)]];
    const dl = node('dl');
    for (const [label, value] of metrics) {
      const group = node('div');
      group.append(node('dt', label), node('dd', value));
      dl.append(group);
    }
    show(stats, dl);
  }

  function highlight() {
    for (const row of ranks.querySelectorAll('li[data-username]')) {
      row.classList.toggle('cp-own', row.dataset.username === username);
      row.querySelector('small').hidden = !row.classList.contains('cp-own');
    }
  }

  async function loadStats() {
    loading(stats);
    const current = account;
    try {
      const result = await read('cartopoly/stats/me', true);
      if (stopped || current !== account) return;
      if (!result) return guest();
      player = result;
      username = player.username;
      highlight();
      for (const option of picker.options) {
        option.disabled = option.value !== 'totals' && !player.presets[option.value].games_played;
      }
      picker.hidden = false;
      drawStats();
      drawAwards();
    } catch {
      if (current === account) failure(stats, loadStats);
    }
  }

  function rankRow(entry) {
    const row = node('li');
    row.dataset.username = entry.username;
    const avatar = node('span', null, 'room-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    avatar.dataset.initials = entry.display_name.trim().split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    if (entry.avatar_url) {
      const image = node('img');
      image.alt = '';
      image.loading = 'lazy';
      image.onerror = () => image.remove();
      image.src = entry.avatar_url;
      avatar.append(image);
    }
    // The name links to the player's profile; CSS stretches it over the row.
    const name = node('strong');
    name.title = entry.display_name;
    const link = node('a', entry.display_name, 'cp-profile');
    link.href = '/u/' + encodeURIComponent(entry.username);
    name.append(link);
    const value = filters.sort === 'wins' ? entry.wins :
      filters.sort === 'richest_finish' ? gold(entry.richest_finish) : time(entry.fastest_win_seconds);
    row.append(node('span', entry.rank, 'cp-place'), avatar, name, node('small', 'You'), node('b', value));
    return row;
  }

  async function loadRanks() {
    const version = ++rankingVersion;
    const { preset, sort } = filters;
    ranks.setAttribute('aria-labelledby', 'filter-' + preset + ' filter-' + sort);
    loading(ranks);
    ranks.scrollTop = 0;
    try {
      const { entries } = await read(`cartopoly/leaderboard?preset=${preset}&sort=${sort}&limit=10`);
      if (stopped || version !== rankingVersion) return;
      if (!entries.length) {
        const mode = find('#filter-' + preset).textContent;
        const empty = message('No ' + mode + (sort === 'fastest_win' ? ' wins' : ' results') + ' yet. Be the first.');
        empty.classList.add('cp-board-empty');
        const piece = node('img');
        piece.src = cartopolyAssetUrl('art/pawns-v3/crew/crown.svg');
        piece.alt = '';
        piece.width = 48;
        piece.height = 52;
        empty.prepend(piece);
        return show(ranks, empty);
      }
      const list = node('ol');
      list.append(...entries.map(rankRow));
      show(ranks, list);
      highlight();
    } catch {
      if (version === rankingVersion) failure(ranks, loadRanks);
    }
  }

  for (const group of root.querySelectorAll('[role="tablist"]')) {
    const tabs = [...group.children];
    tabs.forEach((tab, index) => {
      tab.onclick = () => {
        if (filters[group.dataset.filter] === tab.dataset.value) return;
        for (const item of tabs) {
          item.tabIndex = item === tab ? 0 : -1;
          item.setAttribute('aria-selected', String(item === tab));
        }
        filters[group.dataset.filter] = tab.dataset.value;
        loadRanks();
      };
      tab.onkeydown = event => {
        const target = { ArrowLeft: (index + tabs.length - 1) % tabs.length, ArrowRight: (index + 1) % tabs.length,
          Home: 0, End: tabs.length - 1 }[event.key];
        if (target == null) return;
        event.preventDefault();
        tabs[target].focus();
        tabs[target].click();
      };
    });
  }

  function awardCard(item) {
    const unlocked = earned.has(item.id);
    const card = node('li', null, unlocked ? 'cp-earned' : 'cp-locked');
    card.dataset.rarity = item.rarity;
    const status = node('small', unlocked ? 'Earned' : 'Locked');
    status.append(' · ', node('span', item.rarity, 'cp-rarity'));
    const title = node('h3', item.name);
    const icon = node('span');
    icon.innerHTML = mark(unlocked ? 'rosette' : 'lock');
    title.prepend(icon);
    card.append(status, title, node('p', item.description));
    const progress = player?.progress[item.id];
    if (progress) {
      const bar = node('progress');
      bar.max = progress.target;
      bar.value = progress.value;
      bar.setAttribute('aria-label', item.name);
      const line = node('div', null, 'cp-progress');
      line.append(bar, progress.value + ' / ' + progress.target);
      card.append(line);
    }
    return card;
  }

  function drawAwards() {
    if (!catalog || !earned) return;
    if (!catalog.length) return show(awards, message('No achievements available yet.'));
    const list = node('ul');
    // Preview an earned badge and an in-progress goal, keeping the full set available.
    const goal = catalog.find(item => player?.progress[item.id] && !earned.has(item.id));
    const first = catalog.find(item => earned.has(item.id));
    const ordered = [...new Set([first, goal, ...catalog].filter(Boolean))];
    list.append(...ordered.map(awardCard));
    expand.hidden = catalog.length <= 3;
    expand.textContent = expand.getAttribute('aria-expanded') === 'true' ? 'Show less' : 'View all (' + catalog.length + ')';
    show(awards, account === null ? hint('to earn achievements') :
      node('p', earned.size + ' of ' + catalog.length + ' earned', 'cp-total'), list);
  }

  async function loadAwards(personal) {
    loading(awards);
    const current = account;
    try {
      const data = await read(personal ? 'profile/me/achievements' : 'achievements/catalog', personal);
      if (stopped || (personal && current !== account)) return;
      if (!data) return guest();
      const items = data.achievements.filter(item => item.game === 'cartopoly');
      if (personal) earned = new Set(items.filter(item => item.earned).map(item => item.id));
      else catalog = items;
      drawAwards();
    } catch {
      if (!personal || current === account) failure(awards, () => {
        if (!catalog) loadAwards(false);
        if (account && !earned) loadAwards(true);
      });
    }
  }

  function guest() {
    account = null;
    username = player = null;
    earned = new Set();
    picker.hidden = true;
    show(stats, hint('to keep your stats'));
    highlight();
    drawAwards();
  }

  function identify(identity) {
    if (!identity || account === (identity.user?.username ?? null)) return;
    if (identity.guest) return guest();
    account = username = identity.user.username;
    player = earned = null;
    picker.value = 'totals';
    highlight();
    loadStats();
    loadAwards(true);
  }

  expand.onclick = () => {
    expand.setAttribute('aria-expanded', String(expand.getAttribute('aria-expanded') !== 'true'));
    drawAwards();
  };
  picker.onchange = drawStats;
  loading(stats);
  loading(tables);
  visibility();
  document.addEventListener('visibilitychange', visibility);
  loadRanks();
  loadAwards(false);
  function own(code) {
    if ((code || null) === (ownCode ?? null)) return;
    ownCode = code || null;
    if (previousTables) refreshTables();
  }

  return {
    identify,
    own,
    stop() {
      stopped = true;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', visibility);
    }
  };
}

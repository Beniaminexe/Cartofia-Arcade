// The page before the game: how far you are, the lists, the trophies. The game is one big file, so it is fetched only when somebody starts it.
(function () {
  'use strict';
  var FILE = '/arcade/spudlands/game.html?v=2', STATS = '/api/arcade/games/spudlands', $ = function (id) { return document.getElementById(id); };
  var TROPHIES = [['first_win', 'Muddy Boots', 'Win your first fight'],
    ['farmhouse_3', 'Room for One More', 'Win with a level 3 Farmhouse'],
    ['water_25', 'Good Neighbour', 'Water 25 gardens'],
    ['patches_4', 'Green Fingers', 'Own 4 patches'],
    ['ribbon', 'Best in Show', 'Win a gold ribbon'],
    ['raid_win', 'Midnight Snack', 'Win a raid on a player'],
    ['revenge', 'Eye for an Eye', 'Raid a raider back'],
    ['nest', 'Spring Cleaning', 'Beat the Big Nest'],
    ['hero_home', 'Home in Time for Tea', 'Win with your hero'],
    ['story_1', 'Once Upon a Spud', 'Finish a story'],
    ['stars_54', 'Clear Skies', 'Collect 54 stars'],
    ['patches_12', 'Lord of the Allotment', 'Own all 12 patches'],
    ['notes_36', 'Top of the Class', 'Learn all 36 notes'],
    ['queen', 'Checkmash', 'Beat level 24'],
    ['stories_4', 'The Whole Library', 'Finish all four stories'],
    ['aims_72', 'Picky Eater', 'Reach all 72 aims'],
    ['crown', 'Many Hands', 'Raise a Great Potato']];

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function ask(url) { return fetch(url, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }

  /* ---------- how far you are ---------- */
  function count(l) { return Object.keys(l || {}).reduce(function (n, k) { return n + (l[k].stars || 0); }, 0); }
  function village(k) { var d = read(k); return d && d.state && d.state.cellar ? d.state : d && d.cellar ? d : null; }
  function you() {
    var mine = village('spudlands-mine'), old = village('spudlands-village-1'), s = mine || old; if (!s || !s.seq) return;
    var n = Object.keys(s.land || {}).filter(function (k) { return s.land[k]; }).length;
    $('slYou').textContent = 'Farmhouse level ' + s.cellar + ', ' + count(s.levels) + ' of 72 stars, ' + (n === 1 ? '1 patch' : n + ' patches') + ' of land' + (mine ? '' : '. Kept in this browser until you sign in');
    $('preGameStart').textContent = 'Carry on';
  }

  /* ---------- the best ---------- */
  var lists = {}, which = 'stars';
  function show() {
    var box = $('slList'), l = lists[which]; box.textContent = '';
    document.querySelectorAll('.sl-tabs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.l === which)); });
    if (!l || !l.length) return box.appendChild(el('li', 'sl-none', !l ? 'The scorekeeper is out. Try again later.' : which === 'stars' ? 'Nobody yet. Sign in, win a fight and you are first.' : 'No raids yet. Somebody has to start.'));
    l.slice(0, 7).forEach(function (p, i) { var li = el('li'), a = el(p.username ? 'a' : 'span', '', p.name); if (p.username) a.href = '/u/' + encodeURIComponent(p.username); li.append(el('b', '', i + 1), a, el('span', '', p.value)); box.appendChild(li); });
  }
  document.querySelectorAll('.sl-tabs button').forEach(function (b) { b.onclick = function () { which = b.dataset.l; show(); }; });
  function best() {
    ask(STATS + '/leaderboard?limit=7&metric=best_score').then(function (d) { lists.stars = d && d.entries && d.entries.map(function (e) { return { name: e.display_name || e.username, username: e.username, value: e.value + (e.value === 1 ? ' star' : ' stars') }; }); if (which === 'stars') show(); });
    ask('/api/lands/top').then(function (d) { lists.rank = d && d.top && d.top.map(function (e) { return { name: e.name, username: e.username, value: String(e.rank) }; }); if (which === 'rank') show(); });
  }

  /* ---------- the trophies ---------- */
  function trophies(me) {
    var won = {}, box = $('slTro'); box.textContent = ''; (me && me.achievements || []).forEach(function (a) { if (a.earned) won[a.id] = 1; });
    TROPHIES.forEach(function (t) {
      var id = 'spudlands_' + t[0], a = el('a', won[id] ? '' : 'no'), i = el('img'); a.href = '/achievements/#' + id; i.src = '/assets/trophies/s/' + id + '.webp?v=1'; i.alt = ''; i.width = 232; i.height = 290; i.loading = 'lazy';
      a.append(i, el('b', '', t[1]), el('span', '', t[2])); box.appendChild(a);
    });
    $('slWon').textContent = me ? Object.keys(won).length + ' of ' + TROPHIES.length : 'Sign in to earn them';
  }
  function mine() { ask(STATS + '/stats/me').then(trophies); }

  /* ---------- the game ---------- */
  $('preGameStart').onclick = function () {
    this.disabled = true; $('wait').hidden = false;
    var frame = document.createElement('iframe');
    frame.className = 'sl-frame'; frame.title = 'Spudlands'; frame.allow = 'autoplay';
    frame.onload = function () { $('wait').hidden = true; frame.contentWindow.focus(); };
    frame.src = FILE; document.body.append(frame); document.body.classList.add('sl-on');
    document.querySelectorAll('header.nav, main > section').forEach(function (part) { part.inert = true; });
  };
  // The game says when a trophy was won; game-stats.js shows it.
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.spudlands !== 'trophies' || !Array.isArray(e.data.list)) return;
    window.dispatchEvent(new CustomEvent('cartofia:game-result', { detail: { request: { slug: 'spudlands' }, response: { new_achievements: e.data.list } } }));
  });
  you(); trophies(null); best(); mine();
})();

// The page before the game: how far you are, the lists, the trophies. The game is one big file, so it is fetched only when somebody starts it.
(function () {
  'use strict';
  var FILE = '/arcade/spud-siege/game.html?v=5', STATS = '/api/arcade/games/spud-siege', $ = function (id) { return document.getElementById(id); };
  var TROPHIES = [
    ['first_cellar', 'Knock Knock', 'Smash your first Cellar'], ['stars_9', 'Mash Hit', 'Collect 9 stars'],
    ['allotment', 'Cabbage Patched', 'Beat The Big Cabbage'], ['no_losses', 'Not a Scratch', 'Win level 5 or later and lose nobody'],
    ['raid_win', 'Over the Fence', 'Win a raid on a player'], ['oven', 'Out of the Oven', 'Beat The Oven'],
    ['stars_54', 'Star Chef', 'Collect 54 stars'], ['majesty', 'The Queen Is Mashed', 'Beat Her Majesty']];

  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text !== undefined) n.textContent = text; return n; }
  function ask(url) { return fetch(url, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }
  function read(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }

  /* ---------- how far you are ---------- */
  function count(l) { return Object.keys(l || {}).reduce(function (n, k) { return n + (l[k].stars || 0); }, 0); }
  function you() {
    var mine = read('spud-siege-mine'), old = read('spud-siege-1'), s = mine && mine.state || old, l = s && s.levels || {}, stars = count(l), beaten = 0;
    Object.keys(l).forEach(function (k) { if (l[k].stars > 1) beaten = Math.max(beaten, +k); });
    if (mine && mine.state && old && count(old.levels) > stars) {      // played here before signing in, and further
      $('sgYou').textContent = 'This browser has a better village, with ' + count(old.levels) + ' stars. Carry on to move it to your account';
      $('preGameStart').textContent = 'Carry on'; return;
    }
    if (!stars) return;
    $('sgYou').textContent = (beaten >= 24 ? 'Endless level ' + (25 + (s.endless || 0)) + ' is next' : 'Level ' + (beaten + 1) + ' is next') + ', ' + stars + ' of 72 stars' + (typeof s.chips === 'number' ? ', ' + s.chips.toLocaleString('en-GB') + ' chips' : '');
    $('preGameStart').textContent = 'Carry on';
  }

  /* ---------- the best ---------- */
  var lists = {}, which = 'stars';
  function show() {
    var box = $('sgList'), l = lists[which]; box.textContent = '';
    document.querySelectorAll('.sg-tabs button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.dataset.l === which)); });
    if (!l || !l.length) return box.appendChild(el('li', 'sg-none', !l ? 'The scorekeeper is out. Try again later.' : which === 'stars' ? 'Nobody yet. Sign in, win a level and you are first.' : 'No raids yet. Somebody has to start.'));
    l.slice(0, 7).forEach(function (p, i) { var li = el('li'), a = el(p.username ? 'a' : 'span', '', p.name); if (p.username) a.href = '/u/' + encodeURIComponent(p.username); li.append(el('b', '', i + 1), a, el('span', '', p.value)); box.appendChild(li); });
  }
  document.querySelectorAll('.sg-tabs button').forEach(function (b) { b.onclick = function () { which = b.dataset.l; show(); }; });
  function best() {
    ask(STATS + '/leaderboard?limit=7&metric=best_score').then(function (d) { lists.stars = d && d.entries && d.entries.map(function (e) { return { name: e.display_name || e.username, username: e.username, value: e.value + (e.value === 1 ? ' star' : ' stars') }; }); if (which === 'stars') show(); });
    ask('/api/siege/top').then(function (d) { lists.rank = d && d.top && d.top.map(function (e) { return { name: e.name, username: e.username, value: String(e.rank) }; }); if (which === 'rank') show(); });
  }

  /* ---------- the trophies ---------- */
  function trophies(me) {
    var won = {}, box = $('sgTro'); box.textContent = ''; (me && me.achievements || []).forEach(function (a) { if (a.earned) won[a.id] = 1; });
    TROPHIES.forEach(function (t) {
      var id = 'spud-siege_' + t[0], a = el('a', won[id] ? '' : 'no'), i = el('img'); a.href = '/achievements/#' + id; i.src = '/assets/trophies/s/' + id + '.webp?v=1'; i.alt = ''; i.width = 232; i.height = 290; i.loading = 'lazy';
      a.append(i, el('b', '', t[1]), el('span', '', t[2])); box.appendChild(a);
    });
    $('sgWon').textContent = me ? Object.keys(won).length + ' of ' + TROPHIES.length : 'Sign in to earn them';
  }
  function mine() { ask(STATS + '/stats/me').then(trophies); }

  /* ---------- the game ---------- */
  $('preGameStart').onclick = function () {
    this.disabled = true; $('wait').hidden = false;
    var frame = document.createElement('iframe');
    frame.className = 'sg-frame'; frame.title = 'Spud Siege'; frame.allow = 'autoplay';
    frame.onload = function () { $('wait').hidden = true; frame.contentWindow.focus(); };
    frame.src = FILE; document.body.append(frame); document.body.classList.add('sg-on');
    document.querySelectorAll('header.nav, main > section').forEach(function (part) { part.inert = true; });
  };
  // The game says when a trophy was won; game-stats.js shows it.
  addEventListener('message', function (e) {
    if (e.origin !== location.origin || !e.data || e.data.spudSiege !== 'trophies' || !Array.isArray(e.data.list)) return;
    window.dispatchEvent(new CustomEvent('cartofia:game-result', { detail: { request: { slug: 'spud-siege' }, response: { new_achievements: e.data.list } } }));
  });
  you(); trophies(null); best(); mine();
})();

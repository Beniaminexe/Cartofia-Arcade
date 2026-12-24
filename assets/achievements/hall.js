/*
  The trophy hall, /achievements/: one long cellar with a shelf for every game.

  - The shelves are drawn at once from list.js, unlit. Then the server says who is looking and what they have won,
    and the lamps come on: for a visitor over everything, for a member over their own.
  - ?user=<name> shows somebody else's. #<trophy>, #<game> and #game-<game> go to that place, as they always did.
  - Trophies, windows and colours are the profile page's own (assets/profile/). Keep their numbers the same as in u/index.html.
*/
import {$, $$, S, page, esc, num, call, IC, G, known, gameOf, gameImg, short, say} from '/assets/profile/core.js?v=4';
import * as T from '/assets/profile/trophies.js?v=4';
import LIST from '/assets/achievements/list.js?v=1';

const windows = () => import('/assets/profile/windows.js?v=1');
const wanted = (new URLSearchParams(location.search).get('user') || '').trim().toLowerCase();
const hint = () => (window.cartofiaSite?.ownPage?.() || '').toLowerCase();
const url = who => who ? '/api/achievements/catalog?user=' + encodeURIComponent(who) : '/api/achievements/catalog';
/* wait: nobody has answered. guest, mine, other: who the lamps are for. down: the server didn't say. */
let mode = 'wait', show = 'all', name = '', note = '', games = [];

/* ---------------- the list ---------------- */
/* Two trophies carry a name in the server's text that this page doesn't use. */
const plain = s => String(s || '').replace(/Spud Luck or \w+[’']s Pick cards/, 'cards from the two piles').replace(/^\w+[’']s Trick$/, 'Joker’s Trick');
const fromList = () => LIST.map(([id, n, description, rarity, icon, game]) => ({id, name: n, description, rarity, icon, game}));
const flat = d => Array.isArray(d?.achievements) ? d.achievements : null;
const print = () => T.ALL.map(id => { const t = T.BY[id]; return [id, t.name, t.desc, t.r].join('|'); }).join('\n');
function take(l) {
  const before = print();
  T.take(l.map(t => t && typeof t === 'object' ? {...t, name: plain(t.name || t.id), description: plain(t.description), game: gameOf(t.game)} : t));
  return print() !== before;
}
/* Easy ones first. The order never depends on what is won, so nothing moves when the answer comes. */
function sort() {
  const slugs = [...new Set([...Object.keys(G), ...T.ALL.map(id => T.BY[id].game)])];
  games = slugs.map(g => ({g, ids: T.ALL.filter(id => T.BY[id].game === g).sort((a, b) => T.BY[a].r - T.BY[b].r)})).filter(x => x.ids.length);
}
const own = () => mode === 'mine' || mode === 'other';
const lit = id => mode === 'guest' || mode === 'down' || !!T.won(id);
const kept = id => show === 'all' || !own() || (show === 'won') === !!T.won(id);

/* ---------------- one trophy ---------------- */
function under(id) {
  const t = T.BY[id], w = own() && T.won(id), q = mode === 'mine' ? T.far(id) : null, r = `<em>${T.RN[t.r]}</em>`;
  if (w) return `<small class="wn">${r}, won${+w ? ' ' + short(w) : ''}</small>`;
  return `<small>${r}${own() ? '<span class="vh">, not won yet</span>' : ''}</small>${q ? `<i class="pb" style="--w:${q.k * 100}%"></i><small>${esc(q.s)}</small>` : ''}`;
}
const tile = id => `<li id="${id}" class="r${T.BY[id].r}${lit(id) ? '' : ' no'}"${kept(id) ? '' : ' hidden'}><button type="button" data-b="${id}"><span class="pl">${T.still(id, {lazy: 1})}</span><b>${esc(T.BY[id].name)}</b><span class="do">${esc(T.BY[id].desc)}</span><span class="un">${under(id)}</span></button></li>`;
const tally = ({ids}) => {
  const n = ids.filter(T.won).length;
  return own() ? n === ids.length ? `All ${n} won` : `${n} of ${ids.length} won` : `${ids.length} ${ids.length === 1 ? 'trophy' : 'trophies'}`;
};
const label = g => known(g) ? G[g] : T.BY[games.find(x => x.g === g).ids[0]].gameName;
const room = x => {
  const {g, ids} = x, n = esc(label(g));
  return `<section class="room" id="game-${esc(g)}" data-g="${esc(g)}" aria-labelledby="h-${esc(g)}">
  <div class="plq">${known(g) ? gameImg(g, 1) : ''}<div><h2 id="h-${esc(g)}" tabindex="-1">${n}</h2><p class="ty">${tally(x)}</p></div>${known(g) ? `<a class="fb a s" href="/arcade/${g}/" aria-label="Play ${n}">Play</a>` : ''}</div>
  <ul class="sf">${ids.map(tile).join('')}</ul></section>`;
};
/* Pictures are fetched when they come near the screen. */
let io;
function lazy() {
  io?.disconnect();
  io = new IntersectionObserver(l => l.forEach(e => { if (e.isIntersecting) { e.target.src = e.target.dataset.s; e.target.removeAttribute('data-s'); io.unobserve(e.target); } }), {rootMargin: '220px 0px'});
  $$('img[data-s]', page).forEach(i => io.observe(i));
}
function draw() {
  sort();
  $('.rooms', page).innerHTML = games.map(room).join('');
  $('.chips', page).innerHTML = games.map(x => `<a href="#game-${esc(x.g)}" data-j="${esc(x.g)}">${esc(label(x.g))}<small></small></a>`).join('');
  lazy();
  watch();
  light();
}

/* ---------------- the lamps ---------------- */
/* Changes only what the answer changes: which ones are lit, dates, counts and bars. */
function light() {
  page.dataset.mode = mode;
  for (const x of games) {
    const el = document.getElementById('game-' + x.g);
    for (const id of x.ids) {
      const li = document.getElementById(id), u = $('.un', li), h = under(id);
      li.classList.toggle('no', !lit(id));
      li.hidden = !kept(id);
      if (u.innerHTML !== h) u.innerHTML = h;
    }
    const some = x.ids.some(kept), chip = $(`.chips [data-j="${CSS.escape(x.g)}"]`, page);
    el.hidden = chip.hidden = !some;
    $('.ty', el).textContent = tally(x);
    $('small', chip).textContent = own() ? `${x.ids.filter(T.won).length} of ${x.ids.length}` : x.ids.length;
  }
  const none = own() && !T.ALL.some(kept);
  $('.none', page).hidden = !none;
  if (none) $('.none', page).textContent = show === 'left' ? 'Nothing left to win. Every trophy is here.' : mode === 'mine' ? 'Nothing won yet, but every game has an easy one to start with.' : 'Nothing won yet.';
  $('.seg', page).hidden = !own();
  $$('[data-show]', page).forEach(b => b.setAttribute('aria-pressed', b.dataset.show === show));
  front();
}

/* ---------------- the three arches and the words over them ---------------- */
const ARCH = [['mid', 36.751], ['left', 24.827], ['right', 48.675]]; // where they stand in the drawing, in percent
const BEST = ['zuma_complete', 'ludo_captures_1000', 'ludo_played_1000'];
let stop = new AbortController(), standing = '';
const nearest = () => T.ALL.map(id => [id, T.far(id)]).filter(x => x[1]).sort((a, b) => b[1].k - a[1].k)[0];
function front() {
  const all = T.ALL.length, n = T.wonAll().length, h = $('h1', page), lead = $('.lead', page), bar = $('.lead+.pb', page), act = $('.go', page);
  const next = mode === 'mine' ? nearest() : null;
  const title = mode === 'mine' ? 'Your trophy hall' : mode === 'other' ? `${name}’s trophy hall` : 'The trophy hall';
  if (h.textContent !== title) h.textContent = title;
  h.classList.toggle('long', title.length > 28);
  document.title = title + ' | Cartofia';
  const text = {
    wait: `${all} trophies, and what to do for each one.`,
    guest: `<b>${all} trophies</b>, and what to do for each one. Win some and this hall lights up for you.`,
    down: `<b>${all} trophies</b>, and what to do for each one. We can’t reach the server right now, so we don’t know which ones are yours.`,
    mine: n === all ? `<b>All ${all} won.</b> There is nothing left to teach you.` : n ? `<b>${n} of ${all} won.</b> ${next ? `Next: ${esc(T.BY[next[0]].name)}, ${esc(next[1].s.replace(/^[BL]/, c => c.toLowerCase()))}.` : `${num(all - n)} still in the dark.`}` : `<b>${all} to win.</b> Every game has an easy one to start with.`,
    other: `<b>${n} of ${all} won.</b> <a href="/u/${encodeURIComponent(wanted)}">Visit their page</a>`,
  }[mode];
  const words = (note ? esc(note) + ' ' : '') + text;
  if (lead.dataset.w !== words) { lead.dataset.w = words; lead.innerHTML = words; }
  bar.hidden = !own();
  bar.style.setProperty('--w', n / all * 100 + '%');
  const button = mode === 'guest' && !S.me ? '<a class="fb a" href="/account/#login">Sign in</a><a class="fb q" href="/arcade/">Pick a game</a>' : mode === 'down' ? '<button type="button" class="fb a" data-again>Try again</button>' : '';
  if (act.dataset.w !== button) { act.dataset.w = button; act.innerHTML = button; }
  if (mode === 'wait') return;
  const three = own() ? T.auto().slice(0, 3) : BEST.filter(id => T.BY[id]), ghost = own() && !three.length, l = ghost ? ['ludo_first_win', 'pip-dash_first_run', 'rummy_first_game'].filter(id => T.BY[id]) : three;
  const key = mode + l.join();
  if (key === standing) return;
  standing = key;
  stop.abort();
  stop = new AbortController();
  $('.arch', page).innerHTML = l.map((id, i) => `<button type="button" class="tr ${ARCH[i][0]} r${T.BY[id].r}${ghost ? ' no' : ''}" data-t="${id}" style="left:${ARCH[i][1]}%;top:82.777%" aria-label="${esc(T.BY[id].name)}, ${T.RN[T.BY[id].r].toLowerCase()}${ghost ? ', not won yet' : ''}. Look closer.">${T.pot(id)}</button>`).join('');
  $('.names', page).innerHTML = [1, 0, 2].map(i => `<li>${l[i] ? `${esc(T.BY[l[i]].name)}<small>${ghost ? esc(T.BY[l[i]].gameName) : T.RN[T.BY[l[i]].r]}</small>` : ''}</li>`).join('');
  $('.tell', page).textContent = ghost ? 'These three usually come first.' : own() ? '' : 'Three of the hardest to win. Drag one to turn it round.';
  $$('.tr', page).forEach(b => T.turn(b, $('.spin', b), b.dataset.t, () => open(b.dataset.t, l, b), stop.signal));
}

/* ---------------- close up ---------------- */
let last = '', from0, wired = false;
const here = id => { last = id; history.replaceState(history.state, '', '#' + id); };
/* Here an unlit trophy can still be seen, so its words say what it is. */
const alt = () => { const i = $('#pf-tro .st.no .s'); if (i) i.alt = T.BY[last]?.name || ''; };
/* The window has moved on or closed by the time these run: its own listeners came first. */
function wire() {
  if (wired) return;
  wired = true;
  const box = $('#pf-tro');
  box.addEventListener('click', e => {
    if (!e.target.closest('[data-st]')) return;
    here($('#pf-tro .s').getAttribute('src')?.match(/([\w-]+)\.webp/)?.[1] || last);
    alt();
  });
  box.addEventListener('close', () => {
    const b = $(`[data-b="${CSS.escape(last)}"]`, page);
    if (!from0?.matches('[data-b]') || !b || b.closest('[hidden]')) return;
    b.focus({preventScroll: true});
    b.scrollIntoView({block: 'nearest', behavior: 'instant'});
  });
}
async function open(id, l, from) {
  try {
    const w = await windows();
    wire();
    from0 = from;
    w.look(id, l, from);
    here(id);
    alt();
  } catch { say('That didn’t open. Check your connection and try again.'); }
}

/* ---------------- getting around ---------------- */
let spy;
function watch() {
  spy?.disconnect();
  const on = new Set(), bar = $('.chips', page);
  spy = new IntersectionObserver(l => {
    l.forEach(e => on[e.isIntersecting ? 'add' : 'delete'](e.target.dataset.g));
    const g = games.find(x => on.has(x.g))?.g;
    $$('a', bar).forEach(a => {
      const yes = a.dataset.j === g;
      if (yes === a.hasAttribute('aria-current')) return;
      if (yes) { a.setAttribute('aria-current', 'true'); bar.scrollTo({left: a.offsetLeft - 60, behavior: 'instant'}); } else a.removeAttribute('aria-current');
    });
  }, {rootMargin: '-25% 0px -70%'});
  $$('.room', page).forEach(r => spy.observe(r));
}
function go(el, focus) {
  if (!el) return;
  if (show !== 'all' && (el.hidden || el.closest('[hidden]'))) { show = 'all'; light(); }
  el.scrollIntoView({block: el.matches('.room') ? 'start' : 'center', behavior: 'instant'});
  focus.focus({preventScroll: true});
}
function hash() {
  let h = '';
  try { h = decodeURIComponent(location.hash.slice(1)); } catch { return; }
  $$('li.target', page).forEach(x => x.classList.remove('target'));
  if (!h || h === 'main') return;
  if (T.BY[h]) { const li = document.getElementById(h); go(li, $('button', li)); li.classList.add('target'); last = h; return; }
  const g = gameOf(h.replace(/^game-/, '')), r = games.some(x => x.g === g) && document.getElementById('game-' + g);
  if (r) go(r, $('h2', r));
}
/* The page grows a little when the answers come. A link to one place must still end there, unless the reader has moved on. */
let moved = false;
for (const e of ['pointerdown', 'wheel', 'touchmove', 'keydown']) addEventListener(e, () => { moved = true; }, {once: true, passive: true, capture: true});
const stay = () => { if (!moved && location.hash) hash(); };
page.addEventListener('click', e => {
  const b = e.target.closest('[data-b], [data-show], [data-j], [data-again]'), d = b?.dataset;
  if (!d) return;
  if (d.b) open(d.b, $$('.room:not([hidden]) li:not([hidden]) [data-b]', page).map(x => x.dataset.b), b);
  else if (d.show) {
    show = d.show;
    light();
    $('#hall-say').textContent = `${T.ALL.filter(kept).length} trophies shown`;
  } else if (d.j) { e.preventDefault(); history.replaceState(history.state, '', '#game-' + d.j); hash(); } else { b.disabled = true; start(true); }
});

/* ---------------- who is looking ---------------- */
const KEEP = () => `cartofia:page:${hint()}:/achievements/`; // this beginning is cleared when you sign out
function remember() {
  try { sessionStorage.setItem(KEEP(), JSON.stringify(T.wonAll().map(id => [id, +T.won(id)]))); } catch { /* full or private */ }
}
function recall() {
  try {
    const l = hint() && JSON.parse(sessionStorage.getItem(KEEP()));
    if (!Array.isArray(l)) return false;
    const w = new Map(l);
    take(fromList().map(t => w.has(t.id) ? {...t, earned: true, unlocked_at: w.get(t.id) ? new Date(w.get(t.id)).toISOString() : null} : t));
    return true;
  } catch { return false; }
}
function settle(m, l, tell = '') {
  const changed = l && take(l);
  mode = m;
  note = tell;
  S.mine = m === 'mine' || m === 'guest'; // a visitor gets the Play button in the close up too
  if (changed) draw(); else light();
  stay();
}
/* How far along, from the numbers the server keeps. Comes last: the page is complete without it. */
async function far() {
  const d = await call('/api/arcade/stats/me').catch(() => null);
  if (mode !== 'mine' || !Array.isArray(d?.games)) return;
  S.games = {games: d.games.filter(g => g && typeof g === 'object').map(g => ({...g, slug: gameOf(g.slug || g.game), wins: Number(g.wins) || 0, games_played: Number(g.games_played) || 0}))};
  T.count();
  light();
  stay();
  await T.measure(call);
  if (mode !== 'mine') return;
  light();
  stay();
}
async function start(again) {
  if (again) window.pfEarly = {};
  const mine = hint();
  if (!mode || mode === 'wait') if ((!wanted || wanted === mine) && recall()) { mode = 'mine'; S.mine = true; }
  draw();
  const session = again
    ? fetch('/api/auth/me', {credentials: 'include'}).then(r => r.ok ? r.json() : null, () => null)
    : Promise.resolve(window.cartofiaSite?.identity).catch(() => null);
  if (wanted && wanted !== mine) {
    const [d, me] = await Promise.all([call(url(wanted)).catch(e => e), session]);
    S.me = me?.authenticated ? me.user : null;
    if (flat(d)) {
      if (String(me?.user?.username_slug || '').toLowerCase() !== wanted) { name = String(d.user?.display_name || wanted); return settle('other', flat(d)); }
      settle('mine', flat(d));
      return far();
    }
    return d.status === 404 ? settle('guest', null, `Nobody called ${wanted.slice(0, 60)} shows their trophies here.`) : settle('down');
  }
  const early = mine ? call('/api/profile/me/achievements').catch(e => e) : null;
  const me = await session;
  S.me = me?.authenticated ? me.user : null;
  if (S.me) {
    const d = await (early || call('/api/profile/me/achievements').catch(e => e));
    if (flat(d)) { settle('mine', flat(d)); remember(); return far(); }
    return mode === 'mine' ? settle('mine', null, 'We can’t reach the server, so this is how it looked last time.') : settle('down');
  }
  if (me?.authenticated === false) {
    if (mode !== 'wait') take(fromList()); // signed out since
    settle('guest');
    const d = await call(url()).catch(() => null);
    return flat(d) && settle('guest', flat(d));
  }
  return mode === 'mine' ? settle('mine', null, 'We can’t reach the server, so this is how it looked last time.') : settle('down');
}
take(fromList());
start();
hash();
addEventListener('hashchange', hash);
page.removeAttribute('aria-busy');

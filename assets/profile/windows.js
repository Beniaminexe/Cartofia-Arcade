/*
  The windows of the profile page: the whole collection, one trophy close up, friends, and a question.
  They are <dialog>s in u/index.html. Fetched the first time one opens.
*/
import {$, $$, S, root, esc, num, plural, moving, call, at, IC, G, gameName, door, full, won as wonOn, short, say, keepToast} from '/assets/profile/core.js?v=5';
import * as T from '/assets/profile/trophies.js?v=5';

const WIN = $('#pf-win'), TRO = $('#pf-tro'), ASK = $('#pf-ask');
/* Tab goes round inside a window instead of out to the browser's own buttons. */
export function hold(d) {
  d.addEventListener('keydown', e => {
    if (e.key !== 'Tab') return;
    const l = $$('button, a[href], input, select, textarea, [tabindex="0"]', d).filter(x => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length && !(x.type === 'radio' && !x.checked && $(`input[name="${x.name}"]:checked`, d)));
    if (!l.length) return;
    const first = l[0], last = l[l.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });
}
[WIN, TRO, ASK].forEach(d => { hold(d); d.addEventListener('click', e => { if (e.target === d) d.close(); }); });
/* The page behind stands still while a window is open. */
const still = () => document.documentElement.classList.toggle('pf-open', !!$('#pf-win[open], #pf-tro[open], #pf-ask[open]'));
[WIN, TRO, ASK].forEach(d => d.addEventListener('close', still));
const head = (t, extra = '') => `<div class="hd"><div><h2 id="pf-winh">${t}</h2>${extra}</div><button type="button" class="x" data-x aria-label="Close">${IC.x}</button></div>`;
function show(html, cls = '') {
  keepToast();
  WIN.className = 'win ' + cls;
  WIN.innerHTML = html;
  if (!WIN.open) WIN.showModal();
  still();
}

/* ---------------- a question ---------------- */
export function ask(title, text, yes, act, no = 'Keep') {
  ASK.innerHTML = `<h2 id="pf-askh">${esc(title)}</h2><p>${esc(text)}</p><div><button type="button" class="fb a s">${esc(yes)}</button><button type="button" class="fb q s" autofocus>${esc(no)}</button></div>`;
  ASK.showModal();
  still();
  const [y, n] = $$('button', ASK);
  n.onclick = () => ASK.close();
  y.onclick = () => { ASK.close(); act(); };
}

/* ---------------- the whole collection ---------------- */
let CB = {by: 'game', show: 'all'}, io;
const tile = id => {
  const t = T.BY[id], w = T.won(id), q = S.mine ? T.far(id) : null;
  return `<li class="r${t.r}${w ? '' : ' no'}"><button type="button" data-b="${id}"><span class="pl">${T.still(id, {lazy: 1})}</span><b>${esc(t.name)}</b><small>${w ? `${T.RN[t.r]}${+w ? ', ' + short(w) : ''}` : `<span class="vh">Not won yet. ${T.RN[t.r]}. </span>${esc(t.desc)}`}</small>${q ? `<i class="pb" style="--w:${q.k * 100}%"></i><small>${q.s}</small>` : ''}</button></li>`;
};
function groups() {
  const keep = id => CB.show === 'all' || (CB.show === 'won') === !!T.won(id);
  const order = l => l.sort((a, b) => !!T.won(b) - !!T.won(a) || (T.won(a) ? T.BY[b].r - T.BY[a].r : T.BY[a].r - T.BY[b].r));
  const names = [...new Set([...Object.keys(G), ...T.ALL.map(id => T.BY[id].game)])];
  const l = CB.by === 'game' ? names.map(g => ['g-' + g, T.ALL.filter(i => T.BY[i].game === g)]).filter(x => x[1].length).map(([k, l]) => [k, T.BY[l[0]].gameName, l]) : [3, 2, 1, 0].map(k => ['r' + k, T.RN[k], T.ALL.filter(i => T.BY[i].r === k)]);
  return l.map(([k, n, l]) => ({k, n, l: order([...l]).filter(keep), w: l.filter(T.won).length, t: l.length})).filter(g => g.l.length);
}
function fill() {
  const g = groups();
  $('.chips', WIN).innerHTML = g.map(x => `<button type="button" data-j="${esc(x.k)}">${esc(x.n)}<small>${x.w} of ${x.t}</small></button>`).join('');
  $('.cb', WIN).innerHTML = g.map(x => `<section id="c-${esc(x.k)}" aria-labelledby="ch-${esc(x.k)}"><h3 id="ch-${esc(x.k)}" tabindex="-1">${esc(x.n)}<span>${x.w === x.t ? `All ${x.t} won` : `${x.w} of ${x.t}`}</span></h3><ul class="sf">${x.l.map(tile).join('')}</ul></section>`).join('')
    || `<p class="none">${CB.show === 'left' ? 'Nothing left to win. All of them are here.' : S.mine ? 'Nothing won yet, but every game has an easy one to start with.' : 'Nothing won yet.'}</p>`;
  $$('[data-cb]', WIN).forEach(b => { const [k, v] = b.dataset.cb.split(':'); b.setAttribute('aria-pressed', CB[k] === v); });
  io?.disconnect();
  io = T.near(WIN);
}
export function cab() {
  if (!T.ALL.length) return say('We couldn’t fetch the trophies. Try again in a minute.');
  const n = T.wonAll().length, seg = (l, k, o) => `<div class="seg" role="group" aria-label="${l}">${o.map(([v, t]) => `<button type="button" data-cb="${k}:${v}">${t}</button>`).join('')}</div>`;
  CB = {by: 'game', show: 'all'};
  show(`<div class="stk">${head(S.mine ? 'Your trophies' : esc(S.p.name) + '’s trophies', `<p class="cnt"><b>${n}</b> of ${T.ALL.length} won</p>`)}<div class="ctl">${seg('Arrange by', 'by', [['game', 'By game'], ['rarity', 'By rarity']])}${seg('Show', 'show', [['all', 'All'], ['won', 'Won'], ['left', 'To win']])}</div><div class="chips" role="group" aria-label="Jump to"></div><i class="pb" style="--w:${n / T.ALL.length * 100}%"></i></div><div class="cb"></div>`, 'wide cabw');
  fill();
  WIN.scrollTop = 0;
  if (S.mine) T.measure(call).then(() => { // the bars come in when the numbers do
    if (!WIN.open || !$('.cb', WIN)) return;
    $$('.no [data-b]', WIN).forEach(b => { const q = T.far(b.dataset.b); if (q && !$('.pb', b)) b.insertAdjacentHTML('beforeend', `<i class="pb" style="--w:${q.k * 100}%"></i><small>${q.s}</small>`); });
    if ($('.cel', root)) S.patch('cel');
  });
}
WIN.addEventListener('close', () => { io?.disconnect(); keepToast(); WIN.innerHTML = ''; });
WIN.addEventListener('click', e => {
  const b = e.target.closest('button'), d = b?.dataset;
  if (!d) return;
  if ('x' in d) WIN.close();
  else if (d.cb) { const [k, v] = d.cb.split(':'); CB[k] = v; fill(); WIN.scrollTop = 0; } else if (d.j) {
    const s = document.getElementById('c-' + d.j);
    WIN.scrollTop = s.offsetTop - $('.stk', WIN).offsetHeight + 2;
    $('h3', s).focus({preventScroll: true});
  } else if (d.b) look(d.b, $$('[data-b]', WIN).map(x => x.dataset.b), b);
});

/* ---------------- one trophy, close up ---------------- */
let now, words; // words: what each model shows, for people who can't see it
export function look(id, l, from) {
  now?.ab.abort();
  const t = T.BY[id], w = T.won(id), q = S.mine ? T.far(id) : null, spin = w && T.turns(id), i = l.indexOf(id), ab = new AbortController();
  now = {id, l, from, ab};
  keepToast();
  TRO.innerHTML = `<div class="bx r${t.r}"><button type="button" class="x" data-c aria-label="Close">${IC.x}</button><div class="st${w ? '' : ' no'}"${spin ? ' tabindex="0" role="slider" aria-label="Turn the trophy" aria-valuemin="0" aria-valuemax="342" aria-valuenow="0" aria-valuetext="Front"' : ''}><span class="spin">${T.still(id, {big: 1})}</span></div><div class="nf" aria-live="polite"><h2 id="pf-tn">${esc(t.name)}</h2><p>${esc(full(t.desc))}</p><p class="m"><span class="rr">${T.RN[t.r]}</span>${esc(t.gameName)}</p><p class="d">${w ? (+w ? `Won ${wonOn(w, 1)}` : 'Won') : q ? `${q.s}<i class="pb" style="--w:${q.k * 100}%"></i>` : 'Not won yet'}</p>${spin ? '<p class="h">Drag it to turn it round.</p>' : ''}${!w && S.mine && G[t.game] ? `<a class="fb a" href="/arcade/${t.game}/">Play ${G[t.game]}</a>` : ''}</div>${l.length > 1 ? `<div class="nv"><button type="button" data-st="-1">Previous</button><span>${i + 1} of ${l.length}</span><button type="button" data-st="1">Next</button></div>` : ''}</div>`;
  const st = $('.st', TRO), el = $('.spin', TRO), img = $('.s', el);
  img.alt = w ? t.name : 'A dark outline of the trophy';
  if (w) {
    T.turn(st, el, id, null, ab.signal);
    (words ||= import('/assets/trophies/words.js?v=1').then(m => m.default, () => ({}))).then(x => { if (now?.id === id && x[id]) img.alt = x[id]; });
  }
  if (spin) {
    el.addEventListener('face', e => { const n = e.detail; st.setAttribute('aria-valuenow', n * 18); st.setAttribute('aria-valuetext', n === 0 ? 'Front' : n === 10 ? 'Back' : n * 18 + ' degrees'); });
    T.wind(el, id).then(ok => { if (ok && now?.id === id && !T.busy(el)) T.glide(el, 20, 1700); });
  }
  if (!TRO.open) TRO.showModal();
  still();
}
TRO.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  if ('c' in b.dataset) TRO.close();
  else if (b.dataset.st) {
    const {l, id, from} = now, n = l[(l.indexOf(id) + +b.dataset.st + l.length) % l.length], side = b.dataset.st;
    look(n, l, $(`${WIN.open ? '#pf-win [data-b' : '#pg .tr[data-t'}="${n}"]`) || from);
    $(`[data-st="${side}"]`, TRO).focus();
  }
});
TRO.addEventListener('close', () => {
  const f = now?.from;
  now?.ab.abort();
  now = null;
  keepToast();
  TRO.innerHTML = '';
  T.prune();
  if (f?.isConnected) { f.focus({preventScroll: !WIN.open}); if (WIN.open) f.scrollIntoView({block: 'nearest', behavior: 'instant'}); }
});

/* ---------------- friends ---------------- */
let results = null, query = '';
const line = (u, note, buttons) => `<li><a class="pn0" href="/u/${at(u.username)}">${door(u)}<span><b>${esc(u.display_name || u.username)}</b><small>${esc(note)}</small></span></a><span class="r">${buttons}</span></li>`;
const btn = (how, u, text, cls = 'q') => `<button type="button" class="fb ${cls}" data-f="${how}" data-u="${esc(u.username)}" aria-label="${text} ${esc(u.display_name || u.username)}">${text}</button>`;
const where = u => `${u.is_online ? 'At home' : 'Away'}. @${u.username}`;
function found() {
  const own = S.own || {friends: [], asks: [], asked: []}, has = (l, u) => l.some(x => x.username === u.username);
  if (!results) return '';
  if (typeof results === 'string') return `<p class="no0">${esc(results)}</p>`;
  if (!results.length) return `<p class="no0">Nobody found for “${esc(query)}”. People with a private page don’t show up here.</p>`;
  return `<h3>Found</h3><ul class="fl2">${results.map(u => line(u, '@' + u.username, has(own.friends, u) ? '<span class="is">Friends</span>' : has(own.asked, u) ? btn('cancel', u, 'Take back') : has(own.asks, u) ? btn('accept', u, 'Accept', 'a') : btn('add', u, 'Add', 'a'))).join('')}</ul>`;
}
function lists() {
  if (!S.mine && !S.friends) return '<p class="no0">We couldn’t fetch the neighbours. Close this and try again.</p>';
  if (!S.mine) return `<ul class="fl2">${S.friends.map(u => line(u, u.username === S.me?.slug ? 'That’s you' : where(u), '')).join('')}</ul>${S.count > S.friends.length ? `<p class="no0">And ${plural(S.count - S.friends.length, 'more who keeps', 'more who keep')} their page private.</p>` : ''}`;
  if (!S.own) return '<p class="no0">We couldn’t fetch your list just now, but you can still look for someone above.</p>';
  const {friends, asks, asked} = S.own, part = (t, l) => l.length ? `<h3>${t}</h3><ul class="fl2">${l.join('')}</ul>` : '';
  return part('Waiting for you', asks.map(u => line(u, 'Wants to be friends', btn('accept', u, 'Accept', 'a') + btn('decline', u, 'Decline'))))
    + part('You asked', asked.map(u => line(u, 'No answer yet', btn('cancel', u, 'Take back'))))
    + part(`Friends, ${num(friends.length)}`, friends.map(u => line(u, where(u), btn('remove', u, 'Remove')))) || '<p class="no0">Nobody next door yet. Look for someone by name, or send them the link to your page.</p>';
}
function paint() {
  const r = $('.res', WIN), l = $('.lists', WIN);
  if (!l) return;
  if (r) r.innerHTML = found();
  l.innerHTML = lists();
}
export function people() {
  const had = !!S.friends;
  results = null;
  query = '';
  show(head(S.mine ? 'Your friends' : esc(S.p.name) + '’s friends') + `<div class="bdy">${S.mine ? '<form class="find" role="search"><input type="search" name="q" maxlength="64" aria-label="Find players by name" placeholder="Find players by name" autocomplete="off" enterkeyhint="search"><button class="fb a s">Search</button></form><div class="res" aria-live="polite"></div>' : ''}<div class="lists"></div></div>`);
  paint();
  (S.mine ? S.neighbours : S.street)().then(() => { paint(); if (!had && S.friends) S.patch('friends'); }); // the page may have been open for a while
}
WIN.addEventListener('submit', async e => {
  e.preventDefault();
  query = $('input', e.target).value.trim();
  if (query.length < 2) results = 'Type at least two letters.';
  else {
    results = 'Looking.';
    paint();
    try { results = ((await call('/api/profile/search?q=' + encodeURIComponent(query))).users || []).filter(u => typeof u?.username === 'string'); } catch (x) { results = x.message; }
  }
  paint();
});
const DONE = {add: 'Request sent', accept: 'You are friends now', decline: 'Request declined', cancel: 'Request taken back', remove: 'Friend removed'};
WIN.addEventListener('click', e => {
  const b = e.target.closest('[data-f]');
  if (!b) return;
  const how = b.dataset.f, who = b.dataset.u, url = '/api/profile/me/friends/' + at(who);
  const act = async () => {
    b.disabled = true;
    try { await (how === 'add' ? call(url, {method: 'POST'}) : how === 'remove' ? call(url, {method: 'DELETE'}) : call(url, {method: 'PATCH', body: {action: how}})); say(DONE[how]); } catch (x) { say(x.message); }
    await S.neighbours();
    paint();
    S.patch('friends');
    window.dispatchEvent(new Event('cartofia:notifications-refresh'));
    ($(`[data-u="${CSS.escape(who)}"]`, WIN) || $('input, .x', WIN))?.focus({preventScroll: true});
  };
  if (how === 'remove') ask(`Remove ${(S.friends.find(u => u.username === who) || {}).display_name || who}?`, 'They will not be told.', 'Remove', act); else act();
});
/* A request answered from the bell while the window is open. */
addEventListener('cartofia:friends-changed', () => setTimeout(paint, 600));

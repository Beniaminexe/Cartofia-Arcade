/*
  /friends/: find people, answer requests, and the street your friends live in.

  - Same calls and words as the friends window of the profile page (assets/profile/windows.js).
    core.js is shared with it: esc(), call(), door(), say(). Styles come from profile.css and windows.css first.
  - S.own is what the server last said: friends, asks (waiting for you), asked (you are waiting).
    A failed call never empties it. null means we never got it.
  - Each part draws itself from S and only touches the page when something in it changed.
*/
import {$, $$, S, root, page, esc, num, plural, call, at, IC, door, say, keepToast} from '/assets/profile/core.js?v=6';

const LIST = '/api/profile/me/friends', SIGN = '/api/auth/start?next=' + encodeURIComponent('/friends/');
const JOIN = 'https://accounts.cartofia.com/if/flow/cartofia-enrollment/'; // as on the account page
const INPUT = $('#fs-q'), SAID = $('#fs-said');
let view = 'wait'; // in, guest, down

const low = s => String(s ?? '').toLowerCase();
const same = who => u => low(u.username) === low(who);
const name = u => String(u.display_name || u.username);
const people = l => (Array.isArray(l) ? l : []).filter(u => u && typeof u.username === 'string' && u.username);
/* A phone loses an answer now and then: ask once more. */
const twice = f => f().catch(e => { if (e.lost) return f(); throw e; });

/* ---------------- drawing ---------------- */
const shown = {};
function put(part, html) {
  if (shown[part] === html) return;
  shown[part] = html;
  const box = $(`[data-p="${part}"]`, page), a = document.activeElement, had = box.contains(a) && a;
  const key = had && (had.dataset.f ? `[data-f="${had.dataset.f}"][data-u="${CSS.escape(had.dataset.u)}"]` : had.dataset.act ? `[data-act="${had.dataset.act}"]` : had.getAttribute('href') ? `a[href="${CSS.escape(had.getAttribute('href'))}"]` : '');
  box.innerHTML = html;
  if (key) $(key, box)?.focus({preventScroll: true});
}
const busy = new Set();
const btn = (how, u, text, cls = 'q', label = `${text} ${name(u)}`) => `<button type="button" class="fb ${cls}" data-f="${how}" data-u="${esc(u.username)}" aria-label="${esc(label)}"${busy.has(low(u.username)) ? ' aria-disabled="true"' : ''}>${how === 'remove' ? IC.tick : ''}${text}</button>`;
const line = (u, buttons) => `<li><a class="pn0" href="/u/${at(u.username)}">${door(u)}<span><b>${esc(name(u))}</b><small>@${esc(u.username)}</small></span></a><span class="r">${buttons}</span></li>`;

function button(u) {
  const own = S.own || {friends: [], asks: [], asked: []}, me = same(u.username);
  return own.friends.some(me) ? btn('remove', u, 'Friends', 'q', `You are friends with ${name(u)}. Remove?`) : own.asked.some(me) ? btn('cancel', u, 'Take back', 'q', `Take back your request to ${name(u)}`) : own.asks.some(me) ? btn('accept', u, 'Accept', 'a') : btn('add', u, 'Add', 'a');
}
const found = () => {
  if (!F.q) return '';
  const l = F.rows.length ? `<ul class="fl2">${F.rows.map(u => line(u, button(u))).join('')}</ul>` : '';
  if (F.error) return l + `<p class="no0">${esc(F.error)}</p><button type="button" class="fb q s" data-act="again">Try again</button>`;
  if (F.busy) return l || '<p class="no0">Looking.</p>';
  if (l) return l + (F.more ? '<p class="no0">These are the first 20. Type more of the name to find the others.</p>' : '');
  if (same(F.q)({username: S.me?.slug || ''})) return '<p class="no0">That’s you. Look for somebody else, or send them your link.</p>';
  return `<p class="no0">Nobody found for “${esc(F.q)}”. People with a private page don’t show up here.</p>`;
};
const address = () => S.me?.slug ? `${location.origin}/u/${at(S.me.slug)}` : '';
const link = () => address() ? `<div class="fs-link"><p><b>Not on Cartofia yet?</b> Send them your page.</p><div>${navigator.share ? `<button type="button" class="fb q s" data-act="share">${IC.up}Send your link</button><button type="button" class="fb q s" data-act="copy">${IC.link}Copy</button>` : `<button type="button" class="fb q s" data-act="copy">${IC.link}Copy your link</button>`}</div>${S.plain ? `<input type="text" readonly aria-label="The address of your page" value="${esc(address())}">` : ''}</div>` : '';
const asks = () => S.own?.asks.length ? `<section class="fs-card new" aria-labelledby="fs-w"><h2 id="fs-w" tabindex="-1">Waiting for you<i>${num(S.own.asks.length)}</i></h2><ul class="fl2">${S.own.asks.map(u => line(u, btn('accept', u, 'Accept', 'a') + btn('decline', u, 'Decline'))).join('')}</ul></section>` : '';
const asked = () => S.own?.asked.length ? `<section class="fs-card" aria-labelledby="fs-y"><h2 id="fs-y" tabindex="-1">You asked</h2><ul class="fl2">${S.own.asked.map(u => line(u, btn('cancel', u, 'Take back', 'q', `Take back your request to ${name(u)}`))).join('')}</ul></section>` : '';

/* A street: one house for each friend. */
let fresh = ''; // who has just moved in
const front = (lit, inside, lazy) => `<span class="im"><img src="/assets/profile/house${lit ? '' : '-off'}.webp?v=1" alt="" width="480" height="291"${lazy ? ' loading="lazy"' : ''} decoding="async">${inside}</span>`;
const house = (u, i) => `<li${low(u.username) === fresh ? ' class="fresh"' : ''}><a class="hs${u.is_online ? ' on' : ''}" href="/u/${at(u.username)}">${front(u.is_online, door(u), i > 5)}<b>${esc(name(u))}</b><small>@${esc(u.username)}</small></a><button type="button" class="fs-rm" data-f="remove" data-u="${esc(u.username)}" aria-label="Remove ${esc(name(u))}"${busy.has(low(u.username)) ? ' aria-disabled="true"' : ''}>${IC.x}</button></li>`;
const row = (id, title, l) => l.length ? `<section class="fs-st" aria-labelledby="${id}"><h2 class="big in" id="${id}" tabindex="-1">${title}</h2><ul class="fs-row">${l.join('')}</ul></section>` : '';
function street() {
  if (!S.own) return S.lost ? '<div class="in fs-none"><p>We couldn’t fetch your list just now, but you can still look for someone above.</p><button type="button" class="fb q" data-act="reload">Try again</button></div>' : '<div class="fs-hold" aria-hidden="true"></div>';
  const l = [...S.own.friends].sort((a, b) => name(a).localeCompare(name(b), 'en', {sensitivity: 'base'})), home = l.filter(u => u.is_online), away = l.filter(u => !u.is_online);
  if (!l.length) return `<section class="fs-st fs-one" aria-labelledby="fs-n"><div class="in"><h2 class="big" id="fs-n" tabindex="-1">Nobody next door yet</h2><p class="fs-lead">Look for someone by name, or send them the link to your page.</p></div>${S.me?.slug ? `<ul class="fs-row"><li><a class="hs on" href="/u/${at(S.me.slug)}">${front(1, door({username: S.me.slug, display_name: S.me.name, avatar_url: S.me.avatar}))}<b>You</b><small>At home</small></a></li></ul>` : ''}</section>`;
  return row('fs-o', `${home.length === 1 ? 'One friend' : plural(home.length, 'friend')} at home`, home.map(house))
    + row('fs-f', home.length ? `${num(away.length)} away` : l.length === 1 ? 'One friend, away right now' : `${num(l.length)} friends, all away`, away.map((u, i) => house(u, i + home.length)));
}
const PART = {found, link, asks, asked, street};
function paint(...parts) {
  if (view !== 'in') return;
  for (const p of parts.length ? parts : Object.keys(PART)) put(p, PART[p]());
  $('.fs-cols', page).classList.toggle('two', !!(S.own?.asks.length || S.own?.asked.length));
}
const ready = () => page.removeAttribute('aria-busy');
function member() {
  if (view === 'in') return;
  view = 'in';
  document.documentElement.classList.add('fs-in');
  paint();
}
/* Nobody signed in, or nobody answering: the same street without the tools. */
function shut(how, title, text, buttons, note = '') {
  view = how;
  S.own = null;
  document.documentElement.classList.remove('fs-in');
  for (const p of ['found', 'link', 'asks', 'asked']) put(p, '');
  $('.fs-cols', page).classList.remove('two');
  $('h1', page).textContent = title;
  put('intro', `<p class="fs-lead">${esc(text)}</p><div class="go2">${buttons}</div>${note ? `<p class="fs-note">${esc(note)}</p>` : ''}`);
  const h = lit => `<li><span class="hs${lit ? ' on' : ''}">${front(lit, '')}</span></li>`;
  put('street', `<div class="fs-st fs-one" aria-hidden="true"><ul class="fs-row fs-pic">${h(how === 'guest')}${h(0)}${h(how === 'guest')}${h(0)}${h(0)}</ul></div>`);
  ready();
}
const guest = gone => shut('guest', gone ? 'You’re signed out' : 'Friends live next door', 'Add people you know, and their house stands in your street. A light in the window means they are at home. Look in, see what they are playing, and invite them to a game.',
  `<a class="fb a" href="${SIGN}">Sign in</a><a class="fb q" href="${JOIN}">Create account</a>`, 'New here? Create your account first, then come back to this page and sign in.');
const down = () => shut('down', 'The lights are out', 'We can’t reach the server right now. It may be asleep, or your connection dropped.', '<button type="button" class="fb a" data-act="reload">Try again</button><a class="fb q" href="/">Back home</a>');

/* ---------------- the list ---------------- */
let turn = 0; // an answer that was asked for before something changed is thrown away
async function refresh() {
  const mine = ++turn;
  let d = null, error;
  try { d = await twice(() => call(LIST)); } catch (e) { error = e; }
  if (mine !== turn || view === 'guest') return;
  if (d) { S.own = {friends: people(d.friends), asks: people(d.incoming_requests), asked: people(d.outgoing_requests)}; S.lost = false; } else S.lost = true;
  if (error?.status === 401) return guest(true);
  paint();
}

/* ---------------- looking for somebody ---------------- */
const F = {q: '', rows: [], busy: false, error: '', more: false};
let seq = 0, timer;
/* "@ben" and a pasted link to somebody's page both mean ben. */
const clean = s => s.trim().replace(/^.*\/u\/([^/?#\s]+).*$/i, '$1').replace(/^@+/, '').trim().slice(0, 64);
const match = (u, q) => low(u.username).includes(low(q)) || low(name(u)).includes(low(q));
const rank = q => { const k = u => low(u.username) === low(q) ? 0 : low(u.username).startsWith(low(q)) ? 1 : 2; return (a, b) => k(a) - k(b) || (a.username < b.username ? -1 : 1); };
/* People we know already show at once, in the order the server uses. That also finds friends whose page is private. */
const near = (q, l) => { const seen = new Set(); return [...l, ...(S.own ? [...S.own.friends, ...S.own.asks, ...S.own.asked].filter(u => match(u, q)) : [])].filter(u => !seen.has(low(u.username)) && seen.add(low(u.username))).sort(rank(q)); };
function typed(now) {
  const q = clean(INPUT.value);
  $('.fs-clear', page).hidden = !INPUT.value;
  if (!now && q === F.q) return;
  clearTimeout(timer);
  seq++;
  if ([...q].length < 2) {
    Object.assign(F, {q: '', rows: [], busy: false, error: '', more: false});
    SAID.textContent = now && q ? 'Type at least two letters.' : '';
    if (view !== 'in') return;
    put('found', now && q ? '<p class="no0">Type at least two letters.</p>' : '');
    return;
  }
  Object.assign(F, {q, rows: near(q, F.rows.filter(u => match(u, q))), busy: true, error: '', more: false});
  paint('found');
  timer = setTimeout(look, now ? 0 : 250);
}
async function look() {
  const mine = ++seq, q = F.q;
  let d = null, error = '';
  try { d = await twice(() => call('/api/profile/search?q=' + encodeURIComponent(q), {wait: 9000})); } catch (e) { if (e.status === 401 && mine === seq) return guest(true); error = e.message; }
  if (mine !== seq) return; // they have typed on
  const l = people(d?.users);
  Object.assign(F, {rows: d ? near(q, l) : F.rows, busy: false, error, more: l.length >= 20});
  paint('found');
  SAID.textContent = error || (F.rows.length ? `${F.rows.length === 1 ? 'One person' : F.rows.length + ' people'} found for ${q}.` : `Nobody found for ${q}.`);
}
INPUT.addEventListener('input', () => typed());
$('.fs-find', page).addEventListener('submit', e => { e.preventDefault(); typed(true); });

/* ---------------- add, accept, decline, take back, remove ---------------- */
const DONE = {add: 'Request sent', accept: 'You are friends now', decline: 'Request declined', cancel: 'Request taken back', remove: 'Friend removed'};
const has = (l, who) => !!S.own?.[l].some(same(who));
const GOAL = {add: w => has('asked', w) || has('friends', w), accept: w => has('friends', w), decline: w => S.own && !has('asks', w), cancel: w => S.own && !has('asked', w), remove: w => S.own && !has('friends', w)};
const someone = who => [...(S.own ? [...S.own.friends, ...S.own.asks, ...S.own.asked] : []), ...F.rows].find(same(who)) || {username: who};
function move(how, u) { // what the answer means for the lists, before the server has sent them again
  if (!S.own) return;
  for (const l of ['friends', 'asks', 'asked']) S.own[l] = S.own[l].filter(x => !same(u.username)(x));
  if (how === 'add') S.own.asked.push(u);
  if (how === 'accept') { S.own.friends.push(u); fresh = low(u.username); }
}
async function act(how, who, from) {
  if (busy.has(low(who))) return;
  const u = someone(who), url = LIST + '/' + at(who), part = from.closest('[data-p]')?.dataset.p;
  const send = () => how === 'add' ? call(url, {method: 'POST'}) : how === 'remove' ? call(url, {method: 'DELETE'}) : call(url, {method: 'PATCH', body: {action: how}});
  busy.add(low(who));
  paint();
  turn++;
  let d = null, error;
  try { d = await twice(send); } catch (e) { error = e; }
  busy.delete(low(who));
  turn++;
  if (error?.status === 401) return guest(true);
  // The bell may have done it already, or the first answer was the one that got lost: the list knows.
  if (error) await refresh();
  if (view !== 'in') return;
  if (error && !(error.status === 404 && GOAL[how](who)) && !(error.lost && !S.lost && GOAL[how](who))) say(error.status === 404 ? how === 'add' ? 'There is nobody with that name any more.' : 'That request is not there any more.' : error.message);
  else {
    if (!error) move(d?.status === 'accepted' || d?.status === 'already_friends' ? 'accept' : how, u); // they had asked too
    say(d?.status === 'already_friends' ? 'You are friends already' : d?.status === 'accepted' ? DONE.accept : DONE[how]);
  }
  paint();
  settle(who, part);
  dispatchEvent(new Event('cartofia:notifications-refresh'));
  if (!error) refresh();
}
/* The button that was pressed is gone or has changed. Keep the keyboard where it was, unless they went on already. */
function settle(who, part) {
  if (document.activeElement !== document.body && document.activeElement?.isConnected) return;
  const box = $(`[data-p="${part}"]`, page), next = box && ($(`[data-f][data-u="${CSS.escape(who)}"]`, box) || $('h2', box)) || $('#pg [data-p="street"] h2') || $('h1', page);
  next?.focus({preventScroll: true});
}

/* ---------------- a question ---------------- */
const ASK = $('#pf-ask');
ASK.addEventListener('click', e => { if (e.target === ASK) ASK.close(); });
ASK.addEventListener('close', () => { keepToast(); document.documentElement.classList.remove('pf-open'); });
function ask(title, text, yes, then) {
  keepToast();
  ASK.innerHTML = `<h2 id="pf-askh">${esc(title)}</h2><p>${esc(text)}</p><div><button type="button" class="fb a s">${esc(yes)}</button><button type="button" class="fb q s" autofocus>Keep</button></div>`;
  ASK.showModal();
  document.documentElement.classList.add('pf-open');
  const [y, n] = $$('button', ASK);
  n.onclick = () => ASK.close();
  y.onclick = () => { ASK.close(); then(); };
}

/* ---------------- your link ---------------- */
async function copy() {
  try { await navigator.clipboard.writeText(address()); say('Link copied'); } catch { // not allowed here: show it, ready to copy by hand
    S.plain = true;
    paint('link');
    const i = $('.fs-link input', page);
    i.focus();
    i.select();
  }
}
const ACT = {
  copy, reload: () => location.reload(), again: () => typed(true),
  async share() { try { await navigator.share({title: 'Cartofia', text: 'Come and find me on Cartofia.', url: address()}); } catch (e) { if (e.name !== 'AbortError') copy(); } },
  clear() { INPUT.value = ''; typed(); INPUT.focus(); },
};
page.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || b.getAttribute('aria-disabled')) return;
  if (b.dataset.act && Object.hasOwn(ACT, b.dataset.act)) ACT[b.dataset.act]();
  const {f, u} = b.dataset;
  if (!f) return;
  if (f === 'remove') ask(`Remove ${name(someone(u))}?`, 'They will not be told.', 'Remove', () => act(f, u, b)); else act(f, u, b);
});

/* ---------------- who is here ---------------- */
/* The bell can answer a request while this page is open. */
addEventListener('cartofia:friends-changed', () => { if (view === 'in') refresh(); });
/* Back after a while: somebody may have come home. */
let left = 0;
document.addEventListener('visibilitychange', () => { if (document.hidden) left = Date.now(); else if (view === 'in' && Date.now() - left > 30000) refresh(); });
/* Signed out in another tab: this list is not for whoever sits here now. */
addEventListener('storage', e => { if (e.key === 'cartofia:account-reset') { turn++; seq++; INPUT.value = ''; guest(true); } });

async function start() {
  const hint = window.cartofiaSite.ownPage?.(), face = hint && window.cartofiaSite.ownFace?.();
  let list;
  if (hint) { S.me = {slug: hint, name: hint, avatar: face?.avatar}; member(); if (INPUT.value) typed(); list = refresh(); }
  const me = await Promise.race([window.cartofiaSite.identity, new Promise(ok => setTimeout(ok, 6000, null))]).catch(() => null);
  if (me && !(me.authenticated && me.user)) return guest();
  if (!me) { // no answer about who is here: the list itself can still tell
    if (hint) await list;
    if (view === 'in' && !S.own) down(); else if (!hint) down();
    return ready();
  }
  const u = me.user;
  S.me = {slug: String(u.username_slug || '').toLowerCase(), name: u.display_name || u.username_slug, avatar: u.avatar_url};
  member();
  paint();
  if (INPUT.value) typed();
  if (!S.me.slug) call('/api/profile/me').then(d => { S.me.slug = low(d.profile.username_slug); S.me.name = d.profile.display_name; paint(); }).catch(() => {}); // a brand new member gets a page now
  await (list || refresh());
  ready();
}
start().catch(e => { console.error(e); down(); });

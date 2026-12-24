/*
  Trophies: the seven places in the cellar, the pictures, and turning them.

  The list comes from the server (/api/profile/<name>/achievements). A picture is found by its id:
  assets/trophies/s small, l large, turn and turn-s
  a sheet of 20 views, large and small (epic and legendary only).
  A trophy without a picture shows the server's own icon instead.
*/
import {$, $$, S, page, esc, num, moving, full, when, won as wonOn, known, gameName} from '/assets/profile/core.js?v=4';

export const RN = ['Common', 'Rare', 'Epic', 'Legendary'];
const RANK = {common: 0, uncommon: 0, rare: 1, epic: 2, legendary: 3};
export const PLACES = 7;
export const WHERE = ['Middle arch', 'Left arch', 'Right arch', 'Lower shelf, first', 'Lower shelf, second', 'Lower shelf, third', 'Lower shelf, fourth'];
/* Where things stand in the drawings, in percent. */
const ARCH = [[24.827, 82.777], [36.751, 82.777], [48.675, 82.777]];
const LEDGE = [[23.119, 81.784], [30.944, 81.784], [38.768, 81.784], [46.593, 81.784]];
/* The three that usually come first. Shown dark on a page without trophies. */
const FIRST = ['ludo_first_win', 'pip-dash_first_run', 'rummy_first_game'];

export let BY = Object.create(null), ALL = [];
export function take(data) {
  const l = Array.isArray(data) ? data.filter(t => t && /^[\w-]{1,80}$/.test(t.id)) : [];
  BY = Object.assign(Object.create(null), Object.fromEntries(l.map(t => [t.id, {
    id: t.id, name: String(t.name || t.id), desc: String(t.description || ''), r: RANK[t.rarity] ?? 0, icon: String(t.icon || '🏅').slice(0, 8),
    game: String(t.game || ''), gameName: known(t.game) ? gameName(t.game) : String(t.game_name || gameName(t.game)), won: t.earned === true ? when(t.unlocked_at) || new Date(0) : null,
  }])));
  ALL = l.map(t => t.id);
}
export const won = id => BY[id]?.won || null;
export const wonAll = () => ALL.filter(won);
/* Rarest first, newest first among equals. */
export const ranked = l => [...l].sort((a, b) => BY[b].r - BY[a].r || won(b) - won(a));
export const auto = () => ranked(wonAll()).slice(0, PLACES);
/* The owner's own order wins. Only trophies that are really won can stand on the shelf. */
export const seven = l => Array.from({length: PLACES}, (_, i) => won(l[i]) && l.indexOf(l[i]) === i ? l[i] : null);
export const shown = () => S.p.shelf ? seven(S.p.shelf) : auto();

const art = (kind, id) => `/assets/trophies/${kind}/${id}.webp?v=1`;
export const turns = id => BY[id].r > 1;
export const still = (id, {big, lazy} = {}) => `<img class="s" ${lazy ? 'data-s' : 'src'}="${art(big ? 'l' : 's', id)}" alt="" data-icon="${esc(BY[id].icon)}" draggable="false" decoding="async">`;
export const pot = id => `<span class="spin">${still(id)}</span>`;

/* ---------------- how far along: only from numbers the server keeps ---------------- */
const progress = new Map();
let asked;
export const far = id => { const q = progress.get(id); return q && !won(id) && q.n > 0 && q.n < q.t ? {...q, k: q.n / q.t} : null; };
const unit = (id, n, t) => {
  const g = BY[id].game;
  if (/_(wins|classicist)/.test(id)) return `${num(n)} of ${num(t)} wins`;
  if (/_(games|played|hands)/.test(id)) return `${num(n)} of ${num(t)} ${g === 'blackjack' ? 'hands' : 'games'}`;
  if (/_streak/.test(id)) return `Best run ${n} of ${t}`;
  if (g === 'mahjong' && /_level/.test(id)) return `Level ${n} of ${t}`;
  return /_score/.test(id) ? `Best ${num(n)} of ${num(t)}` : `${num(n)} of ${num(t)}`;
};
const note = (id, n, t) => { if (BY[id] && t > 1) progress.set(id, {n, t, s: unit(id, n, t)}); };
/* The three big tables only count games and wins, which the page has already. */
export function count() {
  for (const g of S.games?.games || []) for (const [rx, v] of [[/^(ludo|cartopoly|rummy)_wins_(\d+)$/, g.wins], [/^(ludo|cartopoly|rummy)_played_(\d+)$/, g.games_played]]) {
    for (const id of ALL) { const m = rx.exec(id); if (m && m[1] === g.slug) note(id, v, +m[2]); }
  }
}
/* The other games are asked one by one, and only when the owner opens the collection. */
export function measure(call) {
  const open = [...new Set((S.games?.games || []).map(g => g.slug))].filter(s => !['ludo', 'cartopoly', 'rummy', 'cartofia'].includes(s) && ALL.some(id => BY[id].game === s && !won(id)));
  return asked ||= Promise.all(open.map(s => call(`/api/arcade/games/${encodeURIComponent(s)}/stats/me`).then(d => {
    for (const a of d.achievements || []) if (a?.progress) note(a.id, Number(a.progress.current) || 0, Number(a.progress.target) || 0);
  }).catch(() => {})));
}
const nearest = () => ALL.map(id => [id, far(id)]).filter(x => x[1]).sort((a, b) => b[1].k - a[1].k)[0];

/* ---------------- the cellar ---------------- */
/* place: the spot the owner is filling in edit mode, or null. */
export const pick = {place: null};
const spot = (id, cls, [x, y], dark) => `<button type="button" class="tr ${cls} r${BY[id].r}${dark ? ' no' : ''}" data-t="${id}" style="left:${x}%;top:${y}%" aria-label="${esc(BY[id].name)}, ${RN[BY[id].r].toLowerCase()}${dark ? ', not won yet' : ''}. Look closer.">${pot(id)}</button>`;
export const tellOf = id => `<b>${esc(BY[id].name)}</b> ${esc(full(BY[id].desc))}${won(id) && +won(id) ? ` Won ${wonOn(won(id))}.` : ''}`;
const wall = name => `<picture><source media="(max-width:599px)" srcset="/assets/profile/${name}-phone.webp?v=1"><img src="/assets/profile/${name}.webp?v=1" alt=""${name === 'ledge' ? ' loading="lazy"' : ''} decoding="async"></picture>`;
export function shelf() {
  if (!ALL.length) return `<section class="cel" aria-labelledby="bt"><h2 id="bt">Trophies</h2><div class="vault"><div class="dirt">${wall('cellar')}</div></div><p class="tell">${S.trophies === null ? 'The cellar door is stuck. We couldn’t fetch the trophies.' : 'One moment.'}</p>${S.trophies === null ? '<p class="mid"><button type="button" class="fb q" data-act="again">Try again</button></p>' : ''}</section>`;
  const n = wonAll().length, first = FIRST.filter(id => BY[id]), s = n ? shown() : first, low = s.slice(3), lead = s.find(Boolean), here = pick.place !== null && !!S.p.shelf && n > 0;
  const mark = (i, cls, [x, y]) => here && pick.place === i ? `<i class="here ${cls}" style="left:${x}%;top:${y}%"></i>` : '';
  const two = low.some(Boolean) || (here && pick.place > 2), order = [[1, 'left'], [0, 'mid'], [2, 'right']], next = S.mine && n ? nearest() : null;
  return `<section class="cel${two ? ' two' : ''}" aria-labelledby="bt"><h2 id="bt">${n ? 'Best trophies' : S.mine ? 'Your first three' : 'Trophies'}</h2>
  <div class="vault"><div class="dirt">${wall('cellar')}${order.map(([i, c], j) => mark(i, c, ARCH[j]) + (s[i] ? spot(s[i], c, ARCH[j], !n) : '')).join('')}</div></div>
  <ul class="names">${order.map(([i]) => `<li>${s[i] ? `${esc(BY[s[i]].name)}<small>${n ? RN[BY[s[i]].r] : esc(BY[s[i]].gameName)}</small>` : ''}</li>`).join('')}</ul>
  <p class="tell">${!n ? (S.mine ? 'Any of these can be yours tonight. Tap one to see how.' : 'Nothing won yet. These three usually come first.') : lead ? tellOf(lead) : 'Nothing on show right now.'}</p>
  ${two ? `<div class="ledge"><div class="dirt">${wall('ledge')}${[0, 1, 2, 3].map(i => mark(i + 3, 'low', LEDGE[i]) + (low[i] ? spot(low[i], 'low', LEDGE[i]) : '')).join('')}</div></div><ul class="names lo">${[0, 1, 2, 3].map(i => `<li>${low[i] ? `${esc(BY[low[i]].name)}<small>${RN[BY[low[i]].r]}</small>` : ''}</li>`).join('')}</ul>` : ''}
  <div class="sum"><p><strong>${n ? `${n}<span> of ${ALL.length}</span>` : ALL.length}</strong>${next ? `Next: ${esc(BY[next[0]].name)}, ${next[1].s.replace(/^[BL]/, c => c.toLowerCase())}` : n ? `${n === 1 ? 'trophy' : 'trophies'} won` : 'trophies to win'}</p><button type="button" class="fb q" data-act="cab">${n ? 'See them all' : 'See what there is'}</button></div></section>`;
}

/* ---------------- turning: drag it, arrow keys, or let it turn once ---------------- */
const pos = new WeakMap(), run = new Map(), LIVE = [], held = new WeakSet();
function drop(x) {
  const i = LIVE.indexOf(x);
  if (i >= 0) LIVE.splice(i, 1);
  x.r.remove();
  const s = $('.s', x.el);
  if (s) s.style.visibility = '';
  pos.set(x.el, 0);
}
/* Fetches the 20 views of one trophy. Never more than three stay unpacked. */
export function wind(el, id) {
  const have = LIVE.find(x => x.el === el);
  if (have) { LIVE.push(LIVE.splice(LIVE.indexOf(have), 1)[0]); return have.ready; }
  if (!el || !turns(id)) return Promise.resolve(false);
  const x = {el, r: new Image()};
  x.r.className = 'r';
  x.r.alt = '';
  x.r.draggable = false;
  x.r.style.visibility = 'hidden';
  x.r.src = art(el.offsetWidth < 150 ? 'turn-s' : 'turn', id); // the small sheet is enough for the shelf on a phone
  el.append(x.r);
  LIVE.push(x);
  while (LIVE.length > 3) drop(LIVE[0]);
  return x.ready = x.r.decode().then(() => x.r.isConnected && (x.r.dataset.ok = 1, true), () => (drop(x), false));
}
export function prune(gone) { [...LIVE].forEach(x => { if (!x.el.isConnected || gone?.(x.el)) drop(x); }); }
export function show(el, v) {
  const n = ((Math.round(v) % 20) + 20) % 20, r = $('.r', el), s = $('.s', el), ok = r?.dataset.ok;
  pos.set(el, v);
  if (!s) return;
  s.style.visibility = ok && n ? 'hidden' : '';
  if (r) { r.style.visibility = ok && n ? '' : 'hidden'; r.style.transform = `translate(${-(n % 5) * 20}%,${-Math.floor(n / 5) * 25}%)`; }
  el.dispatchEvent(new CustomEvent('face', {detail: n}));
}
export function glide(el, to, ms, ease = t => 1 - (1 - t) ** 3) {
  cancelAnimationFrame(run.get(el));
  if (!moving()) return;
  const from = pos.get(el) || 0, t0 = performance.now();
  const step = t => {
    if (!el.isConnected || !$('.r', el)) return;
    const k = Math.min(1, (t - t0) / ms);
    show(el, from + (to - from) * ease(k));
    if (k < 1) run.set(el, requestAnimationFrame(step));
  };
  run.set(el, requestAnimationFrame(step));
}
const soft = k => k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
export const once = (el, id, ms) => wind(el, id).then(ok => { if (ok && !held.has(el)) glide(el, Math.round((pos.get(el) || 0) / 20) * 20 + 20, ms, soft); });
export const busy = el => held.has(el);
/* b takes the finger, el holds the trophy. The ones without views rock on their base instead. */
export function turn(b, el, id, tap, signal) {
  let x0, v0, last, lt, vel = 0, moved = false, down = false;
  const t = turns(id), on = (e, f) => b.addEventListener(e, f, {signal});
  const rock = d => { el.style.transition = d ? 'none' : ''; el.style.transform = d ? `rotate(${Math.max(-9, Math.min(9, d / 7))}deg)` : ''; };
  on('pointerdown', e => {
    if (e.button) return;
    down = true; moved = false; held.add(el);
    x0 = last = e.clientX; v0 = pos.get(el) || 0; lt = e.timeStamp; vel = 0;
    cancelAnimationFrame(run.get(el));
  });
  on('pointermove', e => {
    if (!down) return;
    const d = e.clientX - x0;
    if (!moved && Math.abs(d) > 5) { moved = true; b.setPointerCapture(e.pointerId); if (t) wind(el, id); }
    if (!moved) return;
    if (!t) { rock(d || .1); return; }
    show(el, v0 + d / (el.offsetWidth / 14));
    vel = .6 * vel + .4 * (e.clientX - last) / Math.max(1, e.timeStamp - lt);
    last = e.clientX; lt = e.timeStamp;
  });
  const up = () => {
    if (down && moved) { if (!t) rock(0); else if (Math.abs(vel) > .08) glide(el, Math.round((pos.get(el) || 0) + Math.max(-40, Math.min(40, vel * 26))), 1500); }
    down = false;
    held.delete(el);
  };
  on('pointerup', up);
  on('pointercancel', up);
  on('click', e => { if (moved && e.detail) { moved = false; e.stopPropagation(); return; } moved = false; tap?.(); });
  on('keydown', e => {
    const d = {ArrowLeft: -1, ArrowRight: 1}[e.key];
    if (!d || !t) return;
    e.preventDefault();
    cancelAnimationFrame(run.get(el));
    wind(el, id).then(() => show(el, Math.round(pos.get(el) || 0) + d));
  });
}
/* Pictures in long lists are only fetched while they are near the screen. */
export function near(box) {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.src = e.target.dataset.s; io.unobserve(e.target); } }), {root: box, rootMargin: '250px 0px'});
  $$('img[data-s]', box).forEach(i => io.observe(i));
  return io;
}

/* The shelf on the page: tap to look closer, and the best one turns by itself while it can be seen. */
export function wire(signal, open) {
  prune();
  const ids = wonAll().length ? shown().filter(Boolean) : FIRST.filter(id => BY[id]), tell = $('.tell', page), words = tell?.innerHTML;
  $$('.tr', page).forEach(b => {
    const id = b.dataset.t, el = $('.spin', b);
    turn(b, el, id, () => open(id, ids, b), signal);
    if (b.matches('.no') || innerWidth < 900) return;
    const say = () => { tell.innerHTML = tellOf(id); }, back = () => { tell.innerHTML = words; };
    b.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; say(); if (moving() && !b.matches('.low')) once(el, id, 2400); }, {signal});
    b.addEventListener('pointerleave', back, {signal});
    b.addEventListener('focus', say, {signal});
    b.addEventListener('blur', back, {signal});
  });
  const v = $('.vault', page), best = ['.mid', '.left', '.right'].map(c => $('.tr' + c + ':not(.no)', page)).find(b => b && turns(b.dataset.t));
  if (!v || !best || navigator.connection?.saveData) return;
  let seen = false;
  const io = new IntersectionObserver(es => { seen = es[0].intersectionRatio > .6; if (!es[0].isIntersecting) prune(e => e.closest('.vault')); }, {threshold: [0, .6]});
  io.observe(v);
  const timer = setInterval(() => { if (moving() && !document.hidden && seen && !$('dialog[open]') && !best.matches(':hover,:active')) once($('.spin', best), best.dataset.t, 4200); }, 6800);
  signal.addEventListener('abort', () => { io.disconnect(); clearInterval(timer); });
}

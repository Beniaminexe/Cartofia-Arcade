/*
  The profile page, /u/<name>: a house with your picture in its round door.

  Order for a visitor: picture and name, what they are playing, best trophies, then the rest.
  Every part draws itself from S (see core.js) and says so plainly when its call failed.
  Windows and edit mode are fetched the first time they are needed.
*/
import {$, $$, S, root, page, esc, num, plural, moving, call, at, IC, G, known, gameOf, gameName, gameImg, pic, hue, skyArt, face, door, media, when, dayName, month, ago, partOf, hours, level, say, SKY} from '/assets/profile/core.js?v=8';
import * as T from '/assets/profile/trophies.js?v=8';

const windows = () => import('/assets/profile/windows.js?v=8');
const editor = () => import('/assets/profile/edit.js?v=8');
const slug = (() => { try { return decodeURIComponent(location.pathname.split('/')[2] || '').toLowerCase(); } catch { return ''; } })();
const reach = f => f().catch(() => say('That part of the page didn’t load. Check your connection and try again.'));

/* ---------------- what the owner chose ---------------- */
const SCORES = ['mahjong', 'zuma', 'snake', 'bomber-raid', 'maze-chase', 'brick-blitz', 'pip-dash', 'spud-siege', 'spudlands'];
export const played = () => (S.games?.games || []).filter(g => g.games_played > 0 || g.total_playtime_seconds >= 60);
export const best = k => { // the number worth showing for one game: a score, a level or wins
  const g = played().find(g => g.slug === k);
  if (!g) return null;
  if (g.best_score > 0 && SCORES.includes(k)) return {n: g.best_score, w: k === 'mahjong' ? 'is the level reached in' : 'points in one game of'};
  return g.wins > 0 ? {n: g.wins, w: g.wins === 1 ? 'win at' : 'wins at'} : null;
};
export function chosen(d) {
  const p = d.profile, of = t => { const c = (Array.isArray(d.showcases) ? d.showcases : []).find(s => s?.showcase_type === t); return c?.config && typeof c.config === 'object' ? {...c.config, slot: c.slot} : {}; };
  const tr = of('achievements'), fav = of('favorite_games'), rec = of('arcade_records'), banner = media(p.banner_url);
  const games = (Array.isArray(fav.games) ? fav.games : []).filter((k, i, l) => known(k) && l.indexOf(k) === i).slice(0, 3);
  return {
    name: String(p.display_name || p.username_slug || ''), tag: String(p.tagline || ''), bio: String(p.bio || ''), avatar: media(p.avatar_url), banner,
    theme: String(p.theme || 'nightmarket'), visibility: p.visibility === 'private' ? 'private' : 'public',
    sky: Object.hasOwn(SKY, tr.sky) && (tr.sky !== 'photo' || banner) ? tr.sky : banner ? 'photo' : 'night',
    shelf: Array.isArray(tr.shelf) ? Array.from({length: T.PLACES}, (_, i) => typeof tr.shelf[i] === 'string' ? tr.shelf[i] : null) : null,
    favOn: fav.on === true, fav: games, recOn: rec.on === true, rec: known(rec.game) ? rec.game : '', recFirst: rec.slot < fav.slot,
  };
}

/* ---------------- 1. the house and the name ---------------- */
const size = n => n.length <= 6 ? 47 : n.length <= 10 ? 40 : n.length <= 16 ? 30 : n.length <= 28 ? 24 : 20;
const house = lit => `<picture><source media="(max-width:599px)" srcset="/assets/profile/place${lit ? '' : '-off'}-phone.webp?v=1"><img${lit ? ' class="lit"' : ''} src="/assets/profile/place${lit ? '' : '-off'}.webp?v=1" alt="" decoding="async"></picture>`;
const PANES = [[25.868, 64.678], [46.354, 64.678], [43.75, 37.242], [27.951, 60.936]];
const scene = (lit, inside, words, sky) => `<div class="scene" data-w><div class="skyb">${sky}</div><div class="place">${house(false)}${lit ? house(true) + [0, 1, 2].map(i => `<i class="smoke" style="--i:${i}"></i>`).join('') + PANES.map(([x, y], i) => `<i class="pane" style="left:${x}%;top:${y}%;animation-delay:-${i * 1.3}s"></i>`).join('') : ''}<div class="door" id="pf-door"${words ? ` role="img" aria-label="${esc(words)}"` : ' aria-hidden="true"'}>${inside}</div></div></div>`;
const doorWords = () => `${S.p.name}’s picture, in the front door. The lights are ${S.online ? 'on' : 'off'}.`;
function acts() {
  const more = `<button type="button" class="fb q ic" data-act="menu" aria-expanded="false" aria-label="More">${IC.more}</button>`;
  if (S.mine) return `<button type="button" class="fb a" data-act="edit">${IC.pen}Edit</button>${more}`;
  if (S.me === false) return `<a class="fb a" href="/api/auth/start?next=${encodeURIComponent('/u/' + at(S.slug))}">${IC.add}Add friend</a>${more}`;
  const name = esc(S.p.name);
  return ({
    friends: `<button type="button" class="fb q" data-act="unfriend" aria-label="You are friends with ${name}. Remove?">${IC.tick}Friends</button>`,
    out: `<button type="button" class="fb q" data-act="cancel" aria-label="Request sent to ${name}. Cancel it?">${IC.tick}Asked</button>`,
    in: `<button type="button" class="fb a" data-act="accept" aria-label="Accept ${name} as a friend">${IC.tick}Accept</button>`,
    none: `<button type="button" class="fb a" data-act="add">${IC.add}Add friend</button>`,
  })[S.rel] + more || more;
}
const who = () => `<div class="who"><h1 tabindex="-1" style="--fs:${size(S.p.name)}px">${esc(S.p.name || ' ')}</h1><p class="at">${S.online ? 'At home' : 'Away'}. @${esc(S.slug)}, level ${level().level}</p><div class="acts">${acts()}</div>${S.p.tag.trim() ? `<p class="tag">${esc(S.p.tag)}</p>` : ''}${S.mine && S.p.visibility === 'private' ? `<p class="only">${IC.lock}Only you can see this page.</p>` : ''}</div>`;

/* ---------------- 2. playing now ---------------- */
function now() {
  const g = S.playing, last = played().filter(g => when(g.last_played)).sort((a, b) => when(b.last_played) - when(a.last_played))[0];
  const box = (img, h, t, b, away) => `<section class="now${away ? ' away' : ''}" aria-label="Playing now"><div class="bd"><div class="pic">${img}</div><div><h2>${h}</h2><p>${t}</p></div>${b || '<i></i>'}</div></section>`;
  const go = (href, text, words) => `<a class="fb a" href="${href}"${words ? ` aria-label="${esc(words)}"` : ''}>${text}</a>`;
  if (S.online && !S.mine && g && known(g.game)) return box(gameImg(g.game, 0, 0), 'Playing ' + G[g.game], g.join ? 'There is a free seat for you.' : 'Right now, in the arcade.', g.join ? go(`/arcade/${g.game}/?join=${at(g.join)}`, 'Join', `Join ${S.p.name} in ${G[g.game]}`) : '');
  if (S.games === null) return S.online ? '' : box(`<span class="q">${IC.star}</span>`, 'Not in right now', 'The lights are out.', '', 1);
  if (!last) return box(gameImg('ludo', 0, 0), S.mine ? 'Just moved in' : S.online ? 'In right now' : 'Not in right now', S.mine ? 'Your first game goes here.' : 'No games yet.', S.mine ? go('/arcade/', 'Play', 'Play your first game') : '', 1);
  const t = `Last played ${esc(gameName(last.slug))}, ${ago(when(last.last_played))}.`;
  return box(gameImg(last.slug, 0, 0), S.mine ? 'Another go?' : S.online ? 'In right now' : 'Not in right now', t, S.mine && known(last.slug) ? go(`/arcade/${last.slug}/`, 'Play', `Play ${gameName(last.slug)} again`) : '', !S.online);
}

/* ---------------- games ---------------- */
const LINE = g => SCORES.includes(g.slug) && g.best_score > 0 ? (g.slug === 'mahjong' ? `Level ${num(g.best_score)} reached` : `Best ${num(g.best_score)}`) + (g.wins && g.slug === 'bomber-raid' ? `, won ${num(g.wins)} of ${num(g.games_played)}` : '')
  : g.wins && g.games_played ? `Won ${num(g.wins)} of ${num(g.games_played)}` : g.games_played ? plural(g.games_played, g.slug === 'cartofia' ? 'visit' : 'game') : 'Had a look around';
let all = false;
function games() {
  const l = played();
  if (S.games === null) return '<section class="games" aria-labelledby="gt"><div class="in"><div class="lft"><h2 class="big" id="gt">Games</h2><p class="empty">We couldn’t fetch the numbers this time.</p></div></div></section>';
  if (!l.length) {
    const easy = [['ludo', 'Two to four players, ten minutes. Your first win earns Crowned.'], ['pip-dash', 'Run, jump, dodge the rake. One run earns Off the Vine.'], ['rummy', 'Tiles and patience, with friends. One game earns Tater Tot.']];
    return `<section class="games" aria-labelledby="gt"><div class="in one"><h2 class="big" id="gt">${S.mine ? 'Three easy ways to begin' : 'Good first games together'}</h2><div class="first"><ol>${easy.map(([k, t]) => `<li><a href="/arcade/${k}/">${gameImg(k)}<span><b>${G[k]}</b>${t}</span></a></li>`).join('')}</ol><a class="txt" href="/arcade/">See all fifteen games</a></div></div></section>`;
  }
  const tot = l.reduce((s, g) => s + g.games_played, 0), sec = l.reduce((s, g) => s + g.total_playtime_seconds, 0), x = level(), top = l[0];
  const time = sec >= 3600 ? plural(Math.round(sec / 3600), 'hour') : sec >= 60 ? plural(Math.round(sec / 60), 'minute') : '';
  const words = (tot ? plural(tot, 'game') + (time ? ' in ' + time : '') : time + ' in the arcade') + `. ${l.length > 1 ? `${gameName(top.slug)} comes first` : `All of it ${gameName(top.slug)}`}`;
  return `<section class="games" aria-labelledby="gt"><div class="in"><div class="lft"><h2 class="big" id="gt">${esc(words)}</h2><p class="xp">${num(x.left)} XP to level ${x.level + 1}<i style="--p:${Math.round(x.part * 100)}%"></i></p>${known(top.slug) ? `<span class="favp">${gameImg(top.slug)}</span>` : ''}</div>
  <div><ul class="led wait">${(all ? l : l.slice(0, 6)).map((g, i) => { const k = known(g.slug), t = `${gameImg(g.slug, 1)}<span><b>${esc(k ? G[g.slug] : g.display_name || gameName(g.slug))}</b>${LINE(g)}</span><em>${hours(g.total_playtime_seconds)}</em><i class="bar" style="--w:${Math.max(3, g.total_playtime_seconds / Math.max(1, top.total_playtime_seconds) * 100)}%;--i:${i}"></i>`; return `<li>${k ? `<a href="/arcade/${g.slug}/">${t}</a>` : `<div>${t}</div>`}</li>`; }).join('')}</ul>
  ${l.length > 6 && !all ? `<button type="button" class="txt" data-act="allg">Show ${plural(l.length - 6, 'more game', 'more games')}</button>` : ''}</div></div></section>`;
}

/* ---------------- on the wall: only what the owner hung there ---------------- */
function wall() {
  const p = S.p, f = p.favOn ? p.fav : [], r = p.recOn && p.rec ? best(p.rec) : null;
  if (!f.length && !r) return '';
  return `<section class="wall${p.recFirst ? ' flip' : ''}${r ? '' : ' nor'}${f.length ? '' : ' nof'}" aria-labelledby="wt"><div class="in"><h2 class="big" id="wt">On the wall</h2><div class="walls">${f.length ? `<div class="hang n${f.length}" data-hang>${f.map(k => `<a class="fr" href="/arcade/${k}/"><span class="p">${gameImg(k)}<b>${G[k]}</b></span></a>`).join('')}</div>` : ''}${r ? `<div class="rec"><div class="bd" style="--n:${num(r.n).length}"><p class="cap">${S.mine ? 'Your' : esc(p.name) + '’s'} proudest number</p><strong>${num(r.n)}</strong><p>${r.w} ${G[p.rec]}</p></div></div>` : ''}</div></div></section>`;
}

/* ---------------- lately ---------------- */
const nth = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const files = () => S.me?.files || S.mine;
/* One row for one thing. Games of the same kind right after each other become one row. */
function rows() {
  const out = [];
  for (const a of S.activity || []) {
    const d = when(a.created_at), m = a.metadata && typeof a.metadata === 'object' ? a.metadata : {};
    if (!d) continue;
    const push = r => out.push({d, ...r}), day = d.toDateString();
    if (a.event_type === 'played_game') {
      const k = gameOf(m.game), res = String(m.result || '').toLowerCase(), last = out[out.length - 1];
      if (!known(k) || (!res && !(Number(m.duration_seconds) >= 60))) continue;
      const g = {g: k, n: 1, w: ['win', 'won', 'victory', 'blackjack'].includes(res) ? 1 : 0, s: Number(m.score) || 0, place: Number(m.placement) || 0, r: res ? 1 : 0};
      if (last?.g === k && last.d.toDateString() === day) { last.n++; last.w += g.w; last.r += g.r; last.s = Math.max(last.s, g.s); } else push(g);
    } else if (a.event_type === 'unlocked_achievement') {
      const id = typeof m.achievement_id === 'string' && T.BY[m.achievement_id] ? m.achievement_id : null;
      push({i: id ? T.pot(id) : IC.star, t: 'Earned ' + String(m.achievement || (id && T.BY[id].name) || 'a trophy'), s: id ? T.BY[id].desc.replace(/\.$/, '') : ''});
    } else if (a.event_type === 'created_thread') { if (m.title) push({i: IC.forum, t: `Started a thread, “${String(m.title)}”`, s: 'In the forum', href: thread(m.thread_id)}); }
    else if (a.event_type === 'replied_thread') { const last = out[out.length - 1]; if (last?.a && last.d.toDateString() === day) { last.a++; last.t = `Wrote ${last.a} answers in the forum`; last.href = ''; } else push({i: IC.forum, t: 'Wrote an answer in the forum', s: '', a: 1, href: thread(m.thread_id)}); }
    else if (a.event_type === 'uploaded_file') { if (files()) push({i: IC.box, t: 'Shared a file', s: ''}); }
    else if (a.event_type === 'reached_level' && Number(m.level) > 0) push({i: IC.star, t: 'Reached level ' + Number(m.level), s: ''});
  }
  return out;
}
const thread = id => Number.isInteger(id) && id > 0 ? '/forum/thread/?id=' + id : '';
function row(x) {
  let {i, t, s} = x;
  if (x.g) {
    const n = G[x.g], one = x.n === 1, sc = SCORES.includes(x.g) ? x.s : 0;
    i = gameImg(x.g, 1);
    t = x.g === 'cartofia' ? 'Went for a run in Cartofia' : one && x.g === 'mahjong' && x.w && sc ? `Cleared Mahjong level ${num(sc)}` : one && sc ? `Scored ${num(sc)} in ${n}` : one && x.w ? `Won a game of ${n}` : one && x.place > 1 ? `Came ${nth(x.place)} in a game of ${n}` : one ? `Played ${n}` : `Played ${num(x.n)} games of ${n}`;
    s = one ? '' : x.g === 'mahjong' && sc ? `Up to level ${num(sc)}` : sc ? `Best ${num(sc)}` : x.r ? (x.w ? `Won ${num(x.w)}` : '') : '';
  }
  const time = dayName(x.d) === 'Today' ? ago(x.d) : partOf(x.d);
  s = [s, time === s ? '' : time].filter(Boolean).join(', ').replace(/^./, c => c.toUpperCase());
  return `<li><span class="i">${i}</span><span>${x.href ? `<a href="${x.href}">${esc(t)}</a>` : esc(t)}<small>${esc(s)}</small></span></li>`;
}
let open = false;
function lately() {
  const l = rows(), some = open ? l : l.slice(0, 6), groups = [];
  if (S.activity === null) return '<section class="late" aria-labelledby="lt"><h2 class="big" id="lt">Lately</h2><p class="empty">We couldn’t fetch this part.</p></section>';
  if (!l.length && !S.more) return '';
  for (const x of some) { const d = dayName(x.d); if (groups[groups.length - 1]?.[0] !== d) groups.push([d, []]); groups[groups.length - 1][1].push(x); }
  return `<section class="late" aria-labelledby="lt"><h2 class="big" id="lt">Lately</h2>${groups.map(([d, r]) => `<div class="day"><h3 tabindex="-1">${d}</h3><ul>${r.map(row).join('')}</ul></div>`).join('') || '<p class="empty">Nothing in the last few days.</p>'}${l.length > some.length || S.more ? '<button type="button" class="txt" data-act="older">Show older</button>' : ''}</section>`;
}

/* ---------------- about ---------------- */
/* Web addresses in someone's own words become links; everything else stays text. */
function words(text) {
  let out = '', from = 0;
  for (const m of text.matchAll(/\bhttps?:\/\/[^\s<>"'`]+/gi)) {
    const url = m[0].replace(/[.,;:!?)\]}…]+$/, '');
    let ok;
    try { ok = new URL(url); } catch { continue; }
    if (!/^https?:$/.test(ok.protocol) || ok.username || ok.password) continue;
    out += esc(text.slice(from, m.index)) + `<a href="${esc(ok.href)}" target="_blank" rel="noopener nofollow ugc">${esc(url)}</a>`;
    from = m.index + url.length;
  }
  return out + esc(text.slice(from));
}
function about() {
  const p = S.p, bio = p.bio.trim(), d = when(S.profile.created_at), up = Number(S.stats.uploads) || 0;
  const groups = (S.groups || []).map(g => ({member: 'Member', arcade_player: 'Player', ...(files() ? {archive_upload: 'Uploader'} : {})})[g]).filter(Boolean);
  return `<section class="about" aria-labelledby="ab"><h2 class="big" id="ab">About ${S.mine && !bio ? 'you' : esc(p.name)}</h2>${bio ? `<p class="b">${words(bio)}</p>` : `<p class="empty">${S.mine ? 'Say hello in a line or two. The Edit button at the top has room for it.' : 'Nothing written yet.'}</p>`}<dl>${d ? `<div><dt>Joined</dt><dd>${dayName(d) === 'Today' ? 'Today' : month(d)}</dd></div>` : ''}${groups.length ? `<div><dt>Groups</dt><dd>${esc(groups.join(', ').replace(/, (.)/g, (_, c) => ', ' + c.toLowerCase()))}</dd></div>` : ''}${up && files() ? `<div><dt>Shared</dt><dd>${plural(up, 'file')}</dd></div>` : ''}</dl></section>`;
}

/* ---------------- friends: a street of front doors ---------------- */
function friends() {
  const f = S.friends, waiting = S.mine ? S.asks.length : 0;
  if (f === null) return '<section class="fr0" id="friends"><h2 class="big">Friends</h2><p class="empty">We couldn’t fetch the neighbours this time.</p><button type="button" class="fb q" data-act="friends">Try again</button></section>';
  if (!f.length) return `<section class="fr0" id="friends"><h2 class="big">Friends</h2><p class="empty">${S.count ? plural(S.count, 'friend') + ' next door, and they keep their pages private.' : S.mine ? 'Nobody next door yet. Find someone you know, or send them your link.' : 'No neighbours yet. You could be the first.'}</p>${S.mine ? `<button type="button" class="fb q" data-act="friends">${waiting ? plural(waiting, 'friend request') : 'Add friends'}</button>` : ''}</section>`;
  const l = [...f].sort((a, b) => b.is_online - a.is_online).slice(0, 14);
  return `<section class="fri" id="friends" aria-labelledby="ft"><div class="in head"><h2 class="big" id="ft">${f.length === 1 ? 'One friend' : num(f.length) + ' friends'} next door</h2>${S.mine ? `<button type="button" class="fb a s" data-act="friends">${waiting ? plural(waiting, 'request') : IC.add + 'Add friends'}</button>` : '<button type="button" class="txt" data-act="friends">See all</button>'}</div><div class="street">${[['l', 'Earlier friends', '‹'], ['r', 'More friends', '›']].map(([d, say, c]) => `<button type="button" class="ar ${d}" data-act="fr${d}" aria-label="${say}" hidden>${c}</button>`).join('')}<div class="row">${l.map(u => { const me = u.username === S.me?.slug; return `<a class="hs${u.is_online ? ' on' : ''}" href="/u/${at(u.username)}"><span class="im"><img src="/assets/profile/house-off.webp?v=1" alt="" loading="lazy" width="480" height="291">${u.is_online ? '<img class="lit" src="/assets/profile/house.webp?v=1" alt="" loading="lazy" width="480" height="291">' : ''}${door(u)}</span><b>${me ? 'You' : esc(u.display_name || u.username)}</b><small>${u.is_online ? 'At home' : 'Away'}</small></a>`; }).join('')}</div></div></section>`;
}

/* ---------------- putting it on the page ---------------- */
let life;
const box = (name, html) => { const b = $(`[data-part="${name}"]`, page); if (b) b.innerHTML = html; };
const PART = {who, now, cel: T.shelf, games, wall, late: lately, about, friends};
/* A long name takes the whole line. Then the buttons go under the words, not between them. */
function fit() {
  const w = $('.who', page), h = w && $('h1', w), a = w && $('.acts', w);
  if (!a) return;
  w.classList.remove('long');
  if (a.offsetTop >= h.offsetTop + h.offsetHeight - 4) w.classList.add('long');
}
addEventListener('resize', fit);
document.fonts?.ready.then(fit);
function wire() {
  fit();
  life?.abort();
  life = new AbortController();
  const {signal} = life;
  const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('off', !e.isIntersecting)), {rootMargin: '40px'});
  $$('[data-w]', page).forEach(e => io.observe(e));
  const seen = new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    seen.unobserve(e.target);
    if (e.target.matches('.led')) e.target.classList.remove('wait'); else $$('.fr', e.target).forEach((f, i) => setTimeout(() => sway(f), i * 160));
  }), {threshold: .2});
  $$('.led.wait, [data-hang]', page).forEach(e => seen.observe(e));
  $$('.fr', page).forEach(f => f.addEventListener('pointerenter', () => sway(f), {signal}));
  T.wire(signal, (id, ids, from) => reach(async () => (await windows()).look(id, ids, from)));
  signal.addEventListener('abort', () => { io.disconnect(); seen.disconnect(); });
}
function sway(f) { if (!moving()) return; f.classList.remove('sw'); void f.offsetWidth; f.classList.add('sw'); }
function tint() { const h = hue(S.p.theme); root.style.setProperty('--a1', h[1]); root.style.setProperty('--a2', h[2]); }
// A mouse cannot swipe the street, so it gets an arrow on each side that has more houses.
function arrows() {
  const row = $('#friends .row', page);
  if (!row || row.dataset.ar) return;
  row.dataset.ar = 1;
  const set = () => { const end = row.scrollWidth - row.clientWidth, [l, r] = row.parentNode.querySelectorAll('.ar'); l.hidden = row.scrollLeft < 4; r.hidden = row.scrollLeft > end - 4; };
  row.addEventListener('scroll', set, {passive: true});
  new ResizeObserver(set).observe(row);
}
const slide = (b, way) => { const row = b.parentNode.querySelector('.row'); row.scrollBy({left: way * row.clientWidth * .7, behavior: moving() ? 'smooth' : 'auto'}); };
export function patch(...parts) {
  tint();
  for (const p of parts) {
    if (p === 'door') { const d = $('#pf-door'); d.innerHTML = face(S.p.avatar, S.p.name); d.setAttribute('aria-label', doorWords()); }
    else if (p === 'sky') $('.skyb', page).innerHTML = skyArt(S.p.sky, S.p.banner);
    else if (p !== 'hue') box(p, PART[p]());
  }
  wire();
  arrows();
}
const parts = () => Object.fromEntries(Object.keys(PART).map(p => [p, PART[p]()]));
const top = () => scene(S.online, face(S.p.avatar, S.p.name), doorWords(), skyArt(S.p.sky, S.p.banner));
function whole(top, part, go) {
  const b = p => `<div data-part="${p}">${part[p]}</div>`;
  return `<section class="top${S.online ? ' home' : ''}${go ? ' go' : ''}" aria-label="Profile">${top}<div class="in hd">${b('who')}${b('now')}</div></section>
  <div class="under">${b('cel')}<div class="deep"></div></div>${b('games')}${b('wall')}
  ${played().length ? `${b('friends')}<div class="in pair">${b('late')}${b('about')}</div>` : `<div class="in duo">${b('friends')}${b('about')}${b('late')}</div>`}`;
}
export function draw(arrive) {
  document.title = `${S.p.name} | Cartofia`;
  tint();
  const old = arrive && window.pfSnap?.was, t = top(), part = parts();
  window.pfSnap = null;
  // The page as you last saw it is already up (see u/index.html): change only what is different now.
  if (old?.top === t && old.quiet === !played().length) { for (const p of Object.keys(part)) if (part[p] !== old.part[p]) box(p, part[p]); }
  else page.innerHTML = whole(t, part, arrive && S.online && !old && !page.dataset.mine);
  page.removeAttribute('aria-busy');
  wire();
  arrows();
}
/* Keep the page as it looks now, for this tab only, so that it is there at once next time. Signing out throws it away (site.js). */
function keep() {
  if (!S.p || S.me === null || S.p.visibility === 'private' || $('dialog.ed[open]')) return; // only what everyone may see is kept
  if (S.me && (window.cartofiaSite.ownPage?.() || '').toLowerCase() !== S.me.slug) return; // signed out a moment ago
  const key = 'cartofia:page:' + (S.me ? S.me.slug : '') + ':' + S.slug.toLowerCase(), h = hue(S.p.theme), was = {top: top(), part: parts(), quiet: !played().length}, html = whole(was.top, was.part);
  if (html.includes('blob:')) return;
  try {
    const mine = Object.keys(sessionStorage).filter(k => k.startsWith('cartofia:page:') && k !== key);
    if (mine.length > 5) mine.forEach(k => sessionStorage.removeItem(k));
    sessionStorage.setItem(key, JSON.stringify({v: 1, title: document.title, a1: h[1], a2: h[2], html, was}));
  } catch { /* full or blocked: the page is fetched as usual */ }
}
addEventListener('pagehide', keep);

/* ---------------- no page to show ---------------- */
function closed(title, text, buttons, sign) {
  document.title = title + ' | Cartofia';
  page.innerHTML = `<section class="top shut">${scene(false, `<span class="sign" aria-hidden="true">${sign}</span>`, '', skyArt('night'))}<div class="in hd"><div class="gone"><h1 tabindex="-1">${esc(title)}</h1><p>${esc(text)}</p><div class="go2">${buttons}</div></div></div></section><div class="under"><div class="deep"></div></div>`;
  page.removeAttribute('aria-busy');
}
const link = (href, text, cls = 'q') => `<a class="fb ${cls}" href="${href}">${text}</a>`;
const nobody = () => forget() || closed('Nobody lives here', 'There is no page with this name, or its owner keeps it private.', link('/arcade/', 'Open the arcade', 'a') + (S.me ? link('/account/profile/', 'Your own page') : link('/', 'Back home')), '?');
const forget = () => { try { Object.keys(sessionStorage).filter(k => k.startsWith('cartofia:page:') && k.endsWith(':' + slug)).forEach(k => sessionStorage.removeItem(k)); } catch { /* nothing kept */ } };
const down = () => closed('The lights are out', 'We can’t reach the server right now. It may be asleep, or your connection dropped.', '<button type="button" class="fb a" data-act="retry">Try again</button>' + link('/', 'Back home'), 'zz');

/* ---------------- fetching ---------------- */
async function session() {
  const me = await Promise.race([window.cartofiaSite.identity, new Promise(ok => setTimeout(ok, 6000, null))]).catch(() => null);
  return me ? me.authenticated && me.user ? {slug: String(me.user.username_slug || '').toLowerCase(), files: me.user.can_view_archive === true} : false : null;
}
const people = l => (Array.isArray(l) ? l : []).filter(u => u && typeof u.username === 'string' && u.username);
export async function neighbours() { // the viewer's own friends: whose friend they are, and who is asking
  if (!S.me) return;
  const ask = () => call('/api/profile/me/friends'), d = await ask().catch(e => e.lost ? ask() : null).catch(() => null); // a phone loses an answer now and then
  if (!d && S.own) return; // what we already know is better than nothing
  S.own = d && {friends: people(d.friends), asks: people(d.incoming_requests), asked: people(d.outgoing_requests)};
  const has = l => S.own[l].some(u => u.username.toLowerCase() === S.slug);
  S.rel = !S.own ? null : has('friends') ? 'friends' : has('asks') ? 'in' : has('asked') ? 'out' : 'none';
  S.asks = S.own?.asks || [];
  if (S.mine) { S.friends = S.own ? S.own.friends : null; S.count = S.friends?.length || 0; }
}
async function street() {
  if (S.mine) return neighbours();
  const d = await call(`/api/profile/${at(S.slug)}/friends`).catch(() => null);
  if (!d && S.friends) return;
  S.friends = d ? people(d.friends) : null;
  S.count = Math.max(Number(d?.count) || 0, S.friends?.length || 0);
}
async function load() {
  S.slug = slug;
  S.asks = [];
  S.me = await session();
  if (S.me && !S.me.slug) S.me.slug = await call('/api/profile/me').then(d => String(d.profile.username_slug).toLowerCase()).catch(() => ''); // a brand new member
  if (!slug) { if (S.me?.slug) location.replace('/u/' + at(S.me.slug)); else nobody(); return; }
  S.mine = !!S.me && S.me.slug === slug;
  const base = '/api/profile/' + (S.mine ? 'me' : at(slug)), none = () => null;
  let main;
  try { main = await call(base); } catch (e) {
    if (e.status === 404 || e.status === 403 || e.status === 400) return nobody();
    return down();
  }
  if (!main.profile?.username_slug) return down();
  S.profile = main.profile;
  S.slug = main.profile.username_slug;
  S.stats = main.stats || {};
  S.groups = Array.isArray(main.groups) ? main.groups : [];
  S.online = main.is_online === true;
  S.playing = main.playing && typeof main.playing === 'object' ? {game: gameOf(main.playing.game), join: /^[A-Z0-9]{4,8}$/.test(main.playing.join) ? main.playing.join : ''} : null;
  const [tr, games, act] = await Promise.all([
    call(base + '/achievements').catch(none), call('/api/arcade/stats/' + (S.mine ? 'me' : at(S.slug))).catch(none),
    /* A private page has no public list, not even for its owner: then the last ten that came with /me. */
    S.mine && main.profile.visibility === 'private' ? {activity: main.activity} : call(`/api/profile/${at(S.slug)}/activity?limit=20`).catch(none),
    street(), S.mine ? null : neighbours(),
  ]);
  S.trophies = tr ? 1 : null;
  T.take(tr?.achievements);
  S.games = games && Array.isArray(games.games) ? {games: games.games.filter(g => g && typeof g === 'object').map(g => ({...g, slug: gameOf(g.slug || g.game), wins: Number(g.wins) || 0, best_score: Number(g.best_score) || 0, games_played: Number(g.games_played) || 0, total_playtime_seconds: Number(g.total_playtime_seconds) || 0}))} : null;
  if (S.mine) T.count();
  S.activity = act && Array.isArray(act.activity) ? act.activity : null;
  S.more = act?.has_more === true;
  S.showcases = main.showcases;
  S.p = chosen(main);
  draw(true);
  keep();
  hash();
  const tap = window.pfTap, b = tap && Object.hasOwn(ACT, tap) && $(`[data-act="${tap}"]`, page); // tapped on the kept page, before this file arrived
  if (b) ACT[tap](b);
}
function hash() {
  const h = location.hash;
  if (h === '#edit' && S.mine) ACT.edit();
  else if (h === '#friends') { if (S.mine) ACT.friends(); else $('#friends')?.scrollIntoView({block: 'start'}); }
  else if (h === '#trophies') ACT.cab();
}
addEventListener('hashchange', () => { if (S.p) hash(); });

/* ---------------- clicks ---------------- */
async function friend(how, done, b) {
  if (b) b.disabled = true;
  try {
    const url = '/api/profile/me/friends/' + at(S.slug);
    await (how === 'add' ? call(url, {method: 'POST'}) : how === 'remove' ? call(url, {method: 'DELETE'}) : call(url, {method: 'PATCH', body: {action: how}}));
    say(done);
  } catch (e) { say(e.message); }
  await Promise.all([neighbours(), street()]);
  window.dispatchEvent(new Event('cartofia:notifications-refresh'));
  patch('who', 'friends', 'now');
  $('.acts .fb', page)?.focus({preventScroll: true});
}
function menu(b) {
  const m = $('.menu', page);
  if (m) return unmenu();
  b.setAttribute('aria-expanded', 'true');
  b.insertAdjacentHTML('afterend', `<div class="menu"><button type="button" data-act="link">Copy link</button>${S.mine ? '<a href="/account/">Account settings</a>' : ''}${S.rel === 'in' ? '<button type="button" data-act="decline">Decline the request</button>' : ''}${S.mine ? '' : `<a href="/account/${S.me ? '?report=' + at(S.slug) + '#safety' : '#login'}">${S.me ? 'Report ' + esc(S.p.name) : 'Sign in to report'}</a>`}</div>`);
  $('.menu button', page).focus({preventScroll: true});
}
function unmenu(focus) {
  const m = $('.menu', page);
  if (!m) return;
  const b = m.previousElementSibling;
  m.remove();
  b.setAttribute('aria-expanded', 'false');
  if (focus) b.focus();
}
const ACT = {
  frl: b => slide(b, -1), frr: b => slide(b, 1),
  menu, edit: () => reach(async () => (await editor()).edit()),
  cab: () => reach(async () => (await windows()).cab()), friends: () => reach(async () => (await windows()).people()),
  retry: () => location.reload(),
  async again(b) {
    b.disabled = true;
    const d = await call(S.mine ? '/api/profile/me/achievements' : `/api/profile/${at(S.slug)}/achievements`).catch(() => null);
    if (d) { S.trophies = 1; T.take(d.achievements); if (S.mine) T.count(); patch('cel', 'late'); } else { b.disabled = false; say('Still stuck. Try again in a minute.'); }
  },
  async link() {
    unmenu(true);
    const url = `${location.origin}/u/${at(S.slug)}`;
    try { await navigator.clipboard.writeText(url); say('Link copied'); } catch { say(url); }
  },
  add: b => friend('add', S.p.name + ' will see your request', b), cancel: b => friend('cancel', 'Request taken back', b), accept: b => friend('accept', `You and ${S.p.name} are friends now`, b),
  decline: () => { unmenu(); friend('decline', 'Request declined'); },
  unfriend: () => reach(async () => (await windows()).ask(`Remove ${S.p.name} from your friends?`, 'They will not be told.', 'Remove', () => friend('remove', 'Friend removed'))),
  allg() { all = true; box('games', games()); $('.led', page).classList.remove('wait'); $$('.led li > *', page)[6]?.focus({preventScroll: true}); },
  async older(b) {
    const before = rows().length, last = S.activity[S.activity.length - 1];
    b.disabled = true;
    /* Pages can hold only things that are not shown, so look a little further before giving up. */
    if (open || before <= 6) for (let i = 0, from = last?.id; i < 4 && S.more && from && rows().length <= before; i++) {
      const d = await call(`/api/profile/${at(S.slug)}/activity?limit=30&before=${from}`).catch(() => null);
      if (!d) { b.disabled = false; return say('We couldn’t fetch more. Try again in a minute.'); }
      S.activity.push(...(d.activity || []));
      S.more = d.has_more === true;
      from = d.activity?.at(-1)?.id;
    }
    const had = $$('.day li', page).length;
    open = true;
    box('late', lately());
    const next = $$('.day li', page)[had];
    if (next) { next.tabIndex = -1; next.focus({preventScroll: true}); } else say('That is everything.');
  },
};
root.addEventListener('click', e => {
  if (!e.target.closest('.menu, [data-act="menu"]')) unmenu();
  const b = e.target.closest('[data-act]');
  if (!b || b.closest('dialog') || !Object.hasOwn(ACT, b.dataset.act)) return;
  if (S.p || b.dataset.act === 'retry') ACT[b.dataset.act](b);
});
root.addEventListener('keydown', e => { if (e.key === 'Escape') unmenu(true); });
/* The bell can answer a request while this page is open. */
addEventListener('cartofia:friends-changed', async () => { if (!S.p) return; await Promise.all([neighbours(), street()]); if (!$('dialog.ed[open]')) patch('who', 'friends'); });

/* The windows and edit mode use these; they come to them through S so nobody loads this file twice. */
Object.assign(S, {patch, draw, played, best, chosen, neighbours, street});
load().catch(e => { console.error(e); down(); });

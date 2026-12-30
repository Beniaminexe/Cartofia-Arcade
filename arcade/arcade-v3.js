// The arcade wall: search, "Pick for me", who is playing, your last games and the top players.
import {player, play, moving, json, el, ago, every} from '/assets/cards.js?v=2';

const $ = (selector, from = document) => from.querySelector(selector);
const wall = $('.wall'), all = [...wall.children];
const tiles = new Map(all.filter(node => node.dataset.id).map(tile => [tile.dataset.id, tile]));
const name = tile => tile.querySelector('b').firstChild.textContent;
const input = $('.finder input'), dice = $('.pk'), found = $('[data-found]');
let busy = false;
player(innerWidth < 1024 ? 1 : 3, {paused: () => busy});

/* ---------- search ---------- */
function clear() {
  wall.classList.remove('pick');
  wall.querySelectorAll('.hit').forEach(tile => tile.classList.remove('hit'));
  $('.land')?.remove();
}
function search() {
  const query = input.value.trim().toLowerCase();
  clear();
  wall.classList.toggle('fl2', !!query);
  $('#leaders').classList.toggle('vh', !!query);
  if (!query) { wall.replaceChildren(...all); found.textContent = ''; return; }
  const words = query.split(/\s+/);
  const hits = [...tiles.values()].filter(tile => {
    const text = (name(tile) + ' ' + tile.dataset.who + ' ' + tile.dataset.find).toLowerCase();
    return words.every(word => text.includes(word));
  });
  found.textContent = hits.length === 1 ? '1 game found' : hits.length + ' games found';
  if (hits.length) wall.replaceChildren(...hits);
  else wall.replaceChildren(el('p', 'none', `No game called "${input.value.trim()}". Try fewer letters.`));
}
input.addEventListener('input', () => { search(); if (scrollY > wall.offsetTop) scrollTo({top:0, behavior:'instant'}); });
input.addEventListener('keydown', event => { if (event.key === 'Escape' && input.value) { input.value = ''; search(); } });
if (input.value) search();

/* ---------- pick for me: the dice bounces to a game ---------- */
const wait = ms => new Promise(done => setTimeout(done, ms));
const run = (node, frames, options) => node.animate(frames, {easing:'ease-in-out', ...options}).finished.catch(() => {});
function knock([x, y], strength) {
  tiles.forEach(tile => {
    const box = tile.getBoundingClientRect(), far = Math.hypot(box.left + box.width / 2 - x, box.top + box.height / 2 - y), reach = innerWidth < 700 ? 230 : 380;
    if (far >= reach) return;
    const k = (1 - far / reach) * strength;
    run(tile, [{transform:'none'}, {transform:`translateY(${10 * k}px) scale(${1 - .05 * k})`, offset:.3}, {transform:`translateY(${-7 * k}px)`, offset:.62}, {transform:'none'}], {duration:380, delay:far * .45});
  });
}
function land(tile) {
  clear();
  wall.classList.add('pick');
  tile.classList.add('hit');
  play($('.gcard', tile));
  const box = el('div', 'land'), text = el('p'), no = el('button', 'btn g s', 'No'), go = el('a', 'btn s', 'Play');
  text.append(el('strong', '', name(tile)), document.createTextNode(tile.dataset.who));
  no.type = 'button';
  no.setAttribute('aria-label', 'No, close');
  no.onclick = () => { clear(); dice.focus({preventScroll:true}); };
  go.href = tile.href;
  go.setAttribute('aria-label', 'Play ' + name(tile));
  box.append(text, no, go);
  document.querySelector('main').append(box);
  found.textContent = 'Picked ' + name(tile);
  go.focus({preventScroll:true});
  if (moving()) run(box, [{transform:'translateY(30px)', opacity:0}, {transform:'none', opacity:1}], {duration:260, easing:'ease-out'});
}
let last;
dice.addEventListener('click', async () => {
  if (busy) return;
  if (input.value) { input.value = ''; search(); }
  clear();
  const pool = [...tiles.values()].filter(tile => tile !== last);
  const tile = last = pool[Math.random() * pool.length | 0];
  if (!moving()) { tile.scrollIntoView({block:'center', behavior:'instant'}); land(tile); return; }
  busy = true;
  wall.querySelectorAll('.play').forEach(card => card.classList.remove('play'));
  const first = tile.getBoundingClientRect();
  if (first.top < 70 || first.bottom > innerHeight - 170) { tile.scrollIntoView({behavior:'smooth', block:'center'}); await wait(640); }
  const from = $('.hold', dice).getBoundingClientRect(), to = tile.getBoundingClientRect(), W = innerWidth, H = innerHeight;
  const start = [from.left + from.width / 2, from.top + from.height / 2], end = [to.left + to.width / 2, to.top + to.height / 2];
  const one = [W * (end[0] > W / 2 ? .24 : .74), H * .62], two = [(one[0] + end[0]) / 2, (one[1] + end[1]) / 2 + 20];
  const path = [start, one, two, end], at = [0, .42, .74, 1], up = [150, 110, 54], duration = 1650, options = {duration, easing:'linear', fill:'forwards'};
  const move = p => `translate(${p[0]}px,${p[1]}px)`;
  const fly = el('div', 'fly'), shadow = el('div', 'fsh'), hop = el('div', 'fy'), cube = $('.cube', dice).cloneNode(true);
  hop.append(cube); fly.append(hop); document.body.append(shadow, fly);
  const arc = [];
  for (let i = 0; i < 3; i++) arc.push({transform:'translateY(0) scale(1)', offset:at[i], easing:'cubic-bezier(.2,.7,.5,1)'}, {transform:`translateY(${-up[i]}px) scale(${1 + up[i] / 420})`, offset:(at[i] + at[i + 1]) / 2, easing:'cubic-bezier(.5,0,.8,.3)'});
  arc.push({transform:'none', offset:1});
  [1, .8, .6].forEach((k, i) => setTimeout(() => knock(path[i + 1], k), duration * at[i + 1] - 20));
  run(cube, [{transform:'rotateX(-24deg) rotateY(32deg)'}, {transform:'rotateX(520deg) rotateY(-300deg) rotateZ(120deg)', offset:.42}, {transform:'rotateX(830deg) rotateY(-520deg) rotateZ(260deg)', offset:.74}, {transform:'rotateX(1056deg) rotateY(-688deg) rotateZ(360deg)'}], options);
  run(shadow, path.map((p, i) => ({transform:move([p[0], p[1] + 26]), offset:at[i], opacity:i ? 1 : 0})), options);
  run(hop, arc, options);
  await run(fly, path.map((p, i) => ({transform:move(p), offset:at[i]})), options);
  await wait(240);
  busy = false;
  land(tile);
  run(shadow, [{opacity:1}, {opacity:0}], {duration:200, fill:'forwards'});
  await run(fly, [{opacity:1}, {opacity:0}], {duration:320, fill:'forwards'});
  fly.remove(); shadow.remove();
});
document.addEventListener('keydown', event => { if (event.key === 'Escape' && $('.land')) { clear(); dice.focus({preventScroll:true}); } });

/* ---------- who is playing now ---------- */
every(30000, async () => {
  const games = (await json('/api/online/games'))?.games || {};
  let together = 0;
  tiles.forEach((tile, slug) => {
    const n = Number(games[slug]) || 0, pill = $('[data-live]', tile);
    if (tile.dataset.find.startsWith('multiplayer')) together += n;
    pill.hidden = n < 1;
    $('span', pill).textContent = n + ' playing';
  });
  $('[data-together]').textContent = together ? together + ' playing now' : 'Grab a friend';
});

/* ---------- jump back in, for members ---------- */
const recent = $('#recent');
let user = null;
// These two do not report when they were last played, so their tile remembers it on this device.
const OPENED = ['cartopoly', 'rummy'];
const openedKey = slug => `cartofia.${slug}.last-opened:${user}`;
function remember(event) {
  if (event.defaultPrevented || (event.type === 'auxclick' && event.button !== 1)) return;
  const slug = OPENED.find(id => event.target.closest?.(`a[href="/arcade/${id}/"]`));
  try { if (slug) localStorage.setItem(openedKey(slug), new Date().toISOString()); } catch {}
}
async function back() {
  const stats = await json('/api/arcade/stats/me');
  const list = (stats?.games || []).filter(game => tiles.has(game.game)).map(game => ({slug:game.game, time:game.last_played, plays:Number(game.total_sessions) || 0}));
  for (const slug of OPENED) {
    let time;
    try { time = localStorage.getItem(openedKey(slug)); } catch {}
    if (!time || !Number.isFinite(Date.parse(time))) continue;
    const known = list.find(game => game.slug === slug);
    if (!known) list.push({slug, time, plays:0});
    else if (Date.parse(time) > (Date.parse(known.time) || 0)) known.time = time;
  }
  list.sort((a, b) => (Date.parse(b.time) || 0) - (Date.parse(a.time) || 0));
  recent.hidden = !list.length;
  $('[data-recent-list]').replaceChildren(...list.slice(0, 4).map(game => {
    const row = el('li'), link = el('a'), img = el('img'), text = el('span');
    link.href = '/arcade/' + game.slug + '/';
    img.src = '/assets/games/' + game.slug + (game.slug === 'cartopoly' || game.slug === 'spudlands' ? '.webp' : '.svg');
    img.alt = ''; img.width = 72; img.height = 45;
    text.append(el('b', '', name(tiles.get(game.slug))), el('small', '', ago(game.time) || game.plays + ' plays'));
    link.append(img, text);
    row.append(link);
    return row;
  }));
}

/* ---------- top players ---------- */
const UNIT = {wins:'wins', games:'games', best_score:'points'};
function leader(slug, first, unit) {
  const row = el('li'), who = el('div', 'w'), face = el('span', 'face'), text = el('span'), value = el('div', 'v', Number(first.value).toLocaleString('en-GB'));
  const person = first.display_name || first.username || 'Player';
  face.textContent = person.slice(0, 2).toUpperCase();
  if (first.avatar_url) {
    const img = new Image();
    img.alt = '';
    img.onload = () => face.replaceChildren(img);
    img.src = first.avatar_url;
  }
  const link = el(first.username ? 'a' : 'b', '', person);
  if (first.username) link.href = '/u/' + encodeURIComponent(first.username);
  text.append(link, el('span', 'g', name(tiles.get(slug))));
  who.append(face, text);
  value.append(el('small', '', unit));
  row.append(who, value);
  return row;
}
async function leaders() {
  const wins = url => json(url).then(board => (board?.entries || []).map(entry => ({...entry, value:entry.wins}))[0]);
  const [games, ludo, cartopoly, rummy] = await Promise.all([
    json('/api/arcade/games'),
    wins('/api/ludo/leaderboard?sort=wins&limit=1'),
    wins('/api/cartopoly/leaderboard?preset=quick&sort=wins&limit=1'),
    wins('/api/rummy/leaderboard?preset=quick&sort=wins&limit=1'),
  ]);
  const list = new Map();
  for (const game of Array.isArray(games) ? games : games?.games || []) {
    const first = game.top?.[0];
    if (tiles.has(game.slug) && Number(first?.value) > 0) {
      list.set(game.slug, [first, game.primary_metric === 'best_score' ? String(game.score_label || 'points').toLowerCase() : UNIT[game.primary_metric] || '']);
    }
  }
  for (const [slug, first] of Object.entries({ludo, cartopoly, rummy})) if (Number(first?.value) > 0) list.set(slug, [first, 'wins']);
  $('[data-leaders]').replaceChildren(...[...tiles.keys()].filter(slug => list.has(slug)).map(slug => leader(slug, ...list.get(slug))));
  $('#leaders').hidden = !list.size;
}
window.cartofiaSite.whenNear(wall.lastElementChild, leaders);

window.cartofiaSite.identity.then(me => {
  if (me?.authenticated === false) $('#nudge').hidden = false;
  if (!me?.authenticated) return;
  user = me.user?.user_id;
  if (user) {
    document.addEventListener('click', remember);
    document.addEventListener('auxclick', remember);
  }
  back();
});

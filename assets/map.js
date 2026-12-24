// The map, opened by the corner button. shell.js loads this file, map.css and the pictures only then.
// A building is lit when something is going on there, and its label says what. All of it comes from the API.
import {el, json, moving} from '/assets/cards.js?v=1';

// Two drawings, one for tall screens and one for wide ones. Numbers are percent of the picture:
// box is [left, top, right, bottom], glow is [picture, left, top, width], road runs from the square to the door.
const WORLD = {
  tall: {src:'/assets/map/tall-6075cbf9.webp', w:1040, h:2100,
    box: {home:[34.5,42.9,54.0,50.1], arcade:[17.2,9.8,58.1,28.6], minecraft:[54.5,24.1,86.9,39.0], forum:[12.6,50.4,43.1,64.4], you:[41.4,69.2,78.1,81.5]},
    glow: {arcade:['/assets/map/tall-arcade-490eaf1b.webp',9.135,7.286,56.923], minecraft:['/assets/map/tall-minecraft-be88b9d2.webp',46.442,21.619,48.365], forum:['/assets/map/tall-forum-427fd9cd.webp',4.615,47.857,46.442], you:['/assets/map/tall-you-87038b3a.webp',33.365,66.714,52.692]},
    road: {arcade:[[44.1,47.0],[45.7,45.1],[47.7,42.3],[47.8,39.7],[45.3,37.4],[42.0,35.1],[39.6,32.9],[37.8,30.6],[36.5,28.8],[36.3,28.6]],
      minecraft:[[44.1,47.0],[47.6,46.5],[52.5,45.8],[56.9,44.9],[60.8,43.9],[64.3,42.8],[66.9,41.6],[68.7,40.3],[69.9,39.2],[70.1,39.1]],
      forum:[[44.1,47.0],[41.9,48.0],[38.9,49.2],[36.1,50.5],[33.5,51.7],[31.3,52.8],[29.7,54.0],[28.9,55.4],[28.5,56.4],[28.4,56.6]],
      you:[[44.1,47.0],[44.7,49.7],[45.5,53.6],[45.5,57.5],[44.5,61.7],[43.2,66.0],[42.0,70.2],[40.4,74.5],[40.2,78.2],[43.8,80.3],[50.1,81.3],[54.9,81.9]]}},
  wide: {src:'/assets/map/wide-f616c2fe.webp', w:1440, h:824,
    box: {home:[42.0,38.3,51.7,50.9], arcade:[12.4,15.5,33.0,47.8], minecraft:[61.8,17.1,77.7,43.0], forum:[26.8,50.1,41.6,74.8], you:[71.7,47.7,89.9,69.0]},
    glow: {arcade:['/assets/map/wide-arcade-9e17e75b.webp',7.847,11.529,29.653], minecraft:['/assets/map/wide-minecraft-f74fb3e2.webp',57.222,12.985,24.931], forum:['/assets/map/wide-forum-3632cf04.webp',22.222,46.117,23.889], you:['/assets/map/wide-you-19a37aa9.webp',67.153,43.568,27.222]},
    road: {arcade:[[46.8,45.6],[44.4,46.4],[41.1,47.5],[37.6,48.4],[34.0,49.2],[30.4,49.6],[27.4,49.2],[24.9,47.9],[23.1,46.6],[22.8,46.4]],
      minecraft:[[46.8,45.6],[49.3,45.8],[52.9,46.0],[56.3,46.1],[59.5,46.3],[62.5,46.3],[65.0,45.7],[67.1,44.4],[68.6,43.1],[68.9,43.0]],
      forum:[[46.8,45.6],[45.8,47.5],[44.4,50.1],[42.9,52.4],[41.2,54.2],[39.5,55.9],[38.0,57.6],[36.6,59.5],[35.6,60.9],[35.5,61.2]],
      you:[[46.8,45.6],[49.7,47.2],[53.8,49.4],[57.9,51.6],[62.1,53.6],[66.0,55.9],[68.5,58.9],[69.6,62.8],[70.7,66.3],[73.2,68.3],[76.6,69.2],[79.0,69.6]]}},
};
const PLACES = {
  home: {name:'Home', color:'#fff', href:'/', at:['/']},
  arcade: {name:'Arcade', color:'#ff6b4a', href:'/arcade/', at:['/arcade/']},
  minecraft: {name:'Minecraft', color:'#3ee6a6', href:'/minecraft/', at:['/minecraft/']},
  forum: {name:'Forum', color:'#a996ff', href:'/forum/', at:['/forum/']},
  you: {name:'Your place', color:'#ffd84a', href:'/account/#login', at:['/account/', '/u/', '/achievements/']},
};
const GAMES = ['cartopoly', 'ludo', 'rummy', 'blackjack', 'chess', 'bomber-raid', 'pip-dash', 'snake', 'brick-blitz', 'maze-chase', 'cartofia', 'mahjong', 'zuma', 'minesweeper', 'word-puzzle'];
const DAY = 86400000;
const path = location.pathname.replace(/index\.html$/, '');
let dialog, world, opener, timer, poll, extra = null, reasons = {}, shape = '', trip = false;
const $ = selector => dialog.querySelector(selector);
const here = () => Object.keys(PLACES).find(key => PLACES[key].at.some(start => start === '/' ? path === '/' : path.startsWith(start)));

/* ---------- drawing ---------- */
function picture(src, [x, y, width], name) {
  const img = el('img', name);
  img.alt = '';
  img.style.cssText = `left:${x}%;top:${y}%;width:${width}%`;
  img.src = src;
  return img;
}
function draw() {
  shape = innerWidth / innerHeight > 1.12 ? 'wide' : 'tall';
  const base = WORLD[shape], more = extra?.[shape];
  world = {box: {...base.box, ...more?.box}, road: {...base.road, ...more?.road}, glow: {...base.glow, ...more?.glow}};
  dialog.dataset.shape = shape;
  $('.cam').style.setProperty('--r', base.w / base.h);
  const ground = picture(base.src, [0, 0, 100], 'base');
  ground.width = base.w; ground.height = base.h;
  const trail = el('div', 'trail');
  for (let i = 0; i < 5; i++) trail.append(el('i'));
  const places = Object.keys(world.box).sort((a, b) => world.box[a][3] - world.box[b][3]).map(key => {
    const [left, top, right, bottom] = world.box[key], place = PLACES[key];
    const link = el('a', 'pl'), label = el('span');
    link.href = place.href;
    link.dataset.p = key;
    if (place.side) link.dataset.side = place.side;
    link.style.cssText = `left:${left}%;top:${top}%;width:${right - left}%;height:${bottom - top}%;--g:${place.color}`;
    label.append(el('b', '', place.name), el('small'));
    link.append(label);
    return link;
  });
  $('.fk').replaceChildren(ground, ...(more ? [picture(more.off[0], more.off.slice(1), 'add')] : []), trail, ...places);
  lights();
}
function lights() {
  const now = here();
  for (const link of dialog.querySelectorAll('.pl')) {
    const key = link.dataset.p, reason = reasons[key] || '', mine = key === now;
    link.classList.toggle('here', mine);
    link.classList.toggle('dark', key !== 'home' && !reason);
    if (mine) link.setAttribute('aria-current', PLACES[key].href.split('#')[0] === path ? 'page' : 'location');
    link.querySelector('small').textContent = [mine ? "You're here" : '', reason].filter(Boolean).join(', ');
    let glow = $(`.glow[data-l="${key}"]`);
    if (reason && !glow && world.glow[key]) { // a dark building never loads its lit picture
      const [src, ...spot] = world.glow[key];
      glow = picture(src, spot, 'glow');
      glow.dataset.l = key;
      $('.trail').before(glow);
      glow.decode().catch(() => {}).then(() => glow.classList.toggle('lit', !!reasons[key]));
    } else glow?.classList.toggle('lit', !!reason);
  }
  fit();
}
function fit() { // no label may leave the screen
  if (!dialog.open || trip) return;
  const labels = [...dialog.querySelectorAll('.pl span')];
  labels.forEach(label => label.style.removeProperty('--dx'));
  const cam = $('.cam'), edge = cam.offsetLeft - cam.offsetWidth / 2;
  labels.map(label => {
    const link = label.parentNode, middle = edge + link.offsetLeft + label.offsetLeft, half = label.offsetWidth / 2;
    return Math.max(0, 6 - (middle - half)) - Math.max(0, middle + half - innerWidth + 6);
  }).forEach((move, i) => { if (move) labels[i].style.setProperty('--dx', move + 'px'); });
}

/* ---------- what is going on ---------- */
async function news() {
  const [games, minecraft, forum, feed] = await Promise.all([json('/api/online/games'), json('/api/minecraft/info'), json('/api/forum/threads?limit=5'), extra ? json('/api/homepage/feed') : null]);
  if (!dialog.open || trip) return;
  const playing = GAMES.reduce((sum, slug) => sum + (Number(games?.games?.[slug]) || 0), 0);
  const online = minecraft?.running === true ? Number(minecraft.players?.online) || 0 : 0;
  const fresh = Array.isArray(forum?.threads) && forum.threads.some(thread => Date.now() - Date.parse(thread?.last_post_at) < DAY);
  Object.assign(reasons, {
    arcade: playing ? playing + ' playing' : '',
    minecraft: minecraft?.running === true ? online ? online + ' online' : 'Awake' : '',
    forum: fresh ? 'New posts today' : '',
  });
  if (extra) reasons[extra.key] = extra.reason(feed);
  $('.lost').textContent = games || minecraft || forum ? '' : "The live news can't be reached right now, so the lights are off.";
  lights();
}

/* ---------- going somewhere: a light runs down the road, then the page opens ---------- */
function travel(event) {
  const link = event.target.closest('.pl');
  if (!link || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  if (trip) return;
  const key = link.dataset.p, to = new URL(link.href);
  if (to.pathname === path && !to.hash) { dialog.close(); return; }
  // The map has its own step in the history. The new page takes its place, so Back works in one press.
  const go = () => { trip = true; location.replace(to); };
  if (!moving()) { go(); return; }
  trip = true;
  link.classList.add('to');
  dialog.classList.add('going');
  const cam = $('.cam'), w = cam.offsetWidth, h = cam.offsetHeight, from = here();
  const road = [...(world.road[from] || []).slice().reverse(), ...(world.road[key] || [])].map(([x, y]) => [x / 100 * w, y / 100 * h]);
  if (road.length > 1) dialog.querySelectorAll('.trail i').forEach((dot, i) => dot.animate(
    road.map(([x, y], n) => ({transform:`translate(${x}px,${y}px) scale(${1 - i * .16})`, opacity:n === road.length - 1 && i ? 0 : 1 - i * .2})),
    {duration:620, delay:i * 40, easing:'ease-in-out', fill:'both'}));
  const [left, top, right, bottom] = world.box[key], dx = (left + right - 100) / 200 * w, dy = (top + bottom - 100) / 200 * h;
  $('.mv').animate([{transform:'none'}, {transform:`translate(${-dx * 1.7}px,${-dy * 1.7}px) scale(1.7)`}], {duration:760, easing:'cubic-bezier(.45,0,.4,1)', fill:'both'});
  $('.cam').animate([{opacity:1}, {opacity:1, offset:.6}, {opacity:0}], {duration:820, fill:'both'});
  timer = setTimeout(go, 700);
}
function closed() {
  clearTimeout(timer);
  clearInterval(poll);
  trip = false;
  dialog.classList.remove('going');
  dialog.getAnimations({subtree:true}).forEach(move => { if (!(move instanceof CSSAnimation || move instanceof CSSTransition)) move.cancel(); });
  dialog.querySelectorAll('.to').forEach(link => link.classList.remove('to'));
  if (history.state?.cartofiaMap) history.back();
  opener?.focus({preventScroll:true});
}

/* ---------- open ---------- */
function build() {
  dialog = el('dialog', 'wmap');
  dialog.setAttribute('aria-labelledby', 'wmap-title');
  const stars = [...Array(70)].map((_, i) => `<circle class="${i % 9 ? '' : 't'}" style="--i:${i % 5}" cx="${(i * 97.3) % 400}" cy="${(i * i * 13.7) % 800}" r="${.5 + (i % 4) * .3}" opacity="${.35 + (i % 3) * .25}"/>`).join('');
  dialog.innerHTML = `<svg class="stars" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g fill="#fff">${stars}</g></svg>
<div class="mh"><h2 id="wmap-title">Where to?</h2><button type="button">Close</button></div><p class="lost" role="status"></p><div class="cam"><div class="mv"><div class="fk"></div></div></div>`;
  document.body.append(dialog);
  $('.mh button').addEventListener('click', () => dialog.close());
  $('.fk').addEventListener('click', travel);
  dialog.addEventListener('close', closed);
  addEventListener('popstate', () => { if (dialog.open) dialog.close(); });
  addEventListener('resize', () => { if (dialog.open && !trip) draw(); });
}
export function open(button, me, layer) {
  if (dialog?.open) return;
  opener = button;
  if (!dialog) build();
  extra = layer || null;
  if (extra) PLACES[extra.key] = extra.place;
  reasons = {you: me?.authenticated ? 'Signed in' : ''};
  if (me?.authenticated) PLACES.you.href = '/account/profile/';
  $('.lost').textContent = '';
  dialog.showModal();
  draw();
  if (!history.state?.cartofiaMap) history.pushState({cartofiaMap:true}, '');
  news();
  poll = setInterval(() => { if (!document.hidden) news(); }, 30000);
}

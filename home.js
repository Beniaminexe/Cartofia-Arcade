// Home page. Everything shown here comes from the API; text goes in with textContent.
import {player, sleepers, moving, json, el, ago, every, minecraft} from '/assets/cards.js?v=2';

const $ = (selector, from = document) => from.querySelector(selector);
const $$ = (selector, from = document) => [...from.querySelectorAll(selector)];
const NAMES = {cartopoly:'Cartopoly', ludo:'Ludo', rummy:'Spud Rummy', blackjack:'Blackjack Rooms', chess:'Chess', 'bomber-raid':'Bomber Raid',
  'pip-dash':'Pip Dash', 'spud-siege':'Spud Siege', spudlands:'Spudlands', snake:'Snake Classic', 'brick-blitz':'Brick Blitz', 'maze-chase':'Maze Chase', cartofia:'Cartofia',
  mahjong:'Mahjong Solitaire', zuma:'Zuma Temple', minesweeper:'Minesweeper Classic', 'word-puzzle':'Word Puzzle'};
const cover = slug => '/assets/games/' + slug + (slug === 'cartopoly' || slug === 'spudlands' ? '.webp' : '.svg');
const figure = name => {
  const img = el('img');
  img.src = '/arcade/rummy/art/avatars/' + name + '.svg';
  img.alt = '';
  img.width = img.height = 40;
  return img;
};

/* ---------- the three words and the island ---------- */
const WORDS = [
  ['arcade', 'Sixteen games in your browser, on your own or with friends. Nothing to install.', '/arcade/', 'Open the arcade'],
  ['minecraft', 'Our own Minecraft server. Worlds sleep when nobody is on.', '/minecraft/', 'Visit the server'],
  ['forum', 'A small forum for scores, screenshots and arguments about Ludo.', '/forum/', 'Read the forum'],
];
const words = $$('.words button'), islands = $$('.dio');
let shown = 0;
function fill(island) { // the other islands load after the page, or when asked for
  const template = $('template', island);
  if (template) template.replaceWith(template.content);
}
function pick(i) {
  if (i === shown) return;
  shown = i;
  words.forEach((word, k) => word.setAttribute('aria-pressed', k === i));
  islands.forEach((island, k) => { island.classList.toggle('on', k === i); island.classList.remove('go'); island.inert = k !== i; });
  const island = islands[i], button = $('.cap .btn');
  fill(island);
  void island.offsetWidth;
  island.classList.add('go');
  $('.cap p').textContent = WORDS[i][1];
  button.textContent = WORDS[i][3];
  button.href = WORDS[i][2];
  if (!moving()) return;
  island.animate([{transform:'translateY(26px) scale(.965)'}, {transform:'none'}], {duration:620, easing:'cubic-bezier(.2,.8,.2,1)'});
  $('.stage .tofi').animate([{transform:'none'}, {transform:'scale(1.05,.93)', offset:.3}, {transform:'translateY(-14px)', offset:.6}, {transform:'none'}], {duration:480});
}
let turning = setInterval(() => {
  if (moving() && !document.hidden && scrollY < innerHeight * .55 && !$('.wmap[open]') && !$('.hero').contains(document.activeElement)) pick((shown + 1) % 3);
}, 7500);
words.forEach((word, i) => {
  const choose = () => { clearInterval(turning); pick(i); };
  word.addEventListener('click', choose);
  word.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') choose(); });
});
$('.stage').addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse' || !moving()) return;
  const box = $('.stage').getBoundingClientRect();
  const x = (event.clientX - box.left) / box.width - .5, y = (event.clientY - box.top) / box.height - .5;
  $$('.dio.on > .fl').forEach((card, i) => { card.style.translate = `${x * (i ? -26 : 30)}px ${y * 16}px`; });
});
(function blink() {
  const tofi = $('.stage .tofi');
  setTimeout(() => {
    if (moving() && !document.hidden) {
      const look = Math.random() < .68 ? 'bk' : 'lk';
      tofi.classList.add(look);
      setTimeout(() => tofi.classList.remove(look), look === 'bk' ? 140 : 900 + Math.random() * 800);
    }
    blink();
  }, 2200 + Math.random() * 2400);
})();
const later = () => (window.requestIdleCallback || setTimeout)(() => islands.forEach(fill));
if (document.readyState === 'complete') later(); else addEventListener('load', later, {once:true});
sleepers();
player(innerWidth < 1024 ? 1 : 2);

/* ---------- counters ---------- */
function counter(name, text, on) {
  const box = $(`.cnt [data-n="${name}"]`);
  $('dd', box).textContent = text;
  box.className = text === '–' ? 'q' : on ? '' : 'z';
}
const online = n => counter('online', n.toLocaleString('en-GB'), true);
if (window.cartofiaShell?.online) online(window.cartofiaShell.online);
document.addEventListener('cartofia:online', event => online(event.detail.count));

/* ---------- games on now, filled up with the featured games that have no card above ---------- */
let games = null, featured = ['ludo', 'snake', 'bomber-raid', 'chess', 'zuma', 'brick-blitz'];
function tables() {
  const live = Object.entries(games || {}).filter(([slug, n]) => NAMES[slug] && n > 0).sort((a, b) => b[1] - a[1]);
  const rows = live.slice(0, 2).map(([slug, n]) => [slug, n + ' playing now']);
  for (const slug of [...featured.slice(4), ...featured]) {
    if (rows.length < 2 && !rows.some(row => row[0] === slug)) rows.push([slug, games ? 'Nobody on right now' : 'Ready when you are']);
  }
  $('[data-tables]').replaceChildren(...rows.map(([slug, note]) => {
    const row = el('li'), box = el('div', 'cov'), img = el('img'), text = el('span'), link = el('a', 'btn s', 'Play');
    img.src = cover(slug);
    img.alt = '';
    img.width = 320; img.height = 200; img.loading = 'lazy';
    box.append(img);
    text.append(el('b', '', NAMES[slug]), el('small', '', note));
    link.href = '/arcade/' + slug + '/';
    link.setAttribute('aria-label', 'Play ' + NAMES[slug]);
    row.append(box, text, link);
    return row;
  }));
}
tables();
every(30000, async () => {
  const data = await json('/api/online/games');
  games = data?.games || null;
  const total = Object.entries(games || {}).reduce((sum, [slug, n]) => sum + (NAMES[slug] ? Number(n) || 0 : 0), 0);
  counter('playing', games ? String(total) : '–', total > 0);
  tables();
});
document.addEventListener('cartofia:display', event => { // chosen in the admin dashboard
  const list = (event.detail.featured || []).map(game => game.slug).filter(slug => NAMES[slug]);
  if (list.length !== 6 || list.join() === ['ludo', 'chess', 'snake', 'bomber-raid', 'zuma', 'brick-blitz'].join()) return;
  featured = list;
  $$('[data-carts] .ct').forEach((cart, i) => {
    cart.href = '/arcade/' + list[i] + '/';
    cart.setAttribute('aria-label', NAMES[list[i]]);
    const card = el('span', 'gcard'), img = el('img');
    img.src = cover(list[i]);
    img.alt = '';
    card.append(img);
    cart.replaceChildren(card);
  });
  tables();
});

/* ---------- Minecraft ---------- */
every(60000, async () => {
  const {version:number, known, open, online, text} = await minecraft();
  counter('minecraft', known ? online ? online + ' online' : open ? 'Open' : 'Asleep' : '–', open);
  for (const line of $$('[data-mc-tag], [data-mc-line]')) {
    line.hidden = !known;
    $('.dot', line).style.setProperty('--c', open ? 'var(--mint)' : 'var(--lemon)');
    $('span', line).textContent = text;
  }
  const version = $('[data-mc-version]');
  version.hidden = !number;
  $('b', version).textContent = number;
});

/* ---------- feed and forum ---------- */
const ICONS = {'🎮':'crown', '👤':'sprout', '🌙':'wedge'};
let threads = null, feed = null, member = null;
const threadLink = thread => '/forum/thread/?id=' + encodeURIComponent(thread.id);
const author = thread => thread.author?.display_name || thread.author?.username || 'Someone';
function board() {
  const rows = [];
  const latest = threads?.[0];
  // Everybody sees the plain items. Anything else is news from a members' section.
  const items = (feed || []).filter(item => ICONS[item.icon] || member?.user?.can_view_archive === true);
  const quiet = items.length === 1 && items[0].icon === '🌙';
  for (const item of items.slice(0, latest ? 2 : 3)) {
    const row = el('li'), text = el('div');
    text.append(el('span', '', quiet ? 'Quiet night. Be the first to play something.' : String(item.text || '')));
    row.append(figure(ICONS[item.icon] || 'sack'), text);
    rows.push(row);
  }
  if (latest) {
    const row = el('li'), text = el('div'), link = el('a'), line = el('span', '', `${author(latest)} in the forum: ${latest.title}`);
    link.href = threadLink(latest);
    link.append(line);
    text.append(link, el('small', '', ago(latest.created_at)));
    row.append(figure('fries'), text);
    rows.push(row);
  }
  if (!rows.length) {
    const row = el('li');
    row.append(figure('wedge'), el('div', '', feed ? 'Quiet night. Be the first to play something.' : "The live board can't be reached right now."));
    rows.push(row);
  }
  $('[data-feed]').replaceChildren(...rows);
}
function forum() {
  const list = threads || [];
  const line = $('[data-forum-line]');
  const fresh = list.filter(thread => Date.now() - Date.parse(thread.last_post_at) < 86400000).length;
  line.hidden = !threads;
  $('.dot', line).style.setProperty('--c', fresh ? 'var(--mint)' : 'var(--lemon)');
  $('span', line).textContent = fresh ? 'New posts today' : list.length ? 'Nothing new today' : 'No threads yet';
  $('[data-threads]').replaceChildren(...list.slice(0, 2).map((thread, i) => {
    const row = el('li', i % 2 ? 'r' : ''), link = el('a');
    link.href = threadLink(thread);
    const replies = Number(thread.reply_count) || 0;
    link.append(el('span', '', String(thread.title)), el('small', '', `${author(thread)}, ${replies === 1 ? '1 reply' : replies + ' replies'}`));
    row.append(figure(i % 2 ? 'fries' : 'sprout'), link);
    return row;
  }));
  const island = $('.dio[data-d="forum"]');
  $$('.bb', island).forEach(node => node.remove());
  [[27, 33.5], [67, 42.5], [40, 57.5]].forEach(([x, y], i) => {
    if (!list[i]) return;
    const bubble = el('span', 'bb lit');
    bubble.style.cssText = `left:${x}%;top:${y}%;--i:${i}`;
    bubble.append(el('b', '', String(list[i].title)));
    island.append(bubble);
  });
}
async function news() {
  const [items, posts] = await Promise.all([json('/api/homepage/feed'), json('/api/forum/threads?limit=5')]);
  feed = Array.isArray(items?.items) ? items.items : null;
  threads = Array.isArray(posts?.threads) ? posts.threads.filter(thread => thread?.title).sort((a, b) => Date.parse(b.last_post_at) - Date.parse(a.last_post_at)) : null;
  board();
  forum();
}
every(60000, news);

/* ---------- the best player of four games, on signposts ---------- */
const UNIT = {wins:'wins', games:'games', best_score:'points'};
async function champions() {
  const wins = url => json(url).then(data => (data?.entries || []).map(entry => ({...entry, value:entry.wins}))[0]);
  const [all, ludo, cartopoly, rummy] = await Promise.all([
    json('/api/arcade/games'),
    wins('/api/ludo/leaderboard?sort=wins&limit=1'),
    wins('/api/cartopoly/leaderboard?preset=quick&sort=wins&limit=1'),
    wins('/api/rummy/leaderboard?preset=quick&sort=wins&limit=1'),
  ]);
  const best = new Map();
  for (const [slug, first] of Object.entries({ludo, cartopoly, rummy})) best.set(slug, [first, 'wins']);
  for (const game of Array.isArray(all) ? all : all?.games || []) {
    if (!best.has(game.slug)) best.set(game.slug, [game.top?.[0], game.primary_metric === 'best_score' ? String(game.score_label || 'points').toLowerCase() : UNIT[game.primary_metric] || '']);
  }
  const list = [...best].filter(([slug, [first]]) => NAMES[slug] && Number(first?.value) > 0);
  const day = Math.floor(Date.now() / 86400000); // other games every day
  const today = list.map((_, i) => list[(day * 4 + i) % list.length]).slice(0, 4);
  $('[data-beat]').replaceChildren(...today.map(([slug, [first, unit]]) => {
    const row = el('li'), box = el('span', 'cov'), img = el('img'), number = el('strong', '', Number(first.value).toLocaleString('en-GB'));
    const person = el(first.username ? 'a' : 'b', 'nm', String(first.display_name || first.username || 'Someone')), play = el('a', 'go', 'Beat it');
    if (first.username) person.href = '/u/' + encodeURIComponent(first.username);
    img.src = cover(slug);
    img.alt = '';
    img.width = 320; img.height = 200; img.loading = 'lazy';
    box.append(img);
    number.append(el('small', '', ' ' + unit));
    play.href = '/arcade/' + slug + '/';
    play.setAttribute('aria-label', 'Play ' + NAMES[slug]);
    row.append(box, el('span', 'gm', NAMES[slug]), number, person, play);
    return row;
  }));
  $('#beat').hidden = !today.length;
}
window.cartofiaSite.whenNear($('.doors'), champions);

/* ---------- who is looking ---------- */
window.cartofiaSite.identity.then(me => {
  if (!me?.authenticated || !me.user) return;
  member = me;
  $('[data-you]').href = '/account/profile/';
  $('[data-you-go]').textContent = 'Go in';
  $('[data-you-text]').hidden = true;
  $('[data-hello-name]').textContent = me.user.display_name || me.user.username || 'you';
  $('[data-hello-member]').hidden = false;
  if (feed) board();
});

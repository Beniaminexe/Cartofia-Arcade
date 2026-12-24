// Moving game cards. A card is <span class="gcard"><img src="/assets/games/live/<slug>-<hash>.svg"></span>:
// a plain picture until it first plays, then the same file inline so assets/pages.css can move its parts.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const moving = () => !calm.matches;

const ready = new WeakMap();
function wake(card) {
  if (ready.has(card)) return ready.get(card);
  const img = card.querySelector('img');
  const job = (async () => {
    if (!img) return;
    if (!img.src.endsWith('.svg')) {
      const token = new Image(); // Cartopoly: a pawn drives along the edge of the board
      token.src = '/arcade/rummy/art/avatars/tractor.svg';
      token.alt = '';
      token.className = 'cp-tok';
      card.append(token);
      return;
    }
    const response = await fetch(img.src);
    if (!response.ok) return;
    const svg = new DOMParser().parseFromString(await response.text(), 'image/svg+xml').documentElement;
    if (svg.localName !== 'svg' || !img.isConnected) return;
    svg.setAttribute('aria-hidden', 'true');
    img.replaceWith(document.importNode(svg, true));
  })().catch(() => {});
  ready.set(card, job);
  return job;
}
export function play(card) {
  if (moving()) wake(card).then(() => card.classList.add('play'));
}

// Plays up to max of the cards in view, and moves on to others every few seconds.
export function player(max, {paused = () => false} = {}) {
  const cards = [...document.querySelectorAll('.gcard')];
  const seen = new Set();
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (entry.isIntersecting) seen.add(entry.target);
    else { seen.delete(entry.target); entry.target.classList.remove('play'); }
  }), {threshold: .55});
  cards.forEach(card => {
    observer.observe(card);
    (card.closest('a') || card).addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') play(card); });
  });
  let turn = 0;
  const run = () => {
    if (!moving() || document.hidden || paused()) return;
    const list = [...seen].filter(card => card.isConnected);
    cards.forEach(card => card.classList.remove('play'));
    if (!list.length) return;
    void document.body.offsetWidth;
    for (let i = 0; i < Math.min(max, list.length); i++) play(list[(turn + i * 4) % list.length]);
    turn++;
  };
  setInterval(run, 3500);
  setTimeout(run, 1200);
}

export const sleepers = () => { // stop loops that nobody can see
  const observer = new IntersectionObserver(entries => entries.forEach(entry => entry.target.classList.toggle('off', !entry.isIntersecting)), {rootMargin: '60px'});
  document.querySelectorAll('[data-w]').forEach(node => observer.observe(node));
};

export async function json(url) {
  try {
    const response = await fetch(url);
    return response.ok ? await response.json() : null;
  } catch { return null; }
}
export function el(tag, name, text) {
  const node = document.createElement(tag);
  if (name) node.className = name;
  if (text != null) node.textContent = text;
  return node;
}
export function ago(value) {
  let text = String(value || '').replace(' ', 'T');
  if (!/Z$|[+-]\d{2}:?\d{2}$/.test(text)) text += 'Z';
  const seconds = (Date.now() - Date.parse(text)) / 1000;
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 90) return 'just now';
  if (seconds < 3600) return Math.round(seconds / 60) + ' minutes ago';
  if (seconds < 86400) { const h = Math.round(seconds / 3600); return h === 1 ? '1 hour ago' : h + ' hours ago'; }
  const days = Math.round(seconds / 86400);
  return days === 1 ? 'yesterday' : days < 30 ? days + ' days ago' : new Date(Date.parse(text)).toLocaleDateString('en-GB', {day:'numeric', month:'short', year:'numeric'});
}
export function every(ms, job) {
  job();
  setInterval(() => { if (!document.hidden) job(); }, ms);
}

/* Minecraft in one answer: the hub and every world behind it. Older servers only know the main world. */
export async function minecraft() {
  const [all, info] = await Promise.all([json('/api/minecraft/worlds'), json('/api/minecraft/info')]);
  const version = typeof info?.version === 'string' ? info.version : '';
  if (Array.isArray(all?.worlds)) {
    const awake = all.worlds.filter(world => world?.state === 'awake');
    const online = awake.reduce((sum, world) => sum + (Number(world.players) || 0), 0);
    return {version, known:typeof all.hub?.open === 'boolean' || awake.length > 0, open:all.hub?.open === true || awake.length > 0, online,
      text:online ? online + ' online now' : awake.length ? 'A world is awake, nobody on' : all.hub?.open === true ? 'Hub open, worlds asleep' : 'Asleep'};
  }
  const open = info?.running === true, online = open ? Number(info.players?.online) || 0 : 0;
  return {version, known:typeof info?.running === 'boolean', open, online, text:online ? online + ' online now' : open ? 'Awake, nobody on' : 'Asleep'};
}

/*
  Shared by the parts of the profile page (/u/<name>): core, trophies, windows, edit, profile.

  - Everything from people goes through esc() before it reaches the page, links through link().
  - Who is looking comes from window.cartofiaSite. The server decides what they may do,
    the buttons only follow it.
  - S holds what the server said. S.p is how the page looks right now: the saved
    choices, or the draft while the owner is editing.
*/
export const $ = (s, e = document) => e.querySelector(s);
export const $$ = (s, e = document) => [...e.querySelectorAll(s)];
export const root = $('#pf'), page = $('#pg');
export const S = {slug: '', me: null, mine: false, p: null, profile: null, stats: {}, games: null, trophies: null, friends: null, count: 0, rel: null, activity: null, more: false};

export const esc = s => String(s ?? '').replace(/[&<>"'`]/g, c => '&#' + c.charCodeAt(0) + ';');
export const num = n => Number(n || 0).toLocaleString('en-GB');
export const plural = (n, one, many) => `${num(n)} ${n === 1 ? one : many || one + 's'}`;
export const list = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' and ' + l[l.length - 1];
export const full = s => /[.!?…]$/.test(s) ? s : s + '.';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const moving = () => !calm.matches;

/* ---------------- the server ---------------- */
function legacyToken() {
  try { return sessionStorage.getItem('oidc_access_token') || localStorage.getItem('oidc_access_token'); } catch { return null; }
}
export async function call(url, {method = 'GET', body, file, wait = 15000} = {}) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait), token = legacyToken();
  const form = file && new FormData();
  form?.append('file', file, file.name || 'picture');
  try {
    const early = method === 'GET' && window.pfEarly?.[url]; // asked for in the head of the page, used once
    if (early) {
      delete window.pfEarly[url];
      const res = await Promise.race([early.catch(() => null), new Promise(ok => setTimeout(ok, wait, null))]);
      const data = res?.ok && await res.json().catch(() => null);
      if (data) return data;
      if (res?.status === 404) throw Object.assign(new Error('Nobody lives here.'), {status: 404});
    }
    const res = await fetch(url, {
      method, credentials: 'include', signal: stop.signal,
      headers: {...(body ? {'Content-Type': 'application/json'} : {}), ...(token ? {Authorization: 'Bearer ' + token} : {})},
      body: form || (body ? JSON.stringify(body) : undefined),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) return data;
    const e = new Error((data && typeof data.error === 'string' && data.error) || 'The server isn’t answering. Try again in a minute.');
    e.status = res.status;
    if (res.status === 401) e.message = 'You’re not signed in any more. Sign in and try again.';
    if (res.status === 413) e.message = 'That picture is too big for the server.';
    if (res.status === 429) e.message = 'That was a lot at once. Wait a minute, then try again.';
    throw e;
  } catch (e) {
    if (e.status) throw e;
    const lost = new Error('We can’t reach the server. Check your connection and try again.');
    lost.lost = true;
    throw lost;
  } finally { clearTimeout(timer); }
}
export const at = slug => encodeURIComponent(slug);

/* ---------------- small drawings ---------------- */
const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
export const IC = {
  x: svg('<path d="M5 5l14 14M19 5 5 19"/>'),
  more: svg('<g fill="currentColor"><circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/></g>'),
  pen: svg('<path d="M4 20l1-4.500L16 4.500l3.500 3.500L8.500 19z"/><path d="M13.500 7l3.500 3.500"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.300 1.300"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.300-1.300"/>'),
  tick: svg('<path d="M5 12.500l4.500 4.500L19 7"/>'), add: svg('<path d="M12 5v14M5 12h14"/>'),
  box: svg('<path d="M4 8h16v11H4zM3 4h18v4H3zM10 12h4"/>'), up: svg('<path d="M12 19V6M6 11l6-6 6 6"/>'),
  forum: svg('<path d="M4 4h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M20 9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2v3l-4-3h-5"/>'),
  star: svg('<path d="M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
};

/* ---------------- games ---------------- */
export const G = {ludo: 'Ludo', cartopoly: 'Cartopoly', rummy: 'Spud Rummy', mahjong: 'Mahjong Solitaire', 'pip-dash': 'Pip Dash', 'spud-siege': 'Spud Siege', spudlands: 'Spudlands', 'bomber-raid': 'Bomber Raid', snake: 'Snake', minesweeper: 'Minesweeper', zuma: 'Zuma Temple', chess: 'Chess', 'word-puzzle': 'Word Puzzle', 'maze-chase': 'Maze Chase', blackjack: 'Blackjack', 'brick-blitz': 'Brick Blitz', cartofia: 'Cartofia'};
export const known = slug => Object.hasOwn(G, slug);
export const gameOf = slug => { const s = String(slug || '').toLowerCase(); return s === 'zuma-temple' ? 'zuma' : s; };
export const gameName = slug => known(slug) ? G[slug] : slug ? String(slug).replace(/-/g, ' ').slice(0, 40) : 'a game';
export const pic = (slug, small) => known(slug) ? `/assets/profile/g-${slug}${small ? '-s' : ''}.webp?v=2` : '';
export const gameImg = (slug, small, lazy = 1) => known(slug) ? `<img src="${pic(slug, small)}" alt="" width="${small ? 208 : 360}" height="${small ? 130 : 225}"${lazy ? ' loading="lazy"' : ''} decoding="async">` : `<span class="q">${IC.star}</span>`;

/* ---------------- colours, skies, the picture in the door ---------------- */
export const HUE = {nightmarket: ['Night Market', '#ffd84a', '#ff6b4a'], ocean: ['Deep Ocean', '#8fd0ff', '#2fd6e6'], neon: ['Neon Night', '#d9a6ff', '#ff7ac0'], ember: ['Ember', '#ffd06a', '#ff7a4d'], matrix: ['Matrix', '#a5f28f', '#2fd6c0'], synthwave: ['Synthwave', '#ff8fa8', '#b98bff']};
export const hue = k => HUE[Object.hasOwn(HUE, k) ? k : 'nightmarket'];
export const SKY = {night: 'Clear night', moon: 'Harvest moon', aurora: 'Northern lights', snow: 'First snow', photo: 'Your picture'};
export const skyArt = (k, photo) => ({
  night: '<div class="sky s-night stars"><i></i><i></i></div>',
  moon: '<div class="sky s-moon stars"><i></i><i class="m"></i></div>',
  aurora: '<div class="sky s-aurora stars"><i></i><i class="a"></i></div>',
  snow: '<div class="sky s-snow"><i class="fk"></i><i class="fk"></i></div>',
  photo: photo ? `<div class="sky s-photo"><img src="${esc(photo)}" alt=""></div>` : '<div class="sky s-night stars"><i></i><i></i></div>',
})[k] || '<div class="sky s-night stars"><i></i><i></i></div>';
/* A picture is only ever one that this site stores, or the one just picked on this device. */
export const media = url => typeof url === 'string' && (/^\/media\/profiles\/(avatars|banners)\/[\w.-]+$/.test(url) || url.startsWith('blob:' + location.origin + '/')) ? url : '';
export const initials = name => [...String(name || '?').trim()].slice(0, 2).join('').toUpperCase() || '?';
const TINT = [['#c7a6ff', '#6a46d8'], ['#9fd0ff', '#2f6fe4'], ['#a5f28f', '#1f9a6d'], ['#ffd84a', '#ff6b4a'], ['#ffb0a0', '#d9362b'], ['#ffd9a0', '#c06a2b']];
export const face = (url, name) => media(url) ? `<img src="${esc(media(url))}" alt="" data-ini="${esc(initials(name))}" decoding="async">` : `<b class="ini">${esc(initials(name))}</b>`;
export function door(user) {
  const t = TINT[[...String(user.username)].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7) % TINT.length];
  return `<span class="door" style="--a1:${t[0]};--a2:${t[1]}" aria-hidden="true">${face(user.avatar_url, user.display_name || user.username)}</span>`;
}
root.addEventListener('error', e => { // a picture that is gone
  const i = e.target;
  if (i.tagName !== 'IMG') return;
  if (i.dataset.ini) { const b = document.createElement('b'); b.className = 'ini'; b.textContent = i.dataset.ini; i.replaceWith(b); }
  else if (i.closest('.s-photo')) i.closest('.sky').outerHTML = skyArt('night');
  else if (i.dataset.icon) { const b = document.createElement('b'); b.className = 's emo'; b.textContent = i.dataset.icon; i.replaceWith(b); }
}, true);

/* ---------------- time ---------------- */
const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function when(ts) {
  let s = String(ts || '').replace(' ', 'T');
  if (s && !/Z$|[+-]\d{2}:?\d{2}$/.test(s)) s += 'Z';
  const d = new Date(s);
  return Number.isNaN(+d) ? null : d;
}
const days = d => Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
export const date = (d, year) => `${d.getDate()} ${MON[d.getMonth()]}${year || d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`;
export const month = d => `${MON[d.getMonth()]} ${d.getFullYear()}`;
export function dayName(d) { const n = days(d); return n <= 0 ? 'Today' : n === 1 ? 'Yesterday' : n < 7 ? DAY[d.getDay()] : date(d); }
const part = d => d.getHours() < 5 ? 'night' : d.getHours() < 12 ? 'morning' : d.getHours() < 18 ? 'afternoon' : 'evening';
export function ago(d) {
  const s = Math.max(0, Date.now() - d), n = days(d);
  if (s < 9e4) return 'just now';
  if (s < 36e5) return Math.round(s / 6e4) + ' minutes ago';
  if (n <= 0) return s < 54e5 ? 'an hour ago' : Math.round(s / 36e5) + ' hours ago';
  if (n === 1) return part(d) === 'night' ? 'late last night' : 'yesterday ' + part(d);
  return n < 7 ? 'on ' + DAY[d.getDay()] : 'on ' + date(d);
}
export const partOf = d => part(d) === 'night' ? 'at night' : 'in the ' + part(d);
export const won = (d, year) => { const n = days(d); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : date(d, year); };
export const short = d => { const n = days(d); return n <= 0 ? 'today' : n === 1 ? 'yesterday' : `${d.getDate()} ${MON[d.getMonth()].slice(0, 3)}${d.getFullYear() !== new Date().getFullYear() ? ' ' + d.getFullYear() : ''}`; };
export function hours(sec) {
  const h = (Number(sec) || 0) / 3600;
  return h >= 1 ? `${h < 9.95 ? (Math.round(h * 10) / 10) : num(Math.round(h))} h` : sec >= 60 ? Math.round(sec / 60) + ' min' : sec > 0 ? 'under a minute' : '';
}

/* ---------------- level ---------------- */
export function level() { // worked out here from the numbers the server gives, as it always was
  const s = S.stats, n = k => Number(s[k]) || 0;
  const xp = n('games_played') * 50 + n('achievements_unlocked') * 100 + n('uploads') * 25 + n('badges_earned') * 75;
  const l = Math.max(1, Math.floor(Math.sqrt(xp / 100)) + 1), from = (l - 1) ** 2 * 100, to = l ** 2 * 100;
  return {level: l, left: to - xp, part: (xp - from) / (to - from)};
}

/* ---------------- a short message ---------------- */
const TOAST = $('#pf-toast');
let timer;
export function say(text, button, act) {
  // An open dialog covers the page, so the message has to stand in it to be seen.
  const host = $$('dialog[open]', root).pop() || root;
  if (TOAST.parentNode !== host) { TOAST.replaceChildren(); host.append(TOAST); }
  const words = document.createElement('span');
  words.textContent = text;
  const parts = [words];
  if (button) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = button;
    b.onclick = () => { TOAST.classList.remove('on'); act(); };
    parts.push(b);
  }
  requestAnimationFrame(() => { TOAST.replaceChildren(...parts); TOAST.classList.add('on'); });
  clearTimeout(timer);
  timer = setTimeout(() => TOAST.classList.remove('on'), button ? 7000 : 3600);
}
/* Before a dialog throws its content away. */
export const keepToast = () => { if (TOAST.parentNode !== root) root.append(TOAST); };

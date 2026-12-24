/*
  Shared by the forum's three pages: /forum/, /forum/thread/ and /forum/new/.

  - All text from people goes through esc() or forum-md.js, never straight into
    the page. forum-md.js is the only renderer for posts.
  - The session comes from window.cartofiaSite. What a person may do is decided
    by the server. The buttons only follow it.
  - Drafts and "new since your last visit" stay in this browser.
*/
window.CartofiaForum = (() => {
  'use strict';
  const $ = (s, e = document) => e.querySelector(s);
  const $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const { escapeHtml: esc, render: md } = window.CartofiaMarkdown;
  const root = $('#forum'), view = $('#view'), WIN = $('#win'), TOAST = $('#toast');
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const moving = () => !still.matches;
  const A = '/assets/forum/';
  const pic = name => A + name + '.webp?v=1';

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('cartofia:forum:' + k)); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem('cartofia:forum:' + k) : localStorage.setItem('cartofia:forum:' + k, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  const S = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = {
    x: S('<path d="M5 5l14 14M19 5 5 19"/>'), pen: S('<path d="M4 20l1-4.500L16.500 4a2.100 2.100 0 0 1 3.500 3.500L8.500 19z"/><path d="M14.500 6l3.500 3.500"/>'),
    find: S('<circle cx="10.500" cy="10.500" r="6.500"/><path d="M15.500 15.500 21 21"/>'), back: S('<path d="M15 5l-7 7 7 7"/>'),
    dots: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg>',
    quote: S('<path d="M10 7H5v6h5zM10 13c0 2.500-1.500 4-4 4.500M20 7h-5v6h5zM20 13c0 2.500-1.500 4-4 4.500"/>'), bold: S('<path d="M7 5h6a3.500 3.500 0 0 1 0 7H7zM7 12h7a3.500 3.500 0 0 1 0 7H7z" stroke-width="2.600"/>'),
    ital: S('<path d="M10 5h7M7 19h7M14 5l-4 14"/>'), link: S('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17"/>'),
    list: S('<path d="M9 6h11M9 12h11M9 18h11"/><circle cx="4.500" cy="6" r=".8" fill="currentColor"/><circle cx="4.500" cy="12" r=".8" fill="currentColor"/><circle cx="4.500" cy="18" r=".8" fill="currentColor"/>'),
    code: S('<path d="M8 7l-5 5 5 5M16 7l5 5-5 5"/>'), you: S('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.500 3.500-7 8-7s8 2.500 8 7"/>'),
    pic: S('<rect x="3" y="5" width="18" height="14" rx="2.500"/><circle cx="8.500" cy="10" r="1.600"/><path d="M4 17l5-4.500 3.500 3L16 12l4.500 4"/>'),
    again: S('<path d="M20 12a8 8 0 1 1-2.300-5.600M20 3.500V8h-4.500"/>'),
  };

  /* ---------------- the server ---------------- */
  function legacyToken() {
    try { return sessionStorage.getItem('oidc_access_token') || localStorage.getItem('oidc_access_token'); } catch { return null; }
  }
  const TOO_FAST = 'You’re writing very fast. Wait a minute, then send it again.';
  async function call(url, { method = 'GET', body, headers = {}, wait = 20000 } = {}) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), wait), token = legacyToken();
    let res;
    try {
      res = await fetch(url, {
        method, credentials: 'include', signal: stop.signal,
        headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}), ...headers },
        body: body ? JSON.stringify(body) : undefined,
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data) return data;
      const e = new Error((data && data.error) || 'The forum isn’t answering. Try again in a minute.');
      e.status = res.status; e.safety = data && data.safety; e.down = !data || res.status >= 500;
      if (res.status === 429) e.message = TOO_FAST;
      if (res.status === 401) e.message = 'You’re not signed in any more.';
      throw e;
    } catch (e) {
      if (e.status) throw e;
      const lost = new Error(method === 'GET' ? 'We can’t reach the forum. Check your connection and try again.'
        : 'The connection dropped, so we can’t tell if that went through. Look before you send it again.');
      lost.down = lost.lost = true;
      throw lost;
    } finally { clearTimeout(timer); }
  }
  const api = (path, opt) => call('/api/forum' + path, opt);
  // null while the check failed, false for a visitor, otherwise the person.
  const session = window.cartofiaSite.identity.then(me => me ? (me.authenticated ? {
    id: me.user.user_id || '', name: me.user.display_name || me.user.username || '',
    slug: me.user.username_slug || String(me.user.username || '').toLowerCase(),
  } : false) : null).catch(() => null);

  // The parts of a person that only the profile knows: the public name in links, the id of
  // older sign-ins, and whether to show the moderator's menu. Reading works without it.
  async function member() {
    const me = await session; if (!me) return me;
    try {
      const d = await call('/api/profile/me'), p = d.profile || {};
      Object.assign(me, { id: p.user_id || me.id, slug: p.username_slug, name: p.display_name || me.name, avatar: p.avatar_url, mod: d.can_moderate_forum === true });
    } catch { /* the page still works */ }
    return me;
  }

  /* ---------------- words ---------------- */
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
  const answers = n => plural(n, 'answer');
  const MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const DAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const HOUR = 3600e3, DAY_MS = 864e5;
  function at(ts) {
    let s = String(ts || '').replace(' ', 'T');
    if (!/Z$|[+-]\d{2}:?\d{2}$/.test(s)) s += 'Z';
    const t = Date.parse(s);
    return Number.isNaN(t) ? 0 : t;
  }
  const date = d => `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() === new Date().getFullYear() ? '' : ' ' + d.getFullYear()}`;
  function ago(ms) {
    const s = Math.max(0, Date.now() - ms);
    if (s < 60e3) return 'just now';
    if (s < HOUR) return plural(Math.floor(s / 60e3), 'minute') + ' ago';
    if (s < DAY_MS) return plural(Math.floor(s / HOUR), 'hour') + ' ago';
    if (s < 2 * DAY_MS) return 'yesterday';
    if (s < 7 * DAY_MS) return Math.floor(s / DAY_MS) + ' days ago';
    return date(new Date(ms));
  }
  const time = ts => { const ms = at(ts), d = new Date(ms); return ms ? `<time datetime="${d.toISOString()}" title="${esc(d.toLocaleString('en-GB', { dateStyle: 'long', timeStyle: 'short' }))}">${ago(ms)}</time>` : ''; };
  const quiet = ms => { const d = Math.round(ms / DAY_MS); return d >= 60 ? plural(Math.round(d / 30), 'month') : d >= 14 ? plural(Math.round(d / 7), 'week') : plural(d, 'day'); };
  const cut = (s, n) => s.length <= n ? s : s.slice(0, n).replace(/\s+\S*$/, '') + '…';
  // Plain words from a post, for the list.
  const plain = s => String(s || '').replace(/```[\s\S]*?(```|$)/g, ' ').replace(/^>.*$/gm, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)?/g, '$1')
    .replace(/^\s*(#{1,3}|[-*])\s+/gm, '').replace(/(\*\*|~~|`)/g, '').replace(/(^|\s)[*_](\S.*?\S|\S)[*_](?=\s|[.,!?]|$)/g, '$1$2').replace(/\s+/g, ' ').trim();

  /* ---------------- people ---------------- */
  const nameOf = a => (a && (a.display_name || a.username)) || 'Former member';
  const isGone = a => !a || !a.username;
  const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7);
  const TINT = ['#ff8a6b', '#a996ff', '#3ec79a', '#ffb84a', '#7cb8ff', '#f58ab8'];
  function avatar(a) {
    const inner = a && a.avatar_url ? `<img src="${esc(a.avatar_url)}" alt="" loading="lazy">` : isGone(a) ? IC.you : esc([...nameOf(a)].slice(0, 2).join(''));
    return `<span class="av" style="--t:${isGone(a) ? '#6d6484' : TINT[hash(a.username) % 6]}" aria-hidden="true">${inner}</span>`;
  }
  const person = (a, you) => isGone(a) ? `<span class="nm">${esc(nameOf(a) === 'deleted user' ? 'Former member' : nameOf(a))}</span>`
    : `<a class="nm" href="/u/${encodeURIComponent(a.username)}">${you ? 'You' : esc(nameOf(a))}</a>`;

  /* ---------------- how warm a thread is ---------------- */
  const heat = t => {
    const s = Date.now() - at(t.last_post_at);
    return t.locked ? 'out' : t.pinned ? 'lamp' : s < DAY_MS ? 'hot' : s < 7 * DAY_MS ? 'warm' : 'cool';
  };
  const icon = (h, i = 0) => h === 'lamp' ? `<span class="ic lamp" aria-hidden="true"><img src="${pic('lantern')}" alt="" width="240" height="360"></span>`
    : `<span class="ic ${h}" style="--i:${i}" aria-hidden="true"><img src="${pic('fire-' + (h === 'out' ? 'out' : h === 'new' ? 'new' : 'lit'))}" alt="" width="420" height="250">${h === 'hot' || h === 'warm' ? '<i class="fl"></i>' : ''}${h === 'out' ? '<i class="sm"></i><i class="sm b"></i>' : ''}</span>`;

  /* ---------------- categories ---------------- */
  const CAT_COLORS = { general: '#a996ff', arcade: '#ff8a6b', minecraft: '#3ee6a6', meta: '#ffd84a' };
  const PALETTE = ['#a996ff', '#ff8a6b', '#3ee6a6', '#ffd84a', '#7cc8ff', '#ff8fc0'];
  let cats = [];
  const loadCats = () => api('/categories').then(d => { cats = d.categories || []; return cats; }, () => cats);
  const catColor = c => CAT_COLORS[c.slug] || PALETTE[Math.max(0, cats.indexOf(c)) % PALETTE.length];
  const catOf = t => cats.find(c => c.id === t.category_id);
  const chip = t => { const c = catOf(t); return c ? `<a class="ct" href="/forum/?category=${encodeURIComponent(c.slug)}" style="--c:${catColor(c)}">${esc(c.name)}</a>` : ''; };
  const flags = t => (t.poll ? `<span class="fx pl">Poll${t.poll.voters ? ', ' + plural(t.poll.voters, 'vote') : ''}</span>` : '') + (t.pinned ? '<span class="fx">Pinned</span>' : '') + (t.locked ? '<span class="fx">Locked</span>' : '');

  /* ---------------- new since the last visit, in this browser only ---------------- */
  const seen = (() => {
    const v = store.get('visit') || {}, now = Date.now();
    // A visit ends after half an hour of silence.
    if (!v.at || now - v.at > 30 * 60e3) v.base = v.at || 0;
    v.at = now; v.seen = v.seen || {};
    for (const k of Object.keys(v.seen)) if (v.seen[k] < (v.base || 0)) delete v.seen[k];
    store.set('visit', v);
    return {
      base: v.base || 0,
      isNew: t => !!v.base && at(t.last_post_at) > v.base && at(t.last_post_at) > (v.seen[t.id] || 0),
      mark: t => { v.seen[t.id] = Math.max(Date.now(), at(t.last_post_at)); store.set('visit', v); },
      since: () => { const d = new Date(v.base), n = Date.now() - v.base; return n < DAY_MS && d.getDate() === new Date().getDate() ? 'earlier today' : n < 6 * DAY_MS ? 'on ' + DAY[d.getDay()] : 'on ' + date(d); },
    };
  })();

  /* ---------------- the hillside ---------------- */
  const L = {fire:[50.0,81.53,0.99],seats:[[43.89,69.68,0.897],[56.3,69.57,0.895],[36.39,72.98,0.959],[63.84,72.89,0.958]],named:13,pin:[32.05,77.28,0.908],spots:[[40.4,57.0,0.68],[58.3,41.9,0.51],[62.9,51.3,0.65],[39.9,39.5,0.48],[48.0,31.8,0.38],[50.6,37.9,0.47],[61.2,28.5,0.36],[36.5,26.6,0.35],[21.5,55.7,0.68],[81.2,56.3,0.67],[20.0,43.2,0.5],[78.3,37.8,0.48],[74.7,30.3,0.37],[12.7,23.2,0.2],[94.5,33.6,0.39],[105.2,8.9,0.24],[5.6,16.2,0.36],[-19.8,23.3,0.28],[8.6,12.8,0.25],[118.3,20.2,0.27],[25.2,39.0,0.4],[15.7,16.1,0.19],[6.9,36.5,0.4],[73.4,21.4,0.34],[79.9,30.9,0.29],[116.0,2.1,0.18],[23.7,25.2,0.2],[44.3,32.7,0.29],[87.4,10.9,0.18],[43.3,25.4,0.35],[-5.8,11.3,0.25],[80.9,13.2,0.24],[16.6,18.2,0.26],[80.3,14.0,0.25],[-9.6,10.6,0.24],[49.5,63.6,0.72],[83.8,26.0,0.37],[107.7,17.0,0.34],[48.5,13.1,0.19],[73.5,26.9,0.2],[-1.3,11.2,0.25],[101.9,12.1,0.35],[-13.3,11.5,0.25],[73.0,57.7,0.69],[114.9,23.2,0.2],[119.2,29.6,0.29],[17.4,47.2,0.52],[6.9,46.5,0.53],[102.7,56.9,0.7],[77.9,15.2,0.26],[50.8,19.8,0.26],[46.6,42.6,0.5],[19.8,20.7,0.27],[-11.8,23.9,0.36],[-6.1,57.7,0.7],[70.2,47.9,0.54],[5.4,30.3,0.48],[44.9,29.1,0.36],[96.1,18.0,0.19],[39.3,19.5,0.2],[93.7,43.2,0.51],[82.5,16.3,0.34],[80.9,13.0,0.18],[87.2,13.8,0.19],[50.6,23.8,0.27],[94.7,15.5,0.26],[21.0,49.8,0.54],[34.4,36.3,0.46],[20.2,48.9,0.63],[57.9,16.9,0.26],[52.8,49.4,0.61],[0.8,13.1,0.26],[-6.3,19.2,0.36],[61.5,21.2,0.27],[20.8,17.7,0.2],[66.1,16.9,0.18],[44.9,51.0,0.62],[38.4,16.8,0.24],[41.1,49.6,0.53],[91.4,33.2,0.29],[107.2,12.3,0.26],[54.9,36.8,0.47],[1.5,29.1,0.45],[34.6,7.3,0.18],[79.7,45.8,0.52],[87.5,23.6,0.28],[110.5,18.7,0.27],[100.6,8.4,0.18],[70.3,13.0,0.26],[74.7,21.7,0.2],[39.9,12.3,0.19],[88.7,31.4,0.39],[70.5,22.8,0.34],[18.0,14.1,0.24],[62.9,31.7,0.29],[65.1,12.5,0.26],[-7.4,17.3,0.19],[30.6,21.2,0.27],[104.1,18.8,0.27],[41.0,18.3,0.25],[59.5,18.6,0.19],[29.3,15.1,0.24],[19.4,9.9,0.17],[31.0,48.0,0.53],[49.2,58.9,0.69],[103.6,12.2,0.34],[16.8,11.0,0.18],[30.8,36.4,0.47],[15.5,15.9,0.25],[2.1,10.7,0.24],[1.1,61.2,0.72],[-10.4,26.3,0.28],[52.3,28.1,0.36],[-15.0,7.9,0.18],[86.5,37.5,0.47],[30.2,33.6,0.38],[57.0,28.1,0.2],[46.9,21.7,0.2],[47.4,17.8,0.25],[23.9,22.2,0.34],[31.2,25.3,0.28],[-22.9,27.6,0.21],[40.9,62.3,0.72],[78.5,22.6,0.35],[62.7,17.5,0.27],[-11.1,49.8,0.55],[-8.6,39.3,0.51],[2.3,16.1,0.19],[106.4,36.1,0.5],[14.9,29.0,0.29],[27.7,8.5,0.19],[69.3,9.7,0.24],[101.5,27.1,0.28],[73.2,14.3,0.18],[80.7,52.2,0.64],[3.7,39.6,0.52],[67.4,29.6,0.37],[51.6,51.8,0.55],[39.8,30.5,0.37],[3.0,17.4,0.27],[74.3,35.7,0.49],[14.1,62.6,0.72],[36.0,31.0,0.37],[91.5,22.6,0.27],[-5.8,28.3,0.21],[-1.1,36.9,0.5],[93.7,21.7,0.2],[104.2,5.2,0.18],[98.3,20.7,0.27],[32.9,26.0,0.35],[25.5,26.9,0.36],[0.3,11.7,0.35],[94.9,24.3,0.38],[25.6,55.3,0.68],[17.4,28.8,0.21],[59.4,16.0,0.18],[17.1,21.7,0.36],[39.0,49.0,0.61],[42.7,52.7,0.65],[33.9,17.2,0.25],[104.2,16.2,0.2],[105.1,26.8,0.39],[45.4,23.5,0.33],[29.9,16.7,0.25],[98.8,14.8,0.19],[39.1,29.6,0.28],[56.9,29.1,0.28],[83.3,43.3,0.51],[108.1,31.0,0.29],[88.1,23.5,0.2],[-4.6,27.8,0.28],[9.1,29.1,0.21],[96.0,48.8,0.64],[58.0,60.5,0.71],[-16.9,37.1,0.39],[93.7,19.6,0.27],[35.6,34.9,0.45],[31.8,28.5,0.21],[10.0,32.4,0.29],[28.6,31.2,0.29],[74.8,23.7,0.35],[99.1,6.9,0.18],[-1.9,12.2,0.18],[-5.8,38.2,0.4],[38.1,21.3,0.26],[59.7,35.9,0.39],[-0.0,26.9,0.28],[57.9,24.9,0.34],[9.8,26.9,0.38],[33.8,15.9,0.24],[70.1,31.9,0.46],[86.4,14.0,0.25],[-6.9,24.9,0.38],[-12.1,10.5,0.19],[0.9,48.1,0.65],[-4.8,15.5,0.34],[104.4,29.4,0.48],[98.6,36.4,0.49],[55.3,33.0,0.38],[41.7,22.0,0.27],[53.1,16.6,0.25],[70.7,18.6,0.19],[17.9,18.0,0.34],[-4.6,32.5,0.47],[33.9,30.1,0.28],[67.7,10.4,0.25],[58.2,48.9,0.62],[1.0,30.7,0.46],[86.3,18.0,0.19],[96.5,59.5,0.71],[43.8,39.8,0.4],[-12.4,33.9,0.29],[65.8,24.7,0.2],[5.6,10.8,0.34],[114.7,27.5,0.29]]}, HATS = ['helm', 'straw', 'leaf', 'crown', 'beanie'], EYES = [[24.63, 45.35], [38.71, 45.35]];
  // Everybody has one potato, and it stays the same everywhere.
  const potato = a => hash((a && a.username) || 'nobody') % HATS.length;
  function figure(a, i, mine) {
    const s = L.seats[i];
    return `<span class="fg${s[0] > 50 ? ' r' : ''}" data-u="${esc((a && a.username) || '')}" style="left:${s[0]}%;top:${s[1]}%;--s:${s[2]};--k:${potato(a)};--i:${i}"><span class="bd" aria-hidden="true"><i class="im"></i>${EYES.map(([x, y]) => `<i class="ey" style="left:${x}%;top:${y}%"></i>`).join('')}</span><button type="button" class="hit" data-act="hi" aria-label="Say hello to ${mine ? 'your' : esc(nameOf(a)) + '’s'} potato"></button></span>`;
  }
  // Small talk only. The potatoes stand for real people, so they never speak about a thread or for anybody.
  const TALK = {
    hot: ['Sit down, there’s room.', 'Mine’s burnt. I like it burnt.', 'Who ate the last one?', 'Psst. Pass the mug.', 'Another log? Another log.'],
    warm: ['Getting chilly. Got a log?', 'Move closer, it’s warmer here.', 'I’ll stay a bit longer.', 'Shh. Listen to it crackle.'],
    cool: ['I’m only resting my eyes.', 'It’s still warm if you hold your hands close.'],
    new: ['Ready when you are.', 'Take your time.', 'One line is plenty.', 'Who’s got the matches?'],
  };
  let ti = 0, tt;
  function talk(f, m, ms = 2300) {
    const c = f.closest('.camp'), b = $('.sy', c), k = $('.hit', f).getBoundingClientRect(), o = c.getBoundingClientRect();
    $$('.fg.hi', c).forEach(x => x.classList.remove('hi')); void f.offsetWidth; f.classList.add('hi'); b.textContent = m;
    const w = b.offsetWidth, x = k.left + k.width / 2 - o.left, l = Math.max(8, Math.min(o.width - w - 8, x - w / 2));
    b.style.left = l + 'px'; b.style.top = k.top - o.top - 6 + 'px'; b.style.setProperty('--a', Math.max(14, Math.min(w - 14, x - l)) + 'px'); b.classList.add('on');
    clearTimeout(tt); tt = setTimeout(() => { b.classList.remove('on'); f.classList.remove('hi'); }, ms);
  }
  const SPARK = [[0, 0], [-.5, .9], [.45, 1.7], [.15, 2.4], [-.25, 3.1], [.6, 3.7]];
  const hill = k => `<picture><source media="(max-width:599px)" srcset="${pic('hill-' + k + '-phone')}"><img class="pi${k === 'fire' ? ' lit' : ''}" src="${pic('hill-' + k)}" alt=""></picture>`;
  // fires: the other threads, newest first. They are a picture of the list, and the list is what the keyboard and screen readers use.
  function camp({ h, folk = [], fires = [], pin, c = '', label = '', me }) {
    return `<div class="camp ${c}" data-h="${h}">${label}<div class="sky" aria-hidden="true"><i></i><i></i><b></b></div><div class="plate"><div class="side a" aria-hidden="true"></div><div class="side b" aria-hidden="true"></div><div aria-hidden="true">${hill('night')}${h === 'out' ? '' : hill('fire')}</div>
      ${fires.length > L.named ? '<canvas class="dots" aria-hidden="true"></canvas><canvas class="dots b" aria-hidden="true"></canvas>' : ''}<div class="near" aria-hidden="true">${fires.slice(0, L.named).map((t, i) => { const s = L.spots[i], q = heat(t); return `<a class="sp ${q}" tabindex="-1" href="/forum/thread/?id=${t.id}" style="left:${s[0]}%;top:${s[1]}%;--s:${s[2]};--i:${i}"><i class="gl"></i>${icon(q, i)}<em>${esc(cut(t.title, 70))}</em></a>`; }).join('')}${pin ? `<a class="pinl" tabindex="-1" href="/forum/thread/?id=${pin.id}" style="left:${L.pin[0]}%;top:${L.pin[1]}%"><i class="gl"></i><img src="${pic('lantern')}" alt=""><em>${esc(cut(pin.title, 70))}</em></a>` : ''}</div>
      <div class="folk">${folk.slice(0, 4).map((a, i) => figure(a, i, me && a === me)).join('')}</div>
      <div class="bon" aria-hidden="true" style="left:${L.fire[0]}%;top:${L.fire[1]}%"><i class="hal"></i>${(h === 'out' ? ['out'] : h === 'new' ? ['new', 'on'] : ['on']).map(k => `<img class="pt ${k}" src="${pic('fire-' + (k === 'on' ? 'lit' : k))}" alt="">`).join('')}<i class="fl"></i>${SPARK.map(([x, d], i) => `<i class="sk" style="--x:${x};--d:${d}s;--n:${i}"></i>`).join('')}<i class="sm"></i><i class="sm b"></i><i class="sm c"></i></div></div><div class="earth" aria-hidden="true"></div><span class="sy" role="status"></span></div>`;
  }
  // Small lights far up the hill, one for every thread after the first dozen.
  function lights(rest) {
    const cs = $$('.dots', view); if (!cs.length) return;
    const list = rest.slice(L.named), free = ([x, y]) => !(x < 3 || x > 97 || x > 22 && x < 36 && y > 28 && y < 56 || x > 65 && x < 78 && y > 32 && y < 58 || Math.abs(x - 50) < 13 && y > 44);
    const pts = L.spots.slice(L.named).filter(free).sort((p, q) => q[2] - p[2]);
    cs.forEach((c, k) => {
      const w = c.offsetWidth, h = c.offsetHeight, r = Math.min(2, devicePixelRatio || 1), g = c.getContext('2d'); if (!w || !g) return;
      c.width = w * r; c.height = h * r; g.scale(r, r); g.globalCompositeOperation = 'lighter';
      list.slice(0, pts.length).forEach((t, i) => {
        if (i % 2 !== k) return;
        const q = heat(t), b = q === 'out' ? 0 : q === 'cool' ? .62 : 1; if (!b) return;
        const [px, py, s] = pts[i], X = px * w / 100, Y = py * h / 100, z = w / 22 * s, G = g.createRadialGradient(X, Y, 0, X, Y, z * .85), a = Math.max(1.1, z * (q === 'cool' ? .095 : .17));
        G.addColorStop(0, `rgba(255,160,70,${.75 * b})`); G.addColorStop(1, 'rgba(255,110,40,0)'); g.fillStyle = G; g.fillRect(X - z, Y - z, 2 * z, 2 * z);
        g.fillStyle = `rgba(255,${q === 'cool' ? 170 : 225},${q === 'cool' ? 90 : 140},${b})`; g.beginPath(); g.ellipse(X, Y - a, a, a * 1.7, 0, 0, 7); g.fill();
      });
    });
  }
  function flare() {
    const c = $('.end .camp', view) || $('.camp', view); if (!c) return;
    c.dataset.h = 'hot'; c.classList.remove('flare'); void c.offsetWidth; c.classList.add('flare');
  }
  /* pictures rest while they are out of sight, and eyes follow the pointer or wander */
  let wired;
  function wire(rest = []) {
    if (wired) wired.abort(); wired = new AbortController(); const sg = { signal: wired.signal };
    const io = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '40px' });
    $$('.camp, .rws, .lg', view).forEach(e => io.observe(e));
    lights(rest); let rt; addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => lights(rest), 200); }, sg);
    const camps = $$('.camp', view), hover = matchMedia('(hover: hover)').matches;
    const look = (x, y) => camps.forEach(c => { c.style.setProperty('--lx', x.toFixed(2)); c.style.setProperty('--ly', y.toFixed(2)); }); look(0, .5);
    let raf = 0; if (hover) addEventListener('pointermove', e => { if (raf || !moving()) return; raf = requestAnimationFrame(() => { raf = 0; const c = camps.find(x => !x.classList.contains('off')); if (!c) return; const b = $('.bon', c).getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top + 60, d = Math.hypot(x, y) || 1, k = Math.min(1, d / 200); look(x / d * k, y / d * k); }); }, { ...sg, passive: true });
    const W = [[-.8, .3], [.8, .3], [0, .7], [-.3, -.6], [.5, .6]]; let i = 0; const id = hover ? 0 : setInterval(() => { if (moving() && !document.hidden) look(...W[i++ % 5]); }, 2900);
    wired.signal.addEventListener('abort', () => { io.disconnect(); clearInterval(id); });
  }

  /* ---------------- windows, messages, menus ---------------- */
  let from;
  WIN.addEventListener('click', e => { if (e.target === WIN) WIN.close(); });
  WIN.addEventListener('close', () => { const b = from && from.isConnected ? from : $('h1', view); from = null; if (b) b.focus({ preventScroll: true }); });
  function win(title, html, src) {
    if (!WIN.open) from = src || document.activeElement;
    WIN.innerHTML = `<div class="wh"><h2 id="winh">${title}</h2><button type="button" class="x" data-c aria-label="Close">${IC.x}</button></div><div class="bdy">${html}</div>`;
    if (!WIN.open) WIN.showModal();
    $$('[data-c]', WIN).forEach(x => { x.onclick = () => WIN.close(); });
  }
  // Asks for one line, then does the work while the window stays open, so that a refusal can be read there.
  function ask({ title, intro, label, go, min, max, src, run }) {
    win(title, `${intro}<form novalidate><label for="rs">${label}<span id="rc">0 of ${max}</span></label><textarea id="rs" maxlength="${max}" rows="3" aria-describedby="re rc"></textarea><p class="err" id="re" role="alert"></p><div class="rowq"><button class="fb a">${go}</button><button type="button" class="fb q" data-c>Not now</button></div></form>`, src);
    const i = $('#rs', WIN), e = $('#re', WIN), b = $('form .fb.a', WIN); i.focus();
    i.oninput = () => { $('#rc', WIN).textContent = `${i.value.length} of ${max}`; e.textContent = ''; i.removeAttribute('aria-invalid'); };
    $('form', WIN).onsubmit = async ev => {
      ev.preventDefault(); if (b.disabled) return;
      const v = i.value.replace(/\s+/g, ' ').trim();
      if (v.length < min) { e.textContent = `A few more words, please. At least ${min} letters.`; i.setAttribute('aria-invalid', 'true'); i.focus(); return; }
      b.disabled = true; b.textContent = 'Sending'; e.textContent = '';
      try { await run(v); WIN.close(); } catch (x) { e.textContent = x.message; b.disabled = false; b.textContent = go; }
    };
  }
  let to;
  function toast(m, act) {
    TOAST.innerHTML = `<span>${esc(m)}</span>${act ? `<button type="button">${esc(act[0])}</button>` : ''}`; TOAST.classList.toggle('ac1', !!act);
    if (act) $('button', TOAST).onclick = () => { TOAST.classList.remove('on'); act[1](); };
    TOAST.classList.add('on'); clearTimeout(to); to = setTimeout(() => TOAST.classList.remove('on', 'ac1'), act ? 6500 : 3000);
  }
  // After a refusal: what happened, and where to go from there.
  const problem = e => e.safety ? 'You can read, but you can’t write just now. <a href="/account/#safety">See why, and what you can do</a>' : e.status === 404 ? 'This was deleted or hidden while you were writing. Copy your text if you want to keep it.' : e.status === 401 ? 'You’re not signed in any more. Your text is still here. Sign in on another tab, then send it again. <a href="/account/#login" target="_blank" rel="noopener">Sign in</a>' : esc(e.message);

  /* ---------------- the text box ---------------- */
  const FMT = [['b', 'Bold', 'bold'], ['i', 'Italic', 'ital'], ['a', 'Link', 'link'], ['q', 'Quote', 'quote'], ['l', 'List', 'list'], ['c', 'Code', 'code'], ['p', 'Picture', 'pic']];
  const editor = (id, label, value = '', rows = 4, holder = label) => `<div class="ed" data-ed="${id}"><div class="eh"><div class="wp" role="group" aria-label="View"><button type="button" data-v="w" aria-pressed="true">Write</button><button type="button" data-v="p" aria-pressed="false">Preview</button></div><div class="tb" role="toolbar" aria-label="Formatting">${FMT.map(([f, n, i], k) => `<button type="button" data-f="${f}" aria-label="${n}" title="${n}"${k ? ' tabindex="-1"' : ''}>${IC[i]}</button>`).join('')}</div></div>
    <label class="vh" for="ta-${id}">${label}</label><textarea id="ta-${id}" rows="${rows}" maxlength="10000" placeholder="${holder}" aria-describedby="df-${id} er-${id}">${esc(value)}</textarea><ul class="mn" id="mn-${id}" role="listbox" aria-label="People" hidden></ul><div class="pv md" hidden></div><div class="ef"><p class="df" id="df-${id}"></p></div><input type="file" class="fp" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden><p class="er" id="er-${id}" role="alert"></p></div>`;
  function insert(ta, f) {
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e);
    const put = (t, a, b) => { ta.focus(); ta.setRangeText(t, s, e, 'end'); if (a != null) ta.setSelectionRange(s + a, s + b); ta.dispatchEvent(new Event('input', { bubbles: true })); };
    const wrap = (m, ph) => { const x = sel || ph; put(m + x + m, m.length, m.length + x.length); };
    const lines = (m, ph) => { const pre = s && v[s - 1] !== '\n' ? '\n' : '', x = (sel || ph).split('\n').map(l => m + l).join('\n'); put(pre + x, pre.length + m.length, pre.length + x.length); };
    ({ b: () => wrap('**', 'bold'), i: () => wrap('*', 'italic'), q: () => lines('> ', 'quote'), l: () => lines('- ', 'first thing'), c: () => sel.includes('\n') ? put('```\n' + sel + '\n```') : wrap('`', 'code'), a: () => { const x = sel || 'words'; put(`[${x}](https://)`, x.length + 3, x.length + 11); } })[f]();
  }
  /* names: the people in this thread first, then a search among public profiles */
  function wireNames(ta, box, known) {
    let n = 0, timer; const hide = () => { box.hidden = true; ta.removeAttribute('aria-activedescendant'); };
    const show = l => { box.hidden = !l.length; box.innerHTML = l.slice(0, 5).map((u, i) => `<li role="option" id="${box.id}-${i}" data-u="${esc(u.username)}" aria-selected="${!i}">${avatar(u)}<b>${esc(nameOf(u))}</b> @${esc(u.username)}</li>`).join(''); l.length ? ta.setAttribute('aria-activedescendant', box.id + '-0') : ta.removeAttribute('aria-activedescendant'); };
    const take = u => { const s = ta.selectionStart, b = ta.value.slice(0, s).replace(/@[a-z0-9_]*$/i, '@' + u + ' '); ta.value = b + ta.value.slice(s); ta.setSelectionRange(b.length, b.length); hide(); ta.focus(); ta.dispatchEvent(new Event('input', { bubbles: true })); };
    ta.setAttribute('aria-controls', box.id);
    ta.addEventListener('input', () => {
      const m = /(?:^|[\s(])@([a-z0-9_]{1,30})$/i.exec(ta.value.slice(0, ta.selectionStart)), my = ++n; clearTimeout(timer); if (!m) return hide();
      const q = m[1].toLowerCase(), near = known().filter(u => u.username.startsWith(q) || nameOf(u).toLowerCase().startsWith(q)); show(near);
      if (q.length > 1 && near.length < 5) timer = setTimeout(async () => { try { const d = await call('/api/profile/search?q=' + encodeURIComponent(q)); if (my === n) show([...near, ...(d.users || []).filter(u => u.username && !near.some(x => x.username === u.username))]); } catch { /* names are a help, not a need */ } }, 250);
    });
    ta.addEventListener('keydown', e => {
      if (box.hidden) return; const o = [...box.children], i = o.findIndex(x => x.getAttribute('aria-selected') === 'true');
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const j = (i + (e.key === 'ArrowDown' ? 1 : -1) + o.length) % o.length; o.forEach((x, k) => x.setAttribute('aria-selected', k === j)); ta.setAttribute('aria-activedescendant', o[j].id); }
      else if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey || e.key === 'Tab') { e.preventDefault(); take(o[i].dataset.u); }
      else if (e.key === 'Escape') { e.stopPropagation(); hide(); }
    });
    box.addEventListener('mousedown', e => e.preventDefault()); box.addEventListener('click', e => { const l = e.target.closest('li'); if (l) take(l.dataset.u); });
    ta.addEventListener('blur', () => setTimeout(hide, 150));
    if (ta.form) ta.form.addEventListener('submit', () => { n++; clearTimeout(timer); hide(); });
  }
  // Made smaller here first, which also leaves out where and when a photo was taken. A GIF goes as it is, so that it still moves.
  async function small(f) {
    if (f.type === 'image/gif') return f; let img;
    try { img = await createImageBitmap(f, { imageOrientation: 'from-image' }); } catch { throw new Error('This browser can’t open that picture. Try a JPG or PNG.'); }
    const k = Math.min(1, 1800 / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k)); c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); img.close();
    const as = (type, q) => new Promise(ok => c.toBlob(ok, type, q)); let b = await as('image/webp', .86); if (!b || b.type !== 'image/webp') b = await as(f.type === 'image/png' ? 'image/png' : 'image/jpeg', .88); if (b && b.size > 4e6) b = await as('image/jpeg', .8);
    if (!b) throw new Error('This browser can’t open that picture. Try a JPG or PNG.'); return b;
  }
  async function upload(f) {
    const b = await small(f), d = new FormData(), t = legacyToken(); d.append('file', b, 'picture'); let r, j = null;
    try { r = await fetch('/api/forum/pictures', { method: 'POST', credentials: 'include', headers: t ? { Authorization: 'Bearer ' + t } : {}, body: d }); j = await r.json().catch(() => null); } catch { throw new Error('The picture didn’t get through. Check your connection and try again.'); }
    if (r.ok && j && j.url) return j.url; const e = new Error((j && j.error) || 'The picture didn’t get through. Try again in a minute.'); e.status = r.status; e.safety = j && j.safety; throw e;
  }
  function wireEditor(id, { known = () => [], onInput = () => {} } = {}) {
    const ed = $(`[data-ed="${id}"]`, view), ta = $('textarea', ed), pv = $('.pv', ed), tb = $('.tb', ed), er = $('.er', ed), df = $('.df', ed);
    const grow = () => { ta.style.height = 'auto'; ta.style.height = Math.min(520, ta.scrollHeight + 4) + 'px'; };
    const mode = p => { $$('.wp button', ed).forEach(b => b.setAttribute('aria-pressed', (b.dataset.v === 'p') === p)); if (p) { pv.style.minHeight = ta.offsetHeight + 'px'; pv.innerHTML = ta.value.trim() ? md(ta.value.trim()) : '<p>Nothing to show yet.</p>'; } ta.hidden = p; pv.hidden = !p; tb.style.visibility = p ? 'hidden' : ''; };
    $$('.wp button', ed).forEach(b => { b.onclick = () => mode(b.dataset.v === 'p'); });
    tb.addEventListener('click', e => { const b = e.target.closest('button'); if (b && b.dataset.f === 'p') pick.click(); else if (b) insert(ta, b.dataset.f); });
    tb.addEventListener('keydown', e => { const b = $$('button', tb), i = b.indexOf(document.activeElement), j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: b.length - 1 }[e.key]; if (j == null) return; e.preventDefault(); const n = b[(j + b.length) % b.length]; b.forEach(x => { x.tabIndex = -1; }); n.tabIndex = 0; n.focus(); });
    wireNames(ta, $('.mn', ed), known);
    // Pictures: chosen, pasted or dropped. A line in the text holds the place while one is on its way.
    const pick = $('.fp', ed); let on = 0;
    const swap = (a, b) => { const i = ta.value.indexOf(a); if (i < 0) return; const s = ta.selectionStart, e = ta.selectionEnd, d = b.length - a.length; ta.value = ta.value.slice(0, i) + b + ta.value.slice(i + a.length); ta.setSelectionRange(s > i ? Math.max(i, s + d) : s, e > i ? Math.max(i, e + d) : e); ta.dispatchEvent(new Event('input', { bubbles: true })); };
    async function pictures(files) {
      const l = [...files].filter(f => /^image\//.test(f.type)).slice(0, 6); if (!l.length) return; fail(''); mode(false);
      for (const f of l) {
        const hold = `(picture ${Date.now().toString(36)}${on++} is on its way)`, s = ta.selectionStart, pre = s && ta.value[s - 1] !== '\n' ? '\n' : '';
        ta.setRangeText(pre + hold + '\n', s, ta.selectionEnd, 'end'); ta.dispatchEvent(new Event('input', { bubbles: true })); ed.dataset.busy = '1';
        try { const url = await upload(f); swap(hold, `![${(f.name || '').replace(/\.[a-z0-9]+$/i, '').replace(/[\[\]()_*`~<>\s]+/g, ' ').trim().slice(0, 60) || 'picture'}](${url})`); }
        catch (e) { swap(hold + '\n', ''); swap(hold, ''); fail(problem(e)); break; } finally { delete ed.dataset.busy; }
      }
    }
    pick.addEventListener('change', () => { pictures(pick.files); pick.value = ''; });
    ta.addEventListener('paste', e => { const l = [...(e.clipboardData && e.clipboardData.files || [])]; if (l.some(f => /^image\//.test(f.type))) { e.preventDefault(); pictures(l); } });
    ed.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); ed.classList.add('over'); } });
    ed.addEventListener('dragleave', () => ed.classList.remove('over'));
    ed.addEventListener('drop', e => { ed.classList.remove('over'); if (!e.dataTransfer.files.length) return; e.preventDefault(); pictures(e.dataTransfer.files); });
    ta.addEventListener('input', () => { grow(); fail(''); const left = 10000 - ta.value.length; df.textContent = left < 1000 ? `${left} characters left` : ''; onInput(ta.value); });
    ta.addEventListener('keydown', e => { if (!(e.ctrlKey || e.metaKey) || e.altKey) return; if (e.key === 'Enter') { e.preventDefault(); ta.form.requestSubmit(); } const f = { b: 'b', i: 'i', k: 'a' }[e.key.toLowerCase()]; if (f) { e.preventDefault(); insert(ta, f); } });
    const fail = html => { er.innerHTML = html; html ? ta.setAttribute('aria-invalid', 'true') : ta.removeAttribute('aria-invalid'); };
    grow();
    return { ta, fail, write: () => mode(false), note: m => { if (10000 - ta.value.length >= 1000) df.textContent = m; }, grow };
  }
  const drafts = me => { const k = id => `draft:${me.id || me.name}:${id}`; return { get: id => { const d = store.get(k(id)); return d && Date.now() - d.t < 30 * DAY_MS ? d : {}; }, set: (id, d) => store.set(k(id), d && (d.body || d.title) ? { ...d, t: Date.now() } : null) }; };
  // One send at a time, with the button saying so.
  async function sending(button, work) { const w = button.textContent; button.disabled = true; button.textContent = 'Sending'; try { return await work(); } finally { button.disabled = false; button.textContent = w; } }

  function go(el, focus = true) {
    const nav = $('header.nav'), y = el.getBoundingClientRect().top + scrollY - (nav ? nav.offsetHeight : 60) - 18;
    scrollTo({ top: y, behavior: moving() ? 'smooth' : 'instant' }); if (focus) el.focus({ preventScroll: true });
  }
  document.addEventListener('click', e => { const b = e.target.closest('#forum [data-act="hi"]'); if (!b) return; const l = TALK[b.closest('.camp').dataset.h] || TALK.warm; talk(b.closest('.fg'), l[ti++ % l.length]); });

  return { $, $$, esc, md, root, view, WIN, IC, api, call, session, member, plural, answers, at, date, ago, time, quiet, cut, plain, nameOf, isGone, avatar, person, heat, icon, loadCats, cats: () => cats, catOf, catColor, chip, flags, seen, camp, figure, talk, flare, wire, win, ask, toast, problem, editor, wireEditor, drafts, sending, go, moving, DAY_MS };
})();

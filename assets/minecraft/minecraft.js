/* The Minecraft page: who is in, the portals, asking to build, linking a name, and a world of your own.
   Words live in minecraft/index.html; this file draws the pictures and keeps both up to date. */
(() => {
  'use strict';
  const HOST = 'mc.cartofia.com';
  const DISCORD = 'https://discord.gg/2uPuU3zyWW';
  const IMG = '/assets/minecraft/';
  const EVERY = 15000;          // how often the worlds are asked for, while the page is visible
  const PATIENCE = 10000;       // give up on one answer after this long
  const WAIT = 'Give it a minute or two.';
  const root = document.getElementById('mc');
  if (!root) return;
  const $ = (s, e = root) => e.querySelector(s);
  const $$ = (s, e = root) => [...e.querySelectorAll(s)];
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const moves = () => !calm.matches;
  /* Anything the server or a person wrote goes in as text: T() leaves a marked empty span in the markup, put() fills it. */
  const said = [];
  const T = s => { s = String(s); let i = said.indexOf(s); if (i < 0) i = said.push(s) - 1; return `<span data-t="${i}"></span>`; };
  const put = (el, html) => { el.innerHTML = html; $$('[data-t]', el).forEach(n => { n.textContent = said[n.dataset.t]; }); };
  const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    x: svg('<path d="M5 5l14 14M19 5 5 19"/>'), tick: svg('<path d="M5 12.500l4.500 4.500L19 7"/>'), copy: svg('<use href="#mc-copy"/>'),
    sun: svg('<circle cx="12" cy="12" r="4.200"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300 7 7M17 17l1.700 1.700M18.700 5.300 17 7M7 17l-1.700 1.700"/>'),
    moon: svg('<path d="M20 14.500A8.500 8.500 0 0 1 9.500 4a8.500 8.500 0 1 0 10.500 10.500z"/>'), key: svg('<circle cx="8" cy="15" r="4.500"/><path d="M11.300 11.700 20 3M16 7l3 3"/>'),
    hand: svg('<path d="M7 11V6.500a1.500 1.500 0 0 1 3 0V11M10 10.500V4.500a1.500 1.500 0 0 1 3 0v6M13 10.500V6a1.500 1.500 0 0 1 3 0v6M16 9.500a1.500 1.500 0 0 1 3 0V14a7 7 0 0 1-7 7c-3 0-4.700-1.300-6-4l-1.700-3.400a1.500 1.500 0 0 1 2.600-1.400L8 14"/>'),
  };

  /* ------------------------------------------------------------------ the pictures
     Positions in per cent, measured when the pictures were drawn. */
  const GEO = {
    eyes: [[23.16, 65.2], [54.69, 67.45]], eye: 14.21, ratio: .9118, lid: [11.082, 50.948, 55.687],
    ownEyes: [[25.71, 65.71], [53.44, 67.82]], ownEye: 12.1, ownRatio: .96875,
    hole: [11.02, 16.25, 77.96, 69.78], stairs: [[33.59, 85.74], [44.53, 73.09], [55.47, 60.45], [66.41, 47.81]], stairsRatio: 3.5436,
  };
  /* One entry is one portal. people: [which of the five, where it stands] */
  const WORLDS = [
    { id: 'public', name: 'Public world', where: 'in the public world', lids: [['public-lid-shut', 'shut']],
      lamps: [[74.56, 38.69], [25.01, 82.11], [51.61, 84.01]],
      people: [[2, 35.92, 48.8], [4, 66.19, 45.22], [0, 47.52, 49.1], [1, 17.91, 47.25], [3, 54.8, 50.15]],
      hi: ['Plenty of room. Come and build.', 'Hello? Anyone?'] },
    { id: 'main', name: 'Main', where: 'on Main', lids: [['main-lid-half', 'half'], ['main-lid-peek', 'peek'], ['main-lid-half-lit', 'halflit'], ['main-lid-shut', 'shut']],
      lamps: [[72.41, 17.38], [38.95, 40.4], [31.46, 40.86], [25.01, 82.11], [51.61, 84.01]],
      people: [[1, 42.48, 49.27], [3, 56.24, 49.9], [4, 51.11, 49.18], [0, 74.56, 45.73], [2, 22.78, 47.87]],
      hi: ['Come in, the gate’s open.', 'It’s just us. Come in.'] },
  ];
  const W = id => WORLDS.find(w => w.id === id);
  const file = (n, lazy, alt = '') => `<img src="${IMG}${n}.webp" alt="${alt}" decoding="async"${lazy ? ' loading="lazy"' : ''}>`;
  const duo = (n, small, large, sizes, lazy, cls = '') => `<img${cls ? ` class="${cls}"` : ''} src="${IMG}${n}-${small}.webp" srcset="${IMG}${n}-${small}.webp ${small}w, ${IMG}${n}-${large}.webp ${large}w" sizes="${sizes}" alt="" decoding="async"${lazy ? ' loading="lazy"' : ''}>`;
  /* Sharp phones (3 dots per pixel) get the same small files as the others: it still looks crisp and is half the weight. */
  const SHARP = '(max-width: 599px) and (min-resolution: 2.5dppx)';
  const GIANT = `(min-width: 900px) 46vw, ${SHARP} 190px, 300px`;
  const person = (k, i, x, y) => `<i class="pp" style="--k:${k};--n:${i};left:${x}%;top:${y}%"><span>${file('people', true)}</span></i>`;
  const pupils = (eyes, size) => eyes.map(([x, y]) => `<i class="pup" style="--es:${size};left:${x}%;top:${y}%"></i>`).join('');
  const zzz = [0, 1, 2].map(i => `<i class="zz" style="--i:${i}" aria-hidden="true">z</i>`).join('');
  const cloud = (k, cls, style) => `<div class="cloud ${cls}" aria-hidden="true" style="${style}"><span>${file('cloud-' + k, true)}</span></div>`;
  const landscape = lazy => duo('land-off', 1200, 2400, `(min-width: 900px) 2000px, ${SHARP} 390px, 600px`, lazy) + duo('land-on', 1200, 2400, `(min-width: 900px) 2000px, ${SHARP} 390px, 600px`, lazy, 'lit');
  const sky = lazy => `<div class="sky" aria-hidden="true"><div class="s night stars"><i></i><i></i></div><div class="s dawn"></div><div class="s day"></div><div class="s fog"></div></div><div class="orb moon" aria-hidden="true">${file('moon', lazy)}</div><div class="orb sun" aria-hidden="true">${file('sun', lazy)}</div>`;
  const fog = [[1, 10, -10, .2, -120], [2, 8, -1, 3.2, 140], [1, 11, -3.5, -.6, 130], [0, 7, -6.5, 3.4, -150], [0, 8, 2, 1.2, 120], [1, 9, -4.5, 5.2, 150]]
    .map(([k, w, l, b, o], i) => cloud(k, 'f', `left:calc(var(--gx) + var(--u)*${l});bottom:calc(var(--foot) + var(--u)*${b});width:calc(var(--u)*${w});--off:${o}%;--d:${18 + i * 4}s`)).join('') + '<div class="earth" aria-hidden="true"></div>';
  const giant = (w, sizes, lazy) => `<div class="giant"><div class="bod" aria-hidden="true">${duo(w.id + '-off', 600, 1000, sizes, lazy)}${duo(w.id + '-on', 600, 1000, sizes, lazy, 'lit')}${pupils(GEO.eyes, GEO.eye)}${w.lids.map(([n, c]) => `<img class="lid ${c}" src="${IMG}${n}.webp" alt="" loading="lazy" style="left:${GEO.lid[0]}%;top:${GEO.lid[1]}%;width:${GEO.lid[2]}%">`).join('')}${w.lamps.map(([x, y], i) => `<i class="glow" style="--i:${i};left:${x}%;top:${y}%"></i>`).join('')}</div>${zzz}<button class="poke" type="button" data-act="poke"></button><span class="say" role="status"></span></div>`;

  function paint() {
    const [front, back] = WORLDS;
    $('[data-scene=hero]').innerHTML = `${sky()}${cloud(1, 'c', 'left:70%;top:3%;width:calc(var(--u)*4.2);--d:34s')}<div class="land" aria-hidden="true">${landscape()}</div>
      <button class="far" type="button" data-world="${back.id}" data-st="look" data-act="toportal"><span class="fi">${duo(back.id + '-off', 600, 1000, '(min-width: 900px) 260px, 150px')}${duo(back.id + '-on', 600, 1000, '(min-width: 900px) 260px, 150px', false, 'lit')}${pupils(GEO.eyes, GEO.eye)}</span>${zzz}<span class="lab">${back.name}<b data-short="${back.id}"></b></span></button>
      ${giant(front, GIANT)}<span class="lab pl">${front.name}<b data-short="${front.id}"></b></span>${fog}`;
    $$('[data-scene=portal]').forEach(v => {
      const [x, y, w, h] = GEO.hole;
      v.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
      v.innerHTML = `${sky(true)}${cloud(0, 'c', 'left:4%;top:6%;width:calc(var(--u)*3.4);--d:28s')}<div class="land" aria-hidden="true">${landscape(true)}</div>${giant(W(v.dataset.world), `(min-width: 900px) 36vw, (min-width: 600px) 30vw, ${SHARP} 190px, 230px`, true)}${fog}`;
    });
    $$('.stone').forEach(s => { s.innerHTML = duo('portal', 700, 1100, `(min-width: 600px) 48vw, ${SHARP} 230px, 345px`, true); });
    $('.stair').innerHTML = duo('stairs', 1320, 2640, `(min-width: 900px) 230vw, ${SHARP} 430px, 650px`, true);
    const nw = 74 / .0436, nh = nw / GEO.stairsRatio;
    $$('.how li').forEach((li, i) => {
      const [x, y] = GEO.stairs[i];
      li.style.setProperty('--x', ((x / 100 * 34 - 17 + 7.44) / 14.88 * 100).toFixed(2));
      li.style.setProperty('--y', y);
      $('.nb', li).innerHTML = `<img src="${IMG}stairs-1320.webp" alt="" loading="lazy" style="width:${nw}px;left:${37 - x / 100 * nw}px;top:${37 - y / 100 * nh}px">`;
    });
    $('.end .land').innerHTML = duo('land-off', 1200, 2400, `(min-width: 900px) 1700px, ${SHARP} 390px, 600px`, true);
    $$('.tagp .pp span, .rul .pp span, .line .pp span').forEach(s => { s.innerHTML = file('people', true); });
  }

  /* ------------------------------------------------------------------ what is going on in the worlds */
  const now = Object.fromEntries(WORLDS.map(w => [w.id, { state: 'look', players: null }]));
  let hub = null, asked = false, misses = 0;
  const phase = id => {
    const { state, players } = now[id];
    if (state === 'look' || state === 'asleep' || state === 'waking') return state;
    if (state !== 'awake') return 'lost';
    return players === null ? 'awake' : players ? 'people' : 'empty';
  };
  const count = id => phase(id) === 'people' ? now[id].players : 0;
  const isUp = id => ['people', 'empty', 'awake'].includes(phase(id));
  const short = id => ({ look: '', people: count(id) + ' playing', empty: 'nobody in', awake: 'awake', asleep: 'asleep', waking: 'waking up', lost: 'can’t tell' }[phase(id)]);
  const line = id => ({
    look: 'If it’s asleep, it wakes up when you walk in.',
    people: count(id) === 1 ? 'One person is in right now.' : `${count(id)} people are in right now.`,
    empty: 'It’s awake, and nobody is in. Be the first.',
    awake: 'It’s awake. We can’t see how many are in.',
    asleep: `It’s asleep. Walk through the portal and it wakes up. ${WAIT}`,
    waking: `Somebody just walked in, so it’s waking up. ${WAIT}`,
    lost: 'We can’t tell right now if it’s awake. It wakes up when you walk in, so try it.',
  }[phase(id)]);
  const total = () => WORLDS.reduce((n, w) => n + count(w.id), 0);
  const blind = () => asked && hub === null && WORLDS.every(w => phase(w.id) === 'lost');
  const unseen = () => WORLDS.filter(w => ['lost', 'awake'].includes(phase(w.id)));      /* we don't know how many are in there */
  function headline() {
    if (blind()) return 'We can’t see<br>the worlds';
    const n = total();
    if (n) return n === 1 ? '1 person<br>is playing' : `${n} people<br>are playing`;
    return hub === true ? 'The hub<br>is open' : hub === false ? 'The hub<br>is closed' : !asked || unseen().length ? 'One hub,<br>two worlds' : 'Nobody’s in<br>right now';
  }
  function summary() {
    if (blind()) return 'We can’t tell right now who’s in. The server may still be up, so try joining.';
    if (hub === false) return 'It isn’t answering right now, so joining may not work. Try again in a few minutes.';
    const busy = WORLDS.filter(w => count(w.id)), dark = unseen(), any = hub === true ? '<b>It’s always on,</b> so join any time.' : 'Join any time.';
    if (busy.length > 1) return busy.map((w, i) => i ? `${count(w.id)} ${w.where}` : `<b>${count(w.id)} ${w.where}</b>`).join(', ') + '.';
    if (busy.length && dark.length) return `<b>${count(busy[0].id)} ${busy[0].where}.</b> We can’t see right now who’s ${dark[0].where}.`;
    if (busy.length) return `${total() === 1 ? 'They’re' : 'They’re all'} <b>${busy[0].where}.</b> ${busy[0].id === 'main' ? 'Walk in and watch.' : 'Come and join in.'}`;
    if (WORLDS.some(w => ['asleep', 'waking'].includes(phase(w.id)))) return `${any} A sleeping world wakes when you walk in.`;
    return `${any} ${dark.length ? 'We can’t see right now who’s in.' : 'Be the first one in.'}`;
  }
  const setHTML = (el, html) => { if (el.innerHTML !== html) el.innerHTML = html; };
  const setText = (el, text) => { if (el.textContent !== text) el.textContent = text; };

  const views = id => $$(`[data-world="${id}"]`);
  const scenes = id => views(id).filter(v => !v.matches('.far'));
  const timers = {};
  const later = (id, f, ms) => (timers[id] ||= []).push(setTimeout(f, ms));
  const still = id => { (timers[id] || []).forEach(clearTimeout); timers[id] = []; };
  const lids = (id, cls) => scenes(id).forEach(v => $$('.lid', v).forEach(l => l.classList.toggle('s', !!cls && l.classList.contains(cls))));
  const lamps = (id, on) => scenes(id).forEach(v => $$('.glow', v).forEach((g, i) => g.classList.toggle('l', on(i))));
  const pop = v => { v.classList.remove('pop'); void v.offsetWidth; v.classList.add('pop'); };
  const dawnFrom = {};

  /* move every picture of a world from the old state to the new one */
  function show(id, before) {
    const w = W(id), p = phase(id), up = isUp(id), wasUp = ['people', 'empty', 'awake'].includes(before);
    views(id).forEach(v => {
      v.dataset.st = p;
      v.classList.toggle('up', up);
      if (v.matches('.far')) { v.setAttribute('aria-label', `${w.name}${short(id) ? ', ' + short(id) : ''}. Go to its portal`); return; }
      const poke = $('.poke', v);
      poke.hidden = p === 'lost' || p === 'look';
      poke.setAttribute('aria-label', up ? `Say hello to ${w.name}` : `Poke ${w.name} while it sleeps`);
      const here = $$('.bod .pp', v), want = Math.min(count(id), w.people.length);
      here.slice(want).forEach(x => x.remove());
      for (let i = here.length; i < want; i++) $('.bod', v).insertAdjacentHTML('beforeend', person(w.people[i][0], i, w.people[i][1], w.people[i][2]));
      if (p !== before) $('.say', v).classList.remove('on');
      if (up && !wasUp && before !== 'look') pop(v);
    });
    $$(`[data-short="${id}"]`).forEach(e => setText(e, short(id)));
    $$(`[data-line="${id}"]`).forEach(e => setText(e, line(id)));
    if (p === before) return;
    still(id);
    lamps(id, () => false);
    lids(id, '');
    views(id).forEach(v => v.style.setProperty('--dawn', 0));
    if (p === 'waking') {
      dawnFrom[id] ||= Date.now();
      const step = () => {                     /* the sun climbs slowly, and only comes up when the server says it is awake */
        const s = (Date.now() - dawnFrom[id]) / 1000;
        views(id).forEach(v => v.style.setProperty('--dawn', (Math.min(1, s / 80) * .9).toFixed(3)));
        lamps(id, i => s > 70 - i * 14);
        lids(id, moves() && s % 26 < 4 ? '' : id === 'main' ? 'half' : '');
        later(id, step, 500);
      };
      step();
    } else {
      dawnFrom[id] = 0;
      if (up && before === 'waking') { const v = scenes(id).find(x => !x.classList.contains('off')); if (v) talk(v, 'Morning. Come on in.', 3200); }
      if (up && !wasUp && moves()) { lids(id, 'halflit'); later(id, () => lids(id, ''), 260); }
    }
  }

  function render(before) {
    WORLDS.forEach(w => show(w.id, before[w.id]));
    setHTML($('#mcHead'), headline());
    setHTML($('#mcStatus'), summary());
    setText($('#mcSign'), hub === true ? 'The hub is always open' : 'One address for everything');
    const lost = blind() || hub === false;
    if ($('#mcAgain').hidden === lost) { $('#mcAgain').hidden = !lost; $('.pubw .sign .mb').classList.toggle('a', !lost); $('.pubw .sign .mb').classList.toggle('q', lost); }
    $('#mcHelp').hidden = !lost;
  }

  async function getJSON(url, options = {}, patience = PATIENCE) {
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), patience);
    try {
      const response = await fetch(url, { cache: 'no-store', credentials: 'include', signal: stop.signal, ...options });
      const data = await response.json().catch(() => ({}));
      return { ok: response.ok, status: response.status, data: data && typeof data === 'object' ? data : {} };
    } catch (_) {
      return { ok: false, status: 0, data: {} };
    } finally { clearTimeout(t); }
  }
  const whole = n => Number.isInteger(n) && n >= 0 ? n : null;
  const STATES = ['awake', 'asleep', 'waking'];

  let looking = null, lastLook = 0;
  function look() {
    return looking ||= (async () => {
      const slow = asked ? 0 : setTimeout(() => { if (!asked) setText($('#mcStatus'), 'Still looking. The server is slow to answer.'); }, 4000);
      const { ok, data } = await getJSON('/api/minecraft/worlds');
      const answer = ok && Array.isArray(data.worlds) ? data : null;
      clearTimeout(slow);
      lastLook = Date.now();
      if (!answer && asked && ++misses < 2) return;           /* one missed answer is no news yet */
      if (answer) misses = 0;
      const before = Object.fromEntries(WORLDS.map(w => [w.id, phase(w.id)]));
      asked = true;
      hub = typeof answer?.hub?.open === 'boolean' ? answer.hub.open : null;
      WORLDS.forEach(w => {
        const got = answer?.worlds.find(x => x && x.id === w.id);
        now[w.id] = { state: STATES.includes(got?.state) ? got.state : 'unknown', players: whole(got?.players) };
      });
      render(before);
      if (answer) setText($('#mcFine'), `Last looked at ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. `);
    })().finally(() => { looking = null; });
  }

  async function version() {
    const { ok, data } = await getJSON('/api/minecraft/info');
    if (ok && typeof data.version === 'string' && data.version) setText($('#mcVersion'), `Main reports Java Edition ${data.version}. `);
  }

  /* ------------------------------------------------------------------ poking, eyes, blinking */
  let talkTimer;
  function talk(view, words, ms = 1900) {
    $$('.say.on').forEach(s => s.classList.remove('on'));
    const s = $('.say', view);
    s.textContent = words;
    s.classList.add('on');
    clearTimeout(talkTimer);
    talkTimer = setTimeout(() => s.classList.remove('on'), ms);
  }
  const MURMUR = ['Mmf. Walk in and I’ll get up.', 'Is it morning?', 'Zzz. Who’s there?'];
  let murmur = 0;
  function poke(button) {
    const v = button.closest('[data-world]'), id = v.dataset.world, p = phase(id);
    if (p === 'asleep') {
      lids(id, 'peek');
      talk(v, MURMUR[murmur++ % MURMUR.length], 2200);
      setTimeout(() => phase(id) === 'asleep' && lids(id, ''), 1500);
    } else if (p === 'waking') talk(v, 'I’m up, I’m up.');
    else if (isUp(id)) { talk(v, W(id).hi[count(id) ? 0 : 1]); pop(v); }
  }
  function gaze(v, x, y) {
    const w = $('.bod', v).offsetWidth * GEO.eye / 100 * .21;
    v.style.setProperty('--px', (x * w).toFixed(1) + 'px');
    v.style.setProperty('--py', (y * w).toFixed(1) + 'px');
  }
  function liven() {
    const all = $$('.pubw, .vw'), hover = matchMedia('(hover: hover)').matches;
    const rest = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle('off', !e.isIntersecting)), { rootMargin: '30px' });
    $$('.pubw, .vw, .link, .rul, .end').forEach(e => rest.observe(e));
    all.forEach(v => gaze(v, -.7, .5));
    let frame = 0;
    if (hover) addEventListener('pointermove', e => {
      if (frame || !moves()) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        all.forEach(v => {
          if (v.classList.contains('off')) return;
          const b = $('.bod', v).getBoundingClientRect(), x = e.clientX - (b.left + b.width * .39), y = e.clientY - (b.top + b.height * .66), d = Math.hypot(x, y) || 1, k = Math.min(1, d / 220);
          gaze(v, x / d * k, y / d * k);
        });
      });
    }, { passive: true });
    const LOOKS = [[-.8, .6], [.7, .1], [0, .8], [-.6, -.5], [-.2, .7]];
    let n = 0;
    all.forEach((v, j) => setInterval(() => {
      if (!moves() || document.hidden || v.classList.contains('off') || !v.classList.contains('up')) return;
      const lid = $('.lid.shut', v);
      lid.classList.add('s');
      setTimeout(() => lid.classList.remove('s'), 130);
      if (!hover) gaze(v, ...LOOKS[n++ % LOOKS.length]);
    }, 3700 + j * 450));
  }

  /* ------------------------------------------------------------------ small things */
  let toastTimer;
  function toast(words) {
    const t = $('#mcToast');
    t.textContent = words;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 2800);
  }
  async function copy(button) {
    const text = button.dataset.copy, label = $('[data-l]', button);
    let ok = true;
    try { await navigator.clipboard.writeText(text); }
    catch (_) {
      const t = document.createElement('textarea');
      t.value = text;
      t.style.cssText = 'position:fixed;opacity:0';
      document.body.append(t);
      t.select();
      try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      t.remove();
      button.focus({ preventScroll: true });
    }
    label.textContent = ok ? 'Copied' : 'Copy';
    toast(ok ? `Copied ${text}` : `Copying didn’t work. The address is ${text}`);
    if (ok && isUp('public') && button.closest('.pubw')) talk($('.pubw'), 'See you in the hub.');
    setTimeout(() => { label.textContent = 'Copy'; }, 2200);
  }
  function ago(stamp) {
    const d = new Date(stamp), s = (Date.now() - d) / 1000;
    if (!stamp || isNaN(d)) return '';
    const u = (n, w) => `${n} ${w}${n === 1 ? '' : 's'} ago`;
    return s < 90 ? 'just now' : s < 5400 ? u(Math.round(s / 60), 'minute') : s < 129600 ? u(Math.round(s / 3600), 'hour') : s < 2592000 ? u(Math.round(s / 86400), 'day') : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
  }
  /* The API's own sentences are shown as they are. Technical ones get plain words, with the original underneath. */
  function plain(status, raw) {
    const s = String(raw || '');
    if (status === 401) return { text: 'You’ve been signed out. Sign in again and try once more.', signin: true };
    if (status === 0) return { text: 'No answer from the site. Check your connection and try again.' };
    if (!s || /controller|HTTPConnection|Max retries|Errno|timed? ?out|refused|^HTTP \d/i.test(s)) return { text: 'The world controls can’t be reached right now. Your world is safe. Try again in a few minutes.', detail: s };
    return { text: s };
  }
  const problem = ({ text, detail, signin }) => `<p class="err" role="alert">${T(text)}</p>${signin ? '<p><a class="txt" href="/account/#login">Sign in</a></p>' : ''}${detail ? `<details><summary>Technical details</summary><code>${T(detail)}</code></details>` : ''}`;

  const win = $('#mcWin');
  let opener;
  function openWin(title, body) {
    if (!win.open) opener = document.activeElement;
    put(win, `<div class="wh"><h2 id="mcWinTitle">${title}</h2><button class="x" type="button" data-act="close" aria-label="Close">${ICON.x}</button></div><div class="bdy">${body}</div>`);
    if (!win.open) win.showModal();
  }
  win.addEventListener('click', e => { if (e.target === win) win.close(); });
  win.addEventListener('close', () => {
    if (win.open) return;
    const back = opener?.isConnected ? opener : opener?.dataset?.act && $(`[data-act="${opener.dataset.act}"]`);
    back?.focus?.({ preventScroll: true });
    opener = null;
  });

  /* ------------------------------------------------------------------ who are you */
  let member = null, linkedName = '', askedAt = 0, staff = false;       /* member: true, false, or null when the site can't tell */
  const hasAsked = () => Date.now() - askedAt < 600000;                 /* the server takes one request every ten minutes */
  const token = () => { try { return sessionStorage.getItem('oidc_access_token') || localStorage.getItem('oidc_access_token'); } catch (_) { return null; } };
  const auth = () => token() ? { Authorization: 'Bearer ' + token() } : {};

  function askButton() {
    const had = $('#mcAsk').contains(document.activeElement);
    $('#mcAsk').innerHTML = staff ? '' : member === null
      ? `<a class="mb q" href="${DISCORD}" target="_blank" rel="noopener noreferrer">${ICON.hand}Ask to build, on Discord</a>` : member
      ? `<button class="mb q" type="button" data-act="ask">${hasAsked() ? ICON.tick + 'You have asked' : ICON.hand + 'Ask to build on Main'}</button>`
      : `<a class="mb q" href="/account/#login">${ICON.hand}Sign in to ask to build</a>`;
    if (had) $('#mcAsk .mb')?.focus({ preventScroll: true });
  }
  const NAME = /^[A-Za-z0-9_]{1,16}$/;
  function ask() {
    askButton();
    if (hasAsked()) {
      return openWin('You have asked', `<p>The site took your request. It goes to the admins as a Discord message. This page can’t see whether it got there or whether it has been read, and the answer won’t show up here.</p><p>Until then you can walk in and watch. You can ask again after ten minutes. Heard nothing for a few days? <a class="txt" href="${DISCORD}" target="_blank" rel="noopener noreferrer">Ask on Discord</a></p><div class="rowq"><button class="mb q" type="button" data-act="close">All right</button></div>`);
    }
    openWin('Ask to build on Main', `<p>Building on Main is for allowed players only. Your request goes to the admins on Discord, with your Cartofia name and what you write here.</p><p>Just want to watch? You don’t have to ask, walk right in.</p>
      <form id="mcAskForm" novalidate><label for="mcName">Your Minecraft name</label><input id="mcName" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="mcNameErr"><div id="mcNameErr" aria-live="polite"></div>
      <label for="mcNote">What would you like to build?<span id="mcLeft">0 of 400</span></label><textarea id="mcNote" maxlength="400" rows="3" aria-describedby="mcLeft"></textarea><div id="mcAskErr" aria-live="polite"></div>
      <div class="rowq"><button class="mb a" id="mcSend">Send</button><button class="mb q" type="button" data-act="close">Not now</button></div></form>`);
    $('#mcName').value = linkedName;
    $('#mcName').oninput = e => { e.target.removeAttribute('aria-invalid'); $('#mcNameErr').innerHTML = ''; };
    $('#mcNote').oninput = e => { $('#mcLeft').textContent = `${e.target.value.length} of 400`; };
    $('#mcAskForm').onsubmit = sendAsk;
  }
  async function sendAsk(e) {
    e.preventDefault();
    const name = $('#mcName'), send = $('#mcSend'), err = $('#mcAskErr'), who = name.value.trim(), text = $('#mcNote').value.trim();
    if (send.disabled) return;
    if (!NAME.test(who)) {
      $('#mcNameErr').innerHTML = '<p class="err">That isn’t a Minecraft name. Use letters, numbers and _, up to 16.</p>';
      name.setAttribute('aria-invalid', 'true');
      return name.focus();
    }
    send.disabled = true;
    send.textContent = 'Sending';
    err.innerHTML = '';
    const r = await getJSON('/api/minecraft/request-access', { method: 'POST', headers: { 'Content-Type': 'application/json', ...auth() }, body: JSON.stringify({ note: `I would like to build on Main. My Minecraft name is ${who}.${text ? ' ' + text : ''}` }) }, 25000);
    if (!win.open || !send.isConnected) { if (r.ok) { askedAt = Date.now(); askButton(); } return; }
    if (r.ok) {
      if (/already have access/i.test(r.data.message || '')) { staff = true; askButton(); win.close(); return toast('You already have access.'); }
      askedAt = Date.now();
      ask();
      return $('.bdy .mb').focus();
    }
    send.disabled = false;
    send.textContent = 'Send';
    const wait = /wait (\d+)s/i.exec(r.data.error || '');
    put(err, r.status === 429 && wait ? `<p class="err">You asked a short while ago. You can ask again in ${Math.ceil(wait[1] / 60)} minute${wait[1] > 60 ? 's' : ''}.</p>`
      : problem(r.status >= 500 ? { text: 'Your message wasn’t sent. Try again in a few minutes, or ask on Discord.' } : plain(r.status, r.data.error)));
  }

  /* linking a Minecraft name: the same steps as on the account page */
  let pending = '';
  function showLink(data) {
    linkedName = data.linked ? String(data.name || '') : '';
    pending = data.linked ? '' : data.pending || '';
    $('#mcLink').classList.toggle('linked', !!linkedName);
    $('#mcTag').textContent = linkedName || 'Who is this?';
    $('#mcLinkTitle').textContent = linkedName ? 'That’s you in there' : 'Your name in the game';
    if (linkedName) put($('#mcLinkText'), `Your Cartofia account and <b>${T(linkedName)}</b> belong together. To change that, ask an admin.`);
    $('#mcLinkAct').hidden = !!linkedName;
    $('#mcLinkAct').innerHTML = `<button class="mb q" type="button" data-act="link">${pending ? 'Finish linking' : 'Link my name'}</button>`;
  }
  const linkCall = body => getJSON('/api/minecraft/link', body ? { method: 'POST', headers: { 'X-Cartofia-Link': '1', 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}, 20000);
  function linkWin(error = '') {
    openWin(pending ? 'Is this you?' : 'Link your name', pending
      ? `<p>The game says this code belongs to <b>${T(pending)}</b>.</p><p>Look at the message in the game. If the Cartofia name there is yours, type <span class="cmd">/cartofialink confirm</span>. Then finish here.</p><form id="mcLinkForm"><div id="mcLinkErr" aria-live="polite">${error}</div><div class="rowq"><button class="mb a">Finish</button><button class="mb q" type="button" data-act="relink">Use another code</button></div></form>`
      : `<p>In the game, type <span class="cmd">/cartofialink</span>. You get a private code that lasts three minutes. Don’t show it to anyone.</p><form id="mcLinkForm" novalidate><label for="mcCode">Your code<span>16 letters and numbers</span></label><input id="mcCode" maxlength="16" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="mcLinkErr"><div id="mcLinkErr" aria-live="polite">${error}</div><div class="rowq"><button class="mb a">Check the code</button></div></form>`);
    ($('#mcCode') || $('#mcLinkForm .mb')).focus();
    $('#mcLinkForm').onsubmit = async e => {
      e.preventDefault();
      const go = $('#mcLinkForm .mb.a'), code = $('#mcCode')?.value.trim();
      if (go.disabled) return;
      const say = t => { put($('#mcLinkErr'), t); $('#mcCode')?.focus(); };
      if (!pending && !/^[a-f0-9]{16}$/i.test(code)) return say('<p class="err">A code has 16 characters: the numbers 0 to 9 and the letters a to f.</p>');
      go.disabled = true;
      const r = await linkCall(pending ? { action: 'finish', name: pending } : { action: 'pair', code });
      if (!win.open || !go.isConnected) return;
      go.disabled = false;
      if (!r.ok) return say(problem(r.status >= 500 && !r.data.error ? { text: 'Minecraft can’t check the code right now. Try again later.' } : plain(r.status, r.data.error)));
      showLink(r.data);
      if (!r.data.linked) return linkWin();
      opener = null;
      win.close();
      $('#mcLinkTitle').focus({ preventScroll: true });
      toast(`Linked to ${linkedName}`);
    };
  }

  /* ------------------------------------------------------------------ the part for some members only
     The server decides who gets it. Its words and buttons are in a file of their own, loaded for them alone. */
  let mine = null;
  async function loadMine() {
    const r = await getJSON('/api/minecraft/servers/me', { headers: auth() }, 15000);
    if (!r.ok || (!r.data.server && !r.data.can_create)) return;
    try {
      mine = (await import('/assets/minecraft/own.js?v=1')).start($('#mcOwn'), r.data, { $, $$, T, put, getJSON, auth, ago, plain, problem, file, pupils, ICON, GEO, IMG, WAIT });
    } catch (_) { put($('#mcOwn'), `<div class="priv"><div class="in">${problem({ text: 'Part of this page didn’t load. Reload the page to try again.' })}</div></div>`); }
  }

  /* ------------------------------------------------------------------ the forum's Minecraft corner */
  async function news() {
    const r = await getJSON('/api/forum/threads?category=minecraft&limit=6'), list = Array.isArray(r.data.threads) ? r.data.threads : [];
    if (!r.ok) { $('#mcNotes').innerHTML = '<li class="none">We can’t load these right now. They’re all on the forum.</li>'; return; }
    const five = [2, 4, 0, 1, 3];
    put($('#mcNotes'), list.slice(0, 6).map((t, i) => {
      const n = whole(t.reply_count) || 0;
      return `<li style="--r:${[-1.2, 1.4, -.8, 1, -1.5, .7][i]}deg"><a href="/forum/thread/?id=${encodeURIComponent(t.id)}"><b>${T(t.title)}</b><small>${T(t.author?.display_name || 'Somebody')}, ${ago(t.last_post_at || t.created_at)}. ${n === 1 ? '1 reply' : n ? n + ' replies' : 'No replies yet'}</small><span class="stamp" aria-hidden="true"><i class="pp" style="--k:${five[i % 5]};--n:${i}"><span>${file('people', true)}</span></i></span></a></li>`;
    }).join('') || '<li class="none">Nothing here yet. Show what you’ve built.</li>');
  }

  /* ------------------------------------------------------------------ start */
  const ACT = {
    again(b) { b.textContent = 'Looking'; misses = 2; look().then(() => { b.textContent = 'Look again'; if (blind()) toast('Still nothing. We’ll keep looking.'); }); },
    poke, ask, link: () => linkWin(), relink() { pending = ''; linkWin(); }, close: () => win.close(),
    toportal() {
      const h = $('#p-' + WORLDS[1].id), bar = document.querySelector('header')?.offsetHeight || 0;
      scrollTo({ top: h.closest('.port').getBoundingClientRect().top + scrollY - bar - 14, behavior: moves() ? 'smooth' : 'auto' });
      h.focus({ preventScroll: true });
    },
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b || b.disabled) return;
    if (b.dataset.copy) copy(b);
    else (ACT[b.dataset.act] || mine?.act[b.dataset.act])?.(b);
  });

  paint();
  liven();
  look();
  setInterval(() => { if (!document.hidden) { look(); mine?.refresh(); } }, EVERY);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - lastLook > EVERY) { look(); mine?.refresh(); } });
  const near = window.cartofiaSite?.whenNear;
  if (near) { near($('#mcNews'), news); near($('.fine'), version); } else { news(); version(); }

  (window.cartofiaSite?.identity || Promise.resolve(null)).then(async me => {
    member = me ? me.authenticated === true : null;
    askButton();
    if (member === null) return;                 /* the link to the account page stays */
    if (!member) {
      $('#mcLinkAct').innerHTML = '<a class="mb q" href="/account/#login">Sign in to link it</a>';
      return;
    }
    const [control, link, console_] = await Promise.all([getJSON('/api/minecraft/control-status', { headers: auth() }), linkCall(), getJSON('/api/minecraft/console'), loadMine()]);
    if (link.ok) showLink(link.data);
    staff = control.ok && control.data.authorized === true;
    if (staff) askButton();
    const links = [staff && '<a class="keeper" href="/admin/#minecraft">' + ICON.key + 'Start and stop are in Admin</a>', console_.ok && '<a class="keeper" href="/minecraft/console/">' + ICON.key + 'Server console</a>'].filter(Boolean);
    if (links.length) { $('#mcStaff').innerHTML = `<div class="rowq">${links.join('')}</div>`; $('#mcStaff').hidden = false; }
  });
})();

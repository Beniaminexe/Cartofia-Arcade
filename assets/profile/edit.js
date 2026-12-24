/*
  Edit mode of your own profile. The page itself is the preview: every change shows on it at once,
  and nothing is sent before Save.

  Save sends, in this order and only what changed: picture, sky picture, words and colour and privacy
  (PUT /api/profile/me), then trophies, sky and wall (PUT /api/profile/me/showcases).
  When one step fails, edit mode stays open, and Save goes on from there.
*/
import {$, $$, S, root, esc, num, moving, call, G, HUE, hue, SKY, skyArt, face, gameImg, IC, say, keepToast} from '/assets/profile/core.js?v=5';
import * as T from '/assets/profile/trophies.js?v=5';
import {hold} from '/assets/profile/windows.js?v=5';

const ED = $('#pf-ed'), html = document.documentElement;
const side = matchMedia('(min-width:900px), (max-height:500px) and (min-width:640px)');
const css = new Promise((ok, no) => {
  const l = Object.assign(document.createElement('link'), {rel: 'stylesheet', href: '/assets/profile/edit.css?v=5'});
  l.onload = ok;
  l.onerror = () => { l.remove(); no(Error('edit.css')); };
  document.head.append(l);
});
const TABS = [['pic', 'Picture'], ['words', 'Words'], ['hue', 'Colour'], ['sky', 'Sky'], ['shelf', 'Trophies'], ['wall', 'Wall'], ['eyes', 'Privacy']];
const FIGS = {crown: 'Crown', fries: 'Fries', sack: 'Sack', sprout: 'Sprout', tractor: 'Tractor', wedge: 'Wedge'};
const fig = k => `/arcade/rummy/art/avatars/${k}.svg`;
const TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];
let was, tab, from = '', io, kept = null, files, picked, saving = false;
const copy = o => JSON.parse(JSON.stringify(o));
const dirty = () => !!was && JSON.stringify(was) !== JSON.stringify(S.p);

/* ---------------- pictures ---------------- */
const canvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
const blob = (c, type, q) => new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(Error('canvas')), type, q));
/* Makes a big photo small enough to load quickly. This also leaves out what a phone writes into a photo, such as the place. */
async function ready(file, max, limit) {
  const mb = Math.round(limit / 1048576);
  if (!TYPES.includes(file.type)) throw Error('That kind of file doesn’t work here. Use a PNG, JPG, GIF or WEBP picture.');
  const start = file.type === 'image/webp' ? new TextDecoder('latin1').decode(await file.slice(0, 64).arrayBuffer()) : '';
  if (file.type === 'image/gif' || start.includes('ANIM') || start.includes('VP8X') && start.charCodeAt(20) & 2) { // moving pictures stay as they are
    if (file.size > limit) throw Error(`That picture is too big. Moving ones can be up to ${mb} MB.`);
    return file;
  }
  let bmp;
  try { bmp = await createImageBitmap(file); } catch { throw Error('We can’t open that picture. Try another one.'); }
  const k = Math.min(1, max / Math.max(bmp.width, bmp.height)), c = canvas(Math.max(1, Math.round(bmp.width * k)), Math.max(1, Math.round(bmp.height * k)));
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close();
  let b = await blob(c, file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp', .88);
  if (b.size > limit) b = await blob(c, 'image/jpeg', .8);
  if (b.size > limit) throw Error(`That picture is too big. It can be up to ${mb} MB.`);
  return b;
}
/* One of the potato people, painted on the colours that are chosen now. */
async function paintFig(k) {
  const img = new Image();
  img.src = fig(k);
  await img.decode();
  const n = 512, c = canvas(n, n), x = c.getContext('2d'), [, a, b] = hue(S.p.theme), g = x.createRadialGradient(n / 2, n * .3, 0, n / 2, n * .3, n * .76);
  g.addColorStop(0, a);
  g.addColorStop(.62, b);
  g.addColorStop(1, '#2a1a4a');
  x.fillStyle = g;
  x.fillRect(0, 0, n, n);
  const w = n * .94, h = w * (img.naturalHeight / img.naturalWidth || 1);
  x.drawImage(img, (n - w) / 2, n * .03, w, h);
  return blob(c, 'image/webp', .9);
}

/* ---------------- the tabs ---------------- */
const op = (cls, name, value, on, inside, words, type = 'radio', extra = '', style = '') => `<label class="op ${cls}"><input type="${type}" name="${name}" value="${esc(value)}"${on ? ' checked' : ''}${extra}><span class="f"${style ? ` style="${style}"` : ''}>${inside}</span>${words ? `<em>${words}</em>` : ''}</label>`;
const tog = (k, on, words) => `<button type="button" class="tog" role="switch" aria-checked="${on}" data-tg="${k}">${words}<i></i></button>`;
const upload = (name, words, note) => `<label class="upl"><input type="file" name="${name}" accept="${TYPES.join(',')}"><span class="f">${IC.up}<span><b>${words}</b><small>${note}</small></span></span></label>`;
const PANE = {
  pic: () => `${upload('picf', 'Choose a picture', 'PNG, JPG, GIF or WEBP. Square ones fit best.')}<h3>Or one of these</h3><div class="opts" role="radiogroup" aria-label="Picture">${op('av', 'pic', 'now', picked === 'now', `<span style="background:linear-gradient(135deg,var(--a1),var(--a2))">${face(was.avatar, S.p.name)}</span>`, was.avatar ? 'As it was' : 'Initials')}${files.own ? op('av', 'pic', 'own', picked === 'own', `<span>${face(files.own.url, S.p.name)}</span>`, 'Yours') : ''}${Object.keys(FIGS).map(k => op('av', 'pic', k, picked === k, `<span><img class="fg" src="${fig(k)}" alt=""></span>`, FIGS[k])).join('')}</div>`,
  words: () => [['name', 'Name', 50, 1], ['tag', 'One line under your name', 150, 1], ['bio', 'About you', 2000, 0]].map(([k, l, m, one]) => `<div class="fld"><label for="pf-e-${k}">${l}<span id="pf-c-${k}">${S.p[k].length} of ${num(m)}</span></label>${one ? `<input type="text" id="pf-e-${k}" data-w="${k}" maxlength="${m}" value="${esc(S.p[k])}" autocomplete="off" aria-describedby="pf-c-${k}">` : `<textarea id="pf-e-${k}" data-w="${k}" maxlength="${m}" rows="5" aria-describedby="pf-c-${k}">${esc(S.p[k])}</textarea>`}${k === 'name' ? '<p class="err" id="pf-e-err" role="alert" hidden>Your page needs a name.</p>' : ''}</div>`).join(''),
  hue: () => `<div class="opts three" role="radiogroup" aria-label="Colour">${Object.entries(HUE).map(([k, [n, a, b]]) => op('co', 'hue', k, S.p.theme === k, '', n, 'radio', '', `--c1:${a};--c2:${b}`)).join('')}</div><p class="hint after">It also colours small things on the rest of the site, for you only.</p>`,
  sky: () => `<div class="opts three" role="radiogroup" aria-label="Sky">${Object.keys(SKY).filter(k => k !== 'photo' || S.p.banner).map(k => op('sk', 'sky', k, S.p.sky === k, skyArt(k, S.p.banner), SKY[k])).join('')}</div><h3>A sky of your own</h3>${upload('skyf', S.p.banner ? 'Choose another picture' : 'Choose a picture', 'A wide one works best. Up to 8 MB.')}`,
  shelf() {
    const n = T.wonAll().length;
    if (!n) return '<p class="hint">Trophies you win will wait here, ready for the shelf.</p>';
    if (!S.p.shelf) return `${tog('auto', true, 'Choose the best for me')}<p class="hint">Your ${n === 1 ? 'one trophy' : Math.min(T.PLACES, n) + ' rarest'}, with the rarest in the middle. The shelf changes by itself as you win more. Turn this off to place them yourself.</p>`;
    const s = S.p.shelf, i0 = T.pick.place, games = [...new Set(T.wonAll().map(i => T.BY[i].game))], l = T.ranked(T.wonAll()).filter(i => !from || T.BY[i].game === from), c = s[i0], at = Math.max(0, l.indexOf(c));
    return `${tog('auto', false, 'Choose the best for me')}
    <div class="plc"><div class="pls" role="radiogroup" aria-label="Which place">${[1, 0, 2, 3, 4, 5, 6].map(i => `<label class="pc${i < 3 ? ' up' : ''}"><input type="radio" name="place" value="${i}"${i === i0 ? ' checked' : ''} aria-label="${T.WHERE[i]}, ${s[i] ? esc(T.BY[s[i]].name) : 'empty'}"><span class="f">${s[i] ? T.still(s[i]) : '<b>+</b>'}</span></label>`).join('')}</div><div class="pn"><p role="status"><b>${T.WHERE[i0]}</b>${c ? esc(T.BY[c].name) : 'Empty. Pick a trophy below.'}</p>${c ? '<button type="button" class="fb no" data-down>Take down</button>' : ''}</div></div>
    ${games.length > 1 ? `<label class="sel"><span>From</span><select name="from"><option value="">every game</option>${games.map(g => `<option value="${esc(g)}"${g === from ? ' selected' : ''}>${esc(T.BY[T.ALL.find(i => T.BY[i].game === g)].gameName)}</option>`).join('')}</select></label>` : ''}
    <div class="opts three" role="group" aria-label="Trophies for this place. Arrow keys move, Enter puts one up.">${l.map((k, i) => { const w = s.indexOf(k); return `<button type="button" class="op tp${w === i0 ? ' cur' : ''}" data-tro="${k}" tabindex="${i === at ? 0 : -1}" aria-pressed="${w === i0}"><span class="f">${T.still(k, {lazy: 1})}</span><em>${esc(T.BY[k].name)}<small>${w >= 0 ? T.WHERE[w] : T.RN[T.BY[k].r]}</small></em></button>`; }).join('')}</div>`;
  },
  wall() {
    const p = S.p, g = S.played().map(x => x.slug).filter(k => G[k]), r = g.filter(k => S.best(k));
    if (!g.length) return '<p class="hint">Once you have played a few games you can hang your favourites here.</p>';
    return `<section>${tog('favOn', p.favOn, 'Favourite games')}${p.favOn ? `<p class="hint">${p.fav.length} of 3 on the wall.</p><div class="opts three" role="group" aria-label="Favourite games, up to three">${g.map(k => op('gm', 'fav', k, p.fav.includes(k), gameImg(k, 1), G[k], 'checkbox', !p.fav.includes(k) && p.fav.length > 2 ? ' disabled' : '')).join('')}</div>` : ''}</section>${r.length ? `<section>${tog('recOn', p.recOn, 'Proudest number')}${p.recOn ? `<div class="opts three" role="radiogroup" aria-label="Proudest number">${r.map(k => { const b = S.best(k); return op('pl', 'rec', k, p.rec === k, num(b.n), `${G[k]}<small>${/^wins?\b/.test(b.w) ? 'wins' : k === 'mahjong' ? 'level' : 'points'}</small>`); }).join('')}</div>` : ''}</section>` : ''}${p.favOn && p.recOn ? tog('recFirst', p.recFirst, 'Show the number first') : ''}`;
  },
  eyes: () => `<div class="opts one" role="radiogroup" aria-label="Who can see your page">${[['public', 'Everyone', 'Anyone with the link can visit, and players can find you by name.'], ['private', 'Only me', 'Your page, your friends and your numbers are hidden from everybody else, and nobody can find you by name.']].map(([k, t, s]) => op('ey', 'eyes', k, S.p.visibility === k, `<b>${t}</b><small>${s}</small>`)).join('')}</div>`,
};
const SHOW = {pic: '.top', words: '.top', hue: '.top', sky: '.top', eyes: '.top', shelf: '.cel', wall: '.wall'};
const foot = '<p class="acc">Password, email and sign ins are not here. <a href="/account/">Open account settings</a></p>';
function pics() { io?.disconnect(); io = T.near($('.eb', ED)); }
function fill() { $('.eb', ED).innerHTML = PANE[tab]() + foot; pics(); }
function open(k, focus) {
  const old = tab;
  tab = k;
  html.classList.toggle('pf-tall', k === 'shelf');
  T.pick.place = k === 'shelf' && S.p.shelf ? T.pick.place ?? 0 : null;
  if (k === 'shelf' || old === 'shelf') S.patch('cel');
  $$('.etabs button', ED).forEach(b => {
    const on = b.dataset.tab === k;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    if (on) { const s = b.parentNode; s.scrollTo({left: b.offsetLeft - (s.clientWidth - b.offsetWidth) / 2, behavior: 'instant'}); if (focus) b.focus({preventScroll: true}); }
  });
  const e = $('.eb', ED);
  e.setAttribute('aria-labelledby', 'pf-tab-' + k);
  fill();
  e.scrollTop = 0;
  look();
}
/* Draws the open tab again without losing the place or the focus. */
function again() {
  const e = $('.eb', ED), y = e.scrollTop, f = document.activeElement;
  const q = f?.dataset?.tg ? `[data-tg="${f.dataset.tg}"]` : f?.tagName === 'SELECT' ? 'select' : f?.name ? `[name="${f.name}"][value="${CSS.escape(f.value)}"]` : '';
  fill();
  e.scrollTop = y;
  if (q) $(q, e)?.focus({preventScroll: true});
}
/* Brings the part being changed into the free half of the screen. */
function look() {
  const low = tab === 'shelf' && T.pick.place > 2, t = $(low ? '.ledge' : SHOW[tab], root);
  if (!t) return;
  const bar = $('header.nav')?.offsetHeight || 0, y = t.getBoundingClientRect().top + scrollY - bar - (tab === 'shelf' ? side.matches && innerHeight > 500 ? 120 : 8 : 0);
  scrollTo({top: SHOW[tab] === '.top' ? 0 : Math.max(0, y), behavior: moving() ? 'smooth' : 'instant'});
}

/* ---------------- opening and closing ---------------- */
export async function edit(draft) {
  if (ED.open) return;
  await css;
  S.p = S.chosen({profile: S.profile, showcases: S.showcases});
  if (S.p.shelf) S.p.shelf = T.seven(S.p.shelf);
  if (S.p.recOn && !S.best(S.p.rec)) Object.assign(S.p, {recOn: false, rec: ''});
  was = copy(S.p);
  files = draft?.files || {};
  picked = draft?.picked || 'now';
  if (draft) S.p = draft.p;
  from = '';
  kept = null;
  tab = '';
  T.pick.place = null;
  html.classList.add('pf-edit');
  ED.innerHTML = `<div class="eh"><h2 id="pf-edh">Edit your page</h2><button type="button" class="fb no" data-ed="no">Cancel</button><button type="button" class="fb ok" data-ed="ok">Save</button><p class="msg" role="alert" hidden></p></div><div class="etabs" role="tablist" aria-label="What to change">${TABS.map(([k, n]) => `<button type="button" role="tab" id="pf-tab-${k}" aria-controls="pf-eb" data-tab="${k}">${n}</button>`).join('')}</div><div class="eb" id="pf-eb" role="tabpanel" tabindex="-1"></div>`;
  ED.showModal();
  if (draft) S.draw();
  open('pic', true);
}
function close(words, act) {
  keepToast();
  io?.disconnect();
  T.pick.place = null;
  ED.close();
  ED.innerHTML = '';
  html.classList.remove('pf-edit', 'pf-tall');
  was = null;
  S.draw();
  if (location.hash === '#edit') history.replaceState(history.state, '', location.pathname + location.search);
  scrollTo({top: 0, behavior: 'instant'});
  $('[data-act="edit"]', root)?.focus({preventScroll: true});
  if (words) say(words, act && 'Undo', act);
}
function cancel() {
  if (saving) return;
  const draft = dirty() ? {p: S.p, files, picked} : null;
  S.p = was;
  close(draft ? 'Put back as it was' : '', draft && (() => edit(draft)));
}
const tell = m => { const e = $('.msg', ED); e.textContent = m; e.hidden = !m; };
const nameless = () => {
  const b = !S.p.name.trim(), i = $('#pf-e-name', ED);
  if (i) { i.setAttribute('aria-invalid', b); $('#pf-e-err', ED).hidden = !b; }
  return b;
};
async function save() {
  if (saving) return;
  if (nameless()) { open('words'); nameless(); $('#pf-e-name', ED).focus(); return; }
  if (!dirty()) { close('Nothing was changed'); return; }
  saving = true;
  tell('');
  const ok = $('.ok', ED);
  ok.textContent = 'Saving';
  ED.setAttribute('aria-busy', 'true');
  const p = S.p, site = window.cartofiaSite;
  try {
    if (p.avatar !== was.avatar && files.avatar) {
      const d = await call('/api/profile/me/avatar', {method: 'POST', file: files.avatar, wait: 60000});
      S.profile.avatar_url = p.avatar = was.avatar = d.avatar_url;
      files = {...files, avatar: null, own: null};
      picked = 'now';
      site.updateAccount?.({avatar_url: d.avatar_url});
    }
    if (p.banner !== was.banner && files.banner) {
      const d = await call('/api/profile/me/banner', {method: 'POST', file: files.banner, wait: 90000});
      S.profile.banner_url = p.banner = was.banner = d.banner_url;
      files.banner = null;
    }
    const NAMES = {name: 'display_name', tag: 'tagline', bio: 'bio', theme: 'theme', visibility: 'visibility'}, body = {};
    for (const [k, api] of Object.entries(NAMES)) if (p[k] !== was[k]) body[api] = ['name', 'tag', 'bio'].includes(k) ? p[k].trim() : p[k];
    if (Object.keys(body).length) {
      const d = await call('/api/profile/me', {method: 'PUT', body});
      Object.assign(S.profile, d.profile);
      for (const [k, api] of Object.entries(NAMES)) if (api in body) p[k] = was[k] = String(d.profile?.[api] ?? body[api] ?? '');
      if (body.display_name) site.updateAccount?.({display_name: p.name});
      if (body.theme) window.CartofiaTheme?.apply(p.theme, false);
    }
    const shows = q => JSON.stringify([q.sky, q.shelf, q.favOn, q.fav, q.recOn, q.rec, q.recFirst]);
    if (shows(p) !== shows(was)) {
      const fav = {showcase_type: 'favorite_games', config: {on: p.favOn && p.fav.length > 0, games: p.fav}}, rec = {showcase_type: 'arcade_records', config: {on: p.recOn && !!p.rec, ...(p.rec ? {game: p.rec} : {})}};
      const d = await call('/api/profile/me/showcases', {method: 'PUT', body: {showcases: [...(p.recFirst ? [rec, fav] : [fav, rec]), {showcase_type: 'achievements', config: {sky: p.sky, ...(p.shelf ? {shelf: p.shelf} : {})}}]}});
      S.showcases = d.showcases;
    }
    saving = false;
    S.p = S.chosen({profile: S.profile, showcases: S.showcases});
    close('Saved');
  } catch (e) {
    saving = false;
    tell((e.message || 'That didn’t work.') + ' Your changes are still here.');
    $('.eh', ED).scrollIntoView({block: 'nearest'});
  } finally {
    ED.removeAttribute('aria-busy');
    if (ED.open) ok.textContent = 'Save';
  }
}
ED.addEventListener('cancel', e => { e.preventDefault(); cancel(); });
hold(ED);
addEventListener('beforeunload', e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } });

/* ---------------- changes ---------------- */
async function picture(input) {
  const file = input.files[0], sky = input.name === 'skyf';
  input.value = '';
  if (!file) return;
  tell('');
  try {
    const b = await ready(file, sky ? 2000 : 640, (sky ? 8 : 4) * 1048576), url = URL.createObjectURL(b);
    if (sky) { files.banner = b; S.p.banner = url; S.p.sky = 'photo'; S.patch('sky'); } else { files.own = {b, url}; files.avatar = b; S.p.avatar = url; picked = 'own'; S.patch('door'); }
    again();
  } catch (e) { tell(e.message); }
}
async function choose(k) {
  picked = k;
  if (k === 'now') { S.p.avatar = was.avatar; files.avatar = null; } else if (k === 'own') { S.p.avatar = files.own.url; files.avatar = files.own.b; } else {
    let b;
    try { b = await paintFig(k); } catch { return tell('That picture didn’t load. Try again.'); }
    if (picked !== k) return;
    files.avatar = b;
    S.p.avatar = URL.createObjectURL(b);
  }
  S.patch('door');
}
/* Puts a trophy in the chosen place. If it already stands somewhere the two change places; the one that is here comes down. */
function put(id) {
  const s = S.p.shelf, i = T.pick.place, at = s.indexOf(id);
  if (at === i) s[i] = null; else { if (at >= 0) s[at] = s[i]; s[i] = id; }
  S.patch('cel');
  again();
  const b = $(`[data-tro="${id}"]`, ED);
  if (b) { $$('[data-tro]', ED).forEach(x => { x.tabIndex = x === b ? 0 : -1; }); b.focus({preventScroll: true}); }
  const c = s[i] && i < 3 && T.turns(id) && $('.tr.' + ['mid', 'left', 'right'][i] + ' .spin', root);
  if (c && moving()) T.once(c, id, 1500);
}
ED.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b || saving) return;
  const d = b.dataset;
  if (d.ed) d.ed === 'ok' ? save() : cancel();
  else if (d.tab) open(d.tab);
  else if (d.tro) put(d.tro);
  else if ('down' in d) { S.p.shelf[T.pick.place] = null; S.patch('cel'); again(); $('input[name=place]:checked', ED).focus({preventScroll: true}); } else if (d.tg === 'auto') {
    if (S.p.shelf) { kept = S.p.shelf; S.p.shelf = null; T.pick.place = null; } else { S.p.shelf = kept || T.seven(T.auto()); T.pick.place = 0; }
    S.patch('cel');
    again();
    look();
  } else if (d.tg) {
    S.p[d.tg] = !S.p[d.tg];
    if (d.tg === 'recOn' && S.p.recOn && !S.p.rec) S.p.rec = S.played().map(g => g.slug).find(k => S.best(k)) || '';
    S.patch('wall');
    again();
    look();
  }
});
ED.addEventListener('input', e => {
  const t = e.target, p = S.p, v = t.value;
  if (saving) return;
  if (t.dataset.w) {
    p[t.dataset.w] = v;
    $('#pf-c-' + t.dataset.w, ED).textContent = `${v.length} of ${num(t.maxLength)}`;
    if (t.dataset.w === 'name') nameless();
    S.patch(t.dataset.w === 'bio' ? 'about' : 'who', ...(t.dataset.w === 'name' ? ['about', ...(p.avatar ? [] : ['door'])] : []));
  } else if (t.name === 'pic') choose(v);
  else if (t.name === 'hue') { p.theme = v; S.patch('hue'); } else if (t.name === 'sky') { p.sky = v; S.patch('sky'); } else if (t.name === 'eyes') { p.visibility = v; S.patch('who'); } else if (t.name === 'from') { from = v; again(); } else if (t.name === 'place') { T.pick.place = +v; S.patch('cel'); again(); look(); } else if (t.name === 'fav') { p.fav = t.checked ? [...p.fav, v].slice(0, 3) : p.fav.filter(x => x !== v); S.patch('wall'); again(); look(); } else if (t.name === 'rec') { p.rec = v; S.patch('wall'); look(); }
});
ED.addEventListener('change', e => { if (e.target.type === 'file') picture(e.target); });
ED.addEventListener('keydown', e => {
  const t = e.target;
  if (t.getAttribute('role') === 'tab') {
    const i = TABS.findIndex(x => x[0] === tab), n = {ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: TABS.length - 1}[e.key];
    if (n === undefined) return;
    e.preventDefault();
    open(TABS[(n + TABS.length) % TABS.length][0], true);
  } else if (t.dataset.tro) {
    const l = $$('[data-tro]', ED), i = l.indexOf(t), n = {ArrowRight: i + 1, ArrowLeft: i - 1, ArrowDown: i + 3, ArrowUp: i - 3, Home: 0, End: l.length - 1}[e.key], to = l[n];
    if (n === undefined) return;
    e.preventDefault();
    if (!to) return;
    t.tabIndex = -1;
    to.tabIndex = 0;
    to.focus({preventScroll: true});
    const box = $('.eb', ED), b = box.getBoundingClientRect(), r = to.getBoundingClientRect(), h = $('.plc', ED).offsetHeight;
    if (r.top < b.top + h) box.scrollTop -= b.top + h - r.top + 8; else if (r.bottom > b.bottom) box.scrollTop += r.bottom - b.bottom + 8;
  }
});

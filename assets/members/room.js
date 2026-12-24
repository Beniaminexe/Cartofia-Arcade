/*
  The members' room at /archive/: a wall of drawers, one for every file.
  archive/index.html loads this only after the server has said that this member may come in. Until then
  the page says nothing about it. Who may look and who may add comes from the server, the buttons only follow.

  Names of files and people are text from others: everything is built with el(), which only writes text.
*/
const root = document.querySelector('#room');
let user, files = null, wrong = '', chosen = null, sending = null, view = 'list', shown = 0;
const DROP = matchMedia('(hover:hover)').matches ? 'or drop one here. Any kind works.' : 'Any kind works.';
const PAGE = 150; // drawers drawn at a time
const want = {q: '', type: 'all', sort: 'new'};

/* ---------------- small helpers ---------------- */
const $ = (s, e = root) => e.querySelector(s);
const SVG = 'http://www.w3.org/2000/svg';
const ICON = {
  down: 'M12 4v11M7 10l5 5 5-5M5 20h14', up: 'M12 16V5M7 10l5-5 5 5M5 20h14', find: 'M16 16l4 4M11 4.500a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.5M4 12h.5M4 18h.5', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', x: 'M5 5l14 14M19 5 5 19',
};
function icon(name) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('aria-hidden', 'true');
  p.setAttribute('d', ICON[name]);
  s.append(p);
  return s;
}
/* el('p.big', {title: 'x'}, 'text', child): text is always text. */
function el(what, attrs, ...kids) {
  const [tag, ...cls] = what.split('.'), e = document.createElement(tag);
  if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(attrs || {})) if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  e.append(...kids.filter(k => k != null && k !== false));
  return e;
}
export function size(n) {
  if (!Number.isFinite(n) || n < 0) return 'unknown size';
  if (n < 1024) return n + ' B';
  let v = n / 1024, i = 0;
  while (v >= 1024 && i < 3) { v /= 1024; i++; }
  return (v >= 10 ? v.toFixed(0) : v.toFixed(1)) + ' ' + ['KB', 'MB', 'GB', 'TB'][i];
}
const time = f => { const d = new Date(f.uploaded_at); return Number.isNaN(+d) ? null : d; };
function day(f) {
  const d = time(f);
  if (!d) return '';
  const n = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(d).setHours(0, 0, 0, 0)) / 864e5);
  return n <= 0 ? 'today' : n === 1 ? 'yesterday' : d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', ...(d.getFullYear() === new Date().getFullYear() ? {} : {year: 'numeric'})});
}
const exact = f => time(f)?.toLocaleString('en-GB', {dateStyle: 'long', timeStyle: 'short'}) || '';
const type = name => { const i = name.lastIndexOf('.'); return i <= 0 || i === name.length - 1 ? 'none' : name.slice(i + 1).toLowerCase(); };
const TINT = ['#c3b3ff', '#ffab95', '#7ff0c6', '#ffe07a', '#a6dcff', '#ff9fcb'];
const tint = t => TINT[[...t].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 0) % TINT.length];
const many = (n, one) => `${n.toLocaleString('en-GB')} ${one}${n === 1 ? '' : 's'}`;

/* ---------------- the server ---------------- */
function headers() { // people who signed in the old way still carry a token
  try {
    const t = sessionStorage.getItem('oidc_access_token') || localStorage.getItem('oidc_access_token');
    return t ? {Authorization: 'Bearer ' + t} : {};
  } catch { return {}; }
}
const leave = () => location.replace('/404.html');
const SLOW = 'We can’t reach the server. Check your connection and try again.';
const words = (status, data) => typeof data?.error === 'string' && data.error ? data.error : status === 413 ? 'That file is too big for the server.' : `The server couldn’t do that (${status}). Try again in a minute.`;
async function list() {
  let r;
  try { r = await fetch('/api/archive/files', {credentials: 'include', headers: headers()}); } catch { throw new Error(SLOW); }
  if ([401, 403, 404].includes(r.status)) { leave(); return new Promise(() => {}); } // no longer allowed in
  const d = await r.json().catch(() => null);
  if (!r.ok || !Array.isArray(d?.files)) throw new Error(words(r.status, d));
  return d.files.filter(f => f && typeof f === 'object').map(f => ({...f, id: Number(f.id), name: String(f.name ?? ''), uploaded_by: String(f.uploaded_by ?? ''), size_bytes: Number(f.size_bytes)}));
}
async function load() {
  try { files = await list(); wrong = ''; } catch (e) { wrong = e.message; }
  summary();
  types();
  draw();
  latest();
}

/* ---------------- taking a file out ---------------- */
async function download(f, button) {
  if (button.getAttribute('aria-busy')) return;
  button.setAttribute('aria-busy', 'true');
  tell(`Getting ${f.name}.`);
  try {
    let r;
    try { r = await fetch('/api/archive/download/' + f.id, {credentials: 'include', headers: headers()}); } catch { throw new Error(SLOW); }
    if (r.status === 401) return leave();
    if (r.status === 404) throw new Error(`${f.name} isn’t here any more.`);
    if (!r.ok) throw new Error(words(r.status, await r.json().catch(() => null)));
    const url = URL.createObjectURL(await r.blob().catch(() => { throw new Error('The download stopped halfway. Try again.'); }));
    const a = el('a', {href: url, download: f.name});
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    tell(`${f.name} is on its way to your downloads.`);
  } catch (e) { tell(e.message, true); } finally { button.removeAttribute('aria-busy'); }
}

/* ---------------- a short message at the foot of the screen ---------------- */
let timer;
function tell(text, bad) {
  const t = $('.toast');
  t.textContent = text;
  t.classList.toggle('bad', !!bad);
  t.classList.add('on');
  clearTimeout(timer);
  timer = setTimeout(() => t.classList.remove('on'), bad ? 7000 : 3500);
}

/* ---------------- putting a file in ---------------- */
function pick(file) {
  if (sending || !user.add) return;
  chosen = file || null;
  $('.pick b').textContent = chosen ? chosen.name : 'Choose a file';
  $('.pick span').textContent = chosen ? size(chosen.size) + '. Tap to choose another.' : DROP;
  $('.crate').classList.toggle('has', !!chosen);
  $('.send').disabled = !chosen;
  note('');
}
function note(text, kind = '') {
  const n = $('.note');
  n.textContent = text;
  n.className = 'note ' + kind;
}
function bar(part, text) {
  const b = $('.bar');
  b.hidden = part === null;
  if (part === null) return;
  $('i', b).style.width = (part < 0 ? 100 : part * 100).toFixed(1) + '%';
  b.classList.toggle('blind', part < 0);
  if (part < 0) b.removeAttribute('aria-valuenow'); else b.setAttribute('aria-valuenow', Math.round(part * 100));
  $('.pct').textContent = text;
}
function send() {
  if (sending || !chosen || !user.add) return;
  const file = chosen, x = sending = new XMLHttpRequest(), form = new FormData();
  form.append('file', file);
  busy(true);
  bar(0, 'Starting.');
  const done = (text, kind) => {
    sending = null;
    busy(false);
    bar(null);
    if (kind === 'ok') { $('#room-file').value = ''; pick(null); }
    note(text, kind);
  };
  x.open('POST', '/api/archive/upload');
  x.withCredentials = true;
  for (const [k, v] of Object.entries(headers())) x.setRequestHeader(k, v);
  x.upload.onprogress = e => {
    if (!e.lengthComputable) return bar(-1, size(e.loaded) + ' sent');
    bar(e.loaded / e.total, e.loaded >= e.total ? 'All sent. Putting it in its drawer.' : `${Math.floor(e.loaded / e.total * 100)}%, ${size(e.loaded)} of ${size(e.total)}`);
  };
  x.onerror = () => done('The upload stopped. The connection dropped, or the file is too big.', 'bad');
  x.onabort = () => done('Stopped. Nothing was added.');
  x.onload = async () => {
    let d = null;
    try { d = JSON.parse(x.responseText); } catch { /* not ours */ }
    if (x.status === 401) return leave();
    if (x.status < 200 || x.status >= 300 || !d) return done(words(x.status, d), 'bad');
    done(`${d.name || file.name} is in.`, 'ok');
    await load();
    $(`[data-id="${Number(d.id)}"]`)?.classList.add('fresh');
  };
  x.send(form);
}
function busy(on) {
  $('.send').hidden = on;
  $('.stop').hidden = !on;
  $('#room-file').disabled = on;
  $('.crate').classList.toggle('busy', on);
  if (on) { note(''); $('.stop').focus(); }
}
function crate() {
  const input = el('input', {type: 'file', id: 'room-file', 'aria-describedby': 'room-note', onchange: e => { if (e.target.files[0]) pick(e.target.files[0]); }});
  const box = el('section.crate', {'aria-labelledby': 'room-add'},
    el('h2', {id: 'room-add'}, 'Put something in'),
    el('label.pick', {for: 'room-file'}, icon('up'), el('div', null, el('b', null, 'Choose a file'), el('span', null, DROP)), input),
    el('div.bar', {role: 'progressbar', 'aria-label': 'Upload', 'aria-valuemin': 0, 'aria-valuemax': 100, hidden: true}, el('i')),
    el('p.pct', {'aria-hidden': 'true'}),
    el('div.do', null, el('button.fb.a.send', {type: 'button', disabled: true, onclick: send}, 'Upload'), el('button.fb.q.stop', {type: 'button', hidden: true, onclick: () => sending?.abort()}, 'Stop')),
    el('p.note', {id: 'room-note', role: 'status'}));
  let deep = 0;
  const over = on => box.classList.toggle('over', on);
  box.addEventListener('dragenter', e => { e.preventDefault(); deep++; if (!sending) over(true); });
  box.addEventListener('dragover', e => e.preventDefault());
  box.addEventListener('dragleave', () => { if (--deep <= 0) { deep = 0; over(false); } });
  box.addEventListener('drop', e => {
    e.preventDefault();
    deep = 0;
    over(false);
    const l = e.dataTransfer?.files;
    if (sending || !l?.length) return;
    pick(l[0]);
    if (l.length > 1) note('One at a time. This is the first of them.');
  });
  return box;
}

/* ---------------- the drawers ---------------- */
const SORT = {
  new: ['Newest first', (a, b) => (time(b) || 0) - (time(a) || 0) || b.id - a.id], old: ['Oldest first', (a, b) => (time(a) || 0) - (time(b) || 0) || a.id - b.id],
  name: ['By name', (a, b) => a.name.localeCompare(b.name, 'en', {numeric: true, sensitivity: 'base'})], big: ['Biggest first', (a, b) => (b.size_bytes || 0) - (a.size_bytes || 0)],
};
const wanted = () => {
  const q = want.q.trim().toLowerCase();
  return files.filter(f => (!q || f.name.toLowerCase().includes(q) || f.uploaded_by.toLowerCase().includes(q)) && (want.type === 'all' || type(f.name) === want.type)).sort(SORT[want.sort][1]);
};
function drawer(f) {
  const t = type(f.name), button = el('button.get', {type: 'button', 'aria-label': 'Download ' + f.name}, icon('down'), el('span', null, 'Download'));
  button.addEventListener('click', () => download(f, button));
  return el('li.dr', {'data-id': f.id, style: `--e:${tint(t)}`}, el('span.ext', {'aria-hidden': 'true'}, t === 'none' ? 'file' : t.slice(0, 5)),
    el('div.lab', null, el('b', null, f.name), el('p', null, el('span', null, size(f.size_bytes)), el('span', null, 'by ' + f.uploaded_by), el('time', {datetime: f.uploaded_at, title: exact(f)}, day(f)), el('span.id', null, 'No. ' + f.id))), button);
}
function draw(more) {
  const ul = $('.wall'), say = $('.count'), last = $('.more');
  if (!more) { ul.replaceChildren(); shown = 0; }
  last.hidden = true;
  $('.tools').hidden = !files?.length;
  if (!files) {
    say.textContent = '';
    ul.replaceChildren(el('li.none', null, el('h3', null, 'The drawers are stuck'), el('p', null, wrong), el('button.fb.a', {type: 'button', onclick: e => { e.target.disabled = true; load(); }}, 'Try again')));
    return;
  }
  const l = wanted();
  say.textContent = wrong ? 'We couldn’t look again just now. This is how it was. ' + wrong : l.length === files.length ? '' : `${l.length.toLocaleString('en-GB')} of ${files.length.toLocaleString('en-GB')}`;
  if (!l.length) {
    ul.append(files.length
      ? el('li.none', null, el('h3', null, 'Nothing like that in here'), el('p', null, 'Try fewer letters, or another kind of file.'), el('button.fb.q', {type: 'button', onclick: clear}, 'Show everything'))
      : el('li.none', null, el('h3', null, 'Every drawer is empty'), el('p', null, user.add ? 'Put the first file in.' : 'Files show up here as soon as somebody adds one.')));
    return;
  }
  ul.append(...l.slice(shown, shown + PAGE).map(drawer));
  shown = Math.min(l.length, shown + PAGE);
  last.hidden = shown >= l.length;
  last.textContent = `Show ${Math.min(PAGE, l.length - shown)} more`;
}
function clear() {
  want.q = '';
  want.type = 'all';
  $('#room-q').value = '';
  $('#room-type').value = 'all';
  draw();
  $('#room-q').focus();
}
function types() {
  const s = $('#room-type'), l = [...new Set((files || []).map(f => type(f.name)))].filter(t => t !== 'none').sort();
  if (!l.includes(want.type)) want.type = 'all';
  s.replaceChildren(el('option', {value: 'all'}, 'All kinds'), ...l.map(t => el('option', {value: t}, '.' + t)));
  s.value = want.type;
}
function look(v) {
  view = v === 'grid' ? 'grid' : 'list';
  $('.wall').classList.toggle('grid', view === 'grid');
  root.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === view)));
}

/* ---------------- the words at the door, and who brought what ---------------- */
function summary() {
  const p = $('.lead');
  if (!files) { p.textContent = 'Only for members with a key. You have one.'; return; }
  const all = files.reduce((n, f) => n + (f.size_bytes || 0), 0);
  p.replaceChildren(...files.length ? [el('b', null, `${many(files.length, 'file')}, ${size(all)}.`), ' Only for members with a key. You have one.'] : ['Only for members with a key. You have one.']);
}
function latest() {
  const box = $('.last'), l = [...files || []].sort(SORT.new[1]).slice(0, 6);
  box.hidden = !l.length;
  $('ul', box).replaceChildren(...l.map(f => el('li', null, el('b', null, f.uploaded_by), ' brought ', el('span', null, f.name), el('time', {datetime: f.uploaded_at, title: exact(f)}, day(f)))));
}

/* ---------------- open the door ---------------- */
export async function open(me) {
  const has = l => (me.groups || []).some(g => l.includes(g));
  user = {name: me.username || '', add: me.can_upload_archive ?? has(['archive_upload'])};
  document.title = 'The archive | Cartofia';
  const pressed = (v, t) => el('button', {type: 'button', 'data-view': v, 'aria-pressed': 'false', 'aria-label': t, onclick: () => { look(v); try { localStorage.setItem('cartofia_archive_view', v); } catch { /* private mode */ } }}, icon(v));
  const pic = el('img', {src: '/assets/members/archive-on-s-f83d157c.webp', srcset: '/assets/members/archive-on-s-f83d157c.webp 500w, /assets/members/archive-on-52aa4f25.webp 1000w', sizes: '(min-width:900px) 420px, 250px', alt: '', width: 1000, height: 909});
  root.replaceChildren(
    el('header.door', null, el('div.in', null, el('div.txt', null, el('h1', {tabindex: -1}, 'The archive'), el('p.lead', null, 'Only for members with a key. You have one.'), el('p.role', null, user.add ? 'You can take files out and put files in.' : 'You can take files out. To put files in, ask an admin.')), pic)),
    el('div.floor', null, el('div.in.two', null,
      el('div.side', null, user.add ? crate() : null, el('section.last', {'aria-labelledby': 'room-last', hidden: true}, el('h2', {id: 'room-last'}, 'Who brought what'), el('ul'))),
      el('section.files', {'aria-labelledby': 'room-files'},
        el('div.top', null, el('h2', {id: 'room-files'}, 'The drawers'), el('p.count', {role: 'status'}), el('div.seg', {role: 'group', 'aria-label': 'Show as'}, pressed('list', 'List'), pressed('grid', 'Grid'))),
        el('div.tools', {hidden: true},
          el('label.q', null, icon('find'), el('span.vh', null, 'Search by file or person'), el('input', {id: 'room-q', type: 'search', placeholder: 'Search by file or person', autocomplete: 'off', oninput: e => { want.q = e.target.value; draw(); }})),
          el('label', null, el('span.vh', null, 'Kind of file'), el('select', {id: 'room-type', onchange: e => { want.type = e.target.value; draw(); }}, el('option', {value: 'all'}, 'All kinds'))),
          el('label', null, el('span.vh', null, 'Order'), el('select', {id: 'room-sort', onchange: e => { want.sort = e.target.value; draw(); }}, ...Object.entries(SORT).map(([k, [t]]) => el('option', {value: k}, t))))),
        el('ul.wall', null, ...Array.from({length: 4}, () => el('li.dr.shut', {'aria-hidden': 'true'}))),
        el('button.fb.q.more', {type: 'button', hidden: true, onclick: () => { const n = shown; draw(true); $('.wall').children[n]?.querySelector('button').focus(); }}))),
    el('p.toast', {role: 'status'})));
  let kept = '';
  try { kept = localStorage.getItem('cartofia_archive_view'); } catch { /* private mode */ }
  look(kept);
  await load();
}

/* /forum/: the hillside, and the list of threads below it. */
(async () => {
  'use strict';
  const F = window.CartofiaForum, { $, $$, esc, view, IC, api, plural, answers, at, ago, time, cut, plain, nameOf, avatar, person, heat, icon, chip, flags, seen } = F;
  const PAGE = 50, FEW = 12;
  let me = null, front = [], list = [], total = null, more = false, cursor = null, paged = false, shown = 25, sort = 'last', q = '', turn = 0;
  let category = (new URLSearchParams(location.search).get('category') || '').toLowerCase();

  /* The server sorts by the last answer. With `before_at` the next page continues
     there. Without it, before_id is all there is, and it can skip old threads. */
  async function fetchPage(first) {
    const p = new URLSearchParams({ limit: PAGE });
    if (category) p.set('category', category);
    if (!first && cursor) { p.set('before_id', cursor.id); if (paged) p.set('before_at', cursor.last_post_at); }
    const d = await api('/threads?' + p), got = d.threads || [];
    if (first) list = [];
    const have = new Set(list.map(t => t.id)); list.push(...got.filter(t => !have.has(t.id)));
    paged = 'total' in d; total = paged ? d.total : d.has_more ? null : list.length;
    more = !!d.has_more; cursor = [...got].reverse().find(t => !t.pinned) || got[got.length - 1] || null;
  }

  /* ---------------- the first screen ---------------- */
  const byLast = l => [...l].sort((a, b) => b.pinned - a.pinned || at(b.last_post_at) - at(a.last_post_at) || b.id - a.id);
  const newest = l => byLast(l).find(t => !t.pinned && !t.locked) || l[0];
  const mine = a => me && a && a.author_id === me.id;
  // Who wrote last. Older servers send no last answer, then only the time is known.
  const lastWords = t => t.last_answer || (t.reply_count ? null : { author: t.author, created_at: t.created_at, body: t.body, first: true });
  const isNew = t => seen.isNew(t) && !(!t.reply_count && mine(t));
  function heading() {
    const news = front.filter(isNew).length, t = newest(front), l = lastWords(t), n = total && !category ? total : null;
    const count = n ? plural(n, 'thread') : more ? `More than ${front.length} threads` : plural(front.length, 'thread');
    if (news) return [`${plural(news, 'thread')} with<br>something new`, `<b>Since your last visit</b> ${seen.since()}.`];
    if (front.length === 1 && !t.reply_count) return [`${mine(t) ? 'You' : esc(nameOf(t.author))} lit<br>the first fire`, mine(t) ? '<b>Nobody has answered yet.</b> Give it an evening.' : `<b>Nobody has answered yet.</b> There’s plenty of room to sit.`];
    return [l ? `${esc(cut(nameOf(l.author), 22))} wrote<br>${ago(at(t.last_post_at))}` : `Last answer<br>${ago(at(t.last_post_at))}`, `<b>${count},</b> and room for more.`];
  }
  const writeLink = () => '/forum/new/' + (category ? '?category=' + encodeURIComponent(category) : '');
  const sign = empty => `<div class="sign">${me ? `<p>${empty ? '<b>It only takes one line.</b> Somebody will sit down.' : '<b>Something on your mind?</b> It doesn’t need to be long.'}</p><a class="fb a" href="${writeLink()}">${IC.pen}Start a thread</a>`
    : me === null ? '<p>We couldn’t check if you’re signed in.</p><button type="button" class="fb a" data-act="again">Try again</button>' : '<p><b>Everyone can read.</b> Sign in when you want to write.</p><a class="fb a" href="/account/#login">Sign in</a>'}</div>`;
  const first = (camp, h, s, act) => `<section class="first" aria-labelledby="h">${camp}<div class="hd in"><h1 id="h" tabindex="-1"><small>Cartofia Forum</small><span>${h}</span></h1><p class="st" role="status">${s}</p></div><div class="act in">${act}</div></section>`;

  function draw() {
    const t = front.length ? newest(front) : null, rest = t ? byLast(front).filter(x => x !== t && !x.pinned) : [], pin = t && front.find(x => x.pinned && x !== t), l = t && lastWords(t);
    let writers = t ? (t.last_writers || (t.reply_count ? [] : [t.author])).filter(a => !F.isGone(a)).slice(0, 3) : [];
    const [h, s] = t ? heading() : ['Nobody has<br>lit a fire yet', me ? '<b>The wood is ready.</b> The first thread is yours if you want it.' : '<b>The wood is ready.</b> Sign in and start the first thread.'];
    const label = t ? `<a class="lab" href="/forum/thread/?id=${t.id}"><span>${esc(cut(t.title, 60))}</span><b>${l ? (l.first ? 'Started by ' : '') + esc(cut(nameOf(l.author), 24)) + ', ' : 'Last answer '}${ago(at(t.last_post_at))}</b></a>` : '';
    view.innerHTML = first(F.camp({ h: t ? (heat(t) === 'lamp' ? 'warm' : heat(t)) : 'new', folk: t && t.locked ? [] : writers, fires: rest, pin, label }), h, s, sign(!t))
      + `<section class="soil"><div class="in"><h2 class="${t ? 'big' : 'vh'}" id="threads">Threads</h2>${t || category ? tools() : ''}<div id="ls">${rows()}</div></div></section>${front.length > 1 ? legend() : ''}`;
    F.wire(rest); wireTools();
    if (t && !t.last_writers && t.reply_count) fillSeats(t);
  }
  // Older servers don't say who wrote last, so the front fire asks for its own thread.
  async function fillSeats(t) {
    try {
      const d = await api(`/threads/${t.id}?limit=200`); if (d.has_more) return;
      const l = []; [...d.posts].reverse().concat({ author: t.author }).forEach(p => { if (!F.isGone(p.author) && !l.some(a => a.username === p.author.username)) l.push(p.author); });
      const last = d.posts[d.posts.length - 1], f = $('.folk', view), b = $('.lab b', view); if (!f || !last) return;
      f.innerHTML = l.slice(0, 3).map((a, i) => F.figure(a, i)).join(''); b.textContent = `${cut(nameOf(last.author), 24)}, ${ago(at(last.created_at))}`;
    } catch { /* an empty log is fine */ }
  }

  /* ---------------- the list ---------------- */
  const tools = () => `<div class="tl"><div class="cs" role="group" aria-label="Category">${[{ slug: '', name: 'All' }, ...F.cats()].map(c => `<button type="button" data-cat="${esc(c.slug)}" aria-pressed="${category === c.slug}" style="--c:${c.slug ? F.catColor(c) : '#fff'}">${esc(c.name)}</button>`).join('')}</div>
    <div class="fs"><label class="se"><span class="vh">Search threads and answers</span>${IC.find}<input id="q" type="search" autocomplete="off" placeholder="Search" value="${esc(q)}"></label><label class="so"${more ? ' hidden' : ''}><span class="vh">Order</span><select id="so"><option value="last">Latest answer</option><option value="new">Newest thread</option><option value="most">Most answers</option><option value="none">No answer yet</option></select></label></div></div>`;
  const ORDER = { last: () => 0, new: (a, b) => at(b.created_at) - at(a.created_at), most: (a, b) => b.reply_count - a.reply_count, none: () => 0 };
  const visible = () => byLast(list).sort((a, b) => b.pinned - a.pinned || ORDER[sort](a, b)).filter(t => sort !== 'none' || !t.reply_count && !t.locked);
  function row(t, i, big) {
    const h = heat(t), l = lastWords(t), n = t.reply_count, nu = isNew(t), who = (a, x) => person(a, x);
    const by = big || !l ? `${who(t.author, mine(t))} started it ${time(t.created_at)}` : l.first ? `${who(t.author, mine(t))}, ${time(t.created_at)}` : `${who(l.author)} answered ${time(l.created_at)}`;
    let say = '';
    if (big) {
      const body = l ? plain(l.body) : plain(t.body);
      say = !n ? `<p class="no">Nobody has answered yet.</p>` : l ? `<div class="bb">${avatar(l.author)}<p><b>${who(l.author)}, ${time(l.created_at)}</b>${esc(cut(body, 96)) || '…'}</p></div>` : `<div class="bb">${avatar(t.author)}<p><b>Last answer ${time(t.last_post_at)}</b>${esc(cut(body, 96)) || '…'}</p></div>`;
    }
    return `<li class="rw ${h}${nu ? ' un' : ''}" style="--i:${i}">${icon(h, i)}<div class="tt"><h3><a href="/forum/thread/?id=${t.id}">${esc(cut(t.title, 120))}</a>${nu ? '<span class="nw">New</span>' : ''}</h3><p class="by">${flags(t)}${chip(t)}<span>${by}</span></p></div>${big ? `<div class="ls">${say}</div>` : ''}<p class="cn"><b>${n}</b> ${n === 1 ? 'answer' : 'answers'}</p></li>`;
  }
  const group = t => { const s = Date.now() - at(t.last_post_at); return t.pinned ? 'Pinned' : sort !== 'last' ? '' : s < F.DAY_MS ? 'Today' : s < 7 * F.DAY_MS ? 'This week' : s < 31 * F.DAY_MS ? 'This month' : 'Earlier'; };
  function rows() {
    const r = visible(), cat = F.cats().find(c => c.slug === category);
    if (!r.length) return `<div class="none"><p>${sort === 'none' && list.length ? 'Every thread has an answer.' : category ? `Nothing in ${esc(cat ? cat.name : 'this category')} yet.` : me ? 'Ask something, show something, or say hello. It doesn’t have to be clever.' : 'When somebody writes, it shows up here.'}</p>${category && me && sort !== 'none' ? `<a class="fb a" href="${writeLink()}">${IC.pen}Start one</a>` : ''}</div>`;
    if (!more && list.length <= FEW) return `<ul class="rws rich">${r.map((t, i) => row(t, i, true)).join('')}</ul>`;
    let o = '', g = null; r.slice(0, shown).forEach((t, i) => { const k = group(t); if (k !== g) { o += (g === null ? '' : '</ul>') + (k ? `<h3 class="gr">${k}</h3>` : '') + '<ul class="rws thin">'; g = k; } o += row(t, i, false); });
    const left = r.length - shown;
    return o + '</ul>' + (left > 0 || more ? `<div class="more"><p>${Math.min(shown, r.length)}${total ? ` of ${total}` : ''} threads</p><button type="button" class="fb q" data-act="more">Show more</button></div>` : '');
  }
  const legend = () => `<section class="lg in" aria-labelledby="lgh"><h2 class="big" id="lgh">Every thread is a fire</h2><p class="lead">An answer is a log on it. A thread that went quiet two years ago burns again the moment somebody writes in it.</p><ul>${[['hot', 'Burning', 'Answered today'], ['warm', 'Warm', 'Answered this week'], ['cool', 'Embers', 'Quiet for a while'], ['out', 'Out', 'Locked by a moderator'], ['lamp', 'Lantern', 'Pinned, always lit']].map(([h, n, d], i) => `<li>${icon(h, i)}<b>${n}</b><span>${d}</span></li>`).join('')}</ul></section>`;
  const paint = html => { $('#ls', view).innerHTML = html; F.wire(byLast(front).filter(x => x !== newest(front) && !x.pinned)); };

  /* ---------------- search ---------------- */
  const mark = (s, w) => { const i = s.toLowerCase().indexOf(w.toLowerCase()); return i < 0 ? esc(s) : esc(s.slice(0, i)) + `<mark>${esc(s.slice(i, i + w.length))}</mark>` + esc(s.slice(i + w.length)); };
  const near = (s, w) => { const i = s.toLowerCase().indexOf(w.toLowerCase()), a = Math.max(0, i - 50); return (a ? '…' : '') + mark(s.slice(a, i < 0 ? 110 : i + 110), w) + (s.length > a + 110 ? '…' : ''); };
  async function find(w) {
    const my = ++turn; let d;
    try { d = await api('/search?q=' + encodeURIComponent(w)); } catch (e) { if (my === turn) paint(`<div class="none"><p>${esc(e.message)}</p></div>`); return; }
    if (my !== turn) return;
    const th = d.threads || [], ps = d.posts || [];
    paint(!th.length && !ps.length ? `<div class="none"><p>Nothing with “${esc(w)}” in it. A shorter word may help.</p></div>`
      : `<div class="fd">${th.length ? `<h3 class="gr">${plural(th.length, 'thread')}${th.length === 20 ? ', the newest' : ''}</h3><ul>${th.map(t => `<li>${icon(heat(t))}<div><a href="/forum/thread/?id=${t.id}">${mark(t.title, w)}</a><p>${near(plain(t.body), w)}</p></div></li>`).join('')}</ul>` : ''}${ps.length ? `<h3 class="gr">${answers(ps.length)}${ps.length === 20 ? ', the newest' : ''}</h3><ul>${ps.map(p => `<li>${avatar(p.author)}<div><a href="/forum/thread/?id=${p.thread_id}#post-${p.id}">${esc(nameOf(p.author))} in “${esc(p.thread_title || '')}”</a><p>${near(plain(p.body), w)}</p></div></li>`).join('')}</ul>` : ''}</div>`);
  }

  /* ---------------- controls ---------------- */
  function wireTools() {
    const i = $('#q', view); if (!i) return; let t; $('#so', view).value = sort;
    i.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { q = i.value.trim(); $('.so', view).hidden = q.length > 1 || more; if (q.length > 1) find(q); else { turn++; paint(rows()); } }, 250); });
    $('#so', view).onchange = e => { sort = e.target.value; shown = 25; paint(rows()); };
  }
  async function pick(slug) {
    category = slug; shown = 25; sort = 'last'; q = ''; const my = ++turn;
    $$('[data-cat]', view).forEach(b => b.setAttribute('aria-pressed', b.dataset.cat === slug)); $('#q', view).value = '';
    const url = new URL(location.href); slug ? url.searchParams.set('category', slug) : url.searchParams.delete('category'); history.replaceState(null, '', url);
    const b = $('.first .sign a.fb', view); if (b && me) b.href = writeLink();
    paint('<p class="note" role="status">One moment.</p>');
    try { await fetchPage(true); if (my !== turn) return; $('.so', view).hidden = more; $('#so', view).value = sort; paint(rows()); } catch (e) { if (my === turn) paint(`<div class="none"><p>${esc(e.message)}</p></div>`); }
  }
  view.addEventListener('click', async e => {
    const c = e.target.closest('[data-cat]'), b = e.target.closest('[data-act]');
    if (c) return pick(c.dataset.cat);
    const l = e.target.closest('.rw .ct, .fd .ct'); if (l && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); pick(new URL(l.href).searchParams.get('category')); $('#threads', view).scrollIntoView({ block: 'start' }); return; }
    if (!b) return;
    if (b.dataset.act === 'again') location.reload();
    if (b.dataset.act === 'retry') { b.disabled = true; b.textContent = 'Trying'; start(); }
    if (b.dataset.act === 'more') {
      const n = shown; b.disabled = true; b.textContent = 'One moment';
      try { shown += 25; if (visible().length < shown && more) await fetchPage(false); paint(rows()); const a = $$('.rw h3 a', view)[n]; if (a) a.focus({ preventScroll: true }); } catch (x) { shown = n; b.disabled = false; b.textContent = 'Show more'; F.toast(x.message); }
    }
  });

  /* ---------------- start ---------------- */
  function waiting(late) {
    view.innerHTML = first(F.camp({ h: 'out' }), 'Walking up<br>the hill', late ? 'It’s taking longer than usual. Still trying.' : 'One moment.', '');
    F.wire();
  }
  async function start() {
    waiting(false); const slow = setTimeout(() => { const s = $('.st', view); if (s) s.textContent = 'It’s taking longer than usual. Still trying.'; }, 4000);
    try {
      const [person_] = await Promise.all([F.session, F.loadCats(), fetchPage(true)]); me = person_; front = list; draw();
    } catch (e) {
      view.innerHTML = first(F.camp({ h: 'out' }), 'The forum isn’t<br>answering', 'It’s us, not you. Try again in a minute.', `<div class="sign"><p><b>Nothing you wrote is lost.</b> Drafts stay on this device.</p><button type="button" class="fb a" data-act="retry">${IC.again}Try again</button></div>`); F.wire();
    } finally { clearTimeout(slow); }
  }
  start();
})();

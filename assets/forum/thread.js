/* /forum/thread/?id=5: one thread, and the place to answer at its end. */
(async () => {
  'use strict';
  const F = window.CartofiaForum, P = window.CartofiaPoll, { $, $$, esc, md, view, WIN, IC, api, answers, at, time, quiet, cut, plain, nameOf, avatar, person, heat, chip, flags, seen } = F;
  const id = parseInt(new URLSearchParams(location.search).get('id') || '0', 10);
  const back = `<p class="bk"><a href="/forum/">${IC.back}All threads</a></p>`;
  const WEEK = 7 * F.DAY_MS;
  let t = null, posts = [], more = false, me = null, mod = false, canPin = false, drafts = null, box = null, since = 0;

  const signed = () => !!me, own = x => !!(me && me.id && x.author_id === me.id);
  const people = () => { const l = []; [...posts].reverse().concat(t).forEach(p => { if (!F.isGone(p.author) && !l.some(a => a.username === p.author.username)) l.push(p.author); }); return l; };

  async function load(first, all) {
    if (first) {
      const d = await api(`/threads/${id}?limit=200`); t = d.thread; posts = d.posts || []; more = !!d.has_more;
    }
    // Answers come oldest first. `all` reads on to the end, 200 at a time.
    for (let n = 0; all && more && n < 50; n++) await next(200);
  }
  async function next(limit) {
    const d = await api(`/threads/${id}?limit=${limit}&after_id=${posts.length ? posts[posts.length - 1].id : 0}`), have = new Set(posts.map(p => p.id));
    const got = (d.posts || []).filter(p => !have.has(p.id)); posts.push(...got); more = !!d.has_more && got.length > 0; t = d.thread;
  }

  // The last three writers. While answers are missing we don't know them, so the logs stay empty.
  const seats = () => t.locked || more ? [] : people().slice(0, 3);

  /* ---------------- pieces ---------------- */
  // An answer changes the thread's updated_at too, so only a date that matches nothing else means an edit.
  const editedThread = () => t.updated_at !== t.created_at && t.updated_at !== t.last_post_at && at(t.updated_at) > at(t.created_at) && posts.every(p => Math.abs(at(p.created_at) - at(t.updated_at)) > 1000);
  const acts = (x, op) => `<div class="ac">${signed() && !t.locked ? `<button type="button" data-act="quote" data-id="${op ? 0 : x.id}">${IC.quote}<span>Quote</span><span class="vh"> ${op ? 'the first post' : esc(nameOf(x.author))}</span></button>` : ''}${op && own(x) ? `<button type="button" data-act="edit" data-id="0">${IC.pen}<span>Edit</span></button>` : ''}<button type="button" class="dt" data-act="menu" data-id="${op ? 0 : x.id}" aria-haspopup="menu" aria-expanded="false" aria-label="More for ${op ? 'this thread' : esc(nameOf(x.author)) + '’s answer'}">${IC.dots}</button></div>`;
  function post(x) {
    const starter = x.author_id === t.author_id, edited = x.updated_at && x.updated_at !== x.created_at;
    return `<li class="po${own(x) ? ' own' : ''}${x.just ? ' just' : ''}" id="post-${x.id}" tabindex="-1">${avatar(x.author)}<div class="bx"><div class="ph0"><p class="wh0"><span>${person(x.author, own(x))}${starter ? '<span class="op">started it</span>' : ''}</span><span class="tm">${time(x.created_at)}${edited ? ', edited' : ''}</span></p>${acts(x)}</div><div class="md">${md(x.body)}</div></div></li>`;
  }
  function list() {
    let o = '', before = at(t.created_at), marked = !since || before > since;
    posts.forEach(x => {
      const now = at(x.created_at);
      if (now - before >= WEEK) o += `<li class="gp"><span>Quiet for ${quiet(now - before)}</span></li>`;
      if (!marked && now > since && !own(x)) { marked = true; o += `<li class="nl" id="new" tabindex="-1"><span>New since your last visit</span></li>`; }
      before = now; o += post(x);
    });
    return o + (more ? `<li class="more"><p>${posts.length} of ${answers(Math.max(t.reply_count, posts.length))}</p><button type="button" class="fb q" data-act="moreposts">Show more</button></li>` : '');
  }
  const count = () => Math.max(t.reply_count, posts.length);
  const top = () => `<p class="fl0">${chip(t)}${flags(t)}</p><h1 id="h" tabindex="-1">${esc(t.title)}</h1><p class="wh0">${avatar(t.author)}<span>${person(t.author, own(t))}<span class="tm">${time(t.created_at)}${editedThread() ? ', edited' : ''}</span></span></p>${t.body ? `<div class="md">${md(t.body)}</div>` : ''}${P.html(t, me, own(t))}${acts(t, true)}`;
  function aside() {
    const l = people(), tally = a => posts.filter(p => p.author.username === a.username).length;
    return `<h2>Round this fire</h2><ul>${[...l].reverse().slice(0, 8).map(a => { const n = tally(a), s = a.username === t.author.username; return `<li>${avatar(a)}<span>${person(a)}<small>${s ? 'started it' + (n ? ', ' + answers(n) : '') : answers(n)}${more ? ' so far' : ''}</small></span></li>`; }).join('')}</ul>${l.length > 8 ? `<p>and ${l.length - 8} more</p>` : ''}${signed() && !t.locked ? `<button type="button" class="fb q s" data-act="towrite">${IC.pen}Write an answer</button>` : ''}`;
  }
  const answersPart = () => count() ? `<div class="rh"><h2>${answers(count())}</h2>${count() > 3 ? `<button type="button" class="txt" data-act="tonew">${since && at(t.last_post_at) > since ? 'Go to what’s new' : 'Go to the newest'}</button>` : ''}</div><ol class="ps" id="ps">${list()}</ol>` : '<ol class="ps" id="ps"></ol>';
  function write() {
    if (t.locked) return `<div class="sign wd"><p><b>This fire is out.</b> A moderator locked the thread. You can still read all of it.</p>${mod ? '<button type="button" class="fb q s" data-act="lock" data-id="0">Unlock it</button>' : signed() ? '<a class="fb q s" href="/forum/new/">Start a new one</a>' : ''}</div>`;
    if (me === null) return '<div class="sign wd"><p>We couldn’t check if you’re signed in.</p><button type="button" class="fb a" data-act="again">Try again</button></div>';
    if (!me) return '<div class="sign wd"><p><b>There’s a seat left.</b> Sign in to answer.</p><a class="fb a" href="/account/#login">Sign in</a></div>';
    return `<form class="wf" id="rf" novalidate><h2>${count() ? 'Pull up a log' : own(t) ? 'Be the first to answer yourself' : `Be the first to answer ${esc(cut(nameOf(t.author), 24))}`}</h2>${F.editor('reply', 'Write your answer', drafts.get(t.id).body || '', 4)}<div class="sb"><button class="fb a" id="send">Send</button><p>Everyone can read it.</p></div></form>`;
  }
  const warmth = () => t.locked ? 'out' : { lamp: 'warm' }[heat(t)] || heat(t);

  function draw() {
    document.title = t.title + ' | Cartofia Forum';
    view.innerHTML = `<section class="thr" aria-labelledby="h"><div class="night" aria-hidden="true"><i></i><i></i></div><div class="in tg"><div class="mc">${back}<article class="opn">${top()}</article>${answersPart()}</div><aside class="as" aria-label="About this thread">${aside()}</aside></div></section>
      <section class="end" aria-label="${t.locked ? 'Locked' : 'Write an answer'}">${F.camp({ h: warmth(), folk: seats(), c: 'close' })}<div class="in we">${write()}</div></section>`;
    F.wire(); wireReply();
  }
  // Redraws words after a change, and leaves the picture and the answer you are writing alone.
  function refresh(focus) {
    const open = $('form.ef0', view), home = open && (open.closest('.po') || open.closest('.opn'));
    $('.opn', view).innerHTML = top();
    if (!$('.rh', view) && count()) { $('#ps', view).outerHTML = answersPart(); } else { $('#ps', view).innerHTML = list(); const h = $('.rh h2', view); if (h) h.textContent = answers(count()); }
    // A change you have not saved yet stays open.
    if (open) { const h = home.id ? $(`#${home.id} .bx`, view) : $('.opn', view); if (h) h.replaceChildren(open); }
    const folk = $('.end .folk', view); if (!folk.children.length) folk.innerHTML = seats().map((a, i) => F.figure(a, i, me && a.username === me.slug)).join('');
    $('.as', view).innerHTML = aside(); const e = focus && $(focus, view); if (e) e.focus({ preventScroll: true });
  }

  /* ---------------- answering ---------------- */
  function wireReply() {
    const f = $('#rf', view); box = null; if (!f) return; let timer;
    box = F.wireEditor('reply', { known: () => people().filter(a => !me || a.username !== me.slug), onInput: v => { clearTimeout(timer); timer = setTimeout(() => { if (!box || !box.ta.isConnected || box.sent) return; drafts.set(t.id, { body: box.ta.value }); box.note(box.ta.value ? 'Draft kept on this device' : ''); }, 350); } });
    if (box.ta.value) box.note('Your draft is back');
    f.onsubmit = async e => {
      e.preventDefault(); const b = $('#send', f), body = box.ta.value.trim(); if (b.disabled) return;
      if ($('[data-busy]', f)) { box.fail('One moment, a picture is still on its way.'); return; }
      if (!body) { box.write(); box.fail('Write something first.'); box.ta.focus(); return; }
      let d; box.fail('');
      try { d = await F.sending(b, () => api(`/threads/${t.id}/posts`, { method: 'POST', body: { body } })); }
      catch (x) { box.fail(x.message === 'Thread is locked' ? 'A moderator locked this thread while you were writing. Your text is kept.' : F.problem(x)); b.focus(); return; }
      clearTimeout(timer); drafts.set(t.id, null); box.ta.value = ''; box.grow(); box.note(''); box.write(); $('h2', f).textContent = 'Pull up a log';
      const end = $('.end', view), y = end.getBoundingClientRect().top;
      try { if (more) await load(false, true); } catch { more = false; }
      if (!posts.some(p => p.id === d.post.id)) { posts.push(d.post); t.reply_count += 1; }
      t.last_post_at = d.post.created_at; t.updated_at = d.post.created_at; seen.mark(t);
      const x = posts.find(p => p.id === d.post.id); x.just = true; refresh(); x.just = false;
      scrollBy({ top: end.getBoundingClientRect().top - y, behavior: 'instant' }); F.flare();
      const folk = $('.folk', end); let me_ = $$('.fg', folk).find(n => n.dataset.u === me.slug);
      if (!me_) { folk.insertAdjacentHTML('beforeend', F.figure(d.post.author, $$('.fg', folk).length, true)); me_ = folk.lastElementChild; }
      setTimeout(() => { if (me_.isConnected) F.talk(me_, 'There. That’ll burn for a while.', 3200); }, F.moving() ? 750 : 0);
      F.toast('Sent', ['See it', () => F.go($('#post-' + d.post.id, view))]); box.ta.focus({ preventScroll: true });
    };
  }

  /* ---------------- menu ---------------- */
  let opened = null;
  function closeMenu(focus) { const m = $('#menu', view); if (m) m.remove(); if (opened) { opened.setAttribute('aria-expanded', 'false'); if (focus && opened.isConnected) opened.focus(); opened = null; } }
  const target = n => +n ? posts.find(p => p.id === +n) : null;
  function menu(b) {
    if (opened === b) return closeMenu(true); closeMenu();
    const x = target(b.dataset.id), o = x || t, mineToo = own(o), it = [];
    if (mineToo && x) it.push(['edit', 'Edit']); it.push(['copylink', 'Copy the link']); if (mineToo) it.push(['del', x ? 'Delete' : 'Delete the thread']);
    const staff = mod ? [...(x ? [['hide', 'Hide this answer']] : [['lock', t.locked ? 'Unlock' : 'Lock'], ...(canPin ? [['pin', t.pinned ? 'Take the pin off' : 'Pin']] : []), ['hide', 'Hide the thread']]), ['admin', 'Open in Admin']] : [];
    const row = ([a, l]) => a === 'admin' ? `<a role="menuitem" tabindex="-1" href="/admin/#forum">${l}</a>` : `<button type="button" role="menuitem" tabindex="-1" data-act="${a}" data-id="${b.dataset.id}">${l}</button>`;
    b.insertAdjacentHTML('afterend', `<div id="menu" role="menu">${it.map(row).join('')}${staff.length ? `<p role="presentation">Moderator</p>${staff.map(row).join('')}` : ''}</div>`);
    opened = b; b.setAttribute('aria-expanded', 'true'); const m = $('#menu', view), l = $$('[role=menuitem]', m); l[0].focus({ preventScroll: true });
    if (m.getBoundingClientRect().bottom > innerHeight - (innerWidth < 1024 ? 90 : 10) && m.getBoundingClientRect().top - m.offsetHeight > 120) m.classList.add('up');
    m.onkeydown = e => { const k = l.indexOf(document.activeElement), j = { ArrowDown: k + 1, ArrowUp: k - 1, Home: 0, End: l.length - 1 }[e.key]; if (j != null) { e.preventDefault(); l[(j + l.length) % l.length].focus(); } if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); closeMenu(true); } };
  }

  /* ---------------- things to do ---------------- */
  const staffCall = (n, field, value, reason) => F.call(`/api/admin/forum/${+n ? 'post' : 'thread'}/${+n || t.id}`, { method: 'PATCH', body: { field, value, reason }, headers: { 'X-Cartofia-Admin': '1' } });
  const reread = async focus => { const was = posts.length; await load(true); while (more && posts.length < was) await next(200); draw(); const e = $(focus, view); if (e) e.focus({ preventScroll: true }); };
  const ACT = {
    menu, again: () => location.reload(), retry: b => { b.disabled = true; b.textContent = 'Trying'; start(); },
    towrite() { F.go($('#rf', view), false); box.write(); box.ta.focus({ preventScroll: true }); },
    async tonew(b) { if (!$('#new', view) && more) { b.disabled = true; try { await load(false, true); refresh(); } catch (e) { F.toast(e.message); b.disabled = false; return; } b.disabled = false; } const l = $$('.po', view), e = $('#new', view) || l[l.length - 1]; if (e) F.go(e); },
    async moreposts(b) { const n = posts.length; b.disabled = true; b.textContent = 'One moment'; try { await next(50); refresh(); const e = $$('.po', view)[n]; if (e) e.focus({ preventScroll: true }); } catch (e) { b.disabled = false; b.textContent = 'Show more'; F.toast(e.message); } },
    quote(b) {
      const x = target(b.dataset.id) || t, s = getSelection(), post_ = b.closest('.po, .opn'), picked = String(s).trim(), inside = picked && s.anchorNode && post_.contains(s.anchorNode) && post_.contains(s.focusNode);
      // An @ tells the quoted person. The thread's writer hears about every answer already.
      const who = F.isGone(x.author) ? 'Former member' : (x.author_id === t.author_id || own(x) ? '' : '@') + x.author.username, ta = box.ta; box.write();
      ta.value = (ta.value.trim() ? ta.value.trimEnd() + '\n\n' : '') + '> ' + who + ': ' + (inside ? picked : cut(plain(x.body), 240) || cut(t.title, 200)).split('\n').filter(Boolean).join('\n> ') + '\n\n';
      F.go($('#rf', view), false); ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); ta.dispatchEvent(new Event('input', { bubbles: true }));
    },
    edit(b) {
      const n = +b.dataset.id, x = target(n), o = x || t, hold = x ? $(`#post-${n} .bx`, view) : $('.opn', view), cats = F.cats(), before = $('form.ef0', view);
      if (before) { if ($$('input, textarea', before).some(i => i.value !== i.defaultValue)) { F.go(before, false); $('textarea', before).focus({ preventScroll: true }); F.toast('Save this change first, or leave it.'); return; } before.remove(); refresh(); return ACT.edit($(`[data-act="menu"][data-id="${n}"]`, view)); }
      hold.innerHTML = `<form class="ef0" novalidate><h2 class="eh2">${x ? 'Change your answer' : 'Change your thread'}</h2>${x ? '' : `<label class="ft" for="et">Title</label><input type="text" id="et" maxlength="200" value="${esc(t.title)}">${cats.length ? `<p class="where"><label for="ecat">Category</label><select id="ecat">${F.catOf(t) ? '' : '<option value="">None</option>'}${cats.map(c => `<option value="${esc(c.slug)}"${c.id === t.category_id ? ' selected' : ''}>${esc(c.name)}</option>`).join('')}</select></p>` : ''}`}${F.editor('edit', x ? 'Your answer' : 'Your text', o.body, 5)}<div class="sb"><button class="fb a s">Save</button><button type="button" class="fb q s" data-cx>Leave it</button></div></form>`;
      const f = $('form', hold), ed = F.wireEditor('edit', { known: people }), focus = x ? `#post-${n}` : '#h'; ed.ta.focus(); ed.ta.setSelectionRange(ed.ta.value.length, ed.ta.value.length); $('[data-cx]', f).onclick = () => { f.remove(); refresh(focus); };
      f.onsubmit = async e => {
        e.preventDefault(); const s = $('.fb.a', f), body = ed.ta.value.trim(); if (s.disabled) return;
        if (x && !body) { ed.write(); ed.fail('An answer can’t be empty. You can delete it instead.'); ed.ta.focus(); return; }
        const change = { body }; if (!x) { change.title = $('#et', f).value.trim(); if (!change.title) { ed.fail('A thread needs a title.'); $('#et', f).focus(); return; } const c = $('#ecat', f); if (c && c.value) change.category = c.value; }
        try { const d = await F.sending(s, () => api(x ? '/posts/' + n : '/threads/' + t.id, { method: 'PATCH', body: change })); if (x) Object.assign(x, d.post); else { t = d.thread; document.title = t.title + ' | Cartofia Forum'; } f.remove(); refresh(focus); F.toast('Changed'); } catch (er) { ed.fail(F.problem(er)); }
      };
    },
    copylink(b) {
      const n = +b.dataset.id, u = `${location.origin}/forum/thread/?id=${t.id}${n ? '#post-' + n : ''}`, src = opened; closeMenu(true);
      (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(() => F.toast('Link copied'), () => F.win('Copy the link', `<p class="rq">${esc(u)}</p>`, src));
    },
    async del(b) {
      const n = b.dataset.id, x = target(n), src = opened; closeMenu();
      // Say exactly how many answers by other people would go, so read them all first.
      if (!x) { try { await load(true); await load(false, true); refresh(); } catch (e) { F.toast(e.message); return; } }
      const others = Math.max(t.reply_count - posts.filter(own).length, posts.filter(p => !own(p)).length);
      F.win(x ? 'Delete your answer?' : 'Delete the whole thread?', `<p>${x ? 'It’s gone for good.' : others ? `<b>This also deletes ${answers(others)} by other people.</b> Everything is gone for good, theirs too.` : 'It’s gone for good.'}</p>${!x && others ? '<p>If you only want to change what you wrote, use Edit. It leaves their answers alone.</p>' : ''}<p class="err" id="re" role="alert"></p><div class="rowq"><button type="button" class="fb a" data-ok>${x ? 'Delete' : others ? 'Delete everything' : 'Delete'}</button><button type="button" class="fb q" data-c>Keep it</button></div>`, src);
      const ok = $('[data-ok]', WIN); $('.fb[data-c]', WIN).focus();
      ok.onclick = async () => {
        try { await F.sending(ok, () => api(x ? '/posts/' + n : '/threads/' + t.id, { method: 'DELETE' })); } catch (e) { $('#re', WIN).innerHTML = F.problem(e); return; }
        if (!x) { location.href = '/forum/'; return; }
        posts = posts.filter(p => p !== x); t.reply_count = Math.max(0, t.reply_count - 1); WIN.close(); refresh('#h'); F.toast('Deleted');
      };
    },
    hide(b) {
      const n = b.dataset.id, x = target(n), src = opened; closeMenu();
      F.ask({ title: x ? `Hide ${esc(cut(nameOf(x.author), 24))}’s answer` : 'Hide this thread', intro: '<p>Nobody sees it any more, its writer included. You can bring it back in Admin.</p>', label: 'Reason, for the log', go: 'Hide it', min: 3, max: 240, src,
        async run(v) { await staffCall(n, 'hidden', true, v); if (!x) { location.href = '/forum/'; return; } posts = posts.filter(p => p !== x); t.reply_count = Math.max(0, t.reply_count - 1); refresh('#h'); F.toast('Hidden', ['Open Admin', () => { location.href = '/admin/#forum'; }]); } });
    },
    lock(b) {
      const src = opened || b, now = !t.locked; closeMenu();
      F.ask({ title: now ? 'Lock this thread' : 'Unlock this thread', intro: `<p>${now ? 'It stays readable, but nobody can answer.' : 'People can answer again.'}</p>`, label: 'Reason, for the log', go: now ? 'Lock' : 'Unlock', min: 3, max: 240, src, async run(v) { await staffCall(0, 'locked', now, v); await reread('#h'); F.toast(now ? 'Locked' : 'Open again'); } });
    },
    pin(b) {
      const src = opened, now = !t.pinned; closeMenu();
      F.ask({ title: now ? 'Pin this thread' : 'Take the pin off', intro: `<p>${now ? 'It stays at the top of the list, with a lantern.' : 'It goes back to its place in the list.'}</p>`, label: 'Reason, for the log', go: now ? 'Pin it' : 'Take it off', min: 3, max: 240, src, async run(v) { await staffCall(0, 'pinned', now, v); t.pinned = now; refresh('#h'); F.toast(now ? 'Pinned' : 'Not pinned any more'); } });
    },
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('#view [data-act]'); if (!e.target.closest('#menu') && !(b && b.dataset.act === 'menu')) closeMenu();
    if (b && ACT[b.dataset.act]) ACT[b.dataset.act](b);
  });
  P.wire(view, () => ({ t, redraw: () => { const e = $('#poll', view); if (e) e.outerHTML = P.html(t, me, own(t)); const f = $('.opn .fl0', view); if (f) f.innerHTML = chip(t) + flags(t); } }));
  // Keep the marked words marked while Quote is pressed.
  view.addEventListener('mousedown', e => { if (e.target.closest('[data-act="quote"]')) e.preventDefault(); });

  /* ---------------- start ---------------- */
  const nothing = (h, p, b) => { document.title = h.replace('’', '’') + ' | Cartofia Forum'; view.innerHTML = `<section class="cmp0">${F.camp({ h: 'out', c: 'close top' })}<div class="in one"><h1 id="h" tabindex="-1">${h}</h1><p class="lead">${p}</p><div class="rowq">${b}</div></div></section>`; F.wire(); };
  async function rights() {
    me = await F.member(); if (!me) return;
    mod = me.mod === true; drafts = F.drafts(me);
    if (mod) F.call('/api/admin/access').then(a => { canPin = !!(a.rights && a.rights.pin); }).catch(() => {});
  }
  async function start() {
    view.innerHTML = `<section class="thr"><div class="in tg"><div class="mc">${back}<h1 id="h" tabindex="-1" class="sq">Fetching this thread</h1><div class="skb" aria-hidden="true"><i></i><i></i><i></i></div><p class="note" role="status">One moment.</p></div></div></section>`;
    if (!id) { nothing('There’s no fire here', 'The link is missing a piece.', '<a class="fb a" href="/forum/">All threads</a>'); return; }
    const slow = setTimeout(() => { const n = $('.note', view); if (n) n.textContent = 'It’s taking longer than usual. Still trying.'; }, 4000), want = /^#post-(\d+)$/.exec(location.hash);
    try {
      await Promise.all([load(true), rights(), F.loadCats()]);
      for (let n = 0; want && more && n < 50 && !posts.some(p => p.id === +want[1]); n++) await next(200);
    } catch (e) {
      if (e.status === 404) nothing('There’s no fire here', 'The thread was deleted or hidden, or the link is missing a piece.', '<a class="fb a" href="/forum/">All threads</a>');
      else nothing('This thread isn’t loading', esc(e.message), '<button type="button" class="fb a" data-act="retry">' + IC.again + 'Try again</button><a class="txt" href="/forum/">All threads</a>');
      return;
    } finally { clearTimeout(slow); }
    since = seen.isNew(t) ? seen.base : 0; draw(); seen.mark(t);
    const e = want && $('#post-' + want[1], view); if (e) { const show = () => { scrollTo({ top: e.getBoundingClientRect().top + scrollY - 90, behavior: 'instant' }); }; show(); e.focus({ preventScroll: true }); e.classList.add('just'); document.fonts && document.fonts.ready.then(show); }
    else if (want) F.toast('That answer was deleted or hidden.');
  }
  start();
})();

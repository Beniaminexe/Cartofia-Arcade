/* /forum/new/: starting a thread. */
(async () => {
  'use strict';
  const F = window.CartofiaForum, P = window.CartofiaPoll, { $, $$, esc, md, view, IC, api, cut } = F;
  const back = `<p class="bk"><a href="/forum/">${IC.back}All threads</a></p>`;
  const plainPage = (h, p, b) => { view.innerHTML = `<section class="cmp0">${F.camp({ h: 'new', c: 'close top' })}<div class="in one">${back}<h1 id="h" tabindex="-1">${h}</h1><p class="lead">${p}</p><div class="rowq">${b}</div></div></section>`; F.wire(); };
  view.innerHTML = `<section class="cmp0">${F.camp({ h: 'new', c: 'close top' })}<div class="in one">${back}<h1 id="h" tabindex="-1">Start a thread</h1><p class="lead" role="status">One moment.</p></div></section>`;
  const [me, cats] = await Promise.all([F.session, F.loadCats()]);
  if (me === null) { plainPage('Start a thread', 'We couldn’t check if you’re signed in.', '<button type="button" class="fb a" id="again">Try again</button>'); $('#again').onclick = () => location.reload(); return; }
  if (!me) { plainPage('Sign in to start a thread', 'Reading is open to everyone. Writing needs a name.', '<a class="fb a" href="/account/#login">Sign in</a>'); return; }

  const drafts = F.drafts(me), d = drafts.get('new'), wish = (new URLSearchParams(location.search).get('category') || '').toLowerCase();
  const start = [wish, d.cat, 'general'].find(s => cats.some(c => c.slug === s)) || (cats[0] && cats[0].slug) || '';
  const you = { username: me.slug || me.name, display_name: me.name };
  view.innerHTML = `<section class="cmp0" aria-labelledby="h">${F.camp({ h: 'new', folk: [you], me: you, c: 'close top', label: `<span class="lab" id="nl" aria-hidden="true"${d.title ? '' : ' hidden'}><span>${esc(cut(d.title || '', 60))}</span><b>${esc(cut(me.name, 24))}, just now</b></span>` })}
    <div class="in cg"><form class="wf" id="nf" novalidate>${back}<h1 id="h" tabindex="-1">Start a thread</h1>
    ${cats.length ? `<fieldset><legend>Where does it go?</legend>${cats.map(c => `<label class="cc" style="--c:${F.catColor(c)}"><input type="radio" name="ct" value="${esc(c.slug)}"${c.slug === start ? ' checked' : ''}><span><b>${esc(c.name)}</b>${esc(c.description || '')}</span></label>`).join('')}</fieldset>` : ''}
    <label class="ft" for="nt">Title</label><input type="text" id="nt" maxlength="200" autocomplete="off" value="${esc(d.title || '')}" aria-describedby="te"><p class="er" id="te" role="alert"></p><p class="ft" aria-hidden="true">What do you want to say?</p>${F.editor('new', 'What do you want to say?', d.body || '', 7, '')}<div id="pollbox"></div>
    <div class="sb"><button class="fb a" id="send">Post it</button><p>Everyone can read it. You can change it later.</p></div></form><aside class="lv" aria-label="Preview"><h2>How it will look</h2><div class="opn" id="lv"></div></aside></div></section>`;
  F.wire();
  const ti = $('#nt'), form = $('#nf'), send = $('#send'), cat = () => ($('[name=ct]:checked') || {}).value || '';
  let timer, posted = false;
  const live = () => { const t = ti.value.trim(), b = box.ta.value.trim(), c = cats.find(x => x.slug === cat()), l = $('#nl'); $('#lv').innerHTML = `<p class="fl0">${c ? `<span class="ct" style="--c:${F.catColor(c)}">${esc(c.name)}</span>` : ''}</p><p class="h1">${esc(t) || '<i>Your title</i>'}</p><div class="md">${b ? md(b) : '<p><i>And what you write.</i></p>'}</div>${P.preview(poll.value)}`; l.hidden = !t; $('span', l).textContent = cut(t, 60); };
  const keep = () => { live(); clearTimeout(timer); timer = setTimeout(() => { if (posted) return; drafts.set('new', { title: ti.value, body: box.ta.value, cat: cat(), poll: poll.value }); box.note(ti.value || box.ta.value ? 'Draft kept on this device' : ''); }, 350); };
  const box = F.wireEditor('new', { onInput: keep }), poll = P.builder($('#pollbox'), d.poll, () => keep()); live(); if (d.title || d.body) box.note('Your draft is back');
  const titleSays = m => { $('#te').textContent = m; m ? ti.setAttribute('aria-invalid', 'true') : ti.removeAttribute('aria-invalid'); };
  ti.addEventListener('input', () => { titleSays(''); keep(); }); $$('[name=ct]').forEach(x => x.addEventListener('change', keep));
  form.onsubmit = async e => {
    e.preventDefault(); if (send.disabled) return;
    const title = ti.value.trim(), body = box.ta.value.trim();
    if (!title) { titleSays('Give it a title, so people know what it’s about.'); ti.focus(); return; }
    if ($('[data-busy]')) { box.fail('One moment, a picture is still on its way.'); return; }
    const ask = poll.take(); if (ask === false) return;
    let done; box.fail('');
    try { done = await F.sending(send, () => api('/threads', { method: 'POST', body: { title, body, category: cat() || null, ...(ask ? { poll: ask } : {}) } })); } catch (x) { box.fail(F.problem(x)); return; }
    posted = true; send.disabled = true; clearTimeout(timer); drafts.set('new', null); F.seen.mark(done.thread);
    scrollTo({ top: 0, behavior: F.moving() ? 'smooth' : 'instant' }); F.flare(); F.toast('Your thread is up');
    setTimeout(() => { location.href = '/forum/thread/?id=' + done.thread.id; }, F.moving() ? 1300 : 200);
  };
})();

/* Polls in the forum: the part of "Start a thread" that makes one, and the poll inside a thread. */
window.CartofiaPoll = (() => {
  'use strict';
  const F = window.CartofiaForum, { $, $$, esc, api, plural, at } = F;
  const DAYS = [[0, 'Until I end it'], [1, 'One day'], [3, 'Three days'], [7, 'A week'], [14, 'Two weeks'], [30, 'A month']], MOST = 10;

  /* ---------------- making one ---------------- */
  function builder(host, start, onChange) {
    let on = !!start, p = start || { options: ['', ''], multi: false, add: false, days: 0 };
    const row = (v, i) => `<li><label class="vh" for="po${i}">Answer ${i + 1}</label><input type="text" id="po${i}" maxlength="80" autocomplete="off" placeholder="Answer ${i + 1}" value="${esc(v)}">${p.options.length > 2 ? `<button type="button" class="px" data-x="${i}" aria-label="Take answer ${i + 1} out">×</button>` : ''}</li>`;
    function draw(focus) {
      host.innerHTML = on ? `<fieldset class="pb"><legend>Poll</legend><p class="ph">Your title is the question.</p><ol>${p.options.map(row).join('')}</ol>
        <div class="pr"><button type="button" class="fb q s" data-p="more"${p.options.length >= MOST ? ' disabled' : ''}>Another answer</button><button type="button" class="fb q s" data-p="yesno">Yes or no</button></div>
        <label class="pc"><input type="checkbox" data-k="multi"${p.multi ? ' checked' : ''}><span>People can pick more than one</span></label>
        <label class="pc"><input type="checkbox" data-k="add"${p.add ? ' checked' : ''}><span>People can add their own answer</span></label>
        <p class="where"><label for="pd">It runs</label><select id="pd">${DAYS.map(([d, n]) => `<option value="${d}"${d === p.days ? ' selected' : ''}>${n}</option>`).join('')}</select><button type="button" class="txt" data-p="off">No poll after all</button></p><p class="er" id="pe" role="alert"></p></fieldset>`
        : '<button type="button" class="fb q s" data-p="on">Add a poll</button>';
      if (focus != null) { const i = $$('ol input', host)[focus]; if (i) i.focus(); }
    }
    host.addEventListener('input', e => { const i = /^po(\d+)$/.exec(e.target.id); if (i) p.options[+i[1]] = e.target.value; else if (e.target.dataset.k) p[e.target.dataset.k] = e.target.checked; else if (e.target.id === 'pd') p.days = +e.target.value; const er = $('#pe', host); if (er) er.textContent = ''; onChange(); });
    host.addEventListener('keydown', e => { const i = /^po(\d+)$/.exec(e.target.id); if (!i || e.key !== 'Enter') return; e.preventDefault(); if (+i[1] === p.options.length - 1 && p.options.length < MOST) { p.options.push(''); draw(p.options.length - 1); } else { const n = $$('ol input', host)[+i[1] + 1]; if (n) n.focus(); } });
    host.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.x) { p.options.splice(+b.dataset.x, 1); draw(Math.min(+b.dataset.x, p.options.length - 1)); }
      else if (b.dataset.p === 'on') { on = true; draw(0); } else if (b.dataset.p === 'off') { on = false; draw(); $('button', host).focus(); }
      else if (b.dataset.p === 'more') { p.options.push(''); draw(p.options.length - 1); }
      else if (b.dataset.p === 'yesno') { p.options = ['Yes', 'No']; draw(); $('[data-p=more]', host).focus(); }
      onChange();
    });
    draw();
    return {
      get value() { return on ? p : null; },
      // What goes to the server, or false after saying what is missing.
      take() {
        if (!on) return null; const l = p.options.map(o => o.trim()).filter(Boolean);
        if (new Set(l.map(o => o.toLowerCase())).size < 2) { $('#pe', host).textContent = 'A poll needs at least two different answers.'; const i = $$('ol input', host).find(x => !x.value.trim()) || $('ol input', host); i.focus(); return false; }
        return { options: l, multi: p.multi, add: p.add, days: p.days };
      },
    };
  }
  function preview(p) { const l = p && p.options.map(o => o.trim()).filter(Boolean); return l && l.length ? `<div class="poll"><ul>${l.map(o => `<li><span class="pv0"><i class="${p.multi ? 'sq0' : ''}"></i>${esc(o)}</span></li>`).join('')}</ul></div>` : ''; }

  /* ---------------- answering one ---------------- */
  let look = false, busy = false;
  const end = p => {
    if (p.closed) return 'It’s over'; if (!p.closes_at) return ''; const h = (at(p.closes_at) - Date.now()) / 36e5;
    return h < 1 ? 'Ends within the hour' : h < 36 ? `Ends in ${plural(Math.round(h), 'hour')}` : `Ends in ${plural(Math.round(h / 24), 'day')}`;
  };
  function html(t, me, own) {
    const p = t.poll; if (!p) return ''; const open = !p.closed && !!me, show = p.closed || !me || p.mine.length || look, most = Math.max(1, ...p.options.map(o => o.votes));
    const li = o => {
      const mine = p.mine.includes(o.id), pc = p.voters ? Math.round(o.votes / p.voters * 100) : 0, in_ = `<i class="${p.multi ? 'sq0' : ''}" aria-hidden="true"></i><b>${esc(o.text)}</b>${show ? `<span class="pn">${o.votes}<small>${pc}%</small></span>` : ''}`;
      return `<li class="${mine ? 'mine' : ''}${show && o.votes === most && o.votes ? ' top' : ''}"${show ? ` style="--w:${pc}%"` : ''}>${open ? `<button type="button" class="pv0" data-vote="${o.id}" aria-pressed="${mine}">${in_}</button>` : `<span class="pv0">${in_}</span>`}${o.remove && open ? `<button type="button" class="px" data-gone="${o.id}" aria-label="Take out ${esc(o.text)}">×</button>` : ''}</li>`;
    };
    const say = [p.voters ? (p.voters === 1 ? 'One person has voted' : p.voters + ' people have voted') : 'Nobody has voted yet', end(p)].filter(Boolean).join('. ');
    return `<div class="poll" id="poll" role="group" aria-label="Poll"><ul>${p.options.map(li).join('')}</ul>${open && p.add ? '<form class="pa" novalidate><label class="vh" for="pown">Your own answer</label><input type="text" id="pown" maxlength="80" autocomplete="off" placeholder="Or write your own answer"><button class="fb q s">Add it</button></form>' : ''}
      <p class="pf"><span role="status">${say}.</span>${open && p.multi ? '<span>Pick as many as you like.</span>' : ''}${!me && !p.closed ? '<a href="/account/#login">Sign in to vote</a>' : ''}${open && !show ? '<button type="button" class="txt" data-look>See the numbers</button>' : ''}${open && own ? '<button type="button" class="txt" data-end>End the poll</button>' : ''}</p></div>`;
  }
  /* One listener on the page: the poll is drawn again after every answer. get() -> { t, redraw } */
  function wire(view, get) {
    async function send(path, opt, focus) {
      if (busy) return; busy = true; const { t, redraw } = get(), box = $('#poll', view); box.classList.add('wait');
      try { t.poll = (await api(`/threads/${t.id}${path}`, opt)).poll; redraw(); const e = focus && $(focus, view); if (e) e.focus({ preventScroll: true }); }
      catch (e) { F.toast(e.safety ? 'You can read, but you can’t vote just now.' : e.message); if (e.status === 409) { try { const d = await api(`/threads/${t.id}?limit=1`); t.poll = d.thread.poll; redraw(); } catch { /* the words above are enough */ } } }
      finally { busy = false; const b = $('#poll', view); if (b) b.classList.remove('wait'); }
    }
    view.addEventListener('click', e => {
      const b = e.target.closest('#poll button'); if (!b) return; const { t, redraw } = get(), p = t.poll;
      if (b.dataset.vote) { const id = +b.dataset.vote, has = p.mine.includes(id), next = p.multi ? (has ? p.mine.filter(x => x !== id) : [...p.mine, id]) : has ? [] : [id]; send('/vote', { method: 'PUT', body: { options: next } }, `[data-vote="${id}"]`); }
      else if (b.dataset.gone) send('/poll/options/' + b.dataset.gone, { method: 'DELETE' }, '#poll button');
      else if ('look' in b.dataset) { look = true; redraw(); const f = $('#poll button', view); if (f) f.focus({ preventScroll: true }); }
      else if ('end' in b.dataset) { F.win('End the poll?', '<p>Nobody can vote after that. The numbers stay.</p><div class="rowq"><button type="button" class="fb a" data-ok>End it</button><button type="button" class="fb q" data-c>Keep it open</button></div>', b); $('[data-ok]', F.WIN).onclick = () => { F.WIN.close(); send('/poll/close', { method: 'POST', body: {} }, '#h'); }; }
    });
    view.addEventListener('submit', e => { if (!e.target.closest('.pa')) return; e.preventDefault(); const v = $('#pown', view).value.trim(); if (!v) { $('#pown', view).focus(); return; } send('/poll/options', { method: 'POST', body: { text: v } }, '#poll [aria-pressed=true]'); });
  }
  return { builder, preview, html, wire };
})();

// A question in the announcement bar. One tap answers it, the results show for a moment, then it is gone for good.
const STYLE = `.ask{--l:#8d6bff;pointer-events:auto;padding:12px 14px 14px;border-radius:14px;background:#c5b5ff;color:#191333;font:600 15px/1.4 Nunito,Outfit,sans-serif;box-shadow:0 8px 26px #07041744;overflow-wrap:anywhere;transition:opacity .35s,transform .35s}
.ask.bye{opacity:0;transform:translateY(-8px)}
.ask .ask-top{display:flex;align-items:flex-start;gap:10px;margin:0 0 9px;padding:0;background:none;border:0;position:static}.ask p{margin:0;font:inherit;font-weight:800;color:inherit}
.ask .ask-x{margin:-8px -8px -4px auto;flex:none;width:44px;height:44px;border:0;background:none;color:inherit;font:24px/1 sans-serif;cursor:pointer}
.ask ul{list-style:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr));gap:7px}
.ask li{margin:0;padding:0}.ask li button,.ask li div{position:relative;display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:44px;padding:8px 13px;box-sizing:border-box;border:2px solid #191333;border-radius:11px;background:#fff;color:#191333;font:inherit;font-weight:700;text-align:left;overflow:hidden}
.ask li button{cursor:pointer}.ask li button:hover{background:#efe9ff}.ask button:focus-visible{outline:3px solid #191333;outline-offset:2px}.ask li button:disabled{opacity:.6;cursor:default}
.ask li div::before{content:'';position:absolute;inset:0 auto 0 0;width:calc(var(--n)*1%);background:#a5f2b0}.ask li div>*{position:relative}.ask li b{flex:none;white-space:nowrap}.ask li .mine{border-width:3px}
.ask small{display:block;margin-top:8px;font:inherit;font-size:13px;font-weight:600}
@media (prefers-reduced-motion:reduce){.ask{transition:none}}`;
const KEY = 'cartofia-asked';
const done = () => { try { return +localStorage.getItem(KEY) || 0; } catch { return 0; } };
const later = id => { try { return sessionStorage.getItem(KEY) === String(id); } catch { return false; } };
const make = (tag, text, name) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (name) e.className = name; return e; };

/** Gives the box for question `id`, or null when there is nothing to ask this person. gone() is called once it has left the page. */
export async function ask(id, gone = () => {}) {
  if (done() >= id || later(id)) return null;
  const response = await fetch('/api/site/poll', {cache: 'no-store'});
  if (!response.ok) return null;
  const {poll} = await response.json();
  if (!poll || !Array.isArray(poll.options)) return null;
  if (!document.getElementById('ask-style')) { const s = make('style', STYLE); s.id = 'ask-style'; document.head.append(s); }
  const box = make('section', undefined, 'ask'), top = make('div', undefined, 'ask-top'), list = make('ul'), words = make('small'), x = make('button', '×', 'ask-x');
  const title = make('p', poll.question);
  title.id = 'ask-title'; box.setAttribute('aria-labelledby', title.id); words.setAttribute('role', 'status'); x.type = 'button'; x.setAttribute('aria-label', 'Not now');
  const leave = () => { box.classList.add('bye'); setTimeout(() => { box.remove(); gone(); }, 380); };
  x.onclick = () => { try { sessionStorage.setItem(KEY, String(poll.id)); } catch {} leave(); };
  const buttons = poll.options.map((text, i) => {
    const b = make('button', text), li = make('li');
    b.type = 'button'; b.onclick = () => choose(i); li.append(b); list.append(li);
    return b;
  });
  let busy = false;
  async function choose(option) {
    if (busy) return;
    busy = true; buttons.forEach(b => { b.disabled = true; }); words.textContent = '';
    try {
      const r = await fetch(`/api/site/poll/${poll.id}/vote`, {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({option})});
      const d = await r.json().catch(() => ({}));
      if (r.ok || d.closed) { try { localStorage.setItem(KEY, String(poll.id)); } catch {} }
      if (d.closed) return leave();
      if (!r.ok) throw Error(d.error || 'That did not get through. Try again.');
      list.replaceChildren(...poll.options.map((text, i) => {
        const row = make('div', undefined, i === option && !d.again ? 'mine' : ''), li = make('li');
        row.style.setProperty('--n', d.shares[i]); row.append(make('span', text), make('b', d.shares[i] + '%')); li.append(row);
        return li;
      }));
      words.textContent = d.again ? 'You had answered this one already. Thank you!' : 'Thank you! That is how it stands.';
      x.onclick = leave; x.setAttribute('aria-label', 'Close');
      setTimeout(leave, 5000);          // no waiting for the pointer to go: after a tap a phone thinks it is still there
    } catch (error) {
      busy = false; buttons.forEach(b => { b.disabled = false; });
      words.textContent = error instanceof TypeError ? 'No connection. Try again.' : error.message;
    }
  }
  top.append(title, x); box.append(top, list, words);
  return box;
}

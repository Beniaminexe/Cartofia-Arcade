/* Small helpers for the drawers. Text from people or the server only ever goes in as text. */
export const $ = id => document.getElementById(id);

export function node(tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  return el;
}

export class Refused extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

/* One question to the server. The first answers may already be on their way: the page asks for them in its <head>. */
export async function call(url, {body, headers, method} = {}) {
  const early = !body && !method && window.acEarly?.[url];
  if (early) delete window.acEarly[url];
  let res, data = null;
  try {
    res = await Promise.race([
      early || fetch(url, {method: method || (body ? 'POST' : 'GET'), cache: 'no-store', credentials: 'include',
        headers: body ? {'Content-Type': 'application/json', ...headers} : {...headers}, body: body ? JSON.stringify(body) : undefined}),
      new Promise((_, no) => setTimeout(no, 15000, Error('slow'))),
    ]);
  } catch { throw new Refused('Cartofia didn’t answer. Check your connection and try again.', 0); }
  try { data = await res.json(); } catch { /* not our server's own answer */ }
  if (!res.ok || !data || typeof data !== 'object') throw new Refused((res.status < 500 || res.status === 503) && typeof data?.error === 'string' ? plain(data.error) : 'That didn’t work just now. Please try again in a moment.', res.status);
  return data;
}
const plain = text => text.replace(/(\d)–(\d)/g, '$1 to $2').slice(0, 240);

/* The few words on the front of a drawer. tone: on, off, bad or wait. */
export function front(id, text, tone) {
  const el = $(id).querySelector('.st');
  el.textContent = text;
  el.dataset.tone = tone;
}

/* Swaps a button for a question with two answers. Gives back true or false, and puts the button back. */
export function ask(button, question, yes, no) {
  return new Promise(done => {
    const box = node('div', null, 'ask'), a = node('button', yes, 'fb r'), b = node('button', no, 'fb q');
    a.type = b.type = 'button';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', question);
    box.append(node('p', question), a, b);
    const end = answer => { box.replaceWith(button); if (!answer) button.focus(); done(answer); };
    a.onclick = () => end(true);
    b.onclick = () => end(false);
    box.onkeydown = e => { if (e.key === 'Escape') end(false); };
    button.replaceWith(box);
    b.focus();
  });
}

export const stamp = value => {
  const d = new Date(typeof value === 'number' ? value * 1000 : value);
  return Number.isNaN(+d) ? 'at an unknown time' : d.toLocaleString('en-GB', {dateStyle: 'medium', timeStyle: 'short'});
};

/* "Try again" after a failure. */
export function again(run) {
  const b = node('button', 'Try again', 'fb q');
  b.type = 'button';
  b.onclick = run;
  return b;
}

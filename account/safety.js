/* The safety drawer (warnings, restrictions, appeals, reports) and the browsers you are signed in on. */
import {$, node, call, front, ask, again, stamp} from '/account/kit.js?v=1';

const AREAS = {site: 'All of Cartofia', user: 'Community', forum: 'Forum', arcade: 'Arcade', minecraft: 'Minecraft'};
const KINDS = {kick: 'signed out by staff', warn: 'warning', mute: 'mute', ban: 'ban'};
const header = {'X-Cartofia-Safety': '1'};
const list = $('safetyUpdates'), status = $('safetyStatus'), report = $('playerReport');
let items = null, turn = 0, live = false;

/* One more part of the site, for the members who may see it. */
export function area(key, label) {
  AREAS[key] = label;
  const o = node('option', label);
  o.value = key;
  report.querySelector('select').append(o);
  if (items) draw();
}

function submit(form, payload, thanks) {
  form.onsubmit = async e => {
    e.preventDefault();
    const send = form.querySelector('button'), data = Object.fromEntries(new FormData(form));
    if (send.disabled) return;
    data.message = data.message.replace(/\s+/g, ' ').trim(); // the server takes one line
    if (data.message.length < 8) { status.textContent = 'Please write a little more, at least 8 letters.'; form.elements.message.focus(); return; }
    send.disabled = true;
    status.textContent = 'Sending.';
    try {
      await call('/api/safety/me', {body: {...payload, ...data}, headers: header});
      form.reset();
      form.closest('details').open = false;
      status.textContent = thanks;
      await refresh();
    } catch (err) { status.textContent = err.message; }
    finally { send.disabled = false; status.scrollIntoView({block: 'nearest'}); }
  };
}

function field(label, hint) {
  const wrap = node('label', label, 'fd'), box = node('textarea');
  Object.assign(box, {name: 'message', required: true, minLength: 8, maxLength: 600, rows: 3});
  wrap.append(box);
  if (hint) wrap.append(node('small', hint));
  return wrap;
}

function notice(item) {
  const card = node('article', null, item.active ? 'case now' : 'case');
  card.append(node('h3', `${Object.hasOwn(AREAS, item.scope) ? AREAS[item.scope] : 'Another part of Cartofia'}: ${Object.hasOwn(KINDS, item.kind) ? KINDS[item.kind] : 'notice'}`), node('small', `Case ${item.id}, ${stamp(item.created)}`));
  if (item.active) card.append(node('b', item.expires ? 'Until ' + stamp(item.expires) : 'Until staff lift it'));
  card.append(node('p', item.reason));
  if (item.lifted) card.append(node('p', `Lifted ${stamp(item.lifted)}. ${item.lift_reason || ''}`));
  else if (!item.active && item.expires) card.append(node('small', 'Ended ' + stamp(item.expires)));
  if (item.appeal) {
    card.append(node('p', 'You wrote: ' + item.appeal));
    if (!item.decision) card.append(node('b', 'Waiting for staff to read it'));
    else if (!item.lifted || item.decision !== 'accept') card.append(node('p', `${item.decision === 'accept' ? 'Staff agreed' : 'Staff said no'}. ${item.response || ''}`));
  } else if (!item.lifted && (!item.expires || item.active)) {
    const more = node('details'), form = node('form'), send = node('button', 'Send appeal', 'fb a');
    form.append(field('What should staff look at again?', 'You can appeal each case once.'), send);
    more.append(node('summary', 'Appeal this'), form);
    submit(form, {action: 'appeal', case: item.id}, 'Your appeal is with staff now.');
    card.append(more);
  }
  return card;
}

function draw() {
  const now = items.filter(i => i.active).length;
  list.replaceChildren(...items.map(notice));
  if (!items.length) list.append(node('p', 'No warnings and no restrictions. All good.'));
  report.hidden = items.some(i => i.active && i.scope === 'site');
  front('safety', now ? (now === 1 ? 'One restriction right now' : now + ' restrictions right now') : items.length ? (items.length === 1 ? 'One note from staff' : items.length + ' notes from staff') : 'No warnings', now ? 'bad' : items.length ? 'wait' : 'on');
}

const writing = () => [...list.querySelectorAll('textarea')].some(t => t.value.trim());
async function refresh() {
  const v = ++turn;
  try {
    const data = await call('/api/safety/me');
    if (v !== turn) return;
    items = Array.isArray(data.items) ? data.items : [];
    draw();
  } catch (e) {
    if (v !== turn) return;
    list.replaceChildren(node('p', e.status === 401 ? 'Please sign out and in again to see this.' : 'We couldn’t check for warnings just now.'), ...(e.status === 401 ? [] : [again(refresh)]));
    front('safety', 'Couldn’t check', 'off');
  }
}

/* ---- browsers ---- */
const sessions = $('security'), devices = $('personalDevices'), message = $('deviceStatus');
let round = 0;
function device(d) {
  const li = node('li'), words = node('div');
  words.append(node('strong', d.device), node('small', d.current ? 'This browser' : 'Last used ' + stamp(d.last_used)), node('small', `Signed in ${stamp(d.created)}. Ends ${stamp(d.expires)}.`));
  li.append(words);
  if (d.current) { li.className = 'here'; return li; }
  const end = node('button', 'Sign out', 'fb q');
  end.type = 'button';
  end.setAttribute('aria-label', `Sign out ${d.device}, last used ${stamp(d.last_used)}`);
  end.onclick = async () => {
    if (!await ask(end, 'Sign this browser out? A game open there will close.', 'Sign it out', 'Leave it')) return;
    const v = round;
    end.disabled = true;
    try {
      await call('/api/safety/sessions', {body: {ref: d.ref}, headers: header});
      if (v !== round) return;
      li.remove();
      message.textContent = 'That browser is signed out.';
      message.focus();
    } catch (e) {
      if (v !== round) return;
      message.textContent = e.message;
      end.disabled = false;
      end.focus();
    }
  };
  li.append(end);
  return li;
}
export async function browsers() {
  const v = ++round;
  devices.replaceChildren();
  message.textContent = '';
  if (!live || !sessions.classList.contains('open') || document.hidden) return;
  message.textContent = 'Looking.';
  try {
    const data = await call('/api/safety/sessions');
    if (v !== round) return;
    const all = data.devices.map(device), some = all.length > 6 ? all.slice(0, 5) : all;
    devices.replaceChildren(...some);
    if (some.length < all.length) {
      const li = node('li'), more = node('button', `Show all ${all.length}`, 'fb q');
      more.type = 'button';
      more.onclick = () => { li.replaceWith(...all.slice(5)); all[5].querySelector('button')?.focus(); };
      li.append(more);
      devices.append(li);
    }
    message.textContent = '';
  } catch (e) {
    if (v !== round) return;
    message.textContent = e.status === 401 ? 'Please sign out and in again to see this list.' : 'We couldn’t load this list just now.';
    if (e.status !== 401) { const li = node('li'); li.append(again(browsers)); devices.replaceChildren(li); }
  }
}

export function start(name) {
  live = true;
  submit(report.querySelector('form'), {action: 'report'}, 'Thank you. Your report is with staff now.');
  if (name) { report.open = true; report.querySelector('[name=player]').value = name.slice(0, 100); }
  browsers();
  // Nothing private stays on a screen that was put away. What somebody is writing does.
  document.addEventListener('visibilitychange', () => {
    browsers();
    if (writing()) return;
    if (document.hidden) { turn++; list.replaceChildren(); } else refresh();
  });
  addEventListener('pagehide', () => { round++; devices.replaceChildren(); });
  return refresh();
}
export {refresh};

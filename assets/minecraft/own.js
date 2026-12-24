/* A world of your own on the Minecraft page. minecraft.js loads this only for people the server says have one, or may make one. */
export function start(box, first, { $, $$, T, put, getJSON, auth, ago, plain, problem, file, pupils, ICON, GEO, IMG, WAIT }) {
  const URL_ME = '/api/minecraft/servers/me';
  let own = first, busy = '', note = '', wakingUntil = 0, noteUntil = 0, drawn = '';
  const btn = (cls, act, label, off) => `<button class="mb ${cls}" type="button" data-act="${act}"${off ? ' disabled' : ''}>${label}</button>`;
  box.innerHTML = '<div></div><p class="sr" role="status"></p>';
  const [body, live] = box.children;

  function show() {
    const s = own?.server;
    if (!own || (!s && !own.can_create)) { drawn = body.innerHTML = ''; return; }
    if (s?.running === true) wakingUntil = 0;
    const waking = Date.now() < wakingUntil, up = s?.running === true && s.state === 'ready';
    const pic = `<div class="pic" aria-hidden="true">${file('own-off', true)}<img class="lit" src="${IMG}own-on.webp" alt="" loading="lazy">${pupils(GEO.ownEyes, GEO.ownEye)}</div>`;
    let title, main = '', side = '';
    if (!s) {
      title = 'You may have a world of your own';
      side = `<p>Small, private, plain survival. It sleeps when it’s empty, and it’s removed after three months without play.</p><div class="rowq">${btn('a', 'make', busy === 'make' ? 'Making it' : 'Make my world', busy)}</div>`;
    } else if (s.state === 'pending') {
      title = 'Your world isn’t finished yet';
      side = `<p>Something stopped halfway while it was being made. Nothing is lost.</p>${own.can_create ? `<div class="rowq">${btn('a', 'make', busy === 'make' ? 'Making it' : 'Finish making it', busy)}</div>` : ''}`;
    } else if (s.state === 'deleting') {
      title = 'Your world is being deleted';
      side = '<p>This can take a few minutes. If you didn’t expect it, ask on Discord.</p>';
    } else {
      title = `Your own world ${up ? 'is awake' : waking ? 'is waking up' : s.running === false ? 'is asleep' : 'is out of sight'}`;
      main = s.address ? `<div class="sign"><span>Its own address<strong>${T(s.address)}</strong></span><button class="mb q" type="button" data-copy="">${ICON.copy}<span data-l>Copy</span></button></div>` : '<div class="sign note"><p>Its address isn’t ready yet. It shows up here as soon as it is.</p></div>';
      const active = ago(s.last_active_at), made = ago(s.created_at);
      side = `${waking ? `<p>${WAIT}</p>` : up ? '<p>It goes to sleep by itself when it’s empty.</p>' : s.running === false ? '<p>This one doesn’t wake by itself, so wake it before you join.</p>' : '<p>We can’t tell right now if it’s awake.</p>'}<p>${active ? `Last active ${active}. ` : ''}${made ? `Made ${made}.` : ''}</p>
        <div class="rowq">${up ? btn('q', 'ownstop', ICON.moon + (busy === 'stop' ? 'Putting it to sleep' : 'Put it to sleep'), busy) : btn('a', 'ownstart', ICON.sun + (busy === 'start' || waking ? 'Waking it' : 'Wake it'), busy || waking)}</div>`;
    }
    const manage = own.manage_worlds ? '<p><a class="txt" href="/admin/#minecraft">Manage worlds</a></p>' : '';
    const html = `<div class="priv"><section class="own in${up ? ' up' : ''}${!s ? ' new' : ''}${waking || busy === 'start' || busy === 'make' ? ' busy' : ''}" aria-labelledby="mcOwnTitle"><div class="ow">${pic}${main}</div><div><h2 class="big" id="mcOwnTitle" tabindex="-1">${title}</h2>${side}<div class="nte">${note}</div>${manage}</div></section></div>`;
    if (html === drawn) return;                 /* nothing new: leave the picture and the focus alone */
    const at = document.activeElement, focus = body.contains(at) ? at.dataset.act || (at.dataset.copy ? 'copy' : 'x') : '';
    put(body, drawn = html);
    const copy = $('[data-copy]', body);
    if (copy) { copy.dataset.copy = s.address; copy.setAttribute('aria-label', `Copy the address ${s.address}`); }
    if (focus) ((focus === 'copy' ? copy : $(`[data-act="${focus}"]:not([disabled])`, body)) || $('#mcOwnTitle', body)).focus({ preventScroll: true });
    const words = `${title}. ${$('.nte > p', body)?.textContent || ''}`;
    if (live.textContent !== words) live.textContent = words;
  }

  async function refresh() {
    if (busy) return;
    const r = await getJSON(URL_ME, { headers: auth() }, 15000);
    if (r.ok) own = r.data;
    else if (r.status === 401 || r.status === 403) own = null;
    else if (own?.server) own = { ...own, server: { ...own.server, running: null } };
    if (busy) return;
    if (noteUntil && Date.now() > noteUntil) { note = ''; noteUntil = 0; }
    show();
  }

  async function act(kind) {
    if (busy) return;
    busy = kind;
    noteUntil = 0;
    note = kind === 'make' ? '<p>Making your world. This can take a minute.</p>' : kind === 'stop' ? '<p>Saving the world.</p>' : '';
    show();
    const r = await getJSON(URL_ME + (kind === 'make' ? '' : '/' + kind), { method: 'POST', headers: auth() }, 100000);
    note = '';
    if (!r.ok) note = problem(plain(r.status, r.data.error));
    else if (kind === 'stop') note = await followStop(r.data.status_url);
    else if (r.data.start_error) note = problem({ text: 'Your world is made, but it didn’t start. Try waking it.', detail: String(r.data.start_error) });
    else {
      wakingUntil = noteUntil = Date.now() + 150000;
      note = '<p>It can take a minute or two before you can join. If your Discord is linked, you get a message there when it’s ready.</p>';
    }
    busy = '';
    await refresh();
  }

  /* the server saves first, checks the save, then stops. It tells us how far it is */
  async function followStop(url) {
    if (!/^\/api\/minecraft\/servers\/me\/stop\/[0-9a-f]{32}$/.test(url || '')) return problem({ text: 'The server didn’t say how the stop is going. Look again in a minute.' });
    let misses = 0;
    for (const end = Date.now() + 9 * 60000; Date.now() < end;) {
      await new Promise(f => setTimeout(f, 2000));
      const r = await getJSON(url, { headers: auth() }), job = r.data.job;
      if (!r.ok || !job) {
        if ((r.status === 0 || r.status >= 500) && ++misses < 4) continue;
        return problem(plain(r.status, r.data.error));
      }
      misses = 0;
      if (job.state === 'completed' && job.save_verified && job.exited) return '<p>Saved, and asleep.</p>';
      if (job.state === 'already_stopped' && job.exited) return '<p>It was asleep already.</p>';
      if (job.state === 'failed') return problem(plain(502, job.error || 'The stop could not be confirmed. Your world may still be awake.'));
      note = job.state === 'stopping' ? '<p>Everything is saved. Going to sleep.</p>' : '<p>Saving the world.</p>';
      show();
    }
    return problem({ text: 'This is taking very long. Check again before you wake it.' });
  }

  show();
  return { refresh, act: { make: () => act('make'), ownstart: () => act('start'), ownstop: () => act('stop') } };
}

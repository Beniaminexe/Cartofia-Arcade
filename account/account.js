/*
  /account/: the hall of your house. A chest of drawers, one for each thing you can set.
  Signed out it is the front of the house: sign in, or make an account.
  The first answers are asked for in the page's <head>, and the hall is drawn at once for somebody this tab knows.
*/
import {$, front} from '/account/kit.js?v=1';
import {minecraft, discord} from '/account/links.js?v=1';
import * as safety from '/account/safety.js?v=1';

const REGISTER = 'https://accounts.cartofia.com/if/flow/cartofia-enrollment/';
const HUE = {nightmarket: ['#ffd84a', '#ff6b4a'], ocean: ['#8fd0ff', '#2fd6e6'], neon: ['#d9a6ff', '#ff7ac0'], ember: ['#ffd06a', '#ff7a4d'], matrix: ['#a5f28f', '#2fd6c0'], synthwave: ['#ff8fa8', '#b98bff']};
const site = window.cartofiaSite, main = $('main'), params = new URLSearchParams(location.search);
const stored = key => { try { return sessionStorage.getItem(key) || localStorage.getItem(key); } catch { return null; } };
const {show, signIn, face} = window.acPage;

/* ---- drawers ---- */
const drawers = [...document.querySelectorAll('.dr[id]')];
function open(id, yes = true) {
  const d = $(id);
  d.classList.toggle('open', yes);
  d.querySelector('h2 button').setAttribute('aria-expanded', yes);
  d.querySelector('.ins').hidden = !yes;
  if (id === 'security') safety.browsers();
}
for (const d of drawers) {
  d.querySelector('h2 button').addEventListener('click', () => {
    const yes = !d.classList.contains('open');
    open(d.id, yes);
    if (!yes) return;
    // Bring what came out into view, but never push the drawer itself under the header.
    const css = getComputedStyle(document.documentElement), px = name => parseFloat(css.getPropertyValue(name)) || 0;
    const r = d.getBoundingClientRect(), under = r.bottom - (innerHeight - px('--dock-h') - 12), above = r.top - px('--shell-h') - 10;
    if (under > 0 && above > 0) scrollBy({top: Math.min(under, above), behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
  });
}
/* Old addresses: /account/#safety, #discord, #minecraft. The new drawers have one too. */
function toHash(again) {
  const d = drawers.find(x => '#' + x.id === location.hash);
  if (!d) return;
  open(d.id);
  const target = d.id === 'safety' && $('playerReport').open ? $('playerReport') : d;
  target.scrollIntoView({behavior: 'instant', block: 'start'});
  if (again === true && d.id === 'safety') safety.refresh();
}
addEventListener('hashchange', () => { if (location.hash === '#login') signIn(); else if (!$('dashView').hidden) toHash(true); });

/* ---- notifications: the shared module does the work, the front of the drawer repeats what it says ---- */
function notifications() {
  const box = $('invitePush'), says = box.querySelector('[role=status]'), button = box.querySelector('button');
  const tell = () => {
    const on = button.textContent === 'Turn off' && !button.hidden, t = says.textContent;
    button.classList.toggle('q', on);
    button.classList.toggle('a', !on);
    front('notifications', on ? 'On for this browser' : /^Off/.test(t) ? 'Off for this browser' : /Install/.test(t) ? 'Add Cartofia to your phone first' : /^Allow/.test(t) ? 'Blocked by this browser' : /^Could not/.test(t) ? 'That didn’t work' : t ? 'Not available here' : 'Checking', on ? 'on' : t ? 'off' : 'wait');
  };
  new MutationObserver(tell).observe(box, {subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden']});
  import('/assets/invite-push.js?v=1').then(m => m.mountAccount(box)).catch(() => { says.textContent = 'Phone notifications are unavailable right now.'; });
}

/* ---- the hall ---- */
let started = false;
function hall(user, token) {
  const name = String(user.display_name || user.username || 'You'), slug = user.username_slug || user.username;
  const [a, b] = Object.hasOwn(HUE, user.theme) ? HUE[user.theme] : HUE.nightmarket;
  main.style.setProperty('--a1', a);
  main.style.setProperty('--a2', b);
  $('name').textContent = name;
  $('name').style.setProperty('--fs', Math.max(22, Math.min(38, 330 / Math.max(1, name.length))) + 'px');
  $('mail').textContent = user.email || '';
  $('who').textContent = user.username || '';
  if (slug) $('yourPage').href = $('frame').href = '/u/' + encodeURIComponent(slug);
  face(user.avatar_url, name);
  show('dash');
  if (!started) start(token);
}
function start(token) {
  started = true;
  notifications();
  let back = null;
  if (params.has('discord')) {
    back = {ok: params.get('discord') === 'ok', msg: params.get('msg') || ''};
    history.replaceState(null, '', '/account/#discord');
  }
  minecraft();
  discord(token, back);
  const name = location.hash === '#safety' ? params.get('report') : '';
  safety.start(name).then(() => { if (location.hash === '#safety') toHash(); });
  toHash();
}

function signOut(e) {
  e?.preventDefault();
  try {
    for (const k of ['oidc_access_token', 'oidc_id_token', 'oidc_refresh_token']) { sessionStorage.removeItem(k); localStorage.removeItem(k); }
    localStorage.removeItem('cartofia_remember');
  } catch { /* storage is off */ }
  document.cookie = 'access_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict; Secure';
  site.resetAccount();
  location.href = '/api/auth/logout';
}

$('signInButton').onclick = $('errorSignIn').onclick = signIn;
$('registerLink').href = REGISTER;
$('logoutButton').onclick = signOut;
$('errorRetry').onclick = $('waitRetry').onclick = () => location.reload();

(async () => {
  if (window.acPage.leaving) return;
  if (!$('dashView').hidden) start(null); // this tab knows who is here: the drawers fill while the session is checked
  const slow = setTimeout(() => { $('waitText').textContent = 'This takes longer than usual.'; $('waitRetry').hidden = false; }, 8000);
  try {
    if (params.get('code')) {
      const old = await import('/account/legacy.js?v=1'), token = await old.callback(params), user = token && await old.person(token);
      if (user) return hall(user, token);
    }
    let me = await site.identity, token = null;
    if (me?.authenticated !== true && (stored('oidc_access_token') || stored('oidc_refresh_token'))) {
      const old = await import('/account/legacy.js?v=1');
      token = old.token();
      let user = token && await old.person(token).catch(() => null);
      if (!user) { token = await old.refresh(); user = token && await old.person(token).catch(() => null); }
      if (user) me = {authenticated: true, user};
    } else if (me?.authenticated && !me.session) token = stored('oidc_access_token');
    if (me?.authenticated) {
      const next = params.get('next');
      if (next && window.acPage.local(next)) { location.replace(next); return; }
      if (params.has('auth_error') || params.has('next')) history.replaceState({}, document.title, '/account/' + location.hash);
      hall(me.user, token);
      if (me.user.can_view_archive === true) import('/account/files.js?v=1').then(f => {
        safety.area(...f.area);
        $('drawers').insertAdjacentHTML('beforeend', f.row);
      }).catch(() => {});
    } else if (me) {
      if (params.has('auth_error')) { $('guestNote').hidden = false; $('guestNote').textContent = 'Signing in didn’t finish. Please try again.'; history.replaceState({}, document.title, '/account/' + location.hash); }
      show('guest');
    } else show('error');
  } catch { show('error'); }
  finally { clearTimeout(slow); }
})();

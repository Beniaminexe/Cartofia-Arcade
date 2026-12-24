// Shared shell, on top of site.js: the logo's plant, the skip link, the map button and members' extra links.
// Loads in <head> after site.js. How to use it: assets/SHELL.md
(() => {
  'use strict';
  const root = document.documentElement;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stages = ['quiet', 'few', 'busy'];
  const key = 'cartofia:online';
  let count = null;

  // The count includes the person looking: 1 means nobody else is here.
  const stageFor = n => n >= 5 ? 'busy' : n >= 2 ? 'few' : 'quiet';

  function grow(stage) {
    const was = root.dataset.plant || 'quiet';
    if (was === stage) return;
    root.dataset.plant = stage;
    const plant = document.querySelector('.shell-logo i');
    if (!plant?.animate || calm.matches || document.hidden) return;
    const up = stages.indexOf(stage) > stages.indexOf(was);
    plant.animate(up
      ? [{transform:'scale(.3) rotate(-10deg)', opacity:0}, {opacity:1, offset:.25}, {transform:'scale(1.05) rotate(1.5deg)', offset:.7}, {transform:'none', opacity:1}]
      : [{transform:'scale(1.15)', opacity:.4}, {transform:'none', opacity:1}], {duration: up ? 780 : 360, easing: 'cubic-bezier(.3,.6,.3,1)'});
  }

  // Start where the last page left off, so the plant does not regrow on every click.
  try {
    const last = JSON.parse(sessionStorage.getItem(key));
    if (last && Date.now() - last.time < 300000 && last.count >= 1) root.dataset.plant = stageFor(count = last.count);
  } catch (_) {}

  async function readOnline() {
    try {
      const response = await fetch('/api/online');
      if (!response.ok) return;
      const n = Number((await response.json()).count);
      if (!Number.isFinite(n)) return;
      count = Math.max(1, Math.round(n));
      try { sessionStorage.setItem(key, JSON.stringify({count, time: Date.now()})); } catch (_) {}
      grow(stageFor(count));
      document.dispatchEvent(new CustomEvent('cartofia:online', {detail: {count}}));
    } catch (_) { /* Keep the plant as it is. */ }
  }

  // The map's code and styles load on the first try to open it, its pictures when it is open.
  let map;
  function loadMap() {
    return map ??= Promise.all([import('/assets/map.js?v=4'), new Promise((done, failed) => {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/assets/map.css?v=2';
      link.onload = done;
      link.onerror = failed;
      document.head.append(link);
    })]).then(([module]) => module).catch(error => { map = null; throw error; });
  }
  let opening = false;
  async function openMap(button) {
    if (opening) return;
    opening = true;
    try {
      const [module, session] = await Promise.all([loadMap(), Promise.race([window.cartofiaSite?.identity, new Promise(done => setTimeout(done, 1500))])]);
      // Signed out in another tab: the header knows, the session answer from page load does not.
      const me = document.querySelector('.account-menu.is-member') ? session : null;
      const layer = me?.authenticated && me.user?.can_view_archive === true ? (await import('/assets/members.js?v=2')).place : null;
      module.open(button, me, layer);
    } catch (_) {
      if (location.pathname !== '/') location.href = '/'; // without the map, home has a door to every place
    } finally { opening = false; }
  }

  function ready() {
    const header = document.querySelector('header.nav[data-shell]');
    if (!header) return;
    setTimeout(readOnline, 300); // after this page's own heartbeat, so the count has you in it
    if (header.dataset.shell === 'site') setInterval(() => { if (!document.hidden) readOnline(); }, 60000);

    document.querySelector('.shell-skip')?.addEventListener('click', event => {
      const main = [...document.querySelectorAll('main')].find(node => node.getClientRects().length);
      if (!main) return;
      event.preventDefault();
      if (!main.hasAttribute('tabindex')) main.tabIndex = -1;
      main.focus({preventScroll: true});
      main.scrollIntoView();
    });

    // "You" is your own page once we know who you are. Guests go to the sign-in page.
    const you = document.querySelector('.dock a[data-you]'), own = slug => {
      if (!you) return;
      you.href = slug ? '/u/' + encodeURIComponent(slug) : '/account/';
      const mine = slug && location.pathname.toLowerCase() === '/u/' + slug.toLowerCase(), near = /^\/account\//.test(location.pathname);
      if (mine || near) you.setAttribute('aria-current', mine ? 'page' : 'location'); else you.removeAttribute('aria-current');
    };
    own(window.cartofiaSite?.ownPage?.() || '');

    // Some sections are for certain members only. Nothing about them is on the page before the session allows it.
    window.cartofiaSite?.identity.then(me => {
      own(me?.authenticated ? me.user?.username_slug || window.cartofiaSite.ownPage?.() || '' : '');
      if (me?.authenticated && me.user?.can_view_archive === true) import('/assets/members.js?v=2').then(m => m.links()).catch(() => {});
    });

    const button = document.querySelector('.mapb');
    button?.addEventListener('click', () => openMap(button));
    button?.addEventListener('pointerenter', () => loadMap().catch(() => {}), {once: true}); // on a phone this is the first touch
  }

  window.cartofiaShell = { get online() { return count; }, readOnline };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();

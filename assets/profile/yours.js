/* /account/profile/: takes a member to their own page, /u/<name>, and keeps what the old links asked for (#friends, #edit). */
(async () => {
  if (new URLSearchParams(location.search).has('discord')) { location.replace('/account/' + location.search + '#discord'); return; } // old Discord links
  const me = await window.cartofiaSite.identity.catch(() => null);
  if (me && !me.authenticated) { location.replace('/account/?next=' + encodeURIComponent('/account/profile/' + location.hash)); return; }
  let slug = me?.user?.username_slug;
  if (me && !slug) { // the first visit of a new member makes their page
    let token = null;
    try { token = sessionStorage.getItem('oidc_access_token') || localStorage.getItem('oidc_access_token'); } catch { /* private mode */ }
    slug = await fetch('/api/profile/me', {credentials: 'include', headers: token ? {Authorization: 'Bearer ' + token} : {}}).then(r => r.ok ? r.json() : null).then(d => d?.profile?.username_slug).catch(() => null);
  }
  if (slug) { location.replace('/u/' + encodeURIComponent(slug) + location.hash); return; }
  document.getElementById('yh').textContent = 'The lights are out';
  document.getElementById('yp').textContent = 'We can’t reach the server right now. It may be asleep, or your connection dropped.';
  document.getElementById('yb').hidden = false;
})();

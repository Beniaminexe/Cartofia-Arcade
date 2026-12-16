(function () {
  const games = {
    cartopoly: 'Cartopoly',
    rummy: 'Spud Rummy',
    ludo: 'Ludo',
    blackjack: 'Blackjack',
    chess: 'Chess',
    'bomber-raid': 'Bomber Raid',
  };
  const invitedUntil = new Map();
  let dialog;
  let room;
  let opener;

  function request(path, options = {}) {
    const headers = new Headers(options.headers);
    try {
      const token = sessionStorage.getItem('oidc_access_token') || localStorage.getItem('oidc_access_token');
      if (token) headers.set('Authorization', 'Bearer ' + token);
    } catch (_) {}
    return fetch(path, { ...options, headers, credentials: 'include' });
  }

  function position() {
    if (!dialog.open || !opener?.isConnected) return;
    const anchor = opener.getBoundingClientRect();
    const { width, height } = dialog.getBoundingClientRect();
    const left = Math.max(12, Math.min(innerWidth - width - 12, anchor.right - width));
    const below = anchor.bottom + 8;
    const top = below + height <= innerHeight - 12 ? below : Math.max(12, anchor.top - height - 8);
    dialog.style.setProperty('--invite-top', top + 'px');
    dialog.style.setProperty('--invite-left', left + 'px');
  }

  async function copyLink(targetRoom, message) {
    if (room !== targetRoom || !dialog.open) return;
    const status = dialog.querySelector('.invite-status');
    const field = dialog.querySelector('.invite-link');
    try {
      await navigator.clipboard.writeText(targetRoom.url);
      if (room === targetRoom && dialog.open) status.textContent = message;
    } catch (_) {
      if (room !== targetRoom || !dialog.open) return;
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = 'Select and copy the room link.';
      position();
    }
  }

  function createDialog() {
    dialog = document.createElement('dialog');
    dialog.className = 'invite-dialog';
    dialog.id = 'cartofia-invite';
    dialog.setAttribute('aria-labelledby', 'cartofia-invite-title');
    dialog.innerHTML = `
      <header class="invite-head">
        <div><h2 id="cartofia-invite-title">Invite friends</h2><p class="invite-context"></p></div>
        <button type="button" class="invite-close" aria-label="Close invite sheet" autofocus>×</button>
      </header>
      <div class="invite-people"></div>
      <footer class="invite-footer">
        <div class="invite-actions">
          <button type="button" class="invite-button invite-copy">Copy link</button>
          <button type="button" class="invite-button invite-share">Share</button>
        </div>
        <input type="url" class="invite-link" aria-label="Room link" readonly hidden>
        <p class="invite-status" role="status"></p>
      </footer>`;
    document.body.append(dialog);
    dialog.querySelector('.invite-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
    dialog.addEventListener('close', () => {
      if (dialog.open) return;
      opener?.setAttribute('aria-expanded', 'false');
      if (opener?.getClientRects().length) opener.focus();
      opener = null;
      room = null;
    });
    dialog.querySelector('.invite-copy').addEventListener('click', () => copyLink(room, 'Link copied.'));
    dialog.querySelector('.invite-share').addEventListener('click', async () => {
      const targetRoom = room;
      const data = { title: 'Join my ' + targetRoom.name + ' room', url: targetRoom.url };
      try {
        if (navigator.share) await navigator.share(data);
        else await copyLink(targetRoom, 'Link copied. Paste it into a message to share.');
      } catch (error) {
        if (error.name !== 'AbortError') await copyLink(targetRoom, 'Link copied.');
      }
    });
    addEventListener('resize', position);
  }

  function friendRow(friend, targetRoom) {
    const row = document.createElement('li');
    row.className = 'invite-friend';
    const name = friend.display_name || friend.username;
    const avatar = document.createElement('span');
    avatar.className = 'invite-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    avatar.textContent = name.slice(0, 2).toUpperCase();
    if (friend.avatar_url) {
      const image = new Image();
      image.alt = '';
      image.src = friend.avatar_url;
      image.addEventListener('error', () => image.remove());
      avatar.append(image);
    }
    const details = document.createElement('div');
    details.className = 'invite-friend-details';
    const label = document.createElement('strong');
    label.textContent = name;
    details.append(label);
    if (typeof friend.is_online === 'boolean') {
      const presence = document.createElement('span');
      presence.className = 'invite-presence';
      if (friend.is_online) presence.classList.add('is-online');
      presence.textContent = friend.is_online ? 'Online' : 'Offline';
      details.append(presence);
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'invite-button invite-send';
    const key = targetRoom.url + '#' + friend.username;
    const reset = () => {
      button.textContent = 'Invite';
      button.setAttribute('aria-label', 'Invite ' + name);
      button.disabled = false;
    };
    const confirm = (until) => {
      button.textContent = 'Invited ✓';
      button.setAttribute('aria-label', 'Invited ' + name);
      button.disabled = true;
      setTimeout(() => {
        if (invitedUntil.get(key) === until) invitedUntil.delete(key);
        reset();
      }, until - Date.now());
    };
    if (invitedUntil.get(key) > Date.now()) confirm(invitedUntil.get(key));
    else reset();
    button.addEventListener('click', async () => {
      button.disabled = true;
      const status = dialog.querySelector('.invite-status');
      status.textContent = '';
      try {
        const response = await request('/api/invites', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ game: targetRoom.game, code: targetRoom.code, usernames: [friend.username] }),
        });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not send the invite.');
        if (!data.invited?.includes(friend.username)) {
          const reason = data.skipped?.[0]?.reason;
          throw new Error(reason === 'rate_limited' ? 'Invite limit reached. Try again in a minute.' : 'This friend can no longer be invited.');
        }
        const until = Date.now() + 60000;
        invitedUntil.set(key, until);
        confirm(until);
        if (room === targetRoom) status.textContent = 'Invite sent to ' + name + '.';
      } catch (error) {
        reset();
        if (room === targetRoom) status.textContent = error.message || 'Could not send the invite.';
      }
    });
    row.append(avatar, details, button);
    return row;
  }

  async function open({ game, code }, trigger) {
    const name = games[game];
    if (!Object.hasOwn(games, game) || !code) return;
    if (!dialog) createDialog();
    if (dialog.open) return;
    const url = new URL('/arcade/' + game + '/', location.origin);
    url.searchParams.set('join', code);
    const targetRoom = { game, name, code, url: url.href };
    room = targetRoom;
    opener = trigger || document.activeElement;
    opener?.setAttribute('aria-expanded', 'true');
    const people = dialog.querySelector('.invite-people');
    const field = dialog.querySelector('.invite-link');
    dialog.querySelector('.invite-context').textContent = name + ' · Room ' + code;
    dialog.querySelector('.invite-status').textContent = '';
    field.hidden = true;
    field.value = room.url;
    people.textContent = 'Loading friends…';
    dialog.showModal();
    position();
    try {
      const response = await request('/api/profile/me/friends');
      if (!dialog.open || room !== targetRoom) return;
      if (response.status === 401) {
        const signIn = document.createElement('a');
        signIn.href = '/api/auth/start?next=' + encodeURIComponent(location.pathname + location.search);
        signIn.textContent = 'Sign in to invite friends';
        people.replaceChildren(signIn);
      } else {
        if (!response.ok) throw new Error();
        const { friends } = await response.json();
        if (!dialog.open || room !== targetRoom) return;
        if (friends.length) {
          const list = document.createElement('ul');
          friends.forEach(friend => list.append(friendRow(friend, targetRoom)));
          people.replaceChildren(list);
        } else {
          people.textContent = 'No friends yet. Share the room link to invite someone.';
        }
      }
    } catch (_) {
      if (room === targetRoom) people.textContent = 'Could not load your friends. You can still share the room link.';
    }
    position();
  }

  window.CartofiaInvite = { open };
})();

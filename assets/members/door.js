/*
  The door of /archive/. The page is for some members only. Everybody else gets the ordinary "not found" page, and up to
  that moment nothing on it says what it is: not the title, not the text, not the names of its files.
  room.js and room.css hold the rest and are fetched only after the session says yes. The server checks every call again.
*/
const V = 1, no = () => location.replace('/404.html');
const me = await Promise.resolve(window.cartofiaSite?.identity).catch(() => null), user = me?.authenticated ? me.user : null;
const may = user && (user.can_view_archive ?? (user.groups || []).some(g => g === 'archive_view' || g === 'archive_upload'));
if (!may) no();
else {
  const css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = '/assets/members/room.css?v=' + V;
  const ready = new Promise(ok => { css.onload = css.onerror = ok; });
  document.head.append(css);
  try {
    const [room] = await Promise.all([import('/assets/members/room.js?v=' + V), ready]);
    await room.open(user);
  } catch {
    const p = document.createElement('p'), b = document.createElement('button');
    p.style.cssText = 'padding:60px 20px;text-align:center;color:#f5f0ff;font:400 17px/1.5 Outfit,sans-serif';
    b.style.cssText = 'display:block;min-height:48px;margin:18px auto 0;padding:0 22px;border-radius:14px;border:2px solid #120b24;background:#ffd84a;color:#120b24;font:600 16px Outfit,sans-serif;cursor:pointer';
    b.textContent = 'Try again';
    b.onclick = () => location.reload();
    p.append('This page didn’t load. Check your connection and try again.', b);
    document.querySelector('#room').replaceChildren(p);
  }
}

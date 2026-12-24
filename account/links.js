/* The Minecraft and Discord drawers. */
import {$, call, front, ask, again} from '/account/kit.js?v=1';

/* ---- Minecraft: a private code from the game, then a confirmation in the game ---- */
export function minecraft(arrived) {
  const status = $('mcLinkStatus'), text = $('mcLinkText'), steps = $('mcLinkSteps'), form = $('mcLinkForm');
  const field = $('mcLinkCode'), button = $('mcLinkButton'), reset = $('mcLinkReset'), retry = $('mcLinkRetry');
  let pending = '';
  function render(data) {
    pending = data.linked ? '' : String(data.pending || '');
    field.value = '';
    status.textContent = '';
    retry.replaceChildren();
    form.hidden = !!data.linked;
    steps.hidden = !!data.linked || !!pending;
    $('mcLinkField').hidden = !!pending;
    field.required = !pending;
    reset.hidden = !pending;
    button.textContent = pending ? 'Finish linking' : 'Check the code';
    if (data.linked) { text.textContent = `Your Minecraft name is ${data.name}. The site knows that player is you.`; front('minecraft', `Linked to ${data.name}`, 'on'); }
    else if (pending) { text.textContent = `Are you playing as ${pending}? Look at the Cartofia name the game shows you. Only if it’s yours, type /cartofialink confirm there. Then finish here.`; front('minecraft', 'One step left', 'wait'); }
    else { text.textContent = 'Link your Minecraft name, so the site knows which player is you.'; front('minecraft', 'Not linked', 'off'); }
  }
  async function request(body) {
    button.disabled = reset.disabled = true;
    try {
      render(await call('/api/minecraft/link', {body, headers: body && {'X-Cartofia-Link': '1'}}));
    } catch (e) {
      if (body && e.status !== 401) { status.textContent = e.message; return; }
      form.hidden = steps.hidden = true;
      text.textContent = e.status === 401 ? 'Please sign out and in again. Then you can link Minecraft here.' : 'We couldn’t check your Minecraft link just now.';
      front('minecraft', e.status === 401 ? 'Sign in again to link' : 'Couldn’t check', 'off');
      retry.replaceChildren(...(e.status === 401 ? [] : [again(() => request())]));
    } finally { button.disabled = reset.disabled = false; }
  }
  form.onsubmit = e => {
    e.preventDefault();
    if (button.disabled) return;
    const code = field.value.trim();
    if (!pending && !/^[a-f0-9]{16}$/i.test(code)) { status.textContent = 'The code has 16 letters and numbers. Copy it from the game.'; field.focus(); return; }
    field.value = '';
    request(pending ? {action: 'finish', name: pending} : {action: 'pair', code});
  };
  reset.onclick = () => { render({}); field.focus(); };
  request().then(arrived);
}

/* ---- Discord. It comes back here as ?discord=ok or error, with a reason in &msg= ---- */
const REASONS = [
  [/cancelled/i, 'You cancelled on Discord, so nothing was linked.'],
  [/state|expired/i, 'That took too long, or was started in another browser. Please try again.'],
  [/profile not found/i, 'Open your own page once, then try again.'],
];
export function discord(token, back) {
  const desc = $('discordDesc'), msg = $('discordMsg'), link = $('discordLinkBtn'), cut = $('discordDisconnectBtn'), retry = $('discordRetry');
  const headers = token ? {Authorization: 'Bearer ' + token} : {};
  const say = (text, bad) => { msg.textContent = text || ''; msg.classList.toggle('bad', !!bad); };
  async function refresh() {
    retry.replaceChildren();
    let d;
    try { d = await call('/api/discord/me', {headers}); }
    catch {
      desc.textContent = 'We couldn’t check your Discord link just now.';
      link.hidden = cut.hidden = true;
      front('discord', 'Couldn’t check', 'off');
      retry.replaceChildren(again(refresh));
      return null;
    }
    const name = d.username ? '@' + d.username : 'your Discord account';
    desc.textContent = d.linked ? `Linked to ${name}. You get a message there when your Minecraft server comes online.` : 'Link Discord and you get a message there when your Minecraft server comes online.';
    front('discord', d.linked ? `Linked to ${name}` : 'Not linked', d.linked ? 'on' : 'off');
    link.hidden = !!d.linked;
    cut.hidden = !d.linked;
    return !!d.linked;
  }
  link.onclick = async () => {
    link.disabled = true;
    say('');
    try {
      const d = await call('/api/discord/link/start', {headers});
      if (typeof d.redirect === 'string' && /^https:\/\/discord\.com\//.test(d.redirect)) { location.href = d.redirect; return; }
      say('Discord linking isn’t available right now.', true);
    } catch (e) { say(e.status === 503 ? 'Discord linking isn’t available right now.' : e.message, true); }
    link.disabled = false;
  };
  cut.onclick = async () => {
    if (!await ask(cut, 'Unlink Discord? The messages will stop.', 'Unlink', 'Keep it')) return;
    cut.disabled = true;
    say('');
    try {
      await call('/api/discord/link/disconnect', {method: 'POST', headers});
      await refresh();
      say('Discord is unlinked.');
      if (!link.hidden) link.focus();
    } catch (e) { say('That didn’t work, so Discord is still linked. ' + e.message, true); }
    cut.disabled = false;
  };
  refresh().then(linked => {
    if (!back) return;
    if (back.ok && linked) say('Discord is linked.');
    else if (!back.ok) say((REASONS.find(([re]) => re.test(back.msg)) || [0, 'Discord didn’t finish linking. Please try again.'])[1], true);
  });
}

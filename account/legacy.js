/*
  Sign-ins from before the October 2026 cookie sessions: tokens in this browser's storage.
  account.js loads this only when such a token, or an old ?code= answer, is there. The logic is the old page's own.
*/
const AUTHORITY = 'https://accounts.cartofia.com/application/o/cartofia/';
const USERINFO = 'https://accounts.cartofia.com/application/o/userinfo/';
const CLIENT = 'cartofia', REDIRECT = 'https://cartofia.com/account/callback/';
const read = key => { try { return sessionStorage.getItem(key) || localStorage.getItem(key); } catch { return null; } };
export const token = () => read('oidc_access_token');

export function clearTokens() {
  try {
    for (const k of ['oidc_access_token', 'oidc_id_token', 'oidc_refresh_token']) { sessionStorage.removeItem(k); localStorage.removeItem(k); }
    localStorage.removeItem('cartofia_remember');
  } catch { /* storage is off */ }
  document.cookie = 'access_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict; Secure';
}

let found;
async function discover() {
  if (found) return found;
  const r = await fetch(AUTHORITY.replace(/\/$/, '') + '/.well-known/openid-configuration');
  if (!r.ok) throw Error('OIDC discovery failed');
  return found = await r.json();
}
const exchange = async body => fetch((await discover()).token_endpoint, {method: 'POST', headers: {'Content-Type': 'application/x-www-form-urlencoded'}, body: new URLSearchParams(body)});

function store(tokens, where) {
  where.setItem('oidc_access_token', tokens.access_token);
  if (tokens.id_token) where.setItem('oidc_id_token', tokens.id_token);
  if (tokens.refresh_token) where.setItem('oidc_refresh_token', tokens.refresh_token);
}

/* Who the token belongs to, in the shape of /api/auth/me. null when the token is no longer good. */
export async function person(tok) {
  const r = await fetch(USERINFO, {headers: {Authorization: 'Bearer ' + tok}});
  if (!r.ok) return null;
  const c = await r.json();
  const user = {username: c.preferred_username || c.sub || '', email: c.email || '', groups: c.groups || []};
  try {
    const p = await fetch('/api/profile/me', {credentials: 'include', headers: {Authorization: 'Bearer ' + tok}});
    const {profile} = p.ok ? await p.json() : {};
    if (profile) Object.assign(user, {display_name: profile.display_name, avatar_url: profile.avatar_url, username_slug: profile.username_slug, theme: profile.theme});
  } catch { /* the name alone will do */ }
  return user;
}

/* A new token from the remembered refresh token, or null. */
export async function refresh() {
  const old = read('oidc_refresh_token');
  if (!old) return null;
  try {
    const where = localStorage.getItem('oidc_refresh_token') ? localStorage : sessionStorage;
    const r = await exchange({grant_type: 'refresh_token', client_id: CLIENT, refresh_token: old});
    if (!r.ok) { clearTokens(); return null; }
    const tokens = await r.json();
    store(tokens, where);
    document.cookie = `access_token=${tokens.access_token}; path=/; SameSite=Strict; Secure`;
    return tokens.access_token;
  } catch { clearTokens(); return null; }
}

/* The answer to a sign-in that this browser started itself: ?code= and ?state=. Gives back the token, or null. */
export async function callback(params) {
  const verifier = sessionStorage.getItem('oidc_pkce_verifier');
  const good = !params.get('error') && params.get('state') && params.get('state') === sessionStorage.getItem('oidc_state') && verifier;
  history.replaceState({}, document.title, '/account/');
  if (!good) return null;
  const r = await exchange({grant_type: 'authorization_code', code: params.get('code'), redirect_uri: REDIRECT, client_id: CLIENT, code_verifier: verifier});
  if (!r.ok) throw Error('Token exchange failed');
  const tokens = await r.json();
  for (const k of ['oidc_access_token', 'oidc_id_token', 'oidc_refresh_token', 'oidc_pkce_verifier', 'oidc_state']) sessionStorage.removeItem(k);
  store(tokens, localStorage);
  localStorage.setItem('cartofia_remember', 'true');
  document.cookie = `access_token=${tokens.access_token}; path=/; max-age=31536000; SameSite=Strict; Secure`;
  return tokens.access_token;
}

(function () {
  const mobileNav = matchMedia('(max-width: 760px), (orientation: landscape) and (max-width: 1000px) and (max-height: 500px)');
  const standalone = matchMedia('(display-mode: standalone), (display-mode: fullscreen), (display-mode: minimal-ui)');
  let installPrompt;
  let siteMenu;
  let openSiteMenu;

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
  });

  function initApp() {
    function metadata(tag, attribute, value, attributes) {
      const node = document.head.querySelector(`${tag}[${attribute}="${value}"]`) || document.createElement(tag);
      for (const [key, content] of Object.entries({ [attribute]: value, ...attributes })) {
        node.setAttribute(key, content);
      }
      if (!node.isConnected) document.head.append(node);
    }
    metadata('link', 'rel', 'manifest', { href: '/manifest.webmanifest' });
    metadata('link', 'rel', 'apple-touch-icon', { href: '/assets/icons/icon-192-2919c5c0.png' });
    metadata('meta', 'name', 'apple-mobile-web-app-capable', { content: 'yes' });
    metadata('meta', 'name', 'apple-mobile-web-app-status-bar-style', { content: 'black-translucent' });
    metadata('meta', 'name', 'apple-mobile-web-app-title', { content: 'Cartofia' });
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  /* OIDC configuration */
  var OIDC_USERINFO_URL = "/application/o/userinfo/";
  var OIDC_TOKEN_URL    = "/application/o/token/";
  var OIDC_CLIENT_ID    = "cartofia";
  var OIDC_LOGOUT_URL   = "/application/o/cartofia/end-session/";
  var OIDC_LOGIN_URL    = "/account/#login";
  var PROFILE_ME_URL    = "/api/profile/me";

  function getStoredToken(key) {
    try {
      if (typeof sessionStorage !== "undefined") {
        var sessionValue = sessionStorage.getItem(key);
        if (sessionValue) return sessionValue;
      }
      if (typeof localStorage !== "undefined") {
        return localStorage.getItem(key);
      }
    } catch (_error) {
      return null;
    }
    return null;
  }

  /* Returns { token, storage: "session"|"local" } or null */
  function getStoredRefreshToken() {
    try {
      if (typeof sessionStorage !== "undefined") {
        var v = sessionStorage.getItem("oidc_refresh_token");
        if (v) return { token: v, storage: "session" };
      }
      if (typeof localStorage !== "undefined") {
        var v = localStorage.getItem("oidc_refresh_token");
        if (v) return { token: v, storage: "local" };
      }
    } catch (_) {}
    return null;
  }

  function clearStoredTokens() {
    try {
      if (typeof sessionStorage !== "undefined") {
        sessionStorage.removeItem("oidc_access_token");
        sessionStorage.removeItem("oidc_id_token");
        sessionStorage.removeItem("oidc_refresh_token");
      }
      if (typeof localStorage !== "undefined") {
        localStorage.removeItem("oidc_access_token");
        localStorage.removeItem("oidc_id_token");
        localStorage.removeItem("oidc_refresh_token");
        localStorage.removeItem("cartofia_remember");
      }
    } catch (_error) {
      return;
    }
  }

  /* Silently exchange a stored refresh token for a new access token.
     Writes the new tokens back to the same storage tier (local or session).
     Returns the new access token string, or null on failure. */
  /* Decode a JWT access token and return seconds until exp, or null. */
  function tokenSecondsLeft(token) {
    if (!token || typeof token !== "string") return null;
    var parts = token.split(".");
    if (parts.length < 2) return null;
    try {
      var payload = parts[1].replace(/-/g, "+").replace(/_/g, "/");
      while (payload.length % 4) payload += "=";
      var claims = JSON.parse(atob(payload));
      if (!claims.exp) return null;
      return Math.max(0, claims.exp - Math.floor(Date.now() / 1000));
    } catch (_) { return null; }
  }

  var _refreshTimer = null;
  var _inFlightRefresh = null;

  function scheduleProactiveRefresh(accessToken) {
    if (_refreshTimer) { clearTimeout(_refreshTimer); _refreshTimer = null; }
    var secsLeft = tokenSecondsLeft(accessToken);
    if (secsLeft == null) return;
    /* Refresh 60s before expiry; clamp to a reasonable window */
    var delayMs = Math.max(10, secsLeft - 60) * 1000;
    _refreshTimer = setTimeout(function () { refreshTokensSilently(); }, delayMs);
  }

  async function refreshTokensSilently() {
    /* Collapse concurrent refresh attempts into one in-flight promise. */
    if (_inFlightRefresh) return _inFlightRefresh;
    var stored = getStoredRefreshToken();
    if (!stored) return null;
    _inFlightRefresh = (async function () {
      try {
        var resp = await fetch(OIDC_TOKEN_URL, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            grant_type:    "refresh_token",
            client_id:     OIDC_CLIENT_ID,
            refresh_token: stored.token,
            scope:         "openid profile email groups offline_access",
          }),
        });
        if (!resp.ok) {
          var body = await resp.text().catch(function () { return ""; });
          console.warn("[cartofia] refresh failed:", resp.status, body);
          /* Only clear tokens if the refresh token itself is dead.
             invalid_grant / 400 / 401 = user must re-login. */
          if (resp.status === 400 || resp.status === 401) clearStoredTokens();
          return null;
        }
        var tokens = await resp.json();
        var store = stored.storage === "local" ? localStorage : sessionStorage;
        store.setItem("oidc_access_token", tokens.access_token);
        if (tokens.id_token) store.setItem("oidc_id_token", tokens.id_token);
        if (tokens.refresh_token) store.setItem("oidc_refresh_token", tokens.refresh_token);
        /* Mirror the cookie that server-side auth reads. */
        document.cookie = "access_token=" + tokens.access_token
          + "; path=/; SameSite=Strict; Secure";
        scheduleProactiveRefresh(tokens.access_token);
        return tokens.access_token;
      } catch (err) {
        console.warn("[cartofia] refresh threw:", err);
        return null;
      } finally {
        _inFlightRefresh = null;
      }
    })();
    return _inFlightRefresh;
  }

  /* On load, kick off a proactive refresh schedule from whatever access
     token is already stored. If the token has already expired, this does
     a refresh immediately so API calls on the page start out valid. */
  (function bootstrapRefresh() {
    var tok = getStoredToken("oidc_access_token");
    if (!tok) return;
    var left = tokenSecondsLeft(tok);
    if (left == null) return;
    if (left < 120) refreshTokensSilently();
    else            scheduleProactiveRefresh(tok);
  })();

  /* Global fetch wrapper — two jobs:
     1. Automatically include credentials (the cartofia_session cookie) on any
        /api/* request, so cookie auth works everywhere without each caller
        having to opt in with { credentials: "include" }.
     2. Legacy: on 401 from an Authorization: Bearer request, silently
        refresh the stored JWT and retry once. Preserved so pages that still
        use the old flow keep working during migration. */
  (function wrapFetchFor401() {
    var orig = window.fetch;
    if (!orig || orig.__cartofiaWrapped) return;
    async function wrapped(input, init) {
      var url = typeof input === "string" ? input : (input && input.url) || "";
      var isApi = url.indexOf("/api/") === 0 || url.indexOf("/api/") > 0 && url.indexOf("://") > 0;
      if (isApi) {
        init = Object.assign({}, init || {});
        if (!init.credentials) init.credentials = "include";
      }
      var resp = await orig(input, init);
      try {
        if (resp.status !== 401) return resp;
        if (!isApi) return resp;
        var hadAuth = !!(init && init.headers &&
          (init.headers.Authorization || init.headers.authorization));
        if (!hadAuth) return resp;
        var newToken = await refreshTokensSilently();
        if (!newToken) return resp;
        var retryInit = Object.assign({}, init || {});
        retryInit.headers = Object.assign({}, (init && init.headers) || {}, {
          Authorization: "Bearer " + newToken,
        });
        if (!retryInit.credentials) retryInit.credentials = "include";
        return await orig(input, retryInit);
      } catch (_) {
        return resp;
      }
    }
    wrapped.__cartofiaWrapped = true;
    window.fetch = wrapped;
  })();

  function initialsFrom(username) {
    var value = username ? String(username).trim() : "";
    return value ? value.slice(0, 2).toUpperCase() : "CA";
  }

  /* Render avatar: uses <img> when a URL is available, initials text otherwise. */
  function setAvatarVisual(target, initials, avatarUrl) {
    if (!target) return;
    if (avatarUrl && target.querySelector('img')?.getAttribute('src') === avatarUrl) return;
    target.classList.remove("has-image");
    target.textContent = initials || "CA";
    if (!avatarUrl) return;
    // Initials stay visible while the image is in flight, or if it fails.
    const img = new Image();
    img.className = "avatar-img";
    img.alt = initials || "Avatar";
    img.hidden = true;
    img.style.display = "none";
    img.onload = () => {
      if (img.parentNode !== target) return;
      target.classList.add("has-image");
      img.hidden = false;
      img.style.display = "";
      target.replaceChildren(img);
    };
    img.onerror = () => img.remove();
    target.appendChild(img);
    img.src = avatarUrl;
  }

  // The header shows a person and "Sign in" to guests, initials or a picture to members,
  // and the person alone while the session is unknown.
  function markAccount(button, state) {
    const menu = button.closest('[data-account-menu]');
    menu?.classList.toggle('is-member', state === 'member');
    menu?.classList.toggle('is-guest', state === 'guest');
  }

  function setExpanded(button, dropdown, expanded) {
    button.setAttribute("aria-expanded", expanded ? "true" : "false");
    dropdown.classList.toggle("hidden", !expanded);
  }

  // One request per document. Only its result can enable cookie-session UI.
  async function readSession() {
    try {
      const response = await fetch("/api/auth/me", {credentials: "include", cache: "no-store"});
      if (response.status === 401) return {authenticated: false};
      if (!response.ok) return null;
      const me = await response.json();
      if (me?.authenticated === false || (me?.authenticated === true && me.user)) return me;
    } catch (_) {}
    return null;
  }

  async function legacySession(token) {
    try {
      var headers = { "Authorization": "Bearer " + token };
      var response = await fetch(OIDC_USERINFO_URL, {
        credentials: "include",
        headers: headers,
      });

      /* Access token expired — try a silent refresh before giving up */
      if (response.status === 401 && token) {
        var newToken = await refreshTokensSilently();
        if (!newToken) return { authenticated: false };
        var retryResp = await fetch(OIDC_USERINFO_URL, {
          credentials: "include",
          headers: { "Authorization": "Bearer " + newToken },
        });
        if (!retryResp.ok) return { authenticated: false };
        var retryClaims = await retryResp.json();
        return {
          authenticated: true,
          user: {
            username: retryClaims.preferred_username || retryClaims.sub || "",
            email:    retryClaims.email || "",
            groups:   retryClaims.groups || [],
          },
        };
      }

      if (response.status === 401 || !response.ok) {
        return { authenticated: false };
      }
      var claims = await response.json();
      return {
        authenticated: true,
        user: {
          username: claims.preferred_username || claims.sub || "",
          email:    claims.email || "",
          groups:   claims.groups || [],
        },
      };
    } catch (_error) {
      return { authenticated: false };
    }
  }

  async function fetchProfile() {
    /* Cookie session is primary (credentials: include); a legacy JWT is
       attached only if one is still stored. Previously this bailed out with
       no stored token, so cookie-session users never got their avatar. */
    try {
      var token = getStoredToken("oidc_access_token");
      var response = await fetch(PROFILE_ME_URL, {
        credentials: "include",
        headers: token ? { "Authorization": "Bearer " + token } : {},
      });
      if (!response.ok) return null;
      return await response.json();
    } catch (_error) {
      return null;
    }
  }

  const previewKey = 'cartofia:avatar:v1';
  const invalidationKey = 'cartofia:account-reset';
  let invalidated = false;
  let verified = null;
  const session = readSession();
  window.__cartofiaSignedIn = session.then(me => !!me?.authenticated);

  // Display-only, tab-local hint. Never persist the session, identity or permissions.
  function clearPreview() {
    try {
      sessionStorage.removeItem(previewKey);
      Object.keys(sessionStorage).filter(key => key.startsWith('cartofia:page:')).forEach(key => sessionStorage.removeItem(key)); // kept profile pages
    } catch (_) {}
  }
  function rememberPreview(user) {
    try {
      const initials = initialsFrom(user.display_name || user.username);
      const avatar = user.avatar_url || '';
      sessionStorage.setItem(previewKey, JSON.stringify({
        initials, avatar, time: Date.now(), version: localStorage.getItem(invalidationKey), slug: user.username_slug || ''
      }));
    } catch (_) { clearPreview(); }
  }
  function preview(button) {
    if (invalidated) return;
    try {
      const hint = JSON.parse(sessionStorage.getItem(previewKey));
      const age = Date.now() - hint?.time;
      if (!hint || hint.version !== localStorage.getItem(invalidationKey) ||
          !(age >= 0 && age < 43200000) || !/^[^\r\n]{1,4}$/u.test(hint.initials) ||
          (hint.avatar && !/^\/media\/profiles\/avatars\/[\w.-]+$/.test(hint.avatar))) {
        clearPreview();
        return;
      }
      setAvatarVisual(button, hint.initials, hint.avatar);
      markAccount(button, 'member');
    } catch (_) { clearPreview(); }
  }

  // Where "You" leads before the session answers. Only a link: the page itself asks the server who is there.
  function ownPage() {
    if (invalidated) return '';
    try {
      const hint = JSON.parse(sessionStorage.getItem(previewKey));
      return hint && hint.version === localStorage.getItem(invalidationKey) && /^[\w.-]{1,80}$/.test(hint.slug) ? hint.slug : '';
    } catch (_) { return ''; }
  }
  // Your own picture, to put in your door while your page loads. The name stays out of storage on purpose.
  function ownFace() {
    try {
      if (!ownPage()) return null;
      const { avatar, initials } = JSON.parse(sessionStorage.getItem(previewKey));
      return { initials, avatar: /^\/media\/profiles\/avatars\/[\w.-]+$/.test(avatar) ? avatar : '' };
    } catch (_) { return null; }
  }

  // Static pages parse their header before the rest of the document. Apply
  // the hint then, even if a game or a third-party script delays DOM ready.
  function findButton() {
    const button = document.querySelector('[data-account-toggle]');
    if (!button) return false;
    button.setAttribute('aria-label', 'Account');
    preview(button);
    return true;
  }
  if (!findButton() && document.readyState === 'loading') {
    const observer = new MutationObserver(() => { if (findButton()) observer.disconnect(); });
    observer.observe(document.documentElement, {childList:true, subtree:true});
    document.addEventListener('DOMContentLoaded', () => observer.disconnect(), {once:true});
  }

  const identity = session.then(async me => {
    if (me?.authenticated) return me;
    const token = getStoredToken('oidc_access_token');
    if (!token) return me;
    const legacy = await legacySession(token);
    if (legacy.authenticated) {
      const data = await fetchProfile();
      if (data?.profile) Object.assign(legacy.user, {
        avatar_url:data.profile.avatar_url, display_name:data.profile.display_name,
        username_slug:data.profile.username_slug, theme:data.profile.theme
      });
    }
    return legacy;
  });

  function resetAccount(announce = true) {
    invalidated = true;
    verified = null;
    clearPreview();
    try {
      localStorage.removeItem('cartofia_theme');
      if (announce) localStorage.setItem(invalidationKey, String(Date.now()));
    } catch (_) {}
    document.querySelectorAll('.nav-admin, [data-member-only], .notif-widget, .notif-toasts').forEach(el => el.remove());
    document.querySelectorAll('[data-account-menu]').forEach(menu => {
      const button = menu.querySelector('[data-account-toggle]');
      const dropdown = menu.querySelector('[data-account-dropdown]');
      if (!button || !dropdown) return;
      setAvatarVisual(button, 'CA', '');
      markAccount(button, 'unknown');
      dropdown.replaceChildren();
      setExpanded(button, dropdown, false);
    });
  }
  window.addEventListener('storage', event => {
    if (event.key !== invalidationKey || invalidated) return;
    resetAccount(false);
    // Do not race the logout redirect by fetching the old cookie again.
    // Active games keep their sockets. Hide private pages until the next visit.
    if (/^\/(account|admin|archive|minecraft)(\/|$)/.test(location.pathname)) {
      const link = document.createElement('a');
      link.href = '/';
      link.textContent = 'Account changed. Return home';
      document.body.replaceChildren(link);
    }
    document.querySelectorAll('[data-account-dropdown]').forEach(dropdown => {
      const link = document.createElement('a');
      link.className = 'account-item';
      link.href = '/account/';
      link.textContent = 'Account changed. Check again';
      dropdown.replaceChildren(link);
    });
    document.querySelectorAll('[data-hello-member], #recent').forEach(node => node.hidden = true);
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) {
      document.documentElement.style.visibility = 'hidden';
    }
  });
  window.addEventListener('pageshow', event => {
    // A restored document may contain private data from a previous login.
    if (event.persisted) location.reload();
  });
  document.addEventListener('click', event => {
    if (event.target.closest?.('a[href^="/api/auth/start"]')) resetAccount();
  }, true);

  function updateAccount(changes) {
    if (invalidated || !verified?.authenticated) return;
    for (const key of ['display_name', 'avatar_url']) {
      if (key in changes) verified.user[key] = changes[key];
    }
    rememberPreview(verified.user);
    document.querySelectorAll('[data-account-menu]').forEach(menu => renderAccountDropdown(menu, verified));
  }

  function renderAccountDropdown(menu, session) {
    const button = menu.querySelector("[data-account-toggle]");
    const dropdown = menu.querySelector("[data-account-dropdown]");
    if (!button || !dropdown) {
      return;
    }

    const username = session && session.user && session.user.username ? String(session.user.username) : null;
    const displayName = session && session.user && session.user.display_name ? String(session.user.display_name) : null;
    const email = session && session.user && session.user.email ? String(session.user.email) : null;
    const avatarUrl = session && session.user && session.user.avatar_url ? String(session.user.avatar_url) : "";
    const initials = initialsFrom(displayName || username);
    setAvatarVisual(button, initials, avatarUrl);
    markAccount(button, session?.authenticated && username ? 'member' : 'guest');

    dropdown.innerHTML = "";
    const frag = document.createDocumentFragment();

    const head = document.createElement("div");
    head.className = "account-head";

    const avatar = document.createElement("div");
    avatar.className = "account-avatar";
    setAvatarVisual(avatar, initials, avatarUrl);
    head.appendChild(avatar);

    const identity = document.createElement("div");
    identity.className = "account-identity";
    const nameEl = document.createElement("div");
    nameEl.className = "account-name";
    nameEl.textContent = displayName || username || "Guest";
    const emailEl = document.createElement("div");
    emailEl.className = "account-email";
    emailEl.textContent = email || (username ? "" : "Not signed in");
    identity.appendChild(nameEl);
    identity.appendChild(emailEl);
    head.appendChild(identity);
    frag.appendChild(head);

    const actions = document.createElement("div");
    actions.className = "account-actions";

    const addLink = (label, href, options = {}) => {
      const link = document.createElement("a");
      link.className = "account-item";
      link.href = href;
      link.setAttribute("role", "menuitem");
      if (options.accent) {
        link.classList.add("accent");
      }
      if (options.admin) link.classList.add("is-admin");
      link.textContent = label;
      actions.appendChild(link);
    };

    const addButton = (label, dataset) => {
      const btn = document.createElement("button");
      btn.className = "account-item account-action";
      btn.type = "button";
      btn.setAttribute("role", "menuitem");
      Object.assign(btn.dataset, dataset);
      btn.textContent = label;
      actions.appendChild(btn);
    };

    if (session && session.authenticated && username) {
      addLink("Profile", session.user.username_slug ? "/u/" + encodeURIComponent(session.user.username_slug) : "/account/profile/");
      addLink("Friends", "/friends/");
      addLink("Account", "/account/");
      addLink("Minecraft", "/minecraft/");
      // Shown where the bottom bar replaces the menu button (shell.css): the menu holds these elsewhere.
      if (session.user.is_admin === true) addLink("Admin", "/admin/", { admin: true });
      if (!standalone.matches && navigator.standalone !== true) addButton("Install app", { install: "true" });
      addButton("Logout", { logout: "true" });
    } else {
      addLink("Sign In", OIDC_LOGIN_URL, { accent: true });
      if (!standalone.matches && navigator.standalone !== true) addButton("Install app", { install: "true" });
    }

    frag.appendChild(actions);
    dropdown.appendChild(frag);
  }

  function initAccountMenu(menu) {
    const button = menu.querySelector("[data-account-toggle]");
    const dropdown = menu.querySelector("[data-account-dropdown]");

    if (!button || !dropdown) {
      return;
    }

    setExpanded(button, dropdown, false);
    button.setAttribute("aria-label", "Account");
    dropdown.textContent = "Checking account…";
    preview(button);

    button.addEventListener("click", function (event) {
      event.preventDefault();
      const isOpen = !dropdown.classList.contains("hidden");
      setExpanded(button, dropdown, !isOpen);
    });

    dropdown.addEventListener("click", function (event) {
      if (event.target?.closest?.("[data-install]")) {
        setExpanded(button, dropdown, false);
        openSiteMenu?.(button);
        siteMenu?.querySelector('.site-menu-install')?.click();
        return;
      }
      var action = event.target && event.target.closest("[data-logout]");
      if (action) {
        event.preventDefault();
        /* Clear legacy JWT storage, then hit the backend logout which clears
           the session cookie and redirects through Authentik's end-session. */
        clearStoredTokens();
        resetAccount();
        document.cookie = "access_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict; Secure";
        window.location.href = "/api/auth/logout";
      }
    });

    document.addEventListener("click", function (event) {
      if (!menu.contains(event.target)) {
        setExpanded(button, dropdown, false);
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        setExpanded(button, dropdown, false);
      }
    });

  }

  function initMobileNav() {
    const header = document.querySelector('header.nav');
    const links = header?.querySelector('.nav-links');
    if (!links) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'nav-menu-btn';
    btn.setAttribute('aria-controls', 'cartofia-menu');
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', 'Open site menu');
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>';
    const navTools = header.querySelector('.nav-right') || header;
    navTools.append(btn);

    function placeMenuButton() {
      const float = mobileNav.matches && !header.getClientRects().length && !document.getElementById('table-options-toggle');
      const target = float ? document.body : navTools;
      btn.classList.toggle('site-menu-float', float);
      if (btn.parentElement !== target) target.append(btn);
    }
    placeMenuButton();
    window.addEventListener('resize', placeMenuButton);
    new MutationObserver(placeMenuButton).observe(document.body, { attributes: true, attributeFilter: ['class'] });

    const linkPosition = document.createComment('Primary navigation');
    links.before(linkPosition);
    const path = location.pathname.replace(/index\.html$/, '');
    const primary = [...links.querySelectorAll('a')].find((link) => link.classList.contains('active')) ||
      [...links.querySelectorAll('a[href^="/"]:not([href*="#"])')].find((link) =>
        link.pathname === '/' ? path === '/' : path.startsWith(link.pathname));
    if (primary) {
      primary.classList.add('active');
      primary.setAttribute('aria-current', primary.pathname === path ? 'page' : 'location');
    }
    const accountLink = document.createElement('a');
    accountLink.className = 'site-menu-account';
    accountLink.href = '/account/';
    accountLink.textContent = 'Account';
    if (path === '/account/') accountLink.setAttribute('aria-current', 'page');
    links.append(accountLink);

    siteMenu = document.createElement('dialog');
    siteMenu.id = 'cartofia-menu';
    siteMenu.className = 'site-menu';
    siteMenu.setAttribute('aria-labelledby', 'cartofia-menu-title');
    siteMenu.innerHTML = `<header class="site-menu-head">
      <div><h2 id="cartofia-menu-title">Cartofia</h2><p class="site-menu-current"></p></div>
      <button type="button" class="site-menu-close" autofocus>Close</button>
    </header>
    <div class="site-menu-body"></div>
    <button type="button" class="site-menu-install" hidden>Install app</button>
    <p class="site-menu-install-help" role="status" hidden></p>`;
    const title = document.title.split(/\s[·—–|]\s/).find((part) => part !== 'Cartofia');
    siteMenu.querySelector('.site-menu-current').textContent = primary?.getAttribute('aria-current') === 'page'
      ? primary.textContent : title || 'Cartofia';
    document.body.append(siteMenu);
    const close = siteMenu.querySelector('.site-menu-close');
    const install = siteMenu.querySelector('.site-menu-install');
    const help = siteMenu.querySelector('.site-menu-install-help');
    let opener;

    function updateInstall() {
      install.hidden = standalone.matches || navigator.standalone === true;
      if (install.hidden) help.hidden = true;
    }
    standalone.addEventListener('change', updateInstall);
    window.addEventListener('appinstalled', () => {
      installPrompt = null;
      install.hidden = help.hidden = true;
    });
    install.addEventListener('click', async () => {
      if (installPrompt) {
        const prompt = installPrompt;
        installPrompt = null;
        try {
          await prompt.prompt();
          if ((await prompt.userChoice).outcome === 'accepted') {
            install.hidden = true;
            close.focus();
          }
          return;
        } catch {
          // The browser can withdraw the prompt before the user taps Install.
        }
      }
      const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
        (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      help.textContent = apple ? 'In Safari, tap Share, then Add to Home Screen.'
        : /Android/.test(navigator.userAgent) ? 'In Chrome, open the menu, then tap Install app.'
        : 'Open your browser menu and choose Install app if available.';
      help.hidden = false;
      help.scrollIntoView({ block: 'nearest' });
    });

    openSiteMenu = (from) => {
      if (siteMenu.open) return;
      opener = from;
      updateInstall();
      help.hidden = true;
      siteMenu.querySelector('.site-menu-body').append(links);
      siteMenu.showModal();
      siteMenu.scrollTop = 0;
      btn.setAttribute('aria-expanded', 'true');
    };
    btn.addEventListener('click', () => openSiteMenu(btn));
    close.addEventListener('click', () => siteMenu.close());
    siteMenu.addEventListener('click', (event) => {
      if (event.target !== siteMenu) return;
      const { left, top, right, bottom } = siteMenu.getBoundingClientRect();
      if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) siteMenu.close();
    });
    links.addEventListener('click', (event) => {
      if (siteMenu.open && event.target.closest('a')) siteMenu.close();
    });
    siteMenu.addEventListener('close', () => {
      linkPosition.after(links);
      btn.setAttribute('aria-expanded', 'false');
      opener?.focus({ preventScroll: true });
    });
    mobileNav.addEventListener('change', (event) => {
      if (!event.matches && siteMenu.open) siteMenu.close();
    });
  }

  /* Admins get an Admin item, last in the top nav and the phone menu. The
     server's /api/auth/me decides with the same check that locks
     /api/admin/online; everyone else never gets the element at all. The
     item is only a signpost: the page and its API keep their own lock. */
  function addAdminLink(session) {
    if (!session || !session.authenticated || !session.user || session.user.is_admin !== true) return;
    const links = document.querySelector('header.nav .nav-links, .site-menu .nav-links, .nav-links');
    if (!links || links.querySelector('.nav-admin')) return;
    const admin = document.createElement('a');
    admin.className = 'nav-admin';
    admin.href = '/admin/';
    admin.textContent = 'Admin';
    if (location.pathname.startsWith('/admin/')) {
      admin.classList.add('active');
      admin.setAttribute('aria-current', 'page');
      const current = document.querySelector('.site-menu-current');
      if (current) current.textContent = 'Admin';
    }
    links.append(admin);
  }

  function init() {
    initApp();
    const menus = document.querySelectorAll("[data-account-menu]");
    menus.forEach(initAccountMenu);
    initMobileNav();
    identity.then(me => {
      if (invalidated) return;
      verified = me;
      if (me?.authenticated) {
        rememberPreview(me.user);
        addAdminLink(me);
      } else {
        clearPreview();
      }
      menus.forEach(menu => {
        if (me) return renderAccountDropdown(menu, me);
        const toggle = menu.querySelector('[data-account-toggle]');
        setAvatarVisual(toggle, 'CA', '');
        markAccount(toggle, 'unknown');
        const dropdown = menu.querySelector('[data-account-dropdown]');
        const retry = document.createElement('button');
        retry.className = 'account-item';
        retry.textContent = 'Unable to check account. Retry';
        retry.onclick = () => location.reload();
        dropdown.replaceChildren(retry);
      });
    });
  }

  // Below-the-fold cards should not compete with the session check on load.
  function whenNear(node, load) {
    if (!node || !window.IntersectionObserver) return load();
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      load();
    }, {rootMargin: '300px'});
    observer.observe(node);
  }
  window.cartofiaSite = { session, identity, ownPage, ownFace, resetAccount, updateAccount, whenNear, openMenu: (opener) => openSiteMenu?.(opener) };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

// --- Presence heartbeat ---
(function() {
  let visitorId, fresh = false;
  try { visitorId = localStorage.getItem('cartofia_visitor_id'); } catch (_) {}
  if (!visitorId) {
    fresh = true;
    visitorId = crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2);
    try { localStorage.setItem('cartofia_visitor_id', visitorId); } catch (_) {}
  }
  let started = false;
  function sendHeartbeat() {
    fetch('/api/heartbeat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitor_id: visitorId, page: window.location.pathname })
    }).catch(function() {});
  }
  function start() {
    if (started) return;
    started = true;
    sendHeartbeat();
    setInterval(sendHeartbeat, 60000);
  }
  // Services such as Chrome's "Listen to this page" open every page again by themselves, and say so.
  if (/\(compatible;|bots?\b|crawler|spider|\bgoogle-|lighthouse/i.test(navigator.userAgent)) return;
  if (!fresh) { start(); return; }
  // A browser we have never seen counts once somebody is really there: signed in, a touch, a key, a scroll,
  // or ten seconds of looking. Link checkers and previews open a page as a new browser each time and leave.
  window.cartofiaSite?.session.then(me => { if (me?.authenticated) start(); }).catch(function() {});
  for (const sign of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(sign, start, { once: true, passive: true });
  let seen = 0;
  const look = setInterval(() => {
    if (!started && document.visibilityState === 'visible' && ++seen >= 10) start();
    if (started) clearInterval(look);
  }, 1000);
})();

// Site notices are informational. A failed refresh must never interfere with play.
(() => {
  let version, shown, pending;
  const muted = new Set();
  function notice(kind, message, revision) {
    const key = 'cartofia-notice-' + kind + '-' + revision;
    if (!message || muted.has(key)) return;
    try { if (sessionStorage.getItem(key)) return; } catch {}
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;gap:12px;padding:8px 14px;font:700 15px/1.4 Nunito,sans-serif;overflow-wrap:anywhere;box-shadow:0 8px 26px #07041744;border-radius:12px;pointer-events:auto;color:#191333;background:' +
      (kind === 'maintenance' ? '#ffcb80' : '#c5b5ff');
    const label = document.createElement('span');
    label.textContent = message;
    const close = document.createElement('button');
    close.type = 'button';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Dismiss ' + kind);
    close.style.cssText = 'cursor:pointer;background:none;color:inherit;border:0;font:24px/1 sans-serif;margin-left:auto;padding:6px';
    close.onclick = () => {
      const parent = row.parentElement;
      row.remove();
      if (!parent.childElementCount) parent.remove();
      muted.add(key);
      try { sessionStorage.setItem(key, '1'); } catch {}
    };
    row.append(label, close);
    return row;
  }
  async function refresh() {
    if (document.hidden || pending) return;
    pending = true;
    try {
      const response = await fetch('/api/site/display', {cache:'no-store'});
      if (!response.ok) return;
      const data = await response.json();
      const stand = data.revision + '/' + (data.poll || 0);
      if (shown === stand) return;
      shown = stand;
      version = data.revision;
      document.getElementById('cartofia-notices')?.remove();
      const notices = document.createElement('aside');
      notices.id = 'cartofia-notices';
      notices.setAttribute('role', 'status');
      notices.style.cssText = 'position:fixed;top:calc(62px + env(safe-area-inset-top));left:50%;transform:translateX(-50%);width:min(700px,94vw);max-height:40dvh;overflow:auto;display:grid;gap:6px;z-index:101;pointer-events:none';
      const warning = data.maintenance && notice('maintenance',data.warning,version);
      const info = notice('announcement',data.announcement,version);
      if (warning) notices.append(warning);
      if (info) notices.append(info);
      // A question for everybody (asked in the staff pages). Never on top of a game that is being played.
      const playing = /^\/arcade\/[^/]+\//.test(location.pathname);
      const question = data.poll && !playing && await import('/assets/ask.js?v=1').then(m => m.ask(data.poll, () => { if (!notices.childElementCount) notices.remove(); })).catch(() => null);
      if (question) notices.append(question);
      if (notices.childElementCount) {
        // Place notices in the document flow on standard pages. Fullscreen
        // games use a dismissible overlay to preserve the playfield dimensions.
        const main = document.querySelector('main');
        if (main && !playing) {
          notices.style.cssText = 'position:relative;z-index:2;width:min(700px,94vw);margin:8px auto 0;display:grid;gap:6px';
          main.prepend(notices);
        } else document.body.append(notices);
      }
      document.dispatchEvent(new CustomEvent('cartofia:display', {detail: data}));
    } catch {} finally { pending = false; }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', refresh);
  else refresh();
  setInterval(refresh, 60000);
  document.addEventListener('visibilitychange', refresh);
})();

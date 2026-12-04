/*
  Mahjong Solitaire — page controller (level map, board, saving).

  Needs, loaded before it: layouts.js, level-table.js, engine.js, tiles.js.

  Saving
    Progress (stars + best timed time per level) is always kept in
    localStorage first, so nothing is lost offline. When the player is signed
    in it is also stored on the Cartofia account:
      GET  /api/arcade/mahjong/progress              -> { levels, highest }
      POST /api/arcade/mahjong/progress/merge        <- { levels } (guest progress, offline clears)
      POST /api/arcade/mahjong/levels/<n>/clear      <- { mode, seconds, hints, shuffles, tiles }
    The server keeps the best of both, so phone, tablet and laptop agree.
    A level in progress is saved on this device only (resume after a reload).
*/
(function () {
  "use strict";

  var E = window.MahjongEngine, T = window.MahjongTiles;
  if (!E || !T) return;

  var KEY_PROGRESS = "cartofia_mahjong_progress_v1";
  var KEY_GAME = "cartofia_mahjong_game_v1";
  var KEY_SETTINGS = "cartofia_mahjong_settings_v1";
  var API = "/api/arcade/mahjong";
  var PER_CHAPTER = 25;
  var CHAPTERS = ["Tofi's Garden", "Bamboo Path", "Lantern Lane", "Plum Blossom", "Jade Bridge",
    "Tea House", "Koi Pond", "Paper Cranes", "Misty Hills", "Moon Gate", "Silk Road", "Cherry Rain",
    "Golden Fields", "Willow Bank", "Pearl River", "Cloud Temple", "Dragon Gate", "Lotus Lake",
    "Starry Night", "Harvest Moon", "Spring Market", "Hidden Valley", "Kite Festival", "Ivory Tower",
    "Autumn Maple", "Snow Pine", "Crane Island", "Amber Sunset", "Thunder Peak", "Quiet Bay",
    "Firefly Woods", "Rice Terraces", "Coral Shore", "Copper Bell", "Phoenix Nest", "Emerald Forest",
    "Mountain Pass", "Lucky Coins", "Imperial Palace", "Jade Emperor"];

  var $ = function (id) { return document.getElementById(id); };

  /* ───────── storage ───────── */
  function load(key, fallback) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : fallback; }
    catch (_) { return fallback; }
  }
  function store(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }
  function drop(key) { try { localStorage.removeItem(key); } catch (_) {} }

  var progress = load(KEY_PROGRESS, null);
  if (!progress || typeof progress !== "object" || typeof progress.levels !== "object") progress = { levels: {}, dirty: false };
  var settings = load(KEY_SETTINGS, {}) || {};
  ["sound", "shade", "warn"].forEach(function (k) { if (typeof settings[k] !== "boolean") settings[k] = true; });
  if (settings.mode !== "timed") settings.mode = "relaxed";
  if (T.SETS.indexOf(settings.skin) < 0) settings.skin = "cartofia";
  function href(face, set) { return "#mj-" + (set || settings.skin) + "-" + face; }

  function saveProgress() { store(KEY_PROGRESS, progress); }
  function saveSettings() { store(KEY_SETTINGS, settings); }

  function rec(n) { return progress.levels[n] || progress.levels[String(n)] || null; }
  function highestCleared() {
    var h = 0;
    Object.keys(progress.levels).forEach(function (k) { var n = Number(k); if (n > h && rec(n) && rec(n).stars > 0) h = n; });
    return h;
  }
  function nextLevel() { return Math.min(E.MAX_LEVEL, highestCleared() + 1); }
  function isOpen(n) { return n <= nextLevel(); }
  function totalStars() {
    var s = 0;
    Object.keys(progress.levels).forEach(function (k) { s += Math.max(0, Math.min(3, Number(progress.levels[k].stars) || 0)); });
    return s;
  }
  function mergeRecord(n, r) {
    if (!r) return false;
    var stars = Math.max(0, Math.min(3, Number(r.stars) || 0));
    if (!stars) return false;
    var cur = rec(n), changed = false;
    var bt = r.best_time != null ? Number(r.best_time) : null;
    if (!cur) { progress.levels[n] = { stars: stars, best_time: bt }; return true; }
    if (stars > cur.stars) { cur.stars = stars; changed = true; }
    if (bt != null && isFinite(bt) && (cur.best_time == null || bt < cur.best_time)) { cur.best_time = bt; changed = true; }
    return changed;
  }

  /* ───────── account sync ───────── */
  var account = "checking"; /* checking | signed | guest | local (no API yet / offline) */

  function token() {
    try { return sessionStorage.getItem("oidc_access_token") || localStorage.getItem("oidc_access_token"); }
    catch (_) { return null; }
  }
  function request(method, path, body) {
    var headers = { "Accept": "application/json" };
    var t = token();
    if (t) headers.Authorization = "Bearer " + t;
    if (body) headers["Content-Type"] = "application/json";
    return fetch(API + path, {
      method: method, credentials: "include", headers: headers,
      body: body ? JSON.stringify(body) : undefined, keepalive: method === "POST"
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (j) { return { status: r.status, body: j }; });
    });
  }

  function syncProgress() {
    return request("GET", "/progress").then(function (res) {
      if (res.status === 401) { account = "guest"; return; }
      if (res.status !== 200 || !res.body) { account = "local"; return; }
      account = "signed";
      var server = res.body.levels || {};
      Object.keys(server).forEach(function (k) { mergeRecord(Number(k), server[k]); });
      /* anything this device knows better than the server goes up */
      var up = {}, any = false;
      Object.keys(progress.levels).forEach(function (k) {
        var mine = progress.levels[k], theirs = server[k];
        if (!theirs || mine.stars > (theirs.stars || 0) ||
            (mine.best_time != null && (theirs.best_time == null || mine.best_time < theirs.best_time))) {
          up[k] = mine; any = true;
        }
      });
      saveProgress();
      if (!any) { progress.dirty = false; saveProgress(); return; }
      return request("POST", "/progress/merge", { levels: up }).then(function (m) {
        if (m.status === 200) { progress.dirty = false; saveProgress(); }
      });
    }).catch(function () { account = "local"; }).then(function () { renderSync(); renderMap(); });
  }

  function reportClear(n, info) {
    if (account === "guest") return;
    request("POST", "/levels/" + n + "/clear", info).then(function (res) {
      if (res.status === 401) { account = "guest"; renderSync(); return; }
      if (res.status !== 200 || !res.body || !res.body.ok) { progress.dirty = true; saveProgress(); return; }
      account = "signed";
      if (res.body.record) { mergeRecord(n, res.body.record); saveProgress(); }
      /* game-stats.js listens for this to toast new achievements */
      try {
        window.dispatchEvent(new CustomEvent("cartofia:game-result", {
          detail: { request: { slug: "mahjong", result: "win" }, response: res.body, status: res.status }
        }));
      } catch (_) {}
      renderSync();
    }).catch(function () { progress.dirty = true; saveProgress(); });
  }

  function renderSync() {
    var el = $("mjSync");
    el.className = "mj-sync";
    if (account === "signed") {
      el.classList.add("is-ok");
      el.innerHTML = '<span class="mj-sync-dot"></span>Saved to your Cartofia account. Carry on from any phone, tablet or computer.';
    } else if (account === "guest") {
      el.classList.add("is-guest");
      el.innerHTML = 'Playing as a guest: progress is saved on this device only. <a href="/account/#login">Sign in</a> to keep it on all your devices.';
    } else if (account === "local") {
      el.innerHTML = "Progress is saved on this device.";
    } else el.textContent = "";
  }

  /* ───────── sound (generated, no files) ───────── */
  var audio = null;
  function ac() {
    if (!settings.sound) return null;
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { audio = null; } }
    if (audio && audio.state === "suspended") { try { audio.resume(); } catch (_) {} }
    return audio;
  }
  function tone(freq, start, dur, type, vol) {
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + (start || 0);
    o.type = type || "sine"; o.frequency.setValueAtTime(freq, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur + 0.02);
  }
  function clack() {
    var a = ac(); if (!a) return;
    var len = Math.floor(a.sampleRate * 0.045), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    f.type = "bandpass"; f.frequency.value = 2300; f.Q.value = 1.2; g.gain.value = 0.35;
    s.buffer = buf; s.connect(f); f.connect(g); g.connect(a.destination); s.start();
  }
  var sfx = {
    pick: function () { clack(); },
    match: function () { clack(); tone(784, 0.03, 0.22, "sine", 0.09); tone(1175, 0.09, 0.3, "sine", 0.07); },
    nope: function () { tone(196, 0, 0.16, "triangle", 0.08); },
    shuffle: function () { for (var i = 0; i < 5; i++) setTimeout(clack, i * 55); },
    win: function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, i * 0.12, 0.45, "sine", 0.1); }); }
  };

  /* ───────── level map ───────── */
  var mapChapter = 0;
  function chapterOf(n) { return Math.floor((n - 1) / PER_CHAPTER); }
  function chapterName(c) { return CHAPTERS[c % CHAPTERS.length]; }
  function chapterCount() { return Math.ceil(E.MAX_LEVEL / PER_CHAPTER); }
  function fmtTime(s) {
    s = Math.max(0, Math.round(s));
    var m = Math.floor(s / 60);
    return m + ":" + String(s % 60).padStart(2, "0");
  }
  function starStr(k) { return "★★★".slice(0, k) + "☆☆☆".slice(0, 3 - k); }

  function renderMap() {
    var nl = nextLevel();
    var saved = savedGame();
    var playN = saved ? saved.level : nl;
    $("mjPlayLabel").textContent = (saved ? "Continue level " : "Play level ") + playN;
    $("mjPlaySub").textContent = E.levelConfig(playN).layoutName + (saved ? " · where you left off" : "");

    var c = mapChapter, first = c * PER_CHAPTER + 1, last = Math.min(E.MAX_LEVEL, first + PER_CHAPTER - 1);
    $("mjChapterNum").textContent = "Chapter " + (c + 1) + " of " + chapterCount();
    $("mjChapterName").textContent = chapterName(c);
    var chStars = 0;
    var list = $("mjLevels");
    list.textContent = "";
    for (var n = first; n <= last; n++) {
      var r = rec(n), stars = r ? r.stars : 0;
      chStars += stars;
      var li = document.createElement("li");
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mj-lv";
      b.dataset.level = String(n);
      var open = isOpen(n);
      if (!open) { b.classList.add("is-locked"); b.disabled = true; }
      if (n === nl) b.classList.add("is-next");
      if (stars) b.classList.add("is-done");
      b.innerHTML = '<span class="mj-lv-n">' + n + '</span>' +
        (open ? '<span class="mj-lv-stars" aria-hidden="true">' +
          '<i class="' + (stars > 0 ? "on" : "") + '">★</i><i class="' + (stars > 1 ? "on" : "") + '">★</i><i class="' + (stars > 2 ? "on" : "") + '">★</i></span>'
          : '<svg class="mj-lv-lock" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.4" fill="currentColor"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" fill="none" stroke="currentColor" stroke-width="2.2"/></svg>');
      b.setAttribute("aria-label", "Level " + n + (open ? (stars ? ", " + stars + " stars" : n === nl ? ", next" : "") : ", locked"));
      li.appendChild(b);
      list.appendChild(li);
    }
    $("mjChapterStars").textContent = "★ " + chStars + " / " + ((last - first + 1) * 3);
    $("mjPrevCh").disabled = c <= 0;
    /* browse up to the chapter of the next level to play (later ones are all locked) */
    $("mjNextCh").disabled = c >= Math.min(chapterCount() - 1, chapterOf(nl));
    $("mjChapterName").parentNode.parentNode.style.setProperty("--ch-hue", String((c * 47 + 150) % 360));
    var cleared = highestCleared();
    $("mjTotal").textContent = cleared
      ? cleared + " level" + (cleared === 1 ? "" : "s") + " cleared · ★ " + totalStars() + " stars"
      : "Start with level 1: it's a small one.";
  }

  /* ───────── level start sheet ───────── */
  var pendingLevel = 1, pendingMode = settings.mode;
  function openStart(n) {
    pendingLevel = n;
    pendingMode = settings.mode;
    var cfg = E.levelConfig(n);
    var tiles = E.layoutPositions(cfg).length;
    $("mjStartKicker").textContent = "Chapter " + (chapterOf(n) + 1) + " · " + chapterName(chapterOf(n));
    $("mjStartTitle").textContent = "Level " + n;
    $("mjStartSub").textContent = cfg.layoutName + " · " + tiles + " tiles";
    $("mjTimedSub").textContent = "Finish under " + fmtTime(E.parSeconds(tiles)) + " for ★★★";
    var r = rec(n), best = $("mjStartBest");
    if (r && r.stars) {
      best.hidden = false;
      best.textContent = "Your best: " + starStr(r.stars) + (r.best_time != null ? " · fastest " + fmtTime(r.best_time) : "");
    } else best.hidden = true;
    var tiles3 = $("mjStartTiles");
    tiles3.textContent = "";
    ["d" + (1 + (n % 9)), ["wE", "rR", "rG", "f1", "s2"][n % 5], "b" + (1 + ((n * 4) % 9))].forEach(function (f) {
      var s = document.createElement("span"); s.className = "mj-mini"; s.dataset.face = f; tiles3.appendChild(s);
    });
    paintMinis(tiles3);
    syncModes();
    openSheet("mjStartSheet");
    setTimeout(function () { try { $("mjStartGo").focus(); } catch (_) {} }, 30);
  }
  function syncModes() {
    document.querySelectorAll(".mj-mode").forEach(function (b) {
      b.setAttribute("aria-checked", b.dataset.mode === pendingMode ? "true" : "false");
    });
  }

  /* ───────── sheets ───────── */
  var openSheets = [];
  function openSheet(id) {
    var el = $(id);
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add("is-open"); });
    if (openSheets.indexOf(id) < 0) openSheets.push(id);
    pauseClock();
  }
  function closeSheet(id) {
    var el = $(id);
    el.classList.remove("is-open");
    el.hidden = true;
    openSheets = openSheets.filter(function (x) { return x !== id; });
    if (!openSheets.length) resumeClock();
  }

  /* ───────── game state ───────── */
  var G = null;
  var tileEls = [];

  function savedGame() {
    var s = load(KEY_GAME, null);
    if (!s || typeof s !== "object" || !s.level || !Array.isArray(s.faces) || typeof s.present !== "string") return null;
    if (s.level > nextLevel()) return null;
    return s;
  }
  function saveGame() {
    if (!G || G.over) return;
    store(KEY_GAME, {
      v: 1, level: G.lv.level, mode: G.mode, faces: G.faces,
      present: G.present.map(function (p) { return p ? "1" : "0"; }).join(""),
      history: G.history, hints: G.hints, shuffles: G.shuffles, undos: G.undos,
      elapsed: Math.round(elapsedMs()), shuffleSeed: G.shuffleSeed
    });
  }

  function startLevel(n, mode, resume) {
    var lv = E.createLevel(n);
    G = {
      lv: lv, mode: mode === "timed" ? "timed" : "relaxed",
      faces: lv.faces.slice(), present: lv.faces.map(function () { return true; }),
      history: [], sel: null, hints: 0, shuffles: 0, undos: 0,
      elapsedBase: 0, runningSince: null, over: false, shuffleSeed: 0, hintTimer: 0
    };
    if (resume && resume.level === n && resume.faces.length === lv.tiles && resume.present.length === lv.tiles) {
      G.mode = resume.mode === "timed" ? "timed" : "relaxed";
      G.faces = resume.faces.slice();
      G.present = resume.present.split("").map(function (c) { return c === "1"; });
      G.history = Array.isArray(resume.history) ? resume.history : [];
      G.hints = resume.hints | 0; G.shuffles = resume.shuffles | 0; G.undos = resume.undos | 0;
      G.elapsedBase = Math.max(0, Number(resume.elapsed) || 0);
      G.shuffleSeed = resume.shuffleSeed | 0;
    } else drop(KEY_GAME);

    $("mjLvTitle").textContent = "Level " + n;
    $("mjLvName").textContent = lv.name;
    $("mjTimeBox").hidden = G.mode !== "timed";
    showGame();
    buildBoard();
    layoutBoard();
    refresh(true);
    saveGame();
    G.runningSince = performance.now();
    tick();
    if (!E.hasMoves(lv.board, G.faces, G.present) && E.countPresent(G.present) > 0) {
      setTimeout(function () { if (G && !G.over) openSheet("mjStuckSheet"); }, 600);
    }
  }

  function showGame() {
    document.body.classList.add("mj-playing");
    $("mjMap").hidden = true;
    $("mjGame").hidden = false;
    hideBanner();
  }
  function showMap() {
    pauseClock();
    if (G && !G.over) saveGame();
    clearTimeout(G && G.hintTimer);
    G = null;
    document.body.classList.remove("mj-playing");
    $("mjGame").hidden = true;
    $("mjMap").hidden = false;
    mapChapter = chapterOf(nextLevel());
    renderMap();
    window.scrollTo(0, 0);
  }

  /* ───────── clock ───────── */
  var clockTimer = 0;
  function elapsedMs() {
    if (!G) return 0;
    return G.elapsedBase + (G.runningSince != null ? performance.now() - G.runningSince : 0);
  }
  function pauseClock() {
    if (G && G.runningSince != null) { G.elapsedBase += performance.now() - G.runningSince; G.runningSince = null; }
  }
  function resumeClock() {
    if (G && !G.over && G.runningSince == null && !document.hidden && !openSheets.length) G.runningSince = performance.now();
  }
  function tick() {
    clearTimeout(clockTimer);
    if (!G) return;
    var s = elapsedMs() / 1000;
    $("mjTime").textContent = fmtTime(s);
    renderLiveStars();
    clockTimer = setTimeout(tick, 500);
  }
  function liveStars() {
    return E.starsFor({ mode: G.mode, seconds: elapsedMs() / 1000, hints: G.hints, shuffles: G.shuffles, tiles: G.lv.tiles });
  }
  function renderLiveStars() {
    if (!G) return;
    var k = liveStars(), box = $("mjStarsLive");
    var is = box.querySelectorAll("i");
    for (var i = 0; i < 3; i++) is[i].classList.toggle("off", i >= k);
    box.setAttribute("aria-label", k + (k === 1 ? " star" : " stars") + " so far");
  }

  /* ───────── board DOM ───────── */
  function buildBoard() {
    var board = $("mjBoard");
    board.textContent = "";
    tileEls = [];
    var lv = G.lv;
    lv.positions.forEach(function (p, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "mj-tile";
      b.dataset.i = String(i);
      b.style.zIndex = String(p.z * 1000 + (p.x + p.y) * 10 + p.y);
      b.style.setProperty("--z", String(p.z));
      b.innerHTML = '<svg class="mj-face" viewBox="0 0 60 80" aria-hidden="true"><use href="' + href(G.faces[i]) + '"/></svg>';
      b.setAttribute("aria-label", T.label(G.faces[i], settings.skin));
      board.appendChild(b);
      tileEls.push(b);
    });
  }

  function layoutBoard() {
    if (!G) return;
    var stage = $("mjStage"), board = $("mjBoard");
    var W = stage.clientWidth, H = stage.clientHeight;
    var pos = G.lv.positions, maxX = 0, maxY = 0, maxZ = 0;
    pos.forEach(function (p) { if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y; if (p.z > maxZ) maxZ = p.z; });
    var cols = (maxX + 2) / 2, rows = (maxY + 2) / 2;
    var RATIO = 1.25, DEPTH = 0.12;              /* tile height / width, layer shift / width */
    var pad = H < 480 ? 6 : Math.max(10, Math.min(W, H) * 0.035);
    var availW = Math.max(60, W - pad * 2), availH = Math.max(60, H - pad * 2);
    var s = Math.min(
      availW / (cols + maxZ * DEPTH + 0.12),
      availH / (rows * RATIO + maxZ * DEPTH + 0.16),
      96
    );
    s = Math.max(14, Math.floor(s));
    var th = Math.round(s * RATIO), dz = s * DEPTH;
    var bw = cols * s + maxZ * dz + s * 0.12, bh = rows * th + maxZ * dz + s * 0.16;
    board.style.width = Math.round(bw) + "px";
    board.style.height = Math.round(bh) + "px";
    board.style.setProperty("--tw", s + "px");
    board.style.setProperty("--th", th + "px");
    board.style.setProperty("--d", Math.max(3, Math.round(s * 0.09)) + "px");
    board.classList.toggle("is-small", s < 34);
    pos.forEach(function (p, i) {
      var el = tileEls[i];
      el.style.left = Math.round(p.x * s / 2 - p.z * dz + maxZ * dz) + "px";
      el.style.top = Math.round(p.y * th / 2 - p.z * dz + maxZ * dz) + "px";
    });
    /* portrait phone + wide board = tiny tiles: suggest turning the phone */
    var tip = $("mjRotate");
    var portrait = H > W * 1.15;
    tip.hidden = !(portrait && s < 36 && cols > rows && !settings.hideRotateTip);
  }

  function refresh(initial) {
    if (!G) return;
    var lv = G.lv, free = {};
    E.freeTiles(lv.board, G.present).forEach(function (i) { free[i] = true; });
    for (var i = 0; i < tileEls.length; i++) {
      var el = tileEls[i];
      var on = G.present[i];
      el.classList.toggle("is-gone", !on);
      if (!on) { el.tabIndex = -1; el.setAttribute("aria-hidden", "true"); continue; }
      el.removeAttribute("aria-hidden");
      el.tabIndex = 0;
      el.classList.toggle("is-blocked", settings.shade && !free[i]);
      el.classList.toggle("is-sel", G.sel === i);
    }
    var left = E.countPresent(G.present) / 2;
    $("mjPairs").textContent = String(left);
    $("mjUndo").disabled = !G.history.length;
    renderLiveStars();
    if (initial) tileEls.forEach(function (el, k) {
      if (!G.present[k]) return;
      el.style.animationDelay = Math.min(600, k * 4) + "ms";
      el.classList.add("is-deal");
      setTimeout(function () { el.classList.remove("is-deal"); el.style.animationDelay = ""; }, 900 + Math.min(600, k * 4));
    });
  }

  function setFace(i, face) {
    G.faces[i] = face;
    var use = tileEls[i].querySelector("use");
    use.setAttribute("href", href(face));
    tileEls[i].setAttribute("aria-label", T.label(face, settings.skin));
  }

  /* ───────── play ───────── */
  function onTile(i) {
    if (!G || G.over) return;
    if (!G.present[i]) return;
    clearHint();
    if (!E.isFree(G.lv.board, G.present, i)) {
      var el = tileEls[i];
      el.classList.remove("is-nope"); void el.offsetWidth; el.classList.add("is-nope");
      sfx.nope();
      return;
    }
    if (G.sel === i) { G.sel = null; refresh(); return; }
    if (G.sel != null && E.matches(G.faces[G.sel], G.faces[i])) { match(G.sel, i); return; }
    G.sel = i;
    sfx.pick();
    refresh();
  }

  function match(a, b) {
    G.sel = null;
    G.present[a] = false; G.present[b] = false;
    G.history.push({ t: "m", a: a, b: b });
    hideBanner();
    [a, b].forEach(function (i) {
      var el = tileEls[i];
      el.classList.add("is-pop");
      setTimeout(function () { el.classList.remove("is-pop"); }, 420);
    });
    sfx.match();
    setTimeout(function () { if (G) refresh(); }, 260);
    saveGame();
    if (E.countPresent(G.present) === 0) { setTimeout(win, 520); return; }
    setTimeout(afterMove, 380);
  }

  function uniqueNow() {
    var counts = {};
    for (var i = 0; i < G.faces.length; i++) {
      if (!G.present[i]) continue;
      var g = E.groupOf(G.faces[i]);
      counts[g] = (counts[g] || 0) + 1;
      if (counts[g] > 2) return false;
    }
    return true;
  }

  function afterMove() {
    if (!G || G.over) return;
    if (!E.hasMoves(G.lv.board, G.faces, G.present)) { openSheet("mjStuckSheet"); return; }
    if (!settings.warn || uniqueNow()) return;
    var res = E.solve(G.lv.board, G.faces, G.present, 12000);
    if (res.solvable === false) {
      showBanner("This board can't be finished from here any more. Undo your last move, or shuffle.");
    }
  }

  function undo() {
    if (!G || G.over || !G.history.length) return;
    clearHint(); hideBanner();
    var h = G.history.pop();
    G.undos++;
    G.sel = null;
    if (h.t === "m") {
      G.present[h.a] = true; G.present[h.b] = true;
      [h.a, h.b].forEach(function (i) {
        var el = tileEls[i];
        el.classList.add("is-back");
        setTimeout(function () { el.classList.remove("is-back"); }, 420);
      });
    } else if (h.t === "s") {
      h.prev.forEach(function (f, i) { if (f !== G.faces[i]) setFace(i, f); });
    }
    sfx.pick();
    refresh();
    saveGame();
  }

  function clearHint() {
    if (!G) return;
    clearTimeout(G.hintTimer);
    tileEls.forEach(function (el) { el.classList.remove("is-hint"); });
  }

  function hint() {
    if (!G || G.over) return;
    clearHint();
    var btn = $("mjHint");
    btn.classList.add("is-busy");
    setTimeout(function () {
      btn.classList.remove("is-busy");
      if (!G) return;
      var h = E.findHint(G.lv.board, G.faces, G.present, 20000);
      if (!h.pair) { openSheet("mjStuckSheet"); return; }
      if (h.stuck) {
        showBanner("There's no way to finish from here. Undo a few moves, or shuffle.");
        return;
      }
      G.hints++;
      G.sel = null;
      refresh();
      h.pair.forEach(function (i) { tileEls[i].classList.add("is-hint"); });
      G.hintTimer = setTimeout(clearHint, 3200);
      sfx.pick();
      saveGame();
    }, 30);
  }

  function shuffle(fromStuck) {
    if (!G || G.over) return;
    clearHint(); hideBanner();
    G.shuffleSeed++;
    var seed = (E.hash32(G.lv.cfg.seed + G.shuffleSeed * 7777) ^ (G.history.length * 2654435761)) >>> 0;
    var nf = E.reshuffle(G.lv.board, G.faces, G.present, seed);
    if (!nf) { showBanner("These tiles can't be shuffled into a new layout. Try Undo."); return; }
    G.history.push({ t: "s", prev: G.faces.slice() });
    G.shuffles++;
    G.sel = null;
    tileEls.forEach(function (el, i) {
      if (!G.present[i]) return;
      el.classList.add("is-flip");
      setTimeout(function () { if (G) setFace(i, nf[i]); }, 170);
      setTimeout(function () { el.classList.remove("is-flip"); }, 380);
    });
    sfx.shuffle();
    setTimeout(function () { if (G) { refresh(); saveGame(); } }, 200);
    if (fromStuck) closeSheet("mjStuckSheet");
  }

  function restart() {
    if (!G) return;
    var n = G.lv.level, mode = G.mode;
    drop(KEY_GAME);
    closeSheet("mjMenuSheet");
    startLevel(n, mode, null);
  }

  /* ───────── win ───────── */
  function win() {
    if (!G || G.over) return;
    pauseClock();
    G.over = true;
    var n = G.lv.level, seconds = Math.max(1, Math.round(elapsedMs() / 1000));
    var stars = liveStars();
    var before = rec(n), wasBest = !before || stars > before.stars;
    var timed = G.mode === "timed";
    var newBestTime = timed && (!before || before.best_time == null || seconds < before.best_time);
    mergeRecord(n, { stars: stars, best_time: timed ? seconds : null });
    saveProgress();
    drop(KEY_GAME);
    reportClear(n, { mode: G.mode, seconds: seconds, hints: G.hints, shuffles: G.shuffles, undos: G.undos, tiles: G.lv.tiles });

    var ws = $("mjWinStars").querySelectorAll("i");
    for (var i = 0; i < 3; i++) { ws[i].className = ""; }
    $("mjWinTitle").textContent = stars === 3 ? "Perfect!" : stars === 2 ? "Well done!" : "Level cleared!";
    $("mjWinSub").textContent = "Level " + n + " · " + G.lv.name;
    $("mjWinTime").textContent = fmtTime(seconds);
    $("mjWinHints").textContent = String(G.hints);
    $("mjWinShuffles").textContent = String(G.shuffles);
    var note = "";
    if (stars < 3) {
      if (G.hints + G.shuffles > 0) note = "Finish without hints or shuffles for 3 stars.";
      else if (timed) note = "Finish under " + fmtTime(E.parSeconds(G.lv.tiles)) + " for 3 stars.";
    } else if (timed && newBestTime && before) note = "New fastest time!";
    else if (!wasBest && before) note = "Your best on this level is still " + starStr(before.stars) + ".";
    $("mjWinNote").textContent = note;
    var last = n >= E.MAX_LEVEL;
    $("mjWinNext").textContent = last ? "Back to the levels" : "Next level";
    openSheet("mjWinSheet");
    for (i = 0; i < stars; i++) (function (k) { setTimeout(function () { ws[k].className = "on"; }, 350 + k * 260); })(i);
    sfx.win();
    confetti();
  }

  function confetti() {
    var box = $("mjConfetti");
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    box.textContent = "";
    var colors = ["#ffd84a", "#4fc69b", "#ff6b4a", "#8b6cff", "#7cc8ff", "#fffaf0"];
    for (var i = 0; i < 70; i++) {
      var s = document.createElement("span");
      s.style.left = (Math.random() * 100) + "%";
      s.style.background = colors[i % colors.length];
      s.style.animationDelay = (Math.random() * 0.6) + "s";
      s.style.animationDuration = (2.2 + Math.random() * 1.6) + "s";
      s.style.setProperty("--spin", (Math.random() * 720 - 360) + "deg");
      s.style.setProperty("--drift", (Math.random() * 120 - 60) + "px");
      box.appendChild(s);
    }
    setTimeout(function () { box.textContent = ""; }, 4400);
  }

  /* ───────── banner ───────── */
  function showBanner(text) {
    $("mjBannerText").textContent = text;
    $("mjBannerUndo").hidden = !(G && G.history.length);
    $("mjBanner").hidden = false;
  }
  function hideBanner() { $("mjBanner").hidden = true; }

  /* ───────── little tiles in the hero / start card ───────── */
  function paintMinis(root) {
    (root || document).querySelectorAll(".mj-mini").forEach(function (el) {
      var h = href(el.dataset.face, el.dataset.set);
      var use = el.querySelector("use");
      if (use) { use.setAttribute("href", h); return; }
      el.innerHTML = '<svg viewBox="0 0 60 80" aria-hidden="true"><use href="' + h + '"/></svg>';
    });
  }

  /* ───────── tile style ───────── */
  function setSkin(set) {
    if (T.SETS.indexOf(set) < 0) return;
    settings.skin = set; saveSettings();
    syncSkins();
    paintMinis();
    if (G) G.faces.forEach(function (f, i) { setFace(i, f); });
  }
  function syncSkins() {
    document.querySelectorAll(".mj-skin").forEach(function (b) {
      b.setAttribute("aria-checked", b.dataset.skin === settings.skin ? "true" : "false");
    });
  }

  /* ───────── wiring ───────── */
  function init() {
    T.mount();
    paintMinis();
    syncSkins();
    document.querySelectorAll(".mj-skin").forEach(function (b) {
      b.addEventListener("click", function () { setSkin(b.dataset.skin); });
    });
    mapChapter = chapterOf(nextLevel());
    renderMap();
    renderSync();

    $("mjPlay").addEventListener("click", function () {
      var s = savedGame();
      if (s) startLevel(s.level, s.mode, s);
      else openStart(nextLevel());
    });
    $("mjLevels").addEventListener("click", function (e) {
      var b = e.target.closest(".mj-lv");
      if (!b || b.disabled) return;
      var n = Number(b.dataset.level), s = savedGame();
      if (s && s.level === n) { startLevel(n, s.mode, s); return; }
      openStart(n);
    });
    $("mjPrevCh").addEventListener("click", function () { if (mapChapter > 0) { mapChapter--; renderMap(); } });
    $("mjNextCh").addEventListener("click", function () { if (mapChapter < chapterCount() - 1) { mapChapter++; renderMap(); } });
    $("mjHowBtn").addEventListener("click", function () { openSheet("mjHowSheet"); });
    $("mjHowOk").addEventListener("click", function () {
      closeSheet("mjHowSheet");
      if (!settings.seenHow) { settings.seenHow = true; saveSettings(); }
    });
    $("mjStatsBtn").addEventListener("click", function () {
      if (window.CartofiaGameStats) window.CartofiaGameStats.open();
    });

    document.querySelectorAll(".mj-mode").forEach(function (b) {
      b.addEventListener("click", function () { pendingMode = b.dataset.mode; syncModes(); });
    });
    $("mjStartGo").addEventListener("click", function () {
      settings.mode = pendingMode; saveSettings();
      closeSheet("mjStartSheet");
      var s = savedGame();
      if (s && s.level !== pendingLevel) drop(KEY_GAME);
      startLevel(pendingLevel, pendingMode, null);
      if (!settings.seenHow) setTimeout(function () { openSheet("mjHowSheet"); }, 900);
    });
    $("mjStartCancel").addEventListener("click", function () { closeSheet("mjStartSheet"); });

    $("mjBoard").addEventListener("click", function (e) {
      var t = e.target.closest(".mj-tile");
      if (t) onTile(Number(t.dataset.i));
    });
    $("mjUndo").addEventListener("click", undo);
    $("mjHint").addEventListener("click", hint);
    $("mjShuffle").addEventListener("click", function () { shuffle(false); });
    $("mjBack").addEventListener("click", showMap);
    $("mjMenuBtn").addEventListener("click", function () {
      $("mjOptSound").checked = settings.sound;
      $("mjOptShade").checked = settings.shade;
      $("mjOptWarn").checked = settings.warn;
      openSheet("mjMenuSheet");
    });
    $("mjMenuResume").addEventListener("click", function () { closeSheet("mjMenuSheet"); });
    $("mjMenuRestart").addEventListener("click", restart);
    $("mjMenuMap").addEventListener("click", function () { closeSheet("mjMenuSheet"); showMap(); });
    [["mjOptSound", "sound"], ["mjOptShade", "shade"], ["mjOptWarn", "warn"]].forEach(function (p) {
      $(p[0]).addEventListener("change", function () { settings[p[1]] = $(p[0]).checked; saveSettings(); refresh(); });
    });

    $("mjStuckShuffle").addEventListener("click", function () { shuffle(true); });
    $("mjStuckUndo").addEventListener("click", function () { closeSheet("mjStuckSheet"); undo(); });

    $("mjWinNext").addEventListener("click", function () {
      closeSheet("mjWinSheet");
      var n = G ? G.lv.level : nextLevel() - 1;
      if (n >= E.MAX_LEVEL) { showMap(); return; }
      openStart(n + 1);
    });
    $("mjWinReplay").addEventListener("click", function () {
      closeSheet("mjWinSheet");
      if (G) startLevel(G.lv.level, G.mode, null);
    });
    $("mjWinMap").addEventListener("click", function () { closeSheet("mjWinSheet"); showMap(); });

    $("mjBannerUndo").addEventListener("click", undo);
    $("mjBannerX").addEventListener("click", hideBanner);
    $("mjRotateX").addEventListener("click", function () { settings.hideRotateTip = true; saveSettings(); $("mjRotate").hidden = true; });

    /* tapping the dark backdrop closes the gentle sheets (not the win card) */
    ["mjStartSheet", "mjHowSheet", "mjMenuSheet"].forEach(function (id) {
      $(id).addEventListener("click", function (e) { if (e.target === $(id)) closeSheet(id); });
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && openSheets.length) {
        var top = openSheets[openSheets.length - 1];
        if (top !== "mjWinSheet" && top !== "mjStuckSheet") closeSheet(top);
        return;
      }
      if (!G || G.over || openSheets.length) return;
      if ((e.key === "z" && (e.ctrlKey || e.metaKey)) || e.key === "u" || e.key === "U") { e.preventDefault(); undo(); }
      else if (e.key === "h" || e.key === "H") { e.preventDefault(); hint(); }
      else if (e.key === "s" || e.key === "S") { e.preventDefault(); shuffle(false); }
    });

    var relayout = function () { if (G) layoutBoard(); };
    if (window.ResizeObserver) new ResizeObserver(relayout).observe($("mjStage"));
    window.addEventListener("resize", relayout);
    window.addEventListener("orientationchange", function () { setTimeout(relayout, 250); });
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { pauseClock(); saveGame(); } else resumeClock();
    });
    window.addEventListener("pagehide", saveGame);

    syncProgress();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();

/*
  Pip Dash — page controller: input, game states, heads-up display, results.
  engine.js knows the rules, render.js draws, audio.js makes the noise.
*/
(function () {
  "use strict";
  var E = window.PipDashEngine, A = window.PipAudio;
  var SLUG = "pip-dash", KEY_BEST = "cartofia_pip_dash_best", KEY_SEEN = "cartofia_pip_dash_seen";
  var ZONES = ["Potato Field", "Barn", "Farmhouse", "Kitchen"];
  function $(id) { return document.getElementById(id); }
  function load(k) { try { return localStorage.getItem(k); } catch (_) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (_) {} }
  function fmt(n) { return Number(n).toLocaleString("en-GB"); }

  /* December. If the site's theme ever marks a season on <html data-season>, that wins
     ("christmas" switches the look on, anything else switches it off). */
  function christmas() {
    var s = document.documentElement.getAttribute("data-season");
    return s ? s === "christmas" : new Date().getMonth() === 11;
  }

  var stage = $("stage"), canvas = $("game");
  var art = window.PipRender.create(canvas, { xmas: christmas() });
  A.bells(christmas());

  var state = "pre";            // pre | play | count | paused | dying | over
  var run = null, best = 0, signedIn = false, runBest = 0, beat = false, reported = false;
  var overAt = 0, countT = 0, countN = 0, dyingT = 0, last = 0, hints = false, touch = false;

  /* ------------------------------------------------------------------- best */
  (function () { var v = Number(load(KEY_BEST)); if (isFinite(v) && v > 0) best = Math.floor(v); })();
  /* signed-in players see the best the server knows; guests never notice this ran */
  function fetchBest() {
    var who = window.__cartofiaSignedIn || fetch("/api/auth/me", { credentials: "include" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) { return !!(d && d.authenticated); });
    Promise.resolve(who).then(function (yes) {
      if (!yes) return null;
      return fetch("/api/arcade/games/" + SLUG + "/stats/me", { credentials: "include" }).then(function (r) { return r.ok ? r.json() : null; });
    }).then(function (d) {
      if (!d) return;
      signedIn = true;
      var v = Number(d.best_score); best = isFinite(v) && v > 0 ? Math.floor(v) : 0;
      if (state === "over") best = Math.max(best, run.score);
      if (state === "play" || state === "paused" || state === "count") runBest = best;
      put(ui.best, fmt(best)); put(ui.hudBest, fmt(best));
    }).catch(function () {});
  }

  /* -------------------------------------------------------------------- HUD
     Text is only touched when it changes. */
  var ui = { score: $("headerScore"), best: $("headerBest"), hud: $("hudScore"), hudBest: $("hudBest"), dist: $("hudDist"), mult: $("hudMult"), fill: $("hudFill"), next: $("hudNext"),
             hearts: Array.prototype.slice.call(document.querySelectorAll("#hudHearts svg")), chip: $("hudChip"), mag: $("pwMagnet"), sh: $("pwShield"), hint: $("hint"), banner: $("banner"), count: $("count"), pause: $("pausePanel") };
  var shown = { score: -1, dist: -1, mult: -1, hearts: -1, prog: -1, mag: -1, sh: -1, hint: "" };
  function put(el, s) { if (el) el.textContent = s; }
  function kick(el, cls) { if (!el) return; el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
  function hud() {
    var s = run.score, d = run.metres, k;
    if (s !== shown.score) { shown.score = s; put(ui.hud, fmt(s)); put(ui.score, fmt(s)); ui.hud.classList.toggle("long", s > 99999); }
    if (d !== shown.dist) { shown.dist = d; put(ui.dist, fmt(d) + " m"); }
    if (run.mult !== shown.mult) { if (run.mult > shown.mult && shown.mult > 0) kick(ui.chip, "pop"); shown.mult = run.mult; put(ui.mult, "x" + run.mult); ui.chip.setAttribute("data-m", run.mult); shown.prog = -1; }
    var from = E.MULT_AT[run.mult - 1], to = E.MULT_AT[run.mult], prog = to ? (run.streak - from) / (to - from) : 1, q = Math.round(prog * 100);
    if (q !== shown.prog) { shown.prog = q; ui.fill.style.transform = "scaleX(" + (q / 100) + ")"; put(ui.next, to ? (to - run.streak) + " to x" + (run.mult + 1) : "Max!"); }
    if (run.hearts !== shown.hearts) {
      for (k = 0; k < 3; k++) { ui.hearts[k].classList.toggle("lost", k >= run.hearts); if (shown.hearts >= 0 && k === run.hearts && shown.hearts > run.hearts) kick(ui.hearts[k], "hurt"); }
      $("hudHearts").setAttribute("aria-label", run.hearts + " of 3 hearts"); shown.hearts = run.hearts;
    }
    power(ui.mag, "mag", run.magnet, E.K.MAGNET_T); power(ui.sh, "sh", run.shield, E.K.SHIELD_T);
  }
  function power(el, key, left, full) {
    var q = Math.ceil(left * 10); if (q === shown[key]) return;
    if (q > 0 !== shown[key] > 0) el.hidden = q <= 0;
    shown[key] = q; el.style.setProperty("--left", (left / full).toFixed(3)); el.lastElementChild.textContent = Math.ceil(left) + "s"; el.classList.toggle("low", left < 3);
  }
  function hint(id) {
    if (id === shown.hint) return; shown.hint = id;
    var press = touch ? "Tap" : "Press Space";
    var t = { jump: press + " to jump", hold: touch ? "Tap and hold to jump higher" : "Hold Space to jump higher", double: touch ? "Tap again in the air to double jump!" : "Press Space again in the air to double jump!" }[id];
    if (t) put(ui.hint, t); ui.hint.classList.toggle("show", !!t);
  }
  function banner(z, lap) {
    put($("bannerTop"), lap ? (lap % 2 ? "By night" : "At sunset") : "Zone " + (z + 1)); put($("bannerName"), ZONES[z]); kick(ui.banner, "show");
  }

  /* ----------------------------------------------------------------- states */
  function live(on) { document.body.classList.toggle("pd-live", on); }
  function newRun() {
    var first = !load(KEY_SEEN) && !(best > 0);
    run = new E.Run({ seed: (Math.random() * 4294967295) >>> 0 || 1, intro: first });
    hints = first; runBest = best; beat = false; reported = false;
    shown.score = shown.dist = shown.mult = shown.hearts = shown.prog = shown.mag = shown.sh = -1; shown.hint = "";
    ui.mag.hidden = ui.sh.hidden = true; ui.hint.classList.remove("show"); ui.banner.classList.remove("show");
    art.attach(run); hud(); put(ui.best, fmt(best)); put(ui.hudBest, fmt(best));
  }
  function begin() {
    if (state === "play") return;
    stage.classList.remove("is-paused");
    A.start(); A.sfx("click");
    $("preGame").classList.add("hidden"); $("gameOverOverlay").classList.add("hidden"); ui.pause.hidden = true; ui.count.hidden = true;
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    judge(); newRun(); live(true); fit(); window.scrollTo(0, 0);
    state = "play"; last = 0; held = null;
    A.zone(0); A.rewind(); A.music(true); banner(0, 0); art.warm();
    if (window.__markGameStart) window.__markGameStart();
  }
  function pause(why) {
    if (state !== "play" && state !== "count") return;
    state = "paused"; letGo(); ui.count.hidden = true; ui.pause.hidden = false; stage.classList.add("is-paused"); put($("pauseWhy"), why || "Take a breath. Pip will wait.");
    A.music(false); A.pause(true); $("resumeBtn").focus({ preventScroll: true });
  }
  function resume() {
    if (state !== "paused") return;
    A.start(); A.pause(false); ui.pause.hidden = true; if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    stage.classList.remove("is-paused"); state = "count"; countT = 0; countN = 0; ui.count.hidden = false; last = 0;
  }
  function counting(dt) {
    var step = 0.6, n = 3 - Math.floor(countT / step);
    if (n !== countN && n > 0) { countN = n; put(ui.count, String(n)); kick(ui.count, "tick"); A.sfx("count", false); }
    countT += dt;
    if (countT >= step * 3) { ui.count.hidden = true; state = "play"; A.sfx("count", true); A.music(true); if (held) run.press(); }
  }
  function die() {
    state = "dying"; dyingT = 0; letGo(); ui.hint.classList.remove("show"); A.music(false);
    save(KEY_SEEN, "1"); report();
  }
  function report() {
    if (reported) return; reported = true;
    var r = run.result(), known = Number(load(KEY_BEST)) || 0;
    if (!signedIn) { runBest = Math.max(runBest, known); best = Math.max(best, known); }   // another tab may have done better
    if (window.CartofiaGame) {
      try {
        window.CartofiaGame.reportResult({ slug: SLUG, result: "loss", score: r.score, duration_seconds: Math.round(r.seconds),
          extra: { distance: r.distance, zone: r.zone, crumbs: r.crumbs, best_streak: r.best_streak } });
      } catch (_) {}
    }
    if (r.score > known) save(KEY_BEST, String(r.score));
  }
  /* a run the player walks out of still counts, unless it had barely begun */
  function quit() {
    if (state !== "paused" || reported) return;
    if (run.time >= 15 || (runBest > 0 && run.score > runBest)) { report(); best = Math.max(best, run.score); }
  }
  function finish() {
    state = "over"; overAt = performance.now(); live(false); ui.pause.hidden = true; stage.classList.remove("is-paused");
    var r = run.result(), isBest = r.score > runBest && r.score > 0;
    if (r.score > best) best = r.score;
    put(ui.best, fmt(best)); put(ui.hudBest, fmt(best));
    put($("goHeading"), isBest ? "New best!" : r.distance >= 1200 ? "What a run!" : r.distance >= 350 ? "Nice run!" : "Good try!");
    put($("goScore"), fmt(r.score)); put($("goDist"), fmt(r.distance) + " m"); put($("goCrumbs"), fmt(r.crumbs)); put($("goStreak"), fmt(r.best_streak)); put($("goZone"), ZONES[r.zone - 1].replace("Potato ", ""));
    put($("goBest"), isBest && runBest > 0 ? "Old best " + fmt(runBest) : isBest ? "Your first best score" : "Best " + fmt(best));
    $("gameOverOverlay").classList.toggle("is-best", isBest); $("gameOverOverlay").classList.remove("hidden");
    A.sfx(isBest ? "best" : "over"); portrait(isBest); $("goPlayAgain").focus({ preventScroll: true });
  }
  /* Pip on the results card */
  function portrait(happy) {
    var cv = $("goPip"), c = cv.getContext("2d"), d = Math.min(2, window.devicePixelRatio || 1);
    cv.width = 150 * d; cv.height = 122 * d; c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = happy ? "#6cc3f7" : "#8f86c9"; c.beginPath(); c.roundRect(4, 26, 142, 94, 30); c.fill();
    c.fillStyle = happy ? "#8ed84f" : "#6f66ab"; c.beginPath(); c.roundRect(4, 104, 142, 16, [0, 0, 16, 16]); c.fill();
    window.PipArt.draw(c, 74, 110, { mode: happy ? "cheer" : "dizzy", t: happy ? 0.12 : 1.1, phase: 0, vy: 0, wind: happy ? 0.8 : 0.1, hat: christmas() });
  }

  /* ------------------------------------------------------------------ input
     One button, whatever it is: the newest finger or key owns the jump. */
  var held = null;
  function press(id) { held = id; if (state === "play") run.press(); }
  function lift(id) { if (held === id) { held = null; if (run) run.release(); } }
  function letGo() { held = null; if (run) run.release(); }

  stage.addEventListener("pointerdown", function (e) {
    if (e.target.closest("button, a")) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    touch = e.pointerType !== "mouse";
    if (state !== "play" && state !== "count") return;
    e.preventDefault(); A.start();
    try { stage.setPointerCapture(e.pointerId); } catch (_) {}
    press("p" + e.pointerId);
  });
  ["pointerup", "pointercancel", "lostpointercapture"].forEach(function (t) { stage.addEventListener(t, function (e) { lift("p" + e.pointerId); }); });
  /* stops the browser turning a tap into a mouse click, a scroll, a zoom or a long-press menu */
  ["touchstart", "touchmove", "touchend"].forEach(function (t) { stage.addEventListener(t, function (e) { if (!e.target.closest("button, a") && e.cancelable) e.preventDefault(); }, { passive: false }); });
  ["contextmenu", "selectstart", "dragstart", "dblclick"].forEach(function (t) { stage.addEventListener(t, function (e) { if (!e.target.closest("a")) e.preventDefault(); }); });
  ["gesturestart", "gesturechange"].forEach(function (t) { stage.addEventListener(t, function (e) { e.preventDefault(); }); });

  function jumpKey(e) { return e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW"; }
  function onControl(e) { return e.target && e.target.closest && e.target.closest("button, a, input, select, textarea, dialog"); }
  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    if (state === "play" || state === "count" || state === "dying") {
      if (jumpKey(e)) { e.preventDefault(); if (!e.repeat) { touch = false; A.start(); press(e.code); } return; }
      if (e.code === "KeyP" || e.key === "Escape") { e.preventDefault(); if (!e.repeat) pause(); return; }
      if (e.code === "ArrowDown" || e.code === "PageDown" || e.code === "PageUp") { e.preventDefault(); return; }
      if (e.code === "KeyM" && !e.repeat) mute(!A.muted());
      return;
    }
    if (e.repeat) { if (jumpKey(e) && !onControl(e)) e.preventDefault(); return; }
    pressed();
    if (e.key === "Tab") { keepIn(e); return; }
    if (state === "paused") {
      if (e.code === "KeyP" || e.key === "Escape") { e.preventDefault(); resume(); }
      else if (jumpKey(e) && !onControl(e)) { e.preventDefault(); resume(); }
      return;
    }
    if (jumpKey(e) || e.key === "Enter") {
      if (state === "pre" && (!onControl(e) || e.target.id === "preGameStart")) { e.preventDefault(); touch = false; begin(); }
      else if (state === "over" && (!onControl(e) || e.target.id === "goPlayAgain")) { e.preventDefault(); touch = false; again(); }
    }
  });
  document.addEventListener("keyup", function (e) { if (jumpKey(e)) { if (state === "play") e.preventDefault(); lift(e.code); } });
  /* Play again only on a press that follows a pause, so a player still hammering
     the jump button gets to see the results. */
  var lastPress = 0, gap = 1e9;
  function pressed() { var t = performance.now(); gap = t - lastPress; lastPress = t; }
  document.addEventListener("pointerdown", pressed, true);
  function again() {
    var t = performance.now();
    if (state === "over" && t - overAt > 600 && (gap > 500 || t - lastPress > 600)) begin();
  }
  /* Tab goes round inside the pause panel and the results */
  function keepIn(e) {
    var box = state === "paused" ? ui.pause : state === "over" ? $("gameOverOverlay") : null; if (!box) return;
    var all = Array.prototype.filter.call(box.querySelectorAll("button, a[href]"), function (b) { return b.offsetParent; }), at = all.indexOf(document.activeElement);
    if (!all.length) return;
    if (at < 0 || (e.shiftKey ? at === 0 : at === all.length - 1)) { e.preventDefault(); all[e.shiftKey ? all.length - 1 : 0].focus(); }
  }
  /* A finger acts as it lands: browsers send no click for a second finger, and the
     first one is usually holding a jump. Mouse and keyboard keep using click. */
  function button(id, fn) {
    var b = $(id), done = false;
    b.addEventListener("pointerdown", function (e) { done = e.pointerType !== "mouse"; if (done) fn(); });
    b.addEventListener("click", function (e) { this.blur(); if (done && e.detail) { done = false; return; } fn(); });
  }

  $("preGameStart").addEventListener("click", function (e) { if (e.pointerType) touch = e.pointerType !== "mouse"; begin(); });
  $("goPlayAgain").addEventListener("click", function (e) { if (e.pointerType) touch = e.pointerType !== "mouse"; again(); });
  $("gameOverOverlay").addEventListener("pointerup", function (e) { if (e.target === this) { touch = e.pointerType !== "mouse"; again(); } });
  button("pauseBtn", function () { pause(); });
  $("resumeBtn").addEventListener("click", resume);
  $("restartBtn").addEventListener("click", function () { if (state === "paused") { quit(); A.pause(false); begin(); } });
  function mute(on) {
    A.mute(on); if (!on) { A.start(); if (state === "paused") A.pause(true); else A.sfx("click"); }
    [$("muteBtn"), $("pauseMute")].forEach(function (b) { b.setAttribute("aria-pressed", on ? "true" : "false"); });
    $("muteBtn").setAttribute("aria-label", on ? "Turn sound on" : "Turn sound off"); put($("pauseMute"), on ? "Sound: off" : "Sound: on");
  }
  button("muteBtn", function () { mute(!A.muted()); });
  $("pauseMute").addEventListener("click", function () { mute(!A.muted()); });

  document.addEventListener("visibilitychange", function () { if (document.hidden) { pause("You looked away, so the run is waiting."); if (state !== "paused") A.pause(true); } else if (state !== "paused") A.pause(false); });
  window.addEventListener("blur", function () { pause("You looked away, so the run is waiting."); });
  window.addEventListener("pagehide", function () { pause(); quit(); });
  window.addEventListener("pageshow", function (e) { if (e.persisted && state === "paused" && reported) { A.pause(false); finish(); } });   // back to a run that was already counted
  document.addEventListener("focusin", function (e) { if ((state === "play" || state === "count") && !stage.contains(e.target)) pause(); });
  document.addEventListener("pointerdown", function (e) { if (state === "play" && !stage.contains(e.target)) pause(); }, true);

  /* ------------------------------------------------------------------- size */
  var boxW = 0, boxH = 0, sharp = 2, frames = 0, slow = 0;
  /* a device that could not keep up gets a slightly softer picture from its next run on */
  function judge() { if (frames > 400 && slow / frames > 0.4 && sharp > 1) sharp -= 0.5; frames = slow = 0; }
  function dpr() { return Math.min(sharp, window.devicePixelRatio || 1); }
  function fit() {
    var w = stage.clientWidth, h = stage.clientHeight; if (w < 50 || h < 50) return;
    if (w === boxW && h === boxH) { art.resize(w, h, dpr()); return; }
    var had = boxW > 0 && (w !== boxW || Math.abs(h - boxH) > 120); boxW = w; boxH = h;   // a phone's address bar may come and go
    if (had && state !== "pre" && state !== "over") pause("The screen changed size. Ready when you are.");
    art.resize(w, h, dpr());
    stage.classList.toggle("is-tall", w / h < 0.8); stage.classList.toggle("is-low", h < 460);
    if (run) art.draw(0, state === "pre" ? "idle" : state === "play" || state === "dying" ? "run" : "pause");
  }
  if (window.ResizeObserver) new ResizeObserver(fit).observe(stage); else window.addEventListener("resize", fit);

  /* ------------------------------------------------------------------- loop */
  function events() {
    var list = run.events, i, e;
    for (i = 0; i < list.length; i++) {
      e = list[i]; art.event(e);
      switch (e.type) {
        case "jump": case "double": case "near": case "shieldhit": case "splash": case "rescue": A.sfx(e.type); break;
        case "land": if (e.a > 250) A.sfx("land", Math.min(1, e.a / 1200)); break;
        case "crumb": A.sfx("crumb", run.streak); break;
        case "mult": A.sfx("mult", e.a); break;
        case "item": A.sfx("item"); break;
        case "hit": A.sfx("hit"); if (navigator.vibrate && touch && !art.calm()) { try { navigator.vibrate(60); } catch (_) {} } break;
        case "zone": A.zone(e.a); A.sfx("zone"); banner(e.a, e.b); break;
        case "over": die(); break;
      }
    }
    list.length = 0;
  }
  function frame(now) {
    requestAnimationFrame(frame);
    var dt = last ? Math.min(0.1, (now - last) / 1000) : 0; last = now;
    if (document.hidden) return;
    if (state === "play") {
      frames++; if (dt > 0.0223) slow++;
      run.advance(dt); events();
      if (state === "play") {
        if (hints) { var id = ""; for (var k = 0; k < run.hints.length; k++) if (run.x > run.hints[k].x0 && run.x < run.hints[k].x1) id = run.hints[k].id; hint(id); }
        if (!beat && runBest > 0 && run.score > runBest) { beat = true; A.sfx("best"); put($("bannerTop"), "Keep going"); put($("bannerName"), "New best!"); kick(ui.banner, "show"); }
      }
      hud(); art.draw(dt, "run");
    } else if (state === "count") { counting(dt); art.draw(0, "pause"); }
    else if (state === "dying") {
      run.advance(dt); events(); dyingT += dt; hud(); art.draw(dt, "over"); if (dyingT > (art.calm() ? 0.9 : 1.35)) finish();
    } else if (state === "pre") art.draw(dt, "idle");
    else if (state === "over") art.draw(dt, "over");
  }

  mute(A.muted());
  fit(); newRun(); fit(); hud();
  requestAnimationFrame(frame);
  if (document.readyState === "complete") fetchBest(); else window.addEventListener("load", fetchBest);

  /* for the browser tests: this is the live run, so the server checks every score itself */
  window.PipDash = { state: function () { return state; }, run: function () { return run; }, art: art };
})();

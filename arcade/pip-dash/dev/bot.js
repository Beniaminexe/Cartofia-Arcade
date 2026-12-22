/* A player that thinks ahead by running the real simulation forward.
   Used by the tests to prove that every piece of course can be cleared. */
"use strict";
var E = require("../engine.js");
var DT = E.K.DT;

var HOLDS = [6, 12, 20, 60];             // ticks the button stays down
var SECOND = [0, 14, 24, 36, 48, 62];    // ticks after take-off for the second press (0 = none)
var LOOK = 170;                          // ticks of clear running that count as "safe"

/* anything ahead that could hurt within n ticks? (cheap pre-check) */
function dangerNear(s, n) {
  var far = s.x + s.v * n * DT + 240, i;
  for (i = 0; i < s.haz.length; i++) { var h = s.haz[i]; if (!h.passed && h.x + h.w > s.x - 60 && h.x < far + 200) return true; }
  for (i = 0; i < s.gaps.length; i++) { var g = s.gaps[i]; if (g.x + g.w > s.x - 20 && g.x < far) return true; }
  return !s.grounded || s.floor > 0;
}
/* keep crumbs out of the forward search unless we care about them */
function fork(s, keepBits) {
  var b = s.bits, t;
  if (!keepBits) s.bits = [];
  t = s.fork();
  if (!keepBits) s.bits = b;
  return t;
}
function bad(s, h0) { return s.over || s.hits > h0 || s.mode !== "run" || s.shield < 0; }

/* do nothing for n ticks; returns the tick of the first trouble, or -1 */
function coast(s, n) {
  var h0 = s.hits, sh = s.shield > 0;
  for (var i = 0; i < n; i++) { s.step(); if (bad(s, h0) || (sh && s.inv > 0)) return i; }
  return -1;
}
/* wait d ticks, press for `hold`, maybe press again, run on until back on something */
function jumpPlan(s, d, hold, second) {
  var h0 = s.hits, i, air = 0;
  for (i = 0; i < d; i++) { s.step(); if (bad(s, h0)) return false; }
  if (!s.grounded && !(s.coyote > 0) && s.air < 1) return false;
  var aerial = !s.grounded && !(s.coyote > 0);
  if (aerial && second) return false;
  s.press();
  for (i = 0; i < 260; i++) {
    if (i === hold) s.release();
    if (second && i === second) s.press();
    if (second && i === second + 60) s.release();
    s.step();
    if (bad(s, h0)) return false;
    if (s.grounded && i > 4) { s.release(); return true; }
    air++;
  }
  return false;
}

/* first plan that survives; depth = how many more jumps we look past it */
function search(s, depth) {
  var t = fork(s), hurt = coast(t, LOOK);
  if (hurt < 0) return { wait: true };
  if (depth <= 0) return hurt > 40 ? { wait: true } : null;      // alive with time to spare: good enough
  var step = 5, last = Math.max(0, hurt), order = [], d;
  /* the most comfortable take-off is usually a little before the last moment */
  for (d = Math.max(0, last - 14); d >= 0; d -= step) order.push(d);
  for (d = last - 9; d <= last + 8; d += 3) if (d >= 0) order.push(d);
  for (var i = 0; i < order.length; i++) {
    for (var j = 0; j < HOLDS.length; j++) {
      for (var k = 0; k < SECOND.length; k++) {
        if (SECOND[k] && HOLDS[j] !== 12 && HOLDS[j] !== 60) continue;
        if (SECOND[k] && SECOND[k] < HOLDS[j] && HOLDS[j] === 12) continue;
        var q = fork(s);
        if (!jumpPlan(q, order[i], HOLDS[j], SECOND[k])) continue;
        var ahead = search(q, depth - 1);
        if (ahead) return { d: order[i], hold: HOLDS[j], second: SECOND[k] };
      }
    }
  }
  return null;
}

/* The widest timing window: which jump, pressed when, forgives the most?
   Returns the middle of that window and its length in ticks. */
var KINDS = [[10, 0], [22, 0], [60, 0], [60, 40], [60, 54]];
function window_(s, hurt) {
  var best = null, n = 0, k, d;
  for (k = 0; k < KINDS.length; k++) {
    var from = -1;
    for (d = Math.max(0, hurt - 96); d <= hurt + 12; d += 3) {
      var q = fork(s), ok = jumpPlan(q, d, KINDS[k][0], KINDS[k][1]) && coast(q, 40) < 0;
      if (ok && from < 0) from = d;
      if ((!ok || d + 3 > hurt + 12) && from >= 0) {
        var len = d - from + (ok ? 3 : 0);
        /* prefer the simplest jump unless a bigger one is clearly safer */
        if (len > n * (k > 2 ? 1.5 : 1.1)) { n = len; best = { d: Math.round(from + len / 2), hold: KINDS[k][0], second: KINDS[k][1], len: len }; }
        from = -1;
      }
    }
  }
  return best;
}

/* Plays a run. opts: maxTime, greedy (chase crumbs), noise {press, slip, sight} for a human-like player */
function Bot(run, opts) {
  this.run = run; this.opts = opts || {}; this.plan = null; this.at = 0; this.stuck = 0;
  this.rs = (run.seed * 7919) >>> 0 || 5;
}
Bot.prototype.rnd = function () { this.rs = (Math.imul(this.rs, 1664525) + 1013904223) >>> 0; return this.rs / 4294967296; };
Bot.prototype.gauss = function () { return (this.rnd() + this.rnd() + this.rnd() + this.rnd() - 2) * 1.73; };
Bot.prototype.greedy = function () {
  /* best crumb haul among plans that stay safe */
  var s = this.run, best = null, bestN = -1, i, j, k;
  var base = fork(s, true), c0 = s.crumbs, r = coast(base, 110);
  if (r < 0) { bestN = base.crumbs - c0; best = { wait: true, d: 0 }; }
  var delays = [0, 8, 18], holds = [8, 24, 60], seconds = [0, 30, 48];
  for (i = 0; i < delays.length; i++) for (j = 0; j < holds.length; j++) for (k = 0; k < seconds.length; k++) {
    if (seconds[k] && holds[j] !== 24) continue;
    var q = fork(s, true), t0 = q.tick;
    if (!jumpPlan(q, delays[i], holds[j], seconds[k])) continue;
    var left = 110 - (q.tick - t0), after = fork(q, true);
    if (left > 0 && coast(after, left) >= 0) after = q;
    var n = after.crumbs - c0;
    if (n > bestN + 0.5 && search(q, 2)) { bestN = n; best = { d: delays[i], hold: holds[j], second: seconds[k] }; }
  }
  return best;
};
Bot.prototype.tick = function () {
  var s = this.run, p = this.plan, o = this.opts, n = o.noise;
  if (p) {
    this.at++;
    if (this.at === p.d + 1) s.press();
    if (this.at === p.d + 1 + p.hold) s.release();
    if (p.second && this.at === p.d + 1 + p.second) s.press();
    if (p.second && this.at === p.d + 1 + p.second + 60) s.release();
    if (this.at > p.d + 4 && s.grounded) { s.release(); this.plan = null; }
    if (this.at > 400 || s.mode !== "run") this.plan = null;
    return;
  }
  if (s.mode !== "run" || s.over || !s.grounded && !(s.coyote > 0)) return;
  if (s.tick % 4) return;
  if (o.greedy) {
    var g = this.greedy();
    if (g) { if (!g.wait) { this.plan = g; this.at = 0; this.tick(); } return; }
  }
  if (s.tick < (this.next || 0)) return;
  if (!dangerNear(s, LOOK)) { this.next = s.tick + 16; return; }
  /* no need to plan while the first trouble is still far off */
  var t = fork(s), first = coast(t, LOOK);
  if (first < 0 || first > 84) { this.next = s.tick + (first < 0 ? 24 : Math.min(24, first - 80)); return; }
  var r = n ? window_(s, first) : search(s, 4);
  if (!r) { this.stuck++; if (n) this.next = s.tick + 12; return; }
  if (r.wait) return;
  if (n) {
    if (this.rnd() < n.slip) { this.plan = { d: r.d + 40, hold: 12, second: 0 }; this.at = 0; return; }
    r = { d: Math.max(0, Math.round(r.d + this.gauss() * n.press / DT)),
          hold: Math.max(3, Math.round(r.hold + this.gauss() * n.press / DT)),
          second: r.second ? Math.max(4, Math.round(r.second + this.gauss() * n.press / DT)) : 0 };
    if (r.second && r.second <= r.hold) r.hold = Math.max(2, r.second - 3);
  }
  this.plan = r; this.at = 0;
  this.tick();
};

/* play until game over or maxTime; onTick(run) is called every step */
function play(run, opts) {
  var bot = new Bot(run, opts), max = (opts && opts.maxTime) || 600;
  while (!run.over && run.time < max) { bot.tick(); run.step(); if (opts && opts.onTick) opts.onTick(run); run.events.length = 0; }
  return bot;
}

module.exports = { window: window_, search: search, coast: coast, jumpPlan: jumpPlan, fork: fork, Bot: Bot, play: play, HOLDS: HOLDS, SECOND: SECOND };

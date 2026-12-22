/* Engine tests, no browser:  node arcade/pip-dash/dev/engine.test.js            rules + every pattern (about a minute)
                              node arcade/pip-dash/dev/engine.test.js bot 1 26   ten-minute bot runs for seeds 1..26
                              node arcade/pip-dash/dev/engine.test.js ceiling 200    the most points any run could ever score   */
"use strict";
var assert = require("assert");
var E = require("../engine.js"), B = require("./bot.js"), K = E.K, DT = K.DT;
var passed = 0;
function test(name, f) { f(); passed++; console.log("  ok  " + name); }
function flat(f) { return new E.Run({ seed: 7, course: f || function () {} }); }
function steps(r, n) { for (var i = 0; i < n; i++) r.step(); }
function peak(r, plan, n) { var m = 0; for (var i = 0; i < (n || 200); i++) { if (plan[i] === 1) r.press(); if (plan[i] === 0) r.release(); r.step(); m = Math.max(m, r.y); } return m; }
function state(r) { return [r.tick, r.x, r.y, r.vy, r.hearts, r.streak, r.best, r.crumbs, r.bonus, r.score, r.haz.length, r.bits.length, r.nextX, r.rs].join("|"); }

function rules() {
  test("same seed and same input give the same run", function () {
    function go(seed) { var r = new E.Run({ seed: seed }), i; for (i = 0; i < 6000; i++) { if (i % 97 === 0) r.press(); if (i % 97 === 30) r.release(); r.step(); r.events.length = 0; } return state(r); }
    assert.strictEqual(go(11), go(11)); assert.notStrictEqual(go(11), go(12));
  });
  test("identical at 30, 60, 120, 144 and 240 Hz", function () {
    var want = null;
    [30, 60, 120, 144, 240].forEach(function (hz) {
      var r = new E.Run({ seed: 5 }), perSixth = hz / 6, f, k;
      for (k = 0; k < 6 * 40; k++) {                    // input lands on sixths of a second, which every rate shares
        if (k % 5 === 1) r.press(); if (k % 5 === 2) r.release();
        for (f = 0; f < perSixth; f++) { r.advance(1 / hz); r.events.length = 0; }
      }
      var s = state(r); if (want === null) want = s; assert.strictEqual(s, want, hz + " Hz differs");
    });
  });
  test("hold jumps higher than tap, and the tap is a real hop", function () {
    var tap = peak(flat(), { 5: 1, 6: 0 }), mid = peak(flat(), { 5: 1, 25: 0 }), full = peak(flat(), { 5: 1 });
    assert(tap > 60 && tap < 95, "tap " + tap); assert(mid > tap + 25 && full > mid + 15, [tap, mid, full].join());
    assert(full > 140 && full < 160);
  });
  test("releasing makes Pip come down sooner", function () {
    function air(rel) { var r = flat(); r.press(); for (var i = 1; i < 300; i++) { if (i === rel) r.release(); r.step(); if (r.grounded && i > 3) return i; } }
    assert(air(10) < air(200) - 25);
  });
  test("exactly one double jump", function () {
    var r = flat(); r.press(); steps(r, 40); assert.strictEqual(r.jumps, 1);
    r.press(); steps(r, 20); assert.strictEqual(r.jumps, 2);
    r.press(); steps(r, 15); r.press(); steps(r, 15); assert.strictEqual(r.jumps, 2);
    while (!r.grounded) r.step(); steps(r, 30); r.press(); steps(r, 2); assert.strictEqual(r.jumps, 3);
  });
  test("a press just before landing is remembered (100 ms), an old one is not", function () {
    function go(before) {
      var r = flat(), i; r.press(); steps(r, 30); r.press(); steps(r, 3); r.release();          // both jumps spent
      var probe = r.fork(), left = 0; while (!probe.grounded) { probe.step(); left++; }
      for (i = 0; i < left - before; i++) r.step(); r.press(); r.release(); steps(r, before + 4); return r.jumps;
    }
    assert.strictEqual(go(10), 3); assert.strictEqual(go(16), 2);
  });
  test("coyote time: 80 ms after the edge is still a ground jump, later it is the air jump", function () {
    function go(late) { var r = flat(function (r) { r.addGap(300, 400); }); while (r.grounded) r.step(); steps(r, late); r.press(); r.step(); return r.air; }
    assert.strictEqual(go(8), 1); assert.strictEqual(go(12), 0);
  });
  test("hit: one heart, streak and multiplier reset, 1.5 s of safety", function () {
    var r = flat(function (r) { r.addHaz("bucket", 300); r.addHaz("bucket", 420); r.addHaz("bucket", 1300); });
    r.streak = 30; r.mult = 3; while (!r.hits) r.step();
    assert.strictEqual(r.hearts, 2); assert.strictEqual(r.streak, 0); assert.strictEqual(r.mult, 1); assert(Math.abs(r.inv - 1.5) < 0.02);
    while (r.x < 700) r.step(); assert.strictEqual(r.hearts, 2, "second bucket must not hurt while blinking");
    while (r.x < 1400) r.step(); assert.strictEqual(r.hearts, 1);
  });
  test("three hits end the run; score and time then stand still", function () {
    var r = flat(function (r) { for (var i = 1; i < 9; i++) r.addHaz("bucket", i * 900); });
    while (!r.over) r.step(); var s = r.score, t = r.time, d = r.metres; assert.strictEqual(r.hits, 3); assert.strictEqual(r.hearts, 0);
    steps(r, 400); assert.strictEqual(r.score, s); assert.strictEqual(r.time, t); assert.strictEqual(r.metres, d);
  });
  test("falling in a ditch costs a heart and puts Pip back on safe ground", function () {
    var r = flat(function (r) { r.addGap(300, 160); r.addGap(560, 160); });
    while (r.mode === "run") r.step(); assert.strictEqual(r.hearts, 2);
    while (r.mode !== "run" || !r.grounded) r.step();
    assert(r.x > 720, "second ditch skipped too"); assert(r.solid(r.x)); steps(r, 60); assert.strictEqual(r.hearts, 2); assert(r.inv > 0);
  });
  test("shield takes one hit instead of a heart; magnet pulls crumbs in; heart refills to three", function () {
    var r = flat(function (r) { r.addItem("shield", 100, 30); r.addHaz("bucket", 400); r.addItem("magnet", 1200, 30); r.addCrumb(1500, 200); r.addItem("heart", 1900, 30); });
    while (r.x < 700) r.step(); assert.strictEqual(r.hearts, 3); assert.strictEqual(r.shield, 0); assert.strictEqual(r.hits, 0);
    while (r.x < 1800) r.step(); assert.strictEqual(r.crumbs, 1); r.hearts = 2; while (r.x < 2000) r.step(); assert.strictEqual(r.hearts, 3);
  });
  test("multiplier steps at 10, 25, 45, 70", function () {
    assert.deepStrictEqual([0, 9, 10, 24, 25, 44, 45, 69, 70, 500].map(E.multFor), [1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
  });
  test("score = metres + 10 x multiplier for every crumb", function () {
    var r = flat(function (r) { for (var i = 0; i < 80; i++) r.addCrumb(200 + i * 50, 30); }), want = 0;
    for (var i = 1; i <= 80; i++) want += 10 * E.multFor(i);
    while (r.x < 4400) r.step();
    assert.strictEqual(r.crumbs, 80); assert.strictEqual(r.best, 80); assert.strictEqual(r.bonus, want); assert.strictEqual(r.score, Math.floor(r.x / 40) + want);
    var s = r.score; assert(Number.isInteger(s));
  });
  test("a close shave adds to the streak, running under a crow does not", function () {
    var close = 0, wide = 0;
    for (var d = 36; d <= 210; d += 2) {
      var r = flat(function (r) { r.addHaz("bucket", 400); }); while (r.x < 400 - d) r.step(); r.press();
      while (r.x < 600) r.step(); assert.strictEqual(r.streak, r.near); if (!r.hits) { if (r.near) close++; else wide++; }
    }
    assert(close > 3 && wide > 3, close + " close, " + wide + " wide");
    var q = flat(function (r) { r.addHaz("crow", 400); }); while (q.x < 700) q.step(); assert.strictEqual(q.hits, 0); assert.strictEqual(q.streak, 0);
  });
  test("zones start at 0 / 350 / 750 / 1200 m, then loop for ever", function () {
    var z = [0, 349, 350, 749, 750, 1200, 1699, 1700, 2100, 3499, 3500, 5300].map(function (m) { var o = E.zoneAt(m); return o.zone + ":" + o.lap; });
    assert.deepStrictEqual(z, ["0:0", "0:0", "1:0", "1:0", "2:0", "3:0", "3:0", "0:1", "1:1", "3:1", "0:2", "0:3"]);
  });
  test("speed rises smoothly from 10 to at most 17.25 m/s", function () {
    var last = 0; for (var m = 0; m < 30000; m += 10) { var v = E.speedAt(m); assert(v >= last && v <= 690 && v - (last || v) < 4); last = v; } assert.strictEqual(E.speedAt(0), 400);
  });
  test("the first 15 seconds of the very first run are gentle", function () {
    var r = new E.Run({ seed: 1, intro: true }), end = 15 * K.V0;
    assert.strictEqual(r.hints.length, 3);
    assert(r.haz.filter(function (h) { return h.x < end; }).length === 2 && r.gaps.filter(function (g) { return g.x < end; }).length === 1);
    for (var s = 1; s <= 60; s++) { r = new E.Run({ seed: s }); assert(r.haz.every(function (h) { return h.x > 2.7 * K.V0; })); }
  });
}

/* every authored pattern, in every zone, with several random choices, from the
   slowest speed it can appear at up to the speed cap */
function patterns() {
  var tried = 0, tight = [];
  E.PATTERNS.forEach(function (p) {
    var vMin = K.V0 + (K.V1 - K.V0) * p.from, worst = 1e9, where = "";
    for (var z = 0; z < 4; z++) for (var q = 0; q <= 4; q++) for (var k = 0; k < 6; k++) {
      var v = vMin + (K.V1 - vMin) * q / 4, m = v >= K.V1 - 0.01 ? 60000 : -K.VD * Math.log(1 - (v - K.V0) / (K.V1 - K.V0)), n = 0;
      var r = flat(); r.x = r.px = m * K.M; r.v = E.speedAt(m); E.zoneAt(m, r.z); r.z.to = 1e9; r.time = k * 0.37;      // time sets the swing of lanterns
      var b = new E.Builder(r.v, z, function () { return (k * 0.37 + (n++) * 0.61) % 1; });
      p.b(b); r.lay(b, r.x + r.v * 1.2);
      var from = r.time, h = r.fork(), n2 = 0;
      while (h.time < from + 1.2 + b.end / r.v + 0.3 && n2++ < 12) {          // press in the middle of the widest window, every time
        var first = B.coast(h.fork(), 170); if (first < 0) { h.step(); n2--; continue; }
        if (first > 100) { B.coast(h, first - 96); continue; }
        var w = B.window(h, first); if (!w) { worst = 0; where = E.ZONES[z] + " " + Math.round(v) + " no window"; break; }
        if (w.len * DT < worst) { worst = w.len * DT; where = E.ZONES[z] + " " + Math.round(v) + " " + b.haz.map(function (h) { return h.type; }).join("+"); }
        B.jumpPlan(h, w.d, w.hold, w.second);
      }
      if (h.hits) { worst = 0; where += " hit " + E.ZONES[z] + " " + Math.round(v) + " " + b.haz.map(function (h) { return h.type; }).join("+") + " " + h.events.length; }
      B.play(r, { maxTime: from + 1.2 + b.end / r.v + 1.4 });
      assert.strictEqual(r.hits, 0, "cannot clear " + p.id + " in " + E.ZONES[z] + " at " + v); tried++;
    }
    if (worst < 1e9) tight.push([worst, p.id, where]);
  });
  tight.sort(function (a, b) { return a[0] - b[0]; });
  console.log("  ok  all " + E.PATTERNS.length + " patterns cleared in " + tried + " cases (4 zones, minimum to maximum speed)"); passed++;
  console.log("      tightest presses: " + tight.slice(0, 6).map(function (t) { return t[1] + " " + Math.round(t[0] * 1000) + " ms (" + t[2] + ")"; }).join("; "));
  assert(tight[0][0] >= 0.09, "every press must have a window of at least 90 ms");
}

/* reaction time: how long before contact a danger enters the narrowest view */
function reaction() {
  var view = 600 - 90, worst = 1e9;
  for (var s = 1; s <= 200; s++) {
    var r = new E.Run({ seed: s }); r.x = 60000 * 40; r.haz = []; r.gaps = []; r.bits = []; r.items = []; r.nextX = r.x + 900; E.zoneAt(60000, r.z); r.fill();
    r.haz.forEach(function (h) { worst = Math.min(worst, view / (K.V1 * (1 + h.r))); });
  }
  assert(worst > 0.62); passed++;
  console.log("  ok  at top speed on a portrait phone a danger is visible for at least " + worst.toFixed(2) + " s");
}

function botRuns(a, b) {
  var bucket = { 15: 0, 30: 0, 60: 0, 120: 0, 300: 0, 600: 0 }, peak10 = 0, hits = 0, best = 0, dist = 0, minT = 1e9;
  for (var seed = a; seed <= b; seed++) {
    var r = new E.Run({ seed: seed, intro: seed % 10 === 0 }), marks = Object.keys(bucket).map(Number), last = [];
    B.play(r, { maxTime: 600, onTick: function (r) {
      if (r.tick % 120) return;
      last.push(r.score); if (last.length > 10) { peak10 = Math.max(peak10, (r.score - last[last.length - 11]) / 10); }
      if (marks.length && r.time >= marks[0] - 1e-6) { var m = marks.shift(); bucket[m] = Math.max(bucket[m], r.score / m); }
    } });
    hits += r.hits; best = Math.max(best, r.score); dist = Math.max(dist, r.metres); minT = Math.min(minT, r.time);
    if (r.time >= 599.9) bucket[600] = Math.max(bucket[600], r.score / r.time);
    console.log("  seed " + seed + ": " + Math.round(r.time) + " s, " + r.metres + " m, score " + r.score + ", hits " + r.hits + ", best streak " + r.best);
  }
  console.log(JSON.stringify({ seeds: b - a + 1, hits: hits, shortest: minT, best: best, distance: dist, perSecondByLength: bucket, best10s: peak10 }));
  assert.strictEqual(hits, 0); assert(minT >= 599.9);
}

/* The most the course can ever pay: an untouchable Pip who gets every single crumb
   (even out of reach) and a streak point for every hazard. No real run can beat it. */
function ceiling(seeds) {
  var marks = [5, 10, 15, 30, 60, 120, 300, 600], top = {}, far = {}, peak10 = 0, best = 0; marks.forEach(function (m) { top[m] = 0; });
  for (var s = 1; s <= seeds; s++) {
    var r = new E.Run({ seed: s, intro: s % 9 === 0 }), q = marks.slice(), last = [];
    while (r.time < 600) {
      r.inv = 1; r.gaps.length = 0;
      r.haz.forEach(function (h) { if (!h.passed && h.x < r.x) { h.passed = true; r.addStreak(); } });
      for (var i = 0; i < r.bits.length; i++) { var c = r.bits[i]; if (c.x < r.x + 34) c.y = r.y + 30; else if (c.x > r.x + 400) break; }
      r.step(); r.events.length = 0;
      if (q.length && r.time >= q[0] - 1e-6) { var m = q.shift(); top[m] = Math.max(top[m], Math.round(r.score / m * 10) / 10); far[m] = Math.max(far[m] || 0, Math.round(r.metres / m * 10) / 10); }
      if (r.tick % 120 === 0) { last.push(r.score); if (last.length > 10) peak10 = Math.max(peak10, (r.score - last[last.length - 11]) / 10); }
    }
    best = Math.max(best, r.score);
  }
  console.log("ceiling, " + seeds + " seeds: " + JSON.stringify({ perSecondByLength: top, metresPerSecond: far, best10s: peak10, scoreAt600s: best }));
}

if (process.argv[2] === "ceiling") ceiling(Number(process.argv[3]) || 200);
else if (process.argv[2] === "bot") botRuns(Number(process.argv[3]) || 1, Number(process.argv[4]) || 52);
else { rules(); patterns(); reaction(); console.log(passed + " tests passed"); }

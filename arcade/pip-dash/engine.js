/*
  Pip Dash — simulation (no DOM). Runs in the browser (window.PipDashEngine)
  and in Node (module.exports) so the tests can play it.

  Units: 1 metre = 40 world units. x grows to the right, y is the height of
  Pip's feet above the ground (up is positive). Time is in seconds.
  The simulation always moves in fixed steps of 1/120 s, so it behaves the
  same on a 60, 120 or 144 Hz screen.

  const run = new PipDashEngine.Run({ seed, intro });
  run.press(); run.release();      input (applied on the next step)
  run.advance(dt);                 real time in, fixed steps out
  run.events                       things that happened (drain every frame)
*/
(function (root) {
  "use strict";

  var DT = 1 / 120;
  var M = 40;                    // units per metre

  var K = {
    DT: DT, M: M,
    V0: 400, V1: 690, VD: 800,   // start speed, speed cap, ramp length (m); arcade_stats.py checks results against these
    JUMP: 760, JUMP2: 690,       // take-off speeds
    G_RISE: 1900,                // rising, button held
    G_CUT: 6000,                 // rising, button released: quick stop
    G_FALL: 2900,                // falling
    MIN_HOLD: 0.05,              // even the shortest tap gives a real hop
    BUFFER: 0.10, COYOTE: 0.08,
    LAND_SOON: 0.045,            // a press this close to landing waits for the ground
    PIP_X: 17, PIP_LO: 4, PIP_HI: 56,   // hit box: half width, bottom, top
    FOOT: 9,                     // half width of the feet on the ground
    HEARTS: 3,
    INVULN: 1.5,
    MAGNET_T: 8, SHIELD_T: 15,
    MAGNET_R: 240,
    CRUMB_R: 34,
    NEAR: 16,                    // clearance that counts as a near miss
    AHEAD: 2100                  // how far in front the course is laid out
  };

  var MULT_AT = [0, 10, 25, 45, 70];         // streak needed for x1..x5
  var ZONE_LEN = [350, 400, 450, 500];       // first lap, metres
  var LAP_LEN = [400, 450, 450, 500];        // every later lap
  var FIRST_LAP = 1700, LAP = 1800;
  var ZONES = ["field", "barn", "farmhouse", "kitchen"];

  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function ramp(m) { return 1 - Math.exp(-Math.max(0, m) / K.VD); }
  /* how hard the course is, 0..1; it grows more slowly than the speed */
  function tough(m) { return 1 - Math.exp(-Math.max(0, m) / 1300); }
  function speedAt(m) { return K.V0 + (K.V1 - K.V0) * ramp(m); }

  /* zone index, lap and the metres where it starts and ends */
  function zoneAt(m, out) {
    out = out || {};
    var lap = 0, base = 0, len = ZONE_LEN;
    if (m >= FIRST_LAP) {
      lap = 1 + Math.floor((m - FIRST_LAP) / LAP);
      base = FIRST_LAP + (lap - 1) * LAP;
      len = LAP_LEN;
    }
    var i = 0;
    while (i < 3 && m >= base + len[i]) { base += len[i]; i++; }
    out.zone = i; out.lap = lap; out.from = base; out.to = base + len[i];
    return out;
  }

  function multFor(streak) {
    for (var i = MULT_AT.length - 1; i > 0; i--) if (streak >= MULT_AT[i]) return i + 1;
    return 1;
  }

  /* ------------------------------------------------------------------ hazards
     w/h: hit box (kept a little inside the drawing). r: how fast it comes
     towards Pip, as a share of Pip's own speed. y: bottom of the hit box. */
  var HAZ = {
    rake:     { w: 54, h: 28 },
    mole:     { w: 50, h: 46 },
    thistle:  { w: 34, h: 86 },
    crow:     { w: 46, h: 26, y: 78, fly: 1, u: 130 },
    crowlow:  { w: 46, h: 26, y: 20, fly: 1, u: 130 },
    bucket:   { w: 36, h: 42 },
    bale:     { w: 78, h: 52 },
    bales:    { w: 64, h: 92 },
    chicken:  { w: 38, h: 42, u: 100 },
    lantern:  { w: 36, h: 44, y: 80, swing: 1, len: 230, amp: 0.34 },
    cat:      { w: 104, h: 36 },
    books:    { w: 52, h: 48 },
    bookpile: { w: 50, h: 90 },
    yarn:     { w: 42, h: 46, u: 150 },
    broom:    { w: 142, h: 22, topple: 1 },
    wasp:     { w: 34, h: 28, y: 80, fly: 1, u: 110 },
    forks:    { w: 74, h: 72 },
    peeler:   { w: 28, h: 58, y: 78, swing: 1, len: 220, amp: 0.36 },
    pin:      { w: 66, h: 34, u: 130 },
    pan:      { w: 84, h: 32, steam: 1 },
    toaster:  { w: 58, h: 52 },
    milk:     { w: 128, h: 32 }
  };

  /* which drawing plays which part in each zone */
  var ROLE = [
    { low: ["rake", "mole"], slim: ["rake", "mole"], wide: ["mole", "rake"], tall: ["thistle"], over: ["crow"], roll: ["crowlow"] },
    { low: ["bucket", "bale"], slim: ["bucket"], wide: ["bale"], tall: ["bales"], over: ["lantern"], roll: ["chicken"] },
    { low: ["books", "cat"], slim: ["books"], wide: ["cat", "broom"], tall: ["bookpile"], over: ["wasp"], roll: ["yarn"] },
    { low: ["toaster", "pin"], slim: ["toaster"], wide: ["milk"], tall: ["forks", "pan"], over: ["peeler"], roll: ["pin"] }
  ];

  /* ------------------------------------------------------------ jump curves
     Heights of a jump over time, from the same rules the run uses. Crumb arcs
     follow them, so the crumbs draw the jump that works. */
  function curve(hold, second) {
    var ys = [], y = 0, vy = K.JUMP, t = 0, used = false, t2 = -1;
    for (var i = 0; i < 400; i++) {
      ys.push(y);
      var held = t2 >= 0 ? true : t < hold;
      var g = vy > 0 ? (held ? K.G_RISE : K.G_CUT) : K.G_FALL;
      vy -= g * DT; y += vy * DT; t += DT;
      if (second && !used && vy <= 60) { used = true; vy = K.JUMP2; t2 = t; }
      if (y <= 0) break;
    }
    return ys;
  }
  var CURVE = { tap: curve(0.08), mid: curve(0.2), full: curve(9), dbl: curve(9, true) };

  /* ----------------------------------------------------------------- patterns
     Authored pieces of course. b(p) lays things out from x = 0; p.v is the
     speed there, p.s(t) turns seconds into units, so spacing keeps the same
     feel (and the same reaction time) at any speed. from: difficulty 0..1
     where the pattern may first appear; w: how often it is picked. */
  var PATTERNS = [
    { id: "low", from: 0, w: 3, b: function (p) {
      p.hz("low", 0); p.arc("tap", 0); } },
    { id: "roll", from: 0, w: 2, b: function (p) {
      p.hz("roll", 0); p.arc("mid", 0); } },
    { id: "ditch", from: 0, w: 3, b: function (p) {
      var w = p.s(0.30) + 20; p.gap(0, w); p.arc("mid", w / 2); } },
    { id: "duck", from: 0, w: 2, b: function (p) {
      p.hz("over", 0); p.line(-p.s(0.32), 5, 24, p.s(0.16)); } },
    { id: "low-low", from: 0, w: 2, b: function (p) {
      var d = p.s(1.05); p.hz("low", 0); p.hz("low", d); p.arc("tap", 0); p.arc("tap", d); } },
    { id: "wide", from: 0.04, w: 2, b: function (p) {
      p.hz("wide", 0); p.arc("mid", 0); } },
    { id: "tall", from: 0.10, w: 3, b: function (p) {
      p.hz("tall", 0); p.arc("full", 0); } },
    { id: "step", from: 0.08, w: 2, b: function (p) {
      var w = p.s(0.75); p.plat(0, w, 86); p.line(p.s(0.12), 5, 86 + 26, p.s(0.13)); p.hz("low", p.s(0.40)); } },
    { id: "low-duck", from: 0.12, w: 2, b: function (p) {
      p.hz("low", 0); p.arc("tap", 0); p.hz("over", p.s(0.85)); p.line(p.s(0.62), 4, 24, p.s(0.14)); } },
    { id: "duck-low", from: 0.12, w: 2, b: function (p) {
      p.hz("over", 0); p.line(-p.s(0.2), 3, 24, p.s(0.16)); p.hz("low", p.s(0.72)); p.arc("tap", p.s(0.72)); } },
    { id: "stream", from: 0.16, w: 2, b: function (p) {
      var w = p.s(0.48) + 14; p.gap(0, w); p.arc("full", w / 2); } },
    { id: "pair", from: 0.18, w: 2, b: function (p) {
      var d = p.s(0.20) + 16; p.hz("low", 0); p.hz("low", d); p.arc("full", d / 2); } },
    { id: "island", from: 0.14, w: 2, b: function (p) {
      var g = p.s(0.42), i = p.s(0.55);
      p.gap(0, g + i + g); p.plat(g, i, 40);
      p.arc("mid", g / 2, 20); p.line(g + i * 0.3, 3, 66, i * 0.2); p.arc("mid", g + i + g / 2, 20); } },
    { id: "river", from: 0.24, w: 2, b: function (p) {
      var w = p.s(0.80); p.gap(0, w); p.arc("dbl", w / 2); } },
    { id: "hop-under", from: 0.24, w: 2, b: function (p) {
      p.hz("slim", 0); p.hz("over", 0, { hi: 1 }); p.arc("tap", 0); } },
    { id: "roll-ditch", from: 0.26, w: 2, b: function (p) {
      p.hz("roll", 0); p.arc("mid", 0); var x = p.s(0.80), w = p.s(0.32) + 16; p.gap(x, w); p.arc("mid", x + w / 2); } },
    { id: "tall-low", from: 0.30, w: 2, b: function (p) {
      p.hz("tall", 0); p.arc("full", 0); p.hz("low", p.s(1.0)); p.arc("tap", p.s(1.0)); } },
    { id: "stairs", from: 0.22, w: 2, b: function (p) {
      var a = p.s(0.50), g = p.s(0.20);
      p.plat(0, a, 70); p.plat(a + g, a, 140);
      p.hz("low", a * 0.55); p.hz("low", a + g + a * 0.5);
      p.line(a * 0.25, 3, 96, a * 0.25); p.line(a + g + a * 0.15, 4, 166, a * 0.24); } },
    { id: "tall-duck", from: 0.40, w: 2, b: function (p) {
      p.hz("tall", 0); p.arc("full", 0); p.hz("over", p.s(0.92)); p.line(p.s(0.74), 4, 24, p.s(0.14)); } },
    { id: "beat", from: 0.42, w: 2, b: function (p) {
      var d = p.s(0.74) + 44; for (var i = 0; i < 3; i++) { p.hz("low", d * i); p.arc("tap", d * i); } } },
    { id: "ditches", from: 0.40, w: 2, b: function (p) {
      var w = p.s(0.32) + 12, i = p.s(0.55); p.gap(0, w); p.arc("mid", w / 2);
      p.gap(w + i, w); p.arc("mid", w + i + w / 2); } },
    { id: "roll-roll", from: 0.44, w: 2, b: function (p) {
      p.hz("roll", 0); p.arc("mid", 0); p.hz("roll", p.s(0.82)); p.arc("mid", p.s(0.82)); } },
    { id: "bridge", from: 0.46, w: 2, b: function (p) {
      var g = p.s(0.32), w = p.s(1.16);
      p.gap(0, g * 2 + w); p.plat(g, w, 58); p.hz("slim", g + w * 0.56, { on: 58 });
      p.arc("mid", g / 2 - p.s(0.03), 24); p.arc("tap", g + w * 0.56, 58); } },
    { id: "low-under-low", from: 0.50, w: 2, b: function (p) {
      p.hz("low", 0); p.arc("tap", 0); p.hz("slim", p.s(0.92)); p.hz("over", p.s(0.92), { hi: 1 }); p.arc("tap", p.s(0.92)); } },
    { id: "river-low", from: 0.54, w: 2, b: function (p) {
      var w = p.s(0.72); p.gap(0, w); p.arc("dbl", w / 2); p.hz("low", w + p.s(0.72)); p.arc("tap", w + p.s(0.72)); } },
    { id: "duck-duck-tall", from: 0.56, w: 2, b: function (p) {
      p.hz("over", 0); p.hz("over", p.s(0.42)); p.line(-p.s(0.1), 5, 24, p.s(0.15));
      p.hz("tall", p.s(1.22)); p.arc("full", p.s(1.22)); } },
    { id: "wall", from: 0.60, w: 2, b: function (p) {
      p.hz("tall", 0); p.hz("tall", p.s(0.24) + 10); p.arc("dbl", (p.s(0.24) + 10) / 2); } }
  ];
  var BY_ID = {};
  PATTERNS.forEach(function (p) { BY_ID[p.id] = p; });

  /* builds one pattern into plain lists; .end is where its last danger ends */
  function Builder(v, zone, rnd) {
    this.v = v; this.zone = zone; this.rnd = rnd;
    this.haz = []; this.gaps = []; this.plats = []; this.crumbs = []; this.end = 0;
  }
  Builder.prototype.s = function (t) { return t * this.v; };
  Builder.prototype.hz = function (role, x, o) {
    var list = ROLE[this.zone][role];
    var type = list ? list[Math.floor(this.rnd() * list.length)] : role;
    // a row of low things on a platform must stay still
    if (o && o.on && HAZ[type].u) type = list[0];
    this.haz.push({ type: type, x: x, hi: o && o.hi ? 1 : 0, on: (o && o.on) || 0 });
    this.end = Math.max(this.end, x + HAZ[type].w / 2);
  };
  Builder.prototype.gap = function (x, w) { this.gaps.push({ x: x, w: w }); this.end = Math.max(this.end, x + w); };
  Builder.prototype.plat = function (x, w, y) { this.plats.push({ x: x, w: w, y: y }); this.end = Math.max(this.end, x + w); };
  Builder.prototype.line = function (x, n, y, step) {
    step = Math.max(46, step);
    for (var i = 0; i < n; i++) this.crumbs.push({ x: x + i * step, y: y });
  };
  Builder.prototype.arc = function (kind, xc, up) {
    var c = CURVE[kind], T = c.length * DT, step = Math.max(50, this.v * 0.105);
    var half = T * this.v / 2, n = Math.floor(half / step);
    for (var i = -n; i <= n; i++) {
      var t = T / 2 + i * step / this.v, y = c[clamp(Math.round(t / DT), 0, c.length - 1)];
      if (y < 26) continue;
      this.crumbs.push({ x: xc + i * step, y: y + 28 + (up || 0) * 0.5 });
    }
  };

  /* --------------------------------------------------------------------- run */
  function Run(opts) {
    opts = opts || {};
    this.seed = (opts.seed >>> 0) || 1;
    this.rs = this.seed;
    this.tick = 0; this.time = 0; this.acc = 0;
    this.x = 0; this.y = 0; this.vy = 0;
    this.px = 0; this.py = 0;                 // previous step, for drawing in between
    this.grounded = true; this.floor = 0;
    this.air = 1;                             // air jumps left
    this.held = false; this.holdT = 0; this.cut = true;
    this.buffer = 0; this.coyote = 0;
    this.pressQ = 0; this.releaseQ = false;
    this.jumps = 0; this.airT = 0;
    this.v = K.V0; this.mul = 1;              // cruising speed, slow-down after a knock
    this.mode = "run";                        // run | fall | rescue
    this.modeT = 0; this.target = 0; this.pitX = 0;
    this.hearts = K.HEARTS; this.inv = 0;
    this.shield = 0; this.magnet = 0;
    this.streak = 0; this.best = 0; this.mult = 1;
    this.crumbs = 0; this.bonus = 0; this.hits = 0; this.near = 0;
    this.over = false; this.overT = 0; this.endX = 0;
    this.maxZone = 1;
    this.haz = []; this.gaps = []; this.plats = []; this.bits = []; this.items = []; this.hints = [];
    this.events = [];
    this.noSpawn = false;
    this.last = ""; this.last2 = "";
    this.nextX = 0; this.itemM = 150; this.heartM = 260;
    this.nid = 1;
    this.z = zoneAt(0);
    if (opts.course) { this.nextX = 1e12; opts.course(this); }
    else { if (opts.intro) this.layIntro(); else this.layWarmup(); this.fill(); }
  }

  var P = Run.prototype;

  P.rnd = function () {
    var a = this.rs = (this.rs + 0x6D2B79F5) >>> 0;
    var t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  P.press = function () { this.pressQ++; this.releaseQ = false; };
  P.release = function () { this.releaseQ = true; };

  Object.defineProperty(P, "metres", { get: function () { return Math.floor((this.over ? this.endX : this.x) / M); } });
  Object.defineProperty(P, "score", { get: function () { return this.metres + this.bonus; } });

  P.emit = function (type, a, b, c) {
    if (this.noSpawn) return;
    if (this.events.length < 64) this.events.push({ type: type, a: a, b: b, c: c });
  };

  P.advance = function (dt) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= DT - 1e-9) { this.step(); this.acc -= DT; }
    if (this.acc < 0) this.acc = 0;
  };

  /* ------------------------------------------------------------- course */
  P.addHaz = function (type, x, o) {
    var d = HAZ[type], v = speedAt(x / M);
    var h = { id: this.nid++, type: type, x: x, w: d.w, h: d.h, y: (d.y || 0) + (o && o.on || 0), hi: o && o.hi ? 1 : 0,
              r: d.u ? d.u / v : 0, ph: this.rnd() * 6.283, seed: Math.floor(this.rnd() * 1000),
              near: 0, spent: false, passed: false, hitT: -1 };
    if (h.hi) h.y = 186;
    this.haz.push(h);
    return h;
  };
  P.addGap = function (x, w) { this.gaps.push({ x: x, w: w }); };
  P.addPlat = function (x, w, y) { this.plats.push({ x: x, w: w, y: y }); };
  P.addCrumb = function (x, y) { this.bits.push({ x: x, y: y, got: false, seed: this.nid++ }); };
  P.addItem = function (kind, x, y) { this.items.push({ kind: kind, x: x, y: y, got: false }); };

  P.lay = function (b, x0) {
    var i;
    for (i = 0; i < b.haz.length; i++) this.addHaz(b.haz[i].type, x0 + b.haz[i].x, b.haz[i]);
    for (i = 0; i < b.gaps.length; i++) this.addGap(x0 + b.gaps[i].x, b.gaps[i].w);
    for (i = 0; i < b.plats.length; i++) this.addPlat(x0 + b.plats[i].x, b.plats[i].w, b.plats[i].y);
    for (i = 0; i < b.crumbs.length; i++) this.addCrumb(x0 + b.crumbs[i].x, b.crumbs[i].y);
  };

  /* the very first run: one idea at a time, nothing that costs a heart to learn twice */
  P.layIntro = function () {
    var v = K.V0, self = this, rnd = function () { return 0.99; };
    function piece(x, f) { var b = new Builder(v, 0, rnd); f(b); self.lay(b, x); }
    piece(v * 1.0, function (b) { b.line(0, 6, 24, 60); });
    piece(v * 3.7, function (b) { b.hz("mole", 0); b.arc("tap", 0); });
    this.hints.push({ id: "jump", x0: v * 2.0, x1: v * 3.9 });
    piece(v * 6.8, function (b) { b.hz("thistle", 0); b.arc("full", 0); });
    this.hints.push({ id: "hold", x0: v * 4.9, x1: v * 7.0 });
    piece(v * 10.2, function (b) { b.arc("dbl", 0); });
    this.addItem("magnet", v * 10.2 + 12, 262);
    this.hints.push({ id: "double", x0: v * 8.2, x1: v * 10.4 });
    piece(v * 12.9, function (b) { b.gap(0, 100); b.arc("mid", 50); });
    this.nextX = v * 15.0;
    this.itemM = 260;
  };
  P.layWarmup = function () {
    var b = new Builder(K.V0, 0, function () { return 0; });
    b.line(0, 6, 24, 60);
    this.lay(b, K.V0 * 0.9);
    this.nextX = K.V0 * 2.8;
  };

  P.pick = function (diff, room, v) {
    var i, sum = 0, p;
    for (i = 0; i < PATTERNS.length; i++) {
      p = PATTERNS[i];
      if (p.from > diff || p.id === this.last || p.id === this.last2) continue;
      sum += this.weight(p, diff);
    }
    var r = this.rnd() * sum;
    for (i = 0; i < PATTERNS.length; i++) {
      p = PATTERNS[i];
      if (p.from > diff || p.id === this.last || p.id === this.last2) continue;
      r -= this.weight(p, diff);
      if (r <= 0) return p;
    }
    return PATTERNS[0];
  };
  /* easy pieces fade out (but never vanish) as the harder ones arrive */
  P.weight = function (p, diff) { return p.w * clamp(1.15 - (diff - p.from) * 1.05, 0.25, 1); };

  P.fill = function () {
    while (this.nextX < this.x + K.AHEAD) this.layNext();
  };
  P.layNext = function () {
    var x = this.nextX, m = x / M, v = speedAt(m), diff = tough(m), self = this;
    var z = zoneAt(m), edge = z.to * M, i;
    var rnd = function () { return self.rnd(); };

    /* a rare present, on a clear stretch of its own */
    if (x + v * 1.7 < edge - 160) {
      if (this.hearts < K.HEARTS && m > this.heartM) {
        this.heartM = m + 260 + this.rnd() * 160;
        if (this.rnd() < 0.7) return this.layGift("heart", x, v);
      }
      if (m > this.itemM) {
        this.itemM = m + 210 + this.rnd() * 130;
        return this.layGift(this.rnd() < 0.5 ? "magnet" : "shield", x, v);
      }
    }
    for (i = 0; i < 5; i++) {
      var p = this.pick(diff), b = new Builder(v, z.zone, rnd);
      p.b(b);
      if (x + b.end > edge - 170) continue;          // keep doorways clear
      this.lay(b, x);
      this.last2 = this.last; this.last = p.id;
      this.nextX = x + b.end + v * this.rest(diff);
      return;
    }
    /* nothing fits before the doorway: crumbs lead through it */
    var c = new Builder(v, z.zone, rnd), n = Math.max(4, Math.min(12, Math.floor((edge - x) / 90) + 3));
    for (i = 0; i < n; i++) c.crumbs.push({ x: edge - x + (i - n / 2) * 62, y: 26 + (i % 2) * 14 });
    this.lay(c, x);
    this.nextX = Math.max(x, edge) + v * 0.85;
  };
  P.rest = function (diff) { return lerp(1.30, 0.86, diff) + this.rnd() * lerp(0.35, 0.22, diff); };
  P.layGift = function (kind, x, v) {
    var b = new Builder(v, 0, function () { return 0; });
    b.arc("full", v * 0.45);
    b.crumbs = b.crumbs.filter(function (c) { return Math.abs(c.x - v * 0.45) > 40; });
    this.lay(b, x);
    this.addItem(kind, x + v * 0.45, 178);
    this.nextX = x + v * 0.45 + v * 0.95;
  };

  /* ---------------------------------------------------------------- ground */
  /* is there ground under the feet at x? */
  P.solid = function (x) {
    for (var i = 0; i < this.gaps.length; i++) {
      var g = this.gaps[i];
      if (x - K.FOOT > g.x && x + K.FOOT < g.x + g.w) return false;
    }
    return true;
  };
  P.gapAt = function (x) {
    for (var i = 0; i < this.gaps.length; i++) {
      var g = this.gaps[i];
      if (x + K.FOOT > g.x && x - K.FOOT < g.x + g.w) return g;
    }
    return null;
  };
  /* highest surface that feet moving from y0 down to y1 would land on */
  P.support = function (x, y0, y1) {
    var top = -1e9;
    if (y0 >= -0.01 && y1 <= 0 && this.solid(x)) top = 0;
    for (var i = 0; i < this.plats.length; i++) {
      var p = this.plats[i];
      if (x + K.FOOT < p.x || x - K.FOOT > p.x + p.w) continue;
      if (y0 >= p.y - 0.01 && y1 <= p.y && p.y > top) top = p.y;
    }
    return top;
  };

  /* ------------------------------------------------------------------- step */
  P.step = function () {
    this.tick++;
    this.px = this.x; this.py = this.y;
    if (this.over) return this.coast();
    this.time += DT;

    /* speed */
    this.v = speedAt(this.x / M);
    if (this.mul < 1) this.mul = Math.min(1, this.mul + DT * 1.5);
    if (this.inv > 0) this.inv = Math.max(0, this.inv - DT);
    if (this.shield > 0) { this.shield = Math.max(0, this.shield - DT); if (!this.shield) this.emit("shieldoff"); }
    if (this.magnet > 0) { this.magnet = Math.max(0, this.magnet - DT); if (!this.magnet) this.emit("magnetoff"); }

    if (this.mode === "run") this.stepRun();
    else this.stepRescue();
    if (this.over) return;

    this.collect();
    if (this.mode === "run") this.collide();
    if (this.over) return;

    /* zones */
    if (this.x / M >= this.z.to) {
      zoneAt(this.x / M, this.z);
      this.maxZone = Math.max(this.maxZone, this.z.lap > 0 ? 4 : this.z.zone + 1);
      this.emit("zone", this.z.zone, this.z.lap);
    }
    if (!this.noSpawn) {
      this.fill();
      if ((this.tick & 31) === 0) this.tidy();
    }
  };

  P.jump = function (second) {
    this.vy = second ? K.JUMP2 : K.JUMP;
    this.grounded = false; this.coyote = 0; this.buffer = 0;
    this.holdT = 0; this.cut = false; this.airT = 0;
    this.jumps++;
    if (second) this.air = 0;
    this.emit(second ? "double" : "jump", this.x, this.y);
  };

  P.stepRun = function () {
    /* input */
    if (this.pressQ > 0) {
      this.pressQ = 0; this.held = true;
      if (this.grounded || this.coyote > 0) this.jump(false);
      else {
        var soon = this.vy < 0 && this.support(this.x, this.y, this.y + this.vy * K.LAND_SOON) > -1e8;
        if (this.air > 0 && !soon) this.jump(true);
        else this.buffer = K.BUFFER;
      }
    } else if (this.buffer > 0) this.buffer = Math.max(0, this.buffer - DT);
    if (this.releaseQ) { this.releaseQ = false; this.held = false; }

    this.x += this.v * this.mul * DT;

    if (this.grounded) {
      /* still something underfoot? */
      var under = this.support(this.x, this.floor + 0.5, this.floor);
      if (under < -1e8) { this.grounded = false; this.vy = 0; this.coyote = K.COYOTE; this.cut = true; this.airT = 0; }
    }
    if (!this.grounded) {
      this.airT += DT;
      if (this.coyote > 0) this.coyote = Math.max(0, this.coyote - DT);
      this.holdT += DT;
      if (!this.held && this.holdT >= K.MIN_HOLD) this.cut = true;
      var g = this.vy > 0 ? (this.cut ? K.G_CUT : K.G_RISE) : K.G_FALL;
      this.vy -= g * DT;
      if (this.vy < -1500) this.vy = -1500;
      var y0 = this.y, y1 = this.y + this.vy * DT;
      this.y = y1;
      if (this.vy <= 0) {
        var top = this.support(this.x, y0, y1);
        /* a toe on the far edge is enough */
        if (top < -1e8 && y1 < 0 && y1 > -22 && this.solid(this.x)) top = 0;
        if (top > -1e8) this.land(top);
        else if (y1 < -30) this.fallIn();
      }
    }
  };

  P.land = function (top) {
    var fast = -this.vy;
    this.y = top; this.floor = top; this.vy = 0;
    this.grounded = true; this.air = 1; this.coyote = 0;
    if (this.buffer > 0) { this.emit("land", fast, top); this.jump(false); if (!this.held) this.cut = false; }
    else this.emit("land", fast, top);
  };

  /* ------------------------------------------------------------- damage */
  P.hurt = function (why, h) {
    this.streak = 0; this.mult = 1;
    if (this.shield > 0) {
      this.shield = 0; this.inv = K.INVULN;
      this.emit("shieldhit", why, h ? h.x : this.x);
      return;
    }
    this.hearts--; this.hits++;
    this.inv = K.INVULN; this.mul = Math.min(this.mul, 0.45);
    this.emit("hit", why, h ? h.x : this.x, this.hearts);
    if (this.hearts <= 0) this.finish(why);
  };
  P.finish = function (why) {
    this.over = true; this.overT = 0; this.endX = this.x;
    this.best = Math.max(this.best, this.streak);
    if (why !== "gap" && this.vy <= 0) { this.vy = 420; this.grounded = false; }
    this.emit("over", why);
  };
  P.fallIn = function () {
    var g = this.gapAt(this.x) || { x: this.x - 20, w: 40 };
    this.pitX = clamp(this.x, g.x + 22, g.x + g.w - 26);
    this.mode = "fall"; this.modeT = 0; this.mul = 0;
    this.pressQ = 0; this.releaseQ = false; this.held = false; this.buffer = 0;
    if (this.inv > 0) { this.streak = 0; this.mult = 1; this.emit("splash", this.pitX); }
    else { this.emit("splash", this.pitX); this.hurt("gap", null); this.mul = 0; }
    /* where it is safe to put Pip down: ground for a good while after it */
    var t = g.x + g.w + 46, again = true, i;
    while (again) {
      again = false;
      for (i = 0; i < this.gaps.length; i++) {
        var q = this.gaps[i];
        if (q.x + q.w > t - 30 && q.x < t + this.v * 0.85) { t = q.x + q.w + 46; again = true; }
      }
    }
    this.target = t;
  };
  P.stepRescue = function () {
    this.modeT += DT;
    this.held = false; this.buffer = 0; this.pressQ = 0; this.releaseQ = false;
    if (this.mode === "fall") {
      this.vy -= K.G_FALL * DT; this.y += this.vy * DT;
      this.mul = 0;
      if (this.modeT > 0.32) { this.mode = "rescue"; this.modeT = 0; this.y = Math.max(this.y, -190); this.emit("rescue"); }
      return;
    }
    /* carried up and over on a leaf */
    this.inv = K.INVULN;
    this.mul = Math.min(1, this.modeT * 2.2);
    this.x += this.v * this.mul * DT;
    this.y += (128 - this.y) * Math.min(1, DT * 6.5);
    this.vy = 0;
    if (this.x >= this.target && this.y > 60) {
      this.mode = "run"; this.grounded = false; this.air = 1; this.cut = true; this.coyote = 0; this.airT = 0;
      this.inv = K.INVULN + 0.1;
      this.emit("drop");
    }
  };
  /* after the last heart: Pip tumbles to a stop. Score and time are final. */
  P.coast = function () {
    this.overT += DT;
    this.mul = Math.max(0, this.mul - DT * 0.55);
    if (this.mode !== "run") { this.vy -= K.G_FALL * DT; this.y = Math.max(-420, this.y + this.vy * DT); return; }
    this.x += this.v * this.mul * DT;
    if (!this.solid(this.x)) this.x = this.px;           // never slide into a ditch
    if (!this.grounded) {
      var y0 = this.y; this.vy -= K.G_FALL * DT; this.y += this.vy * DT;
      if (this.vy <= 0) {
        var top = this.support(this.x, y0, this.y);
        if (top < -1e8 && this.y <= 0) top = 0;
        if (top > -1e8) { this.y = top; this.vy = 0; this.grounded = true; this.floor = top; this.emit("land", 300, top); }
      }
    } else if (this.floor > 0 && this.support(this.x, this.floor + 0.5, this.floor) < -1e8) { this.grounded = false; this.vy = 0; }
  };

  /* ---------------------------------------------------------- hit testing */
  var BX = new Float64Array(8);
  /* where a hazard's hit boxes are for a Pip at x, at a time: [x0,y0,x1,y1]*n */
  function boxes(h, x, time, out) {
    var d = HAZ[h.type], cx = h.x + (h.x - x) * h.r;
    if (d.swing) {
      var a = swingAngle(h, time), len = d.len, bottom = h.y;
      /* hangs from a pivot above; at rest its bottom is at h.y */
      cx = h.x + Math.sin(a) * len; bottom = h.y + (1 - Math.cos(a)) * len;
      out[0] = cx - h.w / 2; out[1] = bottom; out[2] = cx + h.w / 2; out[3] = bottom + h.h;
      return 1;
    }
    out[0] = cx - h.w / 2; out[1] = h.y; out[2] = cx + h.w / 2; out[3] = h.y + h.h;
    if (d.steam) { out[4] = h.x - 22; out[5] = h.y + 20; out[6] = h.x + 22; out[7] = h.y + 84; return 2; }
    return 1;
  }
  function swingAngle(h, time) { return HAZ[h.type].amp * (h.hi ? 0.35 : 1) * Math.sin(time * 2.3 + h.ph); }

  P.collide = function () {
    var ax = this.x - K.PIP_X, bx = this.x + K.PIP_X, lo = this.y + K.PIP_LO, hi = this.y + K.PIP_HI;
    for (var i = 0; i < this.haz.length; i++) {
      var h = this.haz[i];
      if (h.passed || h.x - this.x > 420) continue;
      var n = boxes(h, this.x, this.time, BX), ahead = false, clear = 1e9, hit = false;
      for (var j = 0; j < n; j++) {
        var o = j * 4;
        if (BX[o + 2] > ax) ahead = true;
        if (BX[o] < bx && BX[o + 2] > ax) {
          if (BX[o + 1] < hi && BX[o + 3] > lo) hit = true;
          else clear = Math.min(clear, lo >= BX[o + 3] ? lo - BX[o + 3] : BX[o + 1] - hi);
        }
      }
      if (hit && !h.spent) {
        h.spent = true;                       // one hazard can only ever hurt once
        if (this.inv <= 0) { h.hitT = this.time; this.hurt(h.type, h); if (this.over) return; }
      }
      if (clear <= K.NEAR && !this.grounded) h.near = 1;
      if (!ahead && this.x > h.x) {
        h.passed = true;
        if (h.near && !h.spent && this.inv <= 0) {
          this.near++; this.addStreak(); this.emit("near", h.x, this.y);
        }
      }
    }
  };

  P.addStreak = function () {
    this.streak++;
    if (this.streak > this.best) this.best = this.streak;
    var m = multFor(this.streak);
    if (m !== this.mult) { this.mult = m; this.emit("mult", m); }
  };

  P.collect = function () {
    var x = this.x, cy = this.y + 30, i, c, dx, dy;
    for (i = 0; i < this.bits.length; i++) {
      c = this.bits[i];
      if (c.got) continue;
      dx = c.x - x;
      if (dx > 400) break;                    // bits are laid out left to right, near enough
      if (dx < -120) continue;
      dy = c.y - cy;
      if (this.magnet > 0 && dx * dx + dy * dy < K.MAGNET_R * K.MAGNET_R) {
        c.pull = Math.min(1, (c.pull || 0) + DT * 4);
        var f = Math.min(1, DT * (6 + c.pull * 20));
        c.x += (x + 6 - c.x) * f; c.y += (cy - c.y) * f;
        dx = c.x - x; dy = c.y - cy;
      }
      if (dx * dx + dy * dy < K.CRUMB_R * K.CRUMB_R) {
        c.got = true; this.crumbs++;
        this.addStreak();                     // the crumb that reaches a new step already counts for it
        var pts = 10 * this.mult;
        this.bonus += pts;
        this.emit("crumb", c.x, c.y, pts);
      }
    }
    for (i = 0; i < this.items.length; i++) {
      c = this.items[i];
      if (c.got) continue;
      dx = c.x - x; dy = c.y - cy;
      if (dx * dx + dy * dy < 46 * 46) {
        c.got = true;
        if (c.kind === "heart") this.hearts = Math.min(K.HEARTS, this.hearts + 1);
        else if (c.kind === "magnet") this.magnet = K.MAGNET_T;
        else this.shield = K.SHIELD_T;
        this.emit("item", c.kind, c.x, c.y);
      }
    }
  };

  function dropBehind(list, x) {
    var n = 0;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.x + (o.w || 0) > x) list[n++] = o;
    }
    list.length = n;
  }
  P.tidy = function () {
    var x = this.x - 700;
    dropBehind(this.haz, x); dropBehind(this.gaps, x); dropBehind(this.plats, x);
    dropBehind(this.bits, x); dropBehind(this.items, x);
    this.bits.sort(function (a, b) { return a.x - b.x; });
  };

  /* a copy that can be played ahead without touching the real run (for the bot) */
  var KEYS = null;
  P.fork = function (into) {
    var f = into || Object.create(P), i, h;
    if (!KEYS) KEYS = Object.keys(this).filter(function (k) { return !/^(haz|bits|items|events|z|noSpawn|hints)$/.test(k); });
    if (into) for (i = 0; i < KEYS.length; i++) f[KEYS[i]] = this[KEYS[i]];
    else { Run.call(f, { course: function () {} }); return this.fork(f); }
    f.noSpawn = true; f.events.length = 0;
    f.haz.length = 0; f.bits.length = 0; f.items.length = 0;
    for (i = 0; i < this.haz.length; i++) {
      h = this.haz[i];
      if (h.passed) continue;
      f.haz.push({ id: h.id, type: h.type, x: h.x, w: h.w, h: h.h, y: h.y, hi: h.hi, r: h.r, ph: h.ph, seed: h.seed,
                   near: h.near, spent: h.spent, passed: h.passed, hitT: h.hitT });
    }
    for (i = 0; i < this.bits.length; i++) { h = this.bits[i]; if (!h.got) f.bits.push({ x: h.x, y: h.y, got: false, seed: h.seed, pull: h.pull }); }
    for (i = 0; i < this.items.length; i++) { h = this.items[i]; if (!h.got) f.items.push({ kind: h.kind, x: h.x, y: h.y, got: false }); }
    f.z.zone = this.z.zone; f.z.lap = this.z.lap; f.z.from = this.z.from; f.z.to = this.z.to;
    return f;
  };

  P.result = function () {
    return {
      score: this.score, distance: this.metres, zone: this.maxZone, crumbs: this.crumbs,
      best_streak: this.best, seconds: this.time
    };
  };

  var api = {
    K: K, HAZ: HAZ, ROLE: ROLE, ZONES: ZONES, MULT_AT: MULT_AT, PATTERNS: PATTERNS, CURVE: CURVE,
    Run: Run, Builder: Builder, speedAt: speedAt, ramp: ramp, tough: tough, zoneAt: zoneAt, multFor: multFor,
    boxes: boxes, swingAngle: swingAngle, pattern: function (id) { return BY_ID[id]; }
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.PipDashEngine = api;
})(typeof self !== "undefined" ? self : this);

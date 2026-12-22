/*
  Pip Dash — puts one frame together: scenery strips, course, Pip, effects.
  Reads the run, never changes it. Everything that does not move is painted
  ahead of time, and nothing is created inside the frame loop.

  var art = PipRender.create(canvas, { xmas });
  art.resize(cssWidth, cssHeight, dpr);
  art.attach(run);  art.event(e);
  art.draw(dt, state)      state: "idle" | "run" | "pause" | "over"
*/
(function () {
  "use strict";
  var EN = window.PipDashEngine, K = EN.K, M = K.M, SC = window.PipScenery, PR = window.PipProps, PIP = window.PipArt;
  var INK = PIP.INK, TAU = Math.PI * 2;
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lookOf(lap) { return lap === 0 ? 0 : lap % 2 ? 1 : 2; }

  function create(canvas, opts) {
    var c = canvas.getContext("2d", { alpha: false }) || canvas.getContext("2d");
    var xmas = !!(opts && opts.xmas);
    var mq = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null, calm = !!(mq && mq.matches);
    if (mq && mq.addEventListener) mq.addEventListener("change", function () { calm = mq.matches; });

    var view = { w: 960, h: 540, up: 432, down: 108, scale: 1, pip: 190, tall: false };
    var run = null, spr = null, planks = [null, null, null, null], doors = [null, null, null, null], loon = null;
    var sets = {}, queue = [], cool = 0;
    var zA = {}, zB = {};
    var clock = 0;                               // seconds of drawing, for idle motion

    /* Pip */
    var pose = { mode: "idle", t: 0, phase: 0, sx: 1, sy: 1, tilt: 0, spin: 0, vy: 0, wind: 0.3, blink: false, hat: xmas, alpha: 1, glad: false };
    var sq = 0, sqv = 0, hitAt = -9, dblAt = -9, gladAt = -9, blinkAt = 2, lastX = 0, shake = 0, stepSide = 0, flash = 0;

    /* effects: fixed pools */
    var PN = 150, parts = [], i;
    for (i = 0; i < PN; i++) parts.push({ on: false, kind: 0, x: 0, y: 0, vx: 0, vy: 0, g: 0, t: 0, life: 1, r: 4, col: "", a: 0, va: 0 });
    var pi = 0, texts = [];
    for (i = 0; i < 6; i++) texts.push({ on: false, s: "", x: 0, y: 0, t: 0, col: "", size: 20 });
    var ti = 0;
    var flakes = new Float32Array(90 * 4), R = SC.rng(77);
    for (i = 0; i < 90; i++) { flakes[i * 4] = R(); flakes[i * 4 + 1] = R(); flakes[i * 4 + 2] = 1.6 + R() * 3.2; flakes[i * 4 + 3] = R() * 6; }
    var STAR = new Path2D(SC.star(0, 0, 1));

    function part(kind, x, y, vx, vy, g, life, r, col) {
      var p = parts[pi]; pi = (pi + 1) % PN;
      p.on = true; p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.g = g; p.t = 0; p.life = life; p.r = r; p.col = col; p.a = R() * TAU; p.va = (R() - 0.5) * 9;
    }
    function text(s, x, y, col, size) { var t = texts[ti]; ti = (ti + 1) % texts.length; t.on = true; t.s = s; t.x = x; t.y = y; t.t = 0; t.col = col; t.size = size; }
    function dust(x, y, n, push) {
      var col = run ? setFor(run.z.zone, run.z.lap).dust : "#d8b07a"; if (xmas && run && run.z.zone === 0) col = "#ffffff";
      if (calm) n = Math.min(n, 2);
      for (var k = 0; k < n; k++) part(0, x + (R() - 0.5) * 22, y - 3 - R() * 5, push + (R() - 0.5) * 130, -20 - R() * 70, 60, 0.35 + R() * 0.25, 5 + R() * 6, col);
    }

    /* ------------------------------------------------------- scenery sets */
    function key(z, lap) { return z + ":" + lookOf(lap); }
    function setFor(z, lap) {
      var k = key(z, lap), s = sets[k];
      if (!s) {                                  // needed right now: paint it in one go
        for (var q = 0; q < queue.length; q++) if (queue[q].key === k) { s = queue[q]; queue.splice(q, 1); while (s.list.length) s.list.shift()(); sets[k] = s.out; return s.out; }
        s = SC.jobs(z, lap, view, xmas); while (s.list.length) s.list.shift()(); s = sets[k] = s.out;
      }
      return s;
    }
    function ahead(z, lap) {                       // needed soon: one strip every few frames
      var k = key(z, lap); if (sets[k]) return;
      for (var q = 0; q < queue.length; q++) if (queue[q].key === k) return;
      var j = SC.jobs(z, lap, view, xmas); j.key = k; queue.push(j);
    }
    function drop(k) { var s = sets[k]; if (!s) return; s.strips.forEach(function (r) { r.cv.width = 0; }); s.ground.cv.width = s.pit.cv.width = 0; if (s.sky) s.sky.cv.width = 0; delete sets[k]; }
    function work() {
      if (!queue.length || cool-- > 0) return;
      cool = 5; var j = queue[0]; j.list.shift()(); if (!j.list.length) { sets[j.key] = j.out; queue.shift(); }
    }

    function resize(cw, ch, dpr) {
      dpr = clamp(dpr || 1, 1, 2);
      var asp = cw / ch, w = Math.max(600, 540 * asp), s = cw * dpr / w;
      var bw = Math.round(cw * dpr), bh = Math.round(ch * dpr);
      if (canvas.width === bw && canvas.height === bh && spr) return false;
      canvas.width = bw; canvas.height = bh;
      view.w = w; view.h = ch / cw * w; view.scale = s; view.tall = asp < 0.8;
      view.up = view.h * (asp < 0.8 ? 0.765 : asp < 1.2 ? 0.78 : 0.80); view.down = view.h - view.up + 2;
      view.pip = asp < 1.2 ? 104 : clamp(w * 0.2, 150, 240);
      Object.keys(sets).forEach(drop); queue.length = 0;
      spr = PR.bake(s);
      for (var z = 0; z < 4; z++) { planks[z] = SC.platform(z, xmas, s); doors[z] = null; }
      loon = SC.balloon(s);
      if (run) setFor(run.z.zone, run.z.lap); else setFor(0, 0);
      return true;
    }

    function attach(r) {
      run = r; lastX = r.x; pose.mode = "idle"; pose.spin = 0; pose.tilt = 0; pose.phase = 0; pose.alpha = 1; sq = sqv = 0; hitAt = dblAt = gladAt = -9; shake = flash = 0;
      for (var k = 0; k < PN; k++) parts[k].on = false; for (k = 0; k < texts.length; k++) texts[k].on = false;
      Object.keys(sets).forEach(function (k) { if (k !== key(r.z.zone, r.z.lap)) drop(k); }); queue.length = 0;
    }

    /* ------------------------------------------------- things that happened */
    function event(e) {
      var k, x = run.x, y = -run.y;
      switch (e.type) {
        case "jump": sq = 0.20; sqv = 0; dust(x - 6, y, 5, -40); break;
        case "double": sq = 0.14; dblAt = clock; for (k = 0; k < (calm ? 3 : 8); k++) part(2, x + (R() - 0.5) * 30, y - 4, (R() - 0.5) * 220, 40 + R() * 120, 200, 0.45, 5 + R() * 3, k % 2 ? "#a5eb48" : "#fff3ae"); break;
        case "land": sq = -clamp(e.a / 4200, 0.06, 0.21); sqv = 0; if (e.a > 200) dust(x, -e.b, e.a > 700 ? 8 : 5, 0); break;
        case "crumb":
          for (k = 0; k < (calm ? 1 : 4); k++) part(1, e.a, -e.b, (R() - 0.3) * 200 + 60, (R() - 0.6) * 200, 300, 0.4, 4 + R() * 3, k % 2 ? "#fff3ae" : "#ffc021"); break;
        case "mult": gladAt = clock; text("x" + e.a + "!", x + 20, y - 108, "#ffd84a", 34); break;
        case "near": text("Close!", x + 8, y - 96, "#8ef0ff", 21); for (k = 0; k < (calm ? 0 : 4); k++) part(1, x, y - 30, (R() - 0.5) * 240, (R() - 0.5) * 240, 0, 0.35, 4, "#c8f8ff"); break;
        case "hit": case "shieldhit":
          hitAt = clock; if (!calm) { shake = 1; } flash = e.type === "hit" ? 1 : 0;
          for (k = 0; k < (calm ? 4 : 11); k++) part(1, x + 16, y - 34, (R() - 0.5) * 420, -80 - R() * 260, 700, 0.6, 6 + R() * 5, e.type === "hit" ? (k % 2 ? "#ffd84a" : "#fff") : (k % 2 ? "#8fe05a" : "#3fae4e")); break;
        case "splash": for (k = 0; k < (calm ? 4 : 14); k++) { var s = setFor(run.z.zone, run.z.lap); part(s.water ? 3 : 0, e.a + (R() - 0.5) * 30, 26, (R() - 0.5) * 190, -160 - R() * 260, 800, 0.7, 5 + R() * 5, s.water || s.dust); } break;
        case "drop": dust(x, y, 3, 0); break;
        case "item": gladAt = clock; for (k = 0; k < (calm ? 4 : 12); k++) part(1, e.b, -e.c, Math.cos(k / 12 * TAU) * 190, Math.sin(k / 12 * TAU) * 190, 0, 0.5, 6, k % 2 ? "#fff" : "#ffd84a");
          text(e.a === "magnet" ? "Crumb magnet!" : e.a === "shield" ? "Pod shield!" : "+1 heart!", x + 10, y - 112, "#ffffff", 24); break;
        case "zone": gladAt = clock; break;
      }
    }

    /* ------------------------------------------------------------ the frame */
    function strips(s, cam) {
      var up = view.up, w = view.w, k, r, o;
      if (s.sky) {
        c.drawImage(s.sky.cv, 0, -s.sky.up, w, s.sky.h);
        if (view.tall || up > 600) { o = ((560 - cam * 0.045 - clock * 3) % (w + 300) + w + 300) % (w + 300) - 150; c.drawImage(loon.cv, o, -up * 0.60 + Math.sin(clock * 0.7) * 8, loon.w, loon.h); }
        for (k = 0; k < 6; k++) {
          var q = s.clouds[k % 2], span = w + 260;
          o = ((k * 337 - cam * (0.035 + (k % 3) * 0.018) - clock * (4 + k)) % span + span) % span - 190;
          c.drawImage(q.cv, o, -up + 26 + ((k * 0.61) % 1) * Math.max(40, up - 380), q.w, q.h);
        }
      }
      for (k = 0; k < s.strips.length; k++) {
        r = s.strips[k]; o = -((cam * r.k) % r.w); if (o > 0) o -= r.w;
        for (; o < w; o += r.w) {
          c.drawImage(r.cv, o, -r.up, r.w, r.h);
          if (k === 0 && s.zone === 0) mill(o + SC.windmill.x, SC.windmill.y, s.lap);
        }
      }
    }
    function mill(x, y, lap) {
      if (x < -90 || x > view.w + 90) return;
      c.save(); c.translate(x, y); c.rotate(calm ? 0.4 : clock * 0.7);
      for (var k = 0; k < 4; k++) { c.rotate(TAU / 4); c.fillStyle = lookOf(lap) === 1 ? "#5f5f95" : "#a3694a"; c.fillRect(-2, 0, 4, 62); c.fillStyle = lookOf(lap) === 1 ? "#8d8ec4" : "#fff6e6"; c.fillRect(2, 14, 13, 46); }
      c.restore();
    }
    function ground(s, cam, x0, x1) {             // solid ground between two screen positions
      var g = s.ground, o = -(cam % g.w), a, b, px = g.cv.width / g.w; if (o > 0) o -= g.w;
      for (; o < x1; o += g.w) {
        a = Math.max(o, x0); b = Math.min(o + g.w, x1); if (b - a < 0.2) continue;
        c.drawImage(g.cv, (a - o) * px, 0, Math.max(1, (b - a) * px), g.cv.height, a, -g.up, b - a, g.h);
      }
    }
    function course(s, cam, x0, x1) {              // ground with its ditches, x0..x1 in screen units
      var at = x0, k, g, a, b, p = s.pit, o;
      for (k = 0; k < run.gaps.length; k++) {
        g = run.gaps[k]; a = g.x - cam; b = a + g.w; if (b < x0 || a > x1) continue;
        a = Math.max(a, x0); b = Math.min(b, x1);
        c.save(); c.beginPath(); c.rect(a, 0, b - a, view.down); c.clip();
        for (o = a; o < b; o += p.w) c.drawImage(p.cv, o, 0, p.w, p.h);
        if (s.water) {
          var lv = s.suds ? 34 : 42;
          c.beginPath(); c.moveTo(a, view.down); for (o = a; o <= b + 12; o += 12) c.lineTo(o, lv + Math.sin((o + cam) * 0.05 + clock * 3) * 4); c.lineTo(b + 12, view.down); c.closePath();
          c.fillStyle = s.water; c.fill(); c.strokeStyle = "#e9fbff"; c.lineWidth = 5; c.stroke();
          c.fillStyle = "rgba(20,60,120,.18)"; c.fillRect(a, lv + 34, b - a, view.down);
          if (s.suds) { c.fillStyle = "#fff"; for (o = 0; o < g.w; o += 26) { c.beginPath(); c.arc(g.x - cam + o + 8, lv - 1 + Math.sin(o + clock * 2) * 2, 11 + (o * 7 % 8), 0, TAU); c.fill(); } }
        }
        c.fillStyle = "rgba(20,8,24,.28)"; c.fillRect(g.x - cam, 0, 12, view.down); c.fillRect(g.x + g.w - cam - 9, 0, 9, view.down);
        c.restore();
        ground(s, cam, at, a); at = b;
      }
      ground(s, cam, at, x1);
      /* ink on the cut edges, with a worn lip */
      c.strokeStyle = INK; c.lineWidth = 5; c.lineCap = "round";
      for (k = 0; k < run.gaps.length; k++) {
        g = run.gaps[k]; a = g.x - cam; b = a + g.w; if (b < x0 - 20 || a > x1 + 20) continue;
        c.beginPath(); c.moveTo(a - 9, -2); c.quadraticCurveTo(a, -2, a, 9); c.lineTo(a, view.down); c.moveTo(b + 9, -2); c.quadraticCurveTo(b, -2, b, 9); c.lineTo(b, view.down); c.stroke();
      }
    }
    function platforms(cam) {
      for (var k = 0; k < run.plats.length; k++) {
        var p = run.plats[k], x = p.x - cam; if (x > view.w + 20 || x + p.w < -20) continue;
        EN.zoneAt(p.x / M, zB); var s = planks[zB.zone], px = s.cv.width / s.w, y = -p.y, L = Math.min(p.w, s.len);
        c.lineCap = "butt";
        if (zB.zone === 0) {
          for (var q = 0; q < 2; q++) { var lx = q ? x + p.w - 26 : x + 26, inGap = !run.solid(lx + cam); c.strokeStyle = INK; c.lineWidth = 15; c.beginPath(); c.moveTo(lx, y + 10); c.lineTo(lx, inGap ? view.down : -2); c.stroke(); c.strokeStyle = "#a87343"; c.lineWidth = 7; c.stroke(); }
        } else {
          for (q = 0; q < 2; q++) { lx = q ? x + p.w - 20 : x + 20; c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.moveTo(lx, y + 4); c.lineTo(lx, -view.up - 4); c.stroke(); c.strokeStyle = zB.zone === 3 ? "#cfdbe8" : "#e3c08a"; c.lineWidth = 3.5; c.stroke(); }
        }
        var a = 10 + L - 40, b = 50;                 // left part, then the right end
        c.drawImage(s.cv, 0, 0, a * px, s.cv.height, x + s.x, y + s.y, a, s.h);
        c.drawImage(s.cv, (s.w - b) * px, 0, b * px, s.cv.height, x + s.x + a, y + s.y, b, s.h);
      }
    }

    function put(name, f, x, y) { var s = spr[name][f]; c.drawImage(s.cv, x + s.x, y + s.y, s.w, s.h); }
    var SH = ["rgba(30,14,40,.26)", "rgba(30,14,40,.16)"];
    function shadow(x, w, y, far) { c.fillStyle = SH[far]; c.beginPath(); c.ellipse(x, y, w, 4.5, 0, 0, TAU); c.fill(); }

    function hazard(h, cam, rx, time) {
      var d = EN.HAZ[h.type], x = h.x + (h.x - rx) * h.r - cam, y = -h.y, ttc = (h.x - rx) / run.v;
      if (x < -130 || x > view.w + 130) return;
      var hurt = h.hitT >= 0 ? run.time + run.overT - h.hitT : 9, jig = hurt < 0.35 && !calm ? Math.sin(hurt * 60) * 0.12 * (1 - hurt / 0.35) : 0;
      var base = d.swing || d.fly ? 0 : y;
      if (!(d.fly || d.swing)) shadow(x, h.w * 0.62, base + 3, 0); else if (run.solid(x + cam)) shadow(x, 20, 3, 1);
      c.save(); c.translate(x, 0);
      switch (h.type) {
        case "rake": c.translate(0, y); if (hurt < 0.5) { c.translate(-30, 0); c.rotate(Math.sin(Math.min(1, hurt * 5) * Math.PI) * 1.1); c.translate(30, 0); } put("rake", 0, 0, 0); break;
        case "mole":
          c.translate(0, y); var up = clamp((1.25 - ttc) / 0.16, 0, 1), o = up < 1 ? up * up * (3 - 2 * up) : 1 + (calm ? 0 : Math.sin(time * 9 + h.ph) * 0.05);
          c.save(); c.beginPath(); c.rect(-60, -140, 120, 138); c.clip(); put("mole", 0, 0, 34 - o * 48); c.restore(); c.rotate(jig); put("mound", 0, 0, 0); break;
        case "crow": case "crowlow": c.translate(0, y - h.h / 2 + (calm ? 0 : Math.sin(time * 5 + h.ph) * 3)); c.rotate(jig * 2); put("crow", Math.floor(time * 11 + h.ph) & 3, 0, 0); break;
        case "wasp": c.translate(0, y - h.h / 2 + (calm ? 0 : Math.sin(time * 8 + h.ph) * 4)); c.rotate(jig * 2); put("wasp", Math.floor(time * 24) % 3, 0, -2); break;
        case "chicken": c.translate(0, y); c.rotate(jig); put("chicken", Math.floor(time * 12) & 3, 0, 0); break;
        case "lantern": case "peeler":
          var a = EN.swingAngle(h, time), top = -(h.y + d.len);
          c.strokeStyle = INK; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(0, -view.up - 10); c.lineTo(0, top); c.stroke(); c.strokeStyle = "#e3c08a"; c.lineWidth = 2.6; c.stroke();
          c.translate(0, top); c.rotate(-a); var b = h.type === "lantern" ? d.len - 50 : d.len - 80;
          c.strokeStyle = INK; c.lineWidth = 7; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, b); c.stroke(); c.strokeStyle = "#e3c08a"; c.lineWidth = 2.6; c.stroke(); c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill();
          put(h.type, 0, 0, d.len); break;
        case "cat":
          c.translate(0, y); c.rotate(jig * 0.4); var tw = calm ? 0 : Math.sin(time * 3 + h.ph) * 12;
          for (var q = 0; q < 3; q++) { c.strokeStyle = q === 0 ? "#fffbe9" : q === 1 ? INK : "#f09a3e"; c.lineWidth = q === 0 ? 21 : q === 1 ? 14 : 7; c.lineCap = "round"; c.beginPath(); c.moveTo(42, -12); c.bezierCurveTo(70, -8, 74, -30, 62 + tw * 0.4, -48); c.stroke(); }
          put("cat", 0, 0, 0); snore(time + h.ph); break;
        case "yarn":
          c.translate(0, y); c.strokeStyle = INK; c.lineWidth = 7; c.lineCap = "round"; c.beginPath(); c.moveTo(10, -3); for (q = 1; q < 7; q++) c.lineTo(10 + q * 14, -4 - Math.abs(Math.sin(q * 1.4 + x * 0.05)) * 7); c.stroke(); c.strokeStyle = "#ff7fb0"; c.lineWidth = 3; c.stroke();
          c.translate(0, -25); c.rotate(x / 25); c.translate(0, 25); put("yarn", 0, 0, 0); break;
        case "broom":
          c.translate(88, y - 10); var f = clamp((1.35 - ttc) / 0.5, 0, 1), ang = f < 1 ? (1 - f * f) * 1.5 : 0; if (f >= 1 && !calm) { var z = (0.85 - ttc) / 0.25; if (z > 0 && z < 1) ang = Math.sin(z * Math.PI) * 0.07; }
          c.rotate(ang + jig * 0.3); c.translate(-88, 10); put("broom", 0, 0, 0); break;
        case "pin": c.translate(0, y); put("pin", 3 - (Math.floor(time * 16) & 3), 0, -Math.abs(Math.sin(time * 9)) * (calm ? 0 : 2)); break;
        case "pan": c.translate(0, y); steam(time); c.rotate(jig); put("pan", 0, 0, 0); break;
        case "toaster": c.translate(0, y); c.rotate(jig); put("toaster", ttc < 1.0 && ttc > 0.55 || hurt < 0.4 ? 1 : 0, 0, 0); break;
        default: c.translate(0, y); c.rotate(jig); put(h.type, 0, 0, 0);
      }
      c.restore();
    }
    function steam(t) {
      for (var q = 0; q < 3; q++) for (var k = -1; k < 2; k++) {
        c.strokeStyle = q === 0 ? "#fffbe9" : q === 1 ? INK : "#ffffff"; c.lineWidth = q === 0 ? 18 : q === 1 ? 12 : 6; c.lineCap = "round"; c.beginPath();
        for (var j = 0; j <= 6; j++) { var yy = -38 - j * 8 - (k === 0 ? 7 : 0), xx = k * 17 + Math.sin(j * 1.1 + t * (calm ? 1 : 6) + k) * 5; if (j) c.lineTo(xx, yy); else c.moveTo(xx, yy); }
        c.stroke();
      }
    }
    function snore(t) {
      for (var k = 0; k < 2; k++) { var u = ((t * 0.5 + k * 0.5) % 1), s = 5 + u * 7, x = -56 - u * 18, y = -44 - u * 34; c.globalAlpha = 1 - u; c.strokeStyle = "#fffbe9"; c.lineWidth = 7; zed(x, y, s); c.strokeStyle = INK; c.lineWidth = 3; zed(x, y, s); }
      c.globalAlpha = 1;
    }
    function zed(x, y, s) { c.beginPath(); c.moveTo(x - s / 2, y - s / 2); c.lineTo(x + s / 2, y - s / 2); c.lineTo(x - s / 2, y + s / 2); c.lineTo(x + s / 2, y + s / 2); c.stroke(); }

    function pip(dt, state, rx, ry, cam) {
      var t = clock, x = rx - cam, dx = rx - lastX, sinceHit = t - hitAt, sinceD = t - dblAt;
      lastX = rx;
      if (run.mode === "fall" || (run.over && run.mode !== "run")) x = run.pitX - cam;
      if (run.mode === "rescue") x += (run.pitX - run.x) * Math.max(0, 1 - run.modeT * 2.4);
      /* springy squash */
      if (dt > 0) { sqv += (-sq * 420 - sqv * 22) * dt; sq += sqv * dt; }
      var amt = calm ? sq * 0.5 : sq; pose.sy = 1 + amt; pose.sx = 1 - amt * 0.75;
      pose.t = t; pose.vy = run.vy; pose.spin = 0; pose.hat = xmas; pose.tilt = 0;
      if (t > blinkAt) blinkAt = t + 2.2 + R() * 2.6;
      pose.blink = blinkAt - t > 0 && blinkAt - t < 0.11; pose.glad = t - gladAt < 0.8;
      var wind = clamp(run.v * run.mul / 500, 0.15, 1.2);
      if (state === "idle") { pose.mode = "idle"; wind = 0.25; pose.vy = 0; }
      else if (run.over) { pose.mode = run.grounded && run.mode === "run" && run.overT > 0.3 ? "dizzy" : "hit"; }
      else if (run.mode === "fall") pose.mode = "fall";
      else if (run.mode === "rescue") pose.mode = "ride";
      else if (sinceHit < 0.36) pose.mode = "hit";
      else if (run.grounded) {
        pose.mode = "run"; pose.vy = 0; pose.phase += dx / (75 + run.v * 0.14);
        if (!calm && Math.floor(pose.phase * 2) !== stepSide) { stepSide = Math.floor(pose.phase * 2); if (run.v > 330) part(0, rx - 16, -run.y - 2, -30, -24, 20, 0.3, 4.5, setFor(run.z.zone, run.z.lap).dust); }
      }
      else if (sinceD < 0.36) { pose.mode = "double"; pose.spin = calm ? 0 : (1 - Math.pow(1 - sinceD / 0.36, 2)) * TAU; }
      else pose.mode = run.vy > -60 ? "jump" : "fall";
      pose.wind = wind;
      /* blinking while safe after a hit */
      pose.alpha = 1;
      if (run.inv > 0 && !run.over && run.mode === "run") pose.alpha = calm ? 0.6 : Math.floor(run.inv * 11) % 2 ? 0.38 : 1;
      var y = -ry, floor = run.solid(rx) ? 0 : 999, k;
      for (k = 0; k < run.plats.length; k++) { var p = run.plats[k]; if (rx > p.x && rx < p.x + p.w && p.y <= ry + 4) floor = Math.min(floor, -p.y); }
      if (floor < 900 && run.mode === "run") shadow(x, clamp(26 - (floor - y) * 0.06, 9, 26), floor + 3, floor - y > 40 ? 1 : 0);
      if (run.magnet > 0) {
        c.strokeStyle = "rgba(255,216,74,.75)"; c.lineWidth = 3;
        for (k = 0; k < 2; k++) { var u = calm ? 0.4 + k * 0.4 : (t * 0.9 + k * 0.5) % 1; c.globalAlpha = Math.min(1, run.magnet) * (0.25 + u * 0.6); c.beginPath(); c.arc(x + 2, y - 45, 104 - u * 56, 0, TAU); c.stroke(); } c.globalAlpha = 1;
      }
      /* in a ditch he drops behind the near edge */
      if (run.mode === "fall" || run.over && run.mode !== "run") { c.save(); c.beginPath(); c.rect(x - 200, -view.up, 400, view.up + 60); c.clip(); PIP.draw(c, x, y, pose); c.restore(); }
      else { if (run.mode === "rescue") PIP.chute(c, x, y, t); PIP.draw(c, x, y, pose); }
      if (run.shield > 0) {
        var puls = calm ? 0 : Math.sin(t * 6) * 1.5, warn = run.shield < 3 && !calm && Math.floor(run.shield * 5) % 2;
        c.globalAlpha = warn ? 0.35 : 0.9; c.fillStyle = "rgba(143,224,90,.24)"; c.strokeStyle = "#2f8f45"; c.lineWidth = 6; c.beginPath(); c.ellipse(x + 2, y - 45, 49 + puls, 52 + puls, 0, 0, TAU); c.fill(); c.stroke(); c.strokeStyle = "#c9ff8f"; c.lineWidth = 3; c.stroke();
        c.strokeStyle = "rgba(255,255,255,.9)"; c.lineWidth = 5; c.lineCap = "round"; c.beginPath(); c.arc(x + 2, y - 45, 40, 3.6, 4.5); c.stroke(); c.globalAlpha = 1;
      }
    }

    function effects(dt, cam) {
      var k, p, u;
      for (k = 0; k < PN; k++) {
        p = parts[k]; if (!p.on) continue;
        p.t += dt; if (p.t >= p.life) { p.on = false; continue; }
        p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt; u = 1 - p.t / p.life;
        var x = p.x - cam; if (x < -20 || x > view.w + 20) continue;
        c.fillStyle = p.col;
        if (p.kind === 0) { c.globalAlpha = u * 0.85; c.beginPath(); c.arc(x, p.y, p.r * (1.3 - u * 0.5), 0, TAU); c.fill(); }
        else if (p.kind === 1) { c.globalAlpha = Math.min(1, u * 2); c.save(); c.translate(x, p.y); c.rotate(p.a); c.scale(p.r * 1.5 * (0.4 + u * 0.6), p.r * 1.5 * (0.4 + u * 0.6)); c.fill(STAR); c.strokeStyle = INK; c.lineWidth = 0.22; c.stroke(STAR); c.restore(); }
        else if (p.kind === 2) { c.globalAlpha = u; c.save(); c.translate(x, p.y); c.rotate(p.a); c.beginPath(); c.ellipse(0, 0, p.r * 1.5, p.r * 0.7, 0, 0, TAU); c.fill(); c.restore(); }
        else { c.globalAlpha = Math.min(1, u * 2); c.beginPath(); c.arc(x, p.y, p.r * u + 1.5, 0, TAU); c.fill(); }
      }
      c.globalAlpha = 1; c.textAlign = "center"; c.lineJoin = "round";
      for (k = 0; k < texts.length; k++) {
        p = texts[k]; if (!p.on) continue; p.t += dt; if (p.t > 0.9) { p.on = false; continue; }
        u = p.t / 0.9; var s = calm ? 1 : u < 0.15 ? 0.5 + u / 0.15 * 0.65 : 1.15 - Math.min(0.15, (u - 0.15)); c.globalAlpha = Math.min(1, (1 - u) * 3);
        c.save(); c.translate(p.x - cam + run.v * run.mul * p.t * 0.94, p.y - u * 34); c.scale(s, s); c.font = p.size === 34 ? F34 : p.size === 24 ? F24 : F21; c.strokeStyle = INK; c.lineWidth = 7; c.strokeText(p.s, 0, 0); c.fillStyle = p.col; c.fillText(p.s, 0, 0); c.restore();
      }
      c.globalAlpha = 1;
    }
    var FF = "px Unbounded, Outfit, 'Trebuchet MS', system-ui, sans-serif", F34 = "800 34" + FF, F24 = "800 24" + FF, F21 = "800 21" + FF;

    function weather(cam, x0, x1) {                 // snow over the field
      var n = calm ? 30 : 90, k, x, y; c.fillStyle = "#fff"; c.save(); c.beginPath(); c.rect(x0, -view.up, x1 - x0, view.up + 6); c.clip(); c.globalAlpha = 0.9; c.beginPath();
      for (k = 0; k < n; k++) {
        var r = flakes[k * 4 + 2], sp = calm ? 0.25 : 1; x = (flakes[k * 4] * (view.w + 60) - cam * (0.25 + r * 0.14) + Math.sin(clock * 0.9 + flakes[k * 4 + 3]) * 14) % (view.w + 60); if (x < 0) x += view.w + 60;
        y = (flakes[k * 4 + 1] * (view.up + 20) + clock * sp * (26 + r * 16)) % (view.up + 20); c.moveTo(x - 30 + r, y - view.up - 8); c.arc(x - 30, y - view.up - 8, r, 0, TAU);
      }
      c.fill(); c.restore();
    }
    function motes(cam, s) {                        // pollen, dust, flour
      if (calm) return; c.fillStyle = s.zone === 0 ? "rgba(255,255,220,.8)" : "rgba(255,240,200,.55)"; c.beginPath();
      for (var k = 0; k < 16; k++) { var x = (flakes[k * 4] * view.w * 1.1 - cam * 0.35 + Math.sin(clock * 0.5 + k) * 20) % (view.w + 20); if (x < 0) x += view.w + 20; var y = -60 - flakes[k * 4 + 1] * Math.min(view.up - 90, 420) + Math.sin(clock * 0.8 + k * 2) * 12, r = 1.2 + (k % 3) * 0.7; c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); }
      c.fill();
    }

    function draw(dt, state) {
      if (!run || !spr) return;
      if (state !== "pause") clock += dt; else dt = 0;
      var al = clamp(run.acc / K.DT, 0, 1), live = state === "run" || state === "over";
      var rx = live ? run.px + (run.x - run.px) * al : run.x, ry = live ? run.py + (run.y - run.py) * al : run.y;
      var cam = rx - view.pip, s = view.scale, k, w = view.w, time = run.time + (live && !run.over ? run.acc : 0);
      if (state === "idle") time = clock;
      c.setTransform(s, 0, 0, s, 0, view.up * s);
      if (shake > 0) { shake = Math.max(0, shake - dt * 3.2); c.translate(Math.sin(clock * 70) * 7 * shake * shake, Math.cos(clock * 83) * 6 * shake * shake); }

      /* which places can be seen, and where they meet */
      var z = run.z, edge = z.to * M - cam, back = z.from * M - cam, cur = setFor(z.zone, z.lap), split = w + 99, L = cur, Rr = cur, door = -1;
      if (edge < w + 90) { EN.zoneAt(z.to, zA); split = edge; Rr = setFor(zA.zone, zA.lap); door = zA.zone; }
      else if (back > -90 && z.from > 0) { EN.zoneAt(z.from - 1, zA); split = back; L = setFor(zA.zone, zA.lap); door = z.zone; }
      else if (z.from > 0 && back < -400) { EN.zoneAt(z.from - 1, zA); k = key(zA.zone, zA.lap); if (sets[k] && k !== key(z.zone, z.lap)) drop(k); }
      if ((z.to * M - rx) < 150 * M && state === "run") { EN.zoneAt(z.to, zA); ahead(zA.zone, zA.lap); }
      work();

      if (split > w) side(cur, cam, -30, w + 30);
      else { if (split > 0) side(L, cam, -30, split); if (split < w) side(Rr, cam, Math.max(-30, split), w + 30); }
      if (split < w + 90 && door >= 0) {
        if (!doors[door]) doors[door] = SC.door(door, view);
        k = doors[door]; c.drawImage(k.cv, split - k.w / 2, -k.up, k.w, k.h);
      }
      platforms(cam);
      for (k = 0; k < run.items.length; k++) item(run.items[k], cam);
      for (k = 0; k < run.haz.length; k++) hazard(run.haz[k], cam, rx, time);
      crumbs(cam);
      pip(dt, state, rx, ry, cam);
      effects(dt, cam);
      if (xmas) { if (split > w) { if (cur.zone === 0) weather(cam, -30, w + 30); } else { if (L.zone === 0) weather(cam, -30, split); if (Rr.zone === 0) weather(cam, split, w + 30); } }
      motes(cam, cur);
      if (run.v > 430 && live && !run.over && !calm) wind(cam);
      if (flash > 0) { flash = Math.max(0, flash - dt * 3); if (!calm) { c.globalAlpha = flash * 0.3; c.fillStyle = "#ff3b4e"; c.fillRect(-20, -view.up - 20, w + 40, 16 + 30 * flash); c.fillRect(-20, view.down - 26 * flash, w + 40, 60); c.fillRect(-20, -view.up, 14 + 24 * flash, view.h); c.fillRect(w - 24 * flash, -view.up, 60, view.h); c.globalAlpha = 1; } }
    }
    function side(s, cam, x0, x1) { c.save(); c.beginPath(); c.rect(x0, -view.up - 20, x1 - x0, view.h + 40); c.clip(); strips(s, cam); course(s, cam, x0, x1); c.restore(); }
    function wind(cam) {
      c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 3; c.lineCap = "round"; c.beginPath();
      for (var k = 0; k < 5; k++) { var x = view.w - ((cam * 1.7 + k * 410) % (view.w + 500)), y = -120 - ((k * 137) % 290); c.moveTo(x, y); c.lineTo(x + 60 + k * 14, y); }
      c.globalAlpha = clamp((run.v - 430) / 200, 0, 0.7); c.stroke(); c.globalAlpha = 1;
    }
    function crumbs(cam) {
      var s = spr.crumb[0];
      for (var k = 0; k < run.bits.length; k++) {
        var b = run.bits[k], x = b.x - cam; if (b.got || x < -30 || x > view.w + 30) continue;
        var y = -b.y + (calm ? 0 : Math.sin(clock * 4 + b.x * 0.02) * 3), tw = (clock * 0.8 + b.x * 0.0021) % 1;
        c.save(); c.translate(x, y); c.rotate(calm ? 0 : Math.sin(clock * 3 + b.x) * 0.22); c.drawImage(s.cv, s.x, s.y, s.w, s.h); c.restore();
        if (tw < 0.18 && !calm) { var r = Math.sin(tw / 0.18 * Math.PI) * 9; c.fillStyle = "#fff"; c.beginPath(); c.moveTo(x + 6, y - 7 - r); c.lineTo(x + 8, y - 9); c.lineTo(x + 6 + r, y - 7); c.lineTo(x + 8, y - 5); c.lineTo(x + 6, y - 7 + r); c.lineTo(x + 4, y - 5); c.lineTo(x + 6 - r, y - 7); c.lineTo(x + 4, y - 9); c.closePath(); c.fill(); }
      }
    }
    function item(b, cam) {
      var x = b.x - cam; if (b.got || x < -60 || x > view.w + 60) return;
      var y = -b.y + (calm ? 0 : Math.sin(clock * 3.4) * 6), k;
      c.fillStyle = "rgba(255,246,194,.35)"; c.beginPath(); c.arc(x, y, 40, 0, TAU); c.fill(); c.fillStyle = "rgba(255,246,194,.55)";
      c.save(); c.translate(x, y); if (!calm) c.rotate(clock * 0.8); for (k = 0; k < 8; k++) { c.rotate(TAU / 8); c.beginPath(); c.moveTo(-5, -34); c.lineTo(0, -54); c.lineTo(5, -34); c.fill(); } c.restore();
      put(b.kind, 0, x, y);
    }

    /* fills the cache so the first door is smooth even on slow phones */
    function warm() { if (queue.length === 0 && run) { EN.zoneAt(run.z.to, zA); ahead(zA.zone, zA.lap); } }

    return { view: view, resize: resize, attach: attach, event: event, draw: draw, warm: warm, calm: function () { return calm; }, sets: sets };
  }
  window.PipRender = { create: create };
})();

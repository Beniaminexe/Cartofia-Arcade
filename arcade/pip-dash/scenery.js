/*
  Pip Dash — the four places Pip runs through.
  Each place is a few wide strips painted once into off-screen canvases and then
  slid past at different speeds. Scenery has soft edges and calmer colours than
  the things Pip can touch. Later laps repaint the same strips by night and at
  sunset; in December they get snow, lights and wreaths.

  Drawing space of a strip: world units, y = 0 is the ground, up is negative.
*/
(function () {
  "use strict";
  var U = window.PipProps, INK = U.INK, P = U.P, L = U.L, R = U.R, E = U.E, TAU = Math.PI * 2;

  function rng(seed) { var a = seed >>> 0; return function () { a = (a + 0x6D2B79F5) >>> 0; var t = Math.imul(a ^ (a >>> 15), a | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function F(c, d, fill) { c.fillStyle = fill; c.fill(new Path2D(d)); }
  function box(c, x, y, w, h, r, fill) { c.fillStyle = fill; c.beginPath(); c.roundRect(x, y, w, h, r); c.fill(); }
  function pane(c, x, y, w, h, f) { c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); f(); c.restore(); }
  function dot(c, x, y, rx, ry, fill) { c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry == null ? rx : ry, 0, 0, TAU); c.fill(); }
  function grad(c, y0, y1, stops) { var g = c.createLinearGradient(0, y0, 0, y1); for (var i = 0; i < stops.length; i++) g.addColorStop(i / (stops.length - 1), stops[i]); return g; }
  function glow(c, x, y, r, rgb, a) { var g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(" + rgb + "," + a + ")"); g.addColorStop(1, "rgba(" + rgb + ",0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  /* a hill line that repeats every w units */
  function ridge(x, w, a, k, ph) { return a * (0.6 * Math.sin(x / w * TAU * k + ph) + 0.4 * Math.sin(x / w * TAU * (k + 2) + ph * 2.3)); }
  function hill(c, w, base, a, k, ph, fill, bottom) {
    c.beginPath(); c.moveTo(-60, bottom);
    for (var x = -60; x <= w + 160; x += 10) c.lineTo(x, base - ridge(x, w, a, k, ph));
    c.lineTo(w + 160, bottom); c.closePath(); c.fillStyle = fill; c.fill();
  }

  /* ------------------------------------------------------------ small things */
  function tree(c, x, y, s, a, b, hi, snow) {
    c.save(); c.translate(x, y); c.scale(s, s);
    F(c, "M-6 0L-4 -34H4L6 0Z", "#7c5236");
    dot(c, 0, -62, 34, 33, a); dot(c, -22, -44, 22, 20, a); dot(c, 22, -45, 23, 20, a);
    dot(c, -6, -70, 22, 19, b); dot(c, -22, -50, 13, 11, b); dot(c, 14, -52, 13, 10, b); dot(c, -12, -78, 9, 6, hi);
    if (snow) { F(c, "M-30 -74C-26 -98 22 -102 31 -72Q18 -80 10 -72Q0 -82 -10 -72Q-22 -82 -30 -74Z", "#fff"); F(c, "M-42 -50Q-36 -66 -22 -62Q-30 -52 -42 -50Z", "#fff"); }
    c.restore();
  }
  function fir(c, x, y, s, xmas, lit) {
    c.save(); c.translate(x, y); c.scale(s, s); box(c, -7, -18, 14, 18, 2, "#7c5236");
    var g = ["#2c7d4f", "#348c58", "#3e9c62"];
    for (var i = 0; i < 3; i++) F(c, "M0 " + (-118 + i * 4) + "L" + (-46 + i * 9) + " " + (-14 - i * 30) + "Q0 " + (-4 - i * 30) + " " + (46 - i * 9) + " " + (-14 - i * 30) + "Z", g[i]);
    if (xmas) { F(c, "M0 -120L-14 -88Q-6 -94 0 -86Q8 -94 14 -88Z", "#fff"); L(c, "M-40 -20Q-20 -10 0 -18M-32 -50Q-12 -42 4 -48", "#ffffff", 6); }
    if (lit) { var col = ["#ff5a5a", "#ffd84a", "#5ac8ff", "#ff8ad8"], pts = [-22, -24, 6, -20, 28, -28, -14, -52, 16, -50, -6, -76, 8, -84];
      L(c, "M-36 -34Q0 -12 34 -44M-24 -64Q0 -48 22 -70", "#ffe58a", 2.5);
      for (i = 0; i < pts.length; i += 2) { glow(c, pts[i], pts[i + 1], 12, "255,240,170", 0.6); dot(c, pts[i], pts[i + 1], 4.4, 4.4, col[(i / 2) % 4]); }
      F(c, star(0, -122, 12), "#ffd84a"); }
    c.restore();
  }
  function star(x, y, r) { var d = "M"; for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; d += (i ? "L" : "") + (x + Math.cos(a) * q).toFixed(1) + " " + (y + Math.sin(a) * q).toFixed(1); } return d + "Z"; }
  function bulbs(c, x0, x1, y, sag, n) {
    var col = ["#ff5a5a", "#ffd84a", "#5fd35b", "#5ac8ff", "#ff8ad8"];
    c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y); c.strokeStyle = "#3a5a45"; c.lineWidth = 3; c.stroke();
    for (var i = 1; i < n; i++) { var t = i / n, x = x0 + (x1 - x0) * t, yy = y + sag * 4 * t * (1 - t); glow(c, x, yy + 7, 22, "255,232,150", 0.55); dot(c, x, yy + 7, 5, 7, col[i % 5]); dot(c, x - 1.5, yy + 5, 1.6, 2.2, "#fff"); }
  }
  function wreath(c, x, y, r) {
    c.lineWidth = r * 0.42; c.strokeStyle = "#2c7d4f"; c.beginPath(); c.arc(x, y, r, 0, TAU); c.stroke();
    c.lineWidth = r * 0.16; c.strokeStyle = "#4fae62"; c.beginPath(); c.arc(x - 1, y - 2, r * 1.02, 0, TAU); c.stroke();
    for (var i = 0; i < 7; i++) dot(c, x + Math.cos(i * 0.9) * r, y + Math.sin(i * 0.9) * r, r * 0.11, r * 0.11, i % 2 ? "#ffd84a" : "#ff5a5a");
    F(c, "M" + x + " " + (y + r) + "l" + (-r * 0.5) + " " + (-r * 0.28) + "v" + (r * 0.6) + "ZM" + x + " " + (y + r) + "l" + (r * 0.5) + " " + (-r * 0.28) + "v" + (r * 0.6) + "Z", "#e8323f");
  }
  function cloud(c, s, col, sh) { c.save(); c.scale(s, s); dot(c, -44, -14, 34, 24, col); dot(c, -8, -32, 42, 34, col); dot(c, 36, -20, 36, 28, col); box(c, -78, -22, 152, 28, 14, col); box(c, -58, -4, 116, 10, 5, sh); c.restore(); }

  /* ----------------------------------------------------------------- places
     Each strip: w = length before it repeats, k = share of the ground speed,
     f(c, g) paints it, g = { rnd, up, down, xmas, lap }, lit(c, g) adds lights
     after a night has been laid over it. */
  var TINT = [null, { mul: "#5a5fae" }, { mul: "#ffbf9a" }];

  var PLACES = [];

  /* ================================================================ 1 field */
  PLACES[0] = {
    sky: function (c, w, up, lap, xmas) {
      var s = lap === 1 ? ["#141542", "#2b2a70", "#5c4a9c", "#c987ae"] : lap === 2 ? ["#5b5fc0", "#c77dbb", "#ff9e80", "#ffe0a0"] : xmas ? ["#5aa9e6", "#93cdf2", "#cfeafa", "#fff3df"] : ["#2f97ea", "#6cc3f7", "#b5e6fb", "#fff4cf"];
      c.fillStyle = grad(c, -Math.min(up, 900), -40, s); c.fillRect(0, -up, w, up + 10);
      var sx = w * 0.74, sy = -Math.min(up * 0.70, 640);
      if (lap === 1) {
        var r = rng(9), i; for (i = 0; i < 130; i++) dot(c, r() * w, -r() * up + -60, 0.8 + r() * 1.7, null, "rgba(255,248,220," + (0.35 + r() * 0.6) + ")");
        glow(c, sx, sy, 170, "210,215,255", 0.4); dot(c, sx, sy, 42, 42, "#fff6d8"); dot(c, sx - 12, sy - 8, 9, 8, "#ecdcb4"); dot(c, sx + 14, sy + 10, 12, 10, "#ecdcb4"); dot(c, sx + 9, sy - 20, 5, 5, "#ecdcb4");
      } else {
        if (lap === 2) sy = -240;
        glow(c, sx, sy, 420, "255,250,225", 0.5); c.save(); c.translate(sx, sy);
        for (var k = 0; k < 14; k++) { c.rotate(TAU / 14); F(c, "M-13 -66L0 -230L13 -66Z", "rgba(255,250,215,0.16)"); }
        c.restore(); dot(c, sx, sy, 48, 48, "#ffe27a"); dot(c, sx, sy, 39, 39, "#fff0a8");
      }
    },
    cloud: function (lap) { return lap === 1 ? ["#6a66ad", "#55529a"] : lap === 2 ? ["#ffe3cf", "#f7b9a6"] : ["#ffffff", "#d9effb"]; },
    strips: [
      { w: 1500, k: 0.09, top: 330, f: function (c, g) {
        var x, sn = g.xmas;
        hill(c, 1500, -178, 46, 2, 0.6, sn ? "#dcebf5" : "#a9ddd0", 10);
        hill(c, 1500, -138, 36, 3, 2.2, sn ? "#cfe3ef" : "#8fd0a4", 10);
        /* patchwork of fields */
        c.save(); c.beginPath(); c.moveTo(-60, 10); for (x = -60; x <= 1660; x += 10) c.lineTo(x, -96 - ridge(x, 1500, 26, 2, 4)); c.lineTo(1660, 10); c.closePath(); c.clip();
        c.fillStyle = sn ? "#eef6fb" : "#86cb6e"; c.fillRect(-60, -300, 1720, 320);
        var cols = sn ? ["#e2eef6", "#d6e6f1", "#f4f9fc", "#dfeaf2"] : ["#e9d873", "#a8d86a", "#74bf66", "#d8c765"];
        for (var i = 0; i < 12; i++) { x = i * 125; F(c, "M" + x + " 10L" + (x + 34) + " -150H" + (x + 128) + "L" + (x + 125) + " 10Z", cols[i % 4]);
          for (var j = 1; j < 5; j++) L(c, "M" + (x + j * 25) + " 10L" + (x + 34 + j * 19) + " -150", "rgba(70,120,60," + (sn ? 0.08 : 0.16) + ")", 3); }
        c.restore();
        [90, 380, 640, 960, 1330].forEach(function (x, i) { if (sn) fir(c, x, -78, 0.42, true); else tree(c, x, -76, 0.42, "#5aa869", "#74bd78", "#98d58f"); if (i % 2) tree(c, x + 34, -72, 0.34, "#5aa869", "#74bd78", "#98d58f", sn); });
        /* windmill (its sails are drawn live) */
        F(c, "M1086 -92L1096 -190H1124L1134 -92Z", "#fff3dc"); F(c, "M1110 -190H1124L1134 -92H1114Z", "#e6d3b8"); F(c, "M1090 -188Q1110 -226 1130 -188Z", "#d9604c"); box(c, 1103, -116, 14, 24, 7, "#a3694a"); dot(c, 1110, -156, 5, 6, "#8ab8d8");
      } },
      { w: 1700, k: 0.24, top: 330, f: function (c, g) {
        var sn = g.xmas;
        hill(c, 1700, -92, 24, 2, 1.2, sn ? grad(c, -130, 0, ["#f7fbff", "#c9dfee"]) : grad(c, -130, 0, ["#86d160", "#4ea64e"]), 10);
        /* the farm */
        c.save(); c.translate(420, -98); c.scale(1.15, 1.15);
        box(c, 86, -118, 40, 124, 6, "#d3dce6"); box(c, 110, -118, 16, 124, 4, "#b4c0cd"); F(c, "M84 -114Q106 -152 128 -114Z", "#d9604c"); [-90, -62, -34].forEach(function (y) { box(c, 86, y, 40, 4, 0, "#a5b2c0"); });
        F(c, "M-72 4V-66L-44 -104H42L70 -66V4Z", "#cf5745"); F(c, "M-84 -60L-48 -110H46L82 -60L68 -58L40 -96H-42L-70 -58Z", sn ? "#fff" : "#8e3a35");
        box(c, -24, -52, 48, 56, 2, "#fbe9d2"); L(c, "M-24 -52L24 4M24 -52L-24 4M0 -52V4M-24 -52H24V4H-24Z", "#cf5745", 5); box(c, -10, -88, 20, 18, 3, "#6b2f2c");
        box(c, -190, -58, 92, 62, 2, "#fff1d8"); F(c, "M-202 -54L-172 -96H-116L-86 -54Z", sn ? "#fff" : "#d98a4e"); box(c, -136, -104, 14, 30, 1, "#a95c45"); box(c, -152, -34, 20, 38, 3, "#7a4a35"); box(c, -182, -42, 20, 18, 2, "#8fd0ee"); box(c, -124, -42, 18, 18, 2, "#8fd0ee");
        c.restore();
        [40, 128, 700, 790, 1010, 1130, 1420, 1540, 1630].forEach(function (x, i) { var y = -78 - ridge(x, 1700, 24, 2, 1.2) + 10, s = 0.75 + (i * 37 % 10) / 22; if (sn && i % 2 === 0) fir(c, x, y, s, true, i === 4); else tree(c, x, y, s, "#3f9650", "#58ad5a", "#86cd6d", sn); });
        /* hay rolls */
        [880, 945, 1260].forEach(function (x) { var y = -76 - ridge(x, 1700, 24, 2, 1.2); dot(c, x, y - 12, 21, 20, "#e0b552"); dot(c, x - 4, y - 13, 15, 15, "#f3d27a"); L(c, "M" + (x - 12) + " " + (y - 13) + "a8 8 0 1 1 8 8", "#c99a3a", 2.5); if (sn) F(c, "M" + (x - 20) + " " + (y - 18) + "Q" + x + " " + (y - 42) + " " + (x + 20) + " " + (y - 18) + "Q" + x + " " + (y - 28) + " " + (x - 20) + " " + (y - 18) + "Z", "#fff"); });
      }, lit: function (c) { c.save(); c.translate(420, -98); c.scale(1.15, 1.15); [[-172, -33], [-115, -33], [0, -79]].forEach(function (q) { glow(c, q[0], q[1], 46, "255,214,110", 0.8); box(c, q[0] - 9, q[1] - 8, 18, 16, 2, "#ffe48a"); }); c.restore(); } },
      { w: 1440, k: 0.52, top: 190, haze: "rgba(206,240,200,.14)", f: function (c, g) {
        var sn = g.xmas, x, i, r = g.rnd;
        /* rail fence */
        for (x = 0; x < 1440; x += 120) { box(c, x - 6, -92, 13, 96, 4, "#c79a68"); box(c, x + 2, -92, 5, 96, 3, "#a87c4d"); if (sn) box(c, x - 8, -97, 17, 9, 4, "#fff"); }
        [-76, -46].forEach(function (y) { for (x = 0; x < 1440; x += 120) { F(c, "M" + (x - 8) + " " + (y + 3) + "L" + (x + 122) + " " + (y - 2) + "V" + (y + 9) + "L" + (x - 8) + " " + (y + 14) + "Z", "#d9ae7a"); L(c, "M" + x + " " + (y + 13) + "L" + (x + 122) + " " + (y + 8), "#b0834f", 3); if (sn) L(c, "M" + (x + 4) + " " + (y + 2) + "L" + (x + 116) + " " + (y - 2), "#fff", 5); } });
        /* potato rows in flower, sunflowers at the fence */
        if (!sn) [205, 260, 830, 1190, 1240].forEach(function (x, i) { var h = 128 + (i * 29) % 34; L(c, "M" + x + " 0Q" + (x + 6) + " " + (-h / 2) + " " + x + " " + (-h), "#4d9a45", 6); F(c, "M" + x + " " + (-h * 0.45) + "q22 -20 34 -4q-16 14 -34 4ZM" + x + " " + (-h * 0.6) + "q-22 -18 -34 -2q16 13 34 2Z", "#5cab4e"); c.save(); c.translate(x, -h); for (var k = 0; k < 12; k++) { c.rotate(TAU / 12); dot(c, 0, -20, 6, 12, k % 2 ? "#ffd24a" : "#ffc02e"); } dot(c, 0, 0, 13, 13, "#8a5a34"); dot(c, -3, -3, 7, 7, "#a87343"); c.restore(); });
        else { [250, 1210].forEach(function (x) { fir(c, x, 0, 1.45, true, x < 600); }); snowman(c, 820, 0); }
        for (i = 0; i < 30; i++) { x = i * 48; var s = 0.85 + r() * 0.35; c.save(); c.translate(x, 6); c.scale(s, s);
          dot(c, -18, -16, 19, 15, sn ? "#cfe2ee" : "#3b8f47"); dot(c, 16, -18, 20, 16, sn ? "#c3dae9" : "#35863f"); dot(c, 0, -27, 21, 17, sn ? "#e6f1f8" : "#4da64f"); dot(c, -7, -32, 9, 6, sn ? "#fff" : "#7cc765");
          if (!sn && i % 3 === 0) { dot(c, 8, -38, 5, 5, "#fff"); dot(c, 8, -38, 2, 2, "#ffd24a"); dot(c, -14, -26, 4, 4, "#f1dcff"); } c.restore(); }
      } }
    ],
    ground: function (c, g) {
      var w = g.w, r = g.rnd, i, x, y, sn = g.xmas;
      c.fillStyle = grad(c, 0, Math.max(200, g.down), ["#9a6238", "#7d4b2e", "#5a3528"]); c.fillRect(0, 0, w, g.down);
      for (i = 0; i < 46; i++) { x = r() * w; y = 44 + r() * (g.down - 50); dot(c, x, y, 7 + r() * 16, 2.5 + r() * 2.5, "rgba(56,28,22,0.22)"); }
      for (i = 0; i < 40; i++) { x = r() * w; y = 40 + r() * (g.down - 46); dot(c, x, y, 2 + r() * 3, null, "rgba(255,214,160,0.35)"); }
      /* potatoes, carrots and stones in the soil */
      for (i = 0; i < 15; i++) { x = 50 + i * w / 15 + r() * 40; y = 66 + r() * Math.max(20, g.down - 110); c.save(); c.translate(x, y); c.rotate(r() * 2 - 1); var kd = i % 5;
        if (kd < 3) { dot(c, 0, 0, 22, 15, "#4c2b22"); dot(c, 0, -1, 19, 12.5, "#d8a566"); dot(c, -4, -4, 10, 5, "#edc58c"); dot(c, 8, 2, 1.8, 1.5, "#a87440"); dot(c, -9, 3, 1.8, 1.5, "#a87440"); }
        else if (kd === 3) { dot(c, 0, 0, 16, 11, "#4c2b22"); dot(c, 0, -1, 13.5, 9, "#a99a9c"); dot(c, -3, -4, 6, 3, "#cbbfbf"); }
        else { L(c, "M-14 0q5 -8 10 0t10 0t9 -1", "#4c2b22", 10); L(c, "M-14 0q5 -8 10 0t10 0t9 -1", "#f09a9a", 6); }
        c.restore(); }
      if (!sn) for (i = 0; i < 6; i++) { x = 130 + i * w / 6; F(c, "M" + (x - 9) + " 14H" + (x + 9) + "Q" + (x + 5) + " 46 " + x + " 58Q" + (x - 5) + " 46 " + (x - 9) + " 14Z", "#4c2b22"); F(c, "M" + (x - 6) + " 14H" + (x + 6) + "Q" + (x + 3) + " 42 " + x + " 52Q" + (x - 3) + " 42 " + (x - 6) + " 14Z", "#ff8c3a"); L(c, "M" + (x - 4) + " 28h5M" + (x + 1) + " 36h3", "#d96a1e", 2); }
      /* turf */
      c.beginPath(); c.moveTo(0, -1); c.lineTo(w, -1); c.lineTo(w, 20); for (x = w; x > 0; x -= 32) c.quadraticCurveTo(x - 16, 44, x - 32, 20); c.closePath(); c.fillStyle = "#43261f"; c.fill();
      c.beginPath(); c.moveTo(0, -1); c.lineTo(w, -1); c.lineTo(w, 16); for (x = w; x > 0; x -= 32) c.quadraticCurveTo(x - 16, 39, x - 32, 16); c.closePath(); c.fillStyle = sn ? "#d3e6f3" : "#55ad3f"; c.fill();
      c.beginPath(); c.moveTo(0, -1); c.lineTo(w, -1); c.lineTo(w, 8); for (x = w; x > 0; x -= 32) c.quadraticCurveTo(x - 16, 22, x - 32, 8); c.closePath(); c.fillStyle = sn ? "#ffffff" : "#8ed84f"; c.fill();
      box(c, 0, -4, w, 5, 0, INK); if (!sn) box(c, 0, 1, w, 3.5, 0, "#c0f078");
      for (i = 0; i < 26; i++) { x = (i + r() * 0.8) * w / 26; L(c, "M" + x + " -2q-3 -8 -7 -10M" + (x + 4) + " -2v-13M" + (x + 8) + " -2q3 -8 8 -9", INK, 6); L(c, "M" + x + " -1q-3 -8 -7 -10M" + (x + 4) + " -1v-13M" + (x + 8) + " -1q3 -8 8 -9", sn ? "#fff" : "#7ccb48", 3); }
    },
    pit: function (c, g) { c.fillStyle = grad(c, 0, g.down, ["#6b4030", "#4a2b26", "#2c1a20"]); c.fillRect(0, 0, g.w, g.down); for (var x = 0; x < g.w; x += 46) dot(c, x + 20, 26 + (x * 7 % 13), 20, 9, "rgba(30,14,16,.3)"); },
    water: "#4fb8ee", dust: "#d8b07a", edge: "#7d4b2e"
  };
  function snowman(c, x, y) {
    c.save(); c.translate(x, y); dot(c, 0, -28, 36, 34, "#fff"); dot(c, 8, -24, 26, 26, "#e3eef6"); dot(c, 0, -78, 26, 25, "#fff"); dot(c, 6, -74, 18, 18, "#eaf2f8"); dot(c, 0, -116, 20, 19, "#fff");
    F(c, "M-24 -98Q0 -86 24 -98L22 -90Q0 -78 -22 -90Z", "#e8323f"); box(c, 8, -94, 10, 28, 3, "#e8323f"); F(c, "M2 -116L-26 -110L2 -108Z", "#ff9a2e"); dot(c, -8, -122, 2.8, 3.2, "#3b3048"); dot(c, 6, -122, 2.8, 3.2, "#3b3048"); [-84, -72, -40].forEach(function (y) { dot(c, -2, y, 3, 3, "#3b3048"); });
    box(c, -24, -138, 48, 7, 3, "#4b4660"); box(c, -15, -162, 30, 26, 3, "#4b4660"); box(c, -15, -144, 30, 6, 0, "#e8323f"); L(c, "M24 -84L52 -104M44 -98l4 -14M-24 -80L-52 -92", "#8a6246", 5); c.restore();
  }

  /* ================================================================= 2 barn */
  PLACES[1] = {
    strips: [
      { w: 1320, k: 0.20, top: 9999, solid: 1, f: function (c, g) {
        var w = 1320, up = g.up, x, y, i, r = g.rnd;
        c.fillStyle = grad(c, -Math.min(up, 900), 0, ["#6e3a35", "#93503f", "#b0684b"]); c.fillRect(0, -up, w, up + 10);
        for (x = 0; x < w; x += 55) { box(c, x, -up, 3.5, up, 0, "rgba(70,28,30,.32)"); box(c, x + 4, -up, 2.5, up, 0, "rgba(255,196,140,.13)"); for (i = 0; i < 5; i++) { y = -r() * Math.min(up, 1000); L(c, "M" + (x + 16 + r() * 20) + " " + y + "q4 24 0 46", "rgba(70,28,30,.16)", 3); } }
        /* windows onto the day outside */
        [230, 890].forEach(function (x) { var sky = g.lap === 1 ? ["#1d1f59", "#4b4a96"] : g.lap === 2 ? ["#d983b2", "#ffc48c"] : ["#7fd0fa", "#e6f8ff"];
          box(c, x - 74, -330, 148, 142, 8, "#7a4031"); c.fillStyle = grad(c, -318, -200, sky); c.fillRect(x - 62, -318, 124, 118); pane(c, x - 62, -318, 124, 118, function () { if (g.lap !== 1) { dot(c, x - 20, -212, 56, 32, g.xmas ? "#eef6fb" : "#a6d977"); dot(c, x + 44, -206, 50, 32, g.xmas ? "#dceaf4" : "#86c765"); } else { dot(c, x + 28, -290, 11, 11, "#fff3c8"); dot(c, x - 24, -270, 2, 2, "#fff"); dot(c, x - 40, -300, 2, 2, "#fff"); dot(c, x, -200, 80, 26, "#35507a"); } });
          box(c, x - 5, -318, 10, 118, 0, "#e3b07c"); box(c, x - 62, -264, 124, 10, 0, "#e3b07c"); c.strokeStyle = "#e3b07c"; c.lineWidth = 11; c.strokeRect(x - 66, -322, 132, 126); if (g.xmas) wreath(c, x, -258, 27); });
        /* cross beams, then the roof */
        [-150, -400].forEach(function (y) { box(c, 0, y, w, 28, 0, "#8b4b38"); box(c, 0, y, w, 6, 0, "#c07d56"); box(c, 0, y + 24, w, 5, 0, "rgba(60,24,28,.35)"); });
        if (up > 440) { for (x = 0; x < w; x += 330) { L(c, "M" + x + " -402L" + (x + 165) + " -640L" + (x + 330) + " -402M" + (x + 165) + " -640V-402", "#7d4335", 22); L(c, "M" + (x + 4) + " -410L" + (x + 160) + " -634", "#b06f4e", 5); } box(c, 0, -660, w, 30, 0, "#8b4b38"); box(c, 0, -660, w, 6, 0, "#c07d56");
          c.fillStyle = grad(c, -Math.max(up, 700), -660, ["#3f2229", "#5f3233"]); c.fillRect(0, -up, w, up - 660); for (x = 0; x < w; x += 110) L(c, "M" + x + " -660L" + (x + 60) + " " + (-up), "rgba(30,12,20,.4)", 8); }
      }, lit: function (c, g) {
        if (g.lap === 1) return;
        c.save(); c.globalCompositeOperation = "screen";
        [230, 890].forEach(function (x) { var q = c.createLinearGradient(x, -300, x + 230, 0); q.addColorStop(0, "rgba(255,226,150,.42)"); q.addColorStop(1, "rgba(255,210,130,.05)"); c.fillStyle = q; c.fill(new Path2D("M" + (x - 60) + " -318H" + (x + 62) + "L" + (x + 330) + " 0H" + (x + 120) + "Z")); }); c.restore();
      }, always: 1 },
      { w: 1500, k: 0.42, top: 9999, haze: "rgba(176,104,75,.16)", f: function (c, g) {
        var x, i;
        /* hay loft */
        box(c, 60, -262, 440, 20, 4, "#9c5a40"); box(c, 60, -262, 440, 5, 3, "#d3946a"); [80, 470].forEach(function (x) { box(c, x, -244, 20, 250, 2, "#8c4d39"); box(c, x, -244, 6, 250, 2, "#b9734f"); });
        F(c, "M96 -262Q110 -346 190 -336Q240 -386 310 -344Q396 -356 440 -262Z", "#d9a441"); F(c, "M120 -264Q150 -330 206 -322Q250 -362 304 -328Q340 -330 372 -300Q280 -318 236 -290Q176 -306 120 -264Z", "#efc665"); for (i = 0; i < 16; i++) L(c, "M" + (130 + i * 19) + " " + (-272 - (i * 31 % 44)) + "l14 -7", "#b9822c", 3);
        /* ladder */
        L(c, "M400 4L372 -262M446 4L418 -262", "#a86a48", 9); for (i = 0; i < 8; i++) L(c, "M" + (399 - i * 3.4) + " " + (-18 - i * 31) + "h46", "#c98b61", 7);
        /* a cow in her stall */
        box(c, 640, -196, 290, 200, 0, "#7a4234"); box(c, 640, -196, 290, 12, 0, "#9c5a40"); cow(c, 785, -112);
        for (i = 0; i < 4; i++) { box(c, 634, -92 + i * 25, 302, 15, 3, "#b26f4d"); box(c, 634, -92 + i * 25, 302, 4, 2, "#d99a70"); } box(c, 628, -210, 22, 214, 3, "#94533e"); box(c, 922, -210, 22, 214, 3, "#94533e"); L(c, "M650 -8L922 -84", "#a5644a", 13);
        /* tools on the wall */
        box(c, 1040, -226, 220, 12, 3, "#8c4d39"); L(c, "M1070 -222V-70", "#b9835a", 9); L(c, "M1056 -70V-50Q1070 -40 1084 -50V-70M1070 -70V-32M1055 -70H1085", "#94a0b4", 6); L(c, "M1130 -222V-84", "#b9835a", 9); F(c, "M1114 -90H1146V-56Q1130 -34 1114 -56Z", "#94a0b4"); L(c, "M1192 -200a20 20 0 1 0 26 0", "#a4afc1", 9);
        /* milk churns and sacks */
        [1300, 1352].forEach(function (x) { box(c, x - 20, -62, 42, 66, 10, "#9aa9bd"); box(c, x - 13, -86, 28, 28, 5, "#b4c1d2"); box(c, x - 17, -91, 36, 9, 4, "#8493a8"); box(c, x - 14, -56, 8, 52, 4, "#c8d3e0"); });
        F(c, "M540 4Q528 -40 548 -62Q568 -72 588 -62Q610 -40 598 4Z", "#c9a273"); F(c, "M552 -62Q548 -80 568 -78Q590 -80 584 -62Z", "#b58c5c"); L(c, "M550 -62H586", "#8f6a43", 5);
        if (g.xmas) { bulbs(c, 60, 500, -238, 22, 9); bulbs(c, 640, 930, -200, 18, 7); bulbs(c, 1040, 1270, -224, 16, 6); }
        /* hanging lamps, for tall screens */
        [560, 1180].forEach(function (x) { L(c, "M" + x + " " + (-g.up) + "V-470", "#59302c", 5); lampShade(c, x, -470, "#8a3d36"); });
      }, lit: function (c, g) { if (g.up > 500) [560, 1180].forEach(function (x) { glow(c, x, -440, 170, "255,214,120", 0.5); dot(c, x, -444, 13, 11, "#fff2b8"); }); }, always: 1 },
      { w: 900, k: 0.70, top: 9999, f: function (c, g) {
        box(c, 330, -g.up, 34, g.up + 4, 0, "#83432f"); box(c, 330, -g.up, 9, g.up + 4, 0, "#a9623f"); box(c, 358, -g.up, 6, g.up + 4, 0, "#642f27");
        L(c, "M347 -330L438 -420M347 -330L256 -420", "#83432f", 20); L(c, "M341 -334L252 -422", "#a9623f", 5); box(c, 320, -20, 54, 24, 4, "#6f3829");
        F(c, "M470 4Q520 -40 590 -26Q650 -52 720 4Z", "#c8923a"); F(c, "M490 2Q530 -30 590 -18Q630 -34 670 -10Q600 -14 560 -4Z", "#e3b352");
      } }
    ],
    ground: function (c, g) {
      var w = g.w, r = g.rnd, i, x, y, row;
      c.fillStyle = "#4b3a48"; c.fillRect(0, 0, w, g.down);
      for (row = 0, y = 34; y < g.down; y += 42, row++) for (x = -(row % 2) * 40; x < w; x += 80) { box(c, x + 3, y + 3, 74, 36, 9, ["#8d7a84", "#7f6d79", "#9a8790"][(x / 40 + row * 2 + 9 | 0) % 3]); box(c, x + 9, y + 7, 40, 6, 3, "rgba(255,235,220,.22)"); }
      box(c, 0, 0, w, 32, 0, "#a5663f"); box(c, 0, 22, w, 10, 0, "#80492f"); box(c, 0, 31, w, 4, 0, INK);
      for (x = 0; x < w; x += 200) { box(c, x, 0, 4, 32, 0, INK); dot(c, x + 12, 12, 2.6, 2.6, "#63382a"); dot(c, x - 8, 12, 2.6, 2.6, "#63382a"); L(c, "M" + (x + 40) + " 14h50M" + (x + 110) + " 20h40", "#8a5233", 2.5); }
      /* straw */
      box(c, 0, -4, w, 5, 0, INK); c.beginPath(); c.moveTo(0, 0); c.lineTo(w, 0); c.lineTo(w, 8); for (x = w; x > 0; x -= 25) c.quadraticCurveTo(x - 12, 8 + (x * 7 % 12), x - 25, 8); c.closePath(); c.fillStyle = "#f3c757"; c.fill(); box(c, 0, 1, w, 3, 0, "#ffe89b");
      for (i = 0; i < 40; i++) { x = (i + r()) * w / 40; var d = "M" + x + " 2l" + (r() * 18 - 9).toFixed(1) + " " + (-6 - r() * 7).toFixed(1); L(c, d, INK, 6); L(c, d, "#ffdf80", 3); L(c, "M" + (x + 8) + " 6l" + (r() * 16 - 8).toFixed(1) + " " + (8 + r() * 8).toFixed(1), "#e0ab3c", 3); }
    },
    pit: function (c, g) { c.fillStyle = grad(c, 0, g.down, ["#5a3a3c", "#38242f", "#1f1524"]); c.fillRect(0, 0, g.w, g.down); for (var x = 0; x < g.w; x += 92) { L(c, "M" + (x + 14) + " 40L" + (x + 64) + " " + g.down, "rgba(20,8,16,.5)", 12); } },
    dust: "#e8c67e", edge: "#80492f"
  };
  function lampShade(c, x, y, col) { F(c, "M" + (x - 9) + " " + y + "H" + (x + 9) + "L" + (x + 40) + " " + (y + 28) + "H" + (x - 40) + "Z", col); box(c, x - 40, y + 26, 80, 6, 3, "rgba(255,255,255,.35)"); }
  function cow(c, x, y) {
    c.save(); c.translate(x, y); F(c, "M-60 64V-6Q-40 -40 20 -34Q96 -40 104 4V64Z", "#efe4dc"); F(c, "M34 -35Q96 -40 104 4V22Q56 24 34 -4Z", "#5b4353");
    F(c, "M-44 -44Q-70 -56 -78 -38Q-62 -26 -46 -32ZM24 -44Q50 -56 58 -38Q42 -26 26 -32Z", "#d9a79c"); F(c, "M-34 -52Q-44 -66 -32 -74Q-28 -62 -22 -56ZM14 -52Q24 -66 12 -74Q8 -62 2 -56Z", "#f3dfb4");
    F(c, "M-42 -40Q-40 -60 -10 -60Q20 -60 22 -40Q26 -10 14 14H-34Q-46 -10 -42 -40Z", "#f7efe9"); F(c, "M-42 -40Q-40 -58 -20 -60Q-12 -40 -24 -20Q-36 -16 -43 -24Z", "#5b4353"); dot(c, -10, 10, 30, 19, "#f0b9ae"); dot(c, -20, 8, 4, 5, "#b9756e"); dot(c, 1, 8, 4, 5, "#b9756e"); dot(c, -25, -26, 4.5, 5.5, "#2f2436"); dot(c, 6, -26, 4.5, 5.5, "#2f2436"); dot(c, -24, -28, 1.6, 1.6, "#fff"); dot(c, 7, -28, 1.6, 1.6, "#fff");
    L(c, "M-26 20Q-10 28 6 20", "#b9756e", 3); c.restore();
  }

  /* ============================================================ 3 farmhouse */
  PLACES[2] = {
    strips: [
      { w: 1200, k: 0.20, top: 9999, solid: 1, f: function (c, g) {
        var w = 1200, up = g.up, x, y, i;
        c.fillStyle = grad(c, -Math.min(up, 900), 0, ["#7fc4b2", "#a4dbc4", "#bfe7cf"]); c.fillRect(0, -up, w, up + 10);
        for (x = 0; x < w; x += 80) box(c, x, -up, 40, up, 0, "rgba(255,255,255,.15)");
        for (y = -150, i = 0; y > -Math.min(up, 1040); y -= 58, i++) for (x = (i % 2) * 40 + 20; x < w; x += 80) { F(c, "M" + x + " " + y + "q-11 -9 -8 -21q14 4 8 21ZM" + x + " " + y + "q11 -9 8 -21q-14 4 -8 21Z", "rgba(47,140,116,.30)"); dot(c, x, y + 4, 3, 3, "rgba(255,150,110,.5)"); }
        box(c, 0, -118, w, 126, 0, "#f6ecd8"); box(c, 0, -126, w, 13, 0, "#fffaf0"); box(c, 0, -114, w, 4, 0, "#d9c8a8"); for (x = 10; x < w; x += 100) { box(c, x, -98, 80, 74, 5, "#e6d8bc"); box(c, x + 5, -93, 70, 64, 4, "#f1e5cd"); } box(c, 0, -16, w, 24, 0, "#dccbaa");
        box(c, 0, -432, w, 12, 0, "#fff7e4"); box(c, 0, -421, w, 4, 0, "rgba(40,90,80,.25)");
        if (up > 440) [130, 420, 720, 1010].forEach(function (x, i) { picture(c, x, -540 - (i % 2) * 40, 92, 74, i + 2); });
        if (up > 700) { c.fillStyle = "#e9dcc0"; c.fillRect(0, -up, w, up - 850); box(c, 0, -856, w, 20, 0, "#c9966b"); for (x = 40; x < w; x += 300) box(c, x, -up, 46, up - 850, 0, "#b98358"); }
      } },
      { w: 1720, k: 0.42, top: 9999, haze: "rgba(214,238,222,.24)", f: function (c, g) {
        var x, i, sky = g.lap === 1 ? ["#1d1f59", "#4b4a96"] : g.lap === 2 ? ["#d983b2", "#ffc48c"] : ["#7fd0fa", "#e6f8ff"];
        /* window with curtains */
        box(c, 80, -356, 226, 210, 6, "#fffaf0"); c.fillStyle = grad(c, -340, -165, sky); c.fillRect(94, -342, 198, 180);
        pane(c, 94, -342, 198, 180, function () { if (g.lap === 1) { dot(c, 230, -300, 16, 16, "#fff3c8"); [120, 160, 200, 250].forEach(function (x, i) { dot(c, x, -320 + i * 17, 2, 2, "#fff"); }); dot(c, 140, -170, 80, 40, "#3d5a80"); dot(c, 250, -164, 86, 42, "#35507a"); } else { cloudAt(c, 220, -290, 0.42); dot(c, 140, -170, 80, 40, g.xmas ? "#f4fafd" : "#9bd56c"); dot(c, 250, -164, 86, 42, g.xmas ? "#dfecf5" : "#7ec45e"); if (g.xmas) { fir(c, 150, -186, 0.42, true); fir(c, 262, -186, 0.5, true); } else tree(c, 160, -190, 0.55, "#4f9f58", "#66b768", "#98d58f"); } });
        c.fillStyle = "#fffaf0"; c.fillRect(80, -162, 226, 16);
        box(c, 188, -346, 10, 190, 0, "#fffaf0"); box(c, 94, -262, 200, 9, 0, "#fffaf0"); box(c, 66, -156, 254, 15, 5, "#e8d9b8"); box(c, 46, -376, 294, 12, 6, "#b98358");
        F(c, "M56 -368H136Q132 -262 78 -152H56Z", "#e8705f"); F(c, "M330 -368H250Q254 -262 308 -152H330Z", "#e8705f"); L(c, "M76 -364Q80 -262 66 -160M102 -364Q100 -290 80 -220M310 -364Q306 -262 320 -160M284 -364Q286 -290 306 -220", "#c4503f", 5); box(c, 56, -372, 274, 16, 6, "#f28a76");
        /* fireplace */
        box(c, 470, -190, 250, 194, 0, "#c9705a"); for (i = 0; i < 9; i++) for (x = 0; x < 5; x++) box(c, 474 + x * 49 + (i % 2 ? 0 : 6), -186 + i * 21, 42, 16, 3, (x + i) % 3 ? "#d68872" : "#e09a84"); box(c, 530, -122, 130, 126, 12, "#3a2230"); F(c, "M552 0Q548 -34 572 -44Q574 -72 596 -88Q604 -66 620 -52Q642 -36 636 0Z", "#ff8a2e"); F(c, "M570 0Q568 -26 584 -34Q592 -48 598 -58Q606 -40 616 -30Q624 -16 618 0Z", "#ffd84a"); box(c, 544, -10, 104, 13, 6, "#7a4a35"); box(c, 452, -208, 286, 22, 5, "#b98358"); box(c, 452, -208, 286, 6, 3, "#dcaa7c");
        /* on the mantel */
        box(c, 566, -266, 58, 58, 26, "#8a5a3e"); dot(c, 595, -238, 21, 21, "#fff7e4"); L(c, "M595 -238V-252M595 -238L604 -232", "#4b3040", 3.5); F(c, "M486 -208Q480 -240 498 -246Q516 -240 510 -208Z", "#5aa9c9"); [488, 498, 509].forEach(function (x, i) { L(c, "M498 -244L" + (x - 2) + " " + (-272 - i % 2 * 9), "#4d9a45", 4); dot(c, x - 2, -278 - i % 2 * 9, 9, 9, ["#ffd24a", "#ff8ab0", "#fff"][i]); }); box(c, 664, -236, 11, 28, 2, "#fff7e4"); box(c, 688, -226, 11, 18, 2, "#fff7e4");
        if (g.xmas) { ["#e8323f", "#3fa65a", "#e8323f"].forEach(function (col, i) { var x = 500 + i * 74; F(c, "M" + x + " -186h26v30q0 10 12 14q4 14 -12 14q-26 -2 -26 -28Z", col); box(c, x - 3, -190, 32, 11, 4, "#fff"); }); bulbs(c, 452, 738, -204, 12, 9); wreath(c, 595, -322, 30); }
        /* bookcase */
        box(c, 850, -322, 210, 326, 5, "#a06a45"); for (i = 0; i < 4; i++) { box(c, 864, -308 + i * 78, 182, 64, 2, "#6f4433"); var bx = 868, k = 0; while (bx < 1030) { var bw = 13 + (k * 7 + i * 5) % 11, bh = 40 + (k * 13 + i * 7) % 20; if ((k + i * 3) % 7 === 5) { dot(c, bx + 15, -260 + i * 78, 13, 13, "#e8c07a"); bx += 34; } else { box(c, bx, -244 + i * 78 - bh, bw, bh, 2, ["#c9604f", "#4f8fb8", "#e0b04e", "#5aa07a", "#8a6bb0"][(k + i) % 5]); box(c, bx + 2, -238 + i * 78 - bh, bw - 4, 3, 0, "rgba(255,255,255,.4)"); bx += bw + 2; } k++; } }
        /* armchair and lamp */
        if (g.xmas) { fir(c, 1240, 4, 2.15, false, true); box(c, 1170, -34, 44, 38, 4, "#e8323f"); box(c, 1188, -34, 8, 38, 0, "#ffd84a"); box(c, 1276, -26, 52, 30, 4, "#4f8fd0"); box(c, 1298, -26, 8, 30, 0, "#fff"); }
        else { box(c, 1150, -166, 172, 130, 34, "#5f86c4"); box(c, 1168, -150, 136, 90, 26, "#7ea3da"); box(c, 1168, -78, 136, 42, 14, "#8fb3e6"); box(c, 1134, -104, 42, 92, 18, "#6d95d2"); box(c, 1296, -104, 42, 92, 18, "#6d95d2"); box(c, 1154, -16, 14, 20, 3, "#7a4a35"); box(c, 1304, -16, 14, 20, 3, "#7a4a35"); F(c, "M1210 -96L1250 -126L1278 -92L1238 -66Z", "#ffc857"); }
        box(c, 1394, -240, 8, 240, 2, "#8a5a3e"); box(c, 1372, -8, 52, 12, 6, "#8a5a3e"); F(c, "M1372 -300H1424L1446 -238H1350Z", "#ffe0a0");
        picture(c, 1560, -290, 116, 92, 0); picture(c, 1210, -300, 100, 80, 1);
        /* chest of drawers */
        box(c, 1490, -112, 150, 116, 6, "#b27a52"); [-100, -52].forEach(function (y) { box(c, 1502, y, 126, 40, 4, "#cf9a6c"); dot(c, 1540, y + 20, 5, 5, "#7a4a35"); dot(c, 1590, y + 20, 5, 5, "#7a4a35"); }); F(c, "M1548 -112L1542 -150H1588L1582 -112Z", "#e8705f"); F(c, "M1564 -148Q1530 -170 1526 -204Q1560 -196 1566 -156Q1570 -204 1606 -210Q1602 -170 1566 -148Z", "#4d9f58");
        [420, 1110].forEach(function (x) { L(c, "M" + x + " " + (-g.up) + "V-500", "#8a5a3e", 4); lampShade(c, x, -500, "#f28a76"); });
      }, lit: function (c, g) { glow(c, 595, -40, 210, "255,150,60", g.lap === 1 ? 0.6 : 0.25); glow(c, 1398, -262, 150, "255,224,150", g.lap === 1 ? 0.7 : 0.35); if (g.up > 500) [420, 1110].forEach(function (x) { glow(c, x, -468, 160, "255,224,150", g.lap === 1 ? 0.6 : 0.35); dot(c, x, -472, 13, 11, "#fff2c8"); }); }, always: 1 }
    ],
    ground: function (c, g) {
      var w = g.w, x, y, i, row;
      c.fillStyle = "#5a3f4d"; c.fillRect(0, 0, w, g.down);
      for (row = 0, y = 62; y < g.down; y += 30, row++) for (x = -(row % 2) * 32; x < w; x += 64) box(c, x + 2, y + 2, 60, 26, 4, ["#a86a62", "#9b5f5a", "#b3766c"][(x / 32 * 7 + row * 5 + 90 | 0) % 3]);
      if (g.down > 180) [180, 900].forEach(function (x) { box(c, x, 104, 250, 14, 3, "#7a4a35"); ["#e8705f", "#ffc857", "#7ac47a", "#b08ad0", "#ff9a5a"].forEach(function (col, i) { box(c, x + 12 + i * 47, 66, 34, 38, 7, "rgba(255,255,255,.5)"); box(c, x + 15 + i * 47, 76, 28, 26, 5, col); box(c, x + 14 + i * 47, 60, 30, 9, 3, "#e8d9b8"); }); });
      dot(c, 640, 78, 24, 24, "#2a1a28"); box(c, 616, 78, 48, 24, 0, "#2a1a28"); dot(c, 632, 82, 4, 5, "#ffe27a"); dot(c, 648, 82, 4, 5, "#ffe27a");
      box(c, 0, 0, w, 30, 0, "#d9945a"); box(c, 0, 20, w, 11, 0, "#b06f3f"); box(c, 0, 30, w, 4, 0, INK); box(c, 0, 34, w, 26, 0, "#7d4b38"); box(c, 0, 34, w, 6, 0, "rgba(30,14,24,.35)"); for (x = 30; x < w; x += 200) { box(c, x, 34, 60, 26, 0, "#94593f"); L(c, "M" + (x + 10) + " 47h38", "#7d4b38", 3); }
      box(c, 0, -4, w, 5, 0, INK); box(c, 0, 1, w, 4, 0, "#ffcf96");
      for (x = 0; x < w; x += 100) { box(c, x, 0, 3.5, 30, 0, "#8a5230"); dot(c, x + 11, 11, 2.2, 2.2, "#8a5230"); L(c, "M" + (x + 26) + " 12h34M" + (x + 50) + " 17h28", "#bd7a48", 2.5); }
      /* a runner rug here and there */
      for (i = 0; i < 2; i++) { x = 240 + i * 760; box(c, x, -4, 330, 13, 3, INK); box(c, x + 3, -2, 324, 8, 2, "#d8505a"); for (var k = 0; k < 13; k++) box(c, x + 10 + k * 25, -1, 11, 6, 1, k % 2 ? "#ffd98a" : "#7ad0c0"); L(c, "M" + (x - 2) + " 0h-8M" + (x - 2) + " 5h-8M" + (x + 332) + " 0h8M" + (x + 332) + " 5h8", "#ffd98a", 3); }
    },
    pit: function (c, g) { c.fillStyle = grad(c, 0, g.down, ["#4e3546", "#33223a", "#1c1428"]); c.fillRect(0, 0, g.w, g.down); for (var x = 0; x < g.w; x += 110) { L(c, "M" + x + " 34q30 26 62 0M" + (x + 12) + " 34q18 14 36 0M" + (x + 30) + " 34v26", "rgba(255,255,255,.16)", 2); } },
    dust: "#f0d9b8", edge: "#b06f3f"
  };
  function cloudAt(c, x, y, s) { c.save(); c.translate(x, y); cloud(c, s, "#fff", "#e3f3fb"); c.restore(); }
  function picture(c, x, y, w, h, k) {
    box(c, x - w / 2 + 3, y - h / 2 + 5, w, h, 5, "rgba(40,60,60,.2)"); box(c, x - w / 2, y - h / 2, w, h, 5, ["#b98358", "#d9a441", "#8a5a3e"][k % 3]); box(c, x - w / 2 + 8, y - h / 2 + 8, w - 16, h - 16, 2, ["#ffeccc", "#d6ecf7", "#f9dcd2", "#e3f2d2"][k % 4]);
    c.save(); c.translate(x, y); c.scale(h / 92, h / 92);
    if (k % 3 === 0) { F(c, "M-11 -12H11Q8 16 0 30Q-8 16 -11 -12Z", "#ff8c3a"); L(c, "M0 -12V-28M-3 -12L-12 -26M3 -12L12 -26", "#4d9a45", 5); L(c, "M-6 -2h7M0 8h5", "#d96a1e", 2.5); }
    else if (k % 3 === 1) { dot(c, 0, 8, 19, 18, "#b8446e"); L(c, "M0 26v8", "#b8446e", 4); L(c, "M0 -8Q-4 -20 -14 -26M0 -8Q0 -22 2 -30M0 -8Q6 -20 15 -24", "#4d9a45", 5); dot(c, -7, 3, 6, 5, "#d86c92"); }
    else { box(c, -8, 4, 16, 26, 6, "#fff3da"); F(c, "M-26 8Q-24 -24 0 -24Q24 -24 26 8Z", "#e8605a"); dot(c, -10, -6, 5, 5, "#fff"); dot(c, 8, -12, 4, 4, "#fff"); dot(c, 13, 1, 4, 4, "#fff"); }
    c.restore();
  }

  /* ============================================================== 4 kitchen */
  PLACES[3] = {
    strips: [
      { w: 1200, k: 0.20, top: 9999, solid: 1, f: function (c, g) {
        var w = 1200, up = g.up, x, y, i;
        c.fillStyle = grad(c, -Math.min(up, 900), -300, ["#f3a95c", "#ffc873", "#ffdc94"]); c.fillRect(0, -up, w, up + 10);
        for (x = 0; x < w; x += 100) box(c, x, -up, 50, up, 0, "rgba(255,255,255,.10)");
        c.fillStyle = "#b9d6e0"; c.fillRect(0, -290, w, 300);
        for (y = -286, i = 0; y < 0; y += 48, i++) for (x = 0; x < w; x += 48) { var alt = (x / 48 + i) % 5; box(c, x + 2, y + 2, 44, 44, 5, alt === 3 ? "#cfe6ea" : "#eaf5f5"); box(c, x + 6, y + 6, 24, 5, 2.5, "rgba(255,255,255,.9)"); if (alt === 0 && i % 2) { dot(c, x + 24, y + 24, 6, 6, "#ffc35a"); for (var k = 0; k < 4; k++) dot(c, x + 24 + Math.cos(k * TAU / 4) * 11, y + 24 + Math.sin(k * TAU / 4) * 11, 5, 5, "#8cc7d8"); } }
        box(c, 0, -304, w, 18, 0, "#4fa7a4"); box(c, 0, -304, w, 5, 0, "#86d0ca"); for (x = 0; x < w; x += 24) F(c, "M" + x + " -286h24l-12 11Z", "#4fa7a4");
        if (up > 700) { c.fillStyle = "#fff0d2"; c.fillRect(0, -up, w, up - 850); box(c, 0, -858, w, 22, 0, "#4fa7a4"); box(c, 0, -858, w, 5, 0, "#86d0ca"); }
      } },
      { w: 1760, k: 0.42, top: 9999, haze: "rgba(240,246,240,.20)", f: function (c, g) {
        var x, i, sky = g.lap === 1 ? ["#1d1f59", "#4b4a96"] : g.lap === 2 ? ["#d983b2", "#ffc48c"] : ["#7fd0fa", "#e6f8ff"], col, T = "#3f9b98", T2 = "#5bb7b1", T3 = "#8ad6cd";
        /* window with herbs */
        box(c, 80, -344, 250, 202, 6, "#fffaf0"); c.fillStyle = grad(c, -330, -160, sky); c.fillRect(94, -330, 222, 174); pane(c, 94, -330, 222, 174, function () { if (g.lap === 1) { dot(c, 276, -280, 16, 16, "#fff3c8"); dot(c, 150, -280, 2, 2, "#fff"); dot(c, 190, -270, 2, 2, "#fff"); dot(c, 120, -250, 2, 2, "#fff"); dot(c, 150, -158, 80, 34, "#3d5a80"); dot(c, 270, -154, 80, 36, "#35507a"); } else { cloudAt(c, 250, -262, 0.4); dot(c, 150, -158, 80, 34, g.xmas ? "#f4fafd" : "#9bd56c"); dot(c, 270, -154, 80, 36, g.xmas ? "#dfecf5" : "#7ec45e"); } });
        c.fillStyle = "#fffaf0"; c.fillRect(80, -156, 250, 14); box(c, 200, -334, 10, 180, 0, "#fffaf0"); box(c, 64, -150, 282, 14, 5, "#e8d9b8"); F(c, "M74 -348H336V-316Q314 -300 292 -316Q270 -300 248 -316Q226 -300 204 -316Q182 -300 160 -316Q138 -300 116 -316Q94 -300 74 -316Z", "#ef6f5e"); for (x = 84; x < 330; x += 44) box(c, x, -348, 14, 30, 0, "rgba(255,255,255,.55)");
        [112, 172, 292].forEach(function (x, i) { F(c, "M" + (x - 17) + " -178H" + (x + 17) + "L" + (x + 12) + " -150H" + (x - 12) + "Z", "#d9744e"); box(c, x - 20, -184, 40, 9, 3, "#e88b62"); dot(c, x - 9, -196, 12, 13, "#4d9f58"); dot(c, x + 9, -197, 12, 13, "#5db268"); dot(c, x, -208, 12, 13, "#74c674"); });
        /* cooker, pot and hood */
        F(c, "M520 -330H640L688 -248H472Z", "#d9e3ea"); F(c, "M580 -330H640L688 -248H600Z", "#bccad4"); box(c, 466, -252, 228, 18, 4, "#f3f8fb"); box(c, 548, -g.up, 64, g.up - 326, 0, "#c9d6de"); box(c, 590, -g.up, 22, g.up - 326, 0, "#b1c0ca");
        box(c, 470, -40, 220, 44, 4, "#e6eef2"); box(c, 480, -46, 200, 8, 3, "#5a6276"); [500, 540, 620, 660].forEach(function (x) { dot(c, x, -20, 9, 9, "#5a6276"); dot(c, x - 2, -22, 4, 4, "#aab4c4"); });
        box(c, 520, -124, 120, 78, 14, "#e8604f"); box(c, 530, -116, 16, 60, 8, "#ff9a86"); box(c, 510, -132, 140, 14, 7, "#c94a3d"); box(c, 568, -146, 24, 15, 6, "#4a3345"); box(c, 500, -104, 22, 12, 6, "#c94a3d"); box(c, 638, -104, 22, 12, 6, "#c94a3d");
        /* cupboards up high */
        [770, 900, 1030].forEach(function (x, i) { box(c, x, -420, 122, 140, 5, T); box(c, x + 7, -413, 108, 126, 4, T2); if (i === 1) { box(c, x + 18, -402, 86, 104, 3, "#cdeaf2"); box(c, x + 18, -354, 86, 6, 0, T); [0, 1, 2].forEach(function (k) { box(c, x + 24 + k * 27, -384, 20, 30, 4, ["#ffc857", "#ef6f5e", "#fff"][k]); dot(c, x + 34 + k * 27, -316, 12, 16, "#fff"); }); } else { c.strokeStyle = T; c.lineWidth = 5; c.strokeRect(x + 20, -400, 82, 100); box(c, x + 18, -402, 86, 4, 0, T3); } dot(c, x + (i === 2 ? 14 : 108), -340, 5, 5, "#ffe6a8"); }); box(c, 762, -282, 398, 12, 4, "#2f7f7d");
        /* rail of pans and spoons */
        box(c, 772, -236, 376, 7, 3, "#a9784f"); L(c, "M812 -232V-176", "#5a6276", 7); dot(c, 812, -152, 29, 29, "#d98a4e"); dot(c, 809, -155, 21, 21, "#efab6c"); L(c, "M884 -232V-178", "#5a6276", 7); dot(c, 884, -160, 21, 21, "#c97a42"); dot(c, 882, -162, 15, 15, "#e09a5c"); L(c, "M944 -232V-160", "#c99a6c", 7); dot(c, 944, -148, 12, 17, "#dcb084"); L(c, "M990 -232V-164", "#8e9ab0", 6); box(c, 975, -168, 30, 32, 5, "#aab6c8"); L(c, "M984 -160v16M990 -160v16M996 -160v16", "#76839a", 3); L(c, "M1040 -232V-180", "#8e9ab0", 6); F(c, "M1018 -180H1062Q1060 -146 1040 -146Q1020 -146 1018 -180Z", "#aab6c8"); L(c, "M1104 -232V-164", "#c99a6c", 7); F(c, "M1090 -172H1118L1114 -126H1094Z", "#dcb084");
        /* fridge */
        box(c, 1240, -330, 178, 334, 22, "#ef7d6a"); box(c, 1252, -322, 28, 318, 14, "#ff9f8b"); box(c, 1240, -222, 178, 7, 0, "#c95847"); box(c, 1386, -304, 11, 56, 5, "#fff3da"); box(c, 1386, -194, 11, 86, 5, "#fff3da"); box(c, 1300, -190, 48, 56, 2, "#fffdf2"); F(c, star(1324, -160, 15), "#ffc857"); dot(c, 1324, -190, 5, 5, "#4f8fd0"); box(c, 1296, -290, 56, 34, 3, "#d6ecf7"); L(c, "M1304 -264L1318 -280L1330 -268L1344 -284", "#4d9f58", 4);
        /* shelf with jars and plates */
        box(c, 1490, -200, 230, 13, 4, "#b27a52"); ["#e8b84a", "#c95847", "#8fbf5a"].forEach(function (col, i) { x = 1504 + i * 48; box(c, x, -248, 38, 48, 8, "#eaf6fa"); box(c, x + 4, -232, 30, 30, 5, col); box(c, x + 3, -256, 32, 11, 4, "#a9784f"); }); dot(c, 1680, -228, 28, 28, "#fff"); dot(c, 1680, -228, 19, 19, "#d6ecf7"); dot(c, 1680, -228, 9, 9, "#8cc7d8"); box(c, 1490, -330, 230, 12, 4, "#b27a52"); [0, 1, 2, 3].forEach(function (i) { x = 1510 + i * 54; box(c, x, -364, 32, 34, 7, ["#ffc857", "#6fb7d0", "#ef7d6a", "#8fbf5a"][i]); L(c, "M" + (x + 32) + " -354q13 3 0 16", ["#ffc857", "#6fb7d0", "#ef7d6a", "#8fbf5a"][i], 6); });
        if (g.xmas) { bulbs(c, 762, 1160, -274, 20, 12); bulbs(c, 1484, 1726, -190, 16, 8); bulbs(c, 70, 340, -346, -14, 8); wreath(c, 1322, -160, 24); gingerbread(c, 400, -40); }
        else { box(c, 380, -14, 68, 18, 4, "#c99a6c"); dot(c, 414, -40, 34, 28, "#e0a05a"); dot(c, 406, -48, 20, 12, "#f3c078"); L(c, "M396 -52l8 14M412 -56l8 14M428 -52l6 12", "#b8763a", 4); }
        if (g.up > 440) { [840, 980, 1100].forEach(function (x, i) { dot(c, x, -470 - i % 2 * 10, 34, 46 + i % 2 * 10, ["#fff3da", "#6fb7d0", "#e8b84a"][i]); box(c, x - 18, -530 - i % 2 * 20, 36, 18, 5, ["#e6d3b0", "#4f98b2", "#c9962e"][i]); }); }
        [400, 1220].forEach(function (x) { L(c, "M" + x + " " + (-g.up) + "V-520", "#5a6276", 4); lampShade(c, x, -520, "#4fa7a4"); });
      }, lit: function (c, g) { if (g.up > 500) [400, 1220].forEach(function (x) { glow(c, x, -488, 170, "255,236,170", g.lap === 1 ? 0.6 : 0.4); dot(c, x, -492, 13, 11, "#fff6d0"); }); if (g.lap === 1) { glow(c, 580, -232, 130, "255,236,170", 0.55); glow(c, 960, -240, 190, "255,226,150", 0.35); } }, always: 1 }
    ],
    ground: function (c, g) {
      var w = g.w, x, y, i;
      /* cupboard fronts under the worktop */
      c.fillStyle = "#2f7f7d"; c.fillRect(0, 0, w, g.down);
      for (x = 0, i = 0; x < w; x += 200, i++) { if (x === 1400) i = 7; box(c, x + 6, 44, 188, Math.max(70, g.down), 8, "#4aa5a1"); box(c, x + 6, 44, 188, 7, 4, "#86d0ca");
        if (i % 3 === 1) { [54, 124, 194, 264].forEach(function (y) { box(c, x + 18, y, 164, 60, 7, "#3b918e"); box(c, x + 23, y + 5, 154, 50, 5, "#59b4af"); box(c, x + 72, y + 22, 56, 9, 4, "#ffe6a8"); }); }
        else { box(c, x + 20, 58, 160, Math.max(60, g.down), 7, "#3b918e"); box(c, x + 27, 65, 146, Math.max(60, g.down), 5, "#59b4af"); dot(c, x + (i % 3 ? 42 : 158), 96, 7, 7, "#ffe6a8"); dot(c, x + (i % 3 ? 40 : 156), 94, 3, 3, "#fff"); } box(c, x - 2, 38, 4, g.down, 0, "#236968"); }
      /* butcher-block worktop */
      box(c, 0, 0, w, 34, 0, "#e3a765"); for (x = 0, i = 0; x < w; x += 50, i++) { box(c, x, 0, 50, 34, 0, ["#e8b070", "#dd9e5b", "#efbd80", "#e3a765"][i % 4]); L(c, "M" + (x + 8) + " 13h" + (14 + i * 7 % 18) + "M" + (x + 18) + " 21h" + (12 + i * 5 % 14), "rgba(150,90,40,.35)", 2); }
      box(c, 0, 24, w, 10, 0, "rgba(150,84,40,.45)"); box(c, 0, 33, w, 4.5, 0, INK); box(c, 0, 37, w, 10, 0, "rgba(16,50,54,.4)"); box(c, 0, -4, w, 5, 0, INK); box(c, 0, 1, w, 4, 0, "#ffe2b3");
      /* a scatter of flour */
      var r = g.rnd; for (i = 0; i < 26; i++) dot(c, r() * w, 8 + r() * 14, 2 + r() * 5, 1.4, "rgba(255,255,255,.55)");
    },
    pit: function (c, g) { c.fillStyle = grad(c, 0, g.down, ["#28585f", "#1d3b4a", "#141f33"]); c.fillRect(0, 0, g.w, g.down); for (var x = 0; x < g.w; x += 90) { L(c, "M" + (x + 20) + " 0V" + g.down, "rgba(8,16,30,.35)", 10); dot(c, x + 60, 60 + x % 70, 5, 5, "rgba(255,255,255,.07)"); } },
    water: "#8fdcf0", suds: 1, dust: "#fff3dc", edge: "#dd9e5b"
  };
  function gingerbread(c, x, y) {
    c.save(); c.translate(x, y); box(c, -46, 36, 96, 8, 4, "#fff"); box(c, -34, -20, 72, 60, 3, "#c47a3a"); F(c, "M-46 -16L2 -66L50 -16Z", "#a85f2a"); L(c, "M-46 -16L2 -66L50 -16", "#fff", 8); box(c, -9, 6, 22, 34, 10, "#e8323f"); [-26, 22].forEach(function (q) { box(c, q, -8, 14, 14, 3, "#ffe27a"); }); [-22, -4, 14, 28].forEach(function (q, i) { dot(c, q, -20 - (i % 2) * 14, 4, 4, ["#ff5a5a", "#5fd35b", "#ffd84a", "#5ac8ff"][i]); }); L(c, "M-30 38q6 -7 12 0M22 38q6 -7 12 0", "#fff", 4); c.restore();
  }

  /* ------------------------------------------------ the wall between two places
     Seen end-on, like a cut-away doll's house, with an open doorway below. */
  function doorway(c, up, to) {
    var wall = [["#8a5f4b", "#a97a60", "#c99a7c"], ["#8e3a35", "#b14c40", "#d3705c"], ["#d8c7a4", "#efe2c6", "#fff8e8"], ["#c9b48c", "#e8d9b8", "#fff3da"]][to], y;
    box(c, -44, -up, 88, up - 214, 0, INK); box(c, -39, -up, 78, up - 219, 0, wall[1]); box(c, -39, -up, 16, up - 219, 0, wall[2]); box(c, 25, -up, 14, up - 219, 0, wall[0]);
    for (y = -240; y > -up; y -= 46) L(c, "M-39 " + y + "H39", wall[0], 4);
    /* lintel and jambs */
    box(c, -58, -234, 116, 26, 6, INK); box(c, -53, -229, 106, 16, 3, "#dca56c"); box(c, -53, -229, 106, 5, 2, "#ffd9a0");
    box(c, -13, -210, 26, 210, 0, INK); box(c, -9, -210, 18, 208, 0, "#c98d58"); box(c, -9, -210, 6, 208, 0, "#f0be86");
    /* sign: what comes next */
    c.save(); c.translate(0, -262); box(c, -34, -30, 68, 46, 8, INK); box(c, -30, -26, 60, 38, 6, "#fff3d2");
    c.translate(0, -6); c.scale(0.8, 0.8);
    if (to === 0) { F(c, "M-3 16V-2Q-20 0 -22 -16Q-4 -16 0 -4Q4 -18 22 -18Q20 0 3 0V16Z", "#4fae4f"); }
    else if (to === 1) { F(c, "M-20 16V-4L0 -18L20 -4V16Z", "#d8463e"); box(c, -8, 0, 16, 16, 1, "#fff3d2"); L(c, "M-8 0L8 16M8 0L-8 16", "#d8463e", 3); }
    else if (to === 2) { F(c, "M-22 0L0 -18L22 0H16V16H-16V0Z", "#e8904a"); box(c, -5, 3, 10, 13, 2, "#6b3c24"); }
    else { L(c, "M-10 -16V16M-16 -16V-6Q-10 0 -4 -6V-16", "#5a6276", 4); F(c, "M8 -16Q18 -10 14 2H11V16H6V-16Z", "#5a6276"); }
    c.restore();
    box(c, -60, -7, 120, 9, 4, INK); box(c, -56, -5, 112, 5, 2, ["#5fae4f", "#d8a441", "#c95847", "#4fa7a4"][to]);
  }

  /* --------------------------------------------------------------- platforms */
  var PLANK = 760;
  function platform(zone, xmas, scale) {
    var cv = canvas(PLANK + 20, 60, scale), c = cv.getContext("2d"), w = PLANK, q; c.scale(scale, scale); c.translate(10, 18);
    if (zone === 0) { plank(c, w, "#d9a05e", "#f3c98c", "#a56c3a"); for (q = 40; q < w - 60; q += 90) L(c, "M" + q + " 9h30", "#a56c3a", 2.5); if (xmas) { box(c, 3, -5, w - 6, 9, 4, "#fff"); for (q = 20; q < w - 20; q += 46) dot(c, q, 3, 14, 6, "#fff"); } }
    else if (zone === 1) { plank(c, w, "#b9734a", "#e0a072", "#8a4d33"); for (q = 14; q < w - 14; q += 60) L(c, "M" + q + " 2l-7 -8M" + (q + 18) + " 2l7 -9", "#ffd86a", 4); }
    else if (zone === 2) { plank(c, w, "#f2e3c4", "#fffaf0", "#cdb68c"); for (q = 20; q < w - 12; q += 34) dot(c, q, 10, 3.4, 3.4, "#e8705f"); }
    else { plank(c, w, "#7fc3cf", "#c6eef2", "#4f98a8"); for (q = 20; q < w - 12; q += 40) box(c, q, 7, 18, 4, 2, "#eafafc"); }
    return { cv: cv, w: PLANK + 20, h: 60, x: -10, y: -18, len: PLANK };
  }
  function plank(c, w, a, hi, lo) { box(c, -3, -4, w + 6, 26, 8, INK); box(c, 1, 0, w - 2, 18, 5, a); box(c, 4, 0, w - 8, 5, 3, hi); box(c, 1, 13, w - 2, 5, 3, lo); }
  /* ------------------------------------------------------------------ baking */
  function night(cv, mul) {
    var c = cv.getContext("2d"), keep = document.createElement("canvas"); keep.width = cv.width; keep.height = cv.height; keep.getContext("2d").drawImage(cv, 0, 0);
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "multiply"; c.fillStyle = mul; c.fillRect(0, 0, cv.width, cv.height); c.globalCompositeOperation = "destination-in"; c.drawImage(keep, 0, 0); c.restore();
    keep.width = keep.height = 1;
  }
  function canvas(w, h, scale) { var cv = document.createElement("canvas"); cv.width = Math.max(1, Math.round(w * scale)); cv.height = Math.max(1, Math.round(h * scale)); var c = cv.getContext("2d"); c.lineCap = c.lineJoin = "round"; return cv; }
  /* paints a strip twice, the second time one length to the left, so whatever hangs over the end comes back in at the start */
  function strip(w, up, down, scale, seed, g, f, mul, lit, haze) {
    var cv = canvas(w, up + down, scale), c = cv.getContext("2d"), pass, sx = cv.width / w, sy = cv.height / (up + down);
    g.w = w; g.up = up; g.down = down;
    function go(fn) { for (pass = 0; pass < 2; pass++) { g.rnd = rng(seed); c.save(); c.setTransform(sx, 0, 0, sy, -pass * cv.width, up * sy); fn(c, g); c.restore(); } }
    go(f);
    if (haze) { c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = "source-atop"; c.fillStyle = haze; c.fillRect(0, 0, cv.width, cv.height); c.restore(); }
    if (mul) night(cv, mul); if (lit) go(lit);
    return { cv: cv, w: w, up: up, h: up + down };
  }

  /* The jobs that build one place, so the game can spread them over several frames. */
  function jobs(zone, lap, view, xmas, done) {
    var pl = PLACES[zone], out = { zone: zone, lap: lap, strips: [], sky: null, clouds: null, ground: null, pit: null, dust: pl.dust, water: pl.water, suds: pl.suds, edge: pl.edge };
    var look = lap === 0 ? 0 : lap % 2 ? 1 : 2, t = TINT[look], mul = t && (look === 1 && zone ? "#8086c6" : t.mul), up = view.up + 4, s = view.scale, list = [];
    if (pl.sky) list.push(function () { var cv = canvas(view.w, up + 10, s), c = cv.getContext("2d"); c.scale(s, s); c.translate(0, up); pl.sky(c, view.w, up, look, xmas); out.sky = { cv: cv, up: up, h: up + 10 };
      var q = pl.cloud(look); out.clouds = [0.7, 1.1].map(function (k) { var v = canvas(180 * k, 90 * k, s), d = v.getContext("2d"); d.scale(s, s); d.translate(90 * k, 76 * k); cloud(d, k, q[0], q[1]); return { cv: v, w: 180 * k, h: 90 * k }; }); });
    pl.strips.forEach(function (q, i) {
      list.push(function () {
        var top = Math.min(up, q.top), g = { xmas: xmas, lap: look };
        var r = strip(q.w, top, 10, s * (q.k < 0.15 ? 0.85 : 1), 100 * zone + i, g, q.f, mul, (q.always || look === 1) ? q.lit : null, q.haze);
        r.k = q.k; r.solid = !!q.solid; out.strips[i] = r;
      });
    });
    list.push(function () { out.ground = strip(1600, 20, view.down, s, 31 + zone, { xmas: xmas, lap: look }, pl.ground, look === 1 ? "#a9ade0" : look === 2 ? "#ffd9bf" : null); });
    list.push(function () { out.pit = strip(368, 0, view.down, s * 0.7, 5, { xmas: xmas, lap: look }, pl.pit, look === 1 ? "#a9ade0" : null); if (done) done(out); });
    return { list: list, out: out };
  }
  function door(to, view) { var cv = canvas(130, view.up + 16, view.scale), c = cv.getContext("2d"); c.scale(view.scale, view.scale); c.translate(65, view.up + 4); doorway(c, view.up + 4, to); return { cv: cv, w: 130, up: view.up + 4, h: view.up + 16 }; }

  function balloon(scale) {
    var cv = canvas(110, 160, scale), c = cv.getContext("2d"), i, col = ["#ff6b4a", "#ffd84a", "#ff6b4a", "#ffd84a", "#ff6b4a"]; c.scale(scale, scale); c.translate(55, 58);
    c.save(); c.clip(new Path2D("M0 -52C34 -52 50 -26 48 -2C46 26 20 44 12 58H-12C-20 44 -46 26 -48 -2C-50 -26 -34 -52 0 -52Z"));
    for (i = 0; i < 5; i++) box(c, -50 + i * 20, -54, 21, 116, 0, col[i]); dot(c, -24, -22, 12, 20, "rgba(255,255,255,.35)"); F(c, "M20 -54Q50 0 12 60H60V-54Z", "rgba(120,40,60,.16)"); c.restore();
    L(c, "M-11 60L-8 76M11 60L8 76", "#8a5a3e", 2.5); box(c, -12, 76, 24, 17, 4, "#b98358"); box(c, -14, 74, 28, 5, 2.5, "#dcaa7c"); return { cv: cv, w: 110, h: 160 };
  }

  window.PipScenery = { balloon: balloon, jobs: jobs, door: door, platform: platform, rng: rng, windmill: { strip: 0, x: 1110, y: -188 }, star: star, bulbs: bulbs };
})();

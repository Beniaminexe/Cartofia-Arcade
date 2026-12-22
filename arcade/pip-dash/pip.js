/*
  Pip Dash — the hero. Pip is a pea in a pod hood with an orange scarf,
  yellow gloves and red shoes, drawn from vector paths so he stays sharp at
  any size. The body parts are fixed paths; legs, arms, scarf, leaf and face
  are posed every frame.

  PipArt.draw(ctx, x, y, pose)   x,y = the point on the ground between the feet
  pose: { mode, t, phase, sx, sy, tilt, spin, vy, wind, blink, hat, alpha }
  mode: idle | run | jump | fall | double | hit | ride | cheer | dizzy
*/
(function () {
  "use strict";
  var INK = "#302039";
  var S = 0.375;                       // drawing units to world units
  var CX = 145, GROUND = 254;          // the point between the feet, in drawing units
  var TAU = Math.PI * 2;
  function p(d) { return new Path2D(d); }

  var LEAF = p("M125 89C91 42 17 72 20 34Q32 44 55 34C92 21 116 34 125 89Z");
  var LEAF_HI = p("M38 47Q102 34 116 68");
  var STEM = p("M126 82C117 49 134 18 155 24C174 29 161 47 150 39");
  var HOOD = p("M64 121C72 76 111 73 104 49Q123 49 138 63Q213 58 218 133C221 200 155 214 106 193Q51 171 64 121Z");
  var HOOD_HI = p("M72 121Q94 95 111 68L135 77Q80 157 145 192Q71 183 72 121Z");
  var FACE = p("M108 107C126 76 184 70 206 99C244 152 201 196 154 191C102 191 81 149 108 107Z");
  var FACE_LO = p("M106 144Q132 191 199 168C169 200 119 189 106 144Z");
  var FACE_HI = p("M119 110Q133 94 153 93");
  var BAND = p("M80 145Q103 182 150 193Q120 205 92 181Z");
  var GLOVE_L = p("M27 12L20 -11Q24 -25 11 -24Q3 -23 0 -13C-16 -21 -27 2 -14 14Q3 29 27 12Z");
  var GLOVE_L_HI = p("M-8 -4Q-5 -9 2 -5");
  var GLOVE_R = p("M-6 22C-26 19 -26 -1 -14 -2C-15 -22 13 -16 14 1Q15 20 -6 22Z");
  var SHOE = p("M-30 7L0 0Q7 12 21 14Q36 22 29 37L-23 38Z");
  var SOLE = p("M-22 32L27 32");
  var BROWS = p("M133 113L149 106M193 103Q198 98 204 101");
  var BROWS_UP = p("M131 108L147 100M193 97Q199 91 206 95");
  var BROWS_SAD = p("M131 104L147 110M194 104Q200 99 206 95");
  var MOUTH = p("M163 151Q181 151 193 141Q190 165 179 165Q170 165 163 151Z");
  var TONGUE = p("M172 158Q179 151 186 155Q180 165 172 158Z");
  var MOUTH_O = p("M172 150Q181 142 189 150Q192 166 180 167Q169 165 172 150Z");
  var MOUTH_WOBBLE = p("M160 160Q166 151 172 158Q178 165 184 156Q189 150 194 154");
  var MOUTH_BIG = p("M156 147Q178 152 198 137Q197 171 178 172Q160 170 156 147Z");
  var TONGUE_BIG = p("M166 161Q178 151 190 156Q184 171 176 170Q169 169 166 161Z");
  var EYES_HAPPY = p("M139 134Q150 116 161 131M191 126Q201 109 210 122");
  var EYES_SHUT = p("M139 132Q150 141 161 131M191 124Q201 132 210 122");
  var EYES_HURT = p("M140 120L158 131L141 142M211 112L194 123L210 133");
  var HAT = p("M84 78C84 38 104 2 146 4C176 6 192 22 196 40Q176 36 164 44Q176 56 172 70Q126 52 84 78Z");
  var HAT_SH = p("M96 70C98 42 116 18 142 14Q126 34 130 62Q110 62 96 70Z");
  var HAT_TRIM = p("M78 86Q72 68 90 66Q122 44 170 58Q188 62 182 76Q176 86 160 80Q124 70 96 90Q82 96 78 86Z");

  function ell(c, x, y, rx, ry) { c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU); c.fill(); }

  /* One foot of the run cycle: phase 0..1 -> F (x, y lift, turn). Each foot is down
     for less than half the cycle, so twice a cycle both are in the air: that is
     what makes it a run and not a walk. */
  var DOWN = 0.32;
  var F = { x: 0, y: 0, r: 0 };
  function foot(ph) {
    ph -= Math.floor(ph);
    if (ph < DOWN) {                               // on the ground, driving back
      var t = ph / DOWN;
      F.x = 50 - 112 * t; F.y = 0; F.r = -0.3 + 0.3 * Math.min(1, t * 4) + Math.max(0, t - 0.6) * 1.9;
    } else {                                       // kicks up behind, swings through
      var s = (ph - DOWN) / (1 - DOWN), e = s * s * (3 - 2 * s);
      F.x = -62 + 112 * e + Math.sin(Math.PI * s) * 10; F.y = -Math.sin(Math.PI * Math.pow(s, 0.72)) * 58; F.r = 0.76 + Math.sin(Math.min(1, s * 1.9) * Math.PI) * 0.85 - e * 1.06;
    }
  }
  function set(x, y, r) { F.x = x; F.y = y; F.r = r; }

  function leg(c, hx, hy, ox) {
    var ax = ox + F.x, ay = GROUND - 41 + F.y;
    c.strokeStyle = INK; c.lineWidth = 16;
    c.beginPath(); c.moveTo(hx, hy);
    c.quadraticCurveTo((hx + ax) / 2 + 9, (hy + ay) / 2 + 3, ax, ay); c.stroke();
    c.save(); c.translate(ax, ay); c.rotate(F.r);
    c.lineWidth = 6; c.fillStyle = "#f34845"; c.fill(SHOE); c.stroke(SHOE);
    c.strokeStyle = "#fff1cd"; c.lineWidth = 7; c.stroke(SOLE);
    c.restore();
  }

  /* the scarf's two tails: ribbons that ripple with the wind of the run */
  var N = 6, TX = new Float32Array(N + 1), TY = new Float32Array(N + 1), TW = new Float32Array(N + 1);
  function tail(c, x, y, len, wid, time, wind, lift, fill) {
    var i, k, a, dy = (1 - wind) * 46;
    for (i = 0; i <= N; i++) {
      k = i / N; a = Math.sin(time * (6 + wind * 9) - k * 4.4) * (2 + 12 * k) * (0.45 + wind * 0.55);
      TX[i] = x - len * k * (0.45 + 0.55 * wind); TY[i] = y + a + lift * k * k + dy * k; TW[i] = wid * (0.55 + 0.5 * k);
    }
    c.beginPath(); c.moveTo(TX[0], TY[0] - TW[0]);
    for (i = 1; i < N; i++) c.quadraticCurveTo(TX[i], TY[i] - TW[i], (TX[i] + TX[i + 1]) / 2, (TY[i] + TY[i + 1]) / 2 - (TW[i] + TW[i + 1]) / 2);
    c.lineTo(TX[N] - 6, TY[N] - TW[N] - 2);
    c.lineTo(TX[N] + len * 0.13, TY[N]);                       // notch in the end
    c.lineTo(TX[N] - 2, TY[N] + TW[N] + 2);
    for (i = N - 1; i > 0; i--) c.quadraticCurveTo(TX[i], TY[i] + TW[i], (TX[i] + TX[i - 1]) / 2, (TY[i] + TY[i - 1]) / 2 + (TW[i] + TW[i - 1]) / 2);
    c.lineTo(TX[0], TY[0] + TW[0]); c.closePath();
    c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = 6; c.stroke();
  }

  function arm(c, sx, sy, gx, gy, bend) {
    c.strokeStyle = INK; c.lineWidth = 13;
    c.beginPath(); c.moveTo(sx, sy); c.quadraticCurveTo((sx + gx) / 2, (sy + gy) / 2 + bend, gx, gy); c.stroke();
  }
  function glove(c, path, hi, x, y, r) {
    c.save(); c.translate(x, y); c.rotate(r);
    c.fillStyle = "#ffca28"; c.strokeStyle = INK; c.lineWidth = 6; c.fill(path); c.stroke(path);
    if (hi) { c.strokeStyle = "#fff4a2"; c.lineWidth = 5; c.stroke(hi); }
    c.restore();
  }

  function draw(c, x, y, q) {
    var m = q.mode, t = q.t, ph = q.phase, bob = 0, lean = 0, w = q.wind == null ? 1 : q.wind, vy = q.vy || 0;
    c.save();
    if (q.alpha != null && q.alpha < 1) c.globalAlpha *= q.alpha;
    c.lineCap = c.lineJoin = "round";
    c.translate(x, y);
    c.scale(S * (q.sx || 1), S * (q.sy || 1));
    c.translate(-CX, -GROUND);

    /* feet and hands for this pose */
    var LX, LY, LR, RX, RY, RR, b1x, b1y, b1r, f1x, f1y, f1r;
    if (m === "run") {
      foot(ph); b1x = F.x; b1y = F.y; b1r = F.r;
      foot(ph + 0.5); f1x = F.x; f1y = F.y; f1r = F.r;
      var sw = Math.cos(ph * TAU);
      var half = (ph * 2) % 1, down = DOWN * 2;       // one step: foot down, then flight
      bob = half < down ? Math.sin(Math.PI * half / down) * 6 : 0; lean = 0.17 + 0.03 * Math.sin(ph * 2 * TAU);
      if (half > down) c.translate(0, -Math.sin(Math.PI * (half - down) / (1 - down)) * 22);
      LX = 48 + sw * 34; LY = 140 - Math.abs(sw) * 4 - sw * 14; LR = -sw * 0.6;
      RX = 230 - sw * 28; RY = 126 + sw * 16; RR = sw * 0.5;
    } else if (m === "jump" || m === "ride") {
      var tuck = m === "ride" ? 0.4 : 1;
      b1x = -34; b1y = -24 * tuck + 4 + (m === "ride" ? Math.sin(t * 6) * 4 : 0); b1r = 0.75 * tuck; f1x = 34; f1y = -30 * tuck; f1r = -0.32;
      LX = 44; LY = m === "ride" ? 112 : 158; LR = m === "ride" ? 0.9 : -0.5; RX = 232; RY = m === "ride" ? 92 : 104; RR = -0.5; lean = m === "ride" ? 0 : -0.1;
    } else if (m === "fall") {
      b1x = -30 + Math.sin(t * 24) * 6; b1y = -4; b1r = 0.35; f1x = 30 - Math.sin(t * 24) * 6; f1y = -8; f1r = -0.1;
      LX = 38; LY = 104 + Math.sin(t * 26) * 7; LR = 0.9; RX = 236; RY = 92 - Math.sin(t * 26) * 7; RR = -0.7; lean = 0.05;
    } else if (m === "double") {
      b1x = -20; b1y = -38; b1r = 0.9; f1x = 24; f1y = -42; f1r = 0.2; LX = 64; LY = 172; LR = -0.6; RX = 214; RY = 164; RR = 0.6;
    } else if (m === "hit") {
      b1x = -40; b1y = -20; b1r = -0.5; f1x = 48; f1y = -26; f1r = -0.7; LX = 40; LY = 96; LR = 1; RX = 240; RY = 84; RR = -0.8; lean = -0.24;
    } else if (m === "cheer") {
      var hop = Math.abs(Math.sin(t * 7)); bob = -hop * 26;
      b1x = -22; b1y = -hop * 26; b1r = 0.1; f1x = 24; f1y = -hop * 26; f1r = -0.1;
      LX = 42; LY = 84 + Math.sin(t * 14) * 5; LR = 1.1; RX = 240; RY = 78 - Math.sin(t * 14) * 5; RR = -0.9;
    } else if (m === "dizzy") {
      bob = 24 + Math.sin(t * 3) * 2; b1x = -42; b1y = 0; b1r = -0.9; f1x = 58; f1y = 0; f1r = -1.0;
      LX = 48; LY = 196; LR = 0.2; RX = 236; RY = 186; RR = 0.2; lean = Math.sin(t * 3) * 0.07; w = 0.1;
    } else {                                   // idle: bouncing on the spot, ready to go
      var br = Math.sin(t * 5.2); bob = 2 - br * 3.5; b1x = -24; b1y = 0; b1r = 0; f1x = 24; f1y = 0; f1r = 0;
      LX = 52; LY = 154 - br * 3; LR = -0.1; RX = 229; RY = 142 + br * 3; RR = 0.1;
    }

    /* turning about the middle of the body */
    lean += q.tilt || 0;
    if (q.spin) { c.translate(150, 142); c.rotate(q.spin); c.translate(-150, -142); }

    F.x = b1x; F.y = b1y; F.r = b1r; leg(c, 122, 186 + bob, 126);
    F.x = f1x; F.y = f1y; F.r = f1r; leg(c, 163, 188 + bob, 166);

    c.translate(0, bob);
    if (lean) { c.translate(145, 190); c.rotate(lean); c.translate(-145, -190); }

    arm(c, 196, 160, RX - 6, RY + 10, 16);
    glove(c, GLOVE_R, null, RX, RY, RR);

    /* leaf (and stem, or a Santa hat in December) */
    var la = Math.sin(t * 9) * 0.045 * (0.4 + w) - Math.max(-0.3, Math.min(0.62, -vy / 1300)) * -1;
    if (m === "dizzy") la = -0.35;
    c.save(); c.translate(118, 74); c.rotate(la); c.translate(-118, -74);
    c.fillStyle = "#208356"; c.strokeStyle = INK; c.lineWidth = 6; c.fill(LEAF); c.stroke(LEAF);
    c.strokeStyle = "#85d647"; c.lineWidth = 7; c.stroke(LEAF_HI);
    c.restore();
    if (!q.hat) { c.strokeStyle = INK; c.lineWidth = 8; c.stroke(STEM); }

    var lift = Math.max(-46, Math.min(40, -vy * -0.05));
    tail(c, 88, 156, 88, 11, t + 0.5, w, lift + 20, "#ef7a10");
    tail(c, 90, 142, 116, 14, t, w, lift - 6, "#ff9a1e");

    c.strokeStyle = INK; c.lineWidth = 6;
    c.fillStyle = "#18945a"; c.fill(HOOD); c.stroke(HOOD);
    c.fillStyle = "#66d443"; c.fill(HOOD_HI);
    c.fillStyle = "#a5eb48"; c.fill(FACE);
    c.fillStyle = "#6ec83f"; c.fill(FACE_LO);
    c.lineWidth = 5; c.stroke(FACE);
    c.strokeStyle = "#e8ff94"; c.lineWidth = 8; c.stroke(FACE_HI);
    c.fillStyle = "#ffbf27"; c.strokeStyle = INK; c.lineWidth = 5; c.fill(BAND); c.stroke(BAND);

    if (q.hat) {
      c.save(); c.translate(0, -2);
      c.lineWidth = 6; c.fillStyle = "#e8323f"; c.fill(HAT); c.fillStyle = "#b51f33"; c.fill(HAT_SH); c.stroke(HAT);
      c.fillStyle = "#fffaf0"; c.fill(HAT_TRIM); c.stroke(HAT_TRIM);
      var px = 198 + Math.sin(t * 10) * 3 * w, py = 44 + Math.cos(t * 10) * 4 * w - vy * 0.012;
      c.beginPath(); c.arc(px, py, 15, 0, TAU); c.fill(); c.stroke();
      c.restore();
    }

    /* back arm in front of the hood, as in the portrait */
    arm(c, 84, 162, LX + 10, LY + 10, 12);
    glove(c, GLOVE_L, GLOVE_L_HI, LX, LY, LR);

    /* face */
    c.fillStyle = "#f78050"; ell(c, 132, 151, 10, 6); ell(c, 209, 141, 7, 5);
    c.fillStyle = "#2c2034"; c.strokeStyle = INK;
    var hurt = m === "hit", glad = m === "cheer" || (q.glad && m !== "fall");
    if (hurt) { c.lineWidth = 7; c.stroke(EYES_HURT); }
    else if (m === "dizzy") {
      c.lineWidth = 5;
      for (var e = 0; e < 2; e++) {
        c.beginPath();
        for (var k = 0; k <= 14; k++) { var ra = 1 + k * 0.92, an = k * 0.78 + t * 5; c.lineTo((e ? 201 : 150) + Math.cos(an) * ra * (e ? 0.85 : 1), (e ? 123 : 131) + Math.sin(an) * ra); }
        c.stroke();
      }
    }
    else if (glad) { c.lineWidth = 7; c.stroke(EYES_HAPPY); }
    else if (q.blink) { c.lineWidth = 7; c.stroke(EYES_SHUT); }
    else {
      var wide = m === "fall" || m === "double" ? 1.12 : 1, lx = m === "fall" ? 1 : 0, ly = m === "fall" ? 4 : m === "jump" ? -3 : 0;
      ell(c, 150, 132, 10 * wide, 16 * wide); ell(c, 200, 124, 9 * wide, 15 * wide);
      c.fillStyle = "#fff"; ell(c, 153 + lx, 125 + ly, 4.2, 4.2); ell(c, 203 + lx, 118 + ly, 3.7, 3.7);
    }
    c.lineWidth = 4;
    var mo = MOUTH, to = TONGUE;
    if (m === "fall") { mo = MOUTH_O; to = null; } else if (hurt || m === "dizzy") { mo = null; }
    else if (m === "jump" || m === "double" || glad || m === "ride") { mo = MOUTH_BIG; to = TONGUE_BIG; }
    if (mo) { c.fillStyle = "#2c2034"; c.fill(mo); c.stroke(mo); if (to) { c.fillStyle = "#ff8267"; c.fill(to); } }
    else { c.lineWidth = 6; c.stroke(MOUTH_WOBBLE); }
    c.lineWidth = 5; c.strokeStyle = INK;
    c.stroke(hurt || m === "dizzy" ? BROWS_SAD : m === "jump" || m === "double" || m === "fall" || glad ? BROWS_UP : BROWS);
    c.restore();
  }

  /* what lifts Pip out of a ditch: a big pod leaf, held overhead */
  var CHUTE = p("M-150 40C-140 -40 -60 -84 10 -78C84 -72 140 -30 150 44Q120 22 96 40Q66 14 34 38Q0 12 -34 38Q-64 16 -94 42Q-122 22 -150 40Z");
  var CHUTE_HI = p("M-104 -4C-70 -44 -20 -56 24 -52");
  var CHUTE_V = p("M10 -78Q-52 -30 -94 42M10 -78Q-22 -20 -34 38M10 -78Q34 -20 34 38M10 -78Q74 -30 96 40");
  function chute(c, x, y, t) {
    c.save(); c.translate(x, y); c.scale(S, S); c.rotate(Math.sin(t * 5) * 0.06); c.translate(0, -300);
    c.lineCap = c.lineJoin = "round"; c.strokeStyle = INK; c.lineWidth = 5;
    c.beginPath(); c.moveTo(-130, 34); c.lineTo(-92, 142); c.moveTo(130, 36); c.lineTo(88, 124); c.stroke();
    c.lineWidth = 7; c.fillStyle = "#3fae4e"; c.fill(CHUTE); c.strokeStyle = "#237a3c"; c.lineWidth = 5; c.stroke(CHUTE_V);
    c.strokeStyle = "#a5eb48"; c.lineWidth = 11; c.stroke(CHUTE_HI); c.strokeStyle = INK; c.lineWidth = 7; c.stroke(CHUTE);
    c.restore();
  }

  window.PipArt = { draw: draw, chute: chute, SCALE: S, INK: INK };
})();

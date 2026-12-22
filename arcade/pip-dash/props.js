/*
  Pip Dash — hazards, platforms, crumbs and presents.
  Every hazard is painted once into a small off-screen picture with a thick ink
  outline and a pale "sticker" rim. Scenery never has that rim, so anything
  with a rim is something to avoid, whatever its colour.

  Drawing space: world units, (0,0) = middle of the bottom edge, y goes down.
*/
(function () {
  "use strict";
  var INK = "#302039", TAU = Math.PI * 2;

  /* ------------------------------------------------------- drawing helpers */
  function P(c, d, fill, stroke, w) {
    var q = new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(q); }
    if (stroke !== null) { c.strokeStyle = stroke || INK; c.lineWidth = w || 4; c.stroke(q); }
  }
  function L(c, d, col, w) { c.strokeStyle = col || INK; c.lineWidth = w || 3; c.stroke(new Path2D(d)); }
  function R(c, x, y, w, h, r, fill, stroke, lw) {
    c.beginPath(); c.roundRect(x, y, w, h, r);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke !== null) { c.strokeStyle = stroke || INK; c.lineWidth = lw || 4; c.stroke(); }
  }
  function E(c, x, y, rx, ry, fill, stroke, lw) {
    c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, TAU);
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke !== null) { c.strokeStyle = stroke || INK; c.lineWidth = lw || 4; c.stroke(); }
  }
  function eye(c, x, y, r) { E(c, x, y, r, r * 1.15, "#2c2034", null); E(c, x + r * 0.3, y - r * 0.4, r * 0.38, r * 0.38, "#fff", null); }

  /* ---------------------------------------------------------------- pictures
     box: [left, top, right, bottom]; n: number of frames; f(c, i) paints frame i */
  var ART = {
    rake: { box: [-52, -52, 58, 8], f: function (c) {
      P(c, "M-26 -8L52 -22", null, INK, 14); P(c, "M-26 -8L52 -22", null, "#c98a4b", 7); L(c, "M-6 -13L44 -22", "#eebb7c", 2.5);
      P(c, "M-40 0Q-40 -10 -28 -10L-20 -10Q-10 -10 -10 0Z", "#8f9bb0");
      ["M-38 -6Q-44 -26 -36 -40", "M-27 -8Q-32 -28 -25 -44", "M-15 -6Q-20 -26 -14 -40"].forEach(function (d) { L(c, d, INK, 11); });
      ["M-38 -6Q-44 -26 -36 -40", "M-27 -8Q-32 -28 -25 -44", "M-15 -6Q-20 -26 -14 -40"].forEach(function (d) { L(c, d, "#dfe7f2", 4.5); });
      R(c, -44, -11, 40, 10, 4, "#e4493f"); L(c, "M-39 -8H-16", "#ff8d78", 2.5);
    } },
    mound: { box: [-50, -34, 50, 8], f: function (c) {
      P(c, "M-44 2C-40 -14 -26 -26 -12 -26Q0 -32 14 -25C28 -24 40 -12 44 2Q0 8 -44 2Z", "#8a5230");
      P(c, "M-36 -2C-30 -14 -20 -20 -8 -21", null, "#bd7d4c", 4);
      E(c, -20, -6, 5, 3.5, "#6b3c24", null); E(c, 12, -10, 6, 4, "#6b3c24", null); E(c, 28, -3, 4, 3, "#6b3c24", null);
      L(c, "M-40 1q-4 -9 -1 -14M40 1q5 -8 3 -14", "#4f9e34", 4);
    } },
    mole: { box: [-34, -56, 34, 22], f: function (c) {
      P(c, "M-24 20C-28 -16 -18 -36 0 -36C18 -36 28 -16 24 20Z", "#6d5a7d");
      P(c, "M-14 20C-16 0 -8 -8 2 -8C12 -8 18 0 16 20Z", "#a890b5", null);
      E(c, -4, -12, 12, 8, "#f3c9c4"); E(c, -13, -14, 5.5, 4.5, "#ff6f7d", INK, 3);
      E(c, -12, -25, 5, 5.5, "#fff", INK, 2.5); E(c, 6, -25, 5, 5.5, "#fff", INK, 2.5);
      E(c, -13.5, -24, 2.2, 3, INK, null); E(c, 4.5, -24, 2.2, 3, INK, null);
      R(c, -8, -8, 5, 7, 1.5, "#fff", INK, 2); R(c, -3, -8, 5, 7, 1.5, "#fff", INK, 2);
      P(c, "M-24 -31Q-22 -52 0 -52Q22 -52 24 -31Q0 -40 -24 -31Z", "#ffc93c"); L(c, "M-14 -43Q-7 -48 2 -48", "#fff0a8", 3.5);
      E(c, 0, -43, 5, 5, "#fff6c8", INK, 3);
      P(c, "M-32 8Q-36 -2 -28 -4Q-18 -4 -18 6Z", "#f3c9c4"); P(c, "M32 8Q36 -2 28 -4Q18 -4 18 6Z", "#f3c9c4");
    } },
    thistle: { box: [-44, -114, 44, 8], f: function (c) {
      L(c, "M0 0Q-5 -30 0 -62", INK, 14); L(c, "M0 0Q-5 -30 0 -62", "#3f8f45", 7);
      P(c, "M-3 -10L-16 -14L-18 -24L-28 -22L-34 -36L-22 -36L-16 -32L-8 -36L-2 -26Z", "#4fae4f");
      P(c, "M3 -26L14 -28L18 -38L28 -36L36 -50L24 -50L17 -48L8 -52L1 -42Z", "#4fae4f");
      L(c, "M-6 -18L-24 -30M6 -36L26 -45", "#2f7a3b", 3);
      P(c, "M-24 -78L-34 -104L-20 -94L-15 -112L-5 -97L2 -115L8 -97L19 -111L21 -93L35 -102L24 -78Z", "#e155c4");
      L(c, "M-14 -84L-17 -96M0 -84V-100M13 -84L17 -96", "#ffa5ea", 3.5);
      E(c, 0, -70, 25, 20, "#3f9a4b");
      L(c, "M-25 -72l-9 -3M-22 -61l-9 3M25 -72l9 -3M22 -61l9 3M-10 -53l-3 7M10 -53l3 7", INK, 4);
      L(c, "M-15 -79Q-9 -85 -2 -85", "#8fdc6e", 4);
      L(c, "M-16 -78L-5 -73M15 -78L5 -73", INK, 4); eye(c, -8, -68, 4); eye(c, 8, -68, 4); L(c, "M-6 -58Q0 -62 6 -58", INK, 3.5);
    } },
    crow: { box: [-50, -48, 52, 42], n: 4, f: function (c, i) {
      var up = [-1, -0.25, 0.8, 0.2][i];
      P(c, "M24 -2L48 -12L44 -2L50 6L24 8Z", "#33305a");
      P(c, "M-26 2C-26 -16 -8 -20 8 -14C24 -8 32 0 30 6C22 18 -4 20 -16 14C-24 11 -26 8 -26 2Z", "#433f78");
      L(c, "M-8 12Q8 16 22 9", "#6b66ad", 4);
      P(c, "M-24 -17L-27 -29L-19 -23L-14 -31L-9 -14Z", "#5b56a0", INK, 3.5);
      E(c, -20, -6, 15, 14, "#433f78"); P(c, "M-31 -8L-48 -1L-31 5Z", "#ffb02e"); L(c, "M-46 -1L-32 -1", INK, 2.5);
      E(c, -23, -9, 6, 6.5, "#fff", INK, 2.5); E(c, -25, -8, 2.8, 3.4, INK, null); L(c, "M-32 -18L-19 -14", INK, 4.5);
      
      c.save(); c.translate(4, -6); c.scale(1, up);
      P(c, "M-10 0C-8 16 2 34 24 42L22 33L34 34L28 25L38 21C30 10 22 2 12 -2Z", "#5b56a0"); L(c, "M0 8Q8 22 20 28", "#8e88d8", 4);
      c.restore();
    } },
    bucket: { box: [-34, -64, 34, 8], f: function (c) {
      L(c, "M-21 -46Q0 -76 21 -46", INK, 9); L(c, "M-21 -46Q0 -76 21 -46", "#cfd8e6", 3.5);
      P(c, "M-25 -46H25L19 0Q0 5 -19 0Z", "#7f9cc4"); P(c, "M-25 -46H-11L-9 2L-19 0Z", "#b7cbe8", null);
      P(c, "M8 -46H25L19 0L7 2Z", "#5f7ba6", null); P(c, "M-25 -46H25L19 0Q0 5 -19 0Z", null);
      L(c, "M-22 -28Q0 -22 22 -28M-20 -13Q0 -7 20 -13", INK, 3.5);
      E(c, 0, -46, 25, 6.5, "#3f547c"); E(c, 2, -45, 17, 3, "#8fd6ff", null);
      P(c, "M-6 -46Q-10 -54 0 -60Q10 -52 6 -46Z", "#8fd6ff", INK, 3);
    } },
    bale: { box: [-54, -62, 54, 8], f: function (c) { hay(c, 0, 0, 92, 54); } },
    bales: { box: [-50, -110, 50, 8], f: function (c) { hay(c, 0, 0, 84, 50); hay(c, 3, -50, 72, 46); L(c, "M34 -96q6 -10 12 -8M30 -96q0 -10 6 -14", "#e8b23a", 3.5); } },
    chicken: { box: [-38, -56, 38, 8], n: 4, f: function (c, i) {
      var a = [9, 0, -9, 0][i], b = [0, 3, 0, 3][i];
      L(c, "M-2 -12L" + (-2 + a) + " -1l-7 0M6 -12L" + (6 - a) + " -1l-7 0", INK, 7); L(c, "M-2 -12L" + (-2 + a) + " -1l-7 0M6 -12L" + (6 - a) + " -1l-7 0", "#ff9d2e", 3);
      c.translate(0, -b);
      P(c, "M20 -26L36 -44L31 -28L37 -22L24 -14Z", "#d9d2e6");
      P(c, "M-14 -40C-6 -30 4 -30 16 -32C30 -30 26 -8 6 -8C-12 -8 -24 -14 -25 -28Q-26 -44 -14 -46Z", "#fffaf2");
      P(c, "M-2 -24Q10 -32 18 -22Q14 -12 2 -14Z", "#e6ddea", INK, 3.5);
      P(c, "M-23 -44Q-26 -53 -18 -51Q-15 -57 -10 -51Q-4 -53 -7 -45Z", "#f2483f", INK, 3.5);
      P(c, "M-24 -38L-36 -33L-24 -29Z", "#ffb02e", INK, 3.5); P(c, "M-24 -28Q-27 -19 -20 -21Z", "#f2483f", INK, 3);
      eye(c, -17, -37, 3.6); L(c, "M-22 -43L-14 -41", INK, 3);
    } },
    lantern: { box: [-28, -54, 28, 8], f: function (c) {
      L(c, "M0 -52V-44", INK, 7); L(c, "M-11 -40Q0 -56 11 -40", INK, 5);
      P(c, "M-16 -34L-11 -42H11L16 -34Z", "#c8453b"); R(c, -14, -34, 28, 27, 5, "#ffe27a"); R(c, -14, -34, 28, 27, 5, null);
      P(c, "M0 -30C7 -22 8 -16 0 -11C-8 -16 -7 -22 0 -30Z", "#ff7a2e", null); P(c, "M0 -22C3 -18 3 -15 0 -13C-3 -15 -3 -18 0 -22Z", "#fff6c8", null);
      L(c, "M-14 -21H-9M9 -21H14", INK, 3); P(c, "M-18 -7H18L15 1H-15Z", "#c8453b"); L(c, "M-12 -4H4", "#ff8d78", 2.5);
    } },
    cat: { box: [-74, -52, 74, 8], f: function (c) {
      P(c, "M-52 0C-60 -14 -52 -30 -34 -33C-14 -44 26 -44 44 -30C58 -20 60 -6 52 0Q0 5 -52 0Z", "#f09a3e");
      L(c, "M-2 -38Q2 -28 -2 -20M14 -38Q20 -28 15 -19M30 -34Q37 -25 33 -16", "#c96a22", 6);
      P(c, "M-24 1Q-26 -9 -14 -9Q-2 -9 -3 1Z", "#ffdcae", INK, 3.5);
      P(c, "M-60 -18L-62 -38L-47 -30Q-40 -32 -34 -30L-22 -38L-22 -18C-20 -4 -30 1 -42 1C-54 1 -62 -5 -60 -18Z", "#f7a94e");
      P(c, "M-57 -28L-57 -33L-51 -29Z", "#ff9d96", null); P(c, "M-26 -28L-26 -33L-31 -29Z", "#ff9d96", null);
      L(c, "M-42 -30V-23M-48 -29V-24M-36 -29V-24", "#c96a22", 3.5);
      L(c, "M-54 -15Q-50 -11 -46 -15M-37 -15Q-33 -11 -29 -15", INK, 3.5); P(c, "M-44 -10L-38 -10L-41 -7Z", "#e8605a", INK, 2);
      L(c, "M-41 -7Q-44 -3 -47 -5M-41 -7Q-38 -3 -35 -5M-62 -10L-70 -12M-62 -6L-70 -5M-21 -10L-13 -12M-21 -6L-13 -5", INK, 2.5);
    } },
    books: { box: [-44, -62, 44, 8], f: function (c) { book(c, 2, 0, 68, 18, "#d8463e"); book(c, -4, -18, 58, 17, "#3f8fd0"); book(c, 4, -35, 60, 17, "#f0b63a"); } },
    bookpile: { box: [-46, -108, 46, 8], f: function (c) { book(c, 0, 0, 72, 20, "#3c9d6b"); book(c, 5, -20, 62, 18, "#d8463e"); book(c, -5, -38, 64, 18, "#3f8fd0"); book(c, 4, -56, 56, 18, "#8a5fc7"); book(c, -3, -74, 60, 17, "#f0b63a"); } },
    yarn: { box: [-32, -58, 32, 8], n: 1, f: function (c) {      /* spun by the renderer about its middle (0,-25) */
      E(c, 0, -25, 25, 25, "#e8508c"); c.save(); c.beginPath(); c.arc(0, -25, 24, 0, TAU); c.clip();
      L(c, "M-26 -34Q0 -52 26 -30M-28 -24Q0 -42 28 -18M-26 -13Q-2 -32 22 -5", "#ff9cc2", 4);
      L(c, "M-18 -48Q6 -30 4 2M-6 -52Q20 -34 16 0", "#a82a63", 4); c.restore();
      E(c, 0, -25, 25, 25, null); L(c, "M-14 -40Q-8 -46 0 -45", "#ffd3e4", 4);
    } },
    broom: { box: [-92, -30, 96, 14], f: function (c) {          /* lying flat, bristles on the left */
      L(c, "M-30 -10L88 -10", INK, 14); L(c, "M-30 -10L88 -10", "#c98a4b", 7); L(c, "M-10 -12L80 -12", "#f0c286", 2.5);
      P(c, "M-32 -20Q-60 -26 -84 -24L-86 3Q-60 5 -32 0Z", "#f2c14b"); L(c, "M-40 -14L-82 -17M-40 -9L-84 -8M-40 -4L-82 0", "#b9831f", 3);
      R(c, -40, -22, 15, 24, 4, "#e4493f"); L(c, "M-35 -17V-5", "#ff8d78", 2.5);
    } },
    wasp: { box: [-44, -44, 44, 30], n: 3, f: function (c, i) {
      var a = [-0.5, 0, 0.45][i];
      c.save(); c.translate(4, -10); c.rotate(a); P(c, "M0 0C-8 -26 6 -36 14 -30C22 -22 12 -6 0 0Z", "#d7f1ff"); c.restore();
      c.save(); c.translate(-2, -10); c.rotate(-a - 0.3); P(c, "M0 0C-12 -24 0 -36 9 -31C18 -24 10 -6 0 0Z", "#f2fbff"); c.restore();
      P(c, "M26 4L41 11L27 12Z", INK); P(c, "M-10 -10C6 -18 28 -10 31 5C28 18 6 20 -8 12Z", "#ffcf33");
      c.save(); c.clip(new Path2D("M-10 -10C6 -18 28 -10 31 5C28 18 6 20 -8 12Z")); L(c, "M6 -20Q12 2 5 24M19 -18Q25 2 18 24", INK, 7); c.restore();
      P(c, "M-10 -10C6 -18 28 -10 31 5C28 18 6 20 -8 12Z", null);
      E(c, -16, -1, 14, 13, "#ffcf33"); L(c, "M-22 -12Q-26 -22 -34 -22M-13 -14Q-14 -24 -21 -28", INK, 4);
      E(c, -20, -2, 5.5, 6.5, "#fff", INK, 2.5); E(c, -22, -1, 2.6, 3.4, INK, null); L(c, "M-28 -11L-15 -7", INK, 4.5); L(c, "M-24 8Q-18 4 -13 8", INK, 3);
    } },
    forks: { box: [-52, -92, 52, 8], f: function (c) { fork(c, -30, -0.05, 76); fork(c, 30, 0.05, 76); fork(c, 0, 0, 84); R(c, -44, -11, 88, 12, 5, "#e4493f"); L(c, "M-38 -7H10", "#ff8d78", 2.5); } },
    peeler: { box: [-26, -84, 26, 10], f: function (c) {         /* hangs from its ring, blade down */
      E(c, 0, -76, 6, 6, null, INK, 5); R(c, -8, -70, 16, 34, 7, "#27a08c"); L(c, "M-3 -63V-45", "#8ce8d6", 3.5);
      P(c, "M-8 -36H8L16 -22V-4Q16 2 11 2V-18Q0 -26 -11 -18V2Q-16 2 -16 -4V-22Z", "#cfd9e8");
      P(c, "M-13 -11Q0 -3 13 -11L12 -2Q0 7 -12 -2Z", "#f4f9ff"); L(c, "M-7 -4Q0 0 7 -4", "#7f8fa8", 2.5);
    } },
    pin: { box: [-58, -46, 58, 8], n: 4, f: function (c, i) {
      R(c, -51, -26, 102, 13, 6.5, "#e4493f"); R(c, -36, -39, 72, 38, 13, "#e0a565");
      c.save(); c.beginPath(); c.roundRect(-36, -39, 72, 38, 13); c.clip();
      c.fillStyle = "#f7cd94"; c.fillRect(-40, -36, 80, 9); c.fillStyle = "#b9773f"; c.fillRect(-40, -8, 80, 8);
      for (var k = 0; k < 4; k++) { var y = -40 + ((k * 10 + i * 2.5) % 40); L(c, "M" + (-26 + k * 9) + " " + y + "h" + (18 + k * 5), "#b9773f", 3); }
      c.restore(); R(c, -36, -39, 72, 38, 13, null);
    } },
    pan: { box: [-62, -46, 84, 8], f: function (c) {
      L(c, "M38 -20L76 -30", INK, 15); L(c, "M38 -20L76 -30", "#c8453b", 7.5);
      P(c, "M-48 -28H48L38 -3Q0 4 -38 -3Z", "#4a4f6e"); P(c, "M-46 -26H-28L-24 -1L-37 -4Z", "#7a81a8", null); P(c, "M-48 -28H48L38 -3Q0 4 -38 -3Z", null);
      E(c, 0, -28, 48, 9, "#6d7398"); E(c, 0, -27, 38, 5.5, "#ff8a2e", INK, 3); E(c, -8, -28, 13, 2.4, "#ffe08a", null);
      E(c, 16, -31, 7, 5, "#ffb45c", INK, 2.5); E(c, -22, -30, 5, 4, "#ffb45c", INK, 2.5);
    } },
    toaster: { box: [-46, -98, 46, 8], n: 2, f: function (c, i) {
      var y = i ? -20 : 0;
      c.save(); c.translate(-9, y); P(c, "M-14 -44V-58Q-19 -70 -6 -70H10Q22 -70 17 -58V-44Z", "#c47a35"); P(c, "M-9 -46V-58Q-12 -65 -4 -65H8Q15 -65 12 -58V-46Z", "#ffd58f", null); c.restore();
      c.save(); c.translate(12, y * 0.7); P(c, "M-14 -44V-56Q-18 -66 -6 -66H9Q21 -66 17 -56V-44Z", "#b56a2a"); P(c, "M-9 -46V-56Q-11 -61 -4 -61H7Q14 -61 12 -56V-46Z", "#ffc675", null); c.restore();
      R(c, -34, -46, 68, 44, 14, "#54b7d8"); P(c, "M-28 -30Q-28 -41 -16 -41H-4V-7H-20Q-28 -7 -28 -14Z", "#a5e4f5", null); R(c, -34, -46, 68, 44, 14, null);
      L(c, "M-20 -45H22", INK, 6); R(c, 25, -34, 13, 8, 3, "#f2483f"); E(c, 13, -17, 6, 6, "#fff6df", INK, 3); L(c, "M13 -17L16 -20", INK, 2.5);
      R(c, -26, -4, 12, 6, 2, INK, null); R(c, 14, -4, 12, 6, 2, INK, null);
    } },
    milk: { box: [-84, -52, 84, 9], f: function (c) {
      P(c, "M-76 0Q-78 -9 -58 -8Q-50 -14 -34 -10Q-10 -14 4 -9H64Q78 -8 74 1Q0 6 -76 0Z", "#ffffff"); L(c, "M-62 -2Q-46 -6 -26 -3", "#a9cdf0", 3.5);
      P(c, "M0 -38L62 -38L68 -30V-6L60 -2H0Z", "#eaf4ff"); P(c, "M0 -38L-18 -32L-26 -18L-18 -6L0 -2Z", "#bcd8f5"); P(c, "M-18 -32L-32 -38L-36 -4L-18 -6L-26 -18Z", "#e4f0ff");
      R(c, 14, -38, 26, 36, 1, "#4a90d9", INK, 3.5); E(c, 27, -20, 8, 9, "#fff", null); L(c, "M27 -25V-15M23 -21L27 -15L31 -21", "#4a90d9", 3);
      P(c, "M0 -38L62 -38L68 -30V-6L60 -2H0Z", null);
    } },

    /* ---- presents and crumbs (gold rim instead of the pale one) */
    crumb: { rim: 0, box: [-17, -17, 17, 17], f: function (c) {
      P(c, "M-10 -6Q-12 -13 -3 -12Q3 -16 9 -10Q15 -6 12 2Q14 10 5 11Q-1 15 -7 10Q-14 8 -12 1Q-14 -3 -10 -6Z", "#ffc021", INK, 3.6);
      P(c, "M-7 -5Q-7 -9 -1 -9Q4 -11 7 -7Q2 -7 -2 -4Q-6 1 -8 2Z", "#fff3ae", null);
      E(c, 4, 4, 2, 2, "#d98200", null); E(c, -3, 6, 1.6, 1.6, "#d98200", null); E(c, 7, -1, 1.5, 1.5, "#d98200", null);
    } },
    magnet: { rim: "#fff6c2", box: [-30, -30, 30, 30], f: function (c) {
      P(c, "M-19 -17H-7V2Q-7 8 0 8Q7 8 7 2V-17H19V3Q19 21 0 21Q-19 21 -19 3Z", "#f0433f"); P(c, "M-19 -17H-7V-7H-19Z", "#eef3fb"); P(c, "M7 -17H19V-7H7Z", "#eef3fb"); L(c, "M-13 -1V4Q-12 13 -4 15", "#ff9a88", 3.5);
    } },
    shield: { rim: "#fff6c2", box: [-30, -32, 30, 32], f: function (c) {
      P(c, "M0 -24C16 -20 23 -8 20 6C17 18 8 24 0 26C-8 24 -17 18 -20 6C-23 -8 -16 -20 0 -24Z", "#3fae4e"); P(c, "M-3 -20C-14 -15 -18 -5 -15 6C-13 14 -8 18 -3 20Z", "#8fe05a", null);
      P(c, "M0 -24C16 -20 23 -8 20 6C17 18 8 24 0 26C-8 24 -17 18 -20 6C-23 -8 -16 -20 0 -24Z", null);
      E(c, 0, -9, 6, 6, "#d6ff8a", INK, 3); E(c, 0, 3, 7, 7, "#d6ff8a", INK, 3); E(c, 0, 15, 5, 5, "#d6ff8a", INK, 3); L(c, "M0 -24Q3 -30 9 -29", INK, 4);
    } },
    heart: { rim: "#fff6c2", box: [-30, -30, 30, 30], f: function (c) {
      P(c, "M0 20C-14 10 -22 1 -21 -9C-20 -20 -5 -22 0 -10C5 -22 20 -20 21 -9C22 1 14 10 0 20Z", "#ff4f64"); P(c, "M-15 -8Q-14 -15 -7 -14", null, "#ffc2c8", 4.5);
    } }
  };

  function hay(c, x, y, w, h) {
    c.save(); c.translate(x, y); var l = -w / 2;
    P(c, "M" + l + " -4Q" + (l - 4) + " " + (-h / 2) + " " + (l + 2) + " " + (-h + 4) + "Q0 " + (-h - 5) + " " + (-l - 2) + " " + (-h + 4) + "Q" + (-l + 4) + " " + (-h / 2) + " " + (-l) + " -4Q0 3 " + l + " -4Z", "#f2be45");
    L(c, "M" + (l + 8) + " " + (-h + 10) + "h18M" + (l + 34) + " " + (-h + 8) + "h22M" + (l + 6) + " " + (-h / 2 - 2) + "h12M" + (l + 44) + " " + (-h / 2) + "h20M" + (l + 12) + " -10h20M" + (l + 40) + " -12h26", "#ffe493", 3.5);
    L(c, "M" + (l + 30) + " " + (-h / 2 + 6) + "h16M" + (-l - 22) + " " + (-h + 18) + "h12M" + (-l - 26) + " -18h14", "#c98a1f", 3.5);
    L(c, "M" + (l + w * 0.27) + " " + (-h - 1) + "V0M" + (-l - w * 0.27) + " " + (-h - 1) + "V0", "#d8463e", 6);
    L(c, "M" + (l - 2) + " -8l-7 4M" + (-l + 2) + " -14l8 3M" + (l) + " " + (-h + 12) + "l-7 -5", "#e8b23a", 3.5);
    c.restore();
  }
  function book(c, x, y, w, h, col) {
    c.save(); c.translate(x, y);
    R(c, w / 2 - 20, -h + 3, 17, h - 6, 2, "#fff4d8", INK, 3); L(c, "M" + (w / 2 - 9) + " " + (-h / 2) + "h5", "#d9c194", 2);
    P(c, "M" + (-w / 2 + 6) + " " + (-h) + "H" + (w / 2) + "V" + (-h + 4) + "H" + (w / 2 - 9) + "V-4H" + (w / 2) + "V0H" + (-w / 2 + 6) + "Q" + (-w / 2 - 4) + " " + (-h / 2) + " " + (-w / 2 + 6) + " " + (-h) + "Z", col, INK, 3.5);
    L(c, "M" + (-w / 2 + 10) + " " + (-h + 4.5) + "H" + (w / 2 - 14), "rgba(255,255,255,.55)", 2.5);
    L(c, "M" + (-w / 2 + 15) + " " + (-h + 2) + "V-2M" + (w / 2 - 17) + " " + (-h + 2) + "V-2", "#ffe08a", 3);
    c.restore();
  }
  function fork(c, x, a, h) {
    c.save(); c.translate(x, 0); c.rotate(a);
    P(c, "M-5 0L-4 " + (-h * 0.45) + "Q-13 " + (-h * 0.52) + " -13 " + (-h * 0.64) + "L-12 " + (-h) + "L-7 " + (-h) + "L-6.5 " + (-h * 0.72) + "L-3 " + (-h * 0.72) + "L-2.5 " + (-h - 3) + "L2.5 " + (-h - 3) + "L3 " + (-h * 0.72) + "L6.5 " + (-h * 0.72) + "L7 " + (-h) + "L12 " + (-h) + "L13 " + (-h * 0.64) + "Q13 " + (-h * 0.52) + " 4 " + (-h * 0.45) + "L5 0Z", "#dbe5f3");
    L(c, "M-8 " + (-h * 0.62) + "Q-7 " + (-h * 0.54) + " -1 " + (-h * 0.5) + "V-14", "#ffffff", 3); c.restore();
  }

  /* -------------------------------------------------------------- baking */
  function paint(box, scale, f, i, rim) {
    var pad = 7, w = box[2] - box[0] + pad * 2, h = box[3] - box[1] + pad * 2;
    var cv = document.createElement("canvas"); cv.width = Math.ceil(w * scale); cv.height = Math.ceil(h * scale);
    var c = cv.getContext("2d");
    c.lineCap = c.lineJoin = "round"; c.scale(scale, scale); c.translate(pad - box[0], pad - box[1]); f(c, i);
    if (rim) {
      var out = document.createElement("canvas"); out.width = cv.width; out.height = cv.height;
      var o = out.getContext("2d");
      for (var k = 0; k < 20; k++) o.drawImage(cv, Math.cos(k / 20 * TAU) * 3.6 * scale, Math.sin(k / 20 * TAU) * 3.6 * scale);
      o.globalCompositeOperation = "source-in"; o.fillStyle = rim; o.fillRect(0, 0, out.width, out.height);
      o.globalCompositeOperation = "source-over"; o.drawImage(cv, 0, 0); cv = out;
    }
    return { cv: cv, x: box[0] - pad, y: box[1] - pad, w: cv.width / scale, h: cv.height / scale };
  }
  function bake(scale) {
    var out = {};
    Object.keys(ART).forEach(function (k) {
      var a = ART[k], list = [];
      for (var i = 0; i < (a.n || 1); i++) list.push(paint(a.box, scale, a.f, i, a.rim === 0 ? null : a.rim || "#fffbe9"));
      out[k] = list;
    });
    return out;
  }
  function put(c, s) { c.drawImage(s.cv, s.x, s.y, s.w, s.h); }

  window.PipProps = { bake: bake, put: put, paint: paint, P: P, L: L, R: R, E: E, INK: INK, names: Object.keys(ART) };
})();

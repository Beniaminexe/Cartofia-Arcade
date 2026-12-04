/*
  Mahjong Solitaire — tile face art.

  Builds one hidden <svg> sprite with a <symbol id="mj-<face>"> for every
  face (viewBox 0 0 60 80) and exposes MahjongTiles.label(face) for screen
  readers. Each face carries a big western index in the top-left corner
  (3, 7, E, N…) so the tiles stay readable for people who don't know the
  Chinese characters, and on small phone screens.

  Faces: d1–d9 dots, b1–b9 bamboo, c1–c9 characters, wE wS wW wN winds,
  rR rG rW dragons, f1–f4 flowers, s1–s4 seasons.

  Two tile sets (same faces, same matching rules, different art):
    cartofia — spuds, fries, potato sacks and the Spud crew (Cartopoly style)
    classic  — traditional mahjong tiles
  Symbols are named mj-<set>-<face>, e.g. #mj-cartofia-d3.
*/
(function () {
  "use strict";

  var BLUE = "#1f5fbf", GREEN = "#17834a", RED = "#c8322b", INK = "#1d1a2b", NAVY = "#1b2a6b";
  var CJK = "'Noto Serif SC','Songti SC','STSong','SimSun','PingFang SC','Microsoft YaHei',serif";

  function coin(cx, cy, r, c) {
    return '<g>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="' + c + '"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.7).toFixed(2) + '" fill="#fffaf0"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + (r * 0.5).toFixed(2) + '" fill="' + c + '"/>' +
      '<circle cx="' + (cx - r * 0.12).toFixed(2) + '" cy="' + (cy - r * 0.12).toFixed(2) + '" r="' + (r * 0.17).toFixed(2) + '" fill="#fff" opacity=".85"/>' +
      '</g>';
  }
  function stick(cx, cy, len, c, w) {
    w = w || 6;
    var x = cx - w / 2, y = cy - len / 2;
    var nodeY = [y + len * 0.5];
    var s = '<g>' +
      '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + len + '" rx="' + (w / 2) + '" fill="' + c + '"/>' +
      '<rect x="' + (x + w * 0.28) + '" y="' + (y + 2) + '" width="' + (w * 0.22) + '" height="' + (len - 4) + '" rx="1" fill="#fff" opacity=".35"/>';
    nodeY.forEach(function (ny) {
      s += '<rect x="' + (x - 0.8) + '" y="' + (ny - 1.2) + '" width="' + (w + 1.6) + '" height="2.4" rx="1.2" fill="' + c + '" stroke="#fffaf0" stroke-width=".8"/>';
    });
    return s + '</g>';
  }
  function index(text, color, size) {
    return '<text x="4.5" y="15.5" font-family="Outfit,\'Segoe UI\',Arial,sans-serif" font-weight="800" font-size="' +
      (size || 15) + '" fill="' + color + '">' + text + '</text>';
  }
  /* art drawn in the full 60x80 box is shrunk a little and nudged down-right
     so the corner index never sits on top of it */
  function art(inner) {
    return '<g transform="translate(6.5 8) scale(0.86)">' + inner + '</g>';
  }
  function glyph(ch, x, y, size, color, weight) {
    return '<text x="' + x + '" y="' + y + '" text-anchor="middle" font-family="' + CJK + '" font-weight="' +
      (weight || 700) + '" font-size="' + size + '" fill="' + color + '">' + ch + '</text>';
  }

  var DOTS = {
    1: function () {
      return '<circle cx="30" cy="42" r="21" fill="' + GREEN + '"/><circle cx="30" cy="42" r="17" fill="#fffaf0"/>' +
        '<circle cx="30" cy="42" r="14" fill="' + RED + '"/><circle cx="30" cy="42" r="10" fill="#fffaf0"/>' +
        '<circle cx="30" cy="42" r="7" fill="' + BLUE + '"/><circle cx="28" cy="40" r="2.2" fill="#fff" opacity=".9"/>';
    },
    2: function () { return coin(30, 24, 11, GREEN) + coin(30, 60, 11, BLUE); },
    3: function () { return coin(15, 19, 9, BLUE) + coin(30, 42, 9, RED) + coin(45, 65, 9, GREEN); },
    4: function () { return coin(18, 25, 9.5, BLUE) + coin(42, 25, 9.5, GREEN) + coin(18, 59, 9.5, GREEN) + coin(42, 59, 9.5, BLUE); },
    5: function () { return coin(16, 21, 8.5, BLUE) + coin(44, 21, 8.5, GREEN) + coin(30, 42, 8.5, RED) + coin(16, 63, 8.5, GREEN) + coin(44, 63, 8.5, BLUE); },
    6: function () { return coin(18, 18, 8.5, GREEN) + coin(42, 18, 8.5, GREEN) + coin(18, 44, 8.5, RED) + coin(42, 44, 8.5, RED) + coin(18, 66, 8.5, RED) + coin(42, 66, 8.5, RED); },
    7: function () {
      return coin(13, 14, 7, GREEN) + coin(30, 22, 7, GREEN) + coin(47, 30, 7, GREEN) +
        coin(18, 50, 8, RED) + coin(42, 50, 8, RED) + coin(18, 68, 8, RED) + coin(42, 68, 8, RED);
    },
    8: function () {
      var s = ""; [14, 32, 50, 68].forEach(function (y) { s += coin(18, y, 7.8, BLUE) + coin(42, y, 7.8, BLUE); }); return s;
    },
    9: function () {
      var s = ""; [[16, BLUE], [42, RED], [68, GREEN]].forEach(function (r) {
        s += coin(12, r[0], 8, r[1]) + coin(30, r[0], 8, r[1]) + coin(48, r[0], 8, r[1]);
      }); return s;
    }
  };

  var BAMBOO = {
    1: function () {
      /* a little bird — the traditional one of bamboo */
      return '<path d="M30 70 C20 60 14 48 18 36 C21 27 31 24 37 29 C44 35 43 47 36 55 Z" fill="' + GREEN + '"/>' +
        '<path d="M22 64 C10 66 6 58 9 50 C14 56 18 58 24 57 Z" fill="' + RED + '"/>' +
        '<path d="M26 68 C18 76 10 74 8 66 C14 69 19 68 24 64 Z" fill="' + BLUE + '"/>' +
        '<circle cx="37" cy="22" r="8.5" fill="' + GREEN + '"/>' +
        '<path d="M44 21 L53 23 L44 26 Z" fill="#e89a1c"/>' +
        '<circle cx="39" cy="20" r="2.4" fill="#fff"/><circle cx="39.6" cy="20.3" r="1.2" fill="' + INK + '"/>' +
        '<path d="M28 40 C26 48 28 54 33 58" fill="none" stroke="#fffaf0" stroke-width="2" stroke-linecap="round" opacity=".7"/>';
    },
    2: function () { return stick(30, 24, 28, GREEN, 10) + stick(30, 60, 28, BLUE, 10); },
    3: function () { return stick(30, 23, 28, BLUE, 10) + stick(17, 60, 28, GREEN, 10) + stick(43, 60, 28, GREEN, 10); },
    4: function () { return stick(18, 24, 28, BLUE, 10) + stick(42, 24, 28, GREEN, 10) + stick(18, 60, 28, GREEN, 10) + stick(42, 60, 28, BLUE, 10); },
    5: function () {
      return stick(13, 23, 26, GREEN, 9) + stick(47, 23, 26, BLUE, 9) + stick(30, 42, 26, RED, 9) +
        stick(13, 61, 26, BLUE, 9) + stick(47, 61, 26, GREEN, 9);
    },
    6: function () {
      var s = ""; [13, 30, 47].forEach(function (x) { s += stick(x, 24, 28, GREEN, 9) + stick(x, 60, 28, BLUE, 9); }); return s;
    },
    7: function () {
      var s = stick(30, 14, 20, RED, 9);
      [13, 30, 47].forEach(function (x) { s += stick(x, 41, 23, GREEN, 9) + stick(x, 67, 23, GREEN, 9); }); return s;
    },
    8: function () {
      var s = ""; [9, 23, 37, 51].forEach(function (x, i) {
        s += stick(x, 24, 28, i % 2 ? BLUE : GREEN, 8) + stick(x, 60, 28, i % 2 ? GREEN : BLUE, 8);
      }); return s;
    },
    9: function () {
      var s = ""; [17, 42, 67].forEach(function (y) {
        s += stick(13, y, 22, GREEN, 9) + stick(30, y, 22, RED, 9) + stick(47, y, 22, BLUE, 9);
      }); return s;
    }
  };

  var NUMS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  var WINDS = { E: "東", S: "南", W: "西", N: "北" };
  var WIND_NAMES = { E: "East", S: "South", W: "West", N: "North" };

  function flower(c1, c2) {
    var petals = "";
    for (var i = 0; i < 5; i++) {
      var a = (i * 72 - 90) * Math.PI / 180;
      var x = 30 + Math.cos(a) * 9.5, y = 30 + Math.sin(a) * 9.5;
      petals += '<ellipse cx="' + x.toFixed(1) + '" cy="' + y.toFixed(1) + '" rx="7.4" ry="9.6" transform="rotate(' + (i * 72) + ' ' + x.toFixed(1) + ' ' + y.toFixed(1) + ')" fill="' + c1 + '"/>';
    }
    return '<path d="M30 40 C29 52 31 60 30 70" stroke="' + GREEN + '" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M30 56 C22 50 16 52 13 57 C20 60 25 59 30 56 Z" fill="' + GREEN + '"/>' +
      '<path d="M30 62 C38 56 44 58 47 63 C40 66 35 65 30 62 Z" fill="' + GREEN + '"/>' +
      petals + '<circle cx="30" cy="30" r="5.4" fill="' + c2 + '"/>';
  }
  function caption(text, color) {
    return '<text x="30" y="76.5" text-anchor="middle" font-family="Outfit,\'Segoe UI\',Arial,sans-serif" font-weight="700" font-size="7.4" letter-spacing=".4" fill="' + color + '">' + text + '</text>';
  }
  var FLOWERS = {
    f1: { name: "Plum", draw: function () { return flower("#e65a83", "#ffd84a"); } },
    f2: { name: "Orchid", draw: function () { return flower("#8f5ad8", "#ffe3f0"); } },
    f3: { name: "Chrysanthemum", draw: function () { return flower("#f2a516", "#c8322b"); } },
    f4: { name: "Lotus", draw: function () { return flower("#3f93dd", "#fff3b0"); } }
  };
  var SEASONS = {
    s1: { name: "Spring", draw: function () {
      return '<path d="M30 72 C30 58 31 48 30 36" stroke="#6b4a2b" stroke-width="3.4" fill="none" stroke-linecap="round"/>' +
        '<path d="M30 48 C20 42 14 34 16 24 C26 28 31 37 30 48 Z" fill="#5cbf5a"/>' +
        '<path d="M30 42 C40 36 46 28 44 18 C34 22 29 31 30 42 Z" fill="#3fa34a"/>' +
        '<circle cx="21" cy="20" r="4.2" fill="#f7a3c0"/><circle cx="41" cy="14" r="4.2" fill="#f7a3c0"/><circle cx="33" cy="26" r="3.4" fill="#ffd1e0"/>';
    } },
    s2: { name: "Summer", draw: function () {
      var rays = "";
      for (var i = 0; i < 12; i++) {
        var a = i * 30 * Math.PI / 180;
        rays += '<line x1="' + (30 + Math.cos(a) * 17).toFixed(1) + '" y1="' + (40 + Math.sin(a) * 17).toFixed(1) + '" x2="' + (30 + Math.cos(a) * 25).toFixed(1) + '" y2="' + (40 + Math.sin(a) * 25).toFixed(1) + '" stroke="#f29c11" stroke-width="3.4" stroke-linecap="round"/>';
      }
      return rays + '<circle cx="30" cy="40" r="13.5" fill="#ffc531"/><circle cx="26" cy="36" r="4" fill="#fff4c4" opacity=".8"/>';
    } },
    s3: { name: "Autumn", draw: function () {
      return '<path d="M30 70 L30 50" stroke="#7a3d14" stroke-width="3" stroke-linecap="round"/>' +
        '<path d="M30 14 L35 27 L46 22 L42 34 L54 38 L43 44 L47 54 L30 50 L13 54 L17 44 L6 38 L18 34 L14 22 L25 27 Z" fill="#e8641b" stroke="#b9420c" stroke-width="1.4" stroke-linejoin="round"/>' +
        '<path d="M30 50 L30 24 M30 40 L40 32 M30 40 L20 32" stroke="#ffb27a" stroke-width="1.4" stroke-linecap="round"/>';
    } },
    s4: { name: "Winter", draw: function () {
      var s = '<g stroke="#3a86d4" stroke-width="3.2" stroke-linecap="round">';
      for (var i = 0; i < 6; i++) {
        var a = (i * 60 - 90) * Math.PI / 180;
        var ex = 30 + Math.cos(a) * 22, ey = 40 + Math.sin(a) * 22;
        var mx = 30 + Math.cos(a) * 13, my = 40 + Math.sin(a) * 13;
        s += '<line x1="30" y1="40" x2="' + ex.toFixed(1) + '" y2="' + ey.toFixed(1) + '"/>';
        [-1, 1].forEach(function (sgn) {
          var b = a + sgn * 0.75;
          s += '<line x1="' + mx.toFixed(1) + '" y1="' + my.toFixed(1) + '" x2="' + (mx + Math.cos(b) * 7).toFixed(1) + '" y2="' + (my + Math.sin(b) * 7).toFixed(1) + '"/>';
        });
      }
      return s + '</g><circle cx="30" cy="40" r="4" fill="#bfe0ff" stroke="#3a86d4" stroke-width="2"/>';
    } }
  };

  function faceSVG(face) {
    var k = face.charAt(0), v = face.slice(1);
    if (k === "d") return index(v, BLUE) + art(DOTS[v]());
    if (k === "b") return index(v, GREEN) + art(BAMBOO[v]());
    if (k === "c") {
      return index(v, RED) + glyph(NUMS[v], 32, 39, 27, NAVY, 700) + glyph("萬", 32, 71, 29, RED, 700);
    }
    if (k === "w") return index(v, INK, 16) + glyph(WINDS[v], 32, 60, 42, INK, 800);
    if (face === "rR") return glyph("中", 30, 58, 46, RED, 800);
    if (face === "rG") return glyph("發", 30, 58, 44, GREEN, 800);
    if (face === "rW") {
      return '<rect x="12" y="13" width="36" height="56" rx="4" fill="none" stroke="' + BLUE + '" stroke-width="4"/>' +
        '<rect x="18.5" y="19.5" width="23" height="43" rx="2" fill="none" stroke="' + BLUE + '" stroke-width="2"/>';
    }
    if (k === "f") return '<g transform="translate(3 0) scale(0.9)">' + FLOWERS[face].draw() + '</g>' + caption("FLOWER", "#b23a62");
    if (k === "s") return '<g transform="translate(3 0) scale(0.9)">' + SEASONS[face].draw() + '</g>' + caption("SEASON", "#9a5a0c");
    return "";
  }


  /* ═════════ Cartofia tile set ═════════ */
  var SKIN_DEFS =
    '<radialGradient id="mjc-skin" cx=".4" cy=".36" r=".66" fx=".34" fy=".28"><stop offset="0" stop-color="#ffe2b0"/><stop offset=".35" stop-color="#f2c27f"/><stop offset=".78" stop-color="#dfa25c"/><stop offset="1" stop-color="#bd8040"/></radialGradient>' +
    '<linearGradient id="mjc-fry" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e39a17"/><stop offset=".42" stop-color="#ffd14f"/><stop offset="1" stop-color="#d4800c"/></linearGradient>' +
    '<linearGradient id="mjc-fry2" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c46f0c"/><stop offset=".42" stop-color="#f2ad2e"/><stop offset="1" stop-color="#a85a06"/></linearGradient>' +
    '<radialGradient id="mjc-sack" cx=".42" cy=".38" r=".7"><stop offset="0" stop-color="#f1d6a2"/><stop offset=".6" stop-color="#d9b072"/><stop offset="1" stop-color="#b98a4c"/></radialGradient>' +
    '<linearGradient id="mjc-leaf" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7dc69c"/><stop offset=".55" stop-color="#1f9d55"/><stop offset="1" stop-color="#125b31"/></linearGradient>' +
    '<linearGradient id="mjc-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a"/><stop offset=".6" stop-color="#f4b91d"/><stop offset="1" stop-color="#c98a07"/></linearGradient>';

  var BROWN = "#3a2416";
  function f1(n) { return (Math.round(n * 10) / 10).toString(); }

  /* a Spud-crew potato face. o: { brow, glasses, sleepy } */
  function spud(cx, cy, rx, ry, o) {
    o = o || {};
    var eY = cy - ry * 0.08, eX = rx * 0.34, eR = Math.max(0.9, rx * 0.12);
    var s = '<g>' +
      '<path d="M' + f1(cx - rx) + ' ' + f1(cy) +
      ' C' + f1(cx - rx) + ' ' + f1(cy - ry * 0.95) + ' ' + f1(cx - rx * 0.3) + ' ' + f1(cy - ry * 1.04) + ' ' + f1(cx + rx * 0.1) + ' ' + f1(cy - ry) +
      ' C' + f1(cx + rx * 0.75) + ' ' + f1(cy - ry * 0.96) + ' ' + f1(cx + rx * 1.04) + ' ' + f1(cy - ry * 0.4) + ' ' + f1(cx + rx) + ' ' + f1(cy + ry * 0.1) +
      ' C' + f1(cx + rx * 0.96) + ' ' + f1(cy + ry * 0.85) + ' ' + f1(cx + rx * 0.35) + ' ' + f1(cy + ry * 1.02) + ' ' + f1(cx - rx * 0.1) + ' ' + f1(cy + ry) +
      ' C' + f1(cx - rx * 0.7) + ' ' + f1(cy + ry * 0.98) + ' ' + f1(cx - rx) + ' ' + f1(cy + ry * 0.6) + ' ' + f1(cx - rx) + ' ' + f1(cy) + 'Z" fill="url(#mjc-skin)" stroke="#a86a31" stroke-width="' + f1(Math.max(0.5, rx * 0.06)) + '"/>' +
      '<circle cx="' + f1(cx + rx * 0.5) + '" cy="' + f1(cy + ry * 0.55) + '" r="' + f1(rx * 0.07) + '" fill="#bd8040"/>' +
      '<circle cx="' + f1(cx - rx * 0.62) + '" cy="' + f1(cy - ry * 0.42) + '" r="' + f1(rx * 0.06) + '" fill="#bd8040"/>';
    if (rx >= 7) {
      s += '<ellipse cx="' + f1(cx - eX - rx * 0.1) + '" cy="' + f1(eY + ry * 0.3) + '" rx="' + f1(rx * 0.16) + '" ry="' + f1(ry * 0.09) + '" fill="#f08a8a" opacity=".55"/>' +
        '<ellipse cx="' + f1(cx + eX + rx * 0.1) + '" cy="' + f1(eY + ry * 0.3) + '" rx="' + f1(rx * 0.16) + '" ry="' + f1(ry * 0.09) + '" fill="#f08a8a" opacity=".55"/>';
    }
    if (o.glasses) {
      s += '<path d="M' + f1(cx - eX - rx * 0.22) + ' ' + f1(eY - ry * 0.12) + ' h' + f1(rx * 0.44) + ' l-' + f1(rx * 0.05) + ' ' + f1(ry * 0.26) + ' h-' + f1(rx * 0.34) + 'Z M' + f1(cx + eX - rx * 0.22) + ' ' + f1(eY - ry * 0.12) + ' h' + f1(rx * 0.44) + ' l-' + f1(rx * 0.05) + ' ' + f1(ry * 0.26) + ' h-' + f1(rx * 0.34) + 'Z" fill="#1d1a2b"/>' +
        '<path d="M' + f1(cx - eX + rx * 0.22) + ' ' + f1(eY - ry * 0.06) + ' H' + f1(cx + eX - rx * 0.22) + '" stroke="#1d1a2b" stroke-width="' + f1(rx * 0.07) + '"/>';
    } else if (o.sleepy) {
      s += '<path d="M' + f1(cx - eX - eR) + ' ' + f1(eY) + ' q' + f1(eR) + ' ' + f1(eR * 0.9) + ' ' + f1(eR * 2) + ' 0 M' + f1(cx + eX - eR) + ' ' + f1(eY) + ' q' + f1(eR) + ' ' + f1(eR * 0.9) + ' ' + f1(eR * 2) + ' 0" stroke="' + BROWN + '" stroke-width="' + f1(eR * 0.6) + '" fill="none" stroke-linecap="round"/>';
    } else {
      s += '<circle cx="' + f1(cx - eX) + '" cy="' + f1(eY) + '" r="' + f1(eR) + '" fill="' + BROWN + '"/>' +
        '<circle cx="' + f1(cx + eX) + '" cy="' + f1(eY) + '" r="' + f1(eR) + '" fill="' + BROWN + '"/>';
      if (rx >= 6) s += '<circle cx="' + f1(cx - eX + eR * 0.35) + '" cy="' + f1(eY - eR * 0.35) + '" r="' + f1(eR * 0.38) + '" fill="#fff"/>' +
        '<circle cx="' + f1(cx + eX + eR * 0.35) + '" cy="' + f1(eY - eR * 0.35) + '" r="' + f1(eR * 0.38) + '" fill="#fff"/>';
    }
    if (o.brow) {
      s += '<path d="M' + f1(cx - eX - eR * 1.6) + ' ' + f1(eY - eR * 2.4) + ' L' + f1(cx - eX + eR * 1.4) + ' ' + f1(eY - eR * 1.3) +
        ' M' + f1(cx + eX + eR * 1.6) + ' ' + f1(eY - eR * 2.4) + ' L' + f1(cx + eX - eR * 1.4) + ' ' + f1(eY - eR * 1.3) + '" stroke="' + BROWN + '" stroke-width="' + f1(eR * 0.7) + '" stroke-linecap="round"/>';
    }
    s += '<path d="M' + f1(cx - rx * 0.2) + ' ' + f1(cy + ry * 0.3) + ' Q' + f1(cx) + ' ' + f1(cy + ry * (o.brow ? 0.42 : 0.52)) + ' ' + f1(cx + rx * 0.2) + ' ' + f1(cy + ry * 0.3) + '" stroke="' + BROWN + '" stroke-width="' + f1(Math.max(0.7, rx * 0.08)) + '" fill="none" stroke-linecap="round"/>';
    return s + '</g>';
  }

  function fry(cx, cy, len, w, alt) {
    var x = cx - w / 2, y = cy - len / 2;
    return '<g><rect x="' + f1(x) + '" y="' + f1(y) + '" width="' + f1(w) + '" height="' + f1(len) + '" rx="' + f1(w * 0.28) + '" fill="url(#' + (alt ? "mjc-fry2" : "mjc-fry") + ')" stroke="#9a5406" stroke-width="1"/>' +
      '<rect x="' + f1(x + w * 0.3) + '" y="' + f1(y + 1.6) + '" width="' + f1(w * 0.18) + '" height="' + f1(len * 0.55) + '" rx=".8" fill="#fff6d0" opacity=".7"/>' +
      '<circle cx="' + f1(cx + w * 0.18) + '" cy="' + f1(y + len * 0.72) + '" r=".7" fill="#fffdf4"/></g>';
  }

  function sack(num) {
    return '<path d="M16 30 C12 44 11 62 17 70 C24 76 36 76 43 70 C49 62 48 44 44 30 Z" fill="url(#mjc-sack)" stroke="#9c6b33" stroke-width="1.2"/>' +
      '<path d="M18 31 C20 24 23 21 25 18 L35 18 C37 21 40 24 42 31 Z" fill="#e3c08a" stroke="#9c6b33" stroke-width="1.1"/>' +
      '<path d="M22 18 C24 13 28 12 30 15 C32 12 36 13 38 18" fill="#f2d5a0" stroke="#9c6b33" stroke-width="1"/>' +
      '<rect x="17.5" y="27.5" width="25" height="5" rx="2.4" fill="#c8322b"/>' +
      '<path d="M20 40 l3 2 M38 44 l3-2 M24 64 l2 2 M37 63 l2-2" stroke="#b08048" stroke-width="1" stroke-linecap="round"/>' +
      '<text x="30" y="62" text-anchor="middle" font-family="Outfit,\'Segoe UI\',Arial,sans-serif" font-weight="800" font-size="25" fill="#c8322b">' + num + '</text>';
  }

  function blossom(petal, edge) {
    var p = "";
    for (var i = 0; i < 5; i++) {
      var a = (i * 72 - 90) * Math.PI / 180, x = 30 + Math.cos(a) * 15, y = 31 + Math.sin(a) * 15;
      p += '<path d="M30 31 Q' + f1(30 + Math.cos(a - 0.62) * 19) + ' ' + f1(31 + Math.sin(a - 0.62) * 19) + ' ' + f1(x + Math.cos(a) * 4) + ' ' + f1(y + Math.sin(a) * 4) +
        ' Q' + f1(30 + Math.cos(a + 0.62) * 19) + ' ' + f1(31 + Math.sin(a + 0.62) * 19) + ' 30 31Z" fill="' + petal + '" stroke="' + edge + '" stroke-width="1.1"/>';
    }
    return '<path d="M30 44 C30 54 29 62 30 70" stroke="#1f9d55" stroke-width="3" fill="none" stroke-linecap="round"/>' +
      '<path d="M30 58 C21 52 14 55 12 61 C19 63 25 62 30 58Z" fill="url(#mjc-leaf)"/>' +
      '<path d="M30 63 C39 57 46 59 48 65 C41 67 35 66 30 63Z" fill="url(#mjc-leaf)"/>' +
      p + '<path d="M26 32 L30 20 L34 32 Z" fill="#ffcf3a" stroke="#d99a0a" stroke-width=".9"/><circle cx="30" cy="31" r="4.4" fill="#ffd84a" stroke="#d99a0a" stroke-width=".9"/>';
  }

  var C_DOTS = {
    1: function () { return spud(30, 42, 21, 19); },
    2: function () { return spud(30, 23, 13, 11.5) + spud(30, 60, 13, 11.5); },
    3: function () { return spud(16, 19, 11, 9.5) + spud(30, 42, 11, 9.5) + spud(44, 65, 11, 9.5); },
    4: function () { return spud(17, 25, 11.5, 10.5) + spud(43, 25, 11.5, 10.5) + spud(17, 59, 11.5, 10.5) + spud(43, 59, 11.5, 10.5); },
    5: function () { return spud(15, 20, 10, 9) + spud(45, 20, 10, 9) + spud(30, 42, 10, 9) + spud(15, 64, 10, 9) + spud(45, 64, 10, 9); },
    6: function () { var s = ""; [18, 42].forEach(function (x) { [17, 42, 67].forEach(function (y) { s += spud(x, y, 10.5, 9.5); }); }); return s; },
    7: function () {
      return spud(13, 13, 8.5, 7.5) + spud(30, 21, 8.5, 7.5) + spud(47, 29, 8.5, 7.5) +
        spud(18, 50, 10, 8.5) + spud(42, 50, 10, 8.5) + spud(18, 69, 10, 8.5) + spud(42, 69, 10, 8.5);
    },
    8: function () { var s = ""; [13, 31, 49, 67].forEach(function (y) { s += spud(18, y, 9.5, 8.2) + spud(42, y, 9.5, 8.2); }); return s; },
    9: function () { var s = ""; [16, 42, 68].forEach(function (y) { s += spud(11, y, 9, 8.3) + spud(30, y, 9, 8.3) + spud(49, y, 9, 8.3); }); return s; }
  };
  var C_FRIES = {
    1: function () {
      return fry(21, 22, 30, 7) + fry(30, 18, 34, 7, true) + fry(39, 22, 30, 7) + fry(25.5, 27, 26, 6.5, true) + fry(34.5, 27, 26, 6.5) +
        '<path d="M13 34 L47 34 L42 72 L18 72 Z" fill="#8b5cf6" stroke="#5b34b8" stroke-width="1.2"/>' +
        '<path d="M13 34 L47 34 L46 40 L14 40 Z" fill="#a98bff"/>' + spud(30, 55, 9, 8);
    },
    2: function () { return fry(30, 24, 28, 10) + fry(30, 60, 28, 10, true); },
    3: function () { return fry(30, 23, 28, 10) + fry(17, 60, 28, 10, true) + fry(43, 60, 28, 10, true); },
    4: function () { return fry(18, 24, 28, 10) + fry(42, 24, 28, 10, true) + fry(18, 60, 28, 10, true) + fry(42, 60, 28, 10); },
    5: function () { return fry(13, 23, 26, 9) + fry(47, 23, 26, 9, true) + fry(30, 42, 26, 9, true) + fry(13, 61, 26, 9, true) + fry(47, 61, 26, 9); },
    6: function () { var s = ""; [13, 30, 47].forEach(function (x, i) { s += fry(x, 24, 28, 9, i === 1) + fry(x, 60, 28, 9, i !== 1); }); return s; },
    7: function () { var s = fry(30, 14, 20, 9, true); [13, 30, 47].forEach(function (x) { s += fry(x, 41, 23, 9) + fry(x, 67, 23, 9); }); return s; },
    8: function () { var s = ""; [9, 23, 37, 51].forEach(function (x, i) { s += fry(x, 24, 28, 8, i % 2) + fry(x, 60, 28, 8, !(i % 2)); }); return s; },
    9: function () { var s = ""; [17, 42, 67].forEach(function (y) { s += fry(13, y, 22, 9) + fry(30, y, 22, 9, true) + fry(47, y, 22, 9); }); return s; }
  };

  var C_HONOURS = {
    wE: function () { /* crown spud */
      return spud(30, 50, 19, 17) +
        '<path d="M15 32 L18 17 L24 26 L30 13 L36 26 L42 17 L45 32 Z" fill="url(#mjc-gold)" stroke="#b07a06" stroke-width="1.1" stroke-linejoin="round"/>' +
        '<circle cx="18" cy="16" r="2.4" fill="#ffd84a"/><circle cx="30" cy="12" r="2.6" fill="#ffd84a"/><circle cx="42" cy="16" r="2.4" fill="#ffd84a"/>' +
        '<circle cx="30" cy="27" r="2.6" fill="#c8322b"/>';
    },
    wS: function () { /* sprout spud */
      return spud(30, 52, 19, 17) +
        '<path d="M30 36 C30 30 30 26 31 21" stroke="#1f9d55" stroke-width="2.6" fill="none" stroke-linecap="round"/>' +
        '<path d="M31 22 C22 24 14 20 13 12 C22 10 29 14 31 22Z" fill="url(#mjc-leaf)"/>' +
        '<path d="M31 22 C38 16 47 15 51 20 C45 26 37 26 31 22Z" fill="url(#mjc-leaf)"/>';
    },
    wW: function () { /* potato wedge */
      return '<path d="M12 68 C10 48 20 26 42 16 C48 14 51 18 49 24 C44 40 40 54 40 68 Z" fill="url(#mjc-fry)" stroke="#b9700f" stroke-width="1.3" stroke-linejoin="round"/>' +
        '<path d="M42 16 C48 14 51 18 49 24 C46 34 43 44 41 54" fill="none" stroke="#8a4f12" stroke-width="3.4" stroke-linecap="round" opacity=".55"/>' +
        '<circle cx="24" cy="48" r="2.2" fill="' + BROWN + '"/><circle cx="34" cy="46" r="2.2" fill="' + BROWN + '"/>' +
        '<circle cx="24.8" cy="47.2" r=".8" fill="#fff"/><circle cx="34.8" cy="45.2" r=".8" fill="#fff"/>' +
        '<path d="M25 55 Q29.5 59 34 54" stroke="' + BROWN + '" stroke-width="1.6" fill="none" stroke-linecap="round"/>' +
        '<circle cx="42" cy="15" r="3.4" fill="#e23b3b"/>';
    },
    wN: function () { /* headphones spud */
      return spud(30, 46, 19, 18) +
        '<path d="M11 44 C10 24 20 16 30 16 C40 16 50 24 49 44" fill="none" stroke="#7c5bf5" stroke-width="4" stroke-linecap="round"/>' +
        '<rect x="5" y="38" width="10" height="16" rx="5" fill="#ff6b4a" stroke="#b8391f" stroke-width="1"/>' +
        '<rect x="45" y="38" width="10" height="16" rx="5" fill="#ff6b4a" stroke="#b8391f" stroke-width="1"/>';
    },
    rR: function () { /* devil spud */
      return spud(30, 48, 20, 19, { brow: true }) +
        '<path d="M15 36 C11 28 12 21 16 16 C17 23 20 28 23 31Z" fill="#d62b2b" stroke="#8f1515" stroke-width="1"/>' +
        '<path d="M45 36 C49 28 48 21 44 16 C43 23 40 28 37 31Z" fill="#d62b2b" stroke="#8f1515" stroke-width="1"/>';
    },
    rG: function () { /* potato plant */
      return '<path d="M8 52 H52" stroke="#7a4a22" stroke-width="2.2" stroke-linecap="round" opacity=".75"/>' +
        '<path d="M30 52 V24" stroke="#1f9d55" stroke-width="3.4" stroke-linecap="round"/>' +
        '<path d="M30 42 C17 41 7 32 7 19 C21 19 29 29 30 42Z" fill="url(#mjc-leaf)" stroke="#125b31" stroke-width=".8"/>' +
        '<path d="M30 38 C43 37 53 28 53 15 C39 15 31 25 30 38Z" fill="url(#mjc-leaf)" stroke="#125b31" stroke-width=".8"/>' +
        '<path d="M30 30 C23 23 23 12 30 4 C37 12 37 23 30 30Z" fill="url(#mjc-leaf)" stroke="#125b31" stroke-width=".8"/>' +
        '<path d="M30 52 C26 56 22 58 19 60 M30 52 C34 56 38 58 41 60" stroke="#a8763c" stroke-width="1.6" fill="none"/>' +
        spud(18, 66, 10, 8.5) + spud(42, 66, 10, 8.5);
    },
    rW: function () { /* bowl of mash */
      return '<path d="M20 28 c-3-4 3-6 0-10 M30 26 c-3-4 3-6 0-10 M40 28 c-3-4 3-6 0-10" stroke="#9fb4d8" stroke-width="1.8" fill="none" stroke-linecap="round"/>' +
        '<path d="M10 44 C12 36 20 31 30 31 C40 31 48 36 50 44 Z" fill="#fffdf6" stroke="#d6d0c0" stroke-width="1"/>' +
        '<path d="M16 42 C19 37 25 35 30 36 M34 36 C39 36 43 38 45 42" stroke="#e5dfcf" stroke-width="1.4" fill="none" stroke-linecap="round"/>' +
        '<rect x="25" y="32" width="10" height="7" rx="1.5" fill="#ffd84a" stroke="#d9a90f" stroke-width=".8" transform="rotate(-8 30 35)"/>' +
        '<path d="M7 44 H53 C52 58 43 68 30 68 C17 68 8 58 7 44 Z" fill="#1f5fbf" stroke="#173f80" stroke-width="1.2"/>' +
        '<path d="M12 50 H48" stroke="#fff" stroke-width="2.2" opacity=".85"/><path d="M15 56 H45" stroke="#7cc8ff" stroke-width="1.6" opacity=".8"/>' +
        '<rect x="22" y="68" width="16" height="4" rx="2" fill="#173f80"/>';
    }
  };

  var C_FLOWERS = {
    f1: function () { return blossom("#fbf7ff", "#b9a7d8"); },
    f2: function () { return blossom("#a77be0", "#6c43b0"); },
    f3: function () { return blossom("#f283ad", "#c24c78"); },
    f4: function () { return blossom("#7d9cf2", "#4462c4"); }
  };
  var C_SEASONS = {
    s1: function () { /* spring: blossom + sprout */
      return spud(30, 50, 19, 17) +
        '<path d="M30 34 C30 28 31 24 33 20" stroke="#1f9d55" stroke-width="2.2" fill="none" stroke-linecap="round"/>' +
        '<path d="M33 21 C26 21 21 17 21 11 C28 11 32 15 33 21Z" fill="url(#mjc-leaf)"/>' +
        '<g transform="translate(26 4) scale(.5)">' + blossom("#f7a3c0", "#d0628a").replace(/<path d="M30 44[\s\S]*?url\(#mjc-leaf\)"\/>/, "") + '</g>';
    },
    s2: function () { /* summer: sunglasses */
      return '<circle cx="47" cy="15" r="7" fill="#ffc531"/><path d="M47 4 v3 M47 23 v3 M36 15 h3 M55 15 h3 M39 7 l2 2 M53 21 l2 2 M55 7 l-2 2" stroke="#f29c11" stroke-width="2" stroke-linecap="round"/>' +
        spud(28, 48, 19, 18, { glasses: true });
    },
    s3: function () { /* autumn: scarf + leaf */
      return spud(30, 42, 19, 18) +
        '<path d="M12 56 C20 62 40 62 48 56 L48 62 C40 68 20 68 12 62 Z" fill="#e8641b" stroke="#b9420c" stroke-width="1"/>' +
        '<path d="M38 62 L42 74 L35 74 L33 64 Z" fill="#e8641b" stroke="#b9420c" stroke-width="1"/>' +
        '<path d="M16 59 h4 M24 61 h4 M32 61 h4 M40 59 h4" stroke="#ffd0a8" stroke-width="1.6"/>' +
        '<path d="M50 20 L52 26 L57 24 L55 29 L59 31 L54 33 L55 37 L50 35 L45 37 L46 33 L41 31 L45 29 L43 24 L48 26 Z" fill="#d9a21c" transform="rotate(20 50 30)"/>';
    },
    s4: function () { /* winter: Santa hat */
      return spud(30, 50, 19, 17) +
        '<path d="M12 36 C14 22 24 12 36 12 C44 12 50 18 52 26 C46 22 40 22 38 26 C44 28 48 32 48 36 Z" fill="#d62b2b" stroke="#8f1515" stroke-width="1"/>' +
        '<rect x="10" y="33" width="40" height="8" rx="4" fill="#fffdf6" stroke="#ddd6c4" stroke-width=".8"/>' +
        '<circle cx="52" cy="28" r="5" fill="#fffdf6" stroke="#ddd6c4" stroke-width=".8"/>' +
        '<circle cx="14" cy="16" r="1.4" fill="#cfe6ff"/><circle cx="8" cy="26" r="1.1" fill="#cfe6ff"/><circle cx="53" cy="12" r="1.2" fill="#cfe6ff"/>';
    }
  };

  function cartofiaSVG(face) {
    var k = face.charAt(0), v = face.slice(1);
    if (k === "d") return index(v, "#9a5a1c") + art(C_DOTS[v]());
    if (k === "b") return index(v, "#c97a12") + art(C_FRIES[v]());
    if (k === "c") return index(v, RED) + art(sack(v));
    if (k === "w") return index(v, INK, 16) + art(C_HONOURS[face]());
    if (k === "r") return art(C_HONOURS[face]());
    if (k === "f") return '<g transform="translate(3 0) scale(0.9)">' + C_FLOWERS[face]() + '</g>' + caption("FLOWER", "#7b4fc4");
    if (k === "s") return '<g transform="translate(3 0) scale(0.9)">' + C_SEASONS[face]() + '</g>' + caption("SEASON", "#9a5a0c");
    return "";
  }

  var SETS = { cartofia: cartofiaSVG, classic: faceSVG };

  function label(face, set) {
    var k = face.charAt(0), v = face.slice(1);
    if (set === "cartofia") {
      if (k === "d") return v + (v === "1" ? " spud" : " spuds");
      if (k === "b") return v === "1" ? "Fries carton" : v + " fries";
      if (k === "c") return "Potato sack " + v;
      var names = { wE: "Crown spud (East)", wS: "Sprout spud (South)", wW: "Potato wedge (West)", wN: "Headphones spud (North)",
        rR: "Devil spud (red)", rG: "Potato plant (green)", rW: "Bowl of mash (white)" };
      if (names[face]) return names[face];
      if (k === "f") return ["White", "Purple", "Pink", "Blue"][Number(v) - 1] + " potato flower";
      if (k === "s") return ["Spring", "Summer", "Autumn", "Winter"][Number(v) - 1] + " spud (season)";
    }
    if (k === "d") return v + " of dots";
    if (k === "b") return v + " of bamboo";
    if (k === "c") return v + " of characters";
    if (k === "w") return WIND_NAMES[v] + " wind";
    if (face === "rR") return "Red dragon";
    if (face === "rG") return "Green dragon";
    if (face === "rW") return "White dragon";
    if (k === "f") return FLOWERS[face].name + " flower";
    if (k === "s") return SEASONS[face].name + " season";
    return face;
  }

  var ALL = [];
  ["d", "b", "c"].forEach(function (s) { for (var i = 1; i <= 9; i++) ALL.push(s + i); });
  ALL = ALL.concat(["wE", "wS", "wW", "wN", "rR", "rG", "rW", "f1", "f2", "f3", "f4", "s1", "s2", "s3", "s4"]);

  function mount() {
    if (document.getElementById("mj-sprite")) return;
    var NS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("id", "mj-sprite");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("width", "0"); svg.setAttribute("height", "0");
    svg.style.position = "absolute"; svg.style.width = "0"; svg.style.height = "0"; svg.style.overflow = "hidden";
    var html = "<defs>" + SKIN_DEFS;
    Object.keys(SETS).forEach(function (set) {
      ALL.forEach(function (f) { html += '<symbol id="mj-' + set + "-" + f + '" viewBox="0 0 60 80">' + SETS[set](f) + "</symbol>"; });
    });
    svg.innerHTML = html + "</defs>";
    document.body.insertBefore(svg, document.body.firstChild);
  }

  window.MahjongTiles = {
    mount: mount, label: label, ALL: ALL, SETS: Object.keys(SETS),
    defs: SKIN_DEFS, svgFor: function (face, set) { return (SETS[set] || cartofiaSVG)(face); }
  };
})();

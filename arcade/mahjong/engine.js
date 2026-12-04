/*
  Mahjong Solitaire — game engine (no DOM). Runs in the browser and in Node
  (tests/engine.test.js), so it must never touch window/document or
  Math.random: every level is rebuilt from its seed and must come out the
  same on every device.

  How a level is built (createLevel):
    1. levelConfig(n) picks a layout, a mirror and a seed for level n.
    2. removalOrder() plays the empty board BACKWARDS: starting from the full
       layout it removes two currently-free spots at a time until nothing is
       left. Because that sequence is a legal way to clear the board, the
       finished deal is always solvable.
    3. Each removed pair gets a face. Small boards use every face once
       (each tile has exactly ONE partner), which makes them impossible to
       get stuck on (see "never stuck" below). Bigger boards must reuse
       faces, and then a wrong choice can trap you.
    4. For those bigger boards several candidate deals are built and each is
       played many times by a "random player" (stuckRate). Deals differ a
       lot (0%–100% stuck on the same layout), so the level keeps the
       candidate closest to its difficulty target: early levels get the
       kindest deal, late levels a trickier one.

  "Never stuck" (why unique faces are safe): removing tiles only ever frees
  other tiles, never blocks them. If every face has exactly one partner, any
  match the player makes is a match the solution makes too, and every
  remaining step of the solution stays legal. So any order works.
*/
(function (root) {
  "use strict";

  var Layouts = (typeof module !== "undefined" && module.exports)
    ? require("./layouts.js") : root.MahjongLayouts;

  var MAX_LEVEL = 1000;

  /* ───────── seeded randomness ───────── */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash32(n) {
    var h = (n | 0) ^ 0x9E3779B9;
    h = Math.imul(h ^ (h >>> 16), 0x85EBCA6B);
    h = Math.imul(h ^ (h >>> 13), 0xC2B2AE35);
    return (h ^ (h >>> 16)) >>> 0;
  }
  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  /* ───────── faces ─────────
     d = dots, b = bamboo, c = characters (1–9, four of each)
     w = winds E S W N, r = dragons (red, green, white)
     f = flowers 1–4, s = seasons 1–4 (one of each; any flower matches any
     flower, any season matches any season) */
  var NORMAL = [];
  ["d", "b", "c"].forEach(function (s) { for (var i = 1; i <= 9; i++) NORMAL.push(s + i); });
  ["wE", "wS", "wW", "wN", "rR", "rG", "rW"].forEach(function (f) { NORMAL.push(f); });
  var FLOWERS = ["f1", "f2", "f3", "f4"];
  var SEASONS = ["s1", "s2", "s3", "s4"];

  function groupOf(face) {
    var c = face.charAt(0);
    if (c === "f") return "F";
    if (c === "s") return "S";
    return face;
  }
  function matches(a, b) { return a != null && b != null && groupOf(a) === groupOf(b); }

  /* ───────── geometry ───────── */
  function buildBoard(positions) {
    var n = positions.length, left = [], right = [], above = [], below = [];
    for (var i = 0; i < n; i++) { left.push([]); right.push([]); above.push([]); below.push([]); }
    for (i = 0; i < n; i++) {
      var a = positions[i];
      for (var j = 0; j < n; j++) {
        if (i === j) continue;
        var b = positions[j];
        var dy = Math.abs(a.y - b.y), dx = Math.abs(a.x - b.x);
        if (b.z === a.z && dy < 2) {
          if (a.x - b.x === 2) left[i].push(j);
          else if (b.x - a.x === 2) right[i].push(j);
        } else if (b.z > a.z && dx < 2 && dy < 2) {
          above[i].push(j);
          below[j].push(i);
        }
      }
    }
    return { n: n, pos: positions, left: left, right: right, above: above, below: below };
  }

  function anyPresent(list, present) {
    for (var k = 0; k < list.length; k++) if (present[list[k]]) return true;
    return false;
  }
  function isFree(board, present, i) {
    if (!present[i]) return false;
    if (anyPresent(board.above[i], present)) return false;
    return !anyPresent(board.left[i], present) || !anyPresent(board.right[i], present);
  }
  function freeTiles(board, present) {
    var out = [];
    for (var i = 0; i < board.n; i++) if (isFree(board, present, i)) out.push(i);
    return out;
  }
  function countPresent(present) {
    var c = 0;
    for (var i = 0; i < present.length; i++) if (present[i]) c++;
    return c;
  }

  /* ───────── backwards construction ───────── */
  /* Weight: prefer taking high tiles and tiles that sit on others, so the
     simulation doesn't strand a two-tile stack at the end. */
  function weightOf(board, present, i) {
    var w = 1 + 3 * board.pos[i].z;
    var under = board.below[i];
    for (var k = 0; k < under.length; k++) if (present[under[k]]) w += 2;
    return w;
  }
  function weightedPick(list, board, present, rng) {
    var total = 0, ws = [];
    for (var k = 0; k < list.length; k++) { var w = weightOf(board, present, list[k]); ws.push(w); total += w; }
    var r = rng() * total;
    for (k = 0; k < list.length; k++) { r -= ws[k]; if (r <= 0) return k; }
    return list.length - 1;
  }

  function removalOrder(board, presentInit, rng, maxTries) {
    var total = countPresent(presentInit);
    for (var attempt = 0; attempt < (maxTries || 400); attempt++) {
      var present = presentInit.slice(), left = total, order = [];
      while (left > 0) {
        var free = freeTiles(board, present);
        if (free.length < 2) break;
        var ka = weightedPick(free, board, present, rng);
        var a = free[ka]; free.splice(ka, 1);
        var b = free[weightedPick(free, board, present, rng)];
        present[a] = false; present[b] = false; left -= 2;
        order.push([a, b]);
      }
      if (left === 0) return order;
    }
    return null;
  }

  /* Build N pair tokens for a fresh deal. */
  function freshTokens(N, rng, bonus) {
    var pool = shuffle(NORMAL.slice(), rng);
    if (bonus) {
      /* slot the flowers/seasons in at random places so small boards only
         sometimes get them */
      var at1 = Math.floor(rng() * (pool.length + 1)); pool.splice(at1, 0, "F");
      var at2 = Math.floor(rng() * (pool.length + 1)); pool.splice(at2, 0, "S");
    }
    var groups = [];
    if (N <= pool.length) groups = pool.slice(0, N);
    else {
      groups = pool.slice();
      var dupOrder = shuffle(pool.slice(), rng);
      for (var d = 0; groups.length < N; d++) groups.push(dupOrder[d % dupOrder.length]);
    }
    var bonusFaces = { F: shuffle(FLOWERS.slice(), rng), S: shuffle(SEASONS.slice(), rng) };
    return groups.map(function (g) {
      if (g === "F" || g === "S") {
        var list = bonusFaces[g];
        return { g: g, faces: [list.shift(), list.shift()] };
      }
      return { g: g, faces: [g, g] };
    });
  }

  /* Tokens from the faces still on the board (for a reshuffle). */
  function tokensFromBoard(faces, present) {
    var byGroup = {};
    for (var i = 0; i < faces.length; i++) {
      if (!present[i]) continue;
      var g = groupOf(faces[i]);
      (byGroup[g] = byGroup[g] || []).push(faces[i]);
    }
    var out = [];
    Object.keys(byGroup).sort().forEach(function (g) {
      var list = byGroup[g].sort();
      for (var k = 0; k + 1 < list.length; k += 2) out.push({ g: g, faces: [list[k], list[k + 1]] });
    });
    return out;
  }

  function applyTokens(order, tokens, faces) {
    for (var k = 0; k < order.length; k++) {
      faces[order[k][0]] = tokens[k].faces[0];
      faces[order[k][1]] = tokens[k].faces[1];
    }
    return faces;
  }

  /* ───────── levels ───────── */
  var SORTED = Layouts.list.map(function (d) {
    return { def: d, positions: Layouts.expand(d) };
  }).sort(function (a, b) { return a.positions.length - b.positions.length || (a.def.id < b.def.id ? -1 : 1); });

  function targetTiles(n) { return 16 + 128 * (1 - Math.exp(-(n - 1) / 110)); }

  function candidatesFor(n) {
    var t = targetTiles(n);
    var c = SORTED.filter(function (L) {
      var k = L.positions.length;
      return k >= t * 0.82 && k <= t * 1.12;
    });
    if (c.length < 3) {
      c = SORTED.slice().sort(function (a, b) {
        return Math.abs(a.positions.length - t) - Math.abs(b.positions.length - t);
      }).slice(0, 3);
    }
    return c;
  }
  function rawPick(n) {
    var c = candidatesFor(n);
    return c[hash32(n * 31 + 7) % c.length];
  }

  function levelConfig(n) {
    n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(n) || 1)));
    var pick;
    if (n === 1) pick = SORTED.filter(function (L) { return L.def.id === "square"; })[0];
    else {
      var c = candidatesFor(n);
      var idx = hash32(n * 31 + 7) % c.length;
      pick = c[idx];
      var prev = n > 2 ? rawPick(n - 1) : SORTED[0];
      if (c.length > 1 && prev && prev.def.id === pick.def.id) pick = c[(idx + 1) % c.length];
    }
    var h = hash32(n * 977 + 3);
    return {
      level: n,
      layoutId: pick.def.id,
      layoutName: pick.def.name,
      mirrorX: n > 1 && (h & 1) === 1,
      mirrorY: n > 1 && (h & 2) === 2,
      seed: hash32(n * 2654435761 + 12345),
      /* share of random plays allowed to end stuck: 0 = pick the kindest deal */
      stuckTarget: n <= 150 ? 0 : Math.min(0.5, (n - 150) / 850 * 0.5),
      bonus: n > 15
    };
  }

  function layoutPositions(cfg) {
    var src = Layouts.expand(Layouts.byId[cfg.layoutId]);
    var maxX = 0, maxY = 0;
    src.forEach(function (p) { if (p.x > maxX) maxX = p.x; if (p.y > maxY) maxY = p.y; });
    var out = src.map(function (p) {
      return { x: cfg.mirrorX ? maxX - p.x : p.x, y: cfg.mirrorY ? maxY - p.y : p.y, z: p.z };
    });
    out.sort(function (a, b) { return a.z - b.z || a.y - b.y || a.x - b.x; });
    return out;
  }

  function deal(board, rng, opts) {
    var all = [];
    for (var i = 0; i < board.n; i++) all.push(true);
    var order = removalOrder(board, all, rng, 600);
    if (!order) return null;
    var tokens = shuffle(freshTokens(order.length, rng, opts.bonus), rng);
    var faces = applyTokens(order, tokens, new Array(board.n));
    return { faces: faces, solution: order };
  }

  /* Share of `plays` random games (any visible match, picked at random)
     that end with no moves left. */
  function stuckRate(board, faces, plays, seed) {
    var all = [];
    for (var i = 0; i < board.n; i++) all.push(true);
    return stuckRateFrom(board, faces, all, plays, seed);
  }

  /* Candidate deals for level n come from one seeded stream, so candidate k
     is always the same deal. */
  function candidateDeals(n, upTo, each) {
    var cfg = levelConfig(n);
    var positions = layoutPositions(cfg);
    var board = buildBoard(positions);
    var rng = mulberry32(cfg.seed);
    for (var k = 0; k <= upTo; k++) {
      var d = deal(board, rng, cfg);
      if (!d) throw new Error("Could not build level " + n);
      if (each(k, d, cfg, board, positions) === false) break;
    }
    return { cfg: cfg, board: board, positions: positions };
  }

  /* Offline (tools/build-level-table.js): which of the first `count`
     candidates comes closest to the level's stuck target. */
  function chooseCandidate(n, count, plays) {
    var best = { k: 0, stuck: 1, score: 2 };
    candidateDeals(n, count - 1, function (k, d, cfg, board) {
      if (isUnique(d.faces)) { best = { k: k, stuck: 0, score: 0 }; return false; }
      var rate = stuckRate(board, d.faces, plays, (cfg.seed ^ (k * 2246822519)) >>> 0);
      var score = Math.abs(rate - cfg.stuckTarget);
      if (score < best.score - 1e-9 || (Math.abs(score - best.score) < 1e-9 && rate < best.stuck)) {
        best = { k: k, stuck: rate, score: score };
      }
      if (score <= 0.025) return false;
    });
    return best;
  }

  function tableIndex(n) {
    var T = (typeof module !== "undefined" && module.exports)
      ? (function () { try { return require("./level-table.js"); } catch (e) { return ""; } })()
      : root.MahjongLevelTable || "";
    var c = T.charAt(n - 1);
    return c ? parseInt(c, 36) : 0;
  }

  function createLevel(n, candidate) {
    n = Math.max(1, Math.min(MAX_LEVEL, Math.floor(Number(n) || 1)));
    var want = candidate != null ? candidate : tableIndex(n);
    var chosen = null;
    var built = candidateDeals(n, want, function (k, d) {
      chosen = d;
      if (isUnique(d.faces)) return false; /* unique deals: the first one is as good as any */
    });
    var cfg = built.cfg, board = built.board;
    return {
      level: cfg.level, cfg: cfg, name: cfg.layoutName, positions: built.positions, board: board,
      faces: chosen.faces, solution: chosen.solution, tiles: board.n, pairs: board.n / 2,
      par: parSeconds(board.n), unique: isUnique(chosen.faces)
    };
  }

  function isUnique(faces) {
    var seen = {};
    for (var i = 0; i < faces.length; i++) {
      var g = groupOf(faces[i]);
      seen[g] = (seen[g] || 0) + 1;
      if (seen[g] > 2) return false;
    }
    return true;
  }

  /* ───────── play helpers ───────── */
  function freeMatches(board, faces, present) {
    var free = freeTiles(board, present), byG = {}, out = [];
    free.forEach(function (i) { var g = groupOf(faces[i]); (byG[g] = byG[g] || []).push(i); });
    Object.keys(byG).forEach(function (g) {
      var l = byG[g];
      for (var a = 0; a < l.length; a++) for (var b = a + 1; b < l.length; b++) out.push([l[a], l[b]]);
    });
    return out;
  }
  function hasMoves(board, faces, present) { return freeMatches(board, faces, present).length > 0; }

  /* Depth-first solver. Safe moves (a face whose last two tiles are both
     free) are always taken first: they can never hurt. Only faces with four
     tiles left create real choices, so that's all it branches on.
     Returns { solvable: true|false|null (gave up), moves }. */
  function solve(board, faces, present, budget) {
    budget = budget || 20000;
    var groups = faces.map(groupOf);
    var failed = new Set(), nodes = 0, BUDGET = {};
    function key(p) { var s = ""; for (var i = 0; i < p.length; i++) s += p[i] ? "1" : "0"; return s; }
    function uncovers(p, pair) {
      var c = 0;
      for (var k = 0; k < 2; k++) c += board.below[pair[k]].length + board.left[pair[k]].length + board.right[pair[k]].length;
      return c + board.pos[pair[0]].z + board.pos[pair[1]].z;
    }
    function dfs(p, rem) {
      if (++nodes > budget) throw BUDGET;
      var moves = [];
      for (;;) {
        if (rem === 0) return moves;
        var counts = {}, freeBy = {};
        for (var i = 0; i < board.n; i++) {
          if (!p[i]) continue;
          counts[groups[i]] = (counts[groups[i]] || 0) + 1;
          if (isFree(board, p, i)) (freeBy[groups[i]] = freeBy[groups[i]] || []).push(i);
        }
        var took = false;
        for (var g in freeBy) {
          if (counts[g] === 2 && freeBy[g].length === 2) {
            p[freeBy[g][0]] = false; p[freeBy[g][1]] = false; rem -= 2;
            moves.push([freeBy[g][0], freeBy[g][1]]); took = true;
            break;
          }
        }
        if (!took) break;
      }
      if (rem === 0) return moves;
      var k = key(p);
      if (failed.has(k)) return null;
      var cands = [];
      for (var g2 in freeBy) {
        var l = freeBy[g2];
        if (l.length < 2) continue;
        for (var a = 0; a < l.length; a++) for (var b = a + 1; b < l.length; b++) cands.push([l[a], l[b]]);
      }
      cands.sort(function (x, y) { return uncovers(p, y) - uncovers(p, x); });
      for (var c = 0; c < cands.length; c++) {
        var p2 = p.slice();
        p2[cands[c][0]] = false; p2[cands[c][1]] = false;
        var rest = dfs(p2, rem - 2);
        if (rest) return moves.concat([cands[c]], rest);
      }
      failed.add(k);
      return null;
    }
    try {
      var res = dfs(present.slice(), countPresent(present));
      return { solvable: !!res, moves: res || null, nodes: nodes };
    } catch (e) {
      if (e === BUDGET) return { solvable: null, moves: null, nodes: nodes };
      throw e;
    }
  }

  /* Best pair to suggest. { pair, safe, stuck } — stuck = no way to finish. */
  function findHint(board, faces, present, budget) {
    var options = freeMatches(board, faces, present);
    if (!options.length) return { pair: null, safe: false, stuck: true, noMoves: true };
    var groups = faces.map(groupOf), counts = {};
    for (var i = 0; i < board.n; i++) if (present[i]) counts[groups[i]] = (counts[groups[i]] || 0) + 1;
    for (var k = 0; k < options.length; k++) {
      if (counts[groups[options[k][0]]] === 2) return { pair: options[k], safe: true, stuck: false };
    }
    var res = solve(board, faces, present, budget || 20000);
    if (res.solvable && res.moves && res.moves.length) return { pair: res.moves[0], safe: true, stuck: false };
    if (res.solvable === false) return { pair: options[0], safe: false, stuck: true };
    return { pair: options[0], safe: false, stuck: false };
  }

  /* New, still-solvable arrangement of the tiles left on the board. Tries a
     few and keeps the one a random player gets stuck on least: a reshuffle
     is help, so it should actually help. */
  function reshuffle(board, faces, present, seed) {
    var rng = mulberry32(seed >>> 0), best = null, bestRate = 2;
    var base = tokensFromBoard(faces, present);
    for (var k = 0; k < 6; k++) {
      var order = removalOrder(board, present, rng, 600);
      if (!order || order.length !== base.length) continue;
      var nf = applyTokens(order, shuffle(base.slice(), rng), faces.slice());
      if (isUnique(nf)) return nf;
      var rate = stuckRateFrom(board, nf, present, 12, (seed + k * 31) >>> 0);
      if (rate < bestRate) { best = nf; bestRate = rate; }
      if (rate === 0) break;
    }
    return best;
  }

  function stuckRateFrom(board, faces, presentInit, plays, seed) {
    var stuck = 0;
    for (var r = 0; r < plays; r++) {
      var rng = mulberry32((seed + r * 7919) >>> 0);
      var present = presentInit.slice(), left = countPresent(present);
      for (;;) {
        var m = freeMatches(board, faces, present);
        if (!m.length) break;
        var p = m[Math.floor(rng() * m.length)];
        present[p[0]] = false; present[p[1]] = false; left -= 2;
      }
      if (left > 0) stuck++;
    }
    return stuck / plays;
  }

  /* ───────── scoring ───────── */
  function parSeconds(tiles) { return Math.round((tiles / 2) * 6); }
  function starsFor(o) {
    var help = Math.max(0, (o.hints | 0) + (o.shuffles | 0));
    var byHelp = help === 0 ? 3 : help <= 2 ? 2 : 1;
    if (o.mode !== "timed") return byHelp;
    var par = parSeconds(o.tiles || 144), s = Number(o.seconds) || 0;
    var byTime = s <= par ? 3 : s <= par * 1.6 ? 2 : 1;
    return Math.min(byHelp, byTime);
  }

  var api = {
    MAX_LEVEL: MAX_LEVEL,
    NORMAL: NORMAL, FLOWERS: FLOWERS, SEASONS: SEASONS,
    mulberry32: mulberry32, hash32: hash32,
    groupOf: groupOf, matches: matches,
    buildBoard: buildBoard, isFree: isFree, freeTiles: freeTiles, countPresent: countPresent,
    removalOrder: removalOrder, levelConfig: levelConfig, layoutPositions: layoutPositions,
    createLevel: createLevel, targetTiles: targetTiles,
    freeMatches: freeMatches, hasMoves: hasMoves, solve: solve, findHint: findHint,
    reshuffle: reshuffle, isUnique: isUnique, stuckRate: stuckRate,
    chooseCandidate: chooseCandidate, tableIndex: tableIndex,
    parSeconds: parSeconds, starsFor: starsFor
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MahjongEngine = api;
})(typeof self !== "undefined" ? self : this);

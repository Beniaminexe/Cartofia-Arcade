/* Engine checks: node arcade/mahjong/tests/engine.test.js [maxLevel]
   - every level builds, deterministically, with a valid tile set
   - the stored solution really clears the board
   - small boards use unique faces (can't get stuck)
   - reshuffle keeps the same tiles and stays solvable
   - the solver/hint agree with the solution */
"use strict";
const assert = require("assert");
const E = require("../engine.js");
const L = require("../layouts.js");

const MAX = Number(process.argv[2]) || E.MAX_LEVEL;

/* every layout must be clearable from many different starts */
for (const d of L.list) {
  const b = E.buildBoard(L.expand(d));
  let ok = 0;
  for (let s = 0; s < 40; s++) if (E.removalOrder(b, new Array(b.n).fill(true), E.mulberry32(s), 1)) ok++;
  assert(ok >= 30, `layout ${d.id} only builds ${ok}/40 on the first try`);
}
const t0 = Date.now();
let unique = 0, maxMs = 0, worst = 0;
const stuckBy = { early: [], mid: [], late: [] };
const T = require("../level-table.js");
assert.strictEqual(T.length, E.MAX_LEVEL, "level table has the wrong length");
const layoutUse = {};

function checkSolution(lv, faces, solution) {
  const present = new Array(lv.board.n).fill(true);
  for (const [a, b] of solution) {
    assert(E.isFree(lv.board, present, a), `L${lv.level}: tile ${a} not free`);
    assert(E.isFree(lv.board, present, b), `L${lv.level}: tile ${b} not free`);
    assert(E.matches(faces[a], faces[b]), `L${lv.level}: ${faces[a]} vs ${faces[b]}`);
    present[a] = present[b] = false;
  }
  assert.strictEqual(E.countPresent(present), 0);
}

function checkTileSet(lv, faces) {
  const count = {};
  faces.forEach(f => { assert(f, `L${lv.level}: empty face`); count[f] = (count[f] || 0) + 1; });
  for (const f in count) {
    const lim = (f[0] === "f" || f[0] === "s") ? 1 : 4;
    assert(count[f] <= lim, `L${lv.level}: ${f} x${count[f]}`);
    if (lim === 4) assert(count[f] % 2 === 0, `L${lv.level}: odd ${f}`);
  }
}

for (let n = 1; n <= MAX; n++) {
  const s = Date.now();
  const lv = E.createLevel(n);
  const ms = Date.now() - s;
  if (ms > maxMs) { maxMs = ms; worst = n; }
  layoutUse[lv.cfg.layoutId] = (layoutUse[lv.cfg.layoutId] || 0) + 1;
  assert.strictEqual(lv.tiles % 2, 0);
  checkTileSet(lv, lv.faces);
  checkSolution(lv, lv.faces, lv.solution);
  if (lv.unique) unique++;
  else if (n % 10 === 0) {
    /* fresh, independent estimate (not the seeds the table was picked with) */
    (n <= 150 ? stuckBy.early : n <= 500 ? stuckBy.mid : stuckBy.late)
      .push(E.stuckRate(lv.board, lv.faces, 60, 99991 + n));
  }
  if (n % 37 === 0) {
    assert.strictEqual(E.chooseCandidate(n, 36, 40).k, E.tableIndex(n),
      `L${n}: level-table.js is out of date — run tools/build-level-table.js`);
  }
  if (lv.pairs <= 34) assert(lv.unique, `L${n}: small board should be unique`);
  if (n % 97 === 0 || n <= 3) {
    const again = E.createLevel(n);
    assert.deepStrictEqual(again.faces, lv.faces, `L${n} not deterministic`);
  }
}
console.log(`levels 1..${MAX} OK in ${Date.now() - t0} ms (slowest L${worst} ${maxMs} ms); unique boards: ${unique}`);
console.log("layout use:", JSON.stringify(layoutUse));
const avg = a => a.length ? (100 * a.reduce((x, y) => x + y, 0) / a.length).toFixed(0) + "%" : "-";
console.log(`random-player stuck rate (fresh games, every 10th level): L<=150 ${avg(stuckBy.early)}, L151-500 ${avg(stuckBy.mid)}, L501+ ${avg(stuckBy.late)}`);

/* first-levels ramp */
console.log("ramp:", [1,2,3,5,10,20,30,50,75,100,150,200,300,500,1000]
  .map(n => { const c = E.levelConfig(n); return `${n}:${c.layoutId}(${E.createLevel(n).tiles})`; }).join(" "));

/* reshuffle + solver on a spread of levels, mid-game */
const rng = E.mulberry32(42);
let solved = 0, unknown = 0, solverMax = 0;
for (const n of [5, 40, 90, 150, 250, 400, 600, 800, 999, 1000]) {
  const lv = E.createLevel(n);
  const present = new Array(lv.board.n).fill(true);
  // play half the real solution
  for (const [a, b] of lv.solution.slice(0, Math.floor(lv.solution.length / 2))) present[a] = present[b] = false;
  const nf = E.reshuffle(lv.board, lv.faces, present, 1234 + n);
  assert(nf, `L${n}: reshuffle failed`);
  const before = lv.faces.filter((f, i) => present[i]).sort().join();
  const after = nf.filter((f, i) => present[i]).sort().join();
  assert.strictEqual(after, before, `L${n}: reshuffle changed the tiles`);
  for (let i = 0; i < present.length; i++) if (!present[i]) assert.strictEqual(nf[i], lv.faces[i]);
  const s = Date.now();
  const res = E.solve(lv.board, nf, present, 40000);
  solverMax = Math.max(solverMax, Date.now() - s);
  if (res.solvable === true) {
    solved++;
    const p2 = present.slice();
    for (const [a, b] of res.moves) {
      assert(E.isFree(lv.board, p2, a) && E.isFree(lv.board, p2, b) && E.matches(nf[a], nf[b]));
      p2[a] = p2[b] = false;
    }
    assert.strictEqual(E.countPresent(p2), 0);
  } else { assert.notStrictEqual(res.solvable, false, `L${n}: reshuffle unsolvable`); unknown++; }
}
console.log(`reshuffle+solver: ${solved} solved, ${unknown} gave up, slowest ${solverMax} ms`);

/* random player: how often does picking any visible match get stuck? */
for (const n of [50, 120, 300, 700]) {
  const lv = E.createLevel(n);
  let stuck = 0; const runs = 40; let hintMs = 0;
  for (let r = 0; r < runs; r++) {
    const pr = E.mulberry32(r * 7 + n);
    const present = new Array(lv.board.n).fill(true);
    for (;;) {
      const m = E.freeMatches(lv.board, lv.faces, present);
      if (!m.length) break;
      const [a, b] = m[Math.floor(pr() * m.length)];
      present[a] = present[b] = false;
    }
    if (E.countPresent(present) > 0) stuck++;
  }
  // hint-guided player never gets stuck
  const present = new Array(lv.board.n).fill(true);
  for (;;) {
    if (!E.countPresent(present)) break;
    const s = Date.now();
    const h = E.findHint(lv.board, lv.faces, present, 40000);
    hintMs = Math.max(hintMs, Date.now() - s);
    assert(h.pair && !h.stuck, `L${n}: hint-guided play got stuck`);
    present[h.pair[0]] = present[h.pair[1]] = false;
  }
  console.log(`L${n} (${lv.tiles} tiles): random player stuck ${stuck}/${runs}; hint player cleared it (slowest hint ${hintMs} ms)`);
}

/* stars */
assert.strictEqual(E.starsFor({ mode: "relaxed", hints: 0, shuffles: 0 }), 3);
assert.strictEqual(E.starsFor({ mode: "relaxed", hints: 2, shuffles: 0 }), 2);
assert.strictEqual(E.starsFor({ mode: "relaxed", hints: 2, shuffles: 1 }), 1);
assert.strictEqual(E.starsFor({ mode: "timed", tiles: 144, seconds: 400, hints: 0 }), 3);
assert.strictEqual(E.starsFor({ mode: "timed", tiles: 144, seconds: 600, hints: 0 }), 2);
assert.strictEqual(E.starsFor({ mode: "timed", tiles: 144, seconds: 900, hints: 0 }), 1);
assert.strictEqual(E.starsFor({ mode: "timed", tiles: 144, seconds: 100, hints: 1 }), 2);
console.log("all engine checks passed");

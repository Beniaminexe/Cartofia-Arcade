/*
  Mahjong Solitaire — board layouts.

  Coordinates are in HALF-tile units: a tile at (x, y, z) covers x..x+1 and
  y..y+1 on layer z. Two tiles side by side in a row are 2 apart.

  Each layout is written as one mask per layer: every '#' is a tile, every
  other character is a gap. Mask column c / row r becomes x = 2c + dx,
  y = 2r + dy. dx / dy (half units) shift a layer, so an upper layer can sit
  across two tiles below it. `extra` adds single tiles at exact [x, y, z]
  spots (e.g. the turtle's half-row ends and its top tile).

  Rules every layout must keep (checked by tests/check-layouts.mjs):
    - an even number of tiles, 16..144
    - every tile above layer 0 rests on at least one tile below it
*/
(function (root) {
  "use strict";

  var L = [
    /* ───────── small: 16–40 tiles ───────── */
    { id: "square", name: "Little Square", layers: [
      { rows: ["####", "####", "####", "####"] }
    ] },
    { id: "step", name: "Small Step", layers: [
      { rows: ["####", "####", "####"] },
      { rows: ["##", "##"], dx: 2, dy: 1 }
    ] },
    { id: "path", name: "Garden Path", layers: [
      { rows: ["######..", ".....#..", "..######", "..#.....", "..######"] }
    ] },
    { id: "cross", name: "Crossroads", layers: [
      { rows: ["..##..", "..##..", "######", "######", "..##..", "..##.."] },
      { rows: ["##", "##"], dx: 4, dy: 4 }
    ] },
    { id: "bridge", name: "Little Bridge", layers: [
      { rows: ["##########", "##......##", "##......##"] },
      { rows: ["########"], dx: 2 }
    ] },
    { id: "butterfly", name: "Butterfly", layers: [
      { rows: ["##....##", "###..###", "########", "###..###", "##....##"] }
    ] },
    { id: "minipyramid", name: "Little Pyramid", layers: [
      { rows: ["#####", "#####", "#####", "#####"] },
      { rows: ["###", "###"], dx: 2, dy: 2 },
      { rows: ["##"], dx: 3, dy: 3 }
    ] },
    { id: "heart", name: "Heart", layers: [
      { rows: [".##..##.", "########", "########", ".######.", "..####..", "...##..."] }
    ] },
    { id: "stairs", name: "Stairs", layers: [
      { rows: ["######", "######", "######"] },
      { rows: ["####", "####", "####"], dx: 4 },
      { rows: ["##", "##", "##"], dx: 8 }
    ] },
    { id: "diamond", name: "Diamond", layers: [
      { rows: ["...##...", "..####..", ".######.", "########", ".######.", "..####..", "...##..."] },
      { rows: [".##.", "####", ".##."], dx: 4, dy: 4 }
    ] },

    /* ───────── medium: 44–80 tiles ───────── */
    { id: "lantern", name: "Paper Lantern", layers: [
      { rows: ["..##..", ".####.", "######", "######", "######", "######", ".####.", "..##.."] },
      { rows: ["####", "####", "####", "####"], dx: 2, dy: 4 },
      { rows: ["##", "##"], dx: 4, dy: 6 }
    ] },
    { id: "fortress", name: "Fortress", layers: [
      { rows: ["##.####.##", "##########", ".########.", ".########.", "##########", "##.####.##"] }
    ], extra: [[0, 0, 1], [18, 0, 1], [0, 10, 1], [18, 10, 1]] },
    { id: "steppyramid", name: "Step Pyramid", layers: [
      { rows: ["######", "######", "######", "######", "######", "######"] },
      { rows: ["####", "####", "####", "####"], dx: 2, dy: 2 },
      { rows: ["##", "##"], dx: 4, dy: 4 }
    ] },
    { id: "cat", name: "Sleepy Cat", layers: [
      { rows: ["##......##", "###....###", "##########", "##########", "##########", ".########.", "..######.."] },
      { rows: ["##..##"], dx: 4, dy: 6 }
    ] },
    { id: "twinhills", name: "Twin Hills", layers: [
      { rows: ["####..####", "####..####", "####..####", "####..####"] },
      { rows: ["##", "##", "##"], dx: 2, dy: 1, z: 1 },
      { rows: ["##", "##", "##"], dx: 14, dy: 1, z: 1 },
      { rows: ["#", "#"], dx: 3, dy: 2, z: 2 },
      { rows: ["#", "#"], dx: 15, dy: 2, z: 2 }
    ] },
    { id: "arena", name: "Arena", layers: [
      { rows: ["##########", "#........#", "#.######.#", "#.######.#", "#........#", "##########"] },
      { rows: ["####", "####"], dx: 6, dy: 4 },
      { rows: ["##"], dx: 8, dy: 5 }
    ] },
    { id: "tofi", name: "Tofi", layers: [
      { rows: ["...####...", ".########.", "##########", "##########", "##########", ".########.", "...####..."] },
      { rows: ["..####..", ".######.", ".######.", "..####.."], dx: 2, dy: 3 }
    ] },
    { id: "flower", name: "Plum Blossom", layers: [
      { rows: ["..##..##..", ".########.", "##########", ".########.", "##########", ".########.", "..##..##.."] },
      { rows: ["####", "####"], dx: 6, dy: 4 },
      { rows: ["##"], dx: 8, dy: 5 }
    ] },

    /* ───────── large: 84–144 tiles ───────── */
    { id: "teahouse", name: "Tea House", layers: [
      { rows: ["############", "############", "##........##", "##........##", "############", "############"] },
      { rows: ["##########", "##########", "..........", "##########"], dx: 2, dy: 1 },
      { rows: ["########"], dx: 4, dy: 1 }
    ] },
    { id: "brickwall", name: "Brick Wall", layers: [
      { rows: ["############", "############", "############", "############"] },
      { rows: ["###########", "###########", "###########", "###########"], dx: 1 },
      { rows: ["##########", "##########", "##########"], dx: 2, dy: 1 }
    ] },
    { id: "greatpyramid", name: "Great Pyramid", layers: [
      { rows: ["########", "########", "########", "########", "########", "########", "########", "########"] },
      { rows: ["######", "######", "######", "######", "######", "######"], dx: 2, dy: 2 },
      { rows: ["####", "####", "####", "####"], dx: 4, dy: 4 },
      { rows: ["##", "##"], dx: 6, dy: 6 }
    ] },
    { id: "castle", name: "Castle", layers: [
      { rows: ["###.####.###", "############", "############", "############", "############", "###.####.###"] },
      { rows: ["##......##", "##......##", "..........", "..........", "##......##", "##......##"], dx: 2, z: 1 },
      { rows: ["######", "######"], dx: 6, dy: 4, z: 1 },
      { rows: ["####"], dx: 8, dy: 5, z: 2 }
    ], extra: [[3, 1, 2], [19, 1, 2], [3, 9, 2], [19, 9, 2]] },
    { id: "mountain", name: "Misty Mountain", layers: [
      { rows: ["##########", "##########", "##########", "##########", "##########", "##########"] },
      { rows: ["########", "########", "########", "########"], dx: 2, dy: 2 },
      { rows: ["######", "######"], dx: 4, dy: 4 },
      { rows: ["####"], dx: 6, dy: 5 }
    ] },
    { id: "dragon", name: "Sleeping Dragon", layers: [
      { rows: ["##..........##", "###........###", "####..##..####", ".############.", "..##########..", "...########..."] },
      { rows: ["##........##", "###......###", "############", ".##########."], dx: 2, dy: 2 },
      { rows: ["########", "######"], dx: 6, dy: 6 }
    ] },
    { id: "spider", name: "Garden Spider", layers: [
      { rows: ["#..######..#", ".#.######.#.", "..########..", "############", "..########..", ".#.######.#.", "#..######..#"] },
      { rows: ["######", "######", "######", "######", "######"], dx: 6, dy: 2 },
      { rows: ["####", "####", "####"], dx: 8, dy: 4 },
      { rows: ["##"], dx: 10, dy: 6 }
    ] },
    { id: "clover", name: "Lucky Clover", layers: [
      { rows: [".####..####.", "############", "############", ".####..####.", ".####..####.", "############", "############", ".####..####."] },
      { rows: ["####..####", "####..####", "..........", "..........", "####..####", "####..####"], dx: 2, dy: 2 },
      { rows: ["##....##", "........", "........", "##....##"], dx: 4, dy: 4 }
    ] },
    { id: "snowflake", name: "Snowflake", layers: [
      { rows: ["#....##....#", ".#...##...#.", "..#.####.#..", "...######...", "############", "############", "...######...", "..#.####.#..", ".#...##...#.", "#....##....#"] },
      { rows: ["####", "####", "####", "####"], dx: 8, dy: 6 },
      { rows: ["##", "##"], dx: 10, dy: 8 }
    ] },
    { id: "pagoda", name: "Pagoda", layers: [
      { rows: ["############", "############", "############", "############", "############", "############"] },
      { rows: ["##########", "##########", "##########", "##########"], dx: 2, dy: 2 },
      { rows: ["########", "########"], dx: 4, dy: 4 },
      { rows: ["####"], dx: 6, dy: 5 },
      { rows: ["##"], dx: 8, dy: 5 }
    ] },
    { id: "grandfortress", name: "Grand Fortress", layers: [
      { rows: ["###.######.###", "##############", "##############", "##############", "##############", "###.######.###"] },
      { rows: ["############", "#..........#", "#..........#", "############"], dx: 2, dy: 2, z: 1 },
      { rows: ["########", "########"], dx: 6, dy: 4, z: 1 },
      { rows: ["######"], dx: 8, dy: 5, z: 2 },
      { rows: ["##"], dx: 12, dy: 5, z: 3 }
    ], extra: [[2, 2, 2], [24, 2, 2], [2, 8, 2], [24, 8, 2]] },
    { id: "bamboo", name: "Bamboo Grove", layers: [
      { rows: ["##.##.##.##.##", "##.##.##.##.##", "##.##.##.##.##", "##.##.##.##.##", "##.##.##.##.##", "##.##.##.##.##"] },
      { rows: ["##.##.##.##.##", "##.##.##.##.##", "##.##.##.##.##", "##.##.##.##.##", "##.##.##.##.##"], dy: 1 },
      { rows: ["#..#..#..#..#", "#..#..#..#..#", "#..#..#..#..#", "#..#..#..#..#"], dx: 1, dy: 2 }
    ] },
    { id: "turtle", name: "The Turtle", layers: [
      { rows: [
        ".############.",
        "...########...",
        "..##########..",
        ".############.",
        ".############.",
        "..##########..",
        "...########...",
        ".############."] },
      { rows: ["######", "######", "######", "######", "######", "######"], dx: 8, dy: 2 },
      { rows: ["####", "####", "####", "####"], dx: 10, dy: 4 },
      { rows: ["##", "##"], dx: 12, dy: 6 }
    ], extra: [[0, 7, 0], [26, 7, 0], [28, 7, 0], [13, 7, 4]] }
  ];

  /* Expand a layout into a flat, sorted list of {x, y, z}. */
  function expand(def) {
    var out = [];
    (def.layers || []).forEach(function (layer, z) {
      var dx = layer.dx || 0, dy = layer.dy || 0;
      var lz = layer.z != null ? layer.z : z;
      layer.rows.forEach(function (row, r) {
        for (var c = 0; c < row.length; c++) {
          if (row.charAt(c) === "#") out.push({ x: 2 * c + dx, y: 2 * r + dy, z: lz });
        }
      });
    });
    (def.extra || []).forEach(function (p) { out.push({ x: p[0], y: p[1], z: p[2] }); });
    /* normalise so the board starts at 0,0 */
    var minX = Infinity, minY = Infinity;
    out.forEach(function (p) { if (p.x < minX) minX = p.x; if (p.y < minY) minY = p.y; });
    out.forEach(function (p) { p.x -= minX; p.y -= minY; });
    out.sort(function (a, b) { return a.z - b.z || a.y - b.y || a.x - b.x; });
    return out;
  }

  var api = { list: L, expand: expand, byId: {} };
  L.forEach(function (d) { api.byId[d.id] = d; });

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MahjongLayouts = api;
})(typeof self !== "undefined" ? self : this);

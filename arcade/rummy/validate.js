// Hints for the rack, opening meter and joker choosers. The server decides every move.
(() => {
  'use strict';

  const tileId = /^(?:[RYBK](?:1[0-3]|[1-9])|JK)\.[01]$/;
  const faceId = /^[RYBK](?:1[0-3]|[1-9])$/;
  const isTile = tile => typeof tile === 'string' && tileId.test(tile);
  const isJoker = tile => tile.startsWith('JK.');
  const face = tile => tile.slice(0, -2);
  const number = tile => Number(tile.slice(1, -2));
  const placed = (tile, as = null) => ({ tile, as });
  const failure = error => ({ ok: false, error });
  const badRequest = () => failure('bad_request');

  function validIds(tiles, seen = new Set()) {
    if (!Array.isArray(tiles) || !tiles.length) return false;
    for (const tile of tiles) {
      if (!isTile(tile) || seen.has(tile)) return false;
      seen.add(tile);
    }
    return true;
  }

  function validMap(tiles, jokers) {
    if (jokers == null) return true;
    if (typeof jokers !== 'object' || Array.isArray(jokers)) return false;
    const ids = tiles.filter(isJoker);
    const keys = Object.keys(jokers);
    return ids.length > 0 && keys.length === ids.length && keys.every(id =>
      ids.includes(id) && typeof jokers[id] === 'string' && faceId.test(jokers[id]));
  }

  function setOrder(a, b) {
    const order = 'RYBKJ';
    return order.indexOf(a.tile[0]) - order.indexOf(b.tile[0]);
  }

  // A window in 1..14 represents a run. Only the final position can be a high 1.
  function runFace(colour, position) {
    return colour + (position === 14 ? 1 : position);
  }

  function layouts(tiles, jokers) {
    const size = tiles.length;
    const wild = tiles.filter(isJoker).sort();
    if (size < 3 || size > 13 || size < 3 * wild.length) return [];
    const real = tiles.filter(tile => !isJoker(tile));
    const first = real[0];
    const rank = first.slice(1, -2);
    if (size <= 4 && real.every(tile => tile.slice(1, -2) === rank)) {
      if (new Set(real.map(tile => tile[0])).size !== real.length) return [];
      if (jokers && jokers[wild[0]].slice(1) !== rank) return [];
      const entries = tiles.map(tile => placed(tile, isJoker(tile) ? rank : null));
      return [{ kind: 'set', tiles: entries.sort(setOrder) }];
    }

    const colour = first[0];
    if (!real.every(tile => tile[0] === colour)) return [];
    // A named joker occupies its face up front, even if that reverses ID order.
    const fixed = new Map(real.map(tile => [face(tile), placed(tile)]));
    if (jokers) {
      for (const id of wild) fixed.set(jokers[id], placed(id, jokers[id]));
    }
    if (fixed.size !== (jokers ? size : real.length)) return [];
    const choices = new Map();
    for (let start = 1; start + size - 1 <= 14; start++) {
      const entries = [];
      let next = 0;
      for (let pos = start; pos < start + size; pos++) {
        const as = runFace(colour, pos);
        if (fixed.has(as)) entries.push(fixed.get(as));
        else if (!jokers && next < wild.length) entries.push(placed(wild[next++], as));
        else break;
      }
      if (entries.length !== size) continue;
      // Low 1 comes first. Keep a high-1 alternative only when it changes
      // which face a particular joker represents.
      const key = wild.map(id => entries.find(entry => entry.tile === id).as).join(',');
      if (!choices.has(key)) choices.set(key, { kind: 'run', tiles: entries });
    }
    return [...choices.values()];
  }

  function formationLayouts(tiles) {
    return validIds(tiles) ? layouts(tiles) : badRequest();
  }

  function validateFormation(tiles, jokers) {
    if (!validIds(tiles) || !validMap(tiles, jokers)) return badRequest();
    const choices = layouts(tiles, jokers);
    if (!choices.length) return failure('bad_formation');
    if (choices.length > 1) return failure('joker_ambiguous');
    return { ok: true, ...choices[0] };
  }

  function points(n) {
    if (n === 1) return 25;
    return n >= 10 ? 10 : 5;
  }

  function rackValue(tile) {
    if (!isTile(tile)) return badRequest();
    return isJoker(tile) ? 50 : points(number(tile));
  }

  function rankOf(entry) {
    if (!isJoker(entry.tile)) return number(entry.tile);
    if (typeof entry.as !== 'string') return NaN;
    if (faceId.test(entry.as)) return Number(entry.as.slice(1));
    return /^(?:1[0-3]|[1-9])$/.test(entry.as) ? Number(entry.as) : NaN;
  }

  function formationValue(formation, phase) {
    if (!storedFormation(formation) || (phase !== 'opening' && phase !== 'end')) return badRequest();
    const { kind, tiles } = formation;
    if (phase === 'end') return tiles.reduce((sum, entry) => sum + rackValue(entry.tile), 0);
    let total = 0;
    for (const [index, entry] of tiles.entries()) {
      const n = rankOf(entry);
      if (!n) return badRequest();
      total += kind === 'run' && n === 1 ? (index === 0 ? 5 : 10) : points(n);
    }
    return total;
  }

  function validateOpening(formations, settings = {}) {
    if (!Array.isArray(formations) || !formations.length) return badRequest();
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) return badRequest();
    const seen = new Set();
    for (const group of formations) {
      if (!validIds(group?.tiles, seen)) return badRequest();
    }
    let total = 0;
    let hasRun = false;
    for (const group of formations) {
      const result = validateFormation(group.tiles, group.jokers);
      if (!result.ok) return result;
      if (result.kind === 'run' || number(result.tiles[0].tile) === 1) hasRun = true;
      total += formationValue(result, 'opening');
    }
    if ((settings.opening_needs_run ?? true) && !hasRun) return failure('opening_needs_run');
    if (total < (settings.opening_min ?? 45)) return failure('opening_too_low');
    return { ok: true, total };
  }

  // Table entries already have fixed joker meanings. Never lay them out again
  // to make a prospective add or swap fit.
  function storedFormation(formation) {
    const { kind, tiles } = formation ?? {};
    if (kind !== 'set' && kind !== 'run') return false;
    if (!Array.isArray(tiles) || !validIds(tiles.map(entry => entry?.tile))) return false;
    if (kind === 'set') return true;
    // A stored full run may be 1..13 or 2..13,1. Keep each joker in place.
    const first = isJoker(tiles[0].tile) ? tiles[0].as : face(tiles[0].tile);
    if (typeof first !== 'string' || !faceId.test(first)) return false;
    const start = Number(first.slice(1));
    if (tiles.length < 3 || tiles.length > 13 || start + tiles.length - 1 > 14 ||
        tiles.length < 3 * tiles.filter(e => isJoker(e.tile)).length) return false;
    return tiles.every(({ tile, as }, i) => {
      const expected = runFace(first[0], start + i);
      return isJoker(tile) ? as === expected : as == null && face(tile) === expected;
    });
  }

  function validTarget(formation, tile) {
    return isTile(tile) && storedFormation(formation)
      && !formation.tiles.some(entry => entry.tile === tile);
  }

  function fitsSet(tiles, tile) {
    return number(tile) === rankOf(tiles[0])
      && !tiles.some(entry => entry.tile[0] === tile[0]);
  }

  // null means a malformed table entry, [] means a valid target with no fit.
  function extensions({ kind, tiles }, tile) {
    const joker = isJoker(tile);
    const wildCount = tiles.filter(entry => isJoker(entry.tile)).length;
    if (tiles.length + 1 < 3 * (wildCount + Number(joker))) return [];
    const start = rankOf(tiles[0]);
    if (!start) return null;
    if (kind === 'set') {
      if (tiles.length >= 4 || (!joker && !fitsSet(tiles, tile))) return [];
      return [{ as: joker ? String(start) : null, end: 'set' }];
    }
    const faces = tiles.map(entry => isJoker(entry.tile) ? entry.as : face(entry.tile));
    if (start + tiles.length - 1 > 14 || !faces.every(value =>
      typeof value === 'string' && faceId.test(value) && value[0] === faces[0][0])) return null;
    if (tiles.length >= 13) return [];
    const colour = faces[0][0];
    const low = start > 1 ? runFace(colour, start - 1) : null;
    const high = start + tiles.length <= 14 ? runFace(colour, start + tiles.length) : null;
    const options = [];
    if (low && (joker || face(tile) === low)) options.push({ as: joker ? low : null, end: 'low' });
    if (high && high !== low && (joker || face(tile) === high)) {
      options.push({ as: joker ? high : null, end: 'high' });
    }
    return options;
  }

  // 'as' follows the stored tile format. A set has no low or high end.
  function addOptions(formation, tile) {
    return validTarget(formation, tile) ? extensions(formation, tile) ?? [] : [];
  }

  function validateAdd(formation, tile, jokers) {
    if (!validTarget(formation, tile) || !validMap([tile], jokers)) return badRequest();
    let options = extensions(formation, tile);
    if (!options) return badRequest();
    if (jokers) {
      const as = formation.kind === 'set' ? jokers[tile].slice(1) : jokers[tile];
      options = options.filter(option => option.as === as);
    }
    if (!options.length) return failure('bad_add');
    if (options.length > 1) return failure('joker_ambiguous');
    const { as, end } = options[0];
    const tiles = formation.tiles.map(entry => ({ ...entry }));
    if (end === 'low') tiles.unshift(placed(tile, as));
    else tiles.push(placed(tile, as));
    if (end === 'set') tiles.sort(setOrder);
    return { ...formation, ok: true, tiles };
  }

  function validateSwap(formation, tile) {
    if (!validTarget(formation, tile)) return badRequest();
    const { kind, tiles } = formation;
    if (isJoker(tile) || (kind === 'set' && !fitsSet(tiles, tile))) return failure('swap_invalid');
    const joker = tiles.find(entry => isJoker(entry.tile) && (kind === 'set' || entry.as === face(tile)));
    if (!joker) return failure('swap_invalid');
    const after = tiles.map(entry => entry === joker ? placed(tile) : { ...entry });
    if (kind === 'set') after.sort(setOrder);
    return { ...formation, ok: true, tiles: after, freed: joker.tile };
  }

  // row = state.discard_row (oldest first), rack = your IDs BEFORE the take.
  // ctx = {opened, phase, broke_this_turn, settings}.
  // Use the acting player's flags and state.phase. Phase 'play' already blocks
  // a repeat, so broke_this_turn may default to false. No setting gates breaks.
  // The caller checks whose turn it is. The top tile uses ordinary take rules.
  function validateBreak(row, index, rack, meld, ctx) {
    if (ctx.phase !== 'draw' || ctx.broke_this_turn) return failure('wrong_phase');
    if (!Number.isInteger(index) || index < 0 || index >= row.length - 1) return failure('break_index');
    if (row[index].dead) return failure('break_dead');
    if (!ctx.opened) return failure('break_not_opened');
    if (!meld || typeof meld !== 'object' || Array.isArray(meld) ||
        Object.keys(meld).some(k => k !== 'tiles' && k !== 'jokers') ||
        ('jokers' in meld && (!meld.jokers || typeof meld.jokers !== 'object' || Array.isArray(meld.jokers))) ||
        !validIds(meld.tiles)) return badRequest();
    const taken = row.slice(index).map(d => d.tile);
    if (!meld.tiles.includes(taken[0])) return failure('break_unused');
    const available = new Set([...rack, ...taken]);
    if (!meld.tiles.every(t => available.has(t))) return failure('tile_not_in_rack');
    const checked = validateFormation(meld.tiles, meld.jokers);
    if (!checked.ok) return checked;
    if (meld.tiles.filter(t => rack.includes(t)).length < 2) return failure('break_needs_rack');
    if (meld.tiles.length === available.size) return failure('must_keep_tile');
    return { ok: true, taken };
  }

  // Two rack partners can be far apart, so check runs of every length.
  // In a set the chosen tile and two rack partners always suffice.
  const meldWindows = new Map();
  function registerWindow(faces, size) {
    for (const f of [...faces, 'JK']) {
      if (!meldWindows.has(f)) meldWindows.set(f, []);
      meldWindows.get(f).push({ faces, size });
    }
  }
  for (let n = 1; n <= 13; n++) registerWindow([...'RYBK'].map(c => c + n), 3);
  for (const c of 'RYBK') {
    for (let size = 3; size <= 13; size++) {
      for (let start = 1; start + size - 1 <= 14; start++) {
        registerWindow(Array.from({ length: size }, (_, i) => runFace(c, start + i)), size);
      }
    }
  }

  function breakTargets(row, rack, ctx) {
    if (ctx.phase !== 'draw' || ctx.broke_this_turn || !ctx.opened) return [];
    const targets = [], own = new Set(rack.map(face)), available = new Set(own);
    const rackWilds = rack.filter(isJoker).length;
    let wilds = rackWilds;
    for (let i = row.length - 1; i >= 0; i--) {
      const f = face(row[i].tile);
      available.add(f);
      if (f === 'JK') wilds++;
      if (row[i].dead || i === row.length - 1) continue;
      const capacity = rack.length + row.length - i - 1;
      if (formable(f, available, wilds, capacity, own, rackWilds)) targets.push(i);
    }
    return targets.reverse();
  }
  function formable(f, available, wilds, capacity, own, rackWilds) {
    return meldWindows.get(f).some(({ faces, size }) => {
      if (size > capacity) return false;
      const limit = Math.floor(size / 3);
      let count = Math.min(wilds, limit);
      let partners = Math.min(rackWilds, limit - (f === 'JK' ? 1 : 0));
      for (const candidate of faces) {
        if (available.has(candidate)) count++;
        if (candidate !== f && own.has(candidate)) partners++;
      }
      return count >= size && partners >= 2;
    });
  }
  // Browser-only hint: can an opened player use the top discard at all (an add,
  // or a new group with it)? Before opening, its only use is in the opening,
  // which the opening meter checks. The server decides the move.
  function topUses(row, rack, formations, ctx) {
    const top = row.at(-1);
    if (!top || top.dead) return false;
    if (!ctx.opened) return true;
    if (formations.some(f => { const r = validateAdd(f, top.tile); return r.ok || r.error === 'joker_ambiguous'; })) return true;
    const own = new Set(rack.map(face)), rackWilds = rack.filter(isJoker).length;
    const available = new Set([...own, face(top.tile)]);
    const wilds = rackWilds + (isJoker(top.tile) ? 1 : 0);
    return formable(face(top.tile), available, wilds, rack.length, own, rackWilds);
  }

  // One-line reasons for a refused move (#22.3), read off the same checks that
  // refuse it. They explain; they never decide.
  const colours = { R: 'red', Y: 'yellow', B: 'blue', K: 'black' };
  const named = tile => isJoker(tile) ? 'the joker' : colours[tile[0]] + ' ' + number(tile);
  function explainFormation(tiles) {
    if (!validIds(tiles)) return 'That group has a bad tile.';
    if (validateFormation(tiles).ok || validateFormation(tiles).error === 'joker_ambiguous') return null;
    if (tiles.length < 3) return 'A group needs 3 or more tiles.';
    const wild = tiles.filter(isJoker).length;
    if (tiles.length < 3 * wild) return 'Each joker needs two numbered tiles.';
    const real = tiles.filter(tile => !isJoker(tile));
    const ranks = new Set(real.map(number)), hues = real.map(tile => tile[0]);
    if (ranks.size === 1 && tiles.length <= 4) {
      const twice = hues.find((hue, i) => hues.indexOf(hue) !== i);
      return 'A set can’t repeat a colour: two ' + colours[twice] + ' ' + number(real[0]) + 's.';
    }
    if (ranks.size === 1) return 'A set has at most 4 tiles.';
    if (new Set(hues).size > 1) return 'A run is one colour, and a set is one number.';
    return 'A run needs numbers in a row (a 1 goes below 2 or above 13).';
  }
  function explainAdd(formation, tile) {
    if (!validTarget(formation, tile)) return null;
    if (addOptions(formation, tile).length) return null;
    const { kind, tiles } = formation;
    const wild = tiles.filter(entry => isJoker(entry.tile)).length + Number(isJoker(tile));
    if (tiles.length + 1 < 3 * wild) return 'Each joker needs two numbered tiles.';
    if (kind === 'set') {
      if (tiles.length >= 4) return 'That set is full.';
      const rank = rankOf(tiles[0]);
      if (number(tile) !== rank) return 'That set is all ' + rank + 's.';
      return 'That set already has ' + colours[tile[0]] + '.';
    }
    const faces = tiles.map(entry => isJoker(entry.tile) ? entry.as : face(entry.tile));
    const hue = faces[0][0];
    if (tile[0] !== hue) return 'That run is ' + colours[hue] + '.';
    const start = rankOf(tiles[0]), ends = [];
    if (start > 1) ends.push(start - 1);
    if (start + tiles.length <= 14) ends.push(start + tiles.length === 14 ? 1 : start + tiles.length);
    if (!ends.length) return 'That run is complete.';
    return 'That run needs ' + ends.map(n => colours[hue] + ' ' + n).join(' or ') + ', not ' + named(tile) + '.';
  }
  function explainOpening(result, settings = {}) {
    if (!result || result.ok) return null;
    if (result.error === 'opening_needs_run') return 'Your opening needs a run or a set of 1s.';
    if (result.error === 'opening_too_low') return null; // The caller states the total.
    return 'One of those groups isn’t valid.';
  }

  const rules = {
    validateFormation, formationLayouts, formationValue, rackValue,
    validateOpening, validateAdd, validateSwap, validateBreak, breakTargets, topUses, addOptions,
    explainFormation, explainAdd, explainOpening
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = rules;
  else globalThis.RummyRules = rules;
})();

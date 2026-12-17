'use strict';

const assert = require('node:assert/strict');
const { readdirSync, readFileSync } = require('node:fs');
const { join, resolve } = require('node:path');
const rules = require('../validate.js');

const local = join(__dirname, 'fixtures');
const server = resolve(__dirname, '../../../../cartofia-api/rummy/fixtures');
const suites = {
  breaks: c => {
    const original = JSON.stringify(c);
    assert.deepStrictEqual(rules.breakTargets(c.row, c.rack, c.ctx), c.targets);
    const result = rules.validateBreak(c.row, c.index, c.rack, c.meld, c.ctx);
    if (c.then) {
      const run = rules.validateFormation(c.meld.tiles, c.meld.jokers);
      const extended = rules.validateAdd(run, c.then.add);
      const swapped = rules.validateSwap(extended, c.then.swap);
      assert.equal(swapped.freed, c.then.freed);
      assert.deepStrictEqual(swapped.tiles.map(e => e.tile), c.then.run);
      assert.equal(rules.validateFormation(c.then.reuse.tiles).kind, 'set');
      const corrupt = { ...extended, tiles: extended.tiles.map(e =>
        e.tile === c.then.freed ? { ...e, as: 'B7' } : e) };
      assert.deepStrictEqual(rules.validateSwap(corrupt, 'B7.1'), { ok: false, error: 'bad_request' });
    }
    assert.equal(JSON.stringify(c), original);
    return result;
  },
  formations: c => rules.validateFormation(c.tiles, c.jokers),
  values: c => rules.formationValue(c.formation, c.phase),
  rack_values: c => rules.rackValue(c.tile),
  openings: c => rules.validateOpening(c.formations, c.settings),
  adds: c => rules.validateAdd(c.formation, c.tile, c.jokers),
  swaps: c => rules.validateSwap(c.formation, c.tile)
};

function files(root, dir = '') {
  const paths = [];
  for (const entry of readdirSync(join(root, dir), { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) paths.push(...files(root, path));
    else paths.push(path);
  }
  return paths;
}

function compareFixtures() {
  const arcade = new Set(files(local));
  const api = new Set(files(server));
  const differences = [];
  for (const name of new Set([...arcade, ...api])) {
    if (!arcade.has(name)) differences.push(`Missing arcade fixture: ${name}`);
    else if (!api.has(name)) differences.push(`Missing API fixture: ${name}`);
    else if (!readFileSync(join(local, name)).equals(readFileSync(join(server, name)))) {
      differences.push(`Fixture bytes differ: ${name}`);
    }
  }
  if (differences.length) throw new Error(differences.join('\n'));
  console.log(`Fixtures: ${arcade.size} files byte-identical to the API copy`);
}

// Neither chooser has its own fixture file. Keep these checks out of the shared case count.
function checkChoosers() {
  const top = [{tile: 'R9.0', dead: false}];
  assert.equal(rules.topUses(top, ['R10.0', 'R11.0'], [], { opened: true }), false);
  assert.equal(rules.topUses(top, ['R10.0', 'R11.0', 'K7.0'], [], { opened: true }), true);
  const run = rules.validateFormation(['R5.0', 'R6.0', 'R7.0']);
  const options = rules.addOptions(run, 'JK.1');
  assert.deepStrictEqual(options, [{ as: 'R4', end: 'low' }, { as: 'R8', end: 'high' }]);
  const layouts = rules.formationLayouts(['R5.0', 'R6.0', 'R7.0', 'JK.1']);
  assert.equal(layouts.length, options.length);
  for (const [i, { as }] of options.entries()) {
    const add = rules.validateAdd(run, 'JK.1', { 'JK.1': as });
    assert.deepStrictEqual(add, { ok: true, ...layouts[i] });
  }
  assert.deepStrictEqual(rules.addOptions(run, 'R4.1'), [{ as: null, end: 'low' }]);
  assert.deepStrictEqual(rules.addOptions(run, 'B8.0'), []);
  const set = rules.validateFormation(['Y7.0', 'B7.0', 'K7.0']);
  assert.deepStrictEqual(rules.addOptions(set, 'JK.0'), [{ as: '7', end: 'set' }]);
  const longRun = rules.validateFormation(Array.from({ length: 12 }, (_, i) => `R${i + 2}.0`));
  assert.deepStrictEqual(rules.addOptions(longRun, 'JK.0'), [{ as: 'R1', end: 'low' }]);
}

try {
  compareFixtures();
} catch (error) {
  console.error(`Fixture comparison failed: ${error.message}`);
  process.exitCode = 1;
}

try {
  checkChoosers();
  console.log('Chooser checks passed');
} catch (error) {
  console.error(`Chooser checks failed: ${error.message}`);
  process.exitCode = 1;
}

let passed = 0;
let failed = 0;
for (const [name, run] of Object.entries(suites)) {
  const file = name + '.json';
  let successes = 0;
  let failures = 0;
  try {
    const { cases } = JSON.parse(readFileSync(join(local, file), 'utf8'));
    assert.ok(Array.isArray(cases) && cases.length, 'Expected a non-empty cases array');
    for (const test of cases) {
      try {
        assert.deepStrictEqual(run(test), test.expect);
        successes++;
      } catch (error) {
        failures++;
        console.error(`${file} / ${test.id}: ${error.message}`);
      }
    }
  } catch (error) {
    console.error(`${file}: ${error.message}`);
    process.exitCode = 1;
  }
  console.log(`${file}: ${successes} passed, ${failures} failed`);
  passed += successes;
  failed += failures;
}
console.log(`Total: ${passed} passed, ${failed} failed`);
if (failed) process.exitCode = 1;

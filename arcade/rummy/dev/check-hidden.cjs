// Compare *all* received JSON (not just the familiar view fields) to an
// independent RULES §13 oracle in the dev process, never in either browser.
const assert = require('node:assert/strict');
const { run } = require('./check-live.cjs');
const { waitFor } = require('./browser.cjs');

const tile = /(?:[RYBK](?:1[0-3]|[1-9])|JK)\.[01]/g;
function inspect(value, allowed, seat, path) {
  if (typeof value === 'string') {
    for (const id of value.match(tile) || []) {
      assert.ok(allowed.has(id), 'Hidden tile ' + id + ' at ' + path);
    }
  } else if (value && typeof value === 'object') {
    if (value.type === 'drew' && value.seat !== seat) {
      assert.ok(!Object.hasOwn(value, 'tile'), 'Private draw at ' + path);
    }
    for (const [key, child] of Object.entries(value)) {
      assert.ok(!/^(?:seed|rng|rng_state|wall|wall_order|racks)$/i.test(key), 'Private field at ' + path + '.' + key);
      inspect(key, allowed, seat, path + ' key');
      inspect(child, allowed, seat, path + '.' + key);
    }
  }
}

// Reconstruct the public row in event order. Only the verified fields of a
// take can mention a removed tile that the end-of-frame oracle no longer sees.
function replay(row, event, path) {
  switch (event.type) {
    case 'hand_started':
      row.length = 0;
      break;
    case 'discarded':
      row.push({ tile: event.tile, by: event.seat, dead: event.dead });
      break;
    case 'wall_reshuffled':
      assert.ok(row.length >= 2, path + ' reshuffle without discards');
      row.splice(0, row.length - 1);
      assert.deepEqual(event.discard_row, row, path + ' wrong retained discard');
      break;
    case 'took': {
      const { index, tile, tiles, ...rest } = event;
      assert.ok(Number.isInteger(index) && index >= 0 && index < row.length, path + ' invalid take index');
      assert.equal(row[index].dead, false, path + ' dead discard');
      const tail = row.slice(index).map(d => d.tile);
      assert.equal(tile, tail[0], path + ' wrong chosen tile');
      assert.deepEqual(tiles, tail, path + ' wrong discard tail');
      row.length = index;
      return { ...rest, index };
    }
  }
  return event;
}

function checkReplay() {
  const row = [{ tile: 'R1.0', by: 0, dead: true }, { tile: 'Y8.0', by: 1, dead: false }];
  replay(row, { type: 'discarded', tile: 'Y2.0', seat: 0, dead: false });
  const take = { type: 'took', index: 1, tile: 'Y8.0', tiles: ['Y8.0', 'Y2.0'] };
  for (const patch of [{ index: -1 }, { index: 0 }, { tile: 'Y2.0' }, { tiles: undefined },
    { tiles: ['Y8.0'] }, { tiles: ['Y8.0', 'K7.0'] }, { tiles: ['Y2.0', 'Y8.0'] }]) {
    assert.throws(() => replay(row.slice(), { ...take, ...patch }, 'fixture'), assert.AssertionError);
  }
  const extra = replay(row.slice(), { ...take, extra: 'Y2.0' }, 'fixture');
  assert.throws(() => inspect(extra, new Set(), 0, 'fixture'), /Hidden tile/);
  inspect(replay(row, take, 'fixture'), new Set(), 0, 'fixture');
  assert.equal(row.length, 1);
  replay(row, { type: 'discarded', tile: 'B7.0', seat: 1, dead: false });
  replay(row, { type: 'wall_reshuffled', discard_row: [row.at(-1)] });
  replay(row, { type: 'took', tile: 'B7.0', tiles: ['B7.0'], index: 0 });
  assert.equal(row.length, 0);
}

async function verify(recordings, permissions) {
  assert.equal(recordings.length, 2);
  for (const [seat, frames] of recordings.entries()) {
    let row = [], allowed = new Set(), seq = -1, draws = 0, ended = false;
    for (const [index, frame] of frames.entries()) {
      const path = 'browser ' + seat + ', frame ' + index + ' (' + frame.type + ')';
      let checked = frame;
      if (frame.type === 'match_start' || frame.type === 'events') {
        assert.equal(frame.you_seat, seat, path + ' changed recipient');
        assert.ok(frame.seq >= seq, path + ' went backwards');
        seq = frame.seq;
        const oracle = await waitFor(() => permissions.get(seq), 'private test oracle for revision ' + seq);
        assert.equal(frame.state.atu_holder, oracle.holder, path + ' atu announcement');
        allowed = new Set(oracle.allowed[seat]);
        if (frame.type === 'match_start') row = frame.state.discard_row.slice();
        else {
          const events = frame.events.map(event => {
            if (event.type === 'drew' && event.seat !== seat) draws++;
            return replay(row, event, path);
          });
          assert.deepEqual(row, frame.state.discard_row, path + ' row after events');
          checked = { ...frame, events };
        }
      }
      inspect(checked, allowed, seat, path);
      if (frame.type === 'match_end') ended = true;
    }
    assert.ok(ended && draws && seq > 0, 'Need a complete recording including opponent draws');
    console.log('PASS browser ' + seat + ': ' + frames.length + ' received frames, ' + draws + ' private draws redacted.');
  }
}

checkReplay();
module.exports = { inspect, verify };
if (require.main === module) run({ audit: true, verify }).catch(error => { console.error(error); process.exitCode = 1; });

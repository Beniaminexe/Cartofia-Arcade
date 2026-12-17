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

async function verify(recordings, permissions) {
  assert.equal(recordings.length, 2);
  for (const [seat, frames] of recordings.entries()) {
    let allowed = new Set(), seq = -1, draws = 0, ended = false;
    for (const [index, frame] of frames.entries()) {
      const path = 'browser ' + seat + ', frame ' + index + ' (' + frame.type + ')';
      if (frame.type === 'match_start' || frame.type === 'events') {
        assert.equal(frame.you_seat, seat, path + ' changed recipient');
        assert.ok(frame.seq >= seq, path + ' went backwards');
        seq = frame.seq;
        const oracle = await waitFor(() => permissions.get(seq), 'private test oracle for revision ' + seq);
        assert.equal(frame.state.atu_holder, oracle.holder, path + ' atu announcement');
        allowed = new Set(oracle.allowed[seat]);
        for (const event of frame.events || []) {
          if (event.type === 'drew' && event.seat !== seat) draws++;
          // PROTOCOL 6.2: the tiles a take or break moves were public in the
          // discard row, even once they sit in the taker's hidden rack.
          if (event.type === 'took') for (const id of event.tiles || [event.tile]) allowed.add(id);
        }
      }
      inspect(frame, allowed, seat, path);
      if (frame.type === 'match_end') ended = true;
    }
    assert.ok(ended && draws && seq > 0, 'Need a complete recording including opponent draws');
    console.log('PASS browser ' + seat + ': ' + frames.length + ' received frames, ' + draws + ' private draws redacted.');
  }
}

module.exports = { inspect, verify };
if (require.main === module) run({ audit: true, verify }).catch(error => { console.error(error); process.exitCode = 1; });

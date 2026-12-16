# Spud Rummy — handoff log

Append-only. Agents write here instead of editing files they don't own. The
orchestrator reads this at every gate and marks each entry.

Format:

```
## <date> · <from lane> → <to lane or "human">
Status: open | done | rejected (why) | task
What: one sentence on what is needed.
Why: what breaks without it, with the file and line.
```

Use "human" for: a fixture you believe is wrong, a rule RULES.md doesn't
cover, or anything that changes what players see.

---

## 2026-12-15 · orchestrator → human
Status: done
What: baseline for the API suite on feature/rummy (base origin/feature/ludo aa4225d): `pytest tests/ -q` gives 522 passed, 1 skipped, 0 failed. No baseline failures.
Why: gates fail only on new failures. Note: the tests need `websocket-client`, which is not in requirements.txt; it is installed in `.venv` to match the Cartopoly venv.

## 2026-12-15 · R-RULES → human
Status: open
What: RULES.md §3 contradicts itself. Its worked example says "6 6 6, 12 13 1 and 2 2 2 shows 75 points (15 + 10 + 10 + 25 + 15)", which counts the high 1 as 25 towards the opening. The table above it, and fixture `val-high-run-one` (12 13 1 = 30), count a high 1 as 10, so that opening is 60. Which is right?
Why: formations.py follows the table and the fixtures (60); tests/test_rummy_formations.py::test_rules_example_opening_follows_the_value_table pins it. If the example is right, the table, `val-high-run-one`, `open-high-one-run` (55) and `val-joker-as-high-one` all change.

## 2026-12-15 · R-RULES → R-VALJS
Status: open
What: an empty joker map (`{}`) is treated as a map: on tiles with no joker it is `bad_request` ("a map on an intent that places no joker"), and on tiles with jokers it is `bad_request` (keys not exactly the jokers). validate.js should do the same, or we agree to treat `{}` as no map in both.
Why: RULES §2.4 doesn't say what `{}` means; the browser and server must agree (formations.py `_check_jokers_map`).

## 2026-12-15 · orchestrator → R-VALJS
Status: done
What: the empty-joker-map entry above is settled: validate.js already treats `{}` as `bad_request` in both cases, the same as formations.py. No change needed.
Why: checked by calling validate.js directly at G1.

## 2026-12-15 · orchestrator → R-VALJS
Status: rejected (not needed in wave 1)
What: after the Codex review, formations.py rejects a corrupt table formation (wrong order, a joker on an impossible face, a 1- or 2-tile formation) with `bad_request`; validate.js still trusts the formation it is given (e.g. it scores a set R7 Y7 JK(as "1") as 35).
Why: the browser only receives formations from the server, which stores them via formations.py, so a corrupt one never reaches it. Revisit if R-UI or R-NET ever builds table formations itself.

## 2026-12-15 · orchestrator → human
Status: done (misread, no change)
What: closes the R-RULES "RULES.md §3 contradicts itself" entry above. Not a contradiction: the example's 75 is the *score* (a 1 scores 25 wherever it sits); the same lay's *opening count* is 60 (a high 1 counts 10 towards an opening). formations.py already gives both; test_rummy_formations.py::test_rules_example_75_point_lay now pins 60 and 75. Proposed wording (one sentence after the §3 example, "Its opening count is 60 …") waits for the human's yes.
Why: so the next lane doesn't misread §3 the same way.

## 2026-12-15 · orchestrator → human
Status: open (deploy note)
What: the API test suite imports `websocket` (`websocket-client`), which requirements.txt doesn't list. It is installed in the rummy `.venv` (1.9.2, as in the Cartopoly venv). Not added to requirements.txt on this branch.
Why: a fresh venv from requirements.txt can't collect test_blackjack_server.py, test_cartopoly_server.py, test_game_invites.py or test_ludo_server.py (ModuleNotFoundError: websocket).

## 2026-12-15 · orchestrator → human (and every wave 2+ lane)
Status: open (deploy note)
What: the rummy `.venv` runs Python 3.13.9 (same as the Cartopoly venv), but rummy/AGENTS.md says Python 3.11. Until the human confirms the Python the production API runs, wave 2+ code stays 3.11-compatible (no 3.12+ syntax or stdlib, e.g. no `type` statements, PEP 695 generics, `itertools.batched`, f-string nesting of the same quotes).
Why: code that needs a newer Python than the server's breaks only on the server. formations.py is 3.11-compatible.

## 2026-12-15 · orchestrator → every lane
Status: done
What: closes the Python version entry above. Production runs the API in Proxmox CT 2000 (`cartofia-api.service`, `/opt/cartofia-api/.venv`) on **Python 3.11.2**. Both AGENTS.md files now say so; every gate also runs the API suite under Python 3.11 (`rummy\.venv311`, outside the repos). At this commit: 703 passed, 1 skipped under both 3.13.9 and 3.11.9.
Why: code using 3.12+ features would break only on the server.

## 2026-12-15 · R-BOT → R-ENGINE (via orchestrator)
Status: done
What: `view_for(seat)["state"]` now carries `settings` (the locked RULES §12 bundle) so a bot that sees only the view knows `opening_min`, `opening_needs_run`, etc. There is no take history in the view; bots use the public `by` marks on formations and the discard row instead.
Why: the bot gets exactly `view_for(seat)` (build plan, rummy/bot.py) and couldn't tell 45 from 50 without it. Settings are public anyway (every match message carries them, PROTOCOL §6.1). Contract addition to PROTOCOL §4.1, noted for the human.

## 2026-12-15 · orchestrator → R-BOT
Status: task (G2 blocker)
What: rummy/sim.py:81 calls `choose(view, game._rng)`, handing the bot the match's own RNG. Give the bot a separate RNG instead (e.g. `random.Random(f"bot:{seed}")` or one per seat, seeded from the match seed), and make sure tests/test_rummy_bot.py never passes `game._rng` either. Rerun the simulation and regenerate SIM-REPORT.md after the change.
Why: rummy/AGENTS.md: "Never put the wall order, the seed, RNG state … into … a bot argument." With the match RNG a bot could predict the next deal; sharing it also makes the bot's tie-breaks change future shuffles.

## 2026-12-15 · R-ENGINE review (Codex, read-only) → R-ENGINE
Status: done
What: 12 claims. Each one was tested first, and only the failing ones were fixed, each with a test in tests/test_rummy_engine.py (`test_review_*`).
- **Fixed:**
  - (1) `revealed` racks are now in canonical tile order, so receipt order no longer replays the wall (RULES §13).
  - (2) `players[].total` is the total before this hand, and `last_hand.totals` is after it (PROTOCOL §4.1).
  - (5) On the opening turn with one tile left, `legal_actions` offers only `end_turn` and `resign` (RULES §10, must_keep_tile).
  - (6) A `jokers` field that is present but not a map, such as `null`, is `bad_request` (PROTOCOL §3).
  - (7) Tile-rule errors carry a human message, not the bare code (PROTOCOL §8).
  - (8) `first_round` follows its definition in every phase.
  - (11) The empty-wall check no longer counts a turn.
  - The turn-cap assert is now (wall size + 106), as RULES §8 says.
- **Rejected:**
  - (3) "take offered with no possible use": PROTOCOL §4.2 itself says use checks belong to the validator and the server.
  - (4) "open offered when no opening exists": same reason.
Why: G2 asks for an engine review before the commit (INBOX #8).

## 2026-12-15 · R-ENGINE → human
Status: open (rules questions, no change made)
What: three edge cases from the engine review. The engine keeps its current behaviour until the human decides.
- (9) If the first player resigns before their first discard, the next discard of the hand is **not** dead. The engine reads RULES §4.3's "that first discard" as the first player's 15th-tile discard, which never happened.
- (10) If a player resigns during `hand_over`, their rack stays in `last_hand.revealed` until the next deal. It was revealed while they were still active, and RULES §13 forbids showing a rack surrendered during play, which this isn't.
- (12) `last_hand` is cleared at the next deal, so a reload mid-hand doesn't show the previous result. PROTOCOL §4.1 allows `null`.
Why: each one is a rules or contract choice, not a bug.

## 2026-12-15 · R-BOT → orchestrator (written by the orchestrator; the R-BOT sandbox couldn't reach this repo)
Status: done
What: the G2 RNG isolation is complete. rummy/sim.py gives each seat its own `random.Random(f"bot:{seed}:{seat}")`, so the bot never gets `game._rng`. A regression test was added, both bot suites pass (26), and SIM-REPORT.md was regenerated with zero rejected intents. The recommendation is unchanged. This closes "orchestrator → R-BOT" above.
Why: per-seat deterministic RNGs stop the bot's tie-breaks from changing future deals.

## 2026-12-15 · orchestrator → human
Status: open (not Rummy; nothing changed)
What: `tests/test_cartopoly_server.py::test_trade_negotiation_system_chat_and_expiry` (line 841) is flaky on Python 3.11.9. It asserts that a countered trade keeps its deadline to within 1 ms, and sometimes sees 2 ms (`abs(1797354911692 - 1797354911690) <= 1`).
- Run alone under 3.11 it failed 2 of 5 runs, then 1 of 4.
- Under 3.13 it passed 6 of 6.
- `feature/rummy` changes no file outside `rummy/` and `tests/test_rummy_*`, so this comes from the base.
Why: Cartopoly is off-limits to this build, so it is reported, not fixed. The likely fix is a tolerance of a few ms, or a deadline computed once and reused.

## 2026-12-15 · human → R-ENGINE (relayed in INBOX #12, Stefan 17:27)
Status: done
What: Stefan's answers keep the current behaviour for all three engine edge cases. Each is now pinned by a test in tests/test_rummy_engine.py:
- (9) The first player resigns before the opening discard: the next discard is live.
- (10) A player resigns during hand_over: their revealed rack stays in `last_hand`.
- (12) `last_hand` is cleared at the next deal.
This closes "R-ENGINE → human" above.

## 2026-12-15 · human → R-ENGINE: six seats stay in v1 (relayed in INBOX #12 and #13, Stefan 17:27 and 17:29)
Status: done
What: the new rule is in RULES.md §8, §12 and §13, PROTOCOL.md §6.2 and §6.3, and engine.py.
- **The rule:** a new setting `reshuffle_wall` (bool, default true in every preset). At 5–6 players, an empty wall is rebuilt **once per hand** from every discard except the top one, shuffled with the match RNG. The top discard stays face up and can be taken.
- **New event:** `wall_reshuffled` {wall_count, discard_row}. It carries no wall tile IDs.
- **Tests:** tests/test_rummy_engine.py and the new fixtures/six_seats.json (8 cases, copied byte-identical to arcade/rummy/dev/fixtures/). The hidden-info test now requires a reshuffle at 5–6 seats.
- **Sim at 6 seats (3,000 paired Quick matches):** 96.2% closed (53% before), 4.51 min per hand (4-seat: 4.16), fairness gap 1.3. At 5 seats: 99.9% closed.
- **Why once:** no limit gives 100% but a longest hand of 27 min.
Why: Stefan wants six seats in v1, and wants them to play well.

## 2026-12-15 · R-ENGINE → R-NET, R-SERVER, R-BOT
Status: open (for those lanes)
What: one new RULES §12 setting, `reshuffle_wall` (bool, default true), and one new event, `wall_reshuffled` {wall_count, discard_row}.
- **R-NET:** add the setting to the lobby: "Reshuffle the discards when the wall runs out (5–6 players)". Animate the event: the discard row slides into the wall, and the wall count updates. Show Tofi's line "The wall's empty. The discards are shuffled into a new wall."
- **R-SERVER:** pass the event through and post Tofi's line.
- **R-BOT:** nothing is required. The bot only sees views. SIM-REPORT.md is regenerated with the new default.
Why: RULES.md §8 and §12 changed (Stefan, INBOX #13).

## 2026-12-15 · R-SERVER → R-NET, human (contract notes)
Status: done (notes)
What:
- **`seats`:** match messages (`match_start`, `events`) carry a top-level `seats` list next to `state` and `you`: {seat, kind, name, avatar, username, avatar_url, ready, connected, autopilot}. That's where R-UI's table reads it (`view.seats`). Cartopoly keeps it in `state.seats`. This is an addition to PROTOCOL §6.1.
- **Spectators and social:** spectators can't send chat, emotes or throwables (`bad_seat`), exactly as in Cartopoly. They do receive every line.
- **Bot RNGs:** bot pacing and bot tie-breaks use their own RNGs, seeded from the match seed (`pace:<seed>`, `bot:<seed>:<seat>`), not the match RNG. PROTOCOL §7's "picked with the match RNG" would make the bots' timing move the deal (rummy/AGENTS.md).
- **Autopilot:** while a seat is on autopilot, its `legal_actions` shows only `resign`. `reclaim` hands the seat back.
Why: these are the server's choices where PROTOCOL leaves room. The human may want PROTOCOL.md worded to match.

## 2026-12-15 · R-SERVER review (independent Claude subagent, read-only) → R-SERVER
Status: done
What: 7 findings, each tested first in tests/test_rummy_server.py (`test_review_*`) and fixed.
1. **Turn stall:** reclaiming or rejoining after a timeout gave a fresh full turn clock, so a turn could be stalled forever. The clock now belongs to the turn: time already gone stays gone, and a turn that timed out is finished by the bot. Inherited from Cartopoly.
2. **`play_again` too early:** sent before `match_end`, it lost `match_end` and the unlocks. It's now refused (`not_finished`) while the result is still being recorded. Inherited.
3. **Bot exception:** a bot error froze the room. `schedule_bot` now catches it and plays a fallback intent.
4. **Recording failures:** if `record_match` kept failing, `match_end` never went out and the room never closed. Every exception is caught per room, and after 3 failures `match_end` goes out without unlocks. Inherited.
5. **`autopilot` event:** never sent. It's now emitted on timeout, reclaim, disconnect and rejoin, and kept in activity_history.
6. **Tofi's start lines:** they were broadcast before `match_start` and then repeated in its `chat_history`. Now they appear only in `chat_history`.
7. **Turn clock and animations:** the clock now extends by each batch's animation time within a turn, as in Cartopoly.
- **Not a break:** per-connection message limits reset on a new socket. Cartopoly behaves the same, and the social cooldowns carry over on the seat.
- **For R-SITE (wave 4):** game_invites.py has no `rummy` case yet, so Rummy invite links aren't handled.
Why: G3 asks for a review of R-SERVER. Codex's content filter stopped its review, so Stefan chose an independent Claude subagent.

## 2026-12-16 · R-QA → R-UI, R-ENGINE (QA-01 to QA-04 from dev/QA-REPORT.md)
Status: done (fixed by the orchestrator, because Codex was at its usage limit)
What:
- **QA-01 · High · R-UI:** dragging the newest discard straight onto a formation sent an extra top-level `tile`, so the server answered `bad_request`.
  - Fix: `game-view.js` now sends `{type:'take', use:{add:{meld}}}` (PROTOCOL §3).
  - Test: check-layout had asserted the malformed intent; it now asserts the right one. `qa/controlled.cjs direct` passes.
- **QA-02 · High · R-UI:** on phones the site's floating menu button covered the table's top-right controls.
  - Fix: `game.css` hides `.site-menu-float` while the table is shown, as Ludo does. The table has its own back button.
  - Test: `qa/hit.cjs` passes at all five sizes, and Scores opens the score sheet.
- **QA-03 · Medium · R-UI:** on the starter's first turn, which is a discard only, tip 1 said to draw from the wall.
  - Fix: on that turn tip 1 now points at the discard row: "You start with 15 tiles: drag one to the discard row to begin. From your next turn, drag a tile from the wall to your rack." Every other turn keeps the design copy.
  - Test: a new check in check-layout.
- **QA-04 · Low · R-ENGINE:** a swap whose reuse meld repeated the replacement tile returned `tile_not_in_rack`. RULES §2 says "The same tile ID twice in one intent is `bad_request`."
  - Fix: the engine now says `bad_request`. `test_swap_add_use_and_errors` had pinned the old code; it now checks both cases.
  - Test: `qa/protocol.cjs duplicate` passes.
- **For the human (copy change):** QA-03 adds one coach line that isn't in RUMMY-DESIGN.md. Change the wording in the design doc if you want it different.
Why: G4 found them, and all four were small and owned by finished lanes.

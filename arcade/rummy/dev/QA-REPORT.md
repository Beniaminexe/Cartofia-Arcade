# Spud Rummy QA · 16 December 2026

**SHIP.** All four reported issues passed targeted retests on arcade `a9707d2` and API `30361ad`. No High or Medium issue remains open. This verdict covers the R-QA lane. The full G4 results below come from the original run.

Original run on `feature/rummy` at arcade `5665720` and API `cd4beeb`, including the working-tree R-SITE changes. Headless Chromium with isolated profiles, mouse input and emulated mobile viewports, including touch swipes. All game runs used `arcade/rummy/dev/serve.py` on 127.0.0.1 with temporary databases. No external account, remote server or push delivery was used.

## For HANDOFF

All four findings are closed. The original symptoms and screenshots are retained for comparison. The retest ran on the live localhost page in isolated Chromium contexts. Each reproduction command below runs from `arcade/rummy/dev/qa/`.

### QA-01 · Fixed · High · R-UI · Directly dragging a discard onto a legal formation fails

**Retest.** `node controlled.cjs direct` ran a fresh hand at each of 1440×900, 844×390 and 390×844. With history scrolled 50 px, the visible K10 dragged directly onto f4. The exact expected intent arrived without a top-level tile. The server emitted `took` then `added` in one revision, removed only the top discard, credited K10 to the taker (100 → 110) and entered `play`. [Desktop](qa/shots/retest/direct-1440.png) · [Landscape](qa/shots/retest/direct-844.png) · [Portrait](qa/shots/retest/direct-390.png)

**Steps.** Run `node controlled.cjs direct` from `dev/qa`. Once both players have opened, leave K7–K8–K9 on the table as f4. Discard K10 to the other player. Scroll the long history away from the end and drag the pinned K10 directly onto f4. Repeat at 1440×900, 844×390 and 390×844.

**Expected.** One atomic `{"type":"take","use":{"add":{"meld":"f4"}}}` extends the run and advances to play. RULES §5 and PROTOCOL §3.

**Original result.** All three send an extra top-level `"tile":"K10.0"`. The server replies `bad_request` with “Wrong fields for this action.” The discard and revision stay put. Dragging the same tile to a rack slot and then tapping f4 succeeds, adding 10 points. The history was scrolled 50 px at each size. Its top tile and badge were visible and reachable. The direct drop in `game-view.js` emits the extra field, and the original `check-layout.cjs` asserted that malformed intent, which explains the green demo check. See [desktop](qa/shots/controlled/direct-1440.png), [landscape](qa/shots/controlled/direct-844.png), [portrait](qa/shots/controlled/direct-390.png) and [successful tray route](qa/shots/controlled/tray-success.png). The prior error banner remains briefly in the last shot. The row, score and turn have advanced.

### QA-02 · Fixed · High · R-UI · The site menu intercepts phone table controls

**Retest.** `node hit.cjs` found no covered control centres at 1440×900, 844×390, 390×844, 360×800 or 320×568. Centre clicks opened How to play, Table settings and Scores at all five sizes, plus Connection at both landscape sizes. [Landscape controls](qa/shots/retest/header-844.png) · [Portrait score sheet](qa/shots/retest/scores-390.png)

**Steps.** Run `node hit.cjs` or start a live match, dismiss tips, then tap the centre of Scores at the top right. Rotate to 844×390 and check all four corner controls. Use the live page with the shared header loaded.

**Expected.** Scores opens the score sheet. The connection, help and settings buttons each have their own usable target.

**Original result.** The site navigation drawer opens. At 390×844 the Scores centre is under `.nav-menu-btn.site-menu-float`. At 844×390 the same 44 px button covers the centres of Connected, How to play, Settings and Scores. At 360×800 and 320×568 it covers Settings and Scores. At 1440×900 Scores opens correctly. The shared `assets/site.js` moves the menu onto the body when the header is hidden. The demo lacks this overlay. See [portrait](qa/shots/session/header-390.png), [landscape](qa/shots/session/header-844.png) and [landscape tap result](qa/shots/session/score-click-844.png).

### QA-03 · Fixed · Medium · R-UI · The first coach mark tells the starter to draw

**Retest.** `node coach.cjs` started Practice in a fresh 390×844 profile with the human dealt 15 tiles. Tip 1 highlighted the discard row and said to discard first, reserving the wall instruction for the next turn. The wall was disabled. All four marks advanced and dismissed. [Starter tip](qa/shots/retest/coach-starter.png)

**Steps.** In a fresh browser choose Practice vs 1 bot. When dealt 15 tiles and the first turn, read tip 1 before dismissing it. `node coach.cjs` retries fresh profiles until the human starts.

**Expected.** The first action guidance should agree with the discard-only turn in RULES §4.3, or defer the draw tip until drawing is available.

**Original result.** The coach highlights the disabled wall and says “Drag a tile from the wall to your rack.” The status below it simultaneously instructs the player to discard. The engine correctly prevents drawing. The four tips follow the fixed design copy, even on this incompatible turn. See [coach-1.png](qa/shots/first/coach-1.png).

### QA-04 · Fixed · Low · R-ENGINE · Repeated tile across swap and reuse gets the wrong code

**Retest.** `node protocol.cjs duplicate` returned `bad_request` and displayed “Bad or repeated tile ID.” A fresh `sync` confirmed the same revision, rack and formations. A subsequent legal discard succeeded. [Rejection](qa/shots/retest/duplicate-swap.png)

**Steps.** Run `node protocol.cjs duplicate`. With R5–JK.0–R7 on the table as f1 and R6.0 and R8.0 on the rack, send one `swap` replacing JK.0 with R6.0 and reusing the joker in a meld of JK.0, R6.0, R8.0. This deliberately invalid message is sent from the browser through the live socket.

**Expected.** The repeated R6.0 within one intent returns `bad_request` under RULES §2.4.

**Original result.** The response is `tile_not_in_rack` (“You don't hold that tile.”). R6.0 is still visible on the rack. The operation is rejected atomically. `_do_swap` checks the embedded list for repeats and then tests ownership against the rack after replacement. See [duplicate-swap.png](qa/shots/edges/duplicate-swap.png).

## G4 results

| Check | Result |
|---|---|
| Quick to podium | Passed. Two isolated human contexts and two real bots played to both podiums, with no autopilot or console errors. Rematch, returning both players, shared reshuffle toggle, bot removal, practice and resume passed. |
| Social both ways | Passed. Both recipients saw literal `<b>table</b>` with no child markup, the reaction on the sender panel, and tomato flight and impact. The check measured both avatar centres within 3 px of the animation endpoints. Evidence in `live/` at both sizes. |
| Hidden frames | Passed a separate whole Quick match. 132 and 131 inbound frames were compared against the server's independent private permissions stream. Each saw 35 redacted opponent draws. No foreign ID, seed, wall, RNG or early holder was found. |
| Layout and inputs | 20 scenarios × three target viewports passed geometry, image, console and hit checks in the demo. Mouse drag, taps, invalid drops, opening stage, sort, chooser, close confirmation and end turn exercised. Live issues QA-01 and QA-02 passed retest. |
| Long row | Passed wheel, drag-scroll, mobile swipes, pinned top, in-row Take badge, staging, cancellation, preserved manual scroll and desktop auto-follow. Live direct add passed retest at all three sizes (QA-01). |
| Presentation | Passed reduced-motion opacity frames with durations ≤160 ms on the double scenario, classic and symbols art, all five surfaces at all three sizes, auto Christmas on Dec 1, Dec 25 and Jan 6, green on Nov 30 and Jan 7, and explicit preference override. Date simulated through the demo date override. |
| First game | Practice created a Quick table with one bot. Four marks, replay via illustrated How to play, Skip and persistence after reload passed. Custom help reflected changed settings. See QA-02 and QA-03. |
| Site | Passed multiplayer card, New · Beta, SVG, signed-in #1 Quick leader after a local win, click-through, recent entry, named invite dialog, actual join URL and achievements page with red accent, 24 cards and three earned. API invite test covers open and missing rooms. The actual service worker script accepted valid 4- and 6-character links and rejected lowercase, short and extra-query links in both handlers with notification/window APIs stubbed. The loopback proxy blocked the arcade page's optional Google Fonts stylesheet on two visits. |
| Session | A mid-play reload disconnected and rejoined the same match, seat and token with the sorted rack intact. The other browser saw autopilot on/off. Normal-speed 45 s expiry led to an automatic discard, visible reclaim and control return. Mid-play resignation produced the correct last-standing winner. |
| Six seats | Random Classic deal, six real browser contexts. The 21st wall draw was the indicator. The next batch was discard → reshuffle → turn start. The UI and event showed 21 tiles, one live discard, and Tofi's exact line. Dragging that tile into the rack, putting it back and then using it in a 45-point opening succeeded. Second exhaustion ended the hand, revealed six racks and auto-dealt after 15 s with the starter rotated. |

## Rule-by-rule results

Browser tests combined gestures, browser-side fixture calls and explicit protocol actions through the actual client. For rare outcomes, `controlled.cjs` enables a test-only shuffle in `deals/sitecustomize.py` for its own disposable Python child. It supplies a valid 106-tile permutation in deal order. The server performs dealing, legality, projections and scoring. The G4, timeout, wall and six-seat runs used ordinary random deals.

| RULES | Evidence and result |
|---|---|
| 1.1, 1.2 | All five sizes dealt 15/14 and produced 106 distinct IDs across initial racks and first wall. Invalid colour, number, copy, leading zero, duplicate and joker forms rejected. Local sort, swap, reload, orientation and private racks passed. |
| 2.1, 2.2 | Three/four sets, duplicate colours, mixed suits, wrap, gaps, both 1 positions, duplicate face and 13-tile maximum passed. A full red 1–13 run opened for 85 and showed 105 live points. |
| 2.3, 2.4, 2.5 | Joker ratio, ambiguous and mapped ends, two-joker ordering, set number, invalid maps, canonical order, formation numbering and `by` credit passed. Cross-field duplicate rejection passed retest (QA-04). |
| 3 | All 13 formation value and six rack value cases passed. Live high and low 1s, joker, atu, transferred credit and final rack deductions checked independently. |
| 4.1–4.4 | Wall sizes 77/63/49/35/21, turn order, first-player rotation, first dead discard, first-round gates on/off and resulting legal actions passed. Tested off, dealt twin, first-turn announcement, twin in the wall, 1 and joker double hands, and last indicator draw. |
| 5 | Dead and empty row, unused tile, unopened add, opening from discard allowed/blocked, take with open/meld/add, rollback and continued play passed at the protocol level. The direct drag also passed retest (QA-01). |
| 6.1, 6.2 | Exact 45, below 50, above 50, set-only on/off, set of 1s, validation precedence, repeated opening and meld before opening tested. Opening must leave a tile. |
| 6.3–6.5 | 26 add and 10 swap fixtures passed, including both ends, low-1 tie, joker maps and set limits. Live run and set swaps, reuse by add and meld, failed reuse, halfway chooser cancel, same-turn actions and credit transfer passed. |
| 7 | Open-and-empty rejected, last discard blocked on opening turn, keep one with end turn, and end turn denied elsewhere. Historical run before #45 allowed five ways to close. The updated edges.cjs checks that take, meld, add and swap leave a discard. Only discarding the last tile closes now. |
| 8 | Exhausted 2–4 seats with reshuffle enabled and 5–6 with it disabled. At 5 and 6 with it enabled the wall rebuilt once. The second exhaustion ended play. The API suite also exercises the fewer-than-two-discards guard. |
| 9 | Scored opened and unopened players, contributions, rack deductions, both penalties and bonuses, atu, joker doubles on/off and combined ×4. A hand with 140 table + 50 atu + 50 close gave 960 versus −200. A resigned player received no hand credit. |
| 10, 11 | Completed matches at each limit 1–5. Explicit continue, automatic deal, ties, all-negative totals, skipped resigned seats, retained formations, no resigned rack reveal and last standing despite lower total passed. |
| 12, 12.1, 12.2 | All 11 controls, values and peer propagation checked, plus host restrictions, lock, Quick/Classic, Custom starting at Classic, edits and disabled Party. All 12 opening vectors ran with independent expected results under each of 10,240 bundles, 122,880 checks. Every setting value appeared in live play. |
| 13 | G4 oracle above, spectator null rack and no legal actions, hidden draws, announced atu and active-only reveals passed. API suite also runs 500 seeded projection checks per size. |

**Coverage limits.** The complete Cartesian sweep applies to the opening validator. Live matches cover each setting value and targeted combinations, not every turn and score under all 10,240 bundles. A 13-tile group reflows into separate 9- and 4-tile groups in portrait, consistent with the nine-slot shelf rule. Both can be selected for 85 but a single 13-tile group requires landscape. Mobile tests used Chromium emulation. Physical phones, audio quality, real push transport and production infrastructure were outside this run.

## Reproduction

From `arcade/rummy/dev/qa/`, run the following with Node. The wrapper loads the existing gate drivers in memory, redirects screenshot and disposable profile paths and uses the Python origin instead of the layout driver’s static server. The four retest commands above assert the corrected behavior. This list also includes the original broader checks.

```powershell
node ../stamp-build.cjs --check
node ../check-validate.cjs
node stack.cjs live
node stack.cjs hidden
node stack.cjs layout
node play.cjs
node six.cjs
node walls.cjs
node presentation.cjs
node coach.cjs
node matrix.cjs
node site.cjs
node controlled.cjs direct
node scores.cjs
node edges.cjs
node protocol.cjs
node rotate.cjs
node hit.cjs
```

The read-only asset check passed for 34 HTML references and three CSS URLs. Thirteen fixture files were byte-identical. All 120 validator cases and chooser checks passed in Node, and the 120 cases also passed in Chromium.

## API suites

| Python | Orchestrator’s full suite | Earlier R-QA sandbox run |
|---|---|---|
| 3.13.9 | 923 passed, 1 skipped | [923 passed, 1 skipped](qa/pytest-313.log) |
| 3.11.9 | 923 passed, 1 skipped on full rerun | [922 passed, 1 skipped, 1 failed](qa/pytest-311.log) |

The sole local failure was Cartopoly’s `test_trade_negotiation_system_chat_and_expiry` at `tests/test_cartopoly_server.py:841`. The deadline moved 2 ms against a 1 ms tolerance. The orchestrator measured 5 failures in 20 attempts on `feature/rummy` and 8 in 20 on the code from `origin/feature/ludo`, confirming that the flake predates Rummy. Both earlier sandbox runs used disposable `--basetemp` directories under `qa/tmp` after setup errors with the default temp path. The targeted retest used the supplied full-suite rerun results.

The sandbox blocked removal of the earlier pytest scratch files under `qa/tmp/`. Those files are temporary and should be excluded from the QA handoff.

## Screenshot index

All files below are relative to [qa/shots/](qa/shots/). Width-only suffixes denote 1440×900, 844×390, 390×844, 360×800 or 320×568. Match starters and seat assignments vary with the deal.

The index contains 176 PNGs, including 18 retest captures. Each size is the image width × height in pixels.

### Retest evidence

- [qa/shots/retest/coach-starter.png](qa/shots/retest/coach-starter.png) — 390×844. QA-03 fixed. The opening tip highlights the discard row for the 15-tile starter.
- [qa/shots/retest/direct-1440.png](qa/shots/retest/direct-1440.png) — 1440×900. QA-01 fixed. K10 extends f4 and the taker has 110 points.
- [qa/shots/retest/direct-390.png](qa/shots/retest/direct-390.png) — 390×844. QA-01 fixed. K10 extends f4 and the taker has 110 points.
- [qa/shots/retest/direct-844.png](qa/shots/retest/direct-844.png) — 844×390. QA-01 fixed. K10 extends f4 and the taker has 110 points.
- [qa/shots/retest/duplicate-swap.png](qa/shots/retest/duplicate-swap.png) — 390×844. QA-04 fixed. Repeating the replacement ID displays the bad-ID error.
- [qa/shots/retest/header-1440.png](qa/shots/retest/header-1440.png) — 1440×900. QA-02 fixed. The game controls are visible without the floating menu.
- [qa/shots/retest/header-320.png](qa/shots/retest/header-320.png) — 320×568. QA-02 fixed. The game controls are visible without the floating menu.
- [qa/shots/retest/header-360.png](qa/shots/retest/header-360.png) — 360×800. QA-02 fixed. The game controls are visible without the floating menu.
- [qa/shots/retest/header-390.png](qa/shots/retest/header-390.png) — 390×844. QA-02 fixed. The game controls are visible without the floating menu.
- [qa/shots/retest/header-844.png](qa/shots/retest/header-844.png) — 844×390. QA-02 fixed. The game controls are visible without the floating menu.
- [qa/shots/retest/row-1440.png](qa/shots/retest/row-1440.png) — 1440×900. QA-01 setup. The scrolled row leaves K10 pinned beside the history.
- [qa/shots/retest/row-390.png](qa/shots/retest/row-390.png) — 390×844. QA-01 setup. The scrolled row leaves K10 pinned beside the history.
- [qa/shots/retest/row-844.png](qa/shots/retest/row-844.png) — 844×390. QA-01 setup. The scrolled row leaves K10 pinned beside the history.
- [qa/shots/retest/scores-1440.png](qa/shots/retest/scores-1440.png) — 1440×900. QA-02 fixed. A centre click on Scores opens the game score sheet.
- [qa/shots/retest/scores-320.png](qa/shots/retest/scores-320.png) — 320×568. QA-02 fixed. A centre click on Scores opens the game score sheet.
- [qa/shots/retest/scores-360.png](qa/shots/retest/scores-360.png) — 360×800. QA-02 fixed. A centre click on Scores opens the game score sheet.
- [qa/shots/retest/scores-390.png](qa/shots/retest/scores-390.png) — 390×844. QA-02 fixed. A centre click on Scores opens the game score sheet.
- [qa/shots/retest/scores-844.png](qa/shots/retest/scores-844.png) — 844×390. QA-02 fixed. A centre click on Scores opens the game score sheet.

### Original direct take and swap checks

- [qa/shots/controlled/direct-1440.png](qa/shots/controlled/direct-1440.png) — 1440×900. Original QA-01 rejection after dragging K10 directly to f4.
- [qa/shots/controlled/direct-390.png](qa/shots/controlled/direct-390.png) — 390×844. Original QA-01 rejection after dragging K10 directly to f4.
- [qa/shots/controlled/direct-844.png](qa/shots/controlled/direct-844.png) — 844×390. Original QA-01 rejection after dragging K10 directly to f4.
- [qa/shots/controlled/row-1440.png](qa/shots/controlled/row-1440.png) — 1440×900. Original QA-01 setup with K10 pinned beside the scrolled history.
- [qa/shots/controlled/row-390.png](qa/shots/controlled/row-390.png) — 390×844. Original QA-01 setup with K10 pinned beside the scrolled history.
- [qa/shots/controlled/row-844.png](qa/shots/controlled/row-844.png) — 844×390. Original QA-01 setup with K10 pinned beside the scrolled history.
- [qa/shots/controlled/swap-cancel.png](qa/shots/controlled/swap-cancel.png) — 390×844. Closing the joker chooser and cancelling restores the original rack.
- [qa/shots/controlled/swap-start.png](qa/shots/controlled/swap-start.png) — 390×844. R6 replaces the run joker locally while the joker awaits reuse.
- [qa/shots/controlled/swapped.png](qa/shots/controlled/swapped.png) — 390×844. The completed swap transfers credit for R6 and the reused joker.
- [qa/shots/controlled/tray-success.png](qa/shots/controlled/tray-success.png) — 390×844. Original workaround. Staging K10 before adding it succeeds.

### Closing, rotation and resignation

The next four screenshots record the pre-#45 rules. Current hands close only by discarding.

- [qa/shots/edges/close-add.png](qa/shots/edges/close-add.png) — 390×844. Final standings after adding the last rack tile.
- [qa/shots/edges/close-meld.png](qa/shots/edges/close-meld.png) — 1440×900. Final standings after laying the last group.
- [qa/shots/edges/close-swap.png](qa/shots/edges/close-swap.png) — 390×844. Final standings after replacing and reusing a joker to close.
- [qa/shots/edges/close-take.png](qa/shots/edges/close-take.png) — 390×844. Final standings after using the discard in the closing meld.
- [qa/shots/edges/duplicate-swap.png](qa/shots/edges/duplicate-swap.png) — 844×390. Original QA-04 rejection shows the incorrect ownership message.
- [qa/shots/edges/full-run-landscape.png](qa/shots/edges/full-run-landscape.png) — 844×390. All 13 red tiles form one 85-point opening group.
- [qa/shots/edges/full-run-opened.png](qa/shots/edges/full-run-opened.png) — 844×390. The accepted red run shows 105 live points.
- [qa/shots/edges/full-run-portrait.png](qa/shots/edges/full-run-portrait.png) — 390×844. Rotation splits the run into nine and four tiles.
- [qa/shots/edges/full-run-split.png](qa/shots/edges/full-run-split.png) — 390×844. Selecting both portrait groups offers an 85-point opening.
- [qa/shots/edges/last-standing.png](qa/shots/edges/last-standing.png) — 1440×900. A negative total still wins after both opponents resign.
- [qa/shots/edges/resigned-forms.png](qa/shots/edges/resigned-forms.png) — 1440×900. A remaining player adds to and swaps on the resigned player’s formations.
- [qa/shots/edges/resigned-summary.png](qa/shots/edges/resigned-summary.png) — 1440×900. The hand summary omits the resigned rack and score.

### Original first-game checks

- [qa/shots/first/coach-1.png](qa/shots/first/coach-1.png) — 390×844. Original QA-03 tip tells the starter to draw while the status says to discard.
- [qa/shots/first/coach-2.png](qa/shots/first/coach-2.png) — 390×844. The second tip explains adjacent groups and the gold bar.
- [qa/shots/first/coach-3.png](qa/shots/first/coach-3.png) — 390×844. The third tip explains staging and opening.
- [qa/shots/first/coach-4.png](qa/shots/first/coach-4.png) — 390×844. The final tip points to the discard row.
- [qa/shots/first/help.png](qa/shots/first/help.png) — 390×844. Practice rules show examples of runs, sets and jokers.

### Layout scenarios

- [qa/shots/layout/atu-1440x900.png](qa/shots/layout/atu-1440x900.png) — 1440×900. Atu announcement and holder presentation.
- [qa/shots/layout/atu-390x844.png](qa/shots/layout/atu-390x844.png) — 390×844. Atu announcement and holder presentation.
- [qa/shots/layout/atu-844x390.png](qa/shots/layout/atu-844x390.png) — 844×390. Atu announcement and holder presentation.
- [qa/shots/layout/close-1440x900.png](qa/shots/layout/close-1440x900.png) — 1440×900. The closing celebration during the transition to scores.
- [qa/shots/layout/close-390x844.png](qa/shots/layout/close-390x844.png) — 390×844. The closing celebration during the transition to scores.
- [qa/shots/layout/close-844x390.png](qa/shots/layout/close-844x390.png) — 844×390. The closing celebration during the transition to scores.
- [qa/shots/layout/close-tile-1440x900.png](qa/shots/layout/close-tile-1440x900.png) — 1440×900. The last tile can be discarded to close.
- [qa/shots/layout/close-tile-390x844.png](qa/shots/layout/close-tile-390x844.png) — 390×844. The last tile can be discarded to close.
- [qa/shots/layout/close-tile-844x390.png](qa/shots/layout/close-tile-844x390.png) — 844×390. The last tile can be discarded to close.
- [qa/shots/layout/double-1440x900.png](qa/shots/layout/double-1440x900.png) — 1440×900. Double-hand banner for a 1 indicator.
- [qa/shots/layout/double-390x844.png](qa/shots/layout/double-390x844.png) — 390×844. Double-hand banner for a 1 indicator.
- [qa/shots/layout/double-844x390.png](qa/shots/layout/double-844x390.png) — 844×390. Double-hand banner for a 1 indicator.
- [qa/shots/layout/draw-1440x900.png](qa/shots/layout/draw-1440x900.png) — 1440×900. Draw phase with wall, discard row and rack.
- [qa/shots/layout/draw-390x844.png](qa/shots/layout/draw-390x844.png) — 390×844. Draw phase with wall, discard row and rack.
- [qa/shots/layout/draw-844x390.png](qa/shots/layout/draw-844x390.png) — 844×390. Draw phase with wall, discard row and rack.
- [qa/shots/layout/end-turn-1440x900.png](qa/shots/layout/end-turn-1440x900.png) — 1440×900. The opening turn ends with one tile kept.
- [qa/shots/layout/end-turn-390x844.png](qa/shots/layout/end-turn-390x844.png) — 390×844. The opening turn ends with one tile kept.
- [qa/shots/layout/end-turn-844x390.png](qa/shots/layout/end-turn-844x390.png) — 844×390. The opening turn ends with one tile kept.
- [qa/shots/layout/first-discard-1440x900.png](qa/shots/layout/first-discard-1440x900.png) — 1440×900. Starter’s rack before the dead discard.
- [qa/shots/layout/first-discard-390x844.png](qa/shots/layout/first-discard-390x844.png) — 390×844. Starter’s rack before the dead discard.
- [qa/shots/layout/first-discard-844x390.png](qa/shots/layout/first-discard-844x390.png) — 844×390. Starter’s rack before the dead discard.
- [qa/shots/layout/groups-1440x900.png](qa/shots/layout/groups-1440x900.png) — 1440×900. Selected rack groups and gold point bars.
- [qa/shots/layout/groups-390x844.png](qa/shots/layout/groups-390x844.png) — 390×844. Selected rack groups and gold point bars.
- [qa/shots/layout/groups-844x390.png](qa/shots/layout/groups-844x390.png) — 844×390. Selected rack groups and gold point bars.
- [qa/shots/layout/joker-1440x900.png](qa/shots/layout/joker-1440x900.png) — 1440×900. Chooser for an ambiguous joker face.
- [qa/shots/layout/joker-390x844.png](qa/shots/layout/joker-390x844.png) — 390×844. Chooser for an ambiguous joker face.
- [qa/shots/layout/joker-844x390.png](qa/shots/layout/joker-844x390.png) — 844×390. Chooser for an ambiguous joker face.
- [qa/shots/layout/lay-1440x900.png](qa/shots/layout/lay-1440x900.png) — 1440×900. Post-opening rack with meld and add options.
- [qa/shots/layout/lay-390x844.png](qa/shots/layout/lay-390x844.png) — 390×844. Post-opening rack with meld and add options.
- [qa/shots/layout/lay-844x390.png](qa/shots/layout/lay-844x390.png) — 844×390. Post-opening rack with meld and add options.
- [qa/shots/layout/long-discards-1440x900.png](qa/shots/layout/long-discards-1440x900.png) — 1440×900. The 36-tile history leaves the newest tile and Take badge visible.
- [qa/shots/layout/long-discards-390x844.png](qa/shots/layout/long-discards-390x844.png) — 390×844. The 36-tile history leaves the newest tile and Take badge visible.
- [qa/shots/layout/long-discards-844x390.png](qa/shots/layout/long-discards-844x390.png) — 844×390. The 36-tile history leaves the newest tile and Take badge visible.
- [qa/shots/layout/opening-1440x900.png](qa/shots/layout/opening-1440x900.png) — 1440×900. Two staged formations reach the opening minimum.
- [qa/shots/layout/opening-390x844.png](qa/shots/layout/opening-390x844.png) — 390×844. Two staged formations reach the opening minimum.
- [qa/shots/layout/opening-844x390.png](qa/shots/layout/opening-844x390.png) — 844×390. Two staged formations reach the opening minimum.
- [qa/shots/layout/opponent-1440x900.png](qa/shots/layout/opponent-1440x900.png) — 1440×900. An opposing player adds a tile to another seat’s run.
- [qa/shots/layout/opponent-390x844.png](qa/shots/layout/opponent-390x844.png) — 390×844. An opposing player adds a tile to another seat’s run.
- [qa/shots/layout/opponent-844x390.png](qa/shots/layout/opponent-844x390.png) — 844×390. An opposing player adds a tile to another seat’s run.
- [qa/shots/layout/podium-1440x900.png](qa/shots/layout/podium-1440x900.png) — 1440×900. Final standings with an achievement.
- [qa/shots/layout/podium-390x844.png](qa/shots/layout/podium-390x844.png) — 390×844. Final standings with an achievement.
- [qa/shots/layout/podium-844x390.png](qa/shots/layout/podium-844x390.png) — 844×390. Final standings with an achievement.
- [qa/shots/layout/six-seats-1440x900.png](qa/shots/layout/six-seats-1440x900.png) — 1440×900. Six player panels and their formation areas.
- [qa/shots/layout/six-seats-390x844.png](qa/shots/layout/six-seats-390x844.png) — 390×844. Six player panels and their formation areas.
- [qa/shots/layout/six-seats-844x390.png](qa/shots/layout/six-seats-844x390.png) — 844×390. Six player panels and their formation areas.
- [qa/shots/layout/social-1440x900.png](qa/shots/layout/social-1440x900.png) — 1440×900. Emote bubble and throwable picker.
- [qa/shots/layout/social-390x844.png](qa/shots/layout/social-390x844.png) — 390×844. Emote bubble and throwable picker.
- [qa/shots/layout/social-844x390.png](qa/shots/layout/social-844x390.png) — 844×390. Emote bubble and throwable picker.
- [qa/shots/layout/summary-1440x900.png](qa/shots/layout/summary-1440x900.png) — 1440×900. Hand breakdown with revealed racks.
- [qa/shots/layout/summary-390x844.png](qa/shots/layout/summary-390x844.png) — 390×844. Hand breakdown with revealed racks.
- [qa/shots/layout/summary-844x390.png](qa/shots/layout/summary-844x390.png) — 844×390. Hand breakdown with revealed racks.
- [qa/shots/layout/swap-1440x900.png](qa/shots/layout/swap-1440x900.png) — 1440×900. A replacement joker waits for immediate reuse.
- [qa/shots/layout/swap-390x844.png](qa/shots/layout/swap-390x844.png) — 390×844. A replacement joker waits for immediate reuse.
- [qa/shots/layout/swap-844x390.png](qa/shots/layout/swap-844x390.png) — 844×390. A replacement joker waits for immediate reuse.
- [qa/shots/layout/taken-1440x900.png](qa/shots/layout/taken-1440x900.png) — 1440×900. The staged discard is marked for use and can be put back.
- [qa/shots/layout/taken-390x844.png](qa/shots/layout/taken-390x844.png) — 390×844. The staged discard is marked for use and can be put back.
- [qa/shots/layout/taken-844x390.png](qa/shots/layout/taken-844x390.png) — 844×390. The staged discard is marked for use and can be put back.
- [qa/shots/layout/two-seats-1440x900.png](qa/shots/layout/two-seats-1440x900.png) — 1440×900. Two player panels with formations and rack.
- [qa/shots/layout/two-seats-390x844.png](qa/shots/layout/two-seats-390x844.png) — 390×844. Two player panels with formations and rack.
- [qa/shots/layout/two-seats-844x390.png](qa/shots/layout/two-seats-844x390.png) — 844×390. Two player panels with formations and rack.

### Live Quick match

- [qa/shots/live/chat-1440x900.png](qa/shots/live/chat-1440x900.png) — 1440×900. Quick match chat shows literal markup as plain text.
- [qa/shots/live/chat-390x844.png](qa/shots/live/chat-390x844.png) — 390×844. Quick match chat shows literal markup as plain text.
- [qa/shots/live/emote-1440x900.png](qa/shots/live/emote-1440x900.png) — 1440×900. The received reaction appears on the sender’s panel.
- [qa/shots/live/emote-390x844.png](qa/shots/live/emote-390x844.png) — 390×844. The received reaction appears on the sender’s panel.
- [qa/shots/live/podium-1440x900.png](qa/shots/live/podium-1440x900.png) — 1440×900. The completed four-seat Quick game shows the podium.
- [qa/shots/live/podium-390x844.png](qa/shots/live/podium-390x844.png) — 390×844. The completed four-seat Quick game shows the podium.
- [qa/shots/live/throw-1440x900.png](qa/shots/live/throw-1440x900.png) — 1440×900. A tomato is in flight between the two players’ avatars.
- [qa/shots/live/throw-390x844.png](qa/shots/live/throw-390x844.png) — 390×844. A tomato is in flight between the two players’ avatars.

### Scoring and hand limits

- [qa/shots/scores/keep-1.png](qa/shots/scores/keep-1.png) — 1440×900. 1-hand match. End turn keeps the joker on the rack.
- [qa/shots/scores/keep-2.png](qa/shots/scores/keep-2.png) — 1440×900. 2-hand match. End turn keeps the joker on the rack.
- [qa/shots/scores/keep-3.png](qa/shots/scores/keep-3.png) — 390×844. 3-hand match. End turn keeps the joker on the rack.
- [qa/shots/scores/keep-4.png](qa/shots/scores/keep-4.png) — 390×844. 4-hand match. End turn keeps the joker on the rack.
- [qa/shots/scores/keep-5.png](qa/shots/scores/keep-5.png) — 1440×900. 5-hand match. End turn keeps the joker on the rack.
- [qa/shots/scores/podium-1.png](qa/shots/scores/podium-1.png) — 1440×900. 1-hand match. The podium shows cumulative totals and winners.
- [qa/shots/scores/podium-2.png](qa/shots/scores/podium-2.png) — 390×844. 2-hand match. The podium shows cumulative totals and winners.
- [qa/shots/scores/podium-3.png](qa/shots/scores/podium-3.png) — 390×844. 3-hand match. The podium shows cumulative totals and winners.
- [qa/shots/scores/podium-4.png](qa/shots/scores/podium-4.png) — 1440×900. 4-hand match. The podium shows cumulative totals and winners.
- [qa/shots/scores/podium-5.png](qa/shots/scores/podium-5.png) — 1440×900. 5-hand match. The podium shows cumulative totals and winners.
- [qa/shots/scores/summary-2.png](qa/shots/scores/summary-2.png) — 1440×900. 2-hand match. The first hand reveals rack values and the closing bonus.
- [qa/shots/scores/summary-3.png](qa/shots/scores/summary-3.png) — 390×844. 3-hand match. The first hand reveals rack values and the closing bonus.
- [qa/shots/scores/summary-4.png](qa/shots/scores/summary-4.png) — 390×844. 4-hand match. The first hand reveals rack values and the closing bonus.
- [qa/shots/scores/summary-5.png](qa/shots/scores/summary-5.png) — 1440×900. 5-hand match. The first hand reveals rack values and the closing bonus.

### Original controls and session recovery

- [qa/shots/session/header-320.png](qa/shots/session/header-320.png) — 320×568. Original QA-02 overlap between the floating menu and game controls.
- [qa/shots/session/header-360.png](qa/shots/session/header-360.png) — 360×800. Original QA-02 overlap between the floating menu and game controls.
- [qa/shots/session/header-390.png](qa/shots/session/header-390.png) — 390×844. Original QA-02 overlap between the floating menu and game controls.
- [qa/shots/session/header-844.png](qa/shots/session/header-844.png) — 844×390. Original QA-02 overlap between the floating menu and game controls.
- [qa/shots/session/reclaimed.png](qa/shots/session/reclaimed.png) — 1440×900. The player has reclaimed the seat after the automatic discard.
- [qa/shots/session/rejoined.png](qa/shots/session/rejoined.png) — 1440×900. Reload restored the same seat and sorted rack during play.
- [qa/shots/session/resign.png](qa/shots/session/resign.png) — 1440×900. Mid-turn resignation leaves one winner.
- [qa/shots/session/score-click-320.png](qa/shots/session/score-click-320.png) — 320×568. Original QA-02 tap on Scores opens Cartofia navigation.
- [qa/shots/session/score-click-360.png](qa/shots/session/score-click-360.png) — 360×800. Original QA-02 tap on Scores opens Cartofia navigation.
- [qa/shots/session/score-click-390.png](qa/shots/session/score-click-390.png) — 390×844. Original QA-02 tap on Scores opens Cartofia navigation.
- [qa/shots/session/score-click-844.png](qa/shots/session/score-click-844.png) — 844×390. Original QA-02 tap on Scores opens Cartofia navigation.
- [qa/shots/session/timeout.png](qa/shots/session/timeout.png) — 1440×900. Timeout activates autopilot and exposes Reclaim seat.

### House rules

- [qa/shots/settings/custom.png](qa/shots/settings/custom.png) — 1440×900. The host’s edited house rules appear in the lobby.
- [qa/shots/settings/help.png](qa/shots/settings/help.png) — 1440×900. How to play reflects the custom minimum, bonus and penalty.

### Arcade integration

- [qa/shots/site/awards.png](qa/shots/site/awards.png) — 1440×900. The Rummy achievement group shows its art, accent and unlocks.
- [qa/shots/site/card.png](qa/shots/site/card.png) — 1440×900. The multiplayer card displays New · Beta and the Quick leader.
- [qa/shots/site/invite.png](qa/shots/site/invite.png) — 1440×900. The invite dialog identifies Spud Rummy and the room code.
- [qa/shots/site/recent.png](qa/shots/site/recent.png) — 1440×900. Jump back in lists the recently opened Rummy game.

### Six-seat Classic match

- [qa/shots/six/before.png](qa/shots/six/before.png) — 390×844. The six-seat wall is down to its final tile.
- [qa/shots/six/empty.png](qa/shots/six/empty.png) — 390×844. Second exhaustion reveals all six active racks.
- [qa/shots/six/reshuffle.png](qa/shots/six/reshuffle.png) — 390×844. The rebuilt wall has 21 tiles and one retained discard.
- [qa/shots/six/staged.png](qa/shots/six/staged.png) — 390×844. The retained discard is staged on the rack before Put back.
- [qa/shots/six/taken.png](qa/shots/six/taken.png) — 390×844. The retained discard completes a 45-point opening.
- [qa/shots/six/tofi.png](qa/shots/six/tofi.png) — 390×844. Tofi announces the rebuilt wall in chat.

### Surfaces and accessibility

- [qa/shots/themes/auto-reduced-1440.png](qa/shots/themes/auto-reduced-1440.png) — 1440×900. Automatic Christmas felt with reduced motion enabled.
- [qa/shots/themes/auto-reduced-390.png](qa/shots/themes/auto-reduced-390.png) — 390×844. Automatic Christmas felt with reduced motion enabled.
- [qa/shots/themes/auto-reduced-844.png](qa/shots/themes/auto-reduced-844.png) — 844×390. Automatic Christmas felt with reduced motion enabled.
- [qa/shots/themes/christmas-symbols-1440.png](qa/shots/themes/christmas-symbols-1440.png) — 1440×900. Symbol tiles on the christmas surface.
- [qa/shots/themes/christmas-symbols-390.png](qa/shots/themes/christmas-symbols-390.png) — 390×844. Symbol tiles on the christmas surface.
- [qa/shots/themes/christmas-symbols-844.png](qa/shots/themes/christmas-symbols-844.png) — 844×390. Symbol tiles on the christmas surface.
- [qa/shots/themes/green-felt-symbols-1440.png](qa/shots/themes/green-felt-symbols-1440.png) — 1440×900. Symbol tiles on the green felt surface.
- [qa/shots/themes/green-felt-symbols-390.png](qa/shots/themes/green-felt-symbols-390.png) — 390×844. Symbol tiles on the green felt surface.
- [qa/shots/themes/green-felt-symbols-844.png](qa/shots/themes/green-felt-symbols-844.png) — 844×390. Symbol tiles on the green felt surface.
- [qa/shots/themes/kitchen-table-symbols-1440.png](qa/shots/themes/kitchen-table-symbols-1440.png) — 1440×900. Symbol tiles on the kitchen table surface.
- [qa/shots/themes/kitchen-table-symbols-390.png](qa/shots/themes/kitchen-table-symbols-390.png) — 390×844. Symbol tiles on the kitchen table surface.
- [qa/shots/themes/kitchen-table-symbols-844.png](qa/shots/themes/kitchen-table-symbols-844.png) — 844×390. Symbol tiles on the kitchen table surface.
- [qa/shots/themes/midnight-symbols-1440.png](qa/shots/themes/midnight-symbols-1440.png) — 1440×900. Symbol tiles on the midnight surface.
- [qa/shots/themes/midnight-symbols-390.png](qa/shots/themes/midnight-symbols-390.png) — 390×844. Symbol tiles on the midnight surface.
- [qa/shots/themes/midnight-symbols-844.png](qa/shots/themes/midnight-symbols-844.png) — 844×390. Symbol tiles on the midnight surface.
- [qa/shots/themes/tablecloth-symbols-1440.png](qa/shots/themes/tablecloth-symbols-1440.png) — 1440×900. Symbol tiles on the tablecloth surface.
- [qa/shots/themes/tablecloth-symbols-390.png](qa/shots/themes/tablecloth-symbols-390.png) — 390×844. Symbol tiles on the tablecloth surface.
- [qa/shots/themes/tablecloth-symbols-844.png](qa/shots/themes/tablecloth-symbols-844.png) — 844×390. Symbol tiles on the tablecloth surface.

### Wall exhaustion

- [qa/shots/walls/refill-5.png](qa/shots/walls/refill-5.png) — 1440×900. Five seats rebuild the empty wall from 35 discards.
- [qa/shots/walls/tie-2-on.png](qa/shots/walls/tie-2-on.png) — 1440×900. 2 seats tie after wall exhaustion with reshuffling on.
- [qa/shots/walls/tie-3-on.png](qa/shots/walls/tie-3-on.png) — 1440×900. 3 seats tie after wall exhaustion with reshuffling on.
- [qa/shots/walls/tie-4-on.png](qa/shots/walls/tie-4-on.png) — 1440×900. 4 seats tie after wall exhaustion with reshuffling on.
- [qa/shots/walls/tie-5-off.png](qa/shots/walls/tie-5-off.png) — 1440×900. 5 seats tie after wall exhaustion with reshuffling off.
- [qa/shots/walls/tie-5-on.png](qa/shots/walls/tie-5-on.png) — 1440×900. 5 seats tie after wall exhaustion with reshuffling on.
- [qa/shots/walls/tie-6-off.png](qa/shots/walls/tie-6-off.png) — 1440×900. 6 seats tie after wall exhaustion with reshuffling off.

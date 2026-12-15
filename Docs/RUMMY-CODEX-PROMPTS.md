# Spud Rummy — Codex prompts

Copy one block per agent. Every prompt assumes both repos are checked out
on branch `feature/rummy`, side by side in one workspace folder named exactly
`cartofia-api` and `cartofia-arcade`, with this pack committed. "The API's
virtualenv" is `.venv` in `cartofia-api` (on Windows,
`.venv\Scripts\python`).

Run the waves in order. Don't start a wave until the orchestrator has passed
the gate before it (`Docs/RUMMY-BUILD-PLAN.md`, Gates).

---

## Orchestrator

```text
You are the orchestrator for building Spud Rummy (Romanian tile rummy, remi
etalat / Rummy 45 rules) with a team of agents (Codex jobs or subagents).

Read these first, fully: cartofia-arcade/Docs/RUMMY-BUILD-PLAN.md,
cartofia-arcade/Docs/RUMMY-DESIGN.md, cartofia-api/rummy/RULES.md,
cartofia-api/rummy/PROTOCOL.md, and both AGENTS.md files
(cartofia-api/rummy/AGENTS.md, cartofia-arcade/arcade/rummy/AGENTS.md).

Your job:
1. Check which branch the live site auto-pulls. Never push to it. Create
   feature/rummy in both repos from it if it doesn't exist.
   Before wave 1, run both full suites once and log every failure that
   already exists in Docs/RUMMY-HANDOFF.md as "baseline". A gate fails on
   any failure beyond that baseline.
2. Launch one wave at a time, one agent per lane, using the lane prompts in
   cartofia-arcade/Docs/RUMMY-CODEX-PROMPTS.md word for word.
3. When a wave reports done, run that wave's gate yourself exactly as the
   Gates table says. Don't trust the reports; rerun the commands.
4. Check every changed file against the ownership table with
   `git status --porcelain` in both repos. A file changed outside its lane is
   a gate failure even if the tests pass.
5. Read Docs/RUMMY-HANDOFF.md. Turn each open entry into a task for the
   owning lane, or reject it with a reason. Entries for "human" stop the gate
   until the human answers.
6. Gate green: commit both repos on feature/rummy as
   "Rummy: G<n> <one-line summary>", then launch the next wave. Gate red: send
   the failure output to the owning lane and rerun the gate when it reports.
   At most two fix rounds per lane per gate; then stop and report to the human.
7. At G3, stop and show the human SIM-REPORT.md: the close rate per table
   size, the 5–6 player recommendation and any proposed default changes.
   Only after a yes, update RULES.md §12 and the engine PRESETS to match.
8. After G4, stop. Report commits, test counts, open HANDOFF items and the
   QA-REPORT.md summary. Do not merge to the live branch.
```

---

## Wave 1

### R-RULES

```text
Lane R-RULES in cartofia-api. Read rummy/AGENTS.md first and follow it.

Build rummy/formations.py: pure Spud Rummy rule functions for tiles, exactly
as RULES.md §1–§3 and §6 define them, with the interface in
../cartofia-arcade/Docs/RUMMY-BUILD-PLAN.md ("rummy/formations.py"). Also
create an empty rummy/__init__.py.

Write tests/test_rummy_formations.py that loads rummy/fixtures/formations.json,
values.json, rack_values.json, openings.json, adds.json and swaps.json and
runs every case as its own parametrised test (the case "id" is the test id).
"expect" is the exact return value; {"ok": false, "error": code} means
RulesError with that code. Add tests for anything RULES.md says that the
fixtures don't cover. Never change a fixture.

The hard parts: §2.4 (list every legal run layout with jokers and high or
low 1s, filter by the jokers map, drop 1-high twins, then decide), the
twice-as-many-numbered-tiles rule for jokers, the 1's three values, and the
order of checks in §6.1. Don't special-case fixtures.

Own only: rummy/__init__.py, rummy/formations.py, tests/test_rummy_formations.py.
Done: python -m pytest tests/ -q (API virtualenv) fully green. Report the test count.
```

### R-VALJS

```text
Lane R-VALJS in cartofia-arcade. Read arcade/rummy/AGENTS.md first and follow it.

Build arcade/rummy/validate.js: the browser's copy of Spud Rummy's tile rules,
used only to light up buttons, fill the opening meter and build the joker
chooser. It must behave exactly like the server: implement
../cartofia-api/rummy/RULES.md §1–§3 and §6 with the interface in
Docs/RUMMY-BUILD-PLAN.md ("arcade/rummy/validate.js"). Global RummyRules in the
browser, module.exports under Node, no dependencies.

addOptions(formation, tile) returns every legal {as, end} for a tile on a
formation, so the UI can ask "Joker is red 4 / red 8".

Write arcade/rummy/dev/check-validate.cjs (plain Node) that runs every case in
arcade/rummy/dev/fixtures/formations.json, values.json, rack_values.json,
openings.json, adds.json and swaps.json and prints pass/fail counts. It must
also compare every file in that folder byte for byte with
../cartofia-api/rummy/fixtures/, and fail if that folder is missing or any
file differs.

Own only: arcade/rummy/validate.js, arcade/rummy/dev/check-validate.cjs.
Done: node arcade/rummy/dev/check-validate.cjs passes every case. Report the count.
```

### R-UI

```text
Lane R-UI in cartofia-arcade. Read arcade/rummy/AGENTS.md first and follow it.

Build the Spud Rummy table with no networking, driven by fake states. The
look is arcade/rummy/dev/design/table-desktop.png, table-phone-landscape.png
and table-phone-portrait.png (modelled on the Rummy 45 app's layout; the
static table-mockup.html shows how the art is put together). The behaviour is
Docs/RUMMY-DESIGN.md: "The table", "The rack is the game", "How a turn feels",
"Telling players what happened", "First game" and "Pacing". View and event
shapes are ../cartofia-api/rummy/PROTOCOL.md §4 and §6.2.

Build:
- index.html in Cartopoly's page-shell style (site header, invite and
  notification includes; fonts copied from arcade/cartopoly/fonts into
  arcade/rummy/fonts), with the script order in Docs/RUMMY-BUILD-PLAN.md
  ("Browser modules") and <div id="scene">.
- tiles.js: tile <img> from art/manifest.json, both schemes, face-down backs.
- rack.js: the full-width rack, 2 shelves x 15 slots in landscape and
  3 x 9 in portrait (one art/rack-shelf.svg per shelf; tiles stand on the
  ledge per the manifest), drag between slots, tap-two-to-swap, the sort tab
  (number, then colour), groups = adjacent tiles between gaps, the gold
  points bar under valid groups, sessionStorage per hand.
- game-view.js exposing RummyView.render(view, events) -> Promise and
  RummyView.onIntent(fn): the corner boxes (portrait: top bar), the green
  felt with its watermark, the player panels (avatar circle, name, live
  hand_points, total, tile count, ATU ribbon, active glow and timer bar) with
  each player's formations under their panel and "by" dots, the discard row
  with the dead first tile and the "Take" top, the status row (wall with
  the atu indicator, turn text with help line, one primary button plus Put
  back / Cancel), drag and drop for draw, take, open staging on the felt, lay,
  add, swap and discard with only legal drop targets glowing, the joker
  chooser, Close / End turn wording, the chat and sort edge tabs, the hand
  summary sheet, the REMI!/ATU!/DOUBLE! banners, the podium, coach marks,
  How to play, and settings for felt, tile scheme and sound.
- anim.js: every animation in the Pacing table; reduced-motion fades.
- themes.js and theme-dates.js copied from Cartopoly's date-window logic so
  the Christmas table switches on in season unless the player chose one.
- asset-url.js and dev/stamp-build.cjs copied from Cartopoly and renamed
  (rummyAssetUrl, RUMMY_BUILD).
- dev/scenarios.js with fake views: the first player's first discard, my
  turn to draw, my turn with groups staged on the felt for an opening, a
  taken discard waiting to be used, the joker chooser, a swap in progress,
  an opponent's turn, the atu announcement, a double hand, the hand summary,
  a close, match end, and 2- and 6-seat tables. dev/render-demo.html flips through them.
  dev/check-layout.cjs (copy Cartopoly's dev/browser.cjs approach)
  screenshots each scenario at 1440x900, 844x390 and 390x844 into
  arcade/rummy/dev/shots/layout/ and fails on console errors or
  overlapping hit areas.

Call RummyRules (R-VALJS builds it) for every legality hint. If it isn't
there yet, leave the buttons disabled rather than writing your own rules.

Own only the R-UI files listed in Docs/RUMMY-BUILD-PLAN.md.
Done: node arcade/rummy/dev/check-layout.cjs passes and the shots exist.
```

---

## Wave 2

### R-ENGINE

```text
Lane R-ENGINE in cartofia-api. Read rummy/AGENTS.md first and follow it.

Build rummy/engine.py: the deterministic Spud Rummy engine with the RummyGame
interface in ../cartofia-arcade/Docs/RUMMY-BUILD-PLAN.md ("rummy/engine.py").
It implements every rule in RULES.md §4–§13 and the intents, views and
events in PROTOCOL.md §3, §4 and §6.2. Use rummy.formations for every
formation, opening, add and swap check. Copy cartopoly/engine.py's structure
(settings resolution, IllegalAction, seeded RNG, no clock). Don't import it.

Key points: the atu indicator goes to the bottom of the wall face up;
take-and-use and swap-and-use are single all-or-nothing intents; every table
tile carries "by"; the closing tile goes face down; scoring follows §9
exactly, including both doublings.

Tests:
- tests/test_rummy_engine.py: every case in rummy/fixtures/deal.json,
  atu.json, hand_scores.json, live_points.json (players[].hand_points in the
  view), match_end.json and turn_rules.json, plus every
  rule in RULES §4–§11 (first discard dead, the first round, first player
  rotation, take rules, opening limits, must_keep_tile, cannot_close_yet,
  end_turn only when allowed, joker-close and double-hand scoring, wall
  empty, resign at every phase, last player standing, stale seq), and seed
  replay: same seed and intents give identical events.
- tests/test_rummy_views.py: the G2 hidden-information test. 500 seeded
  matches per table size 2–6 driven by a random legal player; after every
  step, for every seat and a spectator (None), serialise view_for and
  project to JSON and assert no tile ID that RULES §13 hides from that
  recipient. Also assert a drawn tile appears only in the drawer's
  projection, and the atu holder stays hidden until announced.

Own only: rummy/engine.py, tests/test_rummy_engine.py, tests/test_rummy_views.py.
Done: python -m pytest tests/ -q (API virtualenv) fully green. Report test counts and runtime.
```

### R-BOT

```text
Lane R-BOT in cartofia-api. Read rummy/AGENTS.md first and follow it.

Build rummy/bot.py with choose(view, rng) -> intent, where view is exactly
RummyGame.view_for(seat) (PROTOCOL.md §4). The bot sees only what a human in
that seat would see. "Normal" strategy:
- Before opening: search (exhaustively over formation partitions of the
  rack, at most 16 tiles) for the highest-value legal opening. Open as soon
  as one reaches the minimum and keeps at least one tile.
- Take the top discard only when it completes the opening, a new formation,
  or an add; otherwise draw from the wall.
- After opening: lay every formation, add every tile that fits, swap jokers
  when the real tile is on the rack and the joker can be used at once.
- Discard the highest-value tile that isn't part of a formation or a near-
  formation (a pair or a one-gap run), avoiding tiles the next player could
  use (they took that colour or number before, or a formation on the table
  takes it). Never discard a joker unless it closes.
- Close whenever closing is legal. On an opening turn with one tile left,
  end_turn. Always send continue in hand_over.
Use rng only for ties.

Then build rummy/sim.py (copy cartopoly/sim.py's shape): headless bot-only
matches, 10,000 hands per table size 2–6 per preset, reporting: share of
hands ending in a close vs wall_empty, share of players who never open, win
rate by seat, average turns, estimated minutes (9 s per turn plus 25 s per
hand), and how much each house-rule setting changes those numbers. Write
rummy/SIM-REPORT.md with a clear recommendation on keeping 5–6 players. Do
not change RULES.md or the engine; the human decides.

tests/test_rummy_bot.py: hand-made views first (opens when it can, keeps a
tile, takes only with a use, adds, swaps, closes, continues), then 2,000
seeded games per table size with zero illegal intents and every hand ending,
and a test that it works on json.loads(json.dumps(view)).

R-ENGINE builds the engine at the same time. Start with hand-made views and
switch to real games once it reports green.

Own only: rummy/bot.py, rummy/sim.py, rummy/SIM-REPORT.md, tests/test_rummy_bot.py.
Done: python -m pytest tests/ -q (API virtualenv) fully green and SIM-REPORT.md written.
```

---

## Wave 3

### R-SERVER

```text
Lane R-SERVER in cartofia-api. Read rummy/AGENTS.md first and follow it.

Build rummy/server.py and rummy/social.py: the Spud Rummy WebSocket server at
/ws/rooms/rummy, exactly as PROTOCOL.md describes. Copy cartopoly/server.py's
room machinery (Connection, Seat, Room, Manager, ticker, hello/resume,
lobby, rematch, rate limits, autopilot, invite_room_status) and
cartopoly/social.py, then change only what PROTOCOL.md changes: avatars for
pawns, the rummy presets and settings, the intents, the hand_over pause
(continue, 15 s deadline), per-recipient projection of every match message
through RummyGame.view_for and project, Tofi's chat lines, and bot pacing
(PROTOCOL §7, including waiting out the previous batch's animation time like
Cartopoly's _animation_seconds). Never import from cartopoly/.

At match end, call rummy.store.record_match (R-STORE builds it now; code
against the build plan's contract) and send each account its
achievements_unlocked.

In api_server.py add only the Rummy branch in room_websocket, the rummy_bp
registration and the ticker start, each copying the Ludo/Cartopoly pattern
(the ticker inside its own try/except so a broken Rummy can't take the API
down).

tests/test_rummy_server.py over real WebSockets, like
tests/test_cartopoly_server.py: lobby create/join/seat/avatar/bots/ready/
start, every intent including take-and-use and swap, stale_action, wrong
seat and phase, rejoin with the seat token, autopilot on timeout and on
disconnect, reclaim, hand_over continue and deadline, resign, rematch,
chat/emote/throw limits, and per connection: no frame ever holds a tile ID
that connection may not know.

Own only: rummy/server.py, rummy/social.py, tests/test_rummy_server.py, and
the Rummy lines in api_server.py.
Done: python -m pytest tests/ -q (API virtualenv) fully green.
```

### R-STORE

```text
Lane R-STORE in cartofia-api. Read rummy/AGENTS.md first and follow it.

Build rummy/store.py and rummy/achievements.py by copying cartopoly/store.py
and cartopoly/achievements.py and changing them to Spud Rummy:
- Tables rummy_matches, rummy_player_stats (per preset: games_played, wins,
  best_hand, closes) and rummy_achievement_totals (cross-game counters such
  as human_wins). record_match is idempotent on match_id (ON CONFLICT DO
  NOTHING) and returns new unlocks per account, per the build plan's contract.
- GET /api/rummy/leaderboard?preset=quick|classic|custom&sort=wins|best_hand|closes&limit=
  in rummy_bp.
- The 24 achievements in ../cartofia-arcade/Docs/RUMMY-DESIGN.md
  ("Achievements") with those IDs, names, descriptions and rarities and the
  potato icon, registered into profile_routes.ACHIEVEMENT_CATALOG. Progress
  achievements count in bot games; the win-based ones listed there need at
  least one other human or guest, as in Cartopoly.
- MatchProgress observes engine events and computes per-seat feats: opened,
  opening total, opened with a set of 1s, tiles added to others' formations,
  joker formations, joker swaps, discards taken, longest run laid in one
  formation, closes, joker closes, a joker close in a double hand, atu held
  and opened, best hand score, rack points at hand end, hands without
  opening, best score in every hand, and the biggest deficit later won from.

In profile_routes.py change only two things: add "rummy": "Spud Rummy" to
GAME_DISPLAY_NAMES, and add "rummy_" to the tuple that refuses client-side
unlocks. Without the second, any player can POST themselves every Rummy
achievement.

Tests: tests/test_rummy_store.py (idempotency, stats, leaderboards, guests not
recorded) and tests/test_rummy_achievements.py (every achievement unlocks
from a crafted event log, win-based ones don't unlock in bot-only games, and
POST /api/profile/me/achievements/rummy_first_game returns 403).

Own only: rummy/store.py, rummy/achievements.py, tests/test_rummy_store.py,
tests/test_rummy_achievements.py, and those two lines in profile_routes.py.
Done: python -m pytest tests/ -q (API virtualenv) fully green.
```

### R-NET

```text
Lane R-NET in cartofia-arcade. Read arcade/rummy/AGENTS.md first and follow it.

Connect the Spud Rummy page to the server. Copy Cartopoly's client.js,
rooms-view.js, social.js and sfx.js patterns into arcade/rummy/ and change
them to ../cartofia-api/rummy/PROTOCOL.md:
- client.js: socket to /ws/rooms/rummy, hello with resume tokens, sync, seq
  tracking, rebuild-and-retry on stale_action, the reconnect banner,
  ?join=CODE invites. Feed every match_start/events message to
  RummyView.render(view, events) and wait for its promise before the next
  batch. Wire RummyView.onIntent to action messages.
- rooms-view.js: the lobby in #scene: presets (Quick, Classic, Custom
  editable; Party greyed "Coming soon"), every setting in RULES.md §12 with
  short plain-English labels (the house-rules table in Docs/RUMMY-DESIGN.md),
  six seats, Spud crew avatars from arcade/rummy/art/avatars, add/remove bots,
  ready, start with the start_blocker message, room code and invite,
  rematch, and a "Practice vs 1 bot" shortcut.
- social.js: mount the shared /assets/social chat module (see
  /assets/social/README.md) with avatars in place of pawns.
- sfx.js: Cartopoly's synthesiser with keys rummy-muted and rummy-volume and
  the cue list in Docs/RUMMY-DESIGN.md ("Sound"), including the melamine clack.
- dev/serve.py: copy arcade/cartopoly/dev/serve.py with GAME_URL /arcade/rummy/.
- dev/check-live.cjs: two browser contexts plus two bots play a whole Quick
  match to the podium on dev/serve.py; fail on any console error.
- dev/check-hidden.cjs: record every WebSocket frame both browsers receive
  and fail if any frame holds a tile ID that browser may not know
  (RULES.md §13).

Build the lobby and connection code first. Run the live checks once R-SERVER
reports its tests green.

Own only: arcade/rummy/{client,rooms-view,social,sfx}.js,
arcade/rummy/dev/{serve.py,check-live.cjs,check-hidden.cjs} and
arcade/rummy/dev/shots/live/.
Done: both live checks pass.
```

---

## Wave 4

### R-SITE

```text
Lane R-SITE in both repos. Read both AGENTS.md files first and follow them.

Hook Spud Rummy into the rest of Cartofia following Docs/RUMMY-DESIGN.md
("Site integration checklist"), copying how Cartopoly is hooked in at each spot:
- arcade/index.html: a Rummy card, data-mode="multiplayer" data-slug="rummy",
  art /assets/games/rummy.svg, a "New · Beta" tag, link /arcade/rummy/.
- arcade/arcade-v2.js: "Quick leaders" from /api/rummy/leaderboard and the
  recently-opened tracking, as for Cartopoly.
- sw.js: add rummy to inviteLinkPattern.
- assets/invite.js: rummy: 'Spud Rummy'.
- achievements/index.html: a colour for rummy (#c8262d) and the art lookup (.svg).
- cartofia-api/game_invites.py: GAME_NAMES["rummy"] and a room_status branch
  using rummy.server.manager.invite_room_status.
Bump the ?v= cache stamp on every shared file you change, on every page that
loads it.

Change only the Rummy parts of those files.
Done: the API suite is green, the arcade page shows the card with its
leaders, an invite link opens the right lobby, and the achievements page
lists the 24 Rummy achievements.
```

### R-QA

```text
Lane R-QA in both repos. Read both AGENTS.md files first. You change no game
code: you find problems and write them down.

On dev/serve.py, play Spud Rummy as a tester would and check it against
../cartofia-api/rummy/RULES.md, PROTOCOL.md and Docs/RUMMY-DESIGN.md:
- Every rule in RULES.md, one by one, in a real browser, under every house-
  rule setting in §12.
- Every G4 check in Docs/RUMMY-BUILD-PLAN.md, rerun yourself.
- Desktop, phone portrait and landscape, reduced motion, the Christmas window
  (fake the date), the symbols tile scheme, every table surface.
- Disconnect and rejoin mid-turn, timeout to autopilot and reclaim, resign
  mid-turn, the take tray and swap flow cancelled half-way, 2-, 4- and
  6-seat tables.
- First game: coach marks, How to play, Practice vs 1 bot.
Put scripts in arcade/rummy/dev/qa/ and screenshots in
arcade/rummy/dev/qa/shots/. Write arcade/rummy/dev/QA-REPORT.md: what you
tested, what passed, and every bug with steps, expected vs actual, and the
owning lane. Copy each bug into Docs/RUMMY-HANDOFF.md.

Own only: arcade/rummy/dev/qa/** and arcade/rummy/dev/QA-REPORT.md.
```

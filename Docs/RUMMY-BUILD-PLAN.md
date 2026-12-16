# Spud Rummy — build plan for a Codex swarm

Ten Codex agents in four waves, three or four at a time. Every agent owns its
own files, codes against frozen contracts, and stops at a gate the
orchestrator checks before the next wave starts.

**Why not ten at once?** Cartopoly was built mostly by Codex and shipped with
far more bugs than Ludo, and most of those bugs lived where two pieces met. A
swarm multiplies the meeting points. So the work is cut along contracts that
are already written and tested (`RULES.md`, `PROTOCOL.md`, 168 fixtures), and
an agent only starts once everything it depends on has passed a gate.

## Ground rules for every agent

Also in both `AGENTS.md` files. Not optional.

1. **Read first:** `cartofia-api/rummy/RULES.md`, `cartofia-api/rummy/PROTOCOL.md`,
   `cartofia-arcade/Docs/RUMMY-DESIGN.md`, this file, and the `AGENTS.md` in
   your folder. RULES.md wins every disagreement.
2. **Edit only the files your lane owns.** If you need a change in someone
   else's file, append it to `cartofia-arcade/Docs/RUMMY-HANDOFF.md` and code
   against the contract meanwhile.
3. **Never edit a fixture.** If one looks wrong, stop, write why in
   RUMMY-HANDOFF.md, and report. A human decides.
4. **Never import from `cartopoly/` or `ludo/`.** Copy what you need. You may
   import `social_common.py`, `throwables.py`, `profile_routes.py` helpers
   and `auth_routes.py`.
5. **Only `view_for` and `project` turn game state into anything a browser
   or a bot sees.**
6. **No new pip or npm dependencies, no build tools, no CDNs.**
7. **Never `git commit`, `push` or switch branches.** The orchestrator commits.
8. **Before reporting done:** in `cartofia-api`, `python -m pytest tests/ -q` with the API's virtualenv
   (the whole suite, so Ludo, Cartopoly and Blackjack stay green) and every
   `node arcade/rummy/dev/check-*.cjs` your lane owns.
9. **Usage budget:** one screenshot pass, fix, done. No polish loops.

## Branches and the live site

- Work on `feature/rummy` in **both** repos, branched from the live branch.
- Production auto-pulls its branch (Batch 2 named `feature/ludo`; check which
  branch it pulls before starting). **Nobody pushes to it.**
- Agents share one working copy per repo; disjoint ownership keeps that safe.
  If agents run in separate checkouts, use one git worktree per lane and
  merge at each gate.
- Repos sit side by side in one workspace folder, named exactly `cartofia-api`
  and `cartofia-arcade`. Lanes reach the API from the arcade as `../cartofia-api`.

## Lanes and ownership

| Wave | Lane | Repo | Owns (and nothing else) |
|---|---|---|---|
| 1 | **R-RULES** | api | `rummy/__init__.py`, `rummy/formations.py`, `tests/test_rummy_formations.py` |
| 1 | **R-VALJS** | arcade | `arcade/rummy/validate.js`, `arcade/rummy/dev/check-validate.cjs` |
| 1 | **R-UI** | arcade | `arcade/rummy/index.html`, `arcade/rummy/*.css`, `arcade/rummy/{asset-url,tiles,rack,game-view,anim,themes,theme-dates}.js`, `arcade/rummy/fonts/**`, `arcade/rummy/dev/{render-demo.html,scenarios.js,check-layout.cjs,stamp-build.cjs,browser.cjs}`, `arcade/rummy/dev/shots/layout/**` |
| 2 | **R-ENGINE** | api | `rummy/engine.py`, `tests/test_rummy_engine.py`, `tests/test_rummy_views.py` |
| 2 | **R-BOT** | api | `rummy/bot.py`, `rummy/sim.py`, `rummy/SIM-REPORT.md`, `tests/test_rummy_bot.py` |
| 3 | **R-SERVER** | api | `rummy/server.py`, `rummy/social.py`, `tests/test_rummy_server.py`; in `api_server.py` only the Rummy dispatch, blueprint and ticker lines |
| 3 | **R-STORE** | api | `rummy/store.py`, `rummy/achievements.py`, `tests/test_rummy_store.py`, `tests/test_rummy_achievements.py`; in `profile_routes.py` only `GAME_DISPLAY_NAMES["rummy"]` and the `"rummy_"` prefix |
| 3 | **R-NET** | arcade | `arcade/rummy/{client,rooms-view,social,sfx}.js`, `arcade/rummy/dev/{serve.py,check-live.cjs,check-hidden.cjs}`, `arcade/rummy/dev/shots/live/**` |
| 4 | **R-SITE** | both | arcade: the Rummy card in `arcade/index.html`, Rummy branches in `arcade/arcade-v2.js`, the pattern in `sw.js`, one entry in `assets/invite.js`, two lookups in `achievements/index.html`; api: the Rummy entries in `game_invites.py` |
| 4 | **R-QA** | both | `arcade/rummy/dev/qa/**`, `arcade/rummy/dev/QA-REPORT.md`. Read-only everywhere else; bugs go in RUMMY-HANDOFF.md |

Read-only for every lane: `rummy/RULES.md`, `rummy/PROTOCOL.md`,
`rummy/fixtures/**`, `arcade/rummy/dev/fixtures/**` (a byte-identical copy),
`arcade/rummy/art/**`, `assets/games/rummy.svg`, `arcade/rummy/dev/design/**`,
`arcade/rummy/dev/art-src/**`, `Docs/RUMMY-*.md` except RUMMY-HANDOFF.md.

## Contracts between lanes

Every lane codes against these. Changing one is a HANDOFF item, never a quiet edit.

### `rummy/formations.py` (R-RULES)

```python
class RulesError(Exception):   # .code: bad_request, bad_formation, bad_add, joker_ambiguous,
                               #        swap_invalid, opening_too_low, opening_needs_run
def validate_formation(tiles: list[str], jokers: dict | None) -> dict          # {"kind", "tiles": [{"tile", "as"}]}
def formation_layouts(tiles: list[str]) -> list[dict]                          # RULES §2.4 steps 1 and 3, for choosers and the bot
def formation_value(formation: dict, phase: str) -> int                        # phase "opening" or "end"
def rack_value(tile: str) -> int
def validate_opening(formations: list[dict], settings: dict) -> dict           # {"total", "formations"}
def validate_add(formation: dict, tile: str, jokers: dict | None) -> dict      # the formation after
def validate_swap(formation: dict, tile: str) -> tuple[dict, str]              # (formation after, freed joker id)
```

Pure functions: no engine, no RNG, no I/O. The fixture `expect` objects are
the exact return values (`validate_swap` returns a pair; its fixture writes it
as `{kind, tiles, freed}`), with `{"ok": false, "error": code}` meaning
`RulesError(code)`. Functions ignore `id`, `owner` and `by` on input and keep
them unchanged on output.

### `arcade/rummy/validate.js` (R-VALJS)

A global `RummyRules` in the browser and `module.exports` under Node, with
the same seven functions in camelCase (`validateFormation`, `formationLayouts`,
`formationValue`, `rackValue`, `validateOpening`, `validateAdd`,
`validateSwap`) plus `addOptions(formation, tile)` returning each legal
`{as, end}` for the joker chooser. Returns `{ok: true, ...}` or
`{ok: false, error}`, exactly the fixture shapes. It only lights up buttons,
the opening meter and choosers. The server decides.

### `rummy/engine.py` (R-ENGINE)

```python
class IllegalAction(Exception):  # .code, .message (PROTOCOL §8)
PRESETS: dict                     # RULES §12.1
def resolve_settings(preset: str, overrides: dict | None, players: int) -> dict
class RummyGame:
    def __init__(self, players: int, settings: dict, seed: int): ...
    seq: int                       # +1 per successful apply and per next_hand
    phase: str                     # first_discard | draw | play | hand_over | finished
    def apply(self, seat: int, action: dict) -> list[dict]   # every PROTOCOL §3 intent, incl. continue and resign
    def next_hand(self) -> list[dict]                        # the server calls this at the hand_over deadline
    def legal_actions(self, seat: int) -> list[dict]
    def view_for(self, seat: int | None) -> dict             # {"state", "you"}, PROTOCOL §4
    def project(self, events: list[dict], seat: int | None) -> list[dict]   # PROTOCOL §6.2 redaction
    winners: list[int]; end_reason: str | None
```

Clockless like Cartopoly's engine: the server owns time. Wraps `RulesError`
into `IllegalAction` with the same code. A seed replays a match exactly. In
`hand_over` the server applies `continue` itself for bots, autopilot and
disconnected seats; the `continue` that completes the set deals the next hand.

### `rummy/bot.py` (R-BOT)

```python
def choose(view: dict, rng: random.Random) -> dict   # one intent; view is exactly view_for(seat)
```

The bot sees only what a human in that seat would see, and must work on
`json.loads(json.dumps(view))`.

### `rummy/store.py`, `rummy/achievements.py` (R-STORE)

```python
rummy_bp: flask.Blueprint                     # GET /api/rummy/leaderboard?preset=&sort=wins|best_hand|closes&limit=
def record_match(match: dict) -> dict[str, list[dict]]   # user_id -> new unlocks [{"id","name"}]; idempotent on match_id
class MatchProgress:                          # observe(game, event) for every internal event; feats(game) -> list by seat
```

`match` is `{match_id, preset, settings, started_at, ended_at, end_reason,
hands_played, seats: [{seat, name, kind, user_id, won, total, feats}]}`, the
same shape and SQL patterns as `cartopoly/store.py`.

### Browser modules (R-UI and R-NET)

- `RummyView.render(view, events) -> Promise` draws the table from a PROTOCOL
  §4 view and animates a §6.2 batch; the promise resolves when the
  animations finish. R-UI builds it against `dev/scenarios.js`; R-NET feeds
  it live messages.
- `RummyView.onIntent(fn)`: the table calls `fn(intent)` with a complete
  PROTOCOL §3 intent. R-NET wraps it as `{type: "action", seq, action}`.
- `rack.js` owns the slot layout (2 shelves × 15 slots in landscape, 3 × 9 in
  portrait; the same tiles reflow when the phone turns), grouping (adjacent
  tiles between gaps form a group), the gold group-value bars, drag and drop,
  and `sessionStorage` under `rummy:<match_id>:<hand>`.
- `index.html` belongs to R-UI, which writes every script tag from day one,
  in this order, so R-NET never edits it: `asset-url.js`, `themes.js`,
  `theme-dates.js`, `validate.js`, `tiles.js`, `anim.js`, `rack.js`,
  `game-view.js`, then the shared `/assets/throwables.js`,
  `/assets/social/emotes.js`, `/assets/social/chat.js`, then `social.js`,
  `sfx.js`, `rooms-view.js`, `client.js`. Until R-NET's files exist they 404,
  which is fine on the dev server. R-UI provides `<div id="scene">`; R-NET's
  lobby renders into it and hands over to `RummyView` when a match starts.

## Gates

The orchestrator runs each gate, commits on `feature/rummy` if green, and only
then starts the next wave. A red gate goes back to the lane that owns the failure.

| Gate | After | Must be true |
|---|---|---|
| **G1** | Wave 1 | `test_rummy_formations.py` passes every case in `formations.json`, `values.json`, `rack_values.json`, `openings.json`, `adds.json` and `swaps.json`. `check-validate.cjs` passes the same cases from the arcade copy, and fails if the API copy is missing or the two copies differ. `render-demo.html` shows the scenarios in `scenarios.js` at 1440×900, 844×390 and 390×844, and they look like `dev/design/table-desktop.png`, `table-phone-landscape.png` and `table-phone-portrait.png`. Full API suite green. |
| **G2** | Wave 2 | The engine passes `deal.json`, `atu.json`, `hand_scores.json`, `live_points.json`, `match_end.json` and `turn_rules.json`. **Hidden-info test:** 500 seeded matches per table size 2–6 with random legal play; for every seat and a spectator, no `view_for` or `project` output holds a tile ID that RULES §13 hides from them. Bot: 2,000 seeded games per table size, zero illegal intents, every hand ends. Full suite green. |
| **G3** | Wave 3 | `SIM-REPORT.md`: 10,000 hands per table size 2–6 and per preset: share of hands that end in a close (target: at least 70% at 2–4 players), seat fairness within 3 points of a fair share, average turns and minutes (9 s per turn, 25 s per hand), and a **recommendation on keeping 5–6 players**. **A human approves** the table-size decision and any default changes before RULES.md changes. Server tests over real WebSockets: lobby, every intent, `stale_action`, rejoin, autopilot on timeout and disconnect, reclaim, `hand_over` continue and deadline, resign, rematch, rate limits, and per-connection hidden info. Store: idempotent `record_match`, leaderboards, all 24 achievements, and POST of a `rummy_` achievement returns 403. **Social:** server tests send `chat`, `emote` and `throw` from a seated player and from a spectator, and check delivery to every connection, the rate limits, chat history on rejoin, and that names and messages are passed on as plain text. Full suite green. |
| **G4** | Wave 4 | `check-live.cjs`: two browser contexts and two bots play a whole Quick match on `dev/serve.py` to the podium, with no console errors. `check-hidden.cjs` records every WebSocket frame in both browsers and finds no foreign tile IDs. **Social:** `check-live.cjs` also sends one chat message, one emote and one throwable from each browser to the other; each one arrives and shows up: the chat line as text (a `<b>` in it shows as `<b>`), the emote on the sender's player panel, and the throwable flying to the target's avatar circle, with screenshots of each at 1440×900 and 390×844. Screenshots at the three sizes, reduced motion, the Christmas window. Invite link, arcade card, achievements page and service-worker pattern work. `QA-REPORT.md` lists anything open. |

After G4: an **independent review** (Claude, which hasn't watched the work being
made) reads the diff against RULES.md and PROTOCOL.md. Then a human playtest,
then the human merges to the live branch with the "New · Beta" tag.

## Orchestrator checklist

1. Create `feature/rummy` in both repos from the live branch. Copy this pack
   in and commit it as the first commit. Run both full suites once and log
   any failure that already exists in RUMMY-HANDOFF.md as `baseline`. From
   then on, "full suite green" at a gate means no failure beyond that
   baseline.
2. Wave 1: R-RULES, R-VALJS, R-UI. Run G1. Commit.
3. Wave 2: R-ENGINE, R-BOT. R-BOT starts with hand-made views and switches
   to real games when the engine lands. Run G2. Commit.
4. Wave 3: R-SERVER, R-STORE, R-NET. R-NET builds the lobby and connection
   code from PROTOCOL first and runs live once R-SERVER is green. Run G3,
   including the human's answer on table size and defaults. Commit.
5. Wave 4: R-SITE, R-QA. Run G4. Commit. Hand over for review and playtest.

Read RUMMY-HANDOFF.md at every gate. Each entry is done, rejected with a
reason, or turned into a task for the owning lane.

## Risks and how the plan covers them

| Risk | Cover |
|---|---|
| Browser and server disagree on what's a legal formation | One set of fixtures in both languages, plus a check that the copies match |
| A rack or the wall order leaks to a browser | One projection function, plus the G2 and G4 leak tests |
| Half-finished take or swap leaves a player stuck | Take-and-use and swap-and-use are single all-or-nothing intents |
| Bots cheat by reading engine state | `choose(view)` gets only the view; G2 runs it on JSON round-tripped views |
| 5–6 players run the wall dry before anyone closes | The simulation measures it at G3, and the human decides |
| Players confused, like Cartopoly's first playtest | Mockups as the target, the rack-grouping UX, coach marks, glowing legal moves, slow animations |
| Self-awarded achievements | `rummy_` prefix in `profile_routes.py`, tested at G3 |
| Breaking Cartopoly or Ludo | No imports from them, full suite at every gate |

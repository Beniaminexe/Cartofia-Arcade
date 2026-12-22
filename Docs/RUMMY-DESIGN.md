# Spud Rummy — design (Rummy 45 / Remi Etalat)

Cartofia's tile rummy for the arcade: Romanian *remi etalat*, the game the
Rummy 45 app plays, laid out like that app and drawn like the family set.
**Design and assets only. No game code yet: Codex builds it from this
pack.** Decisions are logged at the end.

| Document | What it holds |
|---|---|
| `cartofia-api/rummy/RULES.md` | Exact rules. Wins every disagreement. |
| `cartofia-api/rummy/PROTOCOL.md` | WebSocket messages, views, events, error codes |
| `cartofia-api/rummy/fixtures/*.json` | 168 checked test vectors (formations, values, openings, adds, swaps, hand scores, live points, deal, atu, match end, turn rules) |
| `Docs/RUMMY-BUILD-PLAN.md` | Phases, Codex lanes, file ownership, gates |
| `Docs/RUMMY-CODEX-PROMPTS.md` | One copy-paste prompt per Codex agent |
| `arcade/rummy/art/` | Tiles (two schemes), tile back, rack shelf, table surfaces, felt watermark, icons, banners, avatars, manifest |
| `arcade/rummy/dev/design/` | Table mockups at three sizes, modelled on the Rummy 45 app's layout: the visual target |

## Pitch

The Romanian family game, online. Two to four players, each with a wooden
rack of cream tiles. Draw from the wall, build runs and sets on your rack,
then **open** by laying at least 45 points on the table. After that, add to
anyone's formations, swap out jokers, and race to **close** by discarding
your last tile. Tofi is the joker. The atu tile gives +50, and a 1 or a joker as the
atu doubles the whole hand.

**Name.** "Spud Rummy" is the working title; the slug `rummy` never changes.
"Rummy 45" is the app's name, so don't use it. *Remi* is the game's own
generic name, so "Spud Remi" is free to use if you want the Romanian feel.

## Pillars

1. **It looks and plays like Rummy 45.** The app's layout, which Stefan and
   his family know: players across the top of a green felt with their
   formations under them, the discard row, the wall with its atu, and a big
   walnut rack of white tiles at the bottom. Cartofia's own art throughout.
2. **Your family's rules.** Remi has no single rulebook. Every rule families
   argue about is a lobby setting, with the Rummy 45 app's behaviour as the default.
3. **The server runs everything and hides what it must.** Anything the
   browser decides, the player can change. Anything the server sends, the
   player can read. No other rack, no wall order, no seed ever leaves early.
4. **Same family as Ludo and Cartopoly.** Shared chat, emotes and throwables,
   Spud crew avatars, seasonal themes, invites, achievements with potato puns.

## Rules in one screen

The full rules are in `RULES.md`. This is what "How to play" shows:

- 106 tiles: 1–13 in red, yellow, blue and black, two of each, plus 2 jokers.
- The first player gets 15 tiles and starts by discarding one. Everyone else gets 14.
- **Your turn:** draw from the wall *or* take the last discard, if you use it
  right away → play → discard one tile.
- **Formations:** a **run** is 3+ in a row of one colour (`5 6 7`; a 1 goes
  low `1 2 3` or high `12 13 1`). A **set** is 3–4 of a number in different colours.
- **Open** by laying 45 points or more in one go, with at least one run.
  For the opening, tiles 2–9 count 5, 10–13 count 10, and a 1 counts 5 or 10
  in a run and 25 in a set. Once on the table, every 1 scores 25.
- After opening: lay new formations, **add** tiles to anyone's formations
  (they score for you), and **swap** a joker for the real tile.
- **Break the row** after opening. Take an earlier live discard and all
  later tiles. Immediately lay the chosen tile with at least two tiles from
  your pre-take rack. Rack jokers count. Other taken tiles may join the
  group. Keep any extras.
- **Close** on a turn after opening by discarding your last tile face down,
  or by adding it to any formation on the table. Your last tiles can't go
  down as a new group. On the opening turn, use End turn if only one
  remains. Closing earns +50 and a joker discard doubles your hand.
- **Scoring:** what you put on the table, minus what's left on your rack
  (jokers 50, 1s 25). Never opened: −100. Holding the atu: +50.

## House rules (lobby settings)

These are where the sources disagree. The defaults match the Rummy 45 app.

| Setting | Default | Other choice | Where families differ |
|---|---|---|---|
| Opening minimum | 45 | 50 | Pagat's Romanian rule sheet says 50 |
| Opening needs a run | on (a set of 1s also counts) | off | |
| Use the taken discard in your opening | on | off | Pagat forbids it; Romanian family sheets allow it |
| Nobody opens in the first round | on | off | |
| Atu | on | off | Some families play without it |
| Not opening costs | 100 | 200 | |
| Closing is worth | 50 | 100 | Older family rules give 100 |
| Closing on a joker doubles | on | off | |

Stefan confirmed on 15 Dec 2026: **open at 45, close worth 50.** The other
defaults stay as the Rummy 45 app plays. Changing one later is a one-line
change to `RULES.md` §12, not a rebuild.

Out of scope for v1, kept for later: playing *pe tablă* (never laying down),
and "spoiling the game" with three doubles.

## Lobby

Same lobby as Cartopoly: room code, six seats, host controls, bots, ready,
invites, rematch, Spud crew avatars.

| Preset | Hands | Timer | Notes |
|---|---|---|---|
| **Quick** | 1 | 45 s | One hand, about 10–15 minutes |
| **Classic** | 3 | 60 s | A proper evening's game |
| **Custom** | 1–5 | any | Every house rule above |

Presets are editable starting points; an edited one counts as Custom on the
leaderboards. Party (power-ups) is greyed out as "Coming soon".

## The table

The layout follows the Rummy 45 app, from Stefan's screenshots: one
structure at every size, with the felt on top and the rack at the bottom.
The visual targets are `dev/design/table-desktop.png` (1440 × 900),
`table-phone-landscape.png` (844 × 390) and `table-phone-portrait.png`
(390 × 844), made with the real art. Everything in them is Cartofia's own: no
art, icons, names or watermark come from the app.

### Landscape (desktop, tablet, phone held sideways)

From top to bottom:

| Region | Contents |
|---|---|
| **Corner boxes** at the top left and right, outside the felt | Left: leave, hand *n*/*m*, room code with copy, "Open at 45". Right: connection, How to play, settings (table surface, tile scheme, sound), scores |
| **The felt** (about 45% of the height) | A row of **player panels**, one per seat in seat order, you included: avatar in a circle, name, **live hand points** in gold (`hand_points`, PROTOCOL §4.1), the match total (Σ) and tile count, the ATU ribbon on the atu holder. The active player's panel turns green with a draining timer bar. **Each player's formations sit under their own panel**, in their column. A formation that just landed glows for 2 s. Tiles someone else added carry a small dot in the adder's colour. "Spud Rummy" is watermarked faintly in the middle |
| **Discard row** | One dark strip across the width, discards in order. The dead first discard is greyed out. The top tile shows "Take" when you could use it |
| **Status row** | Left: the **wall**, a fan of face-down tiles with its count, and the face-up **atu indicator** at its end. Middle: whose turn it is and the seconds left; on your turn, a line of help ("R10 R11 R12 (30) + Y8 B8 K8 (15) = 45 with a run ✓"). Right: the **one primary button** for what you're doing (Draw, Open 45, Lay, Discard, Close with R4, End turn), plus Put back or Cancel when something is staged |
| **Your rack** | A walnut rack of **2 shelves × 15 slots**, full width, big tiles. Valid groups show their points in a gold bar under the tiles |
| **Edge tabs** | Chat on the left edge (with an unread dot), sort on the right edge (tap: by number, then by colour) |

### Portrait (phone held upright)

Supported, like the app. A top bar holds the corner-box items; the felt grows
and shows the player panels in a **2 × 2 grid** (2 × 3 for five or six
players), each with its formations underneath. Then the discard row, the
status row, and a rack of **3 shelves × 9 slots**. The chat and sort tabs sit
on the edges just above the discard row.

### The rack is the game

In the real game you arrange your rack with gaps between groups before you
lay anything. The browser copies that:

- Drag a tile to any slot, or tap two slots to swap them. The sort tab packs
  tiles by number or by colour. The layout is browser-only
  (`sessionStorage` per hand) and never sent.
- **Tiles side by side on one shelf, with a gap on each side, form a group.**
  When a group is a valid formation, a gold bar under it shows its points
  ("30 · run"), worked out by `validate.js` with the same fixtures as the
  server.
- Selecting groups (tap, or tap the bar) lifts them. Selected groups are
  what Open or Lay sends: one formation per group.

### How a turn feels

Drag and drop is the main gesture, as in the app. The status-row button
always does the same thing as the drag, for anyone who prefers tapping.

1. **Draw.** Drag the top of the wall to your rack, or tap Draw. The tile
   lands in the slot you dropped it on (or the first free one) marked NEW.
2. **Take.** Drag the top discard onto your rack. It sits there with a gold
   "use me" ring and the button offers **Put back**. Nothing is sent until
   that tile goes into a formation: then the browser sends one `take` intent
   with its use (PROTOCOL §3). Before you've opened, that use is your opening.
3. **Open.** Drag your groups onto the felt under your panel. They wait there
   with dashed outlines while the status line totals them, and **Open 45**
   lights up at 45 with a run. Drag one back to change your mind. Nothing is
   sent until you press Open.
4. **After opening:**
   - **Lay:** drag a valid group onto the felt; it is sent when you drop it.
   - **Add:** drag one tile onto any formation. Formations it fits glow while
     you drag; dropping on a glowing one sends it. If a joker could stand for
     two tiles, a chooser asks ("Joker is red 4 / red 8").
   - **Swap:** drag the real tile onto the joker it stands for. The joker
     jumps to your rack with the "use me" ring. The browser sends one `swap`
     intent once the joker goes into a formation; until then, Cancel undoes it.
5. **End.** Drag a tile onto the discard row, or select it and press
   Discard. If it's your last tile and you may close, the drop asks once:
   "Close with R4?". Adding your last tile to a formation asks "Close by
   adding R4?". On your opening turn with one tile left, the button says
   **End turn (keep R4)**.

A drop on anything that doesn't glow sends nothing; the tile slides back.

### Telling players what happened

- Opponents' moves animate from their panel: a draw (a tile back flies
  to the panel), a take, formations sliding into their column, an add (the
  tile flies to the formation it joins), a swap (the joker hops out), a
  discard.
- **Atu:** when the holder's first turn starts, `banner-atu.svg`, a chime,
  and the ribbon appears on their panel. **Double hand:** `banner-double.svg`
  when the hand starts.
- **Closing:** `banner-remi.svg`, Tofi's joker tile bouncing in, confetti.
- **Hand summary:** every rack revealed, one row per player: table +, rack −,
  atu, close, penalty, ×2, total. The numbers count up, then "Next hand",
  or it moves on by itself after 15 s.
- **Match end:** podium, achievements unlocked, Play again.

### First game

Friends left Cartopoly confused, so the first game teaches itself:

- Four coach marks, once per browser: "Drag a tile from the wall to your
  rack" → "Put tiles side by side to make a group; the gold bar shows its
  points" → "Drag groups onto the felt and press Open when you reach 45" →
  "Drag one tile to the discard row to end your turn".
- "How to play" behind the info icon: the rules screen above with tile pictures.
- A "Practice vs 1 bot" button on the lobby screen.

### Pacing

| Animation | Duration |
|---|---|
| Deal, per tile | 40 ms stagger, 300 ms flight |
| Draw to a rack | 380 ms |
| Take, open, lay, add | 450 ms per formation |
| Swap | 600 ms |
| Discard | 320 ms |
| Hand summary count-up | 1.5 s |

Bots wait 0.8–1.8 s per step (PROTOCOL §7). With `prefers-reduced-motion`,
every animation becomes a fade.

## Sound

Adapt Cartopoly's Web Audio synthesiser (`sfx.js`) with storage keys
`rummy-muted` and `rummy-volume` and the same per-listener levels. Melamine
tiles **clack**: a short filtered noise burst with a hard wooden resonance.

| Cue | When |
|---|---|
| `shuffle` | The wall is built (a rattle) |
| `clack` | Draw, take, discard |
| `click` | A tile lands in a rack slot (very soft) |
| `lay` | A formation lands (two or three clacks) |
| `atu` | The atu is announced (chime) |
| `your_turn`, `tick` | Your turn; your last 5 seconds |
| `close` | Someone closes (fanfare) |
| `hand_win`, `match_win` | Best score of the hand; winning the match |

## Art and assets

Everything is in `arcade/rummy/art/`, described by `art/manifest.json`.

| Path | Contents |
|---|---|
| `tiles/classic/` | 52 numbered tiles + `JK`. White tiles with bold red, yellow, blue and black numbers and the grey grip dimple underneath, like the real set |
| `tiles/symbols/` | The same tiles with a coloured shape in place of the dimple (red circle, yellow triangle, blue square, black diamond): a colour-blind option in settings |
| `tiles/back.svg` | Face-down tile for the wall and the closing tile |
| `rack-shelf.svg` | One walnut shelf of the rack. Stack one per row (2 in landscape, 3 in portrait) as a background with `background-size: 100% 100%`; tiles stand on the ledge at 88.6% of the shelf's height |
| `tables/` | 256 px felt tiles: `green-felt` (default), `kitchen-table`, `tablecloth` (red gingham), `midnight`, `christmas` |
| `felt-watermark.svg` | The faint "Spud Rummy" across the middle of the felt |
| `icons/` | 24 px stroke icons with `currentColor`: back, copy, connection, info, settings, scores, chat, draw-wall, take-discard, open, meld, add, swap-joker, discard, close, sort-colour, sort-number, history, timer, atu |
| `banner-remi.svg`, `banner-atu.svg`, `banner-double.svg`, `atu-ribbon.svg` | Celebrations and the atu marker |
| `avatars/` | Spud crew, copied from Cartopoly; shown in circles in the player panels |
| `/assets/games/rummy.svg` | Arcade thumbnail: formations on the felt over a shelf of the rack |
| `dev/art-src/gen_tiles.py` | The generator. Edit it and rerun rather than hand-editing SVGs |

- Tiles are 120 × 162 SVGs (a 150-unit face plus the edge). Every number is
  a path, so they work in `<img>`. Tile IDs map to files through the
  manifest: `R7.1` → `R7`, `JK.0` → `JK`.
- **The joker is Tofi's original artwork** in a red ring, as remi jokers
  traditionally carry a smiling face. Tofi is never redrawn as vector art.
- **Each viewer picks** their felt and tile scheme; it only changes their
  own screen. Defaults: green felt, classic tiles.
- **Seasonal:** in the Christmas window the Christmas felt switches on unless
  the player chose one. Copy Cartopoly's `theme-dates.js` logic.
- The layout follows the Rummy 45 app because that's the game players know,
  but every pixel is drawn here. Nothing is copied from the app (its art,
  icons, name or watermark), and the name "Rummikub" is never used.

## Stats, leaderboards and achievements

Server-recorded from finished matches, idempotent on `match_id`
(Cartopoly's pattern).

**Leaderboards** per preset (`quick`, `classic`, `custom`): wins, best single
hand, most closes.

**Achievements**, 24 with potato puns. As in Cartopoly, progress achievements
count in bot games; win achievements need at least one other human or guest.

| ID | Name | How | Rarity |
|---|---|---|---|
| `rummy_first_game` | Tater Tot | Play your first game | common |
| `rummy_first_open` | Peeled Open | Open for the first time | common |
| `rummy_glued` | Glued Spud | Add a tile to another player's formation | common |
| `rummy_joker` | Tofi's Trick | Lay a formation with a joker in it | common |
| `rummy_swap` | Jacket Swap | Swap a joker off the table | common |
| `rummy_take` | Waste Not | Take the discard and use it | common |
| `rummy_heavy` | Heavy Sack | End a hand with 100+ points still on your rack | common |
| `rummy_raw` | Raw Potato | End a hand without ever opening | common |
| `rummy_first_close` | Closing Time, Tater | Close a hand | rare |
| `rummy_first_win` | Winner Winner, Potato Dinner | Win a game | rare |
| `rummy_atu` | Atu Spud | Hold the atu and open | rare |
| `rummy_ones` | Ones in a Sack | Open with a set of 1s | rare |
| `rummy_open_100` | Loaded Potato | Open with 100 or more points | rare |
| `rummy_long_run` | Long Fry | Lay a run of 7 or more tiles in one formation | rare |
| `rummy_quick_win` | Fast Food | Win a Quick game | rare |
| `rummy_played_25` | Rack Regular | Play 25 games | rare |
| `rummy_hand_200` | Spud Bucks | Score 200+ in one hand | epic |
| `rummy_joker_close` | Jolly Good Finish | Close on a joker | epic |
| `rummy_comeback` | Twice Baked | Win a game after trailing the leader by 150+ at the end of a hand | epic |
| `rummy_classic_win` | Proper Spud | Win a Classic game | epic |
| `rummy_human_wins_10` | Top Tuber | Win 10 games | epic |
| `rummy_quadruple` | Quadruple Mash | Close on a joker in a double hand | legendary |
| `rummy_clean_sweep` | Clean Plate | Have the best score in every hand of a 3+ hand game, and win it | legendary |
| `rummy_played_100` | Old Potato | Play 100 games | legendary |

Win-based (another human or guest needed): `first_win`, `quick_win`,
`classic_win`, `human_wins_10`, `comeback`, `clean_sweep`. Known weakness,
the same as Cartopoly's: a second browser joined as a guest counts.

**Security catch:** `profile_routes.py` refuses client-side unlocks only for
IDs starting `ludo_` or `cartopoly_`. Rummy must add `rummy_` to that tuple,
or any player can POST themselves every Rummy achievement.

## Site integration checklist

| Repo | File | Change |
|---|---|---|
| api | `api_server.py` | Register `rummy_bp`; dispatch `game_type == "rummy"` in `room_websocket`; start the Rummy ticker in its own `try`, like Ludo's |
| api | `game_invites.py` | `GAME_NAMES["rummy"]`; a `room_status` branch using `rummy.server.manager.invite_room_status` |
| api | `profile_routes.py` | `GAME_DISPLAY_NAMES["rummy"]`; `"rummy_"` in the server-awarded prefix tuple |
| arcade | `arcade/index.html` | A card, `data-mode="multiplayer" data-slug="rummy"`, "New · Beta" tag (Cartopoly launch decision, 2 Dec 2026) |
| arcade | `arcade/arcade-v2.js` | "Quick leaders" and the recently-opened tracking, like Cartopoly's |
| arcade | `sw.js` | `rummy` in `inviteLinkPattern` |
| arcade | `assets/invite.js` | Name map entry |
| arcade | `achievements/index.html` | Game colour and art lookup (`.svg`) |

## Release plan

| Release | Contents |
|---|---|
| v1 | Remi etalat with every house-rule setting; Quick, Classic, Custom; 2–4 seats (5–6 if the simulation says hands still end well); bots; chat, emotes, throwables; achievements; leaderboards; Christmas table |
| v1.1 | Party preset with power-ups; "spoil the game" with doubles; an Easy bot |
| v2 | *Remi pe tablă* as a mode |

## Decisions

**15 Dec 2026, morning**
- 6 players max for now.
- Classic rules first, Party (power-ups) later.

**15 Dec 2026, midday** (replaces the morning's card-rummy choice)
- The game is **Rummy 45 / remi etalat** with tiles, not card rummy. The
  Spud card deck is dropped.
- The look is the childhood family set: wooden racks, cream tiles.

**15 Dec 2026, afternoon** (from Stefan's Rummy 45 screenshots)
- The layout follows the Rummy 45 app: player panels across the top of a
  green felt with formations under each player, the discard row, the wall and
  status row, and a full-width rack (2 shelves in landscape, 3 in portrait).
  Portrait is supported, not just tipped.
- Valid groups on the rack show their points in a bar.
- Drag and drop is the main gesture, with a primary button as the backup.
- House rules: **open at 45, close worth 50**; everything else as the app.
- Correction: every 1 on the table scores 25. The 5/10/25 values are only for
  counting an opening (the app shows 75 for 6 6 6, 12 13 1, 2 2 2).

## Open questions

1. The name: keep "Spud Rummy", or "Spud Remi"?
2. 5–6 players: decided by the simulation at gate G3.

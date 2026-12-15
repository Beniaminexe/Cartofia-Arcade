# Rummy (browser side) — rules for coding agents

You are building the Spud Rummy client (Romanian tile rummy, *remi etalat*) in `arcade/rummy/`.

## Read before writing any code

1. `../cartofia-api/rummy/RULES.md` and `../cartofia-api/rummy/PROTOCOL.md`
   (the API repo sits next to this one).
2. `Docs/RUMMY-DESIGN.md`: what the table looks like and how a turn feels.
3. `Docs/RUMMY-BUILD-PLAN.md`: your lane, your files, the module contracts, your gate.
4. `arcade/rummy/dev/design/table-desktop.png`, `table-phone-landscape.png`
   and `table-phone-portrait.png`: the visual target, modelled on the Rummy 45
   app's layout. `table-mockup.html` is static HTML for those pictures, not
   code to build on. Copy nothing from the app itself.
5. Cartopoly's client (`arcade/cartopoly/`) for patterns: `client.js`,
   `rooms-view.js`, `social.js`, `sfx.js`, `asset-url.js`, `dev/stamp-build.cjs`,
   `dev/serve.py`, `dev/browser.cjs`. Copy them. Never load them from Rummy's page.

## Hard rules

- Edit only the files your lane owns. Cross-lane needs go in `Docs/RUMMY-HANDOFF.md`.
- `art/`, `dev/fixtures/`, `dev/design/` and `dev/art-src/` are read-only.
  To change art, a human edits `dev/art-src/gen_tiles.py` and reruns it.
- The browser **never decides** anything: not legality, not scoring, not whose
  turn it is. `validate.js` only lights buttons, fills the opening meter and
  builds the joker chooser.
  Everything shown comes from the last server view.
- Render every name and chat line as **text**, never HTML.
- The rack layout is browser-only: `sessionStorage` key `rummy:<match_id>:<hand>`.
- Tile images: look up `art/manifest.json`; load through `rummyAssetUrl()` so
  the build stamp busts Cloudflare's cache (the stale CSS/JS problem).
  Run `node arcade/rummy/dev/stamp-build.cjs` before handing over.
- Respect `prefers-reduced-motion`. The rack is 2 shelves × 15 slots in
  landscape and 3 × 9 in portrait; rack tiles are at least 36 px wide on any phone.
- Only legal drop targets glow, and a drop anywhere else sends nothing.
- Vanilla HTML/CSS/JS, no build step, no CDNs, no new npm packages.
- Python helpers (`dev/serve.py`) must run on Python 3.11, the version
  production runs (3.11.2).
- Never `git commit`, `push`, or switch branches.

## Done means

Every `node arcade/rummy/dev/check-*.cjs` your lane owns passes, the
screenshots your gate asks for exist, and the browser console is clean.
Report: files changed, checks run, screenshots taken, anything in HANDOFF.

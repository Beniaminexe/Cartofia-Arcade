# The shared shell

The header, bottom bar and map button of every page. One template, in `tools/shell.py`.

## Put it on a page

1. Load `assets/site.js` in `<head>`. `site.css` holds the base styles, `shell.css` comes after your own stylesheet.
2. Give the page one `<main id="main">`. The skip link goes to the `main` that is showing.
3. Run `python3 tools/shell.py`. It fills three marked parts and replaces an old `<header class="nav">`:
   - `shell:head`: fonts, `shell.css`, `shell.js`
   - `shell:top`: skip link and header
   - `shell:bottom`: bottom bar and map button (not on `/arcade/<game>/`)

Don't edit between the markers: change the template and run the script. `python3 tools/shell.py --check` fails when a page is out of date. To make your own page from a template, leave the empty markers in it (`<!-- shell:top --><!-- /shell:top -->`).

## Room for it

- `--shell-h`: header height (58px, 66px from 1024px wide, 50px on a phone held sideways). The body already gets this as top padding. Use it for `position: sticky` (`top: calc(var(--shell-h) + 12px)`) and `scroll-margin-top`.
- `--dock-h`: the bottom bar's height, `0px` from 1024px wide. The space at the end of the page is already there. Anything of yours fixed to the bottom needs `bottom: calc(var(--dock-h) + 12px + env(safe-area-inset-bottom))`.
- From 1024px the map button floats at the bottom left: 62px, or 88px from 1400px. Keep a 118px margin there if your page can.
- Layers: header 100, bottom bar 90, map button 91. Your overlays go above 100.
- Below 1024px there is no menu button. Install and Admin are in the account menu.

## Fonts

`Outfit` for text, `Unbounded` for headings, both from `/assets/fonts/`. Don't link Google Fonts for them.

## For scripts

- `window.cartofiaSite.identity`: the session, one request per page. Never fetch `/api/auth/me` yourself.
- `cartofia:online` on `document`: `event.detail.count` people online, you included, about every minute. `window.cartofiaShell.online` is the last one, or null.
- `cartofia:display` on `document`: the answer of `/api/site/display` (notices, featured games) when it changes.
- `html[data-plant]`: `few` or `busy`. The logo's plant follows it. You don't set it.
- `data-member-only` marks links that only some members get. `shell.js` loads `assets/members.js` for them once the session allows it. Never write such a link in the page itself.

## What a page must not do

- Write its own header, bottom bar or map button, or edit between the markers.
- Rename or restyle the shell's classes: `nav`, `nav-links`, `nav-right`, `account-menu`, `dock`, `mapb`, `shell-*`.
- Mention the archive in its HTML. `data-member-only` links come from `assets/members.js`.
- Put API text into `innerHTML`. Use `textContent`.
- Show numbers that no endpoint gave. When a call fails, say so or show nothing.
- Load anything from another site, or hold pictures as base64.

## After a merge

Two branches will both have touched the marked parts. Keep either side, then run `python3 tools/shell.py`: it writes them again.

## The map

The corner button opens it on every normal page: `assets/map.js` and `assets/map.css`, loaded on the first hover or tap. Its pictures load when it opens, and a building's lit picture only when it is lit. A page does nothing for it, except:

- don't use the class `wmap`,
- if you call `history.pushState` or listen to `popstate`, ignore entries whose state has `cartofiaMap`.

A place lights up from real data only, and `news()` in `map.js` holds the reasons. The archive's building comes from `assets/members.js`. Test: `node tests/map.cjs`.

## When you change a shared file

Raise its number in `VERSIONS` in `tools/shell.py` and run the script. Pictures and fonts have a hash in their name instead: new content, new name. App icons too: `/assets/icons/icon-512.png` is the old Tofi picture, which Cartopoly still draws. The site's own icons have a hash in their name.

The cloud workspace adds a metadata block to pictures under `outputs/`, so `git status` lists them as changed although nothing in them did. Don't commit those: add your files by name, never `git add -A`.

## Test

`NODE_PATH=/usr/local/lib/node_modules_global node tests/shell.cjs` (`ONLY=/forum/` for one page, `SHOTS=/some/folder` for pictures).

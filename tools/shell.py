#!/usr/bin/env python3
"""Write the shared header and bottom bar into every page.

    python3 tools/shell.py            write
    python3 tools/shell.py --check    change nothing, fail if a page is out of date

The template lives here and nowhere else. Each page holds three marked parts:
shell:head (fonts, shell.css, shell.js), shell:top (skip link and header) and
shell:bottom (bottom bar and map button, not on game pages).
A page without markers gets them in place of its old header.
Shared files with a number in VERSIONS get that ?v= on every page: raise it when you change the file.
"""
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
VERSIONS = {'site.js': 22, 'site.css': 9, 'shell.css': 4, 'shell.js': 6}
LINKS = [('/', 'Home'), ('/arcade/', 'Arcade'), ('/minecraft/', 'Minecraft'), ('/forum/', 'Forum')]
DOCK = [
    ('/arcade/', 'Arcade', '#ff6b4a', '<path d="M7 6h10a5 5 0 0 1 5 5v1a5 5 0 0 1-8.6 3.5L12 14l-1.4 1.5A5 5 0 0 1 2 12v-1a5 5 0 0 1 5-5z"/><path d="M6 11h4M8 9v4"/><circle cx="15.5" cy="10" r=".8" fill="currentColor"/><circle cx="17.5" cy="12.5" r=".8" fill="currentColor"/>'),
    ('/minecraft/', 'Minecraft', '#3ee6a6', '<path d="M12 2.5 20.5 7v10L12 21.5 3.5 17V7z"/><path d="M3.5 7 12 11.5 20.5 7M12 11.5v10"/>'),
    ('/forum/', 'Forum', '#a996ff', '<path d="M4 4h11a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3v-3H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="M20 9a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2v3l-4-3h-5"/>'),
    ('/account/', 'You', '#ffd84a', '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.5 3.5-7 8-7s8 2.5 8 7"/>'),
]
# Pages with their own skip link, and pages this script leaves alone (the admin dashboard is its own app).
OWN_SKIP = {'arcade/ludo/index.html'}
LEAVE = {'admin/index.html', 'offline.html'}
HEADER_ID = {'arcade/cartopoly/index.html': 'site-bar', 'arcade/rummy/index.html': 'site-bar'}


def files():
    out = subprocess.run(['git', 'ls-files', '-co', '--exclude-standard', '-z', '*.html'], cwd=ROOT, capture_output=True, text=True, check=True).stdout
    for name in sorted(filter(None, out.split('\0'))):
        if name.startswith('templates/') or '/dev/' in name or name.endswith(('spud-siege/game.html', 'spudlands/game.html')):
            continue
        yield name


def is_game(name):
    return re.fullmatch(r'arcade/[^/]+/index\.html', name) is not None


def head(name):
    fonts = ['outfit-latin-6c18d579'] + ([] if is_game(name) else ['unbounded-latin-22f9b928'])
    lines = [f'<link rel="preload" href="/assets/fonts/{f}.woff2" as="font" type="font/woff2" crossorigin>' for f in fonts]
    lines += [f'<link rel="stylesheet" href="/assets/shell.css?v={VERSIONS["shell.css"]}">',
              f'<script src="/assets/shell.js?v={VERSIONS["shell.js"]}"></script>']
    return '\n'.join(lines)


def current(href, url):
    if href == url:
        return ' class="active" aria-current="page"'
    return ' class="active" aria-current="location"' if href != '/' and url.startswith(href) else ''


def top(name):
    url = '/' + re.sub(r'index\.html$', '', name)
    links = '\n'.join(f'    <a href="{h}"{current(h, url)}>{t}</a>' for h, t in LINKS)
    skip = '' if name in OWN_SKIP else '<a class="shell-skip" href="#main">Skip to content</a>\n'
    return f'''{skip}<header class="nav" id="{HEADER_ID.get(name, 'nav')}" data-shell="{'game' if is_game(name) else 'site'}">
  <a class="nav-brand" href="/" aria-label="Cartofia, home"><span class="shell-logo"><img src="/assets/logo/word-6dd3a422.svg" alt="" width="128" height="46"><i></i></span></a>
  <nav class="nav-links" aria-label="Primary">
{links}
  </nav>
  <div class="nav-right">
    <div class="account-menu" data-account-menu>
      <a class="nav-signin" href="/account/#login">Sign in</a>
      <button class="nav-avatar" type="button" aria-haspopup="menu" aria-expanded="false" aria-label="Account" data-account-toggle>CA</button>
      <div class="account-dropdown hidden" data-account-dropdown role="menu">
        <a class="account-item" href="/account/" role="menuitem">Open Account</a>
      </div>
    </div>
  </div>
</header>'''


def bottom(name):
    if is_game(name):
        return ''
    url = '/' + re.sub(r'index\.html$', '', name)
    items = '\n'.join(f'  <a href="{h}"{" data-you" if t == "You" else ""} style="--g:{c}"{current(h, url).replace(" class=" + chr(34) + "active" + chr(34), "")}><svg viewBox="0 0 24 24" aria-hidden="true">{d}</svg>{t}</a>' for h, t, c, d in DOCK)
    return f'''<div class="dock-space"></div>
<nav class="dock" aria-label="Sections">
{items}
</nav>
<button class="mapb" type="button" aria-haspopup="dialog"><img src="/assets/shell/map-6c9b3be5.webp" alt="" width="92" height="92"><span>Map</span></button>'''


def put(text, part, body):
    block = f'<!-- shell:{part} -->\n{body}\n<!-- /shell:{part} -->' if body else ''
    marked = re.compile(rf'<!-- shell:{part} -->.*?<!-- /shell:{part} -->', re.S)
    if marked.search(text):
        return marked.sub(lambda _: block, text, count=1)
    if not body:
        return text
    if part == 'head':
        return text.replace('</head>', block + '\n</head>', 1)
    if part == 'top':
        old = re.compile(r'<header class="nav".*?</header>|<header[^>]*data-site-header[^>]*></header>', re.S)
        new, n = old.subn(lambda _: block, text, count=1)
        if not n:
            sys.exit('no header to replace')
        return new
    # Before the scripts at the end of the page, so the bar shows with the page and not after them.
    spot = re.search(r'[ \t]*<script[^>]*src="/assets/theme\.js', text) or re.search(r'[ \t]*<script(?![\s\S]*</main>)', text) or re.search(r'</body>', text)
    return text[:spot.start()] + block + '\n' + text[spot.start():]


def build(name, text):
    if name not in LEAVE:
        text = put(text, 'head', head(name))
        text = put(text, 'top', top(name))
        text = put(text, 'bottom', bottom(name))
    text = text.replace('/assets/icons/icon-192.png', '/assets/icons/icon-192-2919c5c0.png')
    text = re.sub(r'/favicon\.ico(\?v=\d+)?"', '/favicon.ico?v=2"', text)
    text = re.sub(r'/apple-touch-icon\.png(\?v=\d+)?"', '/apple-touch-icon.png?v=2"', text)
    for file, v in VERSIONS.items():
        text = re.sub(rf'(assets/{re.escape(file)}\?v=)[\w.-]+', rf'\g<1>{v}', text)
    return text


def main():
    check, stale = '--check' in sys.argv, []
    for name in files():
        path = ROOT / name
        raw = path.read_bytes()
        crlf = b'\r\n' in raw
        old = raw.decode('utf8').replace('\r\n', '\n')
        new = build(name, old)
        if new != old:
            stale.append(name)
            if not check:
                path.write_bytes((new.replace('\n', '\r\n') if crlf else new).encode('utf8'))
    print(f'{len(stale)} pages {"out of date" if check else "written"}', *stale, sep='\n  ')
    if check and stale:
        sys.exit(1)


if __name__ == '__main__':
    main()

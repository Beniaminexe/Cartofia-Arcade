# Cartopoly development

Before every deploy commit, run `node arcade/cartopoly/dev/stamp-build.cjs` from the arcade worktree root and include the resulting changes in that commit. The script uses the current short Git commit, or a UTC timestamp in a source export without Git. It updates the build constant, local CSS and script references in the HTML, and local CSS asset URLs including the fonts. Use `cartopolyAssetUrl()` for game assets loaded from JavaScript so they use the same build version.

Run `node arcade/cartopoly/dev/stamp-build.cjs --check` to verify the stamps without changing files. Both browser check suites run this check too.

Cartopoly has no service worker. If one is ever added, it must never cache the game's HTML, CSS or JavaScript.

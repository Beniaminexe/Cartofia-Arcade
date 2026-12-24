/*
  A file that changed needs a new ?v= number. A browser keeps the old one for hours otherwise, and two copies of
  one module mean two separate states: that is how "See all" broke on 24 December.

  node tests/versions.cjs [what is live, for example origin/feature/ludo]
  1. Every page and script asks for a file with one and the same number.
  2. No number is glued together at run time, so this test can see them all.
  3. Every script or stylesheet that differs from what is live has a number that the live site never used for it.
*/
const fs = require('fs'), path = require('path'), {execFileSync} = require('child_process');
const root = path.join(__dirname, '..'), base = process.argv[2] || 'origin/feature/ludo';
const git = (...a) => execFileSync('git', a, {cwd: root, maxBuffer: 1 << 28}).toString();
const skip = f => /^(tests|tools)\/|\/dev\/|^arcade\/(rummy|cartopoly)\/|^arcade\/cartofia\//.test(f); // the two big games stamp their own
const src = f => /\.(html|js|css)$/.test(f) && !skip(f);
const RE = /["'(`]((?:\/|\.\.?\/)?[\w@./-]+\.(?:js|css))\?v=([\w.-]*)/g;
function refs(files, read) {
  const m = new Map();
  for (const f of files) for (const [, u, v] of read(f).matchAll(RE)) {
    const t = u.startsWith('/') ? u.slice(1) : path.posix.normalize(path.posix.join(path.posix.dirname(f), u));
    if (!m.has(t)) m.set(t, new Map());
    const w = m.get(t); if (!w.has(v)) w.set(v, []); w.get(v).push(f);
  }
  return m;
}
const now = git('ls-files', '-co', '--exclude-standard').split('\n').filter(f => src(f) && fs.existsSync(path.join(root, f)));
const old = git('ls-tree', '-r', '--name-only', base).split('\n').filter(src);
const A = refs(now, f => fs.readFileSync(path.join(root, f), 'utf8')), B = refs(old, f => git('show', `${base}:${f}`));
const changed = new Set(git('diff', '--name-only', '--ignore-cr-at-eol', base).split('\n')), bad = [];
for (const [t, w] of A) {
  if (w.has('')) bad.push(`${t}: number glued together at run time in ${w.get('')}`);
  if (w.size > 1 && !/^arcade\/|^assets\/game-/.test(t)) bad.push(`${t}: asked for as ${[...w].map(([v, f]) => `v=${v} by ${f.length > 2 ? f.length + ' files' : f.join(', ')}`).join('; ')}`);
  if (changed.has(t) && B.has(t)) for (const v of w.keys()) if (B.get(t).has(v)) bad.push(`${t}: changed, but still v=${v}`);
}
if (bad.length) { console.log(bad.join('\n')); console.log('FAIL versions'); process.exit(1); }
console.log(`PASS versions, ${A.size} files against ${base}`);

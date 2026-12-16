const { execFileSync } = require('node:child_process');
const { readFileSync, readdirSync, writeFileSync } = require('node:fs');
const { extname, join, relative } = require('node:path');

const root = join(__dirname, '..');
const index = join(root, 'index.html');
const buildAssignment = /(window\.RUMMY_BUILD\s*=\s*)(['"])([^'"]*)\2/g;
const buildPattern = /^[a-z0-9._-]+$/i;

function* assetFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory() && !entry.name.startsWith('.') && !['node_modules', 'shots', 'design', 'fixtures', 'art-src', 'art', 'qa'].includes(entry.name)) {
      yield* assetFiles(path);
    } else if (entry.isFile() && ['.html', '.css'].includes(extname(entry.name).toLowerCase())) {
      yield path;
    }
  }
}

function localAsset(url) {
  return url && !/^(?:[a-z][a-z\d+.-]*:|\/\/|[?#])/i.test(url);
}

function htmlUrls(html, visit) {
  const tags = /<!--[\s\S]*?-->|<script\b(?:"[^"]*"|'[^']*'|[^'">])*>(?:[\s\S]*?<\/script\s*>)?|<link\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi;
  return html.replace(tags, (tag) => {
    if (tag.startsWith('<!--')) return tag;
    const end = tag.match(/^(?:"[^"]*"|'[^']*'|[^'">])*?>/)[0].length;
    const open = tag.slice(0, end);
    const attributes = /\s+([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
    const tokens = [...open.matchAll(attributes)];
    const kind = /^<script\b/i.test(open) ? 'src' : 'href';
    const rel = tokens.find(([, name]) => name.toLowerCase() === 'rel')?.slice(2).find((value) => value !== undefined);
    return open.replace(attributes, (attribute, name, doubleQuoted, singleQuoted, unquoted) => {
      const url = doubleQuoted ?? singleQuoted ?? unquoted;
      if (name.toLowerCase() !== kind || !localAsset(url)) return attribute;
      if (/(?:^|\/)assets\/site\.(?:css|js)(?:[?#]|$)/i.test(url)) return attribute;
      if (kind === 'href' && !/\b(?:stylesheet|modulepreload)\b/i.test(rel ?? '') && !/\.(?:css|m?js)(?:[?#]|$)/i.test(url)) {
        return attribute;
      }
      const start = attribute.indexOf(url, attribute.indexOf('=') + 1);
      return attribute.slice(0, start) + visit(url, true) + attribute.slice(start + url.length);
    }) + tag.slice(end);
  });
}

function cssUrls(css, visit) {
  return css.replace(/\/\*[\s\S]*?\*\/|(\burl\(\s*|@import\s+)(?:"([^"]*)"|'([^']*)'|([^'"()\s]+)(?=\s*\)))/gi,
    (token, prefix, doubleQuoted, singleQuoted, unquoted) => {
      const url = doubleQuoted ?? singleQuoted ?? unquoted;
      if (!localAsset(url)) return token;
      const start = token.indexOf(url, prefix.length);
      return token.slice(0, start) + visit(url, false) + token.slice(start + url.length);
    });
}

function versionedUrl(url, build, html) {
  const hash = url.indexOf('#');
  const pathAndQuery = hash < 0 ? url : url.slice(0, hash);
  const fragment = hash < 0 ? '' : url.slice(hash);
  const query = pathAndQuery.indexOf('?');
  const path = query < 0 ? pathAndQuery : pathAndQuery.slice(0, query);
  const separator = html ? /&(?:amp;)?/ : '&';
  const params = query < 0 ? [] : pathAndQuery.slice(query + 1).split(separator).filter(Boolean);
  const versions = new URLSearchParams(params.join('&')).getAll('v');
  if (versions.length === 1 && versions[0] === build) return url;
  const kept = params.filter((value) => !new URLSearchParams(value).has('v'));
  kept.push(`v=${build}`);
  return `${path}?${kept.join(html ? '&amp;' : '&')}${fragment}`;
}

function processAssets(build, stamp) {
  const counts = { html: 0, css: 0 };
  const errors = [];
  for (const path of assetFiles(root)) {
    const source = readFileSync(path, 'utf8');
    const filename = relative(root, path);
    const visit = (url, html) => {
      counts[html ? 'html' : 'css']++;
      const versioned = versionedUrl(url, build, html);
      if (!stamp && url !== versioned) errors.push(`${filename}: ${url} should carry ?v=${build}`);
      return versioned;
    };
    let updated;
    if (extname(path).toLowerCase() === '.html') {
      const assignments = [...source.matchAll(buildAssignment)];
      if (!stamp && (path === index || /(?:^|[\/"'])asset-url\.js\b/m.test(source) || assignments.length) &&
          (assignments.length !== 1 || assignments[0][3] !== build)) {
        errors.push(`${filename}: expected one window.RUMMY_BUILD assignment set to ${build}`);
      }
      updated = htmlUrls(source, visit).replace(buildAssignment, (_match, prefix, quote) => `${prefix}${quote}${build}${quote}`);
    } else {
      updated = cssUrls(source, visit);
    }
    if (stamp && updated !== source) writeFileSync(path, updated);
  }
  if (errors.length) throw new Error(`Rummy asset version check failed:\n${errors.join('\n')}`);
  return { build, ...counts };
}

function checkBuild() {
  const build = [...readFileSync(index, 'utf8').matchAll(buildAssignment)][0]?.[3];
  if (!build || !buildPattern.test(build)) throw new Error('index.html must define a valid window.RUMMY_BUILD');
  return processAssets(build, false);
}

function currentBuild() {
  try {
    const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
      cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true,
    }).trim();
    if (/^[a-f0-9]+$/.test(commit)) return commit;
  } catch {
    // Allow stamping a source export without Git or a commit history.
  }
  return new Date().toISOString().replace(/\D/g, '');
}

if (require.main === module) {
  try {
    const checkOnly = process.argv.includes('--check');
    if (!checkOnly) processAssets(currentBuild(), true);
    const { build, html, css } = checkBuild();
    console.log(`${checkOnly ? 'Checked' : 'Stamped'} Rummy ${build}: ${html} HTML references, ${css} CSS asset URLs.`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

module.exports = { checkBuild };

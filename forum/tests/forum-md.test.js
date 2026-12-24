// Run: node --test forum/tests/forum-md.test.js
// Forum text comes from other people, so render() may only produce the tags and
// attributes below, and no tag may ever end up inside another tag's attribute.
const test = require('node:test');
const assert = require('node:assert');
const path = require('node:path');

global.window = {};
require(path.join(__dirname, '..', 'forum-md.js'));
const render = window.CartofiaMarkdown.render;

const LINK = /^<a href="[^"<>]*" rel="nofollow noopener" target="_blank">$/;
const MENTION = /^<a class="mention" href="\/u\/[a-z0-9_]+">$/;
const PICTURE = /^<a class="pic" href="\/api\/forum\/pictures\/[0-9a-f]{32}" target="_blank" rel="noopener">$|^<img src="\/api\/forum\/pictures\/[0-9a-f]{32}" alt="[^"<>]*" loading="lazy">$/;
const PLAIN = /^<\/?(?:strong|em|del|code|pre|h1|h2|h3|ul|li|blockquote|a)>$|^<br\/>$/;

function assertSafe(html) {
  // Walk the tags the way a browser does: a quoted value runs to its closing quote.
  let rest = html;
  while (rest.includes('<')) {
    rest = rest.slice(rest.indexOf('<'));
    const tag = rest.match(/^<(?:"[^"]*"|[^">])*>/);
    assert.ok(tag, 'unfinished tag in ' + html);
    assert.ok(PLAIN.test(tag[0]) || LINK.test(tag[0]) || MENTION.test(tag[0]) || PICTURE.test(tag[0]), 'unexpected tag ' + tag[0]);
    rest = rest.slice(tag[0].length);
  }
}

test('a link inside a link address cannot add attributes', () => {
  assertSafe(render('[x](https://a.test/(https://b.test/data-extra=1)'));
  assertSafe(render('https://a.test/[x](https://b.test/data-extra=1)'));
  assertSafe(render('(https://a.test/[x](https://b.test/)/data-extra=1'));
});

test('a mention inside a link address cannot add attributes', () => {
  assertSafe(render('[x](https://a.test/(@bob)'));
});

test('placeholder markers typed by a user do nothing', () => {
  assertSafe(render('\x00LINK0\x00 [x](https://a.test/\x00LINK0\x00) https://b.test/\x00CODE0\x00 ```"code```'));
});

test('markup in an address stays out of the attribute', () => {
  assertSafe(render('[x](https://a.test/*b*/~~c~~/`d`) https://a.test/*b*'));
});

test('ordinary formatting still works', () => {
  assert.strictEqual(render('[text](https://a.test/x)'),
    '<a href="https://a.test/x" rel="nofollow noopener" target="_blank">text</a>');
  assert.strictEqual(render('see https://a.test/x?a=1&b=2 ok'),
    'see <a href="https://a.test/x?a=1&amp;b=2" rel="nofollow noopener" target="_blank">https://a.test/x?a=1&amp;b=2</a> ok');
  assert.strictEqual(render('hi @Bob'), 'hi <a class="mention" href="/u/bob">@Bob</a>');
  assert.strictEqual(render('**b** *i* `c`\nnext'), '<strong>b</strong> <em>i</em> <code>c</code><br/>next');
  assert.strictEqual(render('[bad](javascript:x)'), 'bad');
  assert.strictEqual(render('```\n<i>\n```'), '<pre><code>&lt;i&gt;\n</code></pre>');
});

const PIC = '/api/forum/pictures/' + '0123456789abcdef'.repeat(2);
test('our own pictures are shown, others are not', () => {
  const html = render('![My cat](' + PIC + ')');
  assertSafe(html); assert.match(html, /<img src="\/api\/forum\/pictures\/0123/); assert.match(html, /alt="My cat"/);
  for (const url of ['https://evil.test/x.png', '//evil.test/x.png', PIC + '/../../x', PIC + '?x=1', 'javascript:alert(1)', PIC.toUpperCase()]) { const h = render('![x](' + url + ')'); assertSafe(h); assert.doesNotMatch(h, /<img/); }
});
test('the words of a picture cannot break out of it', () => {
  for (const words of ['" onerror="alert(1)', '<b>x</b>', '**bold** _it_ `code`', 'https://a.test/x', '@someone', "'><script>", '[y](https://b.test)'])
    assertSafe(render('![' + words + '](' + PIC + ')'));
});

// Polls and pictures in the forum: making one, voting, an own answer, a guest, and a picture put into a text.
const assert = require('node:assert/strict');
const { fixture } = require('./browser.cjs');
const now = new Date().toISOString(), who = { username: 'river', display_name: 'River Bank', avatar_url: null };
const PIC = '/api/forum/pictures/' + 'ab'.repeat(16), PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEklEQVR4nGP436Dwv0GBAUIBADDuBn0qBf2XAAAAAElFTkSuQmCC', 'base64');
const poll = () => ({ voters: 1, closed: false, multi: false, add: true, closes_at: null, mine: [], options: [{ id: 1, text: 'Racing <b>x</b>', votes: 1 }, { id: 2, text: 'Fishing', votes: 0 }].map(o => ({ added: false, remove: false, ...o })) });
const thread = p => ({ id: 5, author_id: 'fixture', title: 'Which game next?', body: `![shelf](${PIC})`, created_at: now, updated_at: now, last_post_at: now, reply_count: 0, locked: false, pinned: false, category_id: null, author: who, poll: p });
fixture(async (ctx, state) => {
  const sent = []; let p = poll();
  state.api['/api/forum/threads'] = (m, b) => { if (m === 'POST') { sent.push(JSON.parse(b)); return [201, { thread: thread(p) }]; } return [200, { threads: [thread({ voters: 1, closed: false })], total: 1 }]; };
  state.api['/api/forum/threads/5'] = () => [200, { thread: thread(p), posts: [], has_more: false }];
  state.api['/api/forum/threads/5/vote'] = (m, b) => { const o = JSON.parse(b); sent.push(o); p = { ...p, mine: o.options, voters: 2, options: p.options.map(x => ({ ...x, votes: x.id === 1 ? 1 : o.options.includes(2) ? 1 : 0 })) }; return [200, { poll: p }]; };
  for (const [width, height] of [[390, 844], [1440, 900]]) {
    sent.length = 0; p = poll(); const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.route('**/api/forum/pictures**', r => r.request().method() === 'POST' ? r.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ url: PIC }) }) : r.fulfill({ contentType: 'image/png', body: PNG }));
    await page.setViewportSize({ width, height }); await page.goto('/forum/new/'); await page.fill('#nt', 'Which game next?');
    await page.setInputFiles('.fp', { name: 'my [shelf].png', mimeType: 'image/png', buffer: PNG });
    await page.waitForFunction(u => document.querySelector('#ta-new').value.includes(`![my shelf](${u})`), PIC);
    await page.click('[data-p=on]'); await page.click('#send');
    assert.match(await page.locator('#pe').innerText(), /two different/); assert.equal(sent.length, 0);
    await page.click('[data-p=yesno]'); await page.click('[data-p=more]'); await page.keyboard.type('Maybe'); await page.check('[data-k=add]'); await page.selectOption('#pd', '7');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
    await page.click('#send'); await page.waitForURL('**/forum/thread/?id=5');
    assert.deepEqual(sent[0].poll, { options: ['Yes', 'No', 'Maybe'], multi: false, add: true, days: 7 });
    await page.waitForSelector('#poll'); assert.equal(await page.locator('#poll .pn').count(), 0);                 // the numbers wait until you have voted
    assert.equal(await page.locator('#poll b b').count(), 0); assert.equal(await page.locator('.md a.pic img').getAttribute('src'), PIC);
    await page.click('[data-vote="2"]'); await page.waitForSelector('#poll .pn');
    assert.equal(await page.locator('#poll [aria-pressed=true]').innerText().then(t => t.split('\n')[0]), 'Fishing'); assert.match(await page.locator('.pf').innerText(), /^2 people have voted\./);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); assert.deepEqual(errors, []); await page.close(); console.log('OK member', width);
  }
  state.user = null; p = poll(); const page = await ctx.newPage(); await page.goto('/forum/thread/?id=5'); await page.waitForSelector('#poll');
  assert.equal(await page.locator('#poll [data-vote]').count(), 0); assert.match(await page.locator('.pf').innerText(), /Sign in to vote/);
  await page.goto('/forum/'); assert.equal(await page.locator('.fx.pl').first().innerText(), 'Poll, 1 vote'); console.log('OK guest');
}).catch(e => { console.error(e); process.exitCode = 1; });

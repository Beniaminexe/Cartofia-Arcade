// The profile page: every kind of visitor, every state, hostile names, and edit mode, against made-up answers.
// SHOTS=/some/folder saves pictures. The real server's own tests are in the API repo.
const assert = require('node:assert/strict');
const {fixture, account, delay} = require('./browser.cjs');
const shots = process.env.SHOTS;
const ago = h => new Date(Date.now() - h * 36e5).toISOString();
const T = (id, name, rarity, game, won) => ({id, name, description: `How to win ${name}.`, icon: '🏅', rarity, game, game_name: game, earned: !!won, unlocked_at: won ? ago(won) : null});
const trophies = () => [
  T('ludo_first_win', 'Crowned', 'common', 'ludo', 200), T('ludo_wins_10', 'Rising Royalty', 'rare', 'ludo', 90), T('ludo_wins_100', 'Ludo Lord', 'epic', 'ludo', 50),
  T('ludo_wins_500', 'Dice Emperor', 'legendary', 'ludo'), T('ludo_played_1000', 'Eternal Roller', 'legendary', 'ludo'), T('snake_first_game', 'First Slither', 'common', 'snake', 40),
  T('snake_score_100', 'Ouroboros', 'epic', 'snake', 30), T('snake_games_50', 'Coil Regular', 'rare', 'snake'), T('zuma_complete', 'Sun Keeper', 'legendary', 'zuma', 20),
  T('pip-dash_first_run', 'Off the Vine', 'common', 'pip-dash', 10), T('rummy_first_game', 'Tater Tot', 'common', 'rummy'), T('new_without_picture', 'Brand New', 'rare', 'snake', 5),
];
const game = (slug, games_played, wins, best_score, hours) => ({game: slug, slug, display_name: slug, games_played, wins, best_score, total_playtime_seconds: hours * 3600, last_played: ago(3)});
const EVIL = '"><img src=x onerror=window.hacked=1>\'`<script>window.hacked=1</script>';
const person = (name, extra = {}) => ({username: name, display_name: name[0].toUpperCase() + name.slice(1), avatar_url: null, is_online: false, ...extra});

/* One made-up player, "mara", and what the server knows about her. */
function world(state, viewer) {
  const w = {
    profile: {username_slug: 'mara', display_name: 'Mara', tagline: 'Undefeated at Ludo.', bio: 'Hello. https://example.com/a', theme: 'nightmarket', visibility: 'public', avatar_url: null, banner_url: null, created_at: '2026-09-04T10:00:00+00:00'},
    showcases: ['favorite_games', 'arcade_records', 'achievements'].map((t, i) => ({slot: i + 1, showcase_type: t, config: {}})),
    stats: {games_played: 60, total_playtime_seconds: 36000, achievements_unlocked: 7, uploads: 3, profile_views: 9, badges_earned: 0, friends_count: 2},
    online: true, groups: ['member', 'archive_upload'], trophies: trophies(), games: [game('ludo', 40, 22, null, 8), game('snake', 20, 0, 104, 2)],
    friends: [person('ioana', {is_online: true}), person('dan')], mine: {friends: [], incoming_requests: [], outgoing_requests: []},
    activity: [{id: 9, event_type: 'played_game', metadata: {game: 'ludo', result: 'win'}, created_at: ago(3)}, {id: 8, event_type: 'uploaded_file', metadata: {}, created_at: ago(5)}, {id: 7, event_type: 'changed_avatar', metadata: {}, created_at: ago(6)}, {id: 6, event_type: 'unlocked_achievement', metadata: {achievement: 'Sun Keeper', achievement_id: 'zuma_complete'}, created_at: ago(20)}],
    sent: [], fail: '',
  };
  const put = (method, body) => { w.sent.push([method, body.length && body[0] === 123 ? JSON.parse(body) : 'file']); return w.fail ? [500, {error: w.fail}] : null; };
  const main = me => ({profile: w.profile, showcases: w.showcases, stats: w.stats, groups: w.groups, is_online: w.online, playing: w.playing, ...(me ? {activity: w.activity} : {})});
  const open = f => () => w.profile.visibility === 'private' ? [404, {error: 'Profile not found'}] : [200, f()];
  const friend = (method, body) => {
    const f = put(method, body); if (f) return f;
    const a = method === 'POST' ? 'add' : method === 'DELETE' ? 'remove' : JSON.parse(body).action, m = {friends: [], incoming_requests: [], outgoing_requests: []};
    if (a === 'add') m.outgoing_requests = [person('mara')];
    if (a === 'accept') m.friends = [person('mara')];
    w.mine = m;
    return [200, {status: a}];
  };
  state.user = viewer === 'guest' ? null : {...account, username_slug: viewer === 'owner' ? 'mara' : 'example', theme: 'nightmarket', can_view_archive: false};
  state.down = false;
  state.api = {
    '/api/profile/mara': open(() => main()), '/api/profile/mara/achievements': open(() => ({achievements: w.trophies})), '/api/arcade/stats/mara': open(() => ({games: w.games})),
    '/api/profile/mara/activity': open(() => ({activity: w.activity, has_more: false})), '/api/profile/mara/friends': open(() => ({friends: w.friends, count: w.friends.length + 1})),
    '/api/profile/nobody': () => [404, {error: 'Profile not found'}],
    '/api/profile/me': (method, body) => { if (method === 'GET') return [200, viewer === 'owner' ? main(1) : {profile: {username_slug: 'example'}}]; const f = put(method, body); if (f) return f; Object.assign(w.profile, JSON.parse(body)); return [200, {profile: w.profile}]; },
    '/api/profile/me/achievements': () => [200, {achievements: w.trophies}], '/api/arcade/stats/me': () => [200, {games: w.games}], '/api/profile/me/friends': () => [200, viewer === 'owner' ? {friends: w.friends, incoming_requests: [person('rosa')], outgoing_requests: []} : w.mine],
    '/api/profile/me/friends/mara': friend,
    '/api/profile/me/showcases': (method, body) => { const f = put(method, body); if (f) return f; w.showcases = JSON.parse(body).showcases.map((s, i) => ({slot: i + 1, ...s})); return [200, {showcases: w.showcases}]; },
    '/api/profile/me/avatar': (method, body) => put(method, body) || [200, {avatar_url: '/media/profiles/avatars/new.webp'}],
    '/api/profile/me/banner': (method, body) => put(method, body) || [200, {banner_url: '/media/profiles/avatars/sky.webp'}],
    '/api/arcade/games/snake/stats/me': {achievements: [{id: 'snake_games_50', progress: {current: 20, target: 50}}]},
  };
  return w;
}
/* What must hold on every screen. */
function inspect() {
  const bad = [], w = document.documentElement.clientWidth, seen = e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
  if (document.documentElement.scrollWidth > w + 1) bad.push('sideways ' + document.documentElement.scrollWidth);
  const scope = document.querySelector('dialog[open]') || document.querySelector('#main');
  for (const e of scope.querySelectorAll('a, button, select, input:not([type=file]):not([type=radio]):not([type=checkbox]), label.op, label.pc, label.upl')) {
    if (!seen(e) || e.closest('.b') || (scope.id === 'main' && e.closest('dialog'))) continue;
    const r = e.getBoundingClientRect();
    if (r.height < 43.5 || r.width < (e.matches('.pc') ? 40 : 43.5)) bad.push(`small ${Math.round(r.width)}x${Math.round(r.height)} ${e.className || e.tagName} ${e.textContent.trim().slice(0, 20)}`);
    if (!(e.getAttribute('aria-label') || e.textContent.trim() || e.labels?.length || e.querySelector('input[aria-label]'))) bad.push('no name ' + e.outerHTML.slice(0, 80));
  }
  if (document.querySelectorAll('h1').length !== 1) bad.push('h1');
  for (const i of scope.querySelectorAll('img')) if (!i.hasAttribute('alt')) bad.push('no alt');
  if (/[–—]| - |tofi|archive/i.test(document.querySelector('#main').innerText)) bad.push('words: ' + document.querySelector('#main').innerText.match(/.{0,20}([–—]| - |tofi|archive).{0,20}/i)?.[0]);
  return bad;
}
fixture(async (ctx, state) => {
  state.wait = 5;
  const page = await ctx.newPage(), errors = [], problems = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/status of (404|500|503)|ERR_FAILED|WebSocket/.test(m.text())) errors.push(m.text()); });
  const go = async path => { await page.goto('about:blank'); await page.goto(path); await page.waitForSelector('#pg:not([aria-busy])'); };
  const text = s => page.locator(s).first().innerText();
  const said = re => page.locator('#pf-toast.on', {hasText: re}).waitFor();
  const check = async name => { const bad = await page.evaluate(inspect); if (bad.length) problems.push(name + ': ' + [...new Set(bad)].join(' | ')); if (shots) await page.screenshot({path: `${shots}/${name.replace(/\W+/g, '-')}.png`}); };
  const step = async (name, f) => { await f(); console.log('ok', name); };
  const SIZES = [[360, 740], [390, 844], [768, 1024], [844, 390], [1280, 800]];

  for (const [w, h] of SIZES) await step(`fits ${w}x${h}`, async () => {
    await page.setViewportSize({width: w, height: h});
    for (const who of ['guest', 'visitor', 'owner']) { world(state, who); await go('/u/mara'); await delay(200); await check(`${who} ${w}`); }
    await page.locator('[data-act="cab"]').click(); await page.waitForSelector('.sf'); await check(`collection ${w}`);
    await page.locator('[data-b="zuma_complete"]').click(); await page.waitForSelector('.st'); await check(`close up ${w}`);
    await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
    await page.locator('[data-act="edit"]').click(); await page.waitForSelector('.etabs');
    for (const t of ['pic', 'words', 'hue', 'sky', 'shelf', 'wall', 'eyes']) { await page.locator('#pf-tab-' + t).click(); if (t === 'shelf') await page.locator('[data-tg="auto"]').click(); if (t === 'wall') { await page.locator('[data-tg="favOn"]').click(); await page.locator('[data-tg="recOn"]').click(); } await delay(60); await check(`edit ${t} ${w}`); }
    world(state, 'visitor'); await go('/u/mara');
    await page.locator('[data-act="friends"]').first().click(); await page.waitForSelector('.fl2'); await check(`friends ${w}`); await page.keyboard.press('Escape');
    world(state, 'guest'); await go('/u/nobody'); await check(`nobody ${w}`);
  });
  await page.setViewportSize({width: 390, height: 844});

  await step('visitor: order, words, no uploads, no changed picture', async () => {
    const w = world(state, 'visitor'); w.playing = {game: 'chess'};
    await go('/u/mara');
    const y = await page.evaluate(() => ['.who h1', '.now', '.cel', '.games', '#friends', '.late', '.about'].map(s => document.querySelector(s).getBoundingClientRect().top));
    assert.deepEqual(y, [...y].sort((a, b) => a - b));
    assert.match(await text('.now'), /Playing Chess/);
    assert.match(await text('.at'), /At home. @mara, level 7/);
    assert.equal(await page.locator('.day li').count(), 2);
    assert.doesNotMatch(await text('.about'), /file|uploader/i);
    assert.match(await text('.names'), /Ludo Lord|Ouroboros/);
    assert.equal(await page.locator('.tr.mid').getAttribute('data-t'), 'zuma_complete');
    assert.equal(await page.title(), 'Mara | Cartofia');
  });
  await step('lights off, last game, friend table', async () => {
    const w = world(state, 'visitor'); w.online = false; w.playing = {game: 'ludo'};
    await go('/u/mara');
    assert.match(await text('.now'), /Not in right now\s+Last played Ludo/);
    assert.equal(await page.locator('.top.home, .place .lit').count(), 0);
    w.online = true; w.playing = {game: 'rummy', join: 'AB12'};
    await go('/u/mara');
    assert.equal(await page.locator('.now a').getAttribute('href'), '/arcade/rummy/?join=AB12');
    w.playing = {game: 'rummy', join: '"><b>'};
    await go('/u/mara');
    assert.equal(await page.locator('.now a').count(), 0);
  });
  await step('the longest name and line push nothing over anything', async () => {
    for (const [w, h] of [[1280, 800], [1024, 768], [390, 844], [360, 740]]) for (const c of ['W', 'Wide words ']) {
      const x = world(state, 'visitor'); x.profile.display_name = c.repeat(50).slice(0, 50); x.profile.tagline = c.repeat(150).slice(0, 150);
      await page.setViewportSize({width: w, height: h}); await go('/u/mara');
      const [a, b, n, k, wide] = await page.evaluate(() => [document.querySelector('.acts').getBoundingClientRect().bottom, document.querySelector('.now').getBoundingClientRect().top, document.querySelector('.now').getBoundingClientRect().bottom, document.querySelector('.cel').getBoundingClientRect().top, document.documentElement.scrollWidth]);
      assert.ok(a <= b + 1 && n <= k + 8 && wide <= w, `${w} ${c} ${[a, b, n, k, wide]}`);
    }
    await page.setViewportSize({width: 390, height: 844});
  });
  await step('friend button: add, take back, accept, remove, and a refusal', async () => {
    const w = world(state, 'visitor');
    await go('/u/mara');
    await page.locator('[data-act="add"]').click(); await said(/will see your request/);
    await page.locator('[data-act="cancel"]').click(); await said(/taken back/);
    w.mine = {friends: [], incoming_requests: [person('mara')], outgoing_requests: []};
    await go('/u/mara');
    await page.locator('[data-act="accept"]').click(); await said(/friends now/);
    await page.locator('[data-act="unfriend"]').click(); await page.locator('#pf-ask button', {hasText: 'Keep'}).click();
    assert.equal(await page.locator('[data-act="unfriend"]').count(), 1);
    await page.locator('[data-act="unfriend"]').click(); await page.locator('#pf-ask button', {hasText: 'Remove'}).click(); await said(/removed/);
    w.fail = 'You can’t do that.'; await page.locator('[data-act="add"]').click(); await said(/can’t do that/);
    assert.deepEqual(w.sent.map(s => s[1]?.action || s[0]), ['POST', 'cancel', 'accept', 'DELETE', 'POST']);
  });
  await step('guest: sign in to add', async () => {
    world(state, 'guest'); await go('/u/mara');
    assert.equal(await page.locator('.acts a').getAttribute('href'), '/api/auth/start?next=%2Fu%2Fmara');
  });
  await step('no page, private page, server down', async () => {
    const w = world(state, 'visitor'); await go('/u/nobody'); assert.match(await text('h1'), /Nobody lives here/);
    w.profile.visibility = 'private'; await go('/u/mara'); assert.match(await text('h1'), /Nobody lives here/);
    state.down = true; await go('/u/mara'); assert.match(await text('h1'), /The lights are out/); state.down = false;
    const own = world(state, 'owner'); own.profile.visibility = 'private'; await go('/u/mara');
    assert.match(await text('.only'), /Only you can see this page/); assert.equal(await page.locator('.day li').count(), 3);
  });
  await step('one part missing does not take the page down', async () => {
    world(state, 'visitor');
    for (const p of ['achievements', 'activity', 'friends']) state.api['/api/profile/mara/' + p] = () => [500, {error: 'x'}];
    state.api['/api/arcade/stats/mara'] = () => [500, {error: 'x'}];
    await go('/u/mara');
    assert.equal(await text('.who h1'), 'Mara');
    assert.match(await text('.cel'), /cellar door is stuck/);
    for (const s of ['.games', '.late', '#friends']) assert.match(await text(s), /couldn’t fetch/);
    state.api['/api/profile/mara/achievements'] = {achievements: trophies()};
    await page.locator('[data-act="again"]').click(); await page.waitForSelector('.tr.mid');
  });
  await step('hostile text in every field stays text', async () => {
    for (const who of ['visitor', 'owner']) {
      const w = world(state, who), junk = {'<img src=x onerror=window.hacked=1>': 1};
      Object.assign(w.profile, {display_name: EVIL, tagline: EVIL, bio: `${EVIL} javascript:window.hacked=1 https://ok.example/" onmouseover="window.hacked=1 https://a:b@bad.example/ data:text/html,x`, theme: EVIL, avatar_url: 'javascript:window.hacked=1', banner_url: '/media/profiles/banners/x" onerror="window.hacked=1', created_at: EVIL});
      w.groups = [EVIL, '__proto__', junk]; w.playing = {game: EVIL, join: EVIL};
      w.trophies = [...trophies().map(t => ({...t, name: EVIL, description: EVIL, icon: '<b>x', rarity: EVIL, game_name: EVIL})), {...T('x', 'x', 'epic', 'constructor', 1), id: EVIL}, null, T('odd', EVIL, 'epic', '__proto__', 2)];
      w.games = [{...game('ludo', 4, 1, 3, 1), display_name: EVIL}, {...game(EVIL, 3, 1, 1, 1), display_name: EVIL}, null, {...game('__proto__', 1, 1, 1, 1), display_name: EVIL}];
      w.friends = [person('x', {username: EVIL, display_name: EVIL, avatar_url: 'https://bad.example/x.png', is_online: true}), null, {username: 5}];
      w.activity = [...['played_game', 'unlocked_achievement', 'created_thread', 'replied_thread', 'uploaded_file', 'reached_level', EVIL].map((t, i) => ({id: i, event_type: t, created_at: ago(1), metadata: {game: EVIL, result: EVIL, score: EVIL, achievement: EVIL, achievement_id: EVIL, title: EVIL, thread_id: EVIL, level: EVIL}})), {id: 1, event_type: 'played_game', created_at: ago(1), metadata: 'x'}, {id: 2, event_type: 'created_thread', created_at: ago(1), metadata: {title: EVIL, thread_id: 'javascript:1'}}];
      w.showcases = [{slot: 1, showcase_type: 'achievements', config: {shelf: [EVIL, 'ludo_wins_500', {}, 'zuma_complete', 'zuma_complete', null, 4, 5, 6], sky: EVIL}}, {slot: 2, showcase_type: 'favorite_games', config: {on: true, games: [EVIL, '__proto__', 'ludo', 'ludo']}}, {slot: 3, showcase_type: 'arcade_records', config: {on: true, game: EVIL}}, null];
      await go('/u/mara');
      assert.equal(await text('.who h1'), EVIL.trim());
      assert.deepEqual(await page.locator('#pg [data-t]').evaluateAll(l => l.map(e => e.dataset.t)), ['zuma_complete'], 'only earned trophies, once');
      assert.deepEqual(await page.locator('.about a').evaluateAll(l => l.map(a => [a.href, a.rel, a.target])), [['https://ok.example/', 'noopener nofollow ugc', '_blank']]);
      await page.locator('[data-act="cab"]').click(); await page.waitForSelector('.sf'); await page.locator('[data-b="zuma_complete"]').click(); await page.waitForSelector('.st'); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
      if (who !== 'owner') { await page.locator('[data-act="friends"]').first().click(); await page.waitForSelector('.lists'); await page.keyboard.press('Escape'); }
      if (who === 'owner') { await page.locator('[data-act="edit"]').click(); await page.waitForSelector('.etabs'); for (const t of ['words', 'hue', 'sky', 'shelf', 'wall', 'eyes']) { await page.locator('#pf-tab-' + t).click(); await delay(40); } } else { await page.locator('[data-act="menu"]').click(); }
      await delay(200);
      const found = await page.evaluate(() => [window.hacked, [...document.querySelectorAll('#pf *')].filter(e => e.tagName === 'SCRIPT' || [...e.attributes].some(a => /^on/i.test(a.name) || (/^(href|src|srcset)$/.test(a.name) && !/^(\/|blob:|https:\/\/ok\.example\/|#|$)/.test(a.value)))).map(e => e.outerHTML.slice(0, 120))]);
      assert.deepEqual(found, [null, []].map((x, i) => i ? x : undefined), who);
    }
  });
  await step('your own friends: one button, to the friends page, and a lost refresh never empties the street', async () => {
    const w = world(state, 'owner'), list = state.api['/api/profile/me/friends'], one = page.locator('#friends a[href="/friends/"]');
    const asks = (...l) => () => [200, {friends: w.friends, incoming_requests: l.map(n => person(n)), outgoing_requests: []}]; state.api['/api/profile/me/friends'] = asks();
    await page.goto('/u/mara'); await page.waitForSelector('#pg:not([aria-busy])'); assert.equal(await page.locator('.street .hs').count(), 2);
    assert.equal(await one.innerText(), 'Add friends'); assert.equal(await page.locator('#friends .head a, #friends .head button').count(), 1);
    state.api['/api/profile/me/friends'] = () => [500, {error: 'x'}];
    await page.evaluate(() => window.dispatchEvent(new Event('cartofia:friends-changed'))); await delay(300); assert.equal(await page.locator('.street .hs').count(), 2);
    await page.goto('about:blank'); await page.goto('/u/mara'); await page.waitForSelector('#pg:not([aria-busy])'); assert.equal(await one.innerText(), 'Open friends');
    state.api['/api/profile/me/friends'] = asks('zed', 'yan');
    await page.goto('about:blank'); await page.goto('/u/mara'); await page.waitForSelector('#pg:not([aria-busy])'); assert.equal(await one.innerText(), '2 requests');
    await one.click(); await page.waitForURL('**/friends/');
    state.api['/api/profile/me/friends'] = list;
    world(state, 'visitor'); await go('/u/mara'); assert.equal(await page.locator('#friends .head a, #friends .head button').innerText(), 'See all'); // somebody else's page keeps its window
  });
  await step('the page as you last saw it is there at once, signing out drops it, a private page is never kept', async () => {
    const w = world(state, 'owner'), kept = () => page.evaluate(() => Object.keys(sessionStorage).filter(k => k.startsWith('cartofia:page:')));
    await page.goto('/terms/'); await page.evaluate(() => sessionStorage.clear());
    await page.goto('/u/mara'); await page.waitForSelector('#pg:not([aria-busy])');
    assert.deepEqual(await kept(), ['cartofia:page:mara:mara']);
    w.profile.display_name = 'Marabella'; state.wait = 900; state.slow = 900;
    await page.goto('/u/mara', {waitUntil: 'domcontentloaded'});
    assert.equal(await page.locator('.who h1').textContent(), 'Mara'); assert.equal(await page.locator('.gone').count(), 0);
    await page.waitForSelector('#pg:not([aria-busy])'); assert.equal(await page.locator('.who h1').textContent(), 'Marabella');
    state.wait = 0; state.slow = 0;
    await page.evaluate(() => window.cartofiaSite.resetAccount(false)); assert.deepEqual(await kept(), []);
    w.profile.visibility = 'private'; await page.goto('/u/mara'); await page.waitForSelector('.only'); await page.goto('/terms/'); assert.deepEqual(await kept(), []);
  });
  await step('edit: live preview, only what changed is sent, order, and Save sends once', async () => {
    const w = world(state, 'owner'); await go('/u/mara#edit'); await page.waitForSelector('.etabs');
    await page.locator('#pf-tab-words').click(); await page.locator('#pf-e-name').fill('Mara Two');
    assert.equal(await page.locator('.who h1').textContent(), 'Mara Two'); assert.equal(w.sent.length, 0);
    await page.locator('#pf-tab-hue').click(); await page.locator('label:has([value="ocean"])').click();
    assert.equal(await page.evaluate(() => document.querySelector('#pf').style.getPropertyValue('--a1')), '#8fd0ff');
    await page.locator('#pf-tab-sky').click(); await page.locator('label:has([value="snow"])').click();
    await page.locator('#pf-tab-shelf').click(); await page.locator('[data-tg="auto"]').click(); await page.locator('.pc').nth(0).click(); await page.locator('[data-tro="ludo_first_win"]').click();
    assert.equal(await page.locator('.tr.left').getAttribute('data-t'), 'ludo_first_win');
    await page.locator('#pf-tab-wall').click(); await page.locator('[data-tg="favOn"]').click(); await page.locator('label:has([name="fav"][value="snake"])').click(); await page.locator('[data-tg="recOn"]').click(); await page.locator('label:has([name="rec"][value="snake"])').click();
    await page.locator('.ok').dblclick(); await said(/Saved/);
    assert.deepEqual(w.sent.map(s => s[0]), ['PUT', 'PUT']);
    assert.deepEqual(w.sent[0][1], {display_name: 'Mara Two', theme: 'ocean'});
    const by = Object.fromEntries(w.sent[1][1].showcases.map(s => [s.showcase_type, s.config]));
    assert.deepEqual(by.favorite_games, {on: true, games: ['snake']}); assert.deepEqual(by.arcade_records, {on: true, game: 'snake'});
    assert.equal(by.achievements.sky, 'snow'); assert.equal(by.achievements.shelf.length, 7); assert.equal(by.achievements.shelf[1], 'ludo_first_win');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'edit');
    assert.match(await text('.rec'), /104/); assert.equal(await page.locator('.s-snow').count(), 1);
  });
  await step('edit: a picture, a wrong file, a failed save, cancel and undo', async () => {
    const w = world(state, 'owner'); await go('/u/mara'); await page.locator('[data-act="edit"]').click(); await page.waitForSelector('.etabs');
    await page.locator('[name="picf"]').setInputFiles({name: 'a.txt', mimeType: 'text/plain', buffer: Buffer.from('x')}); assert.match(await text('.msg'), /PNG, JPG, GIF or WEBP/);
    await page.locator('[name="picf"]').setInputFiles({name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('not a picture')}); await page.locator('.msg', {hasText: /can’t open/}).waitFor();
    await page.locator('label:has([value="crown"])').click(); await page.locator('#pf-door img').waitFor();
    w.fail = 'Nope.'; await page.locator('.ok').click(); await page.locator('.msg', {hasText: /Nope. Your changes are still here/}).waitFor();
    w.fail = ''; await page.locator('.ok').click(); await said(/Saved/); assert.equal(await page.locator('#pf-door img').getAttribute('src'), '/media/profiles/avatars/new.webp');
    assert.deepEqual(w.sent, [['POST', 'file'], ['POST', 'file']]);
    await page.locator('[data-act="edit"]').click(); await page.waitForSelector('.etabs'); await page.locator('#pf-tab-eyes').click(); await page.locator('label:has([value="private"])').click();
    await page.keyboard.press('Escape'); await said(/Put back/); assert.equal(await page.locator('.only').count(), 0);
    await page.locator('#pf-toast button').click(); await page.locator('.only').waitFor(); await page.locator('.ok').click(); await said(/Saved/); assert.deepEqual(w.sent.at(-1), ['PUT', {visibility: 'private'}]);
    await page.locator('[data-act="edit"]').click(); await page.waitForSelector('.etabs'); await page.locator('#pf-tab-words').click(); await page.locator('#pf-e-name').fill(' '); await page.locator('.ok').click(); assert.ok(await page.locator('#pf-e-err').isVisible()); assert.equal(await page.evaluate(() => document.activeElement.id), 'pf-e-name');
  });
  await step('keyboard: menu, windows, tabs, turning', async () => {
    world(state, 'visitor'); await go('/u/mara');
    await page.locator('[data-act="menu"]').focus(); await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Copy link');
    await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => document.activeElement.dataset.act), 'menu');
    await page.locator('.tr.mid').focus(); await page.keyboard.press('Enter'); await page.waitForSelector('.st[role="slider"]');
    for (let i = 0; i < 9; i++) { await page.keyboard.press('Tab'); assert.ok(await page.evaluate(() => !!document.activeElement.closest('#pf-tro')), 'focus stays inside'); }
    await page.locator('.st').focus(); await delay(2300); const a = +await page.locator('.st').getAttribute('aria-valuenow'); await page.keyboard.press('ArrowRight'); await delay(150); assert.equal(+await page.locator('.st').getAttribute('aria-valuenow'), (a + 18) % 360);
    await page.keyboard.press('Escape'); assert.equal(await page.evaluate(() => document.activeElement.dataset.t), 'zuma_complete');
    world(state, 'owner'); await go('/u/mara'); await page.locator('[data-act="edit"]').click(); await page.waitForSelector('.etabs'); await page.keyboard.press('ArrowRight'); assert.equal(await page.evaluate(() => document.activeElement.id), 'pf-tab-words'); await page.keyboard.press('End'); assert.equal(await page.evaluate(() => document.activeElement.id), 'pf-tab-eyes');
  });
  await step('dragging turns a trophy, a tap opens it, a swipe down still scrolls', async () => {
    world(state, 'visitor'); await go('/u/mara');
    const view = s => page.evaluate(s => document.querySelector(s + ' .r')?.style.transform || '', s), touch = await ctx.newCDPSession(page);
    const swipe = async (s, dx, dy) => { const r = await page.locator(s).boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, p = k => [{x: x + dx * k, y: y + dy * k}];
      await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: p(0)}); for (let i = 1; i <= 10; i++) { await touch.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: p(i / 10)}); await delay(30); } await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await delay(300); };
    await swipe('.tr.mid', 60, 0); await page.waitForSelector('.tr.mid .r[data-ok]', {state: 'attached'}); await swipe('.tr.mid', 60, 0);
    assert.notEqual(await view('.tr.mid'), ''); assert.equal(await page.locator('dialog[open]').count(), 0);
    await swipe('.tr.mid', 0, -150); assert.ok(await page.evaluate(() => scrollY) > 40); assert.equal(await page.locator('dialog[open]').count(), 0);
    await page.locator('.tr.mid').tap().catch(() => page.locator('.tr.mid').click()); await page.waitForSelector('.st .r[data-ok]', {state: 'attached'}); await delay(2000);
    const before = await page.locator('.st').getAttribute('aria-valuenow'); await swipe('.st', 70, 0); await delay(1700); assert.notEqual(await page.locator('.st').getAttribute('aria-valuenow'), before); assert.equal(await page.locator('#pf-tro[open]').count(), 1);
  });
  await step('a trophy without a picture shows its icon, and progress is only what the server counted', async () => {
    world(state, 'owner'); await go('/u/mara'); assert.match(await text('.sum'), /Next: Dice Emperor|Next: Eternal Roller/);
    await page.locator('[data-act="cab"]').click(); await page.locator('[data-b="snake_games_50"] small', {hasText: '20 of 50 games'}).waitFor();
    await page.locator('[data-b="new_without_picture"]').scrollIntoViewIfNeeded(); await page.locator('[data-b="new_without_picture"] .emo').waitFor();
  });
  await step('reduced motion: nothing moves', async () => {
    await page.emulateMedia({reducedMotion: 'reduce'}); world(state, 'visitor'); await go('/u/mara'); await delay(300);
    assert.equal(await page.evaluate(() => document.getAnimations().filter(a => a.playState === 'running').length), 0); await page.emulateMedia({reducedMotion: null});
  });
  await step('/account/profile/ leads to the owner’s page, and /u/ too', async () => {
    world(state, 'owner');
    await page.goto('/account/profile/#friends'); await page.waitForURL('**/friends/');
    await page.goto('/u/'); await page.waitForURL('**/u/mara');
    world(state, 'guest'); await page.goto('/account/profile/'); await page.waitForURL(/\/account\/\?next=%2Faccount%2Fprofile%2F/);
    world(state, 'owner'); state.down = true; await page.goto('/account/profile/'); await page.locator('h1', {hasText: 'The lights are out'}).waitFor(); state.down = false;
    const passed = page.waitForRequest(r => r.isNavigationRequest() && /\/account\/\?discord=ok(#discord)?$/.test(r.url())); // the account page tidies the address as soon as it has read it
    await page.goto('/account/profile/?discord=ok'); await passed; await page.waitForURL(/\/account\/(\?discord=ok)?#discord$/);
  });
  await step('first load on a phone', async () => {
    const w = world(state, 'visitor'), fresh = await ctx.newPage(); w.online = true; await fresh.goto('/u/mara'); await fresh.waitForSelector('.tr.mid'); await delay(1500);
    const l = await fresh.evaluate(() => [...performance.getEntriesByType('navigation'), ...performance.getEntriesByType('resource')].map(e => [new URL(e.name).pathname, e.transferSize]).sort((a, b) => b[1] - a[1]));
    const kb = Math.round(l.reduce((s, x) => s + x[1], 0) / 1024);
    await fresh.waitForFunction(() => performance.getEntriesByType('resource').some(e => e.name.includes('/turn-s/')), null, {timeout: 15000}); // the best one turns once
    const sheet = await fresh.evaluate(() => performance.getEntriesByType('resource').filter(e => e.name.includes('/turn')).map(e => e.transferSize)); console.log('and', Math.round(sheet[0] / 1024), 'KB when the best trophy first turns by itself');
    if (process.env.WEIGHT) console.log(l.map(x => Math.round(x[1] / 102.4) / 10 + ' ' + x[0]).join('\n'));
    console.log(kb, 'KB in', l.length, 'requests'); assert.ok(kb < 500, kb + ' KB'); await fresh.close();
  });
  if (errors.length) problems.push(...new Set(errors));
  if (problems.length) throw Error(problems.length + ' problems\n' + problems.join('\n'));
  console.log('PASS profile');
}).catch(e => { console.error(e); process.exitCode = 1; });

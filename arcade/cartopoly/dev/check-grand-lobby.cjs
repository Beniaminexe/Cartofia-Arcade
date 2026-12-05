// Lobby: the board is a free choice under every style, and a match starts on Grand.
const assert = require('node:assert/strict');
const { startBrowser, waitFor } = require('./browser.cjs');
const { startStack } = require('./stack.cjs');
(async () => {
  const stack = await startStack({ seed: 19 });
  const browser = await startBrowser();
  try {
    const page = await browser.newPage();
    await page.call('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('cartopoly-how-to-play', 'seen');` });
    await page.resize(1280, 800);
    await page.navigate(`${stack.origin}/__dev/login/Stefan`);
    await waitFor(() => page.messages.some(({ type }) => type === 'welcome'), 'login');
    await page.click('#create-room');
    await waitFor(() => page.messages.some(({ type }) => type === 'room_update'), 'lobby');
    const last = () => [...page.messages].reverse().find(m => m.type === 'room_update');
    for (const preset of ['party', 'quick']) {
      await page.click(`.style-card[data-style="${preset}"]`);
      await waitFor(() => last()?.preset === preset, `${preset} preset`);
      await page.click('[name="board"][value="grand"] + span');
      await waitFor(() => last()?.settings.board === 'grand', `${preset}: grand board`);
      const room = last();
      assert.equal(room.preset, preset, 'choosing the board keeps the style');
      assert.equal(room.title_count, 22);
      const ui = await page.evaluate(`({ edited: !document.querySelector('.rules-edited').hidden,
        checked: document.querySelector('[name="board"]:checked').value,
        titles: document.querySelector('[data-rule="dealt_properties"] [data-help]').textContent,
        summary: document.querySelector('#rules-summary').textContent })`);
      assert.equal(ui.edited, false, 'not marked as edited');
      assert.equal(ui.checked, 'grand');
      assert.match(ui.titles, / of 22 left/);
      assert.match(ui.summary, /Grand 40/);
      console.log(`PASS ${preset} + Grand: preset kept, 22 titles, summary "${ui.summary}"`);
      await page.click('[name="board"][value="compact"] + span');
      await waitFor(() => last()?.settings.board === 'compact', 'back to compact');
    }
    // A custom edit keeps the board choice, then start on Grand.
    await page.click('[name="board"][value="grand"] + span');
    await waitFor(() => last()?.settings.board === 'grand', 'grand again');
    await page.click('.rule-switch:has([name="speed_die"]) .switch');
    await waitFor(() => last()?.preset === 'custom' && last()?.settings.board === 'grand', 'custom keeps grand');
    console.log('PASS custom edit keeps the Grand board');
    await page.click('[data-add-bot="1"]');
    await waitFor(() => last()?.seats?.[1]?.kind === 'bot', 'bot');
    await page.click('#start-match');
    const start = await waitFor(() => page.messages.find(({ type }) => type === 'match_start'), 'start');
    assert.equal(start.board.spaces.length, 40);
    await page.wait('document.querySelectorAll(".square").length === 40', 'grand board');
    assert.deepEqual(page.exceptions, []);
    console.log('PASS match starts on Grand with 40 spaces and no page errors');
  } finally { await browser.close(); await stack.close(); }
})().catch(e => { console.error(e); process.exit(1); });

// Uses the real game clients on loopback and the pre-refactor Ludo renderer for comparison.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { mkdirSync, writeFileSync } = require('node:fs');
const { createServer } = require('node:http');
const { join, resolve, extname } = require('node:path');
const { startBrowser } = require('./browser.cjs');
const { startStack } = require('./stack.cjs');

const arcade = resolve(__dirname, '../../..');
const api = resolve(arcade, '../api');
const before = '6ec5c06e5616523dba120bca9c9a31469cc94649';
const ludoDemo = '/arcade/ludo/dev/render-demo.html?shot=1';
const cartopolyDemo = '/arcade/cartopoly/dev/throwables-demo.html';
const steps = [0, 150, 300, 600, 1200];
const width = 1024;
const height = 720;
const oldFlight = '.lr-throw';
const flight = '.throwables-flight';
const effect = '.throwables-effect';
const output = process.env.CARTOPOLY_SCREENSHOTS_DIR
  ? join(process.env.CARTOPOLY_SCREENSHOTS_DIR, 'throws')
  : join(__dirname, 'shots/live/v4/game/throws');

async function openBaseline() {
  const files = new Map();
  const mime = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
  const server = createServer((request, response) => {
    const pathname = new URL(request.url, 'http://127.0.0.1').pathname;
    if (!/^\/arcade\/ludo\/(?:[\w-]+\/)*[\w.-]+$/.test(pathname) || !mime[extname(pathname)]) {
      response.writeHead(404).end();
      return;
    }
    try {
      if (!files.has(pathname)) {
        files.set(pathname, execFileSync('git', ['show', `${before}:${pathname.slice(1)}`],
          { cwd: arcade, stdio: ['ignore', 'pipe', 'ignore'], windowsHide: true }));
      }
      response.writeHead(200, { 'Content-Type': mime[extname(pathname)] + '; charset=utf-8' }).end(files.get(pathname));
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((ready, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', ready);
  });
  return {
    origin: `http://127.0.0.1:${server.address().port}`,
    close: () => new Promise(resolve => server.close(resolve)),
  };
}

async function prepareLudo(page, origin) {
  await page.resize(width, height);
  await page.navigate(origin + ludoDemo);
  await page.wait('window.demo && r.L && r.pods[1]?._p.avw.getBoundingClientRect().width > 0', 'Ludo renderer');
  await page.evaluate('document.fonts.ready.then(() => true)');
}

async function prepareCartopoly(page, origin) {
  const { login, createRoom, waitMessage } = require('./check-live.cjs');
  await login(page, origin, 'Throw Frames');
  await page.evaluate(`localStorage.setItem('cartopoly-how-to-play', 'seen')`);
  await createRoom(page);
  await page.click('[data-add-bot="1"]');
  await waitMessage(page, message => message.can_start, 'throw fixture bot added');
  await page.click('#start-match');
  const match = await waitMessage(page, message => message.type === 'match_start', 'throw fixture match start');
  await page.wait("document.querySelectorAll('.board-piece:not([hidden])').length === 2");
  if (await page.evaluate("document.querySelector('.piece-intro:not([hidden])')?.checkVisibility()")) {
    await page.click('.piece-intro');
  }
  await page.resize(width, height);
  await page.evaluate(`(() => {
    const fixture = ${JSON.stringify(match)};
    fixture.state.players[0].position = 0;
    fixture.state.players[1].position = 8;
    cartopolyGame.render(fixture, fixture.board);
    const picker = document.getElementById('board-palette');
    picker.value = 'tabletop';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
  })()`);
  await settle(page);
}

async function settle(page) {
  await page.evaluate(`(async () => {
    await document.fonts.ready;
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  })()`);
}

// Sample CSS and Web Animations at named points on the timeline. Finishing flight
// runs the real impact handler, which creates its own animations at impact time.
function installClock(start, selector) {
  const nativeAnimate = Element.prototype.animate;
  const nativeRandom = Math.random;
  const animations = [];
  let seed = 36;
  let clock = 0;
  Math.random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  Element.prototype.animate = function (...args) {
    const animation = nativeAnimate.apply(this, args);
    animation.pause();
    animation.currentTime = 0;
    animations.push({ animation, start: clock });
    return animation;
  };
  const handle = start();
  const element = document.querySelector(selector);
  const initial = animations.find(({ animation }) => animation.effect.target === element).animation;
  const duration = initial.effect.getTiming().duration;
  const keyframes = initial.effect.getKeyframes();
  window.throwClock = {
    async seek(ms) {
      if (clock < duration && ms >= duration) {
        clock = duration;
        initial.finish();
        await initial.finished;
        await new Promise(done => setTimeout(done, 0));
      }
      clock = ms;
      for (const { animation, start } of animations) {
        if (!animation.effect.target.isConnected) continue;
        const end = animation.effect.getComputedTiming().endTime;
        animation.currentTime = Math.min(ms - start, end);
      }
    },
    timings() {
      return animations.map(({ animation, start }) => {
        const { duration, delay, easing } = animation.effect.getTiming();
        return { start, duration, delay, easing };
      }).sort((a, b) => a.start - b.start || a.duration - b.duration || a.delay - b.delay);
    },
    restore() {
      Element.prototype.animate = nativeAnimate;
      Math.random = nativeRandom;
      for (const { animation } of animations) animation.cancel();
      handle?.cancel?.();
      const effects = '.lr-throw, .lr-splat, .lr-impact, .lr-p, .lr-ring, .throwables-effect';
      document.querySelectorAll(effects).forEach(node => node.remove());
      delete window.throwClock;
    },
  };
  return { duration, keyframes, art: element.innerHTML };
}

function combineFrames(frames, width, height, item, ms) {
  return Promise.all(frames.map(async (frame) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + frame;
    await img.decode();
    return img;
  })).then(images => {
    const headings = ['Ludo · original', 'Ludo · shared', 'Cartopoly · shared'];
    const canvas = document.createElement('canvas');
    canvas.width = width * images.length;
    canvas.height = height + 36;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#101522';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#f4f2ee';
    ctx.font = '600 15px system-ui';
    images.forEach((img, index) => {
      const x = index * width;
      ctx.fillText(`${headings[index]} · ${item} · ${ms} ms`, x + 16, 23);
      ctx.drawImage(img, x, 36, width, height);
    });
    const left = ctx.getImageData(0, 36, width, height).data;
    const right = ctx.getImageData(width, 36, width, height).data;
    let pixels = 0;
    for (let i = 0; i < left.length; i += 4) {
      if (Math.abs(left[i] - right[i]) > 12 ||
          Math.abs(left[i + 1] - right[i + 1]) > 12 ||
          Math.abs(left[i + 2] - right[i + 2]) > 12) pixels++;
    }
    return { png: canvas.toDataURL().split(',')[1], diff: pixels / (width * height) };
  });
}

function getServerIds() {
  return JSON.parse(execFileSync(process.env.CARTOPOLY_PYTHON ||
    join(api, process.platform === 'win32' ? '.venv/Scripts/python.exe' : '.venv/bin/python'),
  ['-c', 'import json; from throwables import THROW_ITEMS; print(json.dumps(list(THROW_ITEMS)))'],
  { cwd: api, encoding: 'utf8', windowsHide: true }));
}

async function checkThrowables({ verifyOnly = false } = {}) {
  const browser = await startBrowser();
  let stack;
  let baseline;
  try {
    stack = await startStack({ seed: 19 });
    baseline = await openBaseline();
    const oldLudo = await browser.newPage();
    const ludo = await browser.newPage();
    const cartopoly = await browser.newPage();
    const demo = await browser.newPage();
    await Promise.all([
      prepareLudo(oldLudo, baseline.origin),
      prepareLudo(ludo, stack.origin),
      prepareCartopoly(cartopoly, stack.origin),
      demo.navigate(stack.origin + cartopolyDemo),
    ]);
    const items = await demo.wait('window.Throwables?.items.map(item => item.id)', 'standalone throwable registry');
    assert.equal(new Set(items).size, items.length, 'Client IDs are unique');
    assert.deepEqual([...items].sort(), getServerIds().sort(), 'Client and API IDs match');
    await demo.click('#sound');
    await demo.click('[data-item="potato"]');
    await demo.wait(`document.querySelector('${flight}')`, 'standalone flight');
    await demo.wait(`document.querySelector('.throwables-impact')`, 'standalone potato bonk');

    if (!verifyOnly) mkdirSync(output, { recursive: true });
    const pages = [oldLudo, ludo, cartopoly];
    let maxDelta = 0;
    let maxFrameDiff = 0;
    let ludoMs;
    let cartopolyMs;
    for (const item of items) {
      const id = JSON.stringify(item);
      const ludoStart = `() => {
        r.opts.sound = false;
        r.setState(demo.D.scenarios['throw_' + ${id}].state);
        return r.throwItem(1, 0, ${id});
      }`;
      const cartopolyStart = `() => cartopolySocial.receiveThrow(0, 1, ${id}, { sound: false })`;
      const captures = [[oldLudo, ludoStart, oldFlight], [ludo, ludoStart, flight], [cartopoly, cartopolyStart, flight]];
      const [original, migrated, cart] = await Promise.all(captures.map(([page, start, selector]) =>
        page.evaluate(`(${installClock})(${start}, ${JSON.stringify(selector)})`)));
      assert.equal(migrated.art, original.art, `${item} flies with the original Ludo art`);
      assert.equal(cart.art, original.art, `${item} flies with the same art in Cartopoly`);
      assert.deepEqual(migrated.keyframes, original.keyframes, `${item} follows the same Ludo trajectory`);
      const cartDelta = Math.abs(original.duration - cart.duration) / original.duration;
      assert.ok(cartDelta <= .10, `${item} Cartopoly flight timing delta ${(cartDelta * 100).toFixed(2)}%`);
      ludoMs = original.duration;
      cartopolyMs = cart.duration;
      for (const ms of steps) {
        await Promise.all(pages.map(page => page.evaluate(`throwClock.seek(${ms})`)));
        if (verifyOnly) continue;
        const frames = await Promise.all(pages.map(page => page.screenshot()));
        const { png, diff } = await demo.evaluate(`(${combineFrames})(${JSON.stringify(frames)}, ${width}, ${height}, ${id}, ${ms})`);
        writeFileSync(join(output, `${item}-${ms}.png`), Buffer.from(png, 'base64'));
        maxFrameDiff = Math.max(maxFrameDiff, diff);
      }
      const [oldTimes, newTimes] = await Promise.all([oldLudo, ludo].map(page => page.evaluate('throwClock.timings()')));
      assert.equal(newTimes.length, oldTimes.length, `${item} has the same Ludo animation count through impact`);
      for (const [index, oldTime] of oldTimes.entries()) {
        const newTime = newTimes[index];
        const delta = Math.abs(oldTime.duration - newTime.duration) / oldTime.duration;
        assert.equal(newTime.delay, oldTime.delay, `${item} effect delay`);
        assert.equal(newTime.easing, oldTime.easing, `${item} effect easing`);
        assert.ok(delta <= .10, `${item} Ludo timing delta ${(delta * 100).toFixed(2)}%`);
        maxDelta = Math.max(maxDelta, delta);
      }
      await Promise.all(pages.map(async page => {
        await page.evaluate('throwClock.restore()');
        await page.wait(`!document.querySelector('${oldFlight}, ${effect}')`, 'effects clean up before the next throw');
      }));
    }
    if (!verifyOnly) assert.ok(maxFrameDiff < 0.02, 'Original and shared Ludo differ in under 2% of sampled pixels');
    await checkMotionAndLayouts(cartopoly, items);
    for (const page of [...pages, demo]) assert.deepEqual(page.exceptions, []);
    console.log(`PASS ${items.length} throwable IDs, ${items.length * steps.length} frame comparisons, ` +
      `Ludo ${ludoMs.toFixed(1)} ms, Cartopoly ${cartopolyMs.toFixed(1)} ms in capture geometry, ` +
      `Ludo timing delta ${(100 * maxDelta).toFixed(2)}%` +
      (verifyOnly ? '' : `, Ludo changed pixels ≤ ${(100 * maxFrameDiff).toFixed(2)}%`));
  } finally {
    await browser.close();
    await Promise.all([baseline?.close(), stack?.close()]);
  }
}

async function checkMotionAndLayouts(page, items) {
  for (const [w, h] of [[1280, 800], [390, 844], [915, 412]]) {
    await page.resize(w, h, w < 1000);
    await settle(page);
    const results = await page.evaluate(`(async () => {
      const potato = cartopolySocial.receiveThrow(0, 1, 'potato', { sound: false });
      const egg = cartopolySocial.receiveThrow(1, 0, 'egg', { sound: false });
      const effects = [...document.querySelectorAll('${flight}')];
      const visible = effects.map(node => {
        const rect = node.getBoundingClientRect();
        return rect.width > 0 && rect.left < innerWidth && rect.right > 0 &&
          rect.top < innerHeight && rect.bottom > 0 && getComputedStyle(node).pointerEvents === 'none';
      });
      const layer = effects[0]?.parentElement;
      const underSheets = Number(getComputedStyle(layer).zIndex) <
        Number(getComputedStyle(document.querySelector('#overlay')).zIndex);
      await potato.landed;
      const shake = selector => document.querySelector(selector).getAnimations().some(a =>
        a.effect.getKeyframes().some(frame => frame.transform?.includes('rotate(-7deg)')));
      const reactions = [
        shake('.board-piece[data-social-piece="1"]'),
        shake('.player[data-social-player="1"]'),
      ];
      await Promise.all([potato.finished, egg.finished]);
      return { visible, underSheets, reactions };
    })()`);
    assert.deepEqual(results, { visible: [true, true], underSheets: true, reactions: [true, true] },
      `overlapping flights, layering and target reactions in ${w}×${h}`);
    await page.wait(`!document.querySelector('${effect}')`, 'overlapping flights clear themselves');
  }
  const movingTarget = await page.evaluate(`(async () => {
    const throwPlayback = cartopolySocial.receiveThrow(0, 1, 'egg', { sound: false });
    // Keep the four hops inside the flight so the impact has a new destination.
    const speed = globalThis.cartopolyTestSpeed;
    globalThis.cartopolyTestSpeed = .25;
    try {
      await cartopolyGame.play([{ type: 'moved', seat: 1, origin: 8, destination: 12 }],
        true, new AbortController().signal, () => {});
    } finally {
      globalThis.cartopolyTestSpeed = speed;
    }
    await throwPlayback.landed;
    const pawn = document.querySelector('.board-piece[data-social-piece="1"]');
    const mark = document.querySelector('.throwables-splat[data-item="egg"]');
    const rect = pawn.getBoundingClientRect();
    const layer = mark.parentElement.getBoundingClientRect();
    const radius = parseFloat(mark.style.width) / 2;
    return [pawn.dataset.pieceSpace, Math.hypot(
      layer.x + parseFloat(mark.style.left) + radius - rect.x - rect.width / 2,
      layer.y + parseFloat(mark.style.top) + radius - rect.y - rect.height / 2)];
  })()`);
  assert.equal(movingTarget[0], '12', 'The bot moved during the throw');
  assert.ok(movingTarget[1] < 3, `The egg hits within 3px of the moved bot (${movingTarget[1].toFixed(2)}px)`);
  await page.wait(`!document.querySelector('${effect}')`, 'the bot impact clears itself');
  await page.call('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  for (const item of items) {
    const playback = await page.evaluate(`(async () => {
      const mark = new Promise(done => {
        const observer = new MutationObserver(() => {
          const nodes = [...document.querySelectorAll('${effect}')];
          if (nodes.length) {
            observer.disconnect();
            done(nodes.map(node => ({ classes: node.className, length: node.getAnimations().length })));
          }
        });
        observer.observe(document.body, { subtree: true, childList: true });
      });
      cartopolySocial.receiveThrow(0, 1, ${JSON.stringify(item)}, { sound: false });
      return Promise.race([mark, new Promise(done => setTimeout(() => done([]), 1000))]);
    })()`);
    assert.equal(playback.length, 1, `${item} has a single reduced-motion mark`);
    assert.ok(!playback[0].classes.includes('flight'), `${item} has no reduced-motion flight`);
    await page.wait(`!document.querySelector('${effect}')`, `${item} mark clears`);
  }
  const mixer = await page.evaluate(`(async () => {
    const previous = cartopolySfx.muted;
    const play = muted => {
      cartopolySfx.setMuted(muted);
      return new Promise(done => cartopolySocial.receiveThrow(0, 1, 'potato', {
        sound: cue => done(cartopolySfx.play(cue)),
      }));
    };
    try { return [await play(false), await play(true)]; }
    finally { cartopolySfx.setMuted(previous); }
  })()`);
  assert.deepEqual(mixer, [true, false], 'Animation cues respect Cartopoly mute');
  console.log(`PASS standalone demo, concurrent throws and reactions in three layouts, moving bot target, ${items.length} reduced-motion marks, and mute`);
}

if (require.main === module) {
  checkThrowables({ verifyOnly: process.argv.includes('--verify-only') }).catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

module.exports = { checkThrowables };

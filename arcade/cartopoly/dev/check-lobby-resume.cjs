// Exercise both real clients and the real WebSocket API on loopback.
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { startBrowser, waitFor } = require('./browser.cjs');
const { startStack } = require('./stack.cjs');

const shortGrace = 3;
const graceEnv = 'CARTOPOLY_DEV_LOBBY_GRACE_SECONDS';
const games = [
  {
    name: 'Ludo', path: '/arcade/ludo/', create: '#btnCreate', copy: '#btnCopyInvite',
    inviteParam: 'room', code: '#roomCode', host: '.seat-card.mine .tag-host',
    resumeKey: 'cartofia_ludo_resume',
    home: 'document.body.dataset.screen === "home"',
    reconnectNotice: 'document.querySelector("#netBanner").checkVisibility() && /reconnecting/i.test(document.querySelector("#netBannerText").textContent)',
    guestNotice: seat => `#seatGrid .seat-card:nth-child(${seat + 1}) .ready-pill`,
    connected: seat => !seat.reconnecting,
    expiredNotice: '/Room closed/i.test(document.querySelector("#toastHost").textContent)',
  },
  {
    name: 'Cartopoly', path: '/arcade/cartopoly/', create: '#create-room', copy: '#copy-invite',
    inviteParam: 'join', code: '#room-code', host: '#start-match:not([hidden])',
    resumeKey: 'cartopoly-seat',
    home: 'document.querySelector("#create-room")?.checkVisibility()',
    reconnectNotice: '/rejoining|reconnecting/i.test(document.querySelector("#connection-status").textContent)',
    guestNotice: seat => `[data-seat="${seat}"] .seat-name small`,
    connected: seat => seat.connected,
  },
];

const instrumentation = `(() => {
  // Capture the URL passed to the real Copy handler without touching the OS clipboard.
  if (navigator.clipboard) Object.defineProperty(navigator.clipboard, 'writeText', {
    value: async text => { window.copiedInvite = text; },
  });
  // CDP offline blocks new sockets. Explicitly close the active game socket too,
  // since Chromium can keep an established loopback socket alive while offline.
  const NativeWebSocket = window.WebSocket;
  window.WebSocket = class extends NativeWebSocket {
    constructor(...args) {
      super(...args);
      window.lobbyTestSocket = this;
    }
  };
})()`;

async function startWithGrace(seconds) {
  const previous = process.env[graceEnv];
  if (seconds) process.env[graceEnv] = String(seconds);
  else delete process.env[graceEnv];
  try {
    return await startStack();
  } finally {
    if (previous === undefined) delete process.env[graceEnv];
    else process.env[graceEnv] = previous;
  }
}

function frame(page, description, matches, after = 0) {
  return waitFor(() => {
    assert.deepEqual(page.exceptions, [], 'Uncaught browser errors');
    return page.messages.slice(after).find(matches);
  }, description);
}

function roomFrame(page, description, matches = () => true, after = 0) {
  return frame(page, description, message => message.type === 'room_update' && matches(message), after);
}

function visible(selector) {
  return `document.querySelector(${JSON.stringify(selector)})?.checkVisibility()`;
}

async function login(page, origin, name) {
  await page.resize(390, 844, true);
  await page.call('Page.addScriptToEvaluateOnNewDocument', { source: instrumentation });
  await page.navigate(`${origin}/__dev/login/${name}`);
  const welcome = await frame(page, `${name} welcome`, message => message.type === 'welcome');
  assert.equal(welcome.name, name);
  await page.wait(`location.pathname === '/arcade/cartopoly/' && ${visible('#create-room')}`, `${name} signed in`);
}

async function setup(host, guest, origin, game) {
  const hostName = `${game.name}Host`;
  const guestName = `${game.name}Guest`;
  await Promise.all([login(host, origin, hostName), login(guest, origin, guestName)]);
  if (game.name === 'Ludo') {
    await host.navigate(`${origin}${game.path}`);
    await host.wait(`location.pathname === '${game.path}' && document.readyState === 'complete'`, 'loaded Ludo home');
    await host.evaluate(`Promise.all(document.querySelector('#screenHome').getAnimations().map(animation => animation.finished))`);
  }
  await host.click(game.create);
  const initial = await roomFrame(host, 'host creates lobby');
  const { code, you_seat: hostSeat, seat_token: token } = initial;
  assert.match(code, /^[A-Z0-9]+$/);
  assert.equal(initial.host_seat, hostSeat);
  assert.equal(initial.seats[hostSeat].name, hostName);
  assert.ok(token, 'Host receives a resume credential');
  await host.wait(`JSON.parse(sessionStorage.getItem('${game.resumeKey}'))?.room_code === ${JSON.stringify(code)}`,
    'lobby resume is stored in the tab');
  await host.click(game.copy);
  const link = await host.wait('window.copiedInvite', 'copied invite URL');
  const url = new URL(link);
  assert.equal(url.origin, origin);
  assert.equal(url.pathname, game.path);
  assert.equal(url.searchParams.get(game.inviteParam), code);

  await guest.navigate(link);
  const joined = await roomFrame(guest, 'guest joins from copied invite', room => room.code === code);
  const guestSeat = joined.you_seat;
  assert.notEqual(guestSeat, hostSeat);
  assert.equal(joined.seats[guestSeat].name, guestName);
  await roomFrame(host, 'host sees the invited guest', room => room.seats[guestSeat]?.name === guestName);
  return { code, hostSeat, token, hostName, guestSeat, guestName, link };
}

async function network(page, offline) {
  await page.call('Network.emulateNetworkConditions', {
    offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1,
  });
  await page.wait(`navigator.onLine === ${!offline}`, offline ? 'offline emulation' : 'online emulation');
}

async function takeOffline(page) {
  assert.equal(await page.evaluate('window.lobbyTestSocket?.readyState'), 1);
  await network(page, true);
  await page.evaluate('if (window.lobbyTestSocket?.readyState === WebSocket.OPEN) window.lobbyTestSocket.close()');
}

async function disconnect(host, guest, game, table) {
  const mark = guest.messages.length;
  await takeOffline(host);
  await roomFrame(guest, 'guest receives reserved host seat', room => room.code === table.code &&
    room.seats[table.hostSeat] && !game.connected(room.seats[table.hostSeat]), mark);
  await guest.wait(`(() => {
    const status = document.querySelector(${JSON.stringify(game.guestNotice(table.hostSeat))});
    return status?.checkVisibility() && /reconnecting/i.test(status.textContent);
  })()`, 'guest sees the host reconnecting');
  await host.wait(game.reconnectNotice, 'host sees a reconnecting notice');
  assert.ok(!await host.evaluate(game.home), 'Host stays in the lobby during reconnect');
}

async function checkRecovery(host, guest, game, table) {
  await disconnect(host, guest, game, table);
  await delay(20_000);
  assert.equal(await host.evaluate('navigator.onLine'), false);
  const hostMark = host.messages.length;
  const guestMark = guest.messages.length;
  await network(host, false);
  const restored = await roomFrame(host, 'host resumes the lobby', room => room.code === table.code, hostMark);
  assert.deepEqual([restored.you_seat, restored.host_seat, restored.seat_token], [table.hostSeat, table.hostSeat, table.token]);
  assert.equal(restored.seats[table.hostSeat].name, table.hostName);
  assert.equal(restored.seats[table.guestSeat].name, table.guestName);
  assert.ok(game.connected(restored.seats[table.guestSeat]));
  await roomFrame(guest, 'guest receives the restored host', room => room.code === table.code &&
    room.host_seat === table.hostSeat && room.seats[table.hostSeat] && game.connected(room.seats[table.hostSeat]), guestMark);
  await guest.wait(`(() => {
    const status = document.querySelector(${JSON.stringify(game.guestNotice(table.hostSeat))});
    return status?.checkVisibility() && !/reconnecting/i.test(status.textContent);
  })()`, 'guest sees the host return to normal');
  await host.wait(`${visible(game.host)} && document.querySelector('${game.code}')?.textContent === ${JSON.stringify(table.code)}`,
    'same room code and host controls');
  await host.evaluate('delete window.copiedInvite');
  await host.click(game.copy);
  assert.equal(await host.wait('window.copiedInvite', 'copy the resumed invite'), table.link);
  console.log(`PASS ${game.name} retained host, guest, room code and copied invite across 20 seconds offline`);
}

async function checkExpiry(host, guest, game, table) {
  await disconnect(host, guest, game, table);
  const guestMark = guest.messages.length;
  await delay((shortGrace + 1) * 1000);
  await roomFrame(guest, 'guest takes over after host grace expires', room => room.code === table.code &&
    room.host_seat === table.guestSeat && !room.seats[table.hostSeat], guestMark);
  await guest.wait(visible(game.host), 'remaining player has host controls');

  const hostMark = host.messages.length;
  await network(host, false);
  await frame(host, 'expired host resume is rejected', message => message.type === 'error' && message.code === 'resume_failed', hostMark);
  await host.wait(`(${game.home}) && !sessionStorage.getItem('${game.resumeKey}')`, 'former host leaves the lobby and clears resume after expiry');
  if (game.expiredNotice) await host.wait(game.expiredNotice, 'former host sees the expiry notice');

  await takeOffline(guest);
  await guest.wait(game.reconnectNotice, 'last player sees a reconnecting notice');
  await delay((shortGrace + 1) * 1000);
  const guestResumeMark = guest.messages.length;
  await network(guest, false);
  await frame(guest, 'last player’s resume is rejected', message => message.type === 'error' && message.code === 'resume_failed', guestResumeMark);
  await guest.wait(game.home, 'last player returns home after expiry');
  const unopened = host.messages.length;
  await host.navigate(table.link);
  await frame(host, 'empty room is closed and rejects its old invite', message =>
    message.type === 'error' && message.code === 'room_not_found', unopened);
  console.log(`PASS ${game.name} transferred host on expiry and closed the room when the last seat expired`);
}

async function run(browser, seconds, check) {
  const stack = await startWithGrace(seconds);
  try {
    for (const game of games) {
      const [host, guest] = await Promise.all([browser.newPage(), browser.newPage()]);
      try {
        const table = await setup(host, guest, stack.origin, game);
        await check(host, guest, game, table);
      } catch (error) {
        throw new Error(`${game.name}: ${error.message}`, { cause: error });
      } finally {
        await Promise.all([host.dispose(), guest.dispose()]);
      }
    }
  } finally {
    await stack.close();
  }
}

async function main() {
  const browser = await startBrowser();
  try {
    await run(browser, undefined, checkRecovery);
    await run(browser, shortGrace, checkExpiry);
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });

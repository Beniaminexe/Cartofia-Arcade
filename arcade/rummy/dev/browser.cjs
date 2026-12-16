const { spawn } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const browserPath = process.env.CHROMIUM_PATH || [
  ...[process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA].filter(Boolean)
    .flatMap((dir) => [join(dir, 'Google', 'Chrome', 'Application', 'chrome.exe'), join(dir, 'Microsoft', 'Edge', 'Application', 'msedge.exe')]),
  '/usr/bin/chromium', '/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].find(existsSync);

async function waitFor(read, description, timeout = 8000) {
  const expires = Date.now() + timeout;
  do {
    const result = await read();
    if (result) return result;
    await delay(25);
  } while (Date.now() < expires);
  throw new Error(`Timed out waiting for ${description}`);
}

async function startBrowser() {
  if (!browserPath || !existsSync(browserPath)) throw new Error('Install Chrome, Edge or Chromium, or set CHROMIUM_PATH.');
  const data = join(__dirname, '.devdata');
  mkdirSync(data, { recursive: true });
  const profile = mkdtempSync(join(realpathSync(data), 'browser-'));
  const child = spawn(browserPath, ['--headless', '--disable-gpu', '--disable-background-networking',
    ...(process.platform === 'win32' ? ['--in-process-gpu'] : []),
    '--disable-component-update', '--disable-sync', '--no-first-run', '--no-default-browser-check',
    '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=127.0.0.1;localhost',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost', '--remote-debugging-pipe',
    `--user-data-dir=${profile}`, ...(process.env.CHROMIUM_NO_SANDBOX === '1' ? ['--no-sandbox'] : []), 'about:blank'],
  { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'], windowsHide: true });
  const pending = new Map();
  const listeners = new Map();
  let id = 0;
  let buffer = '';
  let diagnostic = '';
  let failure;
  const closed = new Promise((done) => child.once('close', done));
  function fail(error) {
    failure = error;
    for (const request of pending.values()) request.reject(error);
    pending.clear();
  }
  child.on('error', fail);
  child.stdio[3].on('error', fail);
  child.stderr.on('data', (chunk) => { diagnostic = (diagnostic + chunk).slice(-4000); });
  child.once('exit', (code) => fail(new Error(`Chromium exited (${code}). ${diagnostic}`)));
  child.stdio[4].setEncoding('utf8').on('data', (chunk) => {
    buffer += chunk;
    let end;
    while ((end = buffer.indexOf('\0')) >= 0) {
      const message = JSON.parse(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      if (!message.id) {
        listeners.get(message.sessionId)?.(message.method, message.params);
        continue;
      }
      const request = pending.get(message.id);
      if (!request) continue;
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
  });

  async function send(method, params = {}, sessionId) {
    if (failure) throw failure;
    const requestId = ++id;
    const promise = new Promise((resolve, reject) => pending.set(requestId, { resolve, reject }));
    const timeout = setTimeout(() => pending.get(requestId)?.reject(new Error(`Chromium timed out at ${method}`)), 15000);
    child.stdio[3].write(JSON.stringify({ id: requestId, method, params, sessionId }) + '\0');
    try { return await promise; }
    finally { clearTimeout(timeout); pending.delete(requestId); }
  }

  async function close() {
    const timeout = setTimeout(() => child.kill(), 3000);
    await send('Browser.close').catch(() => {});
    await closed;
    clearTimeout(timeout);
    rmSync(profile, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 });
  }

  async function newPage() {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const call = (method, params) => send(method, params, sessionId);
    const messages = [];
    const exceptions = [];
    listeners.set(sessionId, (method, params) => {
      if (method === 'Network.webSocketFrameReceived' && params.response.opcode === 1) {
        messages.push(JSON.parse(params.response.payloadData));
      }
      if (method === 'Runtime.exceptionThrown') {
        exceptions.push(params.exceptionDetails.exception?.description || params.exceptionDetails.text);
      }
      if (method === 'Runtime.consoleAPICalled' && ['error', 'assert'].includes(params.type)) {
        exceptions.push(params.args.map(arg => arg.value ?? arg.description).join(' '));
      }
      if (method === 'Log.entryAdded' && params.entry.level === 'error') {
        exceptions.push(params.entry.text + ' ' + (params.entry.url || ''));
      }
    });
    await Promise.all([call('Network.enable'), call('Page.enable'), call('Runtime.enable'), call('Log.enable')]);
    const evaluate = async (expression) => {
      const { result, exceptionDetails } = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(result.description || exceptionDetails.text);
      return result.value;
    };
    const wait = (expression, description = expression, timeout) => waitFor(async () => {
      try { return await evaluate(expression); }
      catch (error) {
        if (!error.message.includes('context was destroyed')) throw error;
        return false;
      }
    }, description, timeout);
    const navigate = async (url) => {
      const result = await call('Page.navigate', { url });
      if (result.errorText) throw new Error(result.errorText);
    };
    const resize = (width, height, mobile = false) => call('Emulation.setDeviceMetricsOverride', {
      width, height, mobile, deviceScaleFactor: 1,
      screenOrientation: { type: width < height ? 'portraitPrimary' : 'landscapePrimary', angle: width < height ? 0 : 90 },
    });
    const screenshot = async () => (await call('Page.captureScreenshot', { format: 'png' })).data;
    async function click(selector, timeout) {
      const point = await wait(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el || el.disabled || !el.getClientRects().length) return false;
        el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        const r = el.getBoundingClientRect();
        const x = Math.round(r.left + r.width / 2), y = Math.round(r.top + r.height / 2);
        return el.contains(document.elementFromPoint(x, y)) ? {x, y} : false;
      })()`, `clickable ${selector}`, timeout);
      for (const type of ['mousePressed', 'mouseReleased']) {
        await call('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
      }
    }
    async function dispose() {
      listeners.delete(sessionId);
      await send('Target.disposeBrowserContext', { browserContextId });
    }
    return { call, click, dispose, evaluate, exceptions, messages, navigate, resize, screenshot, wait };
  }

  try { await send('Browser.getVersion'); }
  catch (error) { await close(); throw error; }
  return { close, newPage };
}

module.exports = { startBrowser, waitFor };

const { spawn } = require('node:child_process');
const { existsSync } = require('node:fs');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');

async function startStack({ fast = false, seed = 0, animationScale = 0.1, harvestFixture, ludoBaseline = false,
  isolatedData = false } = {}) {
  const api = resolve(__dirname, '..', '..', '..', '..', 'api');
  const python = process.env.CARTOPOLY_PYTHON || [
    join(api, '.venv', 'Scripts', 'python.exe'), join(api, '.venv', 'bin', 'python'),
  ].find(existsSync);
  if (!python) throw new Error('Set CARTOPOLY_PYTHON to the API virtual environment’s Python executable.');
  const dataDir = isolatedData ? await mkdtemp(join(tmpdir(), 'cartopoly-achievements-')) : null;
  const child = spawn(python, [join(__dirname, 'serve.py'), '--port', '0', '--seed', String(seed),
    '--animation-scale', String(animationScale), ...(fast ? ['--fast'] : []),
    ...(harvestFixture ? ['--harvest-fixture', harvestFixture] : []), ...(ludoBaseline ? ['--ludo-baseline'] : [])], {
    stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true,
    env: dataDir ? { ...process.env, CARTOPOLY_DEV_DATA_DIR: dataDir } : process.env,
  });
  let diagnostics = '';
  child.stderr.on('data', (chunk) => { diagnostics = (diagnostics + chunk).slice(-5000); });
  const closed = new Promise((done) => child.once('close', done));
  async function close() {
    if (child.exitCode === null) child.kill();
    await closed;
    if (dataDir) await rm(dataDir, { recursive: true });
  }
  try {
    const origin = await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error(`Dev stack startup timed out. ${diagnostics}`)), 10000);
      let output = '';
      child.stdout.setEncoding('utf8').on('data', (chunk) => {
        output += chunk;
        const match = output.match(/Cartopoly dev stack: (http:\/\/127\.0\.0\.1:\d+)\r?\n/);
        if (match) { clearTimeout(timeout); resolve(match[1]); }
      });
      child.once('error', (error) => { clearTimeout(timeout); reject(error); });
      child.once('close', (code) => { clearTimeout(timeout); reject(new Error(`Dev stack exited (${code}). ${diagnostics}`)); });
    });
    return { origin, close, diagnostics: () => diagnostics };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { startStack };

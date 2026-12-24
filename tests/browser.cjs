// Real static files, local HTTP with compression, synthetic accounts and no outbound requests.
const { chromium } = require('playwright');
const { createServer } = require('node:http');
const { readFileSync, existsSync } = require('node:fs');
const { resolve, sep, extname } = require('node:path');
const { gzipSync } = require('node:zlib');
const { execFileSync } = require('node:child_process');
const { setTimeout: delay } = require('node:timers/promises');
const root = resolve(__dirname, '..');
const pages = execFileSync('git', ['ls-files','-z','*.html'], {cwd:root, encoding:'utf8'})
  .split('\0').filter(f => f && !f.includes('/dev/') && readFileSync(resolve(root,f),'utf8').includes('/assets/site.js'))
  .map(f => '/' + f.replace(/index\.html$/, ''));
const account = {username:'example', user_id:'fixture', email:'fixture@example.test', groups:['member'],
  display_name:'River Bank', username_slug:'example', theme:'ocean', avatar_url:null,
  can_view_archive:true, can_upload_archive:false, is_admin:false};
const types = {'.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.svg':'image/svg+xml',
  '.webp':'image/webp', '.png':'image/png', '.woff2':'font/woff2','.json':'application/json','.ico':'image/x-icon',
  '.webmanifest':'application/manifest+json', '.mp3':'audio/mpeg'};
async function fixture(fn) {
  // api: extra or changed answers by path, or a function (method, body) that gives [status, answer]. down: every call fails. slow: every answer waits this long.
  const state = {user:{...account}, wait:80, status:200, api:{}, down:false, slow:0};
  const files = new Map();
  const server = createServer(async (req,res) => {
    const path = new URL(req.url,'http://localhost').pathname;
    const headers = {'Cache-Control':'no-store'};
    if (path === '/api/auth/logout') {
      state.user = null;
      res.writeHead(302,{ Location:'/' }); res.end(); return;
    }
    if (path.startsWith('/api/')) {
      if (state.slow) await delay(state.slow);
      if (state.down) { res.writeHead(503); res.end(); return; }
      const user = state.user;
      const responses = {
        '/api/auth/me': user ? {authenticated:true, user} : {authenticated:false},
        '/api/profile/me': {profile:user,stats:{},showcases:[],activity:[],groups:[]},
        '/api/notifications': {notifications:[], unread:0},
        '/api/arcade/games': {games:[]},
        '/api/online/games': {games:{}},
        '/api/forum/categories': {categories:[]},
        '/api/forum/threads': {threads:[]},
        '/api/archive/files': {files:[]},
        '/api/admin/me': {name:'test',roles:[],rights:{}},
        '/api/minecraft/servers/me': {server:null,can_create:true},
        ...state.api,
      };
      if (path === '/api/auth/me' || path === '/api/profile/me') await delay(state.wait);
      if (typeof responses[path] === 'function') {
        const parts = [];
        try { for await (const part of req) parts.push(part); } catch { return; } // the page moved on
        const [status, answer] = responses[path](req.method, Buffer.concat(parts));
        res.writeHead(status, {...headers,'Content-Type':'application/json'}); res.end(JSON.stringify(answer)); return;
      }
      res.writeHead(path === '/api/auth/me' ? state.status : 200, {...headers,'Content-Type':'application/json'});
      res.end(JSON.stringify(responses[path] || {})); return;
    }
    if (path.startsWith('/media/profiles/avatars/')) {
      res.writeHead(200, {'Content-Type':'image/svg+xml'});
      res.end('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="16"/></svg>'); return;
    }
    // The live server answers every /u/<name> with the one profile page.
    const file = resolve(root, /^\/u\/[^/.]+$/.test(path) ? './u/index.html' : '.'+path+(path.endsWith('/')?'index.html':''));
    const type = types[extname(file)];
    if (!file.startsWith(root+sep) || !type || !existsSync(file)) { res.writeHead(404); res.end(); return; }
    if (!files.has(file)) files.set(file, gzipSync(readFileSync(file),{level:5}));
    res.writeHead(200, {...headers, 'Content-Type':type+'; charset=utf-8', 'Content-Encoding':'gzip'});
    res.end(files.get(file));
  });
  await new Promise(ok => server.listen(0,'127.0.0.1',ok));
  const url = 'http://127.0.0.1:'+server.address().port;
  let browser;
  try {
    browser = await chromium.launch({channel: process.env.CI ? undefined : 'chrome',
      args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    const ctx = await browser.newContext({baseURL:url,serviceWorkers:'block',viewport:{width:390,height:844}});
    await ctx.route('**/*', r => new URL(r.request().url()).origin===url ? r.continue() : r.abort());
    await ctx.routeWebSocket('**/*', ws => ws.close());
    await fn(ctx,state);
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    server.close();
  }
}
module.exports = {fixture, account, pages, delay};

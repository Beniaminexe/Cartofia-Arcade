// Keep the gate assertions intact. Only substitute the runner's I/O paths and demo origin.
const fs = require('node:fs'), path = require('node:path');
const { createRequire } = require('node:module');
const dev = path.resolve(__dirname,'..');
const shots = path.join(__dirname,'shots');
fs.mkdirSync(shots,{recursive:true});
if(process.platform==='win32') process.env.CHROMIUM_NO_SANDBOX ??= '1';
function load(name, adapt) {
  const file = path.join(dev,name+'.cjs');
  const m = {exports:{}};
  const source = adapt(fs.readFileSync(file,'utf8'));
  Function('require','module','__dirname',source)(createRequire(file),m,dev);
  return m.exports;
}
const browser = load('browser',s=>s.replace("join(__dirname, '.devdata')","require('node:os').tmpdir()"));
require.cache[require.resolve('../browser.cjs')] = {exports:browser,loaded:true};
const live = load('check-live',s=>s.replace("join(__dirname, 'shots', 'live')","join(__dirname,'qa','shots','live')")+
  '\nmodule.exports.startStack=startStack;');
require.cache[require.resolve('../check-live.cjs')] = {exports:live,loaded:true};
const layout = load('check-layout',s=>s.slice(0,s.lastIndexOf('main().catch'))
  .replace("join(__dirname, 'shots', 'layout')","join(__dirname,'qa','shots','layout')")
  .replace(/const server = createServer\(serve\);[\s\S]*?let browser;/,'let browser;')
  .replace(" 'http://127.0.0.1:' + server.address().port + '/dev/", " process.env.QA_ORIGIN + '/arcade/rummy/dev/")
  .replace('server.close();','')+'\nmodule.exports={main,drag,inspect};');
async function usingStack(test, fast=true){
  const runner=fast ? live : load('check-live',s=>s.replace("'0', '--fast'","'0'")+'\nmodule.exports.startStack=startStack;');
  const stack=await runner.startStack(false);
  let b;
  try {b=await browser.startBrowser();await test(b,stack.origin)}
  finally {try {await b?.close()} finally {await stack.close()}}
}
async function shot(p,name){
  const file=path.join(shots,name+'.png');
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file,Buffer.from(await p.screenshot(),'base64'));
}
module.exports={...browser,...layout,usingStack,shot,shots};
if(require.main===module) (async()=>{
  switch(process.argv[2]) {
    case 'live': return live.run();
    case 'hidden': return live.run({audit:true,verify:require('../check-hidden.cjs').verify});
    case 'layout': {
      const stack=await live.startStack(false);
      try {process.env.QA_ORIGIN=stack.origin; await layout.main()} finally {await stack.close()}
      break;
    }
    default: throw Error('Expected live, hidden or layout');
  }
})().catch(e=>{console.error(e);process.exitCode=1});

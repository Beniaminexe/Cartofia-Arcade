// Node 22+, RUMMY_PYTHON points at the Cartofia API environment.
const assert = require('node:assert/strict');
const {spawn} = require('node:child_process');
const {join} = require('node:path');
const {mkdirSync,writeFileSync} = require('node:fs');
const {startBrowser,waitFor} = require('../../../arcade/rummy/dev/browser.cjs');
const output=process.env.ADMIN_SHOTS||join(__dirname,'shots');
mkdirSync(output,{recursive:true});
(async()=>{
  const child=spawn(process.env.RUMMY_PYTHON||'python3.11',[join(__dirname,'preview.py')],{windowsHide:true});
  let logs='',browser,page;
  child.stdout.on('data',x=>logs+=x);
  child.stderr.on('data',x=>logs+=x);
  try {
    const origin=await waitFor(()=>{
      if(child.exitCode!=null) throw Error(logs);
      return logs.match(/Preview (http:\/\/127.0.0.1:\d+)/)?.[1];
    },'sandbox');
    const login=await fetch(origin+'/__dev/login/Stefan',{redirect:'manual'});
    const [name,value]=login.headers.get('set-cookie').split(';')[0].split('=');
    browser=await startBrowser();
    page=await browser.newPage();
    await page.call('Network.setCookie',{url:origin,name,value,path:'/',httpOnly:true});
    async function capture(id){
      await page.evaluate('document.fonts.ready.then(()=>Promise.all([...document.images].filter(i=>i.loading!=="lazy").map(i=>i.decode().catch(()=>{})))).then(()=>true)');
      assert(await page.evaluate('document.documentElement.scrollWidth<=innerWidth'),id+' overflow');
      writeFileSync(join(output,id+'.png'),Buffer.from(await page.screenshot(),'base64'));
      console.log('PASS',id);
    }
    for(const [w,h] of [[1440,1000],[820,1100],[390,844]]) {
      await page.resize(w,h,w<900);
      await page.navigate(origin+'/admin/');
      await page.wait('!!document.querySelector("#content .metrics")');
      await capture('overview-'+w);
      if(w<900){await page.click('#menu');await capture('menu-'+w);await page.click('#shade');}
      for(const key of ['visitors','users','games','forum','archive','minecraft','settings','audit']){
        await page.evaluate("location.hash='"+key+"'");
        await page.wait('document.querySelector("nav a[aria-current]")?.hash==="#'+key+'" && !!document.querySelector("#content .panel") && !document.querySelector("#content .empty:only-child")?.textContent?.includes("Loading")');
        if(['forum','archive','users','audit'].includes(key)) await page.wait('!!document.querySelector("#content .line")');
        await capture(key+'-'+w);
        if(key==='users'){
          await page.click('#content .line button');
          await page.wait('document.querySelector("dialog").open');
          await capture('profile-'+w);
          await page.click('#close');
        }
      }
    }
    await page.evaluate('location.hash="archive"');
    await page.wait('!!document.querySelector("#content .danger")');
    await page.click('#content .danger');
    await page.click('dialog button.primary');
    await page.wait('document.querySelector("#content")?.innerText.includes("Restore")');
    await page.click('#content .line .actions button');
    await page.click('dialog button.primary');
    await page.wait('document.querySelectorAll("#content .danger").length===3');
    await page.evaluate('location.hash="minecraft"');
    await page.wait('!!document.querySelector("#content .danger")');
    await page.click('#content .danger');
    await page.wait('document.querySelector("dialog button.primary")?.disabled');
    await page.evaluate('const confirmInput=document.querySelector("dialog input");confirmInput.value="wrong";confirmInput.dispatchEvent(new Event("input"))');
    assert(await page.evaluate('document.querySelector("dialog button.primary").disabled'));
    await page.click('#close');
    await page.evaluate('location.hash="settings"');
    await page.wait('!!document.querySelector("textarea")');
    await page.evaluate('document.querySelector("textarea").value="Game night starts at 8 pm. Join us in the arcade!";document.querySelector("#content select").value="rummy"; document.querySelector("input[type=checkbox]").click()');
    await page.click('#content button.primary');
    await page.click('dialog button.primary');
    await page.wait('document.getElementById("feedback").innerText.includes("Published")');
    await page.navigate(origin+'/');
    await page.wait('document.querySelector("#cartofia-notices")?.innerText.includes("Game night")');
    await page.wait('document.querySelector(".hm-mini-games a").pathname==="/arcade/rummy/"');
    assert(await page.evaluate('document.querySelector("#cartofia-notices").getBoundingClientRect().bottom <= document.querySelector("h1").getBoundingClientRect().top'));
    await capture('banner-390');
    await page.click('#cartofia-notices button');
    await page.click('#cartofia-notices button');
    assert.equal(await page.evaluate('document.querySelectorAll("#cartofia-notices button").length'),0);
    await page.navigate(origin+'/admin/#users');
    await page.wait('!!document.querySelector("#content .line button")');
    await page.click('#content .line button');
    await page.wait('document.querySelector("dialog").open');
    await page.evaluate("Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'))");
    assert(await page.evaluate("!document.querySelector('dialog').open && !document.querySelector('#detail').childElementCount"));
    await page.call('Network.deleteCookies',{url:origin,name});
    await page.evaluate("delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))");
    await page.wait('document.querySelector("#dashboard").hidden && !document.querySelector("#content").childElementCount');
    const member=await fetch(origin+'/__dev/login/Mira',{redirect:'manual'});
    await page.call('Network.setCookie',{url:origin,name,value:member.headers.get('set-cookie').split(';')[0].split('=')[1],path:'/',httpOnly:true});
    await page.navigate(origin+'/admin/');
    await page.wait('document.getElementById("gate").textContent.includes("Admins only")');
    assert(await page.evaluate("!document.querySelector('nav').childElementCount"));
    assert.deepEqual(page.exceptions.filter(x=>!x.startsWith("Failed to load resource:")),[]);
    console.log("PASS settings, notices, archive moderation, deletion guard, revoked session and forbidden member");
  } catch(e) {
    console.error(logs.slice(-2000),page?.exceptions,await page?.evaluate('document.body.innerText.slice(0,600)'));
    throw e;
  } finally {child.kill();await browser?.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

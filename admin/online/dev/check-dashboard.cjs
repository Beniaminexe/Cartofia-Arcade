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
    async function asUser(who){
      const r=await fetch(origin+'/__dev/login/'+who,{redirect:'manual',headers:{'User-Agent':await page.evaluate('navigator.userAgent')}});
      const cookie=r.headers.get('set-cookie').split(';')[0].split('=')[1];
      await page.call('Network.setCookie',{url:origin,name,value:cookie,path:'/',httpOnly:true});
    }
    async function enterReason(reason){
      assert(await page.evaluate("document.querySelector('dialog button.primary').disabled"));
      await page.call('Input.insertText',{text:'  '});
      assert(await page.evaluate("document.querySelector('dialog button.primary').disabled"));
      await page.call('Input.insertText',{text:reason});
      await page.wait("!document.querySelector('dialog button.primary').disabled");
    }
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
      for(const key of ['visitors','users','games','forum','archive','minecraft','settings','staff','audit']){
        await page.evaluate("location.hash='"+key+"'");
        await page.wait('document.querySelector("nav a[aria-current]")?.hash==="#'+key+'" && !!document.querySelector("#content .panel") && !document.querySelector("#content .empty:only-child")?.textContent?.includes("Loading")');
        if(['forum','archive','users','audit'].includes(key)) await page.wait('!!document.querySelector("#content .line")');
        if(key==='staff'){
          await page.wait("!!document.querySelector('.staff-picker[data-user=stefan]')");
          await page.click('.staff-picker[data-user=stefan]');
          if (w<900) await page.evaluate("window.scrollTo(0,0)");
          assert(await page.evaluate("document.querySelector('.staff-details').textContent.includes('owner console')"));
        }
        if(key==='minecraft'){
          await page.wait("document.querySelectorAll('.mc-service').length===4");
          const content=await page.evaluate("document.querySelector('#content').innerText");
          assert(content.includes('3 / 20 players')&&content.includes('Andrei, Mira · 1 more')&&!content.includes('[object Object]'));
          assert(await page.evaluate("!document.querySelector('.mc-service:first-child button') && document.querySelector('.mc-service:nth-child(2) button')?.textContent==='Start'"));
          await page.evaluate("var query=document.querySelector('.panel:has(.mc-owner) input[type=search]');query.value='@mira';query.dispatchEvent(new Event('input'))");
          assert.equal(await page.evaluate("document.querySelectorAll('.mc-owner').length"),1);
          await page.evaluate("query.value='';query.dispatchEvent(new Event('input'))");
        }
        await capture(key+'-'+w);
        if(key==='minecraft'){
          assert(await page.evaluate("document.querySelectorAll('.mc-op-server').length===5 && !document.querySelector('.mc-operators button')"));
          assert(await page.evaluate("['HubKeeper','Mira','OP on join','Removal pending','No operators','Personal · alex'].every(s=>document.querySelector('.mc-operators').textContent.includes(s))"));
          await page.evaluate("document.querySelector('.mc-operators').closest('.panel').scrollIntoView({behavior:'instant',block:'center'})");
          await capture('mc-by-server-'+w);
          await page.evaluate("document.querySelector('.mc-directory').closest('.panel').scrollIntoView({behavior:'instant',block:'center'})");
          await capture('mc-players-'+w);
          assert(await page.evaluate("document.querySelectorAll('.mc-directory .line').length===5 && !document.querySelector('.mc-directory .line:first-child .mc-ban')"));
          assert(await page.evaluate("!document.querySelector('.mc-directory .line:nth-child(3)').innerText.includes('Kick')"));
          await page.click('.mc-directory .line:first-child .mc-op');
          await page.wait("document.querySelectorAll('.mc-op-list .line').length===5");
          assert(await page.evaluate("document.querySelector('.mc-op-list').innerText.includes('Remove OP')"));
          await capture('mc-operators-'+w);
          await page.click('.mc-op-list .line:nth-child(2) button');
          assert(await page.evaluate("document.querySelector('#dialogTitle').innerText.includes('Grant OP · Hub') && document.querySelector('dialog button.primary').disabled"));
          await page.click('#close');
          await page.click('.mc-directory .line:nth-child(2) .mc-ban');
          assert.equal(await page.evaluate("document.querySelector('dialog select[aria-label=Action]').value"),'ban');
          assert(await page.evaluate("document.querySelector('dialog').innerText.includes('RiverOak')&&!document.querySelector('dialog').innerText.includes('mc~')"));
          await page.click('#close');
        }
        if(key==='staff'){
          await page.click('#actions button');
          await page.wait("document.querySelectorAll('.role-guide details').length===13");
          await page.click('.role-guide summary');
          await capture('roles-'+w);
          await page.click('#close');
          await page.click('.staff-picker[data-user=alex]');
          assert(await page.evaluate("document.querySelector('.staff-details .grants').textContent==='Review cases in assigned areasModerate forum content'"));
          await page.click('.staff-split input');
          await page.call('Input.insertText',{text:'nobody-here'});
          assert(await page.evaluate("document.querySelector('.staff-details').hidden && !document.querySelector('.staff-details').childElementCount"));
        }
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
    await enterReason('Contains personal information');
    await capture('reason-390');
    await page.click('dialog button.primary');
    await page.wait('document.querySelector("#content")?.innerText.includes("Restore")');
    await page.click('#content .line .actions button');
    await enterReason('Reviewed and cleared');
    await page.click('dialog button.primary');
    await page.wait('document.querySelectorAll("#content .danger").length===3');
    await page.evaluate('location.hash="audit"');
    await page.wait("document.querySelector('#content .audit-reason')?.textContent==='Reviewed and cleared'");
    await page.evaluate('location.hash="minecraft"');
    await page.wait('!!document.querySelector("#content .danger")');
    await page.click('.panel:has(.mc-policy) .title button');
    await page.wait("document.querySelectorAll('.mc-policy .line').length===3");
    await page.click('.mc-policy .line:nth-child(2) button');
    assert(await page.evaluate("document.querySelector('.mc-policy input').value===document.querySelector('.mc-policy .line:nth-child(2) strong').textContent"));
    await page.evaluate("document.querySelectorAll('.mc-policy select')[1].value='creative'");
    await page.click('.mc-policy button.primary');
    await page.wait('document.querySelector("dialog button.primary")?.disabled');
    await page.click('#close');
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
    // Each restricted role visits an unauthorized deep link and lands on a permitted section.
    for (const [actor,sections] of [
      ['Alex',['forum']],['Luca',['minecraft']],['Noah',['minecraft']],
      ['Sofia',['visitors','settings']],['David',['games']],['Ioana',['users']],['Elena',['users','archive']],
    ]) {
      if(actor!=='Sofia')sections.push('moderation');
      await asUser(actor);
      await page.navigate(origin+'/admin/?fixture='+actor+'#staff');
      await page.wait("location.search==='?fixture="+actor+"' && document.querySelector('#updated.live') && !!document.querySelector('#content .panel')");
      assert.deepEqual(await page.evaluate("[...document.querySelectorAll('nav a')].map(a=>a.hash.slice(1))"),sections);
      assert.equal(await page.evaluate("location.hash.slice(1)"),sections[0]);
      const requests=await page.evaluate("performance.getEntriesByType('resource').map(r=>new URL(r.name).pathname).filter(p=>p.startsWith('/api/admin/'))");
      const allowed=['access',...sections.map(x=>x==='visitors'?'online':x)];
      if(sections.includes('minecraft'))allowed.push('players');
      assert(requests.every(path=>allowed.includes(path.split('/').pop())),actor+' unexpected requests '+requests.join(', '));
      const buttons=await page.evaluate("[...document.querySelectorAll('#content button')].map(b=>b.textContent)");
      if(actor==='Luca'||actor==='Noah')assert(await page.evaluate("!document.querySelector('.mc-operators')"));
        if(actor==='Luca'){
        assert(buttons.includes('Mute')&&buttons.includes('Ban')&&buttons.includes('Kick'));
        assert(buttons.every(t=>['History','Kick','Ban','Mute'].includes(t)));
        assert(await page.evaluate("!document.querySelector('#content .actions .danger, .mc-policy, #content pre, .mc-create')"));
      }
      if(actor==='Noah')assert(buttons.includes('Stop')&&!buttons.includes('Delete')&&!buttons.includes('Run')&&!buttons.includes('OP access'));
      if(actor==='Alex')assert(buttons.includes('Lock')&&!buttons.some(t=>/pin/i.test(t)));
      if(actor==='David')assert(await page.evaluate("document.getElementById('content').innerText.includes('LIME')"));
      if(actor==='Sofia')assert(!await page.evaluate("document.getElementById('content').innerText.includes('Live rooms')"));
      if(sections.includes('users')){
        await page.click('#content .line button');
        await page.wait('document.querySelector("dialog").open');
        assert(await page.evaluate("document.querySelector('#dialogTitle').textContent==='Stefan' && !document.querySelector('dialog button.danger')"));
        await page.click('#close');
        // A regular account has a session to revoke, a protected account does not offer the control.
        await page.click('#content form input');
        await page.call('Input.insertText',{text:'mira'});
        await page.click('#content form button');
        await page.wait("document.querySelectorAll('#content .person').length===1 && document.querySelector('#content .person').textContent.includes('@mira')");
        await page.click('#content .line button');
        await page.wait('document.querySelector("dialog").open');
        if(actor==='Elena') {
          assert.equal(await page.evaluate("document.querySelectorAll('.session-entry').length"),2);
          await capture('devices-390');
          await page.resize(1440,950,false);
          await capture('devices-1440');
          await page.resize(390,844,true);
          await page.click('.session-end');
          await page.wait("document.querySelector('#dialogTitle').textContent==='Sign out session'");
          assert(await page.evaluate("document.querySelector('#detail').innerText.includes('Safari on iPhone')"));
          await enterReason('Lost phone');
          await page.click('dialog button.primary');
          await page.wait("document.querySelector('#feedback').textContent.includes('Session signed out')");
          await page.click('#content .line button');
          await page.wait("document.querySelectorAll('.session-entry').length===1");
          assert(await page.evaluate("document.querySelector('.session-entry').innerText.includes('Edge on Windows') && !document.querySelector('.end-all')"));
          await page.click('#close');
          await asUser('Mira');
          await page.navigate(origin+'/account/');
          await page.wait("!!document.querySelector('#ownSessions summary')?.getClientRects().length");
          await page.evaluate("document.getElementById('ownSessions').scrollIntoView({behavior:'instant',block:'center'})");
          await page.click('#ownSessions summary');
          await page.wait("document.querySelectorAll('#personalDevices article').length===2");
          assert(await page.evaluate("document.querySelector('#personalDevices article').innerText.includes('This browser') && !document.querySelector('#personalDevices article:first-child button')"));
          await page.evaluate("document.getElementById('ownSessions').scrollIntoView({behavior:'instant',block:'center'})");
          await page.wait("getComputedStyle(document.querySelector('#ownSessions').closest('.pf-rise')).opacity==='1'");
          assert(await page.evaluate("document.querySelector('#personalDevices').scrollWidth<=document.querySelector('#personalDevices').clientWidth"));
          await capture('your-devices-390');
          await page.click('#personalDevices article:last-child button');
          await page.click('#personalDevices .btn-danger-soft');
          await page.wait("document.querySelector('#deviceStatus').innerText.includes('Session signed out')");
          assert(await page.evaluate("document.querySelectorAll('#personalDevices article').length===1"));
          await asUser('Elena');
          await page.navigate(origin+'/admin/?many#users');
          await page.wait("!!document.querySelector('#content form select')");
          await page.evaluate("const many=document.querySelector('#content form select');many.value='multiple';many.dispatchEvent(new Event('change'))");
          await page.wait("!document.querySelector('#content').innerText.includes('@mira') && !!document.querySelector('#content form select')");
          await page.evaluate("many.value='all';many.dispatchEvent(new Event('change'))");
          await page.wait("document.querySelector('#content').innerText.includes('@mira')");
          await page.click('#content form input');
          await page.call('Input.insertText',{text:'mira'});
          await page.click('#content form button');
          await page.wait("document.querySelectorAll('#content .person').length===1 && document.querySelector('#content .person').textContent.includes('@mira')");
          await page.click('#content .line button');
          await page.wait("document.querySelectorAll('.session-entry').length===1");
          await page.click('#close');
          await asUser('Mira');
          await asUser('Elena');
          await page.click('#content .line button');
          await page.wait("!!document.querySelector('.end-all')");
          await page.click('.end-all');
          await page.click('#detail input:first-of-type');
          await page.call('Input.insertText',{text:'mira'});
          await page.click('#detail label:nth-of-type(2) input');
          await enterReason('Lost device');
          await page.click('dialog button.primary');
          await page.wait("document.querySelector('#feedback').textContent.includes('sessions revoked')");
        } else {
          assert(await page.evaluate("!document.querySelector('dialog button.danger') && !document.querySelector('.session-entry')"));
          await page.click('#close');
        }
      }
      await capture('limited-'+actor);
    }
    await asUser('Andrei');
    await page.navigate(origin+'/admin/?fixture=global#minecraft');
    await page.wait("location.search==='?fixture=global' && document.querySelector('#updated.live') && !!document.querySelector('#content .actions button')");
    assert(await page.evaluate("!document.querySelector('#content pre, #content .danger, .mc-policy, .mc-op, .mc-operators')"));
    await page.evaluate('location.hash="staff"');
    await page.wait("!!document.querySelector('.staff-picker')");
    await asUser('Sofia');
    await page.evaluate("document.dispatchEvent(new Event('visibilitychange'))");
    await page.wait("document.querySelector('#dashboard').hidden && !document.querySelector('.staff-picker')");
    await asUser('Riley');
    await page.navigate(origin+'/admin/');
    await page.wait('document.getElementById("gate").textContent.includes("Admins only")');
    await asUser('Alex');
    await page.navigate(origin+'/forum/thread/?id=1');
    await page.wait("!!document.querySelector('.admin-tools a[href=\"/admin/#forum\"]')");
    assert(await page.evaluate("!document.querySelector('.post-tools button')"));
    await asUser('Elena');
    await page.navigate(origin+'/archive/');
    await page.wait("document.querySelector('#arStatRole')?.textContent==='Viewer'");
    await asUser('Stefan');
    await page.navigate(origin+'/archive/');
    await page.wait("document.querySelector('#arStatRole')?.textContent==='Uploader'");
    console.log('PASS scoped dashboards, role changes, staff guide, forum redirect and archive access flags');
    await asUser('Mira');
    await page.resize(390,844,true);
    await page.navigate(origin+'/account/#minecraft');
    await page.wait("!document.getElementById('mcLinkForm')?.hidden && !!document.querySelector('#mcLinkCode')");
    await page.evaluate("Promise.all(document.getAnimations().filter(a=>a.effect.getTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{}))).then(()=>document.querySelector('#minecraft').scrollIntoView({behavior:'instant',block:'center'}))");
    await capture('minecraft-link-390');
    await page.click('#mcLinkCode');
    await page.call('Input.insertText',{text:'1234567890abcdef'});
    await page.click('#mcLinkButton');
    await page.wait("document.querySelector('#mcLinkText')?.textContent.includes('SkyFox')");
    await capture('minecraft-confirm-390');
    await page.click('#mcLinkButton');
    await page.wait("document.querySelector('#mcLinkText')?.textContent.includes('Linked to SkyFox')");
    await asUser('Luca');
    await page.navigate(origin+'/admin/#moderation');
    await page.wait('!!document.querySelector(".case-search input")');
    await page.click('.case-search input');
    await page.call('Input.insertText',{text:'SkyFox'});
    await page.click('.case-search form button');
    await page.wait('!!document.querySelector(".case-search .line button")');
    await page.click('.case-search .line button');
    await page.wait('!!document.querySelector(".case-title .primary")');
    await page.click('.case-title .primary');
    await page.evaluate("var mcAction=document.querySelectorAll('dialog select')[1];mcAction.value='mute';mcAction.dispatchEvent(new Event('change'))");
    assert(await page.evaluate("document.querySelector('dialog').innerText.includes('SkyFox')"));
    await capture('minecraft-moderation-390');
    await page.click('#close');
    console.log('PASS game link, in-game confirmation, Minecraft search and scoped actions');
    await page.navigate(origin+'/admin/?fixture=unlinked#minecraft');
    await page.wait("!!document.querySelector('.mc-directory .line')");
    await page.click('.panel:has(.mc-directory) input[type=search]');
    await page.call('Input.insertText',{text:'Stonegate'});
    await page.wait("document.querySelectorAll('.mc-directory .line').length===1");
    await page.click('.mc-directory .actions button:nth-child(2)');
    await page.click('#detail textarea');
    await page.call('Input.insertText',{text:'Test offline mute'});
    await page.click('#detail .primary');
    await page.wait("document.querySelector('#dialogTitle').textContent.includes('Mute')");
    await page.click('#detail .primary');
    await page.wait("document.querySelector('.mc-directory')?.innerText.includes('Muted')");
    await page.evaluate("[...document.querySelectorAll('.mc-directory .line')].find(e=>e.innerText.includes('Stonegate')).querySelector('button').click()");
    await page.wait("document.querySelector('.case-row')?.innerText.includes('Stonegate')");
    assert(await page.evaluate("!document.querySelector('#content').innerText.includes('mc~')"));
    console.log('PASS offline game moderation and unlinked player history');
    await page.navigate(origin+'/admin/?fixture=reset');
    await page.wait("location.search==='?fixture=reset' && !!document.querySelector('#updated.live')");
    // Open a case, send an appeal from the affected account, then review as another role.
    await asUser('Alex');
    await page.navigate(origin+'/admin/#moderation');
    await page.wait('!!document.querySelector(".case-search input")');
    await page.click('.case-search input');
    await page.call('Input.insertText',{text:'Mira'});
    await page.click('.case-search form button');
    await page.wait('!!document.querySelector(".case-search .line button")');
    await page.click('.case-search .line button');
    await page.wait('!!document.querySelector(".case-title .primary")');
    await page.click('.case-title .primary');
    await page.evaluate("const pick=document.querySelector('select[aria-label=Action]');pick.value='mute';pick.dispatchEvent(new Event('change'))");
    await page.click('#detail textarea');
    await page.call('Input.insertText',{text:'Repeated off-topic replies after a reminder.'});
    await capture('case-form-390');
    await page.click('#detail .primary');
    await page.wait("document.querySelector('#dialogTitle').textContent.includes('Mute')");
    await page.click('#detail .primary');
    await page.wait("document.querySelector('.case-row')?.innerText.includes('Active')");
    await asUser('Mira');
    await page.navigate(origin+'/account/#safety');
    await page.wait("document.querySelector('#safetyUpdates')?.innerText.includes('Repeated off-topic')");
    await page.click('#safetyUpdates summary');
    await page.click('#safetyUpdates input');
    await page.call('Input.insertText',{text:'The thread moved while I was writing my reply.'});
    await page.click('#safetyUpdates button');
    await page.wait("document.querySelector('#safetyUpdates')?.innerText.includes('Waiting for staff')");
    await page.evaluate("document.querySelector('.notif-toast-close')?.click();document.getElementById('safety').scrollIntoView({behavior:'instant',block:'start'});");
    await page.wait("!document.querySelector('.notif-toast')");

    await capture('safety-390');
    await page.navigate(origin+'/account/?report=david#safety');
    await page.wait("document.querySelector('#playerReport')?.open && document.querySelector('#playerReport [name=player]').value==='david'");
    await page.evaluate("document.getElementById('playerReport').scrollIntoView({block:'center',behavior:'instant'})");
    await page.click('#playerReport [name=message]');
    await page.call('Input.insertText',{text:'I keep receiving unwanted game invitations.'});
    await page.click('#playerReport button');
    await page.wait("document.querySelector('#safetyStatus')?.textContent.includes('Report sent')");

    await asUser('Stefan');
    await page.navigate(origin+'/admin/#moderation');
    await page.wait('!!document.querySelector(".case-row .actions button")');
    await capture('cases-390');
    await page.resize(1440,950,false);
    await capture('cases-1440');
    await page.click('.case-tabs button:nth-child(4)');
    await page.wait("document.querySelectorAll('.case-row').length===1 && !!document.querySelector('.case-row .actions button')");
    await page.click('.case-row .actions button');
    await enterReason('Thread move confirmed. Restriction lifted.');
    await page.click('dialog button.primary');
    await page.wait("document.querySelector('.case-list')?.innerText.includes('No appeals waiting')");
    await page.click('.case-tabs button:first-child');
    await page.wait("document.querySelector('.case-list')?.innerText.includes('Appeal accepted')");
    await page.click('.case-tabs button:nth-child(3)');
    await page.wait("document.querySelectorAll('.case-row').length===1 && document.querySelector('.case-row')?.innerText.includes('Resolve report')");
    await page.click('.case-row .actions button');
    await enterReason('Checked the game invitation history.');
    await page.click('dialog button.primary');
    await page.wait("document.querySelector('.case-list')?.innerText.includes('No reports waiting')");
    console.log('PASS forum mute, private notice, player appeal and independent review');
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

const {assert,usingStack,shot,view,room,render,act,seen,delay,page,clean,lobby,waitFor}=require('./play.cjs');
async function check(b,o){
  const players=await room(b,o,2,{account:true,extra:async ([p])=>{
    await p.click('#lobby-invite-friends');
    await p.wait('document.querySelector("dialog[open] .invite-context")?.textContent.includes("Spud Rummy")');
    assert.ok(await p.evaluate('document.querySelector(".invite-context").textContent.endsWith("'+lobby(p).code+'")'));
    await delay(400);await shot(p,'site/invite');await p.evaluate('document.querySelector("dialog[open]").close()');
  }});
  const [p,guest]=players;
  await act(guest,{type:'resign'});await seen(p,m=>m.type==='match_end');
  await p.wait('!!document.querySelector(".rt-podium[open]")');
  console.log('Awards',await p.evaluate('[...document.querySelectorAll(".rt-award")].map(el=>el.textContent)'));
  const card='article[data-slug=rummy][data-mode=multiplayer]';
  await p.navigate(o+'/arcade/');
  await p.wait('document.querySelector("'+card+'")?.querySelector("[data-top]")?.textContent');
  await p.evaluate('document.querySelector("'+card+'").scrollIntoView({block:"center",behavior:"instant"})');
  const info=await p.evaluate('document.querySelector("'+card+'").textContent');
  console.log('card',info.trim(),p.exceptions,await p.evaluate("fetch('/api/rummy/leaderboard?preset=quick&sort=wins&limit=3').then(r=>r.text())"));
  assert.match(info,/New · Beta/);assert.match(info,/Tester0/i);assert.match(info,/Quick leaders/);
  await p.wait('document.querySelector("'+card+' img").naturalWidth>0');
  await delay(500);await shot(p,'site/card');
  await p.click(card+' a');
  await p.wait('location.pathname==="/arcade/rummy/" && !!document.querySelector("#scene")');
  await p.navigate(o+'/arcade/');await p.wait('!!document.querySelector("#recent a[href*=rummy]")');
  await shot(p,'site/recent');
  const sw=await p.evaluate(`(async()=>{
    const script=await (await fetch('/sw.js')).text();
    const handlers={},logs=[];
    const self={location,addEventListener:(k,f)=>handlers[k]=f,
      clients:{matchAll:async()=>[],openWindow:url=>logs.push(url)},
      registration:{showNotification:async(title,o)=>logs.push(o.data.link)}};
    Function('self',script)(self);
    for(const link of ['/arcade/rummy/?join=ABC4','/arcade/rummy/?join=abc4','/arcade/rummy/?join=ABC4&x=2','/arcade/rummy/?join=ABC','/arcade/rummy/?join=ABCDEF']){
      let job;
      const ev={waitUntil:p=>job=p,data:{json:()=>({kind:'game_invite',link,created_at:new Date().toISOString()})},notification:{data:{link},close(){}}};
      handlers.push(ev);await job;handlers.notificationclick(ev);await job;
    }
    return logs;
  })()`);
  assert.deepEqual(sw,['/arcade/rummy/?join=ABC4',o+'/arcade/rummy/?join=ABC4','/arcade/rummy/?join=ABCDEF',o+'/arcade/rummy/?join=ABCDEF']);
  console.log('PASS recent + sw.js push & click handlers with stubbed notification and window APIs');
  await p.navigate(o+'/achievements/');
  await p.wait('!!document.querySelector("#game-rummy")');
  await p.click('button.ach-game-chip[data-game=rummy]');
  await p.evaluate('document.querySelector("#game-rummy").scrollIntoView()');
  await p.wait('document.querySelector("#game-rummy img")?.naturalWidth>0');
  const data=await p.evaluate(`(()=>{const el=document.querySelector('#game-rummy');return [el.style.getPropertyValue('--g'),el.querySelector('img').getAttribute('src'),el.querySelectorAll('article').length,el.querySelector('a').pathname,el.querySelectorAll('.earned').length]})()`);
  console.log('achievements',data);assert.deepEqual(data.slice(0,4),['#c8262d','/assets/games/rummy.svg',24,'/arcade/rummy/']);
  await shot(p,'site/awards');assert.deepEqual(p.exceptions.filter(x=>!x.includes('fonts.googleapis.com')),[]);console.log('PASS local site resources, external font requests blocked',p.exceptions.length);clean([guest]);
}
usingStack(check).catch(e=>{console.error(e);process.exitCode=1});



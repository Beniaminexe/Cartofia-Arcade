const {assert,delay,usingStack,shot,page,seen,render,view,clean,rack,drag,lobby,waitFor}=require('./play.cjs');
async function exercise(b,o){
  const p=await page(b,o,1,{tips:true,width:390,height:844});
  await p.click('#practice');
  const practice=await seen(p,m=>m.type==='match_start');
  assert.equal(practice.seats.length,2);assert.equal(practice.seats[1].kind,'bot');
  await p.wait('!!document.querySelector(".rt-coach")');
  for(const [i,key] of ['wall','gold bar','Open','discard row'].entries()){
    const tip=await p.evaluate('document.querySelector(".rt-coach").innerText');
    assert.ok(tip.includes(key)&&tip.includes((i+1)+'/4'));
    await shot(p,'first/coach-'+(i+1));await p.click('.rt-coach .rt-btn');
  }
  await p.click('[aria-label="How to play"]');
  assert.equal(await p.evaluate('document.querySelectorAll(".rt-examples img").length'),9);
  await shot(p,'first/help');await p.click('dialog .rt-btn');await p.click('.rt-skip');
  await p.wait('!document.querySelector(".rt-coach")');
  const count=p.messages.length;
  await p.call('Page.reload',{ignoreCache:true});
  await waitFor(()=>p.messages.slice(count).find(m=>m.type==='match_start'),'reload');await render(p);
  assert.ok(await p.evaluate('!document.querySelector(".rt-coach")'));
  console.log('PASS practice / tips / help / skip / resume');
  await p.dispose();
  for(const [w,h] of [[1440,900],[390,844],[844,390]]){
    const q=await b.newPage(),run=q.evaluate;
    await q.resize(w,h,w<1000);
    await q.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
    await q.navigate(o+'/arcade/rummy/dev/render-demo.html?shots&date=2026-11-30');
    await q.wait('!!window.RummyDemo');await run('RummyDemo.ready');
    for(const [date,surface] of [['2026-11-30','green-felt'],['2026-12-01','christmas'],['2027-01-06','christmas'],['2027-01-07','green-felt'],['2026-12-25','christmas']]){
      await run("history.replaceState(null,'','?shots&date="+date+"');RummyDemo.show('draw')");
      assert.equal(await run('document.querySelector(".rt-felt").dataset.surface'),surface);
    }
    await run(`window.framesQA=[]; const animateQA=Element.prototype.animate;Element.prototype.animate=function(f,t){framesQA.push([f,t.duration]);return animateQA.call(this,f,t)}; RummyDemo.show('double')`);
    const frames=await run('framesQA');assert.ok(frames.length>0);
    assert.ok(frames.every(([f,d])=>d<=160&&f.every(k=>'opacity' in k&&!('transform' in k))));
    await shot(q,'themes/auto-reduced-'+w);
    for(const surface of ['green-felt','kitchen-table','tablecloth','midnight','christmas']){
      await q.click('[aria-label="Settings"]');
      await run(`document.querySelectorAll('.rt-setting select').forEach((el,i)=>{el.value=i?'symbols':'${surface}';el.dispatchEvent(new Event('change'))})`);
      await q.click('.rt-dismiss');
      await run('Promise.all([...document.images].map(i=>i.decode()))');
      assert.ok(await run(`document.querySelector(".rt-felt").dataset.surface==='${surface}'&&[...document.querySelectorAll('.rt-slot img')].every(i=>i.src.includes('/symbols/'))`));
      await delay(100);await shot(q,'themes/'+surface+'-symbols-'+w);
    }
    for(const key of ['swap','taken']){
      await run("RummyDemo.show('"+key+"')");
      const n=await run('RummyDemo.intents.length');
      await q.click('.rt-actions .secondary');
      assert.equal(await run('RummyDemo.intents.length'),n);
      assert.ok(await run('!document.querySelector(".rt-slot[data-badge]")'));
      assert.deepEqual((await rack(q)).filter(Boolean).sort(),(await run("RummyDemo.scenario('"+key+"').view.you.rack")).sort());
    }
    console.log('PASS',w,'seasons, schemes, surfaces, cancellation, reduced motion',frames.length);
    clean([q]);await q.dispose();
  }
}
usingStack(exercise).catch(e=>{console.error(e);process.exitCode=1});

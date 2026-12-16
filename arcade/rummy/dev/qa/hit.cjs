const {assert,room,delay,shot,usingStack,clean}=require('./play.cjs');
usingStack(async(b,o)=>{
  const all=await room(b,o,2,{settings:{turn_timer:null}});
  const p=all[0];
  for(const [w,h] of [[1440,900],[844,390],[390,844],[360,800],[320,568]]){
    await p.resize(w,h,w<1000);await delay(400);
    const results=await p.evaluate(`[...document.querySelectorAll('.rt-header button,.rt-tab')].filter(n=>n.getClientRects().length).map(n=>{
      const r=n.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;
      const el=document.elementFromPoint(x,y);return [n.title,n.contains(el),x,y,el?.closest('button,a')?.outerHTML.slice(0,100)];
    })`);
    console.log(results.some(e=>!e[1])?'FAIL hit targets':'PASS hit targets',w,results.filter(e=>!e[1]));
    assert.ok(results.every(e=>e[1]));
    await shot(p,'retest/header-'+w);
    for(const [name,title] of Object.entries({'Connected':'Connection','How to play':'How to play','Settings':'Table settings','Scores':'Scores'})){
      if(name==='Connected'&&w<h)continue; // hidden in connected portrait mode
      const item=results.find(x=>x[0]===name);
      assert.ok(item,name);
      for(const type of ['mousePressed','mouseReleased'])await p.call('Input.dispatchMouseEvent',{type,x:item[2],y:item[3],button:'left',clickCount:1});
      await p.wait('document.querySelector("dialog[open]")?.getAttribute("aria-label")==='+JSON.stringify(title));
      console.log(w,'opened',title);
      if(name==='Scores'){await delay(250);await shot(p,'retest/scores-'+w)}
      await p.click('dialog[open] .rt-dismiss');
      await p.wait('!document.querySelector("dialog[open]")');
    }
  }
  clean(all);
}).catch(e=>{console.error(e);process.exitCode=1});

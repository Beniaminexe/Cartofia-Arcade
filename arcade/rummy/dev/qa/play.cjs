const assert=require('node:assert/strict');
const {setTimeout:delay}=require('node:timers/promises');
const {usingStack,shot,drag,waitFor}=require('./stack.cjs');
const view=p=>p.messages.findLast(m=>m.type==='events'||m.type==='match_start');
const lobby=p=>p.messages.findLast(m=>m.type==='room_update');
const seen=(p,fn,ms=12000)=>waitFor(()=>p.messages.findLast(fn),'received frame '+fn,ms);
const render=(p,seq=view(p).seq)=>p.wait('document.querySelector("#scene")?.dataset.renderedSeq==="'+seq+'"','render '+seq,45000);
const send=(p,msg)=>p.evaluate('rummyClient.send('+JSON.stringify(msg)+')');
async function act(p,action,code,seq=view(p).seq){
  const i=p.messages.length;
  await send(p,{type:'action',action,seq});
  const result=await waitFor(()=>p.messages.slice(i).find(m=>['error','events'].includes(m.type)),JSON.stringify(action));
  assert.equal(result.type==="error"?result.code:undefined,code,JSON.stringify([action,result.code,result.message,code]));
  if(code) {assert.ok(result.message);assert.equal(view(p).seq,seq===-1?view(p).seq:seq)}
  return result;
}
async function page(b,o,index,{tips=false,account=false,width=1440,height=900,link=''}={}){
  const p=await b.newPage();
  await p.resize(width,height,width<1000);
  await p.call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await p.call('Page.addScriptToEvaluateOnNewDocument',{source:
    (tips?'':"localStorage.setItem('rummy-tips','seen');")+
    "sessionStorage.setItem('rummy-guest',JSON.stringify('QA"+index+"'));"
    +"window.qaSends=[];const sendFrame=WebSocket.prototype.send;WebSocket.prototype.send=function(s){const m=JSON.parse(s);if(m.type==='action')qaSends.push(m.action);return sendFrame.call(this,s)}"});
  await p.navigate(o+(account?'/__dev/login/Tester'+index:link||'/arcade/rummy/'));
  await seen(p,m=>m.type==='welcome');
  return p;
}
async function room(b,o,n,{preset='quick',settings,account=false,extra=false}={}){
  const h=await page(b,o,0,{account});
  await h.click('#create-room');
  const first=await seen(h,m=>m.type==='room_update');
  await h.wait('document.querySelector("#invite-link")?.value');
  const link=await h.evaluate('document.querySelector("#invite-link").value');
  assert.equal(link,o+'/arcade/rummy/?join='+first.code);
  if(settings||preset!=='quick'){
    const i=h.messages.length;
    await send(h,{type:'set_settings',preset:settings?'custom':preset,...(settings?{settings}:{})});
    await waitFor(()=>h.messages.slice(i).find(m=>m.type==='room_update'),'settings');
  }
  const pages=[h];
  for(let i=1;i<n;i++){
    const p=await page(b,o,i,{link:link.slice(o.length),width:i===1?390:i===2?844:1440,height:i===1?844:i===2?390:900});
    await seen(p,m=>m.type==='room_update'&&m.you_seat===i);
    pages.push(p);
  }
  if(extra) await extra(pages);
  for(const p of pages)if(!lobby(p).seats[lobby(p).you_seat].ready)await p.click('[data-ready="true"]');
  await h.click('#start-match:enabled');
  await Promise.all(pages.map(p=>seen(p,m=>m.type==='match_start')));
  await Promise.all(pages.map(p=>render(p)));
  const v=view(h);
  assert.equal(v.settings_locked,true);
  assert.equal(v.state.wall_count,105-n*14);
  assert.equal(new Set(pages.flatMap(p=>view(p).you.rack)).size,n*14+1);
  assert.equal(new Set(v.seats.map(x=>x.avatar)).size,n);
  for(const [i,p] of pages.entries()){
    assert.equal(view(p).you.rack.length,i===v.state.first_player?15:14);
    assert.deepEqual(view(p).state.players,v.state.players);
    assert.equal(view(p).you_seat,i);
  }
  return pages;
}
const clean=pages=>pages.forEach(p=>assert.deepEqual(p.exceptions,[]));
const dispose=async pages=>Promise.all(pages.map(p=>p.dispose()));
const after=async(p,seq)=>seen(p,m=>m.type==='events'&&m.seq>seq);
const rack=p=>p.evaluate('[...document.querySelectorAll(".rt-slot")].map(e=>e.querySelector("img")?.dataset.tile||null)');
async function timeout(b,o){
  const pages=await room(b,o,2);
  const start=view(pages[0]), first=start.state.first_player, p=pages[1-first], other=pages[first];
  await act(other,{type:'discard',tile:view(other).you.rack[0]});
  await after(p,0);await render(p);
  await p.click('.rt-wall');await after(p,1);await render(p);
  await p.click('.rt-sort');const order=await rack(p);
  const old=view(p), id=old.match_id, count=p.messages.length;
  await p.call('Page.reload',{ignoreCache:true});
  const rejoin=await waitFor(()=>p.messages.slice(count).find(m=>m.type==='match_start'),'resume');
  assert.equal(rejoin.match_id,id);assert.equal(rejoin.seat_token,p.messages.find(m=>m.type==='match_start').seat_token);
  assert.equal(rejoin.state.phase,'play');assert.equal(rejoin.you_seat,old.you_seat);
  await render(p);assert.deepEqual(await rack(p),order);
  const switches=()=>other.messages.flatMap(m=>m.events||[]).filter(e=>e.type==='autopilot'&&e.seat===old.you_seat).map(e=>e.on);
  assert.deepEqual(switches(),[true,false]);
  console.log('Rejoined in play, rack persisted. Deadline change ms',rejoin.state.deadline_ms-old.state.deadline_ms);
  await shot(p,'session/rejoined');
  await seen(p,m=>m.automatic&&m.events?.some(e=>e.type==='discarded'&&e.seat===old.you_seat),56000);
  await render(p);await shot(p,'session/timeout');assert.deepEqual(switches(),[true,false,true]);
  await p.click('#rummy-reclaim');await seen(p,m=>m.events?.some(e=>e.type==='autopilot'&&!e.on)&&!m.seats[old.you_seat].autopilot&&m.seq>old.seq);
  await p.wait('document.querySelector("#rummy-reclaim").hidden');
  await shot(p,'session/reclaimed');
  await render(other);const seq=view(other).seq;await other.click('.rt-wall');await after(other,seq);await render(other);
  await other.click('[aria-label="Leave table"]');await other.click('dialog[open] .rt-btn.secondary');
  const end=await seen(p,m=>m.type==='match_end');assert.equal(end.reason,'last_standing');assert.deepEqual(end.winners,[1-first]);
  await p.wait('!!document.querySelector(".rt-podium[open]")');await shot(p,'session/resign');
  clean(pages);console.log('PASS timeout automatic discard, reclaim, mid-play resign, last standing',switches());
}
module.exports={assert,delay,usingStack,shot,drag,waitFor,view,lobby,seen,render,send,act,page,room,clean,dispose,after,rack};
if(require.main===module)usingStack(timeout,false).catch(e=>{console.error(e);process.exitCode=1});


// Scripted legal permutations with real serve.py, browser clients, protocol and timers.
const {assert,delay,usingStack,shot,drag,waitFor,view,seen,render,send,act,room,clean,after,rack,dispose,page}=require('./play.cjs');
const path=require('node:path');
const ids=s=>s?s.split(' ').map(x=>x.includes('.')?x:x+'.0'):[];
const form=s=>({tiles:ids(s)});
const opening=(...groups)=>({type:'open',melds:groups.map(form)});
const discard=tile=>({type:'discard',tile:ids(tile)[0]});
const draw={type:'draw'};
async function deal(hands,draws,indicator,test){
  const env={...process.env};
  process.env.PYTHONPATH=path.join(__dirname,'deals');
  process.env.PYTHONDONTWRITEBYTECODE='1';
  process.env.QA_PERMUTATION=JSON.stringify({hands:hands.map(ids),draws:ids(draws),indicator:ids(indicator)[0]});
  try {await usingStack(test)} finally {
    for(const key of ['PYTHONPATH','PYTHONDONTWRITEBYTECODE','QA_PERMUTATION']){
      if(env[key]===undefined)delete process.env[key];else process.env[key]=env[key];
    }
  }
}
function turns(pages){
  let seq=view(pages[0]).seq;
  const go=async(p,a,error)=>{
    if(view(p).seq<seq)await after(p,seq-1);
    const r=await act(p,a,error);
    if(!error)seq=r.seq;
    return r;
  };
  return go;
}
const ordered=pages=>{const i=view(pages[0]).state.first_player;return pages.slice(i).concat(pages.slice(0,i))};
async function direct(b,o,w,h){
  const pages=await room(b,o,2,{settings:{turn_timer:null,hand_limit:1}});
  const [a,p]=ordered(pages), go=turns(pages);
  assert.equal(view(a).state.deadline_ms,null);
  assert.deepEqual(view(a).you.legal_actions.map(x=>x.type),['discard','resign']);
  await go(p,draw,'not_your_turn');await go(a,draw,'wrong_phase');
  await go(a,discard('Y3'));
  await go(p,{type:'take',use:{}},'dead_discard');
  await go(p,draw);await go(p,opening('B10 B11 B12'),'first_round');
  await go(p,{type:'meld',...form('B10 B11 B12')},'not_opened');
  await go(p,discard('Y4'));
  await go(a,{type:'take',use:{open:[form('R10 R11 R12')]}},'take_unused');
  await go(a,draw);
  await go(a,opening('R10 R11 R12','Y5 Y5 K5'),'bad_request');
  await go(a,opening('R10 R11 K5'),'bad_formation');
  await go(a,opening('Y5 B5 K5'),'opening_needs_run');
  await go(a,opening('R10 R11 R12'),'opening_too_low');
  await go(a,opening('R5 JK R7','R10 R11 R12','Y5 B5 K5','K7 K8 K9'));
  await go(a,opening('R10 R11 R12'),'already_opened');
  await go(a,discard('Y6'));await go(p,draw);
  const opened=await go(p,opening('B10 B11 B12','R8 Y8 B8'));
  assert.equal(opened.events[0].total,45);
  await go(p,{type:'swap',tile:'Y7.0',meld:'f1',use:{}},'swap_invalid');
  await go(p,{type:'swap',tile:'R6.0',meld:'f1',use:{meld:form('Y7 B4 JK')}},'bad_formation');
  await render(p);const before=await rack(p);
  const stage=async()=>{
    await p.click('.rt-slot:has([data-tile="R6.0"])');
    await p.click('[data-joker="JK.0"]');
    await p.wait(`!!document.querySelector('.rt-slot[data-badge="USE ME"]')`);
  };
  await stage();
  await p.click('[data-form=f2]');await p.wait('!!document.querySelector(".rt-chooser")');
  await p.click('.rt-dismiss');await p.click('.rt-actions .secondary');
  assert.deepEqual(await rack(p),before);assert.equal(view(p).seq,opened.seq);
  await stage();await p.click('[data-form=f2]');await p.click('.rt-choice');
  const swapped=await after(p,opened.seq);assert.deepEqual(swapped.events.map(e=>e.type),['swapped','added']);
  assert.equal(swapped.state.players[swapped.you_seat].hand_points,100);
  assert.equal(swapped.state.players[view(a).you_seat].hand_points,70);
  await render(p);
  await go(p,discard('B4'));
  for(let i=0;i<16;i++){
    for(const q of [a,p]){
      const d=await go(q,draw);await go(q,{type:'discard',tile:d.you.rack.at(-1)});
      await delay(55);
    }
  }
  await go(a,draw);const offer=await go(a,discard('K10'));
  await after(p,offer.seq-1);await render(p);
  {
    await p.resize(w,h,w<1000);await delay(250);
    await p.evaluate('document.querySelector(".rt-history").scrollLeft=50');
    await delay(120);
    const box=await p.evaluate(`(()=>{const h=document.querySelector('.rt-history'),el=document.querySelector('.rt-take'),r=el.getBoundingClientRect(),badge=el.querySelector('span').getBoundingClientRect(),row=el.parentElement.getBoundingClientRect();return [h.scrollLeft,h.scrollWidth-h.clientWidth,el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2)),badge.top>=row.top&&badge.bottom<=row.bottom&&r.right<=row.right]})()`);
    assert.ok(box[0]>0&&box[0]<box[1]&&box[2]&&box[3],JSON.stringify(box));
    await p.evaluate("document.querySelector('[data-form=f4]').scrollIntoView({block:'nearest',inline:'nearest'})");
    await delay(200);
    await shot(p,'retest/row-'+w);
    const n=p.messages.length;
    await drag(p,'.rt-take','[data-form=f4]');
    const reply=await waitFor(()=>p.messages.slice(n).find(m=>m.type==='error'||m.type==='events'),'drop reply');
    const sent=await p.evaluate('qaSends.at(-1)');
    assert.deepEqual(sent,{type:'take',use:{add:{meld:'f4'}}});
    assert.equal(reply.type,'events',reply.message);
    assert.equal(reply.seq,offer.seq+1);
    assert.deepEqual(reply.events.map(e=>e.type),['took','added']);
    assert.equal(reply.state.phase,'play');
    assert.deepEqual(reply.state.discard_row,offer.state.discard_row.slice(0,-1));
    const last=reply.state.formations.find(f=>f.id==='f4').tiles.at(-1);
    assert.equal(last.tile,'K10.0');assert.equal(last.by,reply.you_seat);
    assert.equal(reply.state.players[reply.you_seat].hand_points,110);
    await render(p);
    await p.wait(`!!document.querySelector('[data-form=f4] [data-tile="K10.0"]')`);
    await p.evaluate("document.querySelector('[data-form=f4]').scrollIntoView({block:'nearest',inline:'nearest'})");
    await delay(150);await shot(p,'retest/direct-'+w);
    console.log('PASS direct take',w,h,box,sent,reply.seq,reply.state.phase,last);
  }
  clean(pages);
  await dispose(pages);
}
if(process.argv[2]==='direct')deal(['R10 R11 R12 Y5 B5 K5 K7 K8 K9 R5 JK R7 K10 Y2','B10 B11 B12 R8 Y8 B8 R6 Y7 Y9 B6 K2 K3 B2 B3'],'Y3 Y4 Y6 B4','R4',async(b,o)=>{
  // Every successful take consumes the discard, so start a fresh hand per viewport.
  for(const [w,h] of [[1440,900],[844,390],[390,844]])await direct(b,o,w,h);
}).catch(e=>{console.error(e);process.exitCode=1});
module.exports={deal,turns,ordered,ids,form,opening,discard,draw};




const {deal,turns,ordered,ids,form,opening,discard,draw}=require('./controlled.cjs');
const {assert,delay,room,view,render,clean,shot,seen,send,act,after,dispose,waitFor,rack,drag}=require('./play.cjs');
async function cases(b,o){
  for(const [min,needs,wait,allow] of [[45,true,true,true],[50,false,false,false],[50,true,false,true],[45,false,true,false]]){
    const pages=await room(b,o,3,{settings:{opening_min:min,opening_needs_run:needs,wait_first_round:wait,discard_in_opening:allow,turn_timer:null}});
    const [a,p,c]=ordered(pages),go=turns(pages);
    const revision=view(a).seq;
    await send(pages[0],{type:'set_settings',preset:'classic'});
    await seen(pages[0],m=>m.type==='error'&&m.code==='settings_locked');
    assert.equal(view(a).seq,revision);
    await go(a,discard('Y3'));
    await go(p,draw);
    await go(p,discard('K3'));
    const take={type:'take',use:{open:[form('K3 K4 K5'),form('Y10 Y11 Y12'),form('B6 B7 B8')]}};
    if(!allow)await go(c,take,'opening_from_discard');
    else if(wait)await go(c,take,'first_round');
    else{
      const result=await go(c,take);
      assert.equal(result.events[1].total,60);assert.equal(result.state.discard_row.length,1);
    }
    if(!allow||wait)await go(c,draw);
    await go(c,discard('K6'));
    await go(a,draw);
    const exact=opening('R10 R11 R12','Y5 B5 R5');
    const sets=opening('R10 K10 B10','R11 K11 B11');
    if(needs)await go(a,sets,'opening_needs_run');
    if(min===50)await go(a,exact,'opening_too_low');
    const result=await go(a,needs?(min===45?exact:opening('R10 R11 R12 R13','Y5 B5 R5')):sets);
    assert.equal(result.events[0].total,needs?(min===45?45:55):60);
    await go(a,discard('K2'));
    await go(p,{type:'take',use:{add:{meld:'f1'}}},'not_opened');
    await go(p,draw);
    await go(p,{type:'open',melds:[{tiles:['Y1.0','Y1.0','Y1.0']}]},'bad_request');
    await go(p,{type:'meld',...form('B2 B3 B4')},'not_opened');
    await go(p,{type:'add',tile:'B2.0',meld:'f1'},'not_opened');
    await go(p,{type:'swap',tile:'B2.0',meld:'f1',use:{}},'not_opened');
    const prior=view(p);
    await act(p,{type:'discard',tile:'B2.0'},'stale_action',-1);
    await delay(150);
    const snap=view(p);
    assert.equal(snap.seq,prior.seq);assert.deepEqual(snap.you.rack,prior.you.rack);
    console.log('PASS first round / discard use / opening / stale',min,needs,wait,allow);
    clean(pages);await dispose(pages);
  }
}
async function duplicate(b,o){
  const pages=await room(b,o,3,{settings:{wait_first_round:false,turn_timer:null}});
  const [a,p,c]=ordered(pages),go=turns(pages);
  await go(a,{type:'resign'});await go(p,{type:'take',use:{}},'empty_discard');
  await go(p,draw);
  await go(p,opening('R5 R6 JK','B10 B11 B12'),'joker_ambiguous');
  const opened=await go(p,opening('R5 JK R7','B10 B11 B12'));
  const action={type:'swap',tile:'R6.0',meld:'f1',use:{meld:form('JK R6 R8')}};
  const start=p.messages.length;
  await send(p,{type:'action',seq:opened.seq,action});
  const err=await waitFor(()=>p.messages.slice(start).find(m=>m.type==='error'),'duplicate ID');
  assert.equal(err.code,'bad_request');assert.equal(err.message,'Bad or repeated tile ID.');
  await render(p);await p.wait('document.querySelector("#error-message").textContent==="Bad or repeated tile ID."');
  await shot(p,'retest/duplicate-swap');
  const cursor=p.messages.length;
  await send(p,{type:'sync'});
  const snap=await waitFor(()=>p.messages.slice(cursor).find(m=>m.type==='match_start'),'fresh server snapshot');
  assert.equal(snap.seq,opened.seq);assert.deepEqual(snap.you.rack,opened.you.rack);
  assert.deepEqual(snap.state.formations,opened.state.formations);
  console.log('PASS duplicate replacement, same seq, rack and formations after sync',err.code,err.message);
  const d=await go(p,discard('K3'));assert.equal(d.state.discard_row[0].dead,false);
  await go(c,{type:'take',use:{open:[form('K3 K4 K5'),form('B7 B8 B9 B10.1 B11.1')]}});
  assert.equal(view(c).state.discard_row.length,0);clean(pages);console.log('PASS empty row and first resignation');
}
(async()=>{
  if(!process.argv[2])await deal(['R10 R11 R12 R13 Y5 B5 R5 K10 B10 K11 B11 K2','K3 B2 B3 B4','K4 K5 Y10 Y11 Y12 B6 B7 B8 K6'],'Y3 Y2 Y4 Y6','R4',cases);
  await deal(['','R5 R6 R7 R8 JK B10 B11 B12 K3','K4 K5 B7 B8 B9 B10.1 B11.1'],'Y3 Y2','R4',duplicate);
})().catch(e=>{console.error(e);process.exitCode=1});

const {deal,turns,ordered,ids,form,opening,discard,draw}=require('./controlled.cjs');
const {assert,delay,view,room,clean,after,shot,render,seen,dispose,send,page,waitFor}=require('./play.cjs');
const base=['R10 R11 R12 R13 R1 B1 B2 B3 Y4 Y5 Y6 K7 K8 JK','R7 Y7 B7 R8 Y8 B8 R9 Y9 B9 K3 K4 B6 B10 B11'];
async function run(atu,joker,limit,clock,bonus,penalty){
  const settings={hand_limit:limit,turn_timer:clock,atu,joker_close_doubles:joker,close_bonus:bonus,no_meld_penalty:penalty,
    opening_min:atu?45:50,opening_needs_run:atu,wait_first_round:atu,discard_in_opening:atu,reshuffle_wall:atu};
  await deal(base,'Y3 Y2 K9 Y12 K10',atu?'R1.1':'',async(b,o)=>{
    const pages=await room(b,o,2,{settings});
    const player=pages[0];let v=view(player),totals=[0,0];
    const first=v.state.first_player;
    assert.equal(v.state.double_hand,atu);
    assert.equal(v.state.atu_holder,atu?first:null);
    assert.equal(v.state.deadline_ms===null,clock==null);
    if(clock)assert.ok(Math.abs(v.state.deadline_ms-Date.now()-clock*1000)<5000);
    const watcher=await page(b,o,'watch');
    await send(watcher,{type:'join_room',code:v.code,spectate:true});
    await seen(watcher,m=>m.type==='match_start');
    assert.equal(view(watcher).you.rack,null);assert.deepEqual(view(watcher).you.legal_actions,[]);
    const go=turns(pages);
    for(let h=1;h<=limit;h++){
      const i=(first+h-1)%2,j=1-i,a=pages[i],p=pages[j];
      if(h>1)await seen(a,m=>m.state?.hand===h);
      assert.equal(view(a).state.first_player,i);
      assert.equal(view(a).state.last_hand,null);
      assert.deepEqual(view(a).state.players.map(e=>e.total),totals);
      await go(a,discard('Y3'));
      const d=await go(p,draw);assert.equal(d.you.legal_actions.some(e=>e.type==='open'),!atu);
      await go(p,discard('Y2'));
      if(!atu)await go(a,{type:'take',use:{open:[form('Y2 Y4 Y5')]}},'opening_from_discard');
      await go(a,draw);
      const op=opening('R10 R11 R12 R13 R1','B1 B2 B3','Y4 Y5 Y6','K7 K8 K9');
      const all=structuredClone(op);all.melds[2]={...form('Y4 Y5 Y6 JK'),jokers:{'JK.0':'Y3'}};
      await go(a,all,'must_keep_tile');
      const opened=await go(a,op);
      assert.equal(opened.events[0].total,95);
      assert.equal(opened.state.players[i].hand_points,130+(atu?50:0));
      assert.deepEqual(opened.you.rack,['JK.0']);
      await go(a,discard('JK'),'cannot_close_yet');
      await go(a,{type:'add',tile:'JK.0',meld:'f3',jokers:{'JK.0':'Y3'}},'must_keep_tile');
      if(h===1){
        await render(a);assert.match(await a.evaluate('document.querySelector(".rt-actions .primary").innerText'),/End turn/i);
        await shot(a,'scores/keep-'+limit);
      }
      await go(a,{type:'end_turn'});await go(p,draw);await go(p,discard('Y12'));await go(a,draw);
      const added=await go(a,{type:'add',tile:'K10.0',meld:'f4'});
      await go(a,{type:'end_turn'},'end_turn_not_allowed');
      const end=await go(a,discard('JK'));
      const last=end.state.last_hand;
      assert.deepEqual(end.state.discard_row,added.state.discard_row);
      assert.equal(last.closing_tile,'JK.0');assert.equal(last.closer,i);assert.equal(last.reason,'closed');
      assert.equal(last.revealed[j].length,14);assert.equal(last.revealed[i].length,0);
      const factor=(atu?2:1)*(joker?2:1),score=(140+(atu?50:0)+bonus)*factor;
      assert.deepEqual(last.breakdown[i],{table:140,rack:0,atu:atu?50:0,close:bonus,penalty:0,multiplier:factor,score});
      totals[i]+=score;totals[j]-=penalty*(atu?2:1);assert.deepEqual(last.totals,totals);
      const spec=await seen(watcher,m=>m.state?.last_hand?.hand===h);
      assert.deepEqual(spec.state.last_hand,last);
      assert.ok(watcher.messages.flatMap(m=>m.events||[]).filter(e=>e.type==='drew').every(e=>!('tile' in e)));
      if(h<limit){
        assert.equal(end.state.phase,'hand_over');assert.ok(Math.abs(end.state.deadline_ms-Date.now()-15000)<1500);
        await render(a);if(h===1)await shot(a,'scores/summary-'+limit);
        await go(a,{type:'continue'});const start=await go(p,{type:'continue'});
        assert.equal(start.state.hand,h+1);
      }else{
        assert.equal(end.state.phase,'finished');
        const result=await seen(a,m=>m.type==='match_end');
        assert.deepEqual(result.totals,totals);assert.equal(result.hands_played,limit);
        assert.deepEqual(result.winners,totals.flatMap((x,k)=>x===Math.max(...totals)?[k]:[]));
        await render(a);await shot(a,'scores/podium-'+limit);
        console.log('PASS',settings,'totals',totals,'winners',result.winners);
      }
      await delay(150);
    }
    clean([...pages,watcher]);
  });
}
(async()=>{
  for(const config of [[true,true,1,45,50,100],[false,false,2,null,100,200],[true,false,3,60,100,100],[false,true,4,90,50,200],[true,true,5,null,100,200]])await run(...config);
})().catch(e=>{console.error(e);process.exitCode=1});

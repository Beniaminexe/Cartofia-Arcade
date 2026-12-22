const {deal,turns,ordered,ids,form,opening,discard,draw}=require('./controlled.cjs');
const {assert,delay,room,view,render,clean,shot,seen,send,act,after,dispose,waitFor}=require('./play.cjs');
async function reserveDiscard(kind){
  const swap=kind==='swap',add=kind==='add';
  const first=swap?'R5 JK R7 R9 R10 R11 R12 R13':'R10 R11 R12 R13 R1 Y4 Y5 Y6';
  const middle=swap?['R5 JK R7','R9 R10 R11 R12 R13']:['R10 R11 R12 R13 R1','Y4 Y5 Y6'];
  const hand=first+' B2 B3 B4 B5 K7 '+(swap?'R6':add?'K10':'K8');
  const draws=(swap||add)?'Y3 Y2 K8 Y12 '+(swap?'B5':'K11'):'Y3 Y2 Y7 '+(kind==='take'?'K9':'Y12 K9');
  // For end_turn cases the third formation needs K7 K8 K9. K9 arrives as the fourth group via a spare tile.
  const aHand=(swap||add)?hand.replace('B5 ','K9 '):hand;
  await deal([aHand,''],draws,'Y13',async(b,o)=>{
    const pages=await room(b,o,2,{settings:{turn_timer:null,hand_limit:1}});
    const [a,p]=ordered(pages),go=turns(pages);
    await go(a,discard('Y3'));await go(p,draw);await go(p,discard('Y2'));await go(a,draw);
    const op=opening(...middle,swap||add?'B2 B3 B4':'B2 B3 B4 B5');
    if(swap||add)op.melds.push(form('K7 K8 K9'));
    await go(a,op);
    await go(a,swap||add?{type:'end_turn'}:discard('Y7'));
    await go(p,draw);await go(p,discard(kind==='take'?'K9':'Y12'));
    let action;
    if(kind==='take'){
      await go(a,{type:'take',use:{meld:form('K7 K8 Y7')}},'take_unused');
      action={type:'take',use:{meld:form('K7 K8 K9')}};
    }else{
      await go(a,draw);
      if(kind==='meld')action={type:'meld',...form('K7 K8 K9')};
      if(add){
        await go(a,{type:'add',tile:'K11.0',meld:'f4'},'bad_add');
        await go(a,{type:'add',tile:'K10.0',meld:'f4'});
        // RULES 7: the last tile may be added instead of discarded. Through the real page: a tap asks, then closes.
        await render(a);
        assert.match(await a.evaluate('document.querySelector(".rt-message small").textContent'),/add your last tile/i);
        await a.click('.rt-slot:has(img[data-tile="K11.0"])');
        await a.click('[data-form="f4"]');
        await a.wait('/Close by adding/.test(document.querySelector("dialog[open]")?.textContent||"")','close question');
        await shot(a,'edges/close-by-add');
        const count=a.messages.length;
        await a.click('dialog[open] .rt-btn:last-of-type');
        const end=await waitFor(()=>a.messages.slice(count).find(m=>m.events?.some(e=>e.type==='closed')),'closed by add');
        assert.deepEqual(end.events.slice(0,3).map(e=>e.type),['added','closed','hand_ended']);
        assert.equal(end.state.last_hand.closing_tile,null);
        assert.equal(end.state.last_hand.closer,end.you_seat);
        assert.equal(end.state.phase,'finished');
        console.log('PASS close by adding the last tile, by tap');clean(pages);
        return;
      }
      if(swap){
        await go(a,{type:'add',tile:'B5.0',meld:'f3'});
        action={type:'swap',tile:'R6.0',meld:'f1',use:{add:{meld:'f3',jokers:{'JK.0':'B6'}}}};
      }
    }
    const before=view(a);
    await go(a,action,'must_keep_tile');
    const offset=a.messages.length;
    await send(a,{type:'sync'});
    const fresh=await waitFor(()=>a.messages.slice(offset).find(m=>m.type==='match_start'),'unchanged hand');
    assert.equal(fresh.seq,before.seq);
    assert.deepEqual(fresh.you.rack,before.you.rack);
    assert.deepEqual(fresh.state.discard_row,before.state.discard_row);
    assert.deepEqual(fresh.state.formations,before.state.formations);
    assert.equal(fresh.state.last_hand,null);
    if(swap||add){
      const final=await go(a,{type:'discard',tile:fresh.you.rack[0]});
      assert.equal(final.state.last_hand.closing_tile,fresh.you.rack[0]);
      assert.equal(final.state.last_hand.closer,final.you_seat);
      assert.equal(final.state.phase,'finished');
    }
    console.log('PASS must_keep_tile on',kind,'with unchanged state');clean(pages);
  });
}
async function resigned(b,o){
  const pages=await room(b,o,3,{settings:{turn_timer:90,hand_limit:2,wait_first_round:false}});
  const [a,p,c]=ordered(pages),go=turns(pages),j=view(p).you_seat,k=view(c).you_seat;
  assert.equal(view(a).state.atu_holder,null);assert.ok(view(a).state.double_hand);
  const first=await go(a,discard('Y3'));
  assert.equal(first.state.atu_holder,j);assert.ok(first.events.some(e=>e.type==='atu_announced'&&e.tile==='JK.1'));
  await go(p,draw);
  const op=await go(p,opening('Y1 B1 JK.1','K7 K8 K9'));
  assert.equal(op.events[0].total,90);assert.equal(op.state.players[j].hand_points,165);
  const out=await go(p,{type:'resign'});
  assert.equal(out.state.current_seat,k);assert.equal(out.state.phase,'draw');
  assert.equal(out.you.rack,null);assert.equal(out.state.players[j].hand_points,0);
  assert.equal(out.state.formations.length,2);
  await go(c,draw);
  await go(c,opening('R10 R11 R12','Y5 B5 K5'));
  await go(c,{type:'add',tile:'K10.0',meld:'f2'});
  const x=await go(c,{type:'swap',tile:'R1.0',meld:'f1',use:{meld:form('R5 JK.1 R7')}});
  assert.equal(x.state.players[k].hand_points,140);
  assert.equal(x.state.players[j].hand_points,0);
  assert.equal(x.state.formations[0].tiles[0].by,k);assert.equal(x.state.formations.at(-1).tiles[1].by,k);
  await render(c);await shot(c,'edges/resigned-forms');
  await go(c,discard('B12'));
  let last;
  for(let t=0;t<61;t++){
    const q=t%2?c:a,d=await go(q,draw);
    last=await go(q,{type:'discard',tile:d.you.rack.at(-1)});
    if(last.state.phase==='hand_over')break;
    await delay(100);
  }
  const summary=last.state.last_hand;
  assert.ok(!(j in summary.revealed)&&!(j in summary.breakdown));
  assert.equal(summary.totals[j],0);assert.equal(summary.breakdown[k].table,140);
  assert.equal(summary.breakdown[k].atu,0);
  const penalty=summary.revealed[k].reduce((s,t)=>s+(t.startsWith('JK')?50:+t.slice(1,-2)===1?25:+t.slice(1,-2)>9?10:5),0);
  assert.equal(summary.breakdown[k].rack,-penalty);
  await render(c);await shot(c,'edges/resigned-summary');
  await go(a,{type:'continue'});const d=await go(c,{type:'continue'});
  assert.equal(d.state.first_player,k);assert.equal(d.state.players[j].rack_count,0);assert.equal(d.state.wall_count,77);
  const resign=await go(c,{type:'resign'});assert.equal(resign.state.end_reason,'last_standing');
  assert.deepEqual(resign.state.winners,[view(a).you_seat]);assert.ok(summary.totals[view(a).you_seat]<0);
  await render(c);await shot(c,'edges/last-standing');console.log('PASS resignation, add + swap on resigned, score, skip, last standing',summary.totals);
  clean(pages);
}
(async()=>{
  if(process.argv[2]!=='resign')for(const kind of ['take','meld','add','swap'])await reserveDiscard(kind);
  await deal(['','Y1 B1 JK.1 K7 K8 K9','R10 R11 R12 Y5 B5 K5 K10 R1 R5 R7'],'Y3 Y2 B12','JK',resigned);
})().catch(e=>{console.error(e);process.exitCode=1});

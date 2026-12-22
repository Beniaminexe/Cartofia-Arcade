// Ordinary random deals. Six local players cooperate to set up a legal use of the retained tile.
// Every run logs its match seeds and deals (INBOX #38): qa/seed/sitecustomize.py appends them to
// QA_SEED_LOG (default qa/tmp/six-<time>.seeds). Replay a deal with QA_SEED=<seed>.
{
  const path = require('node:path'), fs = require('node:fs');
  if (!process.env.QA_SEED_LOG) {
    fs.mkdirSync(path.join(__dirname, 'tmp'), { recursive: true });
    process.env.QA_SEED_LOG = path.join(__dirname, 'tmp', 'six-' + new Date().toISOString().replace(/\D/g, '').slice(0, 14) + '.seeds');
  }
  process.env.PYTHONPATH = [path.join(__dirname, 'seed'), process.env.PYTHONPATH].filter(Boolean).join(path.delimiter);
  console.log('seed log', process.env.QA_SEED_LOG);
  process.on('exit', () => { try { console.log(fs.readFileSync(process.env.QA_SEED_LOG, 'utf8').split('\n').filter(l => l.startsWith('seed ')).join(' | ')); } catch {} });
}
const {assert,delay,usingStack,shot,drag,waitFor,view,seen,render,act,room,clean,dispose,after,rack}=require('./play.cjs');
const rules=require('../../validate.js');
function plan(hand,offers){
  for(const top of offers){
    const tiles=[top,...hand], groups=[];
    function scan(start,ids,mask){
      if(ids.length>=3){
        const layout=rules.formationLayouts(ids)[0];
        if(layout){
          const jokers=Object.fromEntries(layout.tiles.filter(t=>t.as).map(t=>[t.tile,layout.kind==='run'?t.as:'R'+t.as]));
          groups.push({mask, spec:{tiles:ids,...(Object.keys(jokers).length?{jokers}:{})}});
        }
      }
      if(ids.length<5)for(let i=start;i<tiles.length;i++)scan(i+1,[...ids,tiles[i]],mask|(1<<i));
    }
    scan(0,[],0);
    function find(open,mask,start){
      if(mask&1 && rules.validateOpening(open,{opening_min:45,opening_needs_run:true}).ok)return open;
      if(open.length===4)return;
      for(let i=start;i<groups.length;i++){
        const g=groups[i];if(g.mask&mask||(!mask&&!(g.mask&1)))continue;
        const out=find([...open,g.spec],mask|g.mask,i+1);if(out)return out;
      }
    }
    const open=find([],0,0);if(open)return {top,open};
  }
}
async function six(b,o){
  for(let attempt=1;attempt<=8;attempt++){
    const pages=await room(b,o,6,{preset:'classic'});
    const first=view(pages[0]).state.first_player, at=i=>pages[(first+i)%6];
    const p=at(4),giver=at(3);
    let use=plan(view(p).you.rack,view(giver).you.rack);
    if(!use){console.log('No take-opening pair on deal',attempt);await dispose(pages);continue}
    let seq=0;
    for(let i=0;i<=21;i++){
      const current=at(i);
      if(i)await after(current,seq-1);
      assert.equal(view(current).state.current_seat,view(current).you_seat);
      if(i){
        const x=await act(current,{type:'draw'});seq=x.seq;
        if(i===21)assert.equal(x.events.find(e=>e.type==='drew').tile,x.state.atu_indicator);
      }
      const tile=i===21?use.top:view(current).you.rack.at(-1);
      const d=await act(current,{type:'discard',tile});seq=d.seq;
      assert.equal(d.state.discard_row.at(-1).dead,i===0);
      if(i===20){await after(p,seq-1);await render(p);await shot(p,'six/before')}
      await delay(70);
    }
    const v=await after(p,seq-1);
    assert.deepEqual(v.events.map(e=>e.type),['discarded','wall_reshuffled','turn_started']);
    assert.equal(v.state.wall_count,21);assert.equal(v.state.discard_row.length,1);
    assert.equal(v.state.discard_row[0].tile,use.top);assert.deepEqual(v.events[1].discard_row,v.state.discard_row);
    assert.ok(v.you.legal_actions.some(a=>a.type==='take'));
    const line="The wall's empty. The discards are shuffled into a new wall.";
    await seen(p,m=>m.type==='chat'&&m.name==='Tofi'&&m.system&&m.text===line);
    await render(p);
    assert.equal(await p.evaluate("document.querySelector('.rt-count').textContent"),'21');
    await shot(p,'six/reshuffle');
    await p.click('.rt-chat');await p.wait('document.querySelector("#table-chat").innerText.includes('+JSON.stringify(line)+')');
    await delay(300);await shot(p,'six/tofi');await p.click('[data-social="close-chat"]');
    const before=await rack(p);
    await drag(p,'.rt-take','.rt-slot:not([data-drag])');
    await p.wait('!!document.querySelector(".rt-slot[data-badge]")');
    await shot(p,'six/staged');await p.click('.rt-actions .secondary');
    assert.deepEqual(await rack(p),before);assert.equal(view(p).seq,seq);
    const took=await act(p,{type:'take',use:{open:use.open}});
    assert.deepEqual(took.events.map(e=>e.type),['took','opened']);assert.equal(took.state.discard_row.length,0);
    await render(p);await shot(p,'six/taken');
    console.log('PASS six, 21 new wall, Tofi, top staged, cancelled and used. Opening',took.events[1].total);
    await act(p,{type:'take',use:{}},'wrong_phase');
    const x=await act(p,{type:'discard',tile:took.you.rack.at(-1)});
    let last=x;
    for(let i=23;i<44;i++){
      const current=at(i);await after(current,last.seq-1);
      const d=await act(current,{type:'draw'});
      last=await act(current,{type:'discard',tile:d.you.rack.at(-1)});await delay(80);
    }
    assert.equal(last.state.phase,'hand_over');assert.equal(last.state.last_hand.reason,'wall_empty');
    assert.equal(last.state.wall_count,0);assert.equal(last.state.last_hand.closer,null);
    await after(p,last.seq-1);await render(p);await shot(p,'six/empty');
    console.log('PASS no second reshuffle, wall_empty and active rack reveal',Object.keys(last.state.last_hand.revealed).length);
    const next=await seen(p,m=>m.state?.hand===2,20000);
    assert.equal(next.state.first_player,(first+1)%6);assert.equal(next.state.last_hand,null);
    console.log('PASS 15s auto deal and rotation');clean(pages);return;
  }
  throw Error('No suitable deal');
}
usingStack(six,false).catch(e=>{console.error(e);process.exitCode=1});

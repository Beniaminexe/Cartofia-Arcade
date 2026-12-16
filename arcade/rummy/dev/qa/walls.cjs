const {assert,delay,usingStack,shot,view,room,act,clean,after,render,dispose,seen}=require('./play.cjs');
async function empty(b,o,n,shuffle,atu){
  const pages=await room(b,o,n,{settings:{hand_limit:1,turn_timer:null,atu,reshuffle_wall:shuffle}});
  const initial=view(pages[0]),start=initial.state.first_player;
  const size=105-14*n,willShuffle=shuffle&&n>=5;
  let seq=0,rebuilt=0;
  const tiles=new Set(pages.flatMap(p=>view(p).you.rack));
  assert.equal(initial.state.atu_indicator!==null,atu);
  const twin=atu?initial.state.atu_indicator.replace(/\d$/,x=>1-Number(x)):null;
  const holder=pages.findIndex(p=>view(p).you.rack.includes(twin));
  let announced=null;
  for(let t=0;t<=size*(willShuffle?2:1);t++){
    const seat=(start+t)%n,p=pages[seat];
    if(t)await after(p,seq-1);
    const v=view(p);
    if(holder===seat)announced=seat;
    assert.equal(v.state.atu_holder,announced);
    assert.equal(v.state.first_round,t<n);assert.equal(v.state.current_seat,seat);
    let tile=v.you.rack.at(-1);
    if(t){
      const draw=await act(p,{type:'draw'});tile=draw.events.find(e=>e.type==='drew').tile;
      if(t<=size){assert.ok(!tiles.has(tile));tiles.add(tile)}
      if(t===size&&atu)assert.equal(tile,v.state.atu_indicator);
      assert.equal(draw.state.wall_count,v.state.wall_count-1);
      assert.equal(draw.state.atu_holder,announced);
    }
    const d=await act(p,{type:'discard',tile});seq=d.seq;
    const r=d.events.find(e=>e.type==='wall_reshuffled');
    if(r){
      rebuilt++;assert.equal(t,size);assert.equal(r.wall_count,size);
      assert.deepEqual(r.discard_row,[{tile,by:seat,dead:false}]);
      assert.ok(!('wall' in r));assert.ok(!('seed' in r));
    }
    if(t===size&&willShuffle){await render(p);await shot(p,'walls/refill-'+n)}
    await delay(65);
  }
  assert.equal(tiles.size,106);assert.equal(rebuilt,Number(willShuffle));
  const end=await seen(pages[0],m=>m.type==='match_end');
  assert.deepEqual(end.winners,pages.map((_,i)=>i));assert.equal(end.reason,'hands');
  const final=view(pages[0]);
  assert.equal(final.state.last_hand.reason,'wall_empty');assert.equal(final.state.current_seat,null);
  assert.ok(!final.you.legal_actions.length);
  assert.ok(end.totals.every(t=>t===(initial.state.double_hand?-200:-100)));
  await render(pages[0]);await shot(pages[0],'walls/tie-'+n+'-'+(shuffle?'on':'off'));
  clean(pages);await dispose(pages);
  console.log('PASS',n,'seats, atu',atu,'106 distinct, wall',size,'rebuilt',rebuilt,'tie',end.totals);
}
usingStack(async(b,o)=>{
  for(const tuple of [[5,true,true],[6,false,true],[5,false,false],[4,true,true],[3,true,false],[2,true,true]])await empty(b,o,...tuple);
}).catch(e=>{console.error(e);process.exitCode=1});

const {deal,turns,ordered,ids,form,opening,discard,draw}=require('./controlled.cjs');
const {assert,delay,room,view,render,clean,shot,seen,send,act,after,dispose,waitFor,rack,drag}=require('./play.cjs');
const reds=Array.from({length:13},(_,i)=>'R'+(i+1)).join(' ');
async function check(b,o){
  const pages=await room(b,o,2,{settings:{turn_timer:null,opening_min:50}});
  const [p,q]=ordered(pages),go=turns(pages);
  await p.resize(844,390,true);await delay(300);
  await go(p,discard('Y3'));await go(q,draw);await go(q,discard('Y2'));
  await after(p,2);await render(p);
  const ui=p.evaluate;
  const order=await rack(p);
  await p.click('.rt-take');await p.resize(390,844,true);await delay(300);
  await p.click('.rt-actions .secondary');
  assert.deepEqual((await rack(p)).filter(Boolean).sort(),order.filter(Boolean).sort());
  assert.equal(view(p).seq,3);
  await p.resize(844,390,true);await delay(300);
  await drag(p,'.rt-wall','[data-slot="22"]');await after(p,3);await render(p);
  assert.equal((await rack(p))[22],'Y4.0');
  const swap=async(i,j)=>drag(p,'[data-slot="'+i+'"]','[data-slot="'+j+'"]');
  for(let i=0;i<13;i++){let from=(await rack(p)).indexOf('R'+(i+1)+'.0');if(i!==from)await swap(from,i)}
  if((await rack(p))[13])await swap(13,20);
  const bars=()=>ui('[...document.querySelectorAll(".rt-bar")].map(el=>[el.dataset.size,el.textContent])');
  console.log('landscape',await bars());
  assert.equal((await bars())[0][0],'13');await shot(p,'edges/full-run-landscape');
  const valid=await ui('RummyRules.validateFormation('+JSON.stringify(ids(reds))+')');assert.equal(valid.ok,true);
  await p.resize(390,844,true);await delay(300);console.log('portrait',await bars());
  assert.equal((await rack(p)).filter(Boolean).length,15);
  await shot(p,'edges/full-run-portrait');
  await p.click('.rt-bar[data-size="9"]');await p.click('.rt-bar[data-size="4"]');
  await shot(p,'edges/full-run-split');
  console.log('portrait action',await ui('document.querySelector(".rt-actions").innerText'));
  await p.click('.rt-actions .secondary');
  await p.resize(844,390,true);await delay(300);
  for(let i=0;i<13;i++){let from=(await rack(p)).indexOf('R'+(i+1)+'.0');if(i!==from)await swap(from,i)}
  if((await rack(p))[13])await swap(13,20);
  await drag(p,'.rt-bar[data-size="13"]','.rt-mine .rt-forms');
  await p.wait('!!document.querySelector(".rt-stage")');
  assert.equal(view(p).seq,4);await p.click('.rt-actions .primary');
  const r=await after(p,4);
  assert.equal(r.events[0].formations.length,1);assert.equal(r.events[0].total,85);
  assert.equal(r.state.players[r.you_seat].hand_points,105);
  await render(p);await shot(p,'edges/full-run-opened');clean(pages);
  console.log('PASS 13 issued as a single formation from landscape, rotation and take cancel retained all tiles');
}
deal([reds+' K2',''],'Y3 Y2 Y4','B9',check).catch(e=>{console.error(e);process.exitCode=1});

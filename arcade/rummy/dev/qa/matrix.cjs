const {usingStack,assert,page,seen,lobby,waitFor,shot,clean,delay,render,view}=require('./play.cjs');
const all={
  opening_min:[45,50],opening_needs_run:[true,false],discard_in_opening:[true,false],
  wait_first_round:[true,false],atu:[true,false],no_meld_penalty:[100,200],close_bonus:[50,100],
  joker_close_doubles:[true,false],reshuffle_wall:[true,false],hand_limit:[1,2,3,4,5],turn_timer:[45,60,90,null]
};
async function matrix(b,o){
  const p=await page(b,o,0);
  await p.click('#create-room');await seen(p,m=>m.type==='room_update');
  await p.wait('!!document.querySelector("#room-settings select")');
  assert.equal(await p.evaluate('document.querySelector("[data-preset=party]").disabled'),true);
  for(const preset of ['classic','quick','custom']){
    const n=p.messages.length;
    await p.click('[data-preset='+preset+']');await waitFor(()=>p.messages.slice(n).some(m=>m.type==='room_update'),'preset');
    const r=lobby(p);
    assert.equal(r.settings.hand_limit,preset==='quick'?1:3);assert.equal(r.settings.turn_timer,preset==='quick'?45:60);
    console.log('preset click',preset,'server',r.preset);
  }
  const peer=await page(b,o,1,{link:'/arcade/rummy/?join='+lobby(p).code});
  await seen(peer,m=>m.type==='room_update');
  for(const [key,options] of Object.entries(all)){
    const sel='[name='+key+']';
    assert.equal(await peer.evaluate('document.querySelector("'+sel+'").disabled'),true);
    for(const v of options){
      if(lobby(p).settings[key]===v)continue;
      const n=peer.messages.length;
      if(typeof v==='boolean')await p.click(sel);
      else await p.evaluate(`(()=>{let el=document.querySelector("${sel}");el.value="${v}";el.dispatchEvent(new Event("change",{bubbles:true}))})()`);
      await waitFor(()=>peer.messages.slice(n).find(m=>m.type==='room_update'&&m.settings[key]===v),'setting '+key+'='+v);
      await delay(100);
    }
  }
  assert.equal(lobby(peer).preset,'custom');await shot(p,'settings/custom');
  await peer.click('[data-ready=true]');await p.click('#start-match:enabled');
  await seen(p,m=>m.type==='match_start');await render(p);
  assert.equal(view(p).settings_locked,true);assert.deepEqual(view(p).settings,lobby(peer).settings);
  assert.equal(view(p).state.deadline_ms,null);assert.equal(view(p).state.atu_indicator,null);
  await p.click('[aria-label="How to play"]');
  const help=await p.evaluate('document.querySelector("dialog[open]").innerText');
  for(const s of ['50 points','+100','costs 200','must open before'])assert.ok(help.includes(s),s);
  for(const s of ['round one','double your','indicator','with a run or'])assert.ok(!help.includes(s),s);
  await shot(p,'settings/help');console.log('PASS every lobby option + peer + custom help');
  // Run actual validator in Chromium. Independent fixture oracles, including settings-dependent openings.
  const suites=['formations','values','rack_values','openings','adds','swaps'];
  const fixtures=Object.fromEntries(suites.map(n=>[n,require('../fixtures/'+n+'.json').cases]));
  const actual=await p.evaluate(`(f=>{const r=RummyRules;const ops={
    formations:c=>r.validateFormation(c.tiles,c.jokers),values:c=>r.formationValue(c.formation,c.phase),
    rack_values:c=>r.rackValue(c.tile),openings:c=>r.validateOpening(c.formations,c.settings),
    adds:c=>r.validateAdd(c.formation,c.tile,c.jokers),swaps:c=>r.validateSwap(c.formation,c.tile)};
    return Object.entries(f).flatMap(([n,cases])=>cases.map(ops[n]))})(${JSON.stringify(fixtures)})`);
  assert.deepEqual(actual,Object.values(fixtures).flat().map(c=>c.expect));
  let bundles=[{}];
  for(const [key,options] of Object.entries(all))bundles=bundles.flatMap(b=>options.map(v=>({...b,[key]:v})));
  const checks=await p.evaluate(`((axes,cases)=>{
    let list=[{}];
    for(const [key,opts] of Object.entries(axes))list=list.flatMap(b=>opts.map(v=>({...b,[key]:v})));
    let count=0;
    for(const s of list){
      const exact=s.opening_min===45?45:'opening_too_low';
      const sets=s.opening_needs_run?'opening_needs_run':60;
      const variants={'open-exact-45':exact,'open-no-run':sets,'open-no-run-setting-off':sets,
        'open-min-50':exact,'open-joker-high-one':exact,
        'open-run-rule-before-total':s.opening_needs_run?'opening_needs_run':'opening_too_low'};
      for(const c of cases){
        const r=RummyRules.validateOpening(c.formations,s);
        const expected=variants[c.id]??c.expect.total??c.expect.error;
        if((r.ok?r.total:r.error)!==expected)throw Error(JSON.stringify([s,c.id,r,expected]));
        count++;
      }
    }return count;
  })(${JSON.stringify(all)},${JSON.stringify(fixtures.openings)})`);
  assert.equal(checks,fixtures.openings.length*bundles.length);console.log('PASS',actual.length,'browser fixtures and',checks,'opening checks across',bundles.length,'bundles');
  clean([p,peer]);
}
usingStack(matrix).catch(e=>{console.error(e);process.exitCode=1});


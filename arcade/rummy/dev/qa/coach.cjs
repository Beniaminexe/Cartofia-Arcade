// Fresh Practice profiles keep the production first-deal and once-only logic.
const {assert,usingStack,page,seen,shot,clean,delay}=require('./play.cjs');
async function checkButton(p) {
  const fits = await p.evaluate(`(() => {
    const button = document.querySelector('.rt-coach .rt-btn');
    const range = document.createRange();
    range.selectNodeContents(button);
    const text = range.getBoundingClientRect(), box = button.getBoundingClientRect();
    return text.left >= box.left && text.right <= box.right && box.right <= innerWidth;
  })()`);
  assert.ok(fits, 'The coach label must fit inside its button at 390px');
}
usingStack(async(b,o)=>{
  for(let attempt=1;attempt<=15;attempt++){
    const p=await page(b,o,attempt,{tips:true,width:390,height:844});
    await p.click('#practice');
    const v=await seen(p,m=>m.type==='match_start');
    assert.equal(v.seats.length,2);
    assert.equal(v.seats[1].kind,'bot');
    if(v.you_seat!==v.state.first_player){await p.dispose();continue}
    assert.equal(v.state.phase,'first_discard');
    assert.equal(v.you.rack.length,15);
    await p.wait('!!document.querySelector(".rt-coach")');
    const tip=await p.evaluate('document.querySelector(".rt-coach").innerText');
    assert.match(tip,/1\/4.*15 tiles.*discard row.*next turn.*wall/i);
    assert.ok(await p.evaluate('!!document.querySelector(".rt-discards.rt-focus") && document.querySelector(".rt-wall").disabled'));
    await delay(200);await shot(p,'retest/coach-starter');
    console.log('PASS starter, 15 tiles, discard row highlighted, wall disabled',tip);
    for(let i=1;i<4;i++){
      await checkButton(p);
      await p.click('.rt-coach .rt-btn');
    }
    const last=await p.evaluate('document.querySelector(".rt-coach").textContent');
    assert.match(last,/at least two.*rack/i);
    assert.match(last,/discard your last tile or add it to a formation/i);
    await checkButton(p);
    await shot(p,'retest/coach-discard');
    await p.click('.rt-coach .rt-btn');
    await p.wait('!document.querySelector(".rt-coach")');
    clean([p]);return;
  }
  throw Error('No human starter was dealt');
},false).catch(e=>{console.error(e);process.exitCode=1});

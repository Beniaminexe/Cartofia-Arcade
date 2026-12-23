// Smoke-test the actual game entry screens at touch and laptop breakpoints.
const {fixture, pages, delay} = require('./browser.cjs');
const assert = require('node:assert/strict');
const games = pages.filter(p=>/^\/arcade\/[^/]+\/$/.test(p));
const sizes = [[320,568],[390,844],[844,390],[768,1024],[1366,768]];
function inspect() {
  const issues = [];
  const w=document.documentElement.clientWidth, h=innerHeight;
  if (document.documentElement.scrollWidth>w+1) issues.push('horizontal scroll '+document.documentElement.scrollWidth);
  for (const el of document.querySelectorAll('button, a[href], input, select, [role="button"]')) {
    const r=el.getBoundingClientRect();
    if (r.width<2 || r.height<2 || !el.checkVisibility({checkOpacity:true,checkVisibilityCSS:true})) continue;
    const name=(el.id || el.textContent.trim() || el.className || el.tagName).toString().slice(0,32);
    const x=r.x+r.width/2, y=r.y+r.height/2;
    // Offscreen slides and scrollable strips are intentional.
    let scrollable=false;
    for (let parent=el.parentElement;parent && parent!==document.body;parent=parent.parentElement) {
      const style=getComputedStyle(parent);
      if (['scroll','auto'].includes(style.overflowX) && parent.scrollWidth>parent.clientWidth) scrollable=true;
    }
    if (y<=0 || y>=h || scrollable) continue;
    if (x>=0 && x<w && (r.x < -2 || r.right>w+2)) issues.push(name+' clipped horizontally');
    if (el.matches('[data-account-toggle],.nav-menu-btn') && !el.disabled && y>0 && y<h) {
      const top=document.elementFromPoint(x,y);
      if (!el.contains(top) && top?.closest('header.nav') && !top.closest('dialog')) issues.push(name+' covered');
    }
  }
  return issues;
}
fixture(async(ctx,state)=>{
  state.wait=15;
  assert.ok(games.length>=15);
  const page=await ctx.newPage(), failures=[];
  for(const path of games) {
    for(const [width,height] of sizes) {
      await page.setViewportSize({width,height});
      await page.goto(path,{waitUntil:'domcontentloaded'});
      await page.waitForSelector('[data-account-toggle]',{state:'attached',timeout:4000});
      await delay(140);
      const issues=await page.evaluate(inspect);
      if (issues.length) failures.push(path+' '+width+'x'+height+' '+issues.join(', '));
    }
  }
  console.log(games.length+' games × '+sizes.length+' sizes');
  if(failures.length) throw Error(failures.join('\n'));
}).catch(e=>{ console.error(e); process.exitCode=1; });

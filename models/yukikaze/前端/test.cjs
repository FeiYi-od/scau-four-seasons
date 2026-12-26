// SPDX-License-Identifier: MIT
'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
// 在 Chrome 无头模式下断网验证成品。启用 --snap 时输出截图到前端目录。
const quick=process.argv.includes('--quick');
const snap=process.argv.includes('--snap');

const check=process.argv.includes('--check');
const infile=path.resolve(__dirname,check?'巡检.tmp.html':'../雪风号.html');
const output=path.join(__dirname,'核验');
if(require.main===module&&snap)require('fs').mkdirSync(output,{recursive:true});
// Exercise the visible entry route in both the inspector and packaged HTML.
// Wait on prompts instead of timing the hatch or the seating animation.
async function takePost(page,id,step=()=>{}){
 const key=k=>page.keyboard.press(k),cockpit=page.locator('#cockpit');
 const mode=name=>page.locator('#aboard[data-mode="'+name+'"]').waitFor();
 const prompt=label=>page.locator('#interact:visible span').filter({hasText:label}).waitFor();
 const main=id[0]==='M',n=Number(id.slice(1));
 const title=main?(n===1?'舰艏主炮':'舰艉主炮'):(n<6?'三联防空炮 ':'单装机炮 ')+id.slice(1);
 await page.selectOption('#travel',id);
 await mode('walk');
 await prompt(title);
 assert(await cockpit.isHidden(),id+' 到达后应在炮旁');
 await step('deck');
 await key('e');await mode('gun');
 if(main){
   await prompt('走进炮塔');
   assert(await page.locator('#modes [data-mode=chase]').isDisabled());
   assert(await cockpit.isHidden(),id+' 开门时不可操炮');
   await step('gate');
   await key('e');await prompt('坐上炮手席');
   assert(await cockpit.isHidden(),id+' 站立时不可操炮');
   await step('inside');await key('e');
 }
 await cockpit.waitFor();
 assert.equal(await page.locator('#gunName').textContent(),title);
 assert((await page.locator('#rateText').textContent()).includes('回转 '+(main?6:n<6?15:75)+'°/s'));
 assert(await page.locator('#travel').isHidden(),id+' 禁止从炮手席直接切换炮位');
 assert.equal(await page.locator('#modes [data-mode=helm]').getAttribute('aria-pressed'),'true');
}
async function leavePost(page){
 await page.keyboard.press('Escape');
 await page.locator('#aboard[data-mode=walk]').waitFor();
 assert(await page.locator('#cockpit').isHidden());
 assert(await page.locator('#travel').isVisible());
}
async function aimCenter(page){
 const {x,y,width,height}=await page.locator('#view').boundingBox();
 await page.mouse.move(x+width/2,y+height/2);
}
module.exports={takePost,leavePost,aimCenter};
if(require.main===module)(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader','--mute-audio']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:850},offline:true});
  const err=[];
  const external=[];
  page.on('console',m=>{ if(m.type()==='error')err.push(m.text());else if(m.type()==='warning')console.warn(m.text().slice(0,200)); });
  page.on('pageerror',e=>err.push(String(e)));
  page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
  const start=Date.now();
  await page.goto(pathToFileURL(infile).href);
  await page.waitForSelector('#progress[hidden], #progress .loader[hidden]',{state:'attached',timeout:45000});
  if(await page.locator('#progress').isVisible())throw Error(err.join(' / '));
  console.log('已载入',Date.now()-start+' ms');

  const click=s=>page.locator(s).click();
  const value=s=>page.locator(s).inputValue();
  const wait=ms=>page.waitForTimeout(ms);
  const shot=async name=>{if(snap)await page.screenshot({path:path.join(output,name+'.png')})};
  const press=async s=>assert.equal(await page.locator(s).getAttribute('aria-pressed'),'true',s);
  const choose=async (attr,value)=>{
    const s='[data-'+attr+'="'+value+'"]';
    await click(s);await press(s);
  };
  async function frame(name,ms=760){
    await wait(ms);
    const info=await page.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      return {w:document.body.scrollWidth,h:document.body.scrollHeight,
        stage:Math.round(rect('#stage').height),view:document.querySelector('[data-view][aria-pressed=true]').dataset.view,
        overlap:rect('#angles').right>rect('.zoom').left||rect('.steer').right>rect('.salvo').left&&rect('.steer').bottom>rect('.salvo').top+1};
    });
    assert.equal(info.w,page.viewportSize().width,name);
    assert.equal(info.h,page.viewportSize().height,name);
    assert(!info.overlap,name);
    console.log(name,JSON.stringify(info));
    await shot(name);
  }
  const angle=()=>page.evaluate(()=>window.inspectModel.rigs.map(r=>({
    id:r.id,main:r.main,n:r.bars.length,rot:r.yaw.rotation.y*180/Math.PI,lo:r.lo,hi:r.hi,
    pitch:r.bars.map(b=>-b.pitch.rotation.z*180/Math.PI),min:r.bars[0].lo,max:r.bars[0].hi,
    slide:r.bars.map(b=>b.slide.position.x-b.x),hood:r.covers.some(n=>n.visible),
    ready:r.ready,motion:r.bars.some(b=>b.motion>0)
  })));
  const input=(s,x)=>page.locator(s).evaluate((e,x)=>{e.value=x;e.dispatchEvent(new Event('input'))},x);
  const near=(x,y)=>Math.abs(x-y)<.001;
  const key=k=>page.keyboard.press(k);
  const selected=async id=>(await angle()).find(r=>r.id===id);
  async function limits(id){
    if(!check)return;
    const others=async()=> (await angle()).filter(x=>x.id!==id);
    const old=await others();
    for(const edge of [1,-1]){
      await input('#yaw',edge);
      await input('#pitch',edge===1?1:0);
      await page.evaluate(()=>window.inspectModel.rig.snap());
      const r=await selected(id);
      assert(near(r.rot,edge===1?r.lo:r.hi),id+' 转动边界');
      for(const p of r.pitch)assert(near(p,edge===1?r.max:r.min),id+' 俯仰边界');
      assert.deepEqual(await others(),old,id+' 只操作本座');
    }
    await input('#yaw',0);await input('#pitch',id[0]==='M'?.15:.32);
    await page.evaluate(()=>window.inspectModel.rig.snap());
  }
  await frame('01-全舰');
  assert(await page.locator('#cockpit').isHidden());
  assert.equal(await page.locator('#station,#next,[data-kind],[data-link]').count(),0);
  if(check){
    const rigs=await angle();
    assert.equal(rigs.length,23);
    assert.equal(rigs.filter(r=>r.main&&r.n===2).length,2);
    assert.equal(rigs.filter(r=>!r.main&&r.n===3).length,5);
    assert.equal(rigs.filter(r=>!r.main&&r.n===1).length,16);
    for(const r of rigs)assert(r.pitch.every(p=>p>=r.min-.001&&p<=r.max+.001));
  }
  await click('#pin');await press('[data-view=M]');await frame('02-舰艏主炮');
  await key('ArrowRight');await key('ArrowUp');await key('Space');
  await click('#hood');await press('#hood');await frame('03-主炮舱');
  if(check){
    const main=(await angle()).filter(r=>r.main);
    assert(!main[0].hood&&main[1].hood);
    assert(main.every(r=>near(r.rot,0)&&!r.ready),'展台不可操炮');
  }
  await click('#hood');
  if(!quick){
    await choose('view','bridge');await frame('05-舰桥');
    await choose('view','stern');await frame('06-舰艉');
    await choose('view','M');await frame('04-舰艉主炮');
  }
  await choose('view','A');await frame('07-三联防空');
  assert(await page.locator('#hood').isHidden());
  await click('#embark');
  assert.equal(await page.locator('#travel option[value^=A]').count(),21);
  await key('4');
  assert(await page.locator('#cockpit').isHidden());
  await takePost(page,'M1');
  await key('d');await key('w');
  assert(+await value('#pitch')>0&&+await value('#yaw')>0);
  await key('3');await press('#modes [data-mode=chase]');
  await key('1');await press('#modes [data-mode=helm]');
  await key('Space');
  if(check)assert.equal((await selected('M1')).ready,0);
  if(!quick){
    await limits('M1');
    await aimCenter(page);await page.mouse.down();await page.mouse.up();
    if(check){
      const during=await angle();
      assert.deepEqual(during.filter(r=>r.ready>0).map(r=>r.id),['M1']);
      await page.waitForFunction(()=>window.inspectModel.rigs.find(r=>r.id==='M1').bars.some(b=>b.slide.position.x>b.x+.015),null,{timeout:4000});
      await page.mouse.down();await page.mouse.up();
      assert.deepEqual((await angle()).map(r=>r.ready),during.map(r=>r.ready),'主炮冷却');
      await page.waitForFunction(()=>window.inspectModel.rigs.every(r=>r.bars.every(b=>!b.motion)));
      assert((await angle()).every(r=>r.slide.every(x=>near(x,0))&&!r.motion),'后坐回零');
    }
  }
  await leavePost(page);
  if(!quick){
    await takePost(page,'A02');await limits('A02');await leavePost(page);
  }
  await takePost(page,'A06');await frame('08-单装防空');
  await click('#shipSound');await press('#sound');await click('#shipSound');
  if(!quick){
    await limits('A06');
    await aimCenter(page);await page.mouse.down();
    const first=check?await selected('A06'):null;
    await wait(570);
    assert(await page.locator('#fire').evaluate(x=>x.classList.contains('holding')));
    if(check){
      const second=await angle();
      assert(second.find(r=>r.id==='A06').ready>first.ready,'防空长按连发');
      assert(second.filter(r=>r.id!=='A06'&&!r.main).every(r=>!r.ready),'防空只操作本座');
    }
    await page.mouse.up();
    if(check){
      await page.waitForFunction(()=>window.inspectModel.rigs.every(r=>r.bars.every(b=>!b.motion)));
      assert((await angle()).every(r=>r.slide.every(x=>near(x,0))&&!r.motion),'防空回零');
    }
  }
  await leavePost(page);await key('Escape');
  await key('r');await wait(670);
  assert.equal(await value('#yaw'),'0');
  await press('[data-view=full]');
  await click('#water');await press('#water');await frame('09-水面',1200);
  await click('#reset');
  await click('#info');assert(await page.locator('#credits').isVisible());
  await frame('10-说明',180);await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:720});await frame('11-笔记本',560);
  await page.setViewportSize({width:390,height:844});await frame('12-手机',450);
  await click('#embark');await takePost(page,'M2');await frame('13-手机主炮');
  await page.setViewportSize({width:844,height:390});await frame('14-手机横屏',400);
  await page.setViewportSize({width:320,height:660});await frame('15-小屏',400);
  await page.setViewportSize({width:720,height:680});await frame('16-平板',400);
  await leavePost(page);await key('Escape');
  assert.deepEqual(err,[]);assert.deepEqual(external,[]);
  console.log('通过。外部请求 0，运行错误 0');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

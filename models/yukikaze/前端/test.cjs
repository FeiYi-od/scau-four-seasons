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
if(snap)require('fs').mkdirSync(output,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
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
  async function limits(main){
    await choose('link','all');
    for(const edge of [1,-1]){
      await input('#yaw',edge);
      await input('#pitch',edge===1?1:0);
      if(check)await page.evaluate(()=>window.inspectModel.rig.snap());
      if(check)for(const r of (await angle()).filter(x=>x.main===main)){
        assert(near(r.rot,edge===1?r.lo:r.hi),r.id+' 转动边界');
        for(const p of r.pitch)assert(near(p,edge===1?r.max:r.min),r.id+' 俯仰边界');
      }
    }
    await input('#yaw',0);await input('#pitch',main?.15:.32);
  }
  await frame('01-全舰');
  if(check){
    const rigs=await angle();
    assert.equal(rigs.length,23);
    assert.equal(rigs.filter(r=>r.main&&r.n===2).length,2);
    assert.equal(rigs.filter(r=>!r.main&&r.n===3).length,5);
    assert.equal(rigs.filter(r=>!r.main&&r.n===1).length,16);
    for(const r of rigs)assert(r.pitch.every(p=>p>=r.min-.001&&p<=r.max+.001));
  }
  await click('#pin');await press('[data-view=M]');await frame('02-舰艏主炮');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowUp');
  assert(+await value('#pitch')>0&&+await value('#yaw')>0);
  await click('#hood');await press('#hood');await frame('03-主炮舱');
  if(check){
    const main=(await angle()).filter(r=>r.main);
    assert(!main[0].hood&&main[1].hood);assert(main[0].rot<0&&near(main[1].rot,0));
  }
  await click('#hood');
  if(!quick){
    await click('#next');await frame('04-舰艉主炮');
    await limits(true);await wait(250);
    await page.keyboard.press('Space');
    if(check){
      const during=await angle();
      assert(during.filter(r=>r.main).every(r=>r.ready>0));
      assert(during.filter(r=>!r.main).every(r=>r.ready===0));
      await page.waitForFunction(()=>window.inspectModel.rigs.some(r=>r.main&&r.bars[0].slide.position.x>r.bars[0].x+.015),null,{timeout:4000});
      await page.keyboard.press('Space');
      assert.deepEqual((await angle()).map(r=>r.ready),during.map(r=>r.ready),'主炮冷却');
    }
    await wait(1350);
    if(check)assert((await angle()).every(r=>r.slide.every(x=>near(x,0))&&!r.motion),'后坐回零');
    await choose('view','bridge');await frame('05-舰桥');
    await choose('view','stern');await frame('06-舰艉');
  }
  await choose('view','A');await frame('07-三联防空');
  assert(await page.locator('#hood').isHidden());
  assert.equal(await page.locator('#station option').count(),21);
  await page.selectOption('#station','A06');await frame('08-单装防空');
  await click('#sound');await press('#sound');await click('#sound');
  if(!quick){
    await limits(false);
    await page.keyboard.down('Space');await wait(310);
    const first=check?await angle():null;
    await wait(570);
    assert(await page.locator('#fire').evaluate(x=>x.classList.contains('holding')));
    await page.keyboard.up('Space');
    if(check){
      const second=await angle();
      assert(second.filter(r=>!r.main).every(r=>r.ready>first.find(x=>x.id===r.id).ready),'防空长按连发');
      await wait(880);
      assert((await angle()).every(r=>r.slide.every(x=>near(x,0))&&!r.motion),'防空回零');
    }
  }
  await page.keyboard.press('r');await wait(670);
  assert.equal(await value('#yaw'),'0');
  await press('[data-view=full]');await press('[data-kind=M]');await press('[data-link=one]');
  await click('#water');await press('#water');await frame('09-水面',1200);
  await click('#reset');
  await click('#info');assert(await page.locator('#credits').isVisible());
  await frame('10-说明',180);await page.keyboard.press('Escape');
  await page.setViewportSize({width:1280,height:720});await frame('11-笔记本',560);
  await page.setViewportSize({width:390,height:844});await frame('12-手机',450);
  await choose('view','M');await frame('13-手机主炮');
  await page.setViewportSize({width:844,height:390});await frame('14-手机横屏',400);
  await page.setViewportSize({width:320,height:660});await frame('15-小屏',400);
  await page.setViewportSize({width:720,height:680});await frame('16-平板',400);
  assert.deepEqual(err,[]);assert.deepEqual(external,[]);
  console.log('通过。外部请求 0，运行错误 0');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});

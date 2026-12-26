// SPDX-License-Identifier: MIT
'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const snap=process.argv.includes('--snap');
const dir=path.resolve(__dirname,'核验');
if(snap)require('node:fs').mkdirSync(dir,{recursive:true});
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
  const page=await browser.newPage({viewport:{width:1360,height:810},offline:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto(pathToFileURL(path.resolve(__dirname,'巡检.tmp.html')).href);
  await page.waitForFunction(()=>!!window.inspectModel);
  await page.evaluate(require('./fixture.cjs'));
  // All input and time steps in this callback are synchronous. Never let rAF supply a second clock.
  const result=await page.evaluate(()=>{
    const {rig,rigs}=window.inspectModel;
    let time=performance.now();
    const original=performance.now;
    performance.now=()=>time;
    const {check,button,release,enter,leave}=window.postTest;
    const $=s=>document.querySelector(s);
    const adjust=(id,v)=>{const e=$('#'+id);e.value=v;e.dispatchEvent(new Event('input'))};
    const tick=ms=>{time+=ms;rig.tick(time)};
    const angle=r=>-r.yaw.rotation.y*180/Math.PI;
    const pitch=r=>-r.bars[0].pitch.rotation.z*180/Math.PI;
    const mount=id=>{rig.reset();return enter(id)};
    const report=[];
    try{
      check(!$('#speed,#station,[data-link],[data-kind]'),'remote or rate controls');
      for(const fps of [20,30,60,144]){
        const r=mount('M1');
        adjust('yaw',1);adjust('pitch',1);
        check(angle(r)===0,'target applied instantly');
        for(let i=0;i<fps;i++)tick(1000/fps);
        report.push([fps,angle(r),pitch(r)]);
        check(angle(r)>5&&angle(r)<=6,'main yaw cap');
        check(pitch(r)>25&&pitch(r)<=30.001,'main pitch cap');
        check($('#yawGoal').textContent==='112°'&&!$('#yawMeter').classList.contains('arrived'),'target indicator');
        for(let i=0;i<20*fps;i++)tick(1000/fps);
        check(r.x===1&&r.y===1&&Math.abs(pitch(r)-45)<.001,'did not settle at 45°');
        check($('#yawMeter').classList.contains('arrived'),'settled display');
        leave();
      }
      for(const i of [1,2]){
        const positions=report.map(row=>row[i]);
        check(Math.max(...positions)-Math.min(...positions)<.08,'frame dependent slew');
      }
      mount('M1');
      rig.nudge(.31,0);rig.nudge(.31,.31);
      check(Math.abs(rig.selected.gx-.62)<1e-6&&!rig.selected.x,'drag accumulation');
      leave();
      for(const [id,h,v] of [['M1',6,27],['A02',15,10],['A08',75,65]]){
        const r=mount(id);
        check(r.rate.yaw===h&&r.rate.pitch===v,id+' incorrect limits');
        button('KeyD');button('KeyW');
        for(let n=0;n<25;n++)tick(16);
        release('KeyD');release('KeyW');
        const right=angle(r),up=pitch(r);
        check(right>0&&right<=h*.4+.001&&r.y>r.rest,id+' D/W controls');
        button('KeyA');button('KeyS');
        for(let n=0;n<60;n++)tick(16);
        release('KeyA');release('KeyS');
        check(angle(r)<right&&pitch(r)<up,id+' A/S controls');
        rig.set(1,1);
        let fastest=0,lift=0;
        for(let k=0;k<205;k++){
          if(k===71)rig.set(-1,0);
          if(k===149)rig.set(.12,.34);
          const a=angle(r),b=pitch(r);
          tick(16);
          fastest=Math.max(fastest,Math.abs(angle(r)-a)/.016);
          lift=Math.max(lift,Math.abs(pitch(r)-b)/.016);
          check(r.x>=-1&&r.x<=1&&r.y>=0&&r.y<=1,id+' bounds');
        }
        check(Math.abs(fastest-h)<.001&&Math.abs(lift-v)<.001,id+' slew '+fastest+' / '+lift);
        check(rigs.every(o=>o===r||(!o.x&&!o.gx&&o.y===o.rest&&o.gy===o.rest)),id+' moved another mount');
        for(let i=0;i<220;i++)tick(100);
        check(r.x===.12&&r.y===.34,id+' settling');
        leave();
      }
      mount('M1');
      rig.start('fire');rig.end('fire');tick(70);
      const guns=rig.selected.bars;
      check(guns[0].slide.position.x-guns[0].x>.3&&guns[1].slide.position.x===guns[1].x,'first barrel');
      tick(105);check(guns[1].slide.position.x-guns[1].x>.3,'second barrel');
      for(let i=0;i<11;i++)tick(100);
      check(guns.every(b=>b.slide.position.x===b.x&&!b.motion),'recoil return');
      return report;
    }finally{
      performance.now=original;leave();rig.reset();
    }
  });
  console.log('帧率、1 秒水平角和俯仰角',JSON.stringify(result));
  await page.evaluate(()=>{
    const {rig}=window.inspectModel;
    postTest.enter('M1');
    rig.set(-1,1);
  });
  for(const [w,h] of [[1360,810],[1000,700],[872,612],[812,385],[720,680],[641,640],[640,710],[520,360],[390,844],[320,660]]){
    await page.setViewportSize({width:w,height:h});await page.waitForTimeout(130);
    const dims=await page.evaluate(()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const rows=Array.from(document.querySelectorAll('.steer>div'));
      return {w:document.body.scrollWidth,h:document.body.scrollHeight,
        overlap:rect('#yawMeter').right>rect('.steer').right+.5||rect('.steer').right>rect('.salvo').left&&rect('.steer').bottom>rect('.salvo').top+.1,
        min:Math.min(...rows.map(r=>r.querySelector('input').getBoundingClientRect().width)),
        excess:Math.max(...rows.map(r=>r.scrollWidth-r.clientWidth))};
    });
    console.log(w,h,dims);
    assert.equal(dims.w,w);assert.equal(dims.h,h);assert(!dims.overlap);assert(dims.min>42);assert(dims.excess<=1);
    if(snap)await page.screenshot({path:path.join(dir,'角度-'+w+'.png')});
  }
  assert.deepEqual(errors,[]);
  console.log('转速、反向、键控、拖动、独立炮座、后坐和窄屏布局通过。');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

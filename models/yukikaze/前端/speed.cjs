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
  // All input and time steps in this callback are synchronous. Never let rAF supply a second clock.
  const result=await page.evaluate(()=>{
    const {rig,rigs}=window.inspectModel;
    let time=performance.now();
    const original=performance.now;
    performance.now=()=>time;
    const check=(ok,msg)=>{if(!ok)throw Error(msg)};
    const $=s=>document.querySelector(s);
    const adjust=(id,v)=>{const e=$('#'+id);e.value=v;e.dispatchEvent(new Event('input'))};
    const tick=ms=>{time+=ms;rig.tick(time)};
    const angle=r=>-r.yaw.rotation.y*180/Math.PI;
    const pitch=r=>-r.bars[0].pitch.rotation.z*180/Math.PI;
    const report=[];
    try{
      for(const fps of [20,30,60,144]){
        rig.reset();
        adjust('speed',30);adjust('yaw',1);adjust('pitch',1);
        check(angle(rig.selected)===0,'target applied instantly');
        for(let i=0;i<fps;i++)tick(1000/fps);
        const r=rig.selected;
        report.push([fps,angle(r),pitch(r)]);
        check(angle(r)>25&&angle(r)<=30,'main yaw cap');
        check(pitch(r)-3<=18.001&&pitch(r)>17.9,'main pitch cap');
        check($('#yawGoal').textContent==='112°'&&!$('#yawMeter').classList.contains('arrived'),'target indicator');
        for(let i=0;i<4*fps;i++)tick(1000/fps);
        check(r.x===1&&r.y===1,'did not settle');
        check($('#yawMeter').classList.contains('arrived'),'settled display');
      }
      check(Math.max(...report.map(row=>row[1]))-Math.min(...report.map(row=>row[1]))<.08,'frame dependent slew');
      rig.reset();adjust('speed',12);
      rig.nudge(.31,0);rig.nudge(.31,.31);
      check(Math.abs(rig.selected.gx-.62)<1e-6&&!rig.selected.x,'drag accumulation');
      tick(80);adjust('speed',6);
      const before=angle(rig.selected);
      tick(120);check(angle(rig.selected)-before<=.721,'rate change ignored');
      rig.reset();rig.start('left');
      tick(20);tick(100);tick(100);tick(100);tick(100);tick(100);rig.end('left');
      check(angle(rig.selected)<-1&&angle(rig.selected)>=-3.121,'button not limited');
      $('[data-kind=A]').click();adjust('speed',105);
      $('[data-kind=M]').click();check(+$('#speed').value===6,'lost main speed');
      $('[data-kind=A]').click();check(+$('#speed').value===105,'lost AA speed');
      $('[data-link=all]').click();
      rig.set(1,1);
      for(let k=0;k<205;k++){
        if(k===71)rig.set(-1,0);
        if(k===149)rig.set(.12,.34);
        const last=rigs.map(r=>[angle(r),pitch(r)]);
        tick(16);
        rigs.forEach((r,i)=>{
          const cap=.016*(r.main?6:105);
          check(Math.abs(angle(r)-last[i][0])<=cap+.0001,r.id+' azimuth jump');
          check(Math.abs(pitch(r)-last[i][1])<=cap*.6+.0001,r.id+' altitude jump');
          check(r.x>=-1&&r.x<=1&&r.y>=0&&r.y<=1,r.id+' bounds');
        });
      }
      check(rigs.filter(r=>!r.main).every(r=>r.gx===.12&&r.gy===.34),'group target mismatch');
      for(let i=0;i<100;i++)tick(20);
      check(rigs.filter(r=>!r.main).every(r=>r.x===.12&&r.y===.34),'group settling');
      rig.reset();adjust('speed',24);
      rig.start('fire');rig.end('fire');tick(70);
      const guns=rig.selected.bars;
      check(guns[0].slide.position.x-guns[0].x>.3&&guns[1].slide.position.x===guns[1].x,'first barrel');
      tick(105);check(guns[1].slide.position.x-guns[1].x>.3,'second barrel');
      for(let i=0;i<11;i++)tick(100);
      check(guns.every(b=>b.slide.position.x===b.x&&!b.motion),'recoil return');
      return report;
    }finally{
      performance.now=original;rig.reset();
    }
  });
  console.log('帧率、1 秒水平角和俯仰角',JSON.stringify(result));
  await page.evaluate(()=>{
    const {rig}=window.inspectModel;
    const s=document.querySelector('#speed');s.value=6;s.dispatchEvent(new Event('input'));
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
  console.log('转速、反向、键控、拖动、编组、后坐和窄屏布局通过。');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

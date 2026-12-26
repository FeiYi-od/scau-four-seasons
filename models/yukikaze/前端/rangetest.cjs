// SPDX-License-Identifier: MIT
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const assert=require('node:assert/strict');
const install=require('./fixture.cjs');

(async()=>{
 const b=await chromium.launch({channel:'chrome',args:['--enable-unsafe-swiftshader','--mute-audio']});
 try{
   const page=await b.newPage({offline:true,viewport:{width:1360,height:800}});
   const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,220))});
   await page.goto(pathToFileURL(path.join(__dirname,'巡检.tmp.html')).href);
   await page.waitForFunction(()=>!!window.inspectModel);
   await page.evaluate(install);
   const snap=async name=>{
     if(process.argv.includes('--snap'))await page.screenshot({path:path.join(__dirname,'核验',name+'.png')});
   };
   const tests=await page.evaluate(()=>{
     const {sail:s,rig,scene}=inspectModel,{check,enter,leave}=postTest;
     const samples=[];
     for(const [id,deg,range] of [['M1',5,7235],['M1',10,10190],['M2',20,14068],
        ['M2',30,16672],['M1',40,18269],['A05',45,6800],['A12',50,7500]]){
       const r=enter(id);
       const bar=r.bars[0];
       rig.set(.21,(deg-bar.lo)/(bar.hi-bar.lo));rig.snap();scene.updateMatrixWorld(true);
       r.ready=0;rig.start('fire');rig.end('fire');
       const f=s.flight();
       check(Math.abs(f.range-range)<.05,id+' '+deg+' '+f.range);
       samples.push([id,deg,f.range.toFixed(1)]);leave();
     }
     s.reset();
     const r=enter('M1');r.ready=0;
     rig.set(0,1);rig.snap();scene.updateMatrixWorld(true);
     check(r.bars[0].hi===45,'upper stop');
     return samples;
   });
   console.log(tests);
   await page.waitForFunction(()=>document.querySelector('#seaRange').innerText==='18.38 km');
   await snap('range');
   await page.mouse.click(670,350);
   await page.waitForFunction(()=>inspectModel.sail.flight()?.left>60);
   await page.keyboard.press('f');
   await page.waitForFunction(()=>inspectModel.sail.flight()?.watching);
   await snap('launch');
   const advance=left=>page.evaluate(goal=>{
     const {sail:s,scene}=inspectModel;
     let t=performance.now();
     for(let i=0;i<700 && s.flight().left>goal;i++)s.frame(t+=100);
     const f=s.flight();
     const mesh=scene.getObjectByName('Shells');
     const m=mesh.matrixWorld.clone();
     mesh.getMatrixAt(0,m);
     return {f,x:m.elements[12],y:m.elements[13],camera:s.camera.position.toArray()};
   },left);
   const mid=await advance(31);
   assert.ok(mid.f.travel>9000&&mid.f.travel<18000&&mid.y>2000);
   await snap('followShell');
   const end=await advance(.15);
   assert.ok(end.f.travel>18335&&Math.abs(end.x)>18335);
   await page.waitForFunction(()=>inspectModel.sail.flight()?.left===0);
   await page.waitForTimeout(590);
   await snap('splash');
   const final=await page.evaluate(()=>[inspectModel.sail.flight(),document.querySelector('#shellTravel').innerText]);
   assert.equal(final[1],'着水 · 18.38 km');
   await page.keyboard.press('f');
   assert.equal(await page.evaluate(()=>inspectModel.sail.flight()?.watching),false);
   await page.keyboard.press('Escape');
   assert.equal(await page.evaluate(()=>inspectModel.sail.mode),'walk');
   assert.deepEqual(errors,[]);
   console.log('Flight, scene position and impact',mid,end,final);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

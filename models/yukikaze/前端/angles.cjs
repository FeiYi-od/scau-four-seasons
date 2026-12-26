// SPDX-License-Identifier: MIT
'use strict';
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
// Run after node build.cjs --check. Cast sight lines through the sampled model
// to make sure close-up cameras look past railings and superstructure.
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1024,height:720},offline:true,reducedMotion:'reduce'});
    await page.goto(pathToFileURL(path.resolve(__dirname,'巡检.tmp.html')).href);
    await page.waitForFunction(()=>!!window.inspectModel);
    const run=()=>page.evaluate(()=>{
      const {rig,rigs,model,camera,ray}=window.inspectModel;
      const issues=[];
      for(const r of rigs){
        // Only the inspection build may pose static geometry for the studio
        // camera sweep. Live, seated interactions are exercised by checkDeck.
        rig.pick(r,true);
        if(rig.selected!==r)throw Error('wrong gallery focus '+r.id);
        for(const yaw of [0,-1,1,-.5,.5]){
          r.gx=yaw;r.gy=r.rest;
          rig.snap();model.updateMatrixWorld(true);camera.updateMatrixWorld(true);
          const b=r.bars[0],target=b.pitch.getWorldPosition(camera.position.clone());
          const dir=camera.getWorldDirection(camera.position.clone());
          const tip=b.tip.getWorldPosition(camera.position.clone());
          const pts=[target,tip,target.clone().lerp(tip,.55)];
          const hits=[];
          for(const p of pts){
            const screen=p.clone().project(camera);
            if(Math.abs(screen.x)>.95||Math.abs(screen.y)>.95){hits.push('边缘');continue}
            ray.set(p.clone().addScaledVector(dir,-150),dir);ray.far=149.96;
            const hit=ray.intersectObject(model,true).find(i=>{
              let n=i.object;
              while(n){if(!n.visible||n===r.base)return false;n=n.parent}
              return true;
            });
            if(hit)hits.push(hit.object.parent.name+' '+hit.object.name);
          }
          if(hits.length>0)issues.push({id:r.id,yaw,hits});
        }
        r.gx=0;rig.snap();
      }
      return issues;
    });
    for(const size of [{width:1024,height:720},{width:390,height:844}]){
      await page.setViewportSize(size);await page.waitForTimeout(160);
      const issues=await run();
      console.log('观察尺寸',size,'局部遮挡',issues.length,'/ 115');
      if(issues.length)console.log(JSON.stringify(issues));
      assert(!issues.some(i=>i.hits.length>=3),'有炮座在预设视角完全遮挡');
    }
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

// SPDX-License-Identifier: MIT
// Run after node 前端/build.cjs --check.
'use strict';
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
  const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
  try {
    const page=await browser.newPage({offline:true});
    page.on('pageerror',console.error);
    await page.goto(pathToFileURL(path.resolve(__dirname,'巡检.tmp.html')).href);
    await page.waitForFunction(()=>!!window.inspectModel,null,{timeout:10000});
    const result=await page.evaluate(()=>{
      const {sail,rigs}=window.inspectModel,d=sail.deck,p=d.p;
      const errors=[];
      const {ray,model}=inspectModel;
      for(const a of d.ladders.filter(a=>!a.down)){
        const v0=d.eye().clone();
        const ep=p=>v0.clone().set(p.x,p.y+1.635,p.z);
        const points=[ep(a),...a.path.map(([x,h,z])=>v0.clone().set(x,h+1.635,z)),ep(a.other)];
        for(let i=1;i<points.length;i++){
          let diff=points[i].clone().sub(points[i-1]);
          ray.far=diff.length();ray.set(points[i-1],diff.normalize());
          const hit=ray.intersectObject(model,true).filter(h=>h.object.visible);
          if(hit.length)errors.push(a.name+' '+i+' intersects '+hit[0].object.parent.name);
        }
      }
      const check=(ok,why)=>{if(!ok)errors.push(why)};
      const move=(speed=1)=>{
        d.move(-Math.cos(p.yaw)*.025*speed,Math.sin(p.yaw)*.025*speed,.02);d.tick(.02);
      };
      for(const a of d.ladders){
        const start=()=>{d.locate(a.x,a.z,a.level,a.yaw);move(0)};
        const tag=[a.name,a.level,a.x.toFixed(2),a.z.toFixed(2)].join(' ');
        check(d.fits(a.x,a.z,a.level),tag+' start collision');
        start();p.yaw+=Math.PI/2;move();
        check(!d.moving,tag+' side approach');
        start();move();check(d.moving,tag+' approach');
        for(let i=0;i<10;i++)move();
        const hold=d.eye().clone();move(0);
        check(hold.distanceTo(d.eye())<.001,tag+' did not hold');
        for(let i=0;i<50&&d.moving;i++)move(-1);
        check(!d.moving&&p.level===a.level,tag+' reverse');
        start();move();
        for(let i=0;i<750&&d.moving;i++){
          const before=d.eye().clone();move();
          if(before.distanceTo(d.eye())>.09){errors.push(tag+' jump');break}
        }
        check(!d.moving&&p.level===a.other.level&&d.fits(p.x,p.z),tag+' end');
      }
      let returns=0;
      for(const a of d.ladders.filter(a=>!a.down)){
        // Complete a real ascent. No locate/reset between crest and return.
        for(const method of ['E','W','S']){
          const tag=a.name+' '+method;
          d.locate(a.x,a.z,a.level,a.yaw);
          move();
          for(let i=0;i<750&&d.moving;i++)move();
          for(let i=0;i<5;i++)move();
          check(!d.moving&&d.returnLadder()===a.other&&d.options()[0]===a.other,tag+' top prompt');
          if(method==='E')d.action(d.options()[0]);
          else{
            if(method==='W')p.yaw+=Math.PI;
            move(method==='W'?1:-1);
          }
          check(d.moving&&d.backingDown===(method==='S'),tag+' descend');
          for(let i=0;i<750&&d.moving;i++)move(method==='S'?-1:1);
          check(!d.moving&&p.level===a.level&&Math.hypot(p.x-a.x,p.z-a.z)<.04,tag+' return');
          returns++;
        }
      }
      for(const r of rigs){
        const a=d.gunLanding(r.id);
        d.locate(a.x,a.z,a.level,a.yaw,a.pitch);
        check(d.fits(p.x,p.z)&&d.gunHere(r.id)&&!d.returnLadder(),r.id+' landing');
        const c=r.base.getWorldPosition(d.eye().clone());
        check(Math.abs(d.eye().y-c.y)<2.35,r.id+' height');
      }
      // Flood the real 4 cm clearance field with the doors still shut. Transit
      // to another height only on reaching the corresponding ladder mouth.
      const goals=d.ladders.map(a=>({...a,label:a.name+' '+a.level}))
        .concat(rigs.map(r=>({...d.gunLanding(r.id),label:r.id})));
       const explored=new Map();const done=new Set();
       const queue=[{x:-19.46,z:1.76,level:'bridge'}];
       const index=(x,z)=>Math.round((x+60)*25)+Math.round((z+6)*25)*3000;
       while(queue.length){
         const origin=queue.shift(),k=origin.level;
         let cells=explored.get(k);
         if(!cells){cells=new Uint8Array(901000);explored.set(k,cells)}
         const q=[index(origin.x,origin.z)];
         for(let j=0;j<q.length;j++){
           const i=q[j];if(cells[i])continue;
           const x=(i%3000)/25-60,z=Math.floor(i/3000)/25-6;
           if(!d.fits(x,z,k)){cells[i]=1;continue}
           cells[i]=2;
           q.push(i-1,i+1,i-3000,i+3000);
         }
         for(const g of goals){
           if(g.level!==k||done.has(g))continue;
           const i=index(g.x,g.z);
           let found=false;
           for(let x=-3;x<=3;x++)for(let z=-3;z<=3;z++)if(cells[i+x+z*3000]===2)found=true;
           if(found){
             done.add(g);if(g.ladder)queue.push(g.other);
           }
         }
       }
       const unreachable=goals.filter(g=>!done.has(g)).map(g=>[g.label,g.x.toFixed(2),g.z.toFixed(2)]);
       for(const x of unreachable)errors.push('unreachable '+x.join(' '));
      return {ends:d.ladders.length,guns:rigs.length,returns,errors};
    });
    console.log(result);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.guns,23);
    assert.equal(result.ends,60);
    assert.equal(result.returns,90);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

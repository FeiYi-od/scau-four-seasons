// SPDX-License-Identifier: MIT
// Run after node 前端/build.cjs --check, against the baked vessel.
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
      const errors=[],check=(ok,why)=>{if(!ok)errors.push(why)};
      const ok=({x,z})=>d.fits(x,z,'deck');
      let traversals=0,poses=0,drops=0;
      function jump(level){
        const before=d.eye().clone();
        check(d.jumpDown()&&d.jumping&&d.moving&&!d.jumpDown(),'jump trigger '+p.level);
        for(let i=0;i<90&&d.jumping;i++){
          const v=d.eye().clone();
          d.move(-Math.cos(p.yaw)*.03,Math.sin(p.yaw)*.03,.02);
          d.tick(.02);
          check(v.distanceTo(d.eye())<.13,'jump discontinuity');
        }
        const fall=before.y-d.eye().y;
        check(!d.moving&&d.fits(p.x,p.z)&&p.level===level&&fall>.1&&fall<1.75,'landing '+level);
        drops++;
      }
      for(const a of d.ladders.filter(a=>a.down)){
        d.locate(a.x,a.z,a.level,a.yaw);
        if(a.y-a.other.y<1.75)jump(a.other.level);
        else check(!d.jumpDown(),a.name+' unsafe drop');
      }
      function walk(dx,dz,count){
        for(let i=0;i<count;i++){
          const y=d.eye().y;
          d.move(dx,dz,.02);d.tick(.02);
          check(!d.moving&&p.level==='deck'&&ok(p),'lost support '+i);
          check(Math.abs(d.eye().y-y)<.09,'sudden height change '+i);
        }
      }
      // Walk from the centreline past two abutting objects, then along the
      // locker from the opposite side. Do not walk through the motor or rail.
      for(const s of [-1,1]){
        d.locate(43.58,1.26*s,false,s*Math.PI/2);
        walk(0,s*.029,32);
        check(Math.abs(d.eye().y-4.875)<.035,'hatch height');
        walk(0,s*.029,28);
        check(Math.abs(d.eye().y-5.202)<.04,'locker height');
        walk(0,s*.029,95);
        check(Math.abs(d.eye().y-4.465)<.026&&p.z*s>4&&p.z*s<4.4,'aft rail');
        walk(0,-s*.029,104);walk(0,0,8);
        check(Math.abs(d.eye().y-4.465)<.026&&p.z*s<1.32,'reverse crossing');
        d.locate(42.36,2.88*s,false,Math.PI);
        walk(.029,0,34);
        check(Math.abs(d.eye().y-5.202)<.04,'longitudinal mount');
        walk(.029,0,84);
        check(Math.abs(d.eye().y-4.465)<.026&&p.x>44.05&&p.x<44.55,'tall cabinet');
        check(!d.fits(44.79,3.16*s,false),'tall cabinet centre');
        for(let j=0;j<3;j++)check(d.fits(-42.882+j*1.696,s*1.641,false),'fore hatch handle');
        check(!d.fits(35.296,s*3.44,false),'locker lacks headroom');
        check(d.fits(32.08,s*1.93,false),'overhang covered cabin');
        d.locate(43.24,s*2.88,false,s*Math.PI/2);
        jump('deck');
        d.locate(43.71,s*2.18,false,-s*Math.PI/2);
        jump('deck');
        d.locate(43.58,s*4.01,false,s*Math.PI/2);
        check(!d.jumpDown(),'jump over guard rail');
        traversals+=3;
      }
      // Use the assembly's own matrices. M2 is mounted facing the stern.
      for(const r of rigs.filter(r=>r.main)){
        const at=(x,z)=>r.yaw.localToWorld(d.eye().clone().set(x,0,z));
        const start=r.yaw.rotation.y,pitch=r.bars.map(b=>b.pitch.rotation.z);
        for(const a of [0,.45,-.45,1.47,-1.47]){
          r.yaw.rotation.y=a;
          const tag=r.id+' '+a+' ';
          check(!ok(at(0,0))&&!ok(at(-1.35,1.49))&&!ok(at(2.35,0)),tag+'armour');
          const gate=d.gunLanding(r.id);
          check(ok(gate),tag+'blocked access');
          d.locate(gate.x,gate.z,gate.level,gate.yaw,gate.pitch);
          check(sail.post.option()?.id===r.id,tag+'cannot open from landing');
          // Walking straight at the door must stop outside the armour.
          const c=at(1.49,0),len=Math.hypot(c.x-p.x,c.z-p.z);
          d.move((c.x-p.x)*2/len,(c.z-p.z)*2/len,.02);
          const q=r.yaw.worldToLocal(d.eye().clone());
          check(q.z>=1.96&&q.z<2.1&&ok(p),tag+'door bypass');
          for(const b of r.bars)b.pitch.rotation.z=.10;
          const under=[at(-3.25,.61),at(-3.25,-.61)];
          check(under.every(q=>!ok(q)),tag+'lowered barrels');
          for(const b of r.bars)b.pitch.rotation.z=-.68;
          check(under.every(ok),tag+'raised barrels');
          poses++;
        }
        r.yaw.rotation.y=start;
        r.bars.forEach((b,i)=>{b.pitch.rotation.z=pitch[i]});
      }
      return {traversals,poses,drops,errors};
    });
    console.log(result);
    assert.deepEqual(result.errors,[]);
    assert.equal(result.traversals,6);
    assert.equal(result.poses,10);
    assert.equal(result.drops,6);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

// SPDX-License-Identifier: MIT
const assert=require('node:assert/strict'),{chromium}=require('playwright'),path=require('node:path');
const {pathToFileURL}=require('node:url');
(async()=>{
 const b=await chromium.launch({channel:'chrome',headless:true,args:['--enable-unsafe-swiftshader']});
 try{
 const page=await b.newPage({viewport:{width:1180,height:770},offline:true});
 page.on('pageerror',console.error);
 await page.goto(pathToFileURL(path.resolve(__dirname,'巡检.tmp.html')).href);
 await page.waitForFunction(()=>!!window.inspectModel);
 await page.evaluate(require('./fixture.cjs'));
 const result=await page.evaluate(()=>{
 const {sail:s,rig,rigs,model,ray}=window.inspectModel;
 const {deck:d}=s;
 const fail=[],spots=[];
 s.setMode('walk');
 function check(ok,name){if(!ok)fail.push(name)}
 function tick(n){for(let i=0;i<n;i++)d.tick(.02)}
 for(const e of d.doors){
  const key=e.node.name,id=key.replace('Shell_Slide_','');
  const travel=e.slide?1.3:1.89;
  const [x,z]=e.slide?[e.x+.51,e.z-.74*e.s]:e.side?[-19.07,e.s*4.05]:[-19.41,e.s*1.79];
  const u=e.side?0:-1,v=e.side?(e.slide?e.s:-e.s):0;
  const walk=t=>{for(let i=0;i<50;i++)d.move(u*t/50,v*t/50,.02)};
  d.locate(x,z,e.up,Math.atan2(v,-u));
  let sx=d.p.x,sz=d.p.z;
  check(d.options().includes(e),id+' no prompt');
  walk(travel);
  check(Math.hypot(d.p.x-sx,d.p.z-sz)<travel-.1,id+' closed walk');
  d.locate(x,z,e.up,Math.atan2(v,-u));
  d.action(e);tick(55);check(e.t===1,id+' open');
  walk(travel);
  const dist=Math.hypot(d.p.x-sx,d.p.z-sz);
  spots.push([id,+sx.toFixed(2),+sz.toFixed(2),+dist.toFixed(2)]);
  check(dist>(e.slide?.96:1.68),id+' corridor');
  d.locate(x,z,e.up);d.action(e);tick(55);check(e.t===0,id+' close');
 }
 for(const seat of d.chairs){
  d.locate(...seat.exit,seat.up);check(d.options().includes(seat),seat.title+' prompt');
  d.sit(seat);check(d.p.seat===seat,seat.title+' sit');
  d.rise();check(!d.p.seat&&d.fits(d.p.x,d.p.z),seat.title+' exit');
 }
 for(const sign of [-1,1]){
  for(const level of ['bridge','deck']){
   const route=d.ladders.find(a=>a.s===sign&&a.level===level&&a.name.includes('舷舰桥'));
   if(!route)throw Error('wing ladder missing '+level+' '+sign);
   d.locate(route.x,route.z,level,route.yaw);
   check(d.options().includes(route),'ladder missing');
   d.action(route);tick(200);
   check(!d.moving&&d.p.level===route.other.level&&d.fits(d.p.x,d.p.z),'ladder exit');
  }
 }
 for(const id of ['start','wheel','left','right','map','base','fore','motors','power','supply','duty','stern']){
  s.jump(id);check(d.fits(d.p.x,d.p.z),id+' spawn');spots.push([id,d.p.x,d.p.z,d.room(),d.options().map(q=>d.label(q))]);
 }
 const {enter,leave,key,locked}=window.postTest;
 for(const mode of ['walk','helm','chase','studio']){
   s.setMode(mode);s.setMode('gun');
   check(s.mode===mode&&!s.post.gun,mode+' remote entry');
   key('Digit4');locked(mode);check(s.mode===mode,mode+' remote hotkey');
 }
 const issues=[];
 let counter=0;
 for(const r of rigs){
   enter(r.id);
   const other=rigs.find(o=>o!==r);
   rig.pick(other);s.jump(other.id);
   check(rig.selected===r&&s.post.gun===r,r.id+' remote switch');
   for(const t of [-1,-.5,0,.5,1])for(const h of [0,r.rest,1]){
    rig.set(t,h);rig.snap();model.updateMatrixWorld(true);
    check(r.x===t&&r.y===h,r.id+' inactive pose');
    const c=s.camera,point=o=>o.getWorldPosition(c.position.clone());
    s.post.select(false);s.post.view(c,c.aspect,1);
    check(c.position.distanceTo(point(r.Eye))<.001,r.id+' wrong eye');
    const direction=c.getWorldDirection(c.position.clone());
    ray.set(c.position,direction);ray.far=45;
    const block=ray.intersectObject(model,true).find(hit=>hit.object.visible);
    if(block)issues.push(['eye',r.id,t,h,block.object.parent.name,block.distance.toFixed(2)]);
    s.post.select(true);s.post.view(c,c.aspect,1);
    const diff=point(r.bars[0].tip).sub(c.position);
    ray.far=diff.length()-.06;ray.set(c.position,diff.normalize());
    const near=ray.intersectObject(model,true).find(a=>{
     for(let n=a.object;n;n=n.parent)if(n===r.base||!n.visible)return false;
     return true;
    });
    if(near)issues.push(['third',r.id,t,h,near.object.parent.name,near.distance.toFixed(2)]);
    counter++;
   }
   rig.set(0,r.rest);rig.snap();model.updateMatrixWorld(true);
   leave();
 }
 return {fail,spots,issues,counter};
 });
 console.log(JSON.stringify(result.spots));console.log('Failed',JSON.stringify(result.fail));
 console.log('Guns',result.issues.length,result.counter,JSON.stringify(result.issues.slice(0,35)));
 assert.equal(result.counter,345);assert.deepEqual(result.fail,[]);assert.equal(result.issues.length,0);
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

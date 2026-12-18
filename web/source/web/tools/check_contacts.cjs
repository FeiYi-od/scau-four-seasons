// SPDX-License-Identifier: MIT
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(web,f));
const src=f=>read('src/'+f+'.js').toString('utf8');
const unpack=f=>Uint8Array.from(zlib.gunzipSync(read(f))).buffer;
const {expandCells,readGrade,readDetails744,readPavement,groundModel}=new Function(['decoder','nav','grade','steps','lamps','relief','detail744','pavement'].map(src).join('\n')+'\nreturn {expandCells,readGrade,readDetails744,readPavement,groundModel}')();
const grade=readGrade(unpack('grade.gz')),land=groundModel(unpack('assets/campus.gz'));
const detail=grade.detail=readDetails744(unpack('detail744.gz'),grade);
const buildings=grade.buildings=new Function(src('site-walk')+'\nreturn campusBuildings')()(
 JSON.parse(zlib.gunzipSync(read('site-nav.gz'))));
grade.pavement=readPavement(unpack('pavement.gz'));
// Run with node tools/check_contacts.cjs. Feed the runtime collision builder
// the same corrected coordinates and rack/visitor exclusions as the renderer.
const {campusContacts,installFrontage,openArenaGallery,retiredFaces,visitorFaces,compactCampusFaces,rideTerrain,gatePlanters,gateStones}=new Function('grade',
 ['facades78','bridges','contact','tower','profile','gate','planters'].map(src).join('\n')+'\n'+src('ride').split('let cycle=null')[0]+
 '\nreturn {campusContacts,installFrontage,openArenaGallery,retiredFaces,visitorFaces,compactCampusFaces,rideTerrain,gatePlanters,gateStones}')(grade);
const con=campusContacts(grade,land);
const ground=(x,y)=>buildings.rideHeight(x,y)??grade.zijing(x,y)??con.surface(x,y,grade.detail.support(x,y,rideTerrain.surface(x,y,land)+grade.rise(x,y)));
for(const id of ['ground','built','fine','walls','life','urban','urban_near','streets','districts']){
 const name=({ground:'area',built:'sites',fine:'details'})[id]||id;
 const district=new Function(src('gl').split('function districtBuffer(raw){').length===2?'function districtBuffer(raw){'+src('gl').split('function districtBuffer(raw){')[1].split('function districtObstacle')[0]+';return districtBuffer':"throw Error('districtBuffer missing')")();
 const bytes=Buffer.from(id==='districts'?district(unpack('districts.gz')):expandCells(unpack('assets/'+name+'.bin.gz'))),end=4+bytes.readUInt32LE(0);
 const gs=JSON.parse(bytes.subarray(4,end));let p=bytes.subarray(end);
 if(id==='life'){
  const len=p.length;
  p=compactCampusFaces(gs,p,retiredFaces);
  assert.equal(visitorFaces.reduce((n,f)=>n+f[1],0),566342);
  assert.equal((len-p.length)/42,retiredFaces.reduce((n,f)=>n+f[1],0))
 }
 if(id==='ground')p=grade.split(gs,p);
 if(id==='fine')p=gatePlanters(gs,gateStones(gs,p));
 if(id!=='districts'){grade.elevate(id,gs,p);p=detail.apply(id,gs,p)}
 p=installFrontage(id,gs,p);
 buildings.retire(id,p);
 con.bake(id,gs,openArenaGallery(id,gs,p))
}
const plants=new DataView(unpack('assets/forest.gz')),pivots=grade.detail.roots,n=plants.byteLength/12;
for(let j=0;j<n;j++){
 const i=j*12,t=plants.getUint8(i+6)%16;
 let x=plants.getInt16(i,true)*.1,y=plants.getInt16(i+2,true)*.1,z=plants.getInt16(i+4,true)*.01;
 if(pivots[j+3*n]){x+=pivots[j]*.001;y+=pivots[j+n]*.001;z=pivots[j+2*n]+.001*(pivots[j+3*n]-1)}
 else z+=grade.rise(x,y);
 if(buildings.tree(x,y))continue;
 con.trunk(x,y,z,[4.2,6.4,4.9,4.3,2.9,3,3.7,3.9,4.25][t]*plants.getUint8(i+8)/110,[10.5,12.8,9.5,8.6,15.4,13,8.5,8,11][t]*plants.getUint8(i+10)/110)
}
const report=con.finish();
module.exports={ground,con,land,buildings};
if(require.main===module){
console.log(report);
const starts=JSON.parse(read('customize.json')).landmarks;
const test=(x,y)=>buildings.vehicle(x,y,ground(x,y),.275)?'building':con.hit(x,y,ground(x,y),.275,1.63)?.kind||(con.lake(x,y)!=null?'water':null);
for(const {id,position:[x,y,yaw]} of starts){
 const a=yaw*Math.PI/180;
 for(let u=-.55;u<=(id==='zijing'?270:70);u+=.1){
  const X=x+Math.sin(a)*u,Y=y+Math.cos(a)*u,k=test(X,Y);
  if(k){assert(u>2.15,id+' has an obstacle on departure at '+u);if(id==='zijing')assert.fail('blocked bridge at '+u);break}
 }
}
assert.equal(test(-461,219),'water');
assert.equal(test(-460,213),null);
assert.equal(test(-577,335.45),null);
assert.equal(test(-577,338),'water');
assert(Math.abs(ground(-585,335.5)-5.397)<.025);
assert.equal(con.hit(-822,-213.5,ground(-822,-213.5),.275,1.6)?.kind,'tree');
console.log('Clear starts:',starts.length,'; water, shore, trees, Ningyin and Zijin OK');
// A clear first two metres masked a false stop at 2.83 m. Exercise the actual
// throttle, wheel sweeps, braking and reverse, including the stock rack index.
function checkXiyuan(){
 const customize=JSON.parse(read('customize.json'));
 const [x,y,yaw]=customize.landmarks.find(s=>s.id==='xiyuan').position;
 const ride=src('ride'),fleet=src('fleet'),immersion=src('immersion');
 const code=[
   'const rad=Math.PI/180,clamp=(x,l,h)=>Math.max(l,Math.min(x,h));',
   'const CAMPUS_BOUNDS={minX:-2000,maxX:2000,minY:-2000,maxY:2000};',
   'const arenaSurface={active:false},keys=new Set(),pedals=new Map(),stick={x:0,y:0};',
   'let stride=false,coastUntil=0,ridePointer=null,reduce=true,cycle=null;',
   'function enterSpill(){throw Error("Unexpected spill")} function contactSound(){}',
   fleet.slice(0,fleet.indexOf('function park(')),
   fleet.slice(fleet.indexOf('function speedLimit('),fleet.indexOf('function updateLimit(')),
   immersion.slice(immersion.indexOf('function bayHit('),immersion.indexOf('function contactSound(')),
   ride.slice(ride.indexOf('function integrateRide('),ride.indexOf('function startMotor(')),
   'return {models,bikeContact,run(c,key){cycle=c;keys.clear();keys.add(key);integrateRide(c,1/120)}}'
 ].join('\n');
 const driver=new Function('customize','finds','parkedStock','renderer','rideSurface','contacts','buildings',code)(
   customize,JSON.parse(read('src/finds.json')),JSON.parse(read('src/parking.json')),{land},ground,con,buildings);
 let runs=0;
 for(const [model,spec] of driver.models)for(const unlocked of spec.top?[false,true]:[false]){
   const c={model,key:model,x,y,yaw,axles:spec.wheelbase??(model==='yellow'?1.061:1.04006),
     speed:0,spin:0,lean:0,steer:0,drag:0,look:0,headPitch:0,phase:0,total:0,trail:[[x,y]],unlocked};
   let peak=0,last=0,z=ground(x,y);
   for(let i=0;i<1800&&!c.block;i++){
     last=c.speed;
     driver.run(c,'w');
     const next=ground(c.x,c.y);
     assert(Math.abs(next-z)<.06,model+' discontinuity at '+c.total);
     z=next;peak=Math.max(peak,c.speed);
   }
   assert.equal(c.block,'walk',model+' should stop at the entrance');
   assert(c.total>20&&c.total<21&&peak>3&&last<peak,model+' bad approach '+c.total);
   assert(Math.abs(z-8.26)<.02,model+' incorrect deck elevation');
   for(let i=0;i<1800&&c.total<42;i++)driver.run(c,'s');
   assert(c.total>=42&&!c.block&&Math.hypot(c.x-x,c.y-y)<1.3,model+' cannot reverse to the road');
   runs++;
 }
 const site=buildings.sites.find(s=>s.id==='xy');
 for(const [u,v,h] of [[33,17.465,.063],[56.35,38.25,1.697],[16,-12.92,-5],[75.526,22.786,.003]]){
   const [a,b,z]=site.world([u,v,h]);
   assert(buildings.vehicle(a,b,z,.275),'dining, stairs, lower court or planter open to wheels '+[u,v]);
 }
 // Sweep both ways through the high side of the forecourt. The open graded
 // east edge is already crossed twice by each vehicle above.
 for(const direction of [-1,1]){
   let blocked=false;
   for(let i=-20;i<=20;i++){
     const [a,b]=site.world([66.59,.735+direction*i*.05,0]);
     const dx=-Math.sin(site.placement.angle)*direction,dy=Math.cos(site.placement.angle)*direction;
     const hit=driver.bikeContact({x:a-.05*dx,y:b-.05*dy},a,b,dx,dy,.55);
     if(hit?.kind==='edge'){blocked=true;break}
   }
   assert(blocked,'unguarded forecourt drop');
 }
 // Ride the whole lakeside bend, including both seams with the original
 // road. A visual-only patch, a stale height map or a single blocked axle
 // must fail even if teleporting to the entrance still succeeds.
 const {profile,basis:[ox,oy,a,b]}=site.road;
 const reach=Math.max(.55,...Array.from(driver.models.values(),s=>(s.wheelbase??1.061)*.5+.015));
 let samples=0;
 for(const dir of [-1,1])for(const side of [-1.25,0,1.25]){
   const path=profile.slice(),end=path.at(-1);
   path.unshift([path[0][0]-1,0]);path.push([end[0]+1,0]);
   if(dir<0)path.reverse();
   let last;
   for(let i=1;i<path.length;i++){
     const p=path[i-1],q=path[i],dt=q[0]-p[0],du=q[1]-p[1];
     const len=Math.hypot(dt,du),n=Math.ceil(len/.07);
     const dx=(dt*a+du*b)/len,dy=(dt*b-du*a)/len;
     for(let j=0;j<n;j++){
       const t=p[0]+dt*j/n,u=side+p[1]+du*j/n;
       const x=ox+a*t+b*u,y=oy+b*t-a*u,z=ground(x,y);
       const hit=driver.bikeContact({x:x-.04*dx,y:y-.04*dy},x,y,dx,dy,reach);
       assert(!hit&&con.lake(x,y)==null,'Xiyuan road blocked at '+[t,side,dir,hit?.kind]);
       if(last!=null)assert(Math.abs(z-last)<.06,'Xiyuan road step at '+[t,side,dir]);
       if(p[4]!=null&&q[4]!=null)
         assert(Math.abs(z-(p[4]+(q[4]-p[4])*j/n))<.0001,'Xiyuan road height at '+[t,side]);
       last=z;samples++;
     }
   }
 }
 console.log('Xiyuan south road:',samples,'wheel samples on 3 tracks in both directions OK');
 console.log('Xiyuan forecourt:',runs,'ride and reverse runs, walk-only entrances and side drop OK');
}
checkXiyuan();
}

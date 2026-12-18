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
const ground=(x,y)=>grade.zijing(x,y)??con.surface(x,y,grade.detail.support(x,y,rideTerrain.surface(x,y,land)+grade.rise(x,y)));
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
}

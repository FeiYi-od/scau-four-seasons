// SPDX-License-Identifier: MIT
// Exercise the same terrain decoders and absolute-coordinate contact layer used in WebGL.
// node tools/check_detail.cjs [optional probe JSON from the Blender source]
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib'),assert=require('node:assert/strict');
const web=path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(web,f));
const src=f=>read('src/'+f+'.js').toString('utf8');
const unpack=f=>Uint8Array.from(zlib.gunzipSync(read(f))).buffer;
const {expandCells,readGrade,readDetails744,readPavement,groundModel}=new Function(['decoder','nav','grade','steps','lamps','relief','detail744','pavement'].map(src).join('\n')+'\nreturn {expandCells,readGrade,readDetails744,readPavement,groundModel}')();
const grade=readGrade(unpack('grade.gz')),land=groundModel(unpack('assets/campus.gz'));
const detail=grade.detail=readDetails744(unpack('detail744.gz'),grade);
grade.pavement=readPavement(unpack('pavement.gz'));
const stats={};
for(const [id,model] of [['ground','area'],['urban_near','urban_near'],['streets','streets'],['walls','walls']]){
  const bytes=Buffer.from(expandCells(unpack('assets/'+model+'.bin.gz'))), end=4+bytes.readUInt32LE(0);
  const groups=JSON.parse(bytes.subarray(4,end));
  let packed=bytes.subarray(end);
  if(id==='ground')packed=grade.split(groups,packed);
  grade.elevate(id,groups,packed);
  const size=packed.length;
  packed=detail.apply(id,groups,packed);
  assert.equal(packed.length,groups.reduce((n,g)=>n+14*g[0],0));
  assert(groups.every(g=>g[0]%3===0&&g.slice(2,12).every(Number.isFinite)));
  stats[id]={groups:groups.length,extraTriangles:(packed.length-size)/42};
}
const profile=new Function('grade',src('profile')+'\n'+src('ride').split('let cycle=null')[0]+'\nreturn rideTerrain')(grade);
const floor=(x,y)=>{const z=profile.surface(x,y,land)+grade.rise(x,y);return grade.zijing(x,y)??detail.support(x,y,z)};
let covered=0;
for(let j=0;j<1139;j++)for(let i=0;i<1779;i++)if(detail.relief.height(2*i-1778,1268-2*j)!=null)covered++;
assert.equal(covered,3450);stats.refined=covered;
assert.equal(detail.roots.length*3,unpack('assets/forest.gz').byteLength);
stats.trees=detail.roots.subarray(detail.roots.length*3/4).filter(v=>v!==0).length;
for(const [x,y] of [[-462.118,80.079],[1306.559,318.884]])assert(Number.isFinite(detail.steps.height(x,y)));
for(const [x,y] of [[314,-487],[502,-480],[430,-485]])assert(Math.abs(grade.zijing(x,y)-floor(x,y))<1e-6);
stats.starts=JSON.parse(read('customize.json')).landmarks.map(({id,position:[x,y,yaw]})=>{
  const a=yaw*Math.PI/180, pos=d=>[x+d*Math.sin(a),y+d*Math.cos(a)];
  const clear=d=>profile.clear(...pos(d),land)&&!detail.lamps.blocked(...pos(d));
  const gradeDelta=+(floor(...pos(.51))-floor(...pos(-.54))).toFixed(3);
  return [id,[-.54,0,.51].every(clear),gradeDelta];
});
if(process.argv[2]){
  const bin=fs.readFileSync(process.argv[2]);
  const cases=JSON.parse(bin[0]===31?zlib.gunzipSync(bin):bin);
  let max=0,tests=0,missed=0,failures=[];
  for(const [idx,flight] of cases.entries()){
    let prev=null;
    for(const [x,y,z] of flight){
      const h=floor(x,y);
      if(z!==null){tests++;max=Math.max(max,Math.abs(z-h));if(Math.abs(z-h)>.002)missed++}
      if(prev!==null && Math.abs(prev-h)>.32)failures.push([idx,x,y,+(h-prev).toFixed(3)]);
      prev=h;
    }
  }
  stats.probes={max,tests,missed,failures};
}
console.log(JSON.stringify(stats));
assert.equal(stats.trees,16524);
assert(stats.starts.every(r=>r[1]));
if(stats.probes){
  assert.equal(stats.probes.tests,2689);
  assert.equal(stats.probes.missed,0);
  assert.deepEqual(stats.probes.failures,[]);
}

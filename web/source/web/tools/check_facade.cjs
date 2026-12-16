// SPDX-License-Identifier: MIT
// node tools/check_facade.cjs [web directory] [candidate grade.js]
'use strict';
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),assert=require('node:assert/strict');
const web=path.resolve(process.argv[2]||path.join(__dirname,'..')),read=id=>fs.readFileSync(path.join(web,id));
const load=id=>Uint8Array.from(z.gunzipSync(read(id))).buffer;
const body=process.argv[3]?fs.readFileSync(process.argv[3],'utf8'):read('src/grade.js').toString();
const libs=['decoder','pavement','steps','lamps','relief','detail744'].map(k=>k==='steps'&&process.argv[4]?fs.readFileSync(process.argv[4]):read('src/'+k+'.js')).join('\n');
const api=s=>new Function(libs+'\n'+s+'\nreturn {expandCells,readGrade,readPavement,readDetails744,rigidFacadeRise,rigidFacadeOffset}')();
const current=api(body),previous=api(body.replace(/function rigidFacadeOffset\([^)]*\)\s*\{/,m=>m+'return null;'));
const fixtures={
 "chashan-north": {
  "id": "8c70f840-59f0-46bb-a9aa-939b605e7554",
  "before": 3.3540008068084717,
  "after": 6.31878782398784,
  "walls": 6024,
  "ground": 262
 },
 "huashan-wood": {
  "id": "371878330",
  "before": 11.533456802368164,
  "after": 8.86526906587423,
  "walls": 2832,
  "ground": 368
 },
 "huashan-teach1": {
  "id": "614119192",
  "before": 11.990470886230469,
  "after": 9.99905961573933,
  "walls": 9472,
  "ground": 814
 },
 "huashan-teach2": {
  "id": "362332924",
  "before": 12.115360260009766,
  "after": 8.799999999999997,
  "walls": 8084,
  "ground": 577
 }
};
function getGrade(lib){
 const g=lib.readGrade(load('grade.gz'));
 g.pavement=lib.readPavement(load('pavement.gz'));
 g.detail=lib.readDetails744(load('detail744.gz'),g);
 return g;
}
const revised=getGrade(current),original=getGrade(previous);
function counters(){return {n:0,oldMaxMm:0,newMaxMm:0,oldOver50mm:0,newOver50mm:0}}
function add(a,x,y){x=Math.abs(x)*1000;y=Math.abs(y)*1000;a.n++;a.oldMaxMm=Math.max(a.oldMaxMm,x);a.newMaxMm=Math.max(a.newMaxMm,y);if(x>50)a.oldOver50mm++;if(y>50)a.newOver50mm++}
const report={changes:{},checks:{},extendedSkirt:0};
const ids=Object.keys(fixtures),indices=current.rigidFacadeRise.map(Math.fround);
for(const [i,id] of ids.entries()){
 const f=fixtures[id];assert(Math.abs(indices[i]-(f.after-f.before))<1e-5);
 report.changes[id]={walls:0,ground:0,datum:counters(),windowEdges:counters(),afterFit:counters()};
}
for(const [id,f] of [['walls','walls'],['ground','area']]){
 const bytes=Buffer.from(current.expandCells(load('assets/'+f+'.bin.gz'))),head=bytes.readUInt32LE(0)+4;
 const groups=JSON.parse(bytes.subarray(4,head));
 let raw=bytes.subarray(head);
 if(id==='ground')raw=Buffer.from(revised.split(groups,raw));
 const view=new DataView(raw.buffer,raw.byteOffset,raw.length);
 function apply(grade){
  const g=groups.map(t=>Object.assign(t.slice(),t)),p=Buffer.from(raw);
  grade.elevate(id,g,p);return [g,p];
 }
 const [g0,p0]=apply(original),[g1,p1]=apply(revised);
 const pOld=Buffer.from(p0);original.detail.steps.fit(id,g0,pOld,original.rise);
 const p2=Buffer.from(p1);revised.detail.steps.fit(id,g1,p2,revised.rise);
 const check=report.checks[id]={vertices:raw.length/14,groups:0,xyChanges:0,strayOver2mm:0,maxStrayMm:0,otherMaterials:0,roadChanges:0};
 let first=0;
 for(const [j,g] of groups.entries()){
  const mask=current.rigidFacadeOffset(id,g,view,first);
  if(mask)check.groups++;
  const end=first+14*g[0];
  for(let o=first,t=0;o<end;o+=42,t++){
   const delta=mask&&mask[t],m=delta?report.changes[ids[indices.indexOf(delta)]]:null;
   const kind=raw[o+9],triplet=[];
   const degenerate=p=>p.readInt32LE(o)===p.readInt32LE(o+14)&&p.readInt32LE(o)===p.readInt32LE(o+28)&&p.readInt16LE(o+4)===p.readInt16LE(o+18)&&p.readInt16LE(o+4)===p.readInt16LE(o+32);
   const collapsed=m&&degenerate(p2);
   if(m)assert.equal(!!collapsed,degenerate(pOld));
   if(m){
     m[id]++;
     if(!(id==='walls'?[0,6]:[0,1,2,11]).includes(kind))check.otherMaterials++;
   }
   for(let v=o;v<o+42;v+=14){
    const before=g0[j][4]+p0.readInt16LE(v+4)*g0[j][7];
    const after=g1[j][4]+p1.readInt16LE(v+4)*g1[j][7];
    const err=Math.abs(after-before);
    if(p0.readInt32LE(v)!==p1.readInt32LE(v))check.xyChanges++;
    if(id==='ground'&&[3,4,5,7,8,9].includes(kind)&&err>.002)check.roadChanges++;
    if(!m){
      check.maxStrayMm=Math.max(check.maxStrayMm,err*1000);
      if(err>.002)check.strayOver2mm++;continue
    }
    const source=g[4]+raw.readInt16LE(v+4)*g[7];
    const skirt=id==='ground'&&delta===indices[2]&&Math.abs(source-8.99)<.001;
    if(skirt){assert([1,11].includes(kind));report.extendedSkirt++;}
    const goal=source+delta-(skirt?1:0);
    const fit=g1[j][4]+p2.readInt16LE(v+4)*g1[j][7];
    add(m.datum,before-goal,after-goal);
    if(!collapsed)add(m.afterFit,g0[j][4]+pOld.readInt16LE(v+4)*g0[j][7]-goal,fit-goal);
    triplet.push([raw.readInt16LE(v)*g[5],raw.readInt16LE(v+2)*g[6],goal,before,fit]);
   }
   if(m&&id==='walls'&&kind===6)for(let k=0;k<3;k++){
    const a=triplet[k],b=triplet[(k+1)%3];
    if(Math.abs(a[2]-b[2])<.0001&&Math.hypot(a[0]-b[0],a[1]-b[1])>.6)add(m.windowEdges,a[3]-b[3],a[4]-b[4]);
   }
  }
  first=end;
 }
 assert.equal(first,raw.length);
}
console.log(JSON.stringify(report,(k,v)=>typeof v==='number'?+v.toFixed(4):v,2));
for(const [k,c] of Object.entries(report.changes)){
 assert.equal(c.walls,fixtures[k].walls);assert.equal(c.ground,fixtures[k].ground);
 assert(c.datum.newMaxMm<2&&c.afterFit.newMaxMm<2);assert(c.windowEdges.n>0&&c.windowEdges.newMaxMm<2);
}
assert.equal(report.extendedSkirt,66);
for(const q of Object.values(report.checks))
 assert.equal(q.xyChanges+q.strayOver2mm+q.otherMaterials+q.roadChanges,0);

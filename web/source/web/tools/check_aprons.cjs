// SPDX-License-Identifier: MIT
// Test actual, post-culling triangles. Run node tools/check_aprons.cjs
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path'),assert=require('node:assert/strict');
const web=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const text=id=>fs.readFileSync(path.join(web,'src',id+'.js'),'utf8');
const load=n=>Uint8Array.from(z.gunzipSync(fs.readFileSync(path.join(web,n)))).buffer;
const api=new Function(['decoder','grade','pavement','steps','lamps','relief','detail744'].map(text).join('\n')+
  '\nreturn {expandCells,readGrade,readPavement,readDetails744}')();
const grade=api.readGrade(load('grade.gz'));
grade.pavement=api.readPavement(load('pavement.gz'));
grade.detail=api.readDetails744(load('detail744.gz'),grade);
const b=Buffer.from(api.expandCells(load('assets/area.bin.gz'))),header=b.readUInt32LE(0)+4;
const cells=JSON.parse(b.subarray(4,header)),p=grade.split(cells,b.subarray(header));
grade.elevate('ground',cells,p);
const data=Buffer.from(grade.detail.apply('ground',cells,p));
const targets=[[-170.2,-637.8],[-176.2,-646.3],[-176.3,-649.5],[-176.4,-652.7],[-828.5,177.7],[-822.7,177.6],[-817,177.4],[-834.2,177.9]];
const corners=targets.map(()=>[]),wallSamples=[];
for(let i=0;i<=200;i++){
  const x=-805.6+i*.012;
  wallSamples.push([x,177.839-(x+805.704)*.02756]);
}
const apronSamples=[[-173.4,-638.2],[-172.55,-638.4],[-173.2,-638.35],[-172.2,-638.48]];
let offset=0;
for(const g of cells){
 const end=offset+g[0]*14;
 if(!targets.some(([x,y])=>Math.hypot(x-g[8],y-g[9])<g[11]+8)){offset=end;continue}
 for(;offset<end;offset+=42){
  const rgba=data.readUInt32BE(offset+6);
  if(rgba!==0x99b76104&&rgba!==0xaeaa9900)continue;
  const point=o=>[g[2]+data.readInt16LE(o)*g[5],g[3]+data.readInt16LE(o+2)*g[6],g[4]+data.readInt16LE(o+4)*g[7]];
  const tri=[point(offset),point(offset+14),point(offset+28)];
  for(const [x,y,h] of tri)for(const [j,t] of targets.entries())if(Math.abs(t[0]-x)<.001&&Math.abs(t[1]-y)<.001)corners[j].push([h,rgba]);
  const [[x,y,h],[u,v,a],[w,t,b]]=tri;
  const det=(u-x)*(t-y)-(v-y)*(w-x);
  if(Math.abs(det)<1e-8)continue;
  const samples=rgba===0x99b76104?wallSamples:apronSamples;
  if(Math.max(x,u,w)<samples[0][0]||Math.min(x,u,w)>samples.at(-1)[0])continue;
  for(const sample of samples){
   const dx=sample[0]-x,dy=sample[1]-y;
   const j=((t-y)*dx-(w-x)*dy)/det,k=((u-x)*dy-(v-y)*dx)/det;
   if(j> -1e-7&&k> -1e-7&&j+k<1.0000001)sample[2]=h+j*(a-h)+k*(b-h);
  }
 }
}
const report={seamMm:corners.map(p=>new Set(p.map(v=>v[1])).size<2?null:+((Math.max(...p.map(v=>v[0]))-Math.min(...p.map(v=>v[0])))*1e3).toFixed(3)),
 grassHits:wallSamples.filter(p=>p.length===3).length,apronHits:apronSamples.filter(p=>p.length===3).length};
console.log(JSON.stringify(report));
assert(report.seamMm.every(v=>v!==null&&v<2));
assert.equal(report.grassHits,wallSamples.length);
assert.equal(report.apronHits,apronSamples.length);

// SPDX-License-Identifier: MIT
// Node 18+. node tools/check_ground.cjs [--report] [web-root]
// Freeze the 4,540 source faces removed by the old coarse stair cut in
// v1.2.6, not a set picked from the candidate. The fixture is a gzip stream
// of LE uint32 deltas into the split, pre-displacement area triangles.
// Rebuild with --freeze on the previous v1.2.6 build if needed.
'use strict';
const fs=require('node:fs'),z=require('node:zlib'),path=require('node:path'),assert=require('node:assert/strict');
const web=path.resolve(process.argv.slice(2).find(a=>!a.startsWith('--'))||path.join(__dirname,'..'));
const text=id=>fs.readFileSync(path.join(web,'src',id+'.js'),'utf8');
const load=n=>Uint8Array.from(z.gunzipSync(fs.readFileSync(path.join(web,n)))).buffer;
const api=new Function(['decoder','grade','pavement','steps','lamps','relief','detail744'].map(text).join('\n')+
  '\nreturn {expandCells,readGrade,readPavement,readDetails744}')();
const grade=api.readGrade(load('grade.gz'));
grade.pavement=api.readPavement(load('pavement.gz'));
grade.detail=api.readDetails744(load('detail744.gz'),grade);
const b=Buffer.from(api.expandCells(load('assets/area.bin.gz'))),header=b.readUInt32LE(0)+4;
const cells=JSON.parse(b.subarray(4,header)),p=grade.split(cells,b.subarray(header));
const raw=new DataView(p.buffer,p.byteOffset,p.byteLength);
const fixture=path.join(__dirname,'ground-faces.bin.gz');
if(process.argv.includes('--freeze')){
  grade.elevate('ground',cells,p);
  const fitted=p.slice();
  grade.detail.steps.fit('ground',cells,fitted,grade.rise);
  const ids=[];
  let prev=0;
  for(let i=0;i<p.length;i+=42){
    if(raw.getUint32(i+6)!==0xaeaa9900)continue;
    for(let j=0;j<42;j++)if(p[i+j]!==fitted[i+j]){
      ids.push(i/42-prev);prev=i/42;break;
    }
  }
  assert.equal(ids.length,4540,'Generate the fixture with v1.2.6');
  fs.writeFileSync(fixture,z.gzipSync(new Uint32Array(ids),{level:9}));
  process.exit();
}
const f=z.gunzipSync(fs.readFileSync(fixture)),ids=[];
for(let i=0,k=0;i<f.length;i+=4)ids.push(k+=f.readUInt32LE(i));
assert.equal(ids.length,4540);

// Only actual co-located XYZ pairs on the original authored soil / path /
// asphalt / apron boundary. Exclude the engineered excavation under 教四.
const seams=new Map(),pairs=[];
let off=0;
for(const g of cells){
  const end=off+14*g[0];
  if(g.absolute){off=end;continue}
  assert.deepEqual(g.slice(2,8),[0,0,0,.1,.1,.01]);
  for(;off<end;off+=14){
    const rgb=raw.getUint32(off+6),kind=rgb&255;
    const soil=kind===4||kind===7||kind===8||kind===9;
    if(!soil&&rgb!==0xaeaa9900&&rgb!==0xb5ad9900&&rgb!==0xaa947a00&&rgb!==0x797b7705)continue;
    const x=raw.getInt16(off,true),y=raw.getInt16(off+2,true);
    if(x>7950&&x<8140&&y>-6290&&y< -5440)continue;
    const key=raw.getUint32(off,true)*65536+raw.getUint16(off+4,true);
    const old=seams.get(key);
    if(old==null)seams.set(key,off);
    else if(raw.getUint32(old+6)!==rgb){
      const prior=raw.getUint8(old+9);
      if(!soil||prior===0||prior===5)pairs.push([old,off,key]);
    }
  }
}
seams.clear();
grade.elevate('ground',cells,p);
const ends=[];off=0;
for(const g of cells)ends.push(off+=14*g[0]);
function group(o){
  let i=0,j=ends.length;
  while(i<j){const m=(i+j)>>1;if(ends[m]<=o)i=m+1;else j=m}
  return cells[i];
}
function height(o){const g=group(o);return g[4]+g[7]*raw.getInt16(o+4,true)}
for(const [a,b,k] of pairs)seams.set(k,Math.max(seams.get(k)||0,Math.abs(height(a)-height(b))));
const errors=[...seams.values()].sort((a,b)=>a-b);
const report={sharedXYZ:errors.length,gapsAbove2mm:errors.filter(x=>x>.002).length,
  gapsAbove3cm:errors.filter(x=>x>.03).length,maxSeamMm:1000*errors.at(-1),p99SeamMm:1000*errors[Math.floor(errors.length*.99)]};

// Barycentric sample rays over identical source footprints across revisions.
// Test actual post-clipping, post-quantization triangles. Ignore the distant
// base plane and rooftops. Report drops separately from missing coverage.
const samples=[],bins=new Map(),key=(u,v)=>u+2048*v;
let area=0,flat=0;
for(const id of ids){
  const o=id*42;
  assert.equal(raw.getUint32(o+6),0xaeaa9900);
  const x=i=>raw.getInt16(o+14*i,true)*.1,y=i=>raw.getInt16(o+14*i+2,true)*.1,h=i=>height(o+14*i);
  const a=x(1)-x(0),b=y(1)-y(0),c=x(2)-x(0),d=y(2)-y(0);
  const m=Math.abs(a*d-b*c)/2;
  if(m<1e-9)flat++;
  area+=m;
  for(let j=0;j<10;j++)for(let i=0;i<10-j;i++){
    const s=(i+1/3)/10,t=(j+1/3)/10;
    const X=x(0)+s*a+t*c,Y=y(0)+s*b+t*d,Z=(1-s-t)*h(0)+s*h(1)+t*h(2);
    const k=key(Math.floor(X/4),Math.floor(Y/4)),sample=[X,Y,Z,m/55,-Infinity];
    samples.push(sample);
    if(!bins.has(k))bins.set(k,[]);
    bins.get(k).push(sample);
  }
}
const data=grade.detail.apply('ground',cells,p);
const d=new DataView(data.buffer,data.byteOffset,data.byteLength);
off=0;
for(const g of cells){
  const end=off+14*g[0];
  for(;off<end;off+=42){
    const kind=data[off+9];
    if(![0,4,5,7,8,9,40,41,42].includes(kind))continue;
    const v=(i,k)=>g[2+k]+g[5+k]*d.getInt16(off+i*14+k*2,true);
    const x=v(0,0),y=v(0,1),z0=v(0,2),X=v(1,0),Y=v(1,1),U=v(2,0),V=v(2,1);
    const a=X-x,b=Y-y,c=U-x,e=V-y,det=a*e-b*c;
    if(Math.abs(det)<1e-9)continue;
    const l=Math.floor(Math.min(x,X,U)/4),r=Math.floor(Math.max(x,X,U)/4);
    const u=Math.floor(Math.min(y,Y,V)/4),t=Math.floor(Math.max(y,Y,V)/4);
    if(r-l>38||t-u>38)continue;
    for(let j=u;j<=t;j++)for(let i=l;i<=r;i++){
      const bin=bins.get(key(i,j));if(!bin)continue;
      const dz1=v(1,2)-z0,dz2=v(2,2)-z0;
      for(const q of bin){
        const dx=q[0]-x,dy=q[1]-y;
        const m=(dx*e-dy*c)/det,n=(dy*a-dx*b)/det;
        if(m< -1e-8||n< -1e-8||m+n>1.00000001)continue;
        const h=z0+m*dz1+n*dz2;
        if(h<q[2]+3.5)q[4]=Math.max(h,q[4]);
      }
    }
  }
}
assert.equal(off,data.length);
const drops=samples.filter(q=>q[4]<q[2]-4);
Object.assign(report,{oldApronFaces:ids.length,degenerateSourceFaces:flat,rays:samples.length,
  projectedM2:area,noSupportWithin4m:drops.length,missingAreaEstimateM2:drops.reduce((n,q)=>n+q[3],0),
  below30cm:samples.filter(q=>q[4]<q[2]-.30).length});
console.log(JSON.stringify(report,(k,v)=>typeof v==='number'?+v.toFixed(4):v,2));
if(!process.argv.includes('--report')){
  assert(report.sharedXYZ>80000);
  assert.equal(report.gapsAbove2mm,0);
  assert.equal(report.rays,249700);
  assert.equal(report.noSupportWithin4m,0);
  assert(report.below30cm<40);
}

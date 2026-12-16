// SPDX-License-Identifier: MIT
// Node 18+. Verify the actual WebGL decoder against the district mesh manifest.
'use strict';
const fs=require('node:fs'),path=require('node:path'),z=require('node:zlib'),crypto=require('node:crypto');
const assert=require('node:assert/strict');
const web=path.resolve(__dirname,'..'), read=p=>fs.readFileSync(path.join(web,p));
const code=read('src/gl.js').toString();
const functions=code.slice(code.indexOf('function districtBuffer('),code.indexOf('async function openWorld('));
const {districtBuffer,districtObstacle}=new Function(functions+'\nreturn {districtBuffer,districtObstacle}')();
const book=JSON.parse(read('districts.json')),raw=Uint8Array.from(z.gunzipSync(read('districts.gz')));
assert.equal(book.format,'DS01');
assert.throws(()=>districtBuffer(raw.slice(0,-4).buffer));
const mesh=Buffer.from(districtBuffer(raw.buffer)),start=4+mesh.readUInt32LE(0);
const groups=JSON.parse(mesh.subarray(4,start));
assert.equal(groups.length,Object.keys(book.sites).length);
let p=start,maxError=0;
for(const [i,[name,site]] of Object.entries(Object.entries(book.sites))){
 const g=groups[i];
 const n=site.triangles*3,end=p+14*n;
 assert.equal(n,g[0]);assert(Math.abs(site.maxErrorMm-500*Math.hypot(...g.slice(5,8)))<=.000501);
 assert(site.shell>=0 && site.shell<=site.triangles);
 if(name!=='south-sixth')assert(site.maxErrorMm<1);assert.equal(g.length,12);assert(g.every(Number.isFinite));
 assert.equal(crypto.createHash('sha256').update(mesh.subarray(p,end)).digest('hex'),site.sha256,name);
 assert(g[4]>=site.base&&g[4]<site.base+24,name);
 for(;p<end;p+=14){
  const r=Math.hypot(...[0,1,2].map(j=>g[2+j]+g[5+j]*mesh.readInt16LE(p+2*j)-g[8+j]));
  assert(r<=g[11],name+' culling bounds');
  const nl=Math.hypot(mesh.readInt8(p+10),mesh.readInt8(p+11),mesh.readInt8(p+12));
  assert(Math.abs(nl-127)<1.01,name+' invalid normal');
 }
 maxError=Math.max(maxError,site.maxErrorMm);
}
assert.equal(p,mesh.length);
// R78 Teaching Building 6 spans 105 x 90 m. Verify each rounding
// bound against the actual local quantization, including this wide facade.
assert(maxError<1.1);
assert(districtObstacle(-234.2,626.657)&&districtObstacle(-240.85,706.30));
assert(!districtObstacle(-241,627)&&!districtObstacle(-250,707));
for(const place of JSON.parse(read('customize.json')).landmarks){
 const [x,y,angle]=place.position,a=angle*Math.PI/180;
 for(let d=-.54;d<=5;d+=.1)
   assert(!districtObstacle(x+d*Math.sin(a),y+d*Math.cos(a)),place.id+' start blocked');
}
console.log('OK',groups.length,'sites,', (p-start)/42,'triangles, <=',maxError,'mm rounding per vertex');

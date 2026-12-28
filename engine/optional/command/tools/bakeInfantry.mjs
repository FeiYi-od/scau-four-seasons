// Offline only: in an isolated working directory install recast-navigation@0.44.0.
// See INFANTRY.md for source URLs, units, assumptions and reproduction steps.
import fs from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {unpackCampus} from '../src/campusCodec.js';
import {physics} from '../src/physical.js';
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node bakeInfantry.mjs campus.dat foot-campus.bin');
const load=createRequire(resolve('package.json'));
const {init}=await import(pathToFileURL(load.resolve('recast-navigation')).href);
const {generateSoloNavMesh}=await import(pathToFileURL(load.resolve('recast-navigation/generators')).href);
// Rebuild the uncorrected source graph first. Walk masks and retired links apply separately.
const bytes=unpackCampus(fs.readFileSync(input)),P=physics(bytes,null,{original:true});
const [x0,z0,x1,z1]=P.bounds;
const tiled=process.argv.includes('--tiled')||x1-x0>800||z1-z0>800;
const width=tiled?400:Math.max(x1-x0,z1-z0);
const pad=tiled?12:0;
let centers=0,shared=0,polyCount=0,portals=0,triangles=0,tiles=0;
await init();
const cfg={cs:.4,ch:.1,walkableSlopeAngle:40,walkableHeight:17,walkableClimb:5,walkableRadius:1,
 maxEdgeLen:14,maxSimplificationError:1,minRegionArea:3,mergeRegionArea:10,maxVertsPerPoly:6,
 detailSampleDist:6,detailSampleMaxError:1,buildBvTree:false};

import {infantryMagic,groundStamp,navCheck,walkSegment} from '../src/infantry.js';
// Project valid Detour poly centres down to the exact gameplay ground.
// Endpoints use the same 2 cm quantisation here and in the runtime.
const nodes=[],cells=new Map(),step=8;
const key=(x,z)=>Math.floor(x/step)*65536+Math.floor(z/step);
const legal=(x,z)=>P.clear(x,z,.4);
function add(x,z,kind){
 const i=nodes.length;
 x=x0+Math.round((x-x0)*50)/50;z=z0+Math.round((z-z0)*50)/50;
 if(!legal(x,z))return -1;
 const y=P.height(x,z)+.87;
 let cover=0;
 for(let j=0;j<8;j++){
  const a=j*Math.PI/4,hit=P.hit(x,y,z,x+3.7*Math.cos(a),y,z+3.7*Math.sin(a));
  if(hit?.solid&&Math.abs(hit.ny)<.55){
   const d=Math.hypot(hit.x-x,hit.z-z);
   if(d<.43)return -1;
   if(d<2.85)cover=1;
  }
 }
 nodes.push({x,z,kind,cover,links:new Set()});
 const k=key(x,z);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(i);
 return i;
}
function link(i,j,limit=50){
 if(i<0||j<0||i===j)return false;
 const a=nodes[i],b=nodes[j];
 if(a.links.has(j))return true;
 if((a.x-b.x)**2+(a.z-b.z)**2>limit*limit||!walkSegment(P,a.x,a.z,b.x,b.z))return false;
 a.links.add(j);b.links.add(i);return true;
}

// Recast/Detour solo poly IDs remain local to a tile, never to the campus.
// Pad for border erosion and keep exactly one owner for each poly centre.
function buildTile(left,front,right,back){
 const ox=Math.max(x0,left-pad),oz=Math.max(z0,front-pad);
 const w=Math.min(right+pad,x1)-ox+1,h=Math.min(back+pad,z1)-oz+1;
 const verts=new Float32Array(w*h*3),indices=new Uint32Array((w-1)*(h-1)*6);
 let end=0;
 for(let j=0;j<h;j++)for(let i=0;i<w;i++){
  const k=j*w+i,x=ox+i,z=oz+j;
  verts[3*k]=x;verts[3*k+1]=P.height(x,z);verts[3*k+2]=z;
  if(i===w-1||j===h-1)continue;
  const a=P.clear(x,z,.4),b=P.clear(x+1,z,.4),c=P.clear(x,z+1,.4),d=P.clear(x+1,z+1,.4);
  // Same diagonal as the collision mesh, counterclockwise from above.
  if(a&&b&&c){indices[end++]=k;indices[end++]=k+w;indices[end++]=k+1}
  if(d&&b&&c){indices[end++]=k+1;indices[end++]=k+w;indices[end++]=k+w+1}
 }
 tiles++;
 if(!end)return;
 triangles+=end/3;
 const built=generateSoloNavMesh(verts,indices.subarray(0,end),cfg);
 if(!built.success)throw Error('Recast failed at '+left+','+front+': '+built.error);
 const mesh=built.navMesh,tile=mesh.getTile(0),head=tile.header(),total=head.polyCount();
 if(total>=65535)throw Error('Recast polygon id overflow');
 const tileStart=nodes.length;
 const polyNodes=new Int32Array(total).fill(-1);
 for(let i=0;i<total;i++){
  const p=tile.polys(i),n=p.vertCount();
  let x=0,z=0;
  for(let j=0;j<n;j++){
   const v=3*p.verts(j);x+=tile.verts(v);z+=tile.verts(v+2);
  }
  x/=n;z/=n;
  if(x<left||x>=right||z<front||z>=back)continue;
  polyCount++;polyNodes[i]=add(x,z,0);
 }
 centers+=nodes.length-tileStart;
 const firstPortal=nodes.length;
 for(let i=0;i<total;i++){
  const p=tile.polys(i),n=p.vertCount();
  for(let j=0;j<n;j++){
   const k=p.neis(j)-1;
   if(k<=i||k>=total)continue;
   const a=polyNodes[i],b=polyNodes[k];
   if(a<0||b<0)continue;
   if(link(a,b)){shared++;continue}
   // Retain the actual common portal when two centres can't see one another.
   const v=3*p.verts(j),u=3*p.verts((j+1)%n);
   const mid=add((tile.verts(v)+tile.verts(u))*.5,(tile.verts(v+2)+tile.verts(u+2))*.5,1);
   if(link(a,mid)&&link(mid,b))shared++;
  }
 }
 portals+=nodes.length-firstPortal;mesh.destroy();
}
for(let z=z0;z<z1;z+=width){
 for(let x=x0;x<x1;x+=width)buildTile(x,z,Math.min(x1,x+width),Math.min(z1,z+width));
 if(tiled)console.log({tiles,triangles,polyCount,centers,portals});
}
if(!centers)throw Error('No ground navigation polygons');

// Coarse local completion for unusually large polygons & thin branches
// removed by erosion. Only add an anchor when no mesh centre is nearby.
function around(x,z,fn){
 const c=key(x,z);
 for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++){
  const list=cells.get(c+65536*a+b);if(list)for(const j of list)fn(j,nodes[j])
 }
}
// Seams are sampled in original world coordinates, then reconnected with
// precisely the same terrain and static-volume checks as interior edges.
if(tiled){
 const bridge=(x,z)=>{
  if(!legal(x,z))return;
  let seen=false;
  around(x,z,(_,p)=>{if((p.x-x)**2+(p.z-z)**2<2.1**2&&P.segment(x,z,p.x,p.z,.4))seen=true});
  if(!seen)add(x,z,2);
 };
 for(let x=x0+width;x<x1;x+=width)for(let z=z0+1;z<z1;z+=3)bridge(x,z);
 for(let z=z0+width;z<z1;z+=width)for(let x=x0+1;x<x1;x+=3)bridge(x,z);
}
for(let z=z0+3;z<z1;z+=6)for(let x=x0+3;x<x1;x+=6){
 if(!legal(x,z))continue;
 let near=false;
 around(x,z,(j,p)=>{if(!near&&(p.x-x)**2+(p.z-z)**2<4.6**2&&P.segment(x,z,p.x,p.z,.4))near=true});
 if(!near)add(x,z,2);
}
// Recast erosion deliberately removes one-cell bottlenecks. Recover only
// genuinely supported stair/ramp/bridge centres here, including the elbows
// where the narrow direction changes. The final links still require the
// complete shoulder, terrain and no-corner-cut tests.
if(tiled){
 const pinched=(x,z,d)=>!legal(x-d,z)&&!legal(x+d,z)||!legal(x,z-d)&&!legal(x,z+d);
 for(let z=z0+1;z<z1;z++)for(let x=x0+1;x<x1;x++){
  if(!legal(x,z))continue;
  const throat=pinched(x,z,1),narrow=throat||pinched(x,z,2);
  if(!narrow&&!pinched(x,z,3))continue;
  const r=throat?.72:narrow?1.42:2.45;
  let connected=false;
  around(x,z,(_,p)=>{
   if(!connected&&(p.x-x)**2+(p.z-z)**2<r*r&&walkSegment(P,x,z,p.x,p.z))connected=true;
  });
  if(!connected)add(x,z,2);
 }
}
// Original roads.meta.crossings deck centrelines, IDs 694564812 and
// 896046315. Preserve these slim, diagonal bridge links through voxel
// erosion. Each candidate is still subject to add() and link() clearance.
if(tiled){
 for(const [ax,az,bx,bz] of [[1027.133,-372.917,1048.463,-382.575],[1012.951,-468.616,1047.101,-495.628]]){
  if(ax<x0||bx>x1||bz<z0||az>z1)continue;
  const n=Math.ceil(Math.hypot(bx-ax,bz-az)/3);
  let prev=-1;
  for(let j=0;j<=n;j++){
   const u=add(ax+(bx-ax)*j/n,az+(bz-az)*j/n,2);
   link(prev,u);prev=u;
  }
 }
}
// Place additional reachability links only after testing the actual scene.
// This also reconnects valid 1 m passages pruned by voxel erosion.
for(let i=0;i<nodes.length;i++){
 const a=nodes[i],nearest=[],dist=new Float64Array(8).fill(9999);
 around(a.x,a.z,(j,b)=>{
  if(j===i)return;
  const x=b.x-a.x,z=b.z-a.z,d=x*x+z*z;
  if(d>9.5**2)return;
  const n=Math.floor(Math.atan2(z,x)*4/Math.PI+8.5)%8;
  if(d<dist[n]){nearest[n]=j;dist[n]=d}
 });
 for(const j of nearest)if(j!==undefined)link(i,j);
}
const count=nodes.length,links=nodes.reduce((s,a)=>s+a.links.size,0);
if(count>=1048576||count<100||links<2*count)throw Error('Invalid navigation graph');
const version=tiled||count>65534?2:1;
const Word=version===2?Uint32Array:Uint16Array;
const base=64+Math.ceil(3*count*Word.BYTES_PER_ELEMENT/4)*4;
const out=new Uint8Array(base+4*(count+1)+Word.BYTES_PER_ELEMENT*links);
const head32=new Int32Array(out.buffer,0,16),xyz=new Word(out.buffer,64,3*count);
const offset=new Uint32Array(out.buffer,base,count+1);
const near=new Word(out.buffer,offset.byteOffset+offset.byteLength,links);
let e=0,covers=0;
for(let i=0;i<count;i++){
 const a=nodes[i];
 xyz[3*i]=Math.round((a.x-x0)*50);xyz[3*i+1]=Math.round((a.z-z0)*50);
 xyz[3*i+2]=a.cover+2*a.kind;
 if(a.cover&&a.links.size)covers++;
 offset[i]=e;for(const j of a.links)near[e++]=j;
}
offset[count]=e;
head32.set([infantryMagic,version,...P.bounds,count,links,polyCount,centers,portals,shared,groundStamp(P),navCheck(out),covers,version===2?tiles:0]);
fs.writeFileSync(output,out,{flag:'wx'});
console.log({version,tiles,triangles,polyCount,centers,portals,shared,anchors:count-centers-portals,count,links,covers,bytes:out.length});

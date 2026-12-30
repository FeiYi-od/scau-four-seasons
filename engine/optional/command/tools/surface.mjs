// SPDX-License-Identifier: MIT
// Build the exercise's outdoor, single-surface grid from the mounted campus.
// The host has already applied contact layers, cuts, ramps and grade changes.
import {RoadPlanner} from '../../../src/systems/roadPlanner.ts'
import {physics} from '../src/physical.js'

function short(value){
 const n=Math.round(value)
 if(!Number.isSafeInteger(n)||n< -32768||n>32767)throw Error('Campus coordinate outside WSPH range')
 return n
}

// Quantize while reading each triangle. Avoid keeping the whole school as
// millions of JS numbers, as well as the typed output and the host world.
function contacts([x0,z0,x1,z1]){
 const block=65536,faces=[],tiles=[]
 let nt=0
 function add(ax,ay,az,bx,by,bz,cx,cy,cz){
  const left=Math.min(ax,bx,cx),right=Math.max(ax,bx,cx),top=Math.min(az,bz,cz),bottom=Math.max(az,bz,cz)
  if(left>x1||right<x0||top>z1||bottom<z0)return
  const x=Math.round((left+right)/2048),z=Math.round((top+bottom)/2048)
  if(x< -8||x>7||z< -8||z>7)throw Error('Invalid contact tile')
  const i=nt%block
  if(!i){faces.push(new Int16Array(block*9));tiles.push(new Uint8Array(block))}
  const a=faces[faces.length-1],p=i*9
  tiles[tiles.length-1][i]=x+8+(z+8)*16
  const ox=x*1024,oz=z*1024
  a[p]=short((ax-ox)*50);a[p+1]=short(ay*100);a[p+2]=short((az-oz)*50)
  a[p+3]=short((bx-ox)*50);a[p+4]=short(by*100);a[p+5]=short((bz-oz)*50)
  a[p+6]=short((cx-ox)*50);a[p+7]=short(cy*100);a[p+8]=short((cz-oz)*50)
  nt++
 }
 function mesh(a){
  for(let i=0;i<a.length;i+=9)add(a[i],a[i+1],a[i+2],a[i+3],a[i+4],a[i+5],a[i+6],a[i+7],a[i+8])
 }
 function write(n){
  if(!nt||32+5*n+19*nt>268435456)throw Error('Campus contacts exceed the runtime budget')
  const bytes=Buffer.alloc(32+5*n+19*nt)
  new Int32Array(bytes.buffer,bytes.byteOffset,8).set([0x57535048,2,x0,z0,x1,z1,n,nt])
  for(let i=0;i<faces.length;i++){
   const count=Math.min(block,nt-block*i)
   bytes.set(new Uint8Array(faces[i].buffer,0,count*18),32+5*n+i*block*18)
   bytes.set(tiles[i].subarray(0,count),32+5*n+18*nt+i*block)
  }
  faces.length=tiles.length=0
  return {bytes,nt}
 }
 return {add,mesh,write}
}

// Distance in centimetres from the centre to the nearest blocked square.
// The grid saturates at 2.55 m. Walk and vehicle masks have distinct widths.
const stencil=[]
for(let z=-3;z<=3;z++)for(let x=-3;x<=3;x++){
 const cm=Math.floor(100*Math.hypot(Math.max(0,Math.abs(x)-.5),Math.max(0,Math.abs(z)-.5)))
 if(cm<255)stencil.push([x,z,cm])
}
function clearance(cost,track,foot,w,h,H){
 // Use the initial mask for all four neighbours, independent of scan order.
 const original=cost.slice()
 for(let i=0;i<cost.length;i++){
  if(!original[i])continue
  const x=i%w
  for(const j of [i-w,i+w,x?i-1:-1,x<w-1?i+1:-1]){
   if(!original[j])continue
   const rise=Math.abs(H[i]-H[j])
   if(rise>74){cost[i]=0;break}
   if(rise>34)cost[i]|=128
  }
 }
 for(let p=0;p<cost.length;p++){
  if(!cost[p])continue
  let vehicle=255,walk=255
  const x=p%w,z=Math.floor(p/w)
  for(let j=0;j<stencil.length;j++){
   const [a,b,r]=stencil[j]
   if(r>=walk&&r>=vehicle)continue
   const q=x+a<0||x+a>=w||z+b<0||z+b>=h?0:cost[p+a+b*w]
   if(!q||q&128)vehicle=Math.min(vehicle,r)
   if(!q)walk=Math.min(walk,r)
  }
  track[p]=vehicle
  if(foot)foot[p]=walk
 }
}

// A very thin wall may cross a cell without covering its centre. Resolve
// those cells in the actual byte stream before generating either route graph.
export function closeWallCells(P,{w,h,x0,z0,H,foot}){
 const blocked=[]
 for(let i=0;i<foot.length;i++){
  if(foot[i]<32)continue
  const x=x0+i%w,z=z0+Math.floor(i/w),y=H[i]/100+.87
  const probe=(a,b)=>P.hit(x-a,y,z-b,x+a,y,z+b)?.solid
  if(probe(.5001,.5001)||probe(.5001,-.5001)||probe(.5001,0)||probe(0,.5001))blocked.push(i)
 }
 for(const i of blocked){
  const x=i%w,z=Math.floor(i/w)
  for(const [a,b,r] of stencil){
   if(x+a<0||x+a>=w||z+b<0||z+b>=h)continue
   const k=i+a+b*w
   foot[k]=Math.min(r,foot[k])
  }
 }
 return blocked.length
}

// A diagonal bridge edge is rasterised as 1 m square obstacles. The
// staircase can consume an extra cell on each side of a legal driving lane.
// Refine only positive, already drivable route cells on surveyed wide roads.
// No addition to the ground mask, no modifying collision faces or sidewalk.
function refine(P,{w,x0,z0,x1,z1,track,cost},roads,wet){
 const check=new Map();
 for(const [,,width,kind,pts] of roads){
  if(width<7||!['residential','unclassified','tertiary','secondary','service','primary'].includes(kind))continue;
  for(let j=1;j<pts.length;j++){
   const [u,v]=pts[j-1],[tx,tz]=pts[j],dx=tx-u,dz=tz-v,d=Math.hypot(dx,dz);
   if(d<=.1)continue;
   for(let k=0;k<=Math.ceil(d*2);k++){
    const t=Math.min(1,k/(d*2)),px=u+t*dx,pz=v+t*dz;
    for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){
     const x=Math.round(px)+a,z=Math.round(pz)+b,i=x-x0+(z-z0)*w;
     if(x<x0||x>x1||z<z0||z>z1)continue;
     // Only ambiguous 150 or 158 cm raster samples are eligible.
     if(track[i]<150||track[i]>=165||!cost[i]||(cost[i]&128)||(cost[i]&63)>22||check.has(i))continue;
     if(Math.hypot(x-px,z-pz)>Math.min(1.36,width*.5-2.25))continue;
     check.set(i,[x,z])
    }
   }
  }
 }
 let fixed=0;
 for(const [i,[x,z]] of check){
  if(!confirmWidth(P,wet,x,z))continue
  track[i]=165;fixed++
 }
 return fixed
}

export function confirmWidth(P,wet,x,z){
 const y=P.height(x,z)
 for(let a=0;a<32;a++){
  const angle=a*Math.PI/16,ex=x+Math.sin(angle)*1.85,ez=z+Math.cos(angle)*1.85
  const ey=P.height(ex,ez)
  if(wet(ex,ez)||Math.abs(ey-y)>.53)return false
  for(const h of [.45,1,1.55])if(P.hit(x,y+h,z,ex,ey+h,ez))return false
 }
 return true
}

function treeTable(trees,track,cleared,original){
 const roots=new Int16Array(trees.length/6*5),patches=[]
 for(let i=0,j=0;i<trees.length;i+=6){
  roots[j++]=short(trees[i]*10);roots[j++]=short(trees[i+2]*10)
  roots[j++]=short(trees[i+1]*100);roots[j++]=short(trees[i+3]*100);roots[j++]=short(trees[i+4]*100)
 }
 for(let i=0;i<track.length;i++)if(cleared[i]>track[i]&&cleared[i]>=115&&track[i]<165&&cleared[i]>original[i])
  patches.push(i,cleared[i])
 const base64=a=>Buffer.from(a.buffer).toString('base64')
 return {timber:base64(roots),lanes:base64(Uint32Array.from(patches))}
}

export function survey(s,plots,entities){
 const g=s?.roads
 if(!g||!s.pages?.size)throw Error('Command requires the mounted campus and its road grid')
 const {x:x0,z:z0,cols:w,rows:h}=g.meta,x1=x0+w-1,z1=z0+h-1,n=w*h
 const bounds=[x0,z0,x1,z1]
 // These are the coordinate limits used by the HUD, the two sets of
 // objectives, and the world-space aerial texture. Never stretch a new map.
 if(bounds.join(',')!=='-1600,-1152,1600,832')throw Error('Campus extent changed. Review the command objectives and map projection.')
 const blocked=new Uint8Array(n),index=(x,z)=>x-x0+(z-z0)*w
 const {add,mesh,write}=contacts(bounds)
 for(const p of plots)for(let poly of p.shape){
  const points=poly.flat(),zs=points.map(p=>p[1]),xs=points.map(p=>p[0])
  if(Math.min(...xs)>x1||Math.max(...xs)<x0||Math.min(...zs)>z1||Math.max(...zs)<z0)continue
  for(let z=Math.max(z0,Math.ceil(Math.min(...zs)));z<=Math.min(z1,Math.max(...zs));z++){
   const cuts=[]
   for(const a of poly)for(let i=0;i<a.length;i++){
    let [x,zA]=a[i],[xB,zB]=a[(i+1)%a.length]
    if((zA>z)!==(zB>z))cuts.push(x+(xB-x)*(z-zA)/(zB-zA))
   }
   cuts.sort((a,b)=>a-b)
   for(let i=0;i+1<cuts.length;i+=2)for(let x=Math.max(x0,Math.ceil(cuts[i]));x<=Math.min(x1,cuts[i+1]);x++)blocked[index(x,z)]=1
  }
  // Treat the closed ground-floor envelope as opaque, including glazing and unmodelled doorways.
  for(let ring of poly)for(let i=0;i<ring.length;i++){
   const [x,z]=ring[i],[u,v]=ring[(i+1)%ring.length]
   const y=s.height(x,z),b=s.height(u,v)
   add(x,y-1,z,u,b-1,v,u,b+3.6,v);add(x,y-1,z,u,b+3.6,v,x,y+3.6,z)
  }
 }
 const seen=new Set()
 for(const rows of s.pages.values())for(const row of rows){
  if(seen.has(row))continue
  seen.add(row)
  mesh(s.triangles(row))
 }
 if(s.cover)mesh(s.cover.faces)
 const {bytes,nt}=write(n)
 const H=new Int16Array(bytes.buffer,bytes.byteOffset+32,n)
 const cost=bytes.subarray(32+2*n,32+3*n),track=bytes.subarray(32+3*n,32+4*n),foot=bytes.subarray(32+4*n,32+5*n)
 const D={w,h,n,nt,x0,z0,x1,z1,H,cost,track,foot}
 // Each planner owns its caches. The second sees exactly the same streets
 // and walls with the trunk index omitted, never mutating the host forest.
 const planner=new RoadPlanner(s,entities)
 const cleared=new RoadPlanner(Object.create(s,{forest:{value:new Map()}}),entities)
 const noTrees=new Uint8Array(n),treeFree=new Uint8Array(n),opt={walkClearance:true}
 for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
  const k=g.cell(x,z),p=index(x,z),c=g.cost[k],y=planner.surfaceAt(x,z)
  H[p]=short(y*100)
  if(blocked[p]||!(c&63)||s.isWet(x,z))continue
  const steep=c&64&&Math.max(Math.abs(planner.surfaceAt(x+1,z)-y),Math.abs(planner.surfaceAt(x-1,z)-y),
   Math.abs(planner.surfaceAt(x,z+1)-y),Math.abs(planner.surfaceAt(x,z-1)-y))>.31
  const mask=(c&63)|((c&128||steep)?128:0)
  if(planner.allowed(k,opt))cost[p]=mask
  if(cleared.allowed(k,opt))noTrees[p]=mask
 }
 clearance(cost,track,foot,w,h,H)
 clearance(noTrees,treeFree,null,w,h,H)
 const original=track.slice()
 const P=physics(bytes,null,{original:true})
 const refined=refine(P,D,g.meta.roads,(x,z)=>s.isWet(x,z))
 const walls=closeWallCells(P,D)
 const forest=treeTable(s.trees,track,treeFree,original)
 return {bytes,D,P,forest,refined,walls}
}

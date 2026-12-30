// This worker only drives the map mask. Authoritative movement, detection and
// fire stay in the shared simulation on both the host and the game client.
import {BufferAttribute,BufferGeometry} from 'three'
import {intersectFace} from './rayTriangle.js'
import {MeshBVH} from 'three-mesh-bvh'
import {unpackContact} from './contactData.js'
import {traceFans} from './fog.js'

// Read the height field and packed collision mesh from the same atlas as physical.js.
// Do not construct another navigation grid or retain the incoming buffer.
export function buildSight(bytes){
 const {x0,z0,x1,z1,w,h,H,faces}=unpackContact(bytes);
 // H is a view over the entire packed contact buffer. Retain just its own
 // samples and share the unpacked Float32 positions with the BVH geometry.
 return sightIndex(x0,z0,x1,z1,w,h,H.slice(),faces)
}
function sightIndex(x0,z0,x1,z1,w,h,H,faces){
 const geometry=new BufferGeometry();
 geometry.setAttribute('position',new BufferAttribute(faces,3));
 const tree=new MeshBVH(geometry,{indirect:true}),resolve=tree.resolveTriangleIndex;
 function height(x,z){
  const a=Math.min(w-1,Math.max(0,x-x0)),b=Math.min(h-1,Math.max(0,z-z0));
  const i=Math.min(w-2,Math.floor(a)),j=Math.min(h-2,Math.floor(b));
  const k=i+j*w,y=H[k],u=a-i,v=b-j;
  return (y+(H[k+1]-y)*u+(H[k+w]-y)*v+Math.max(0,u+v-1)*(y+H[k+w+1]-H[k+1]-H[k+w]))*.01
 }
 function hit(x,y,z,tx,ty,tz,damage){
  const vx=tx-x,vy=ty-y,vz=tz-z,len=Math.hypot(vx,vy,vz);
  if(!len||!Number.isFinite(len))return null;
  let entry=0,exit=1,best=Infinity;
  for(const [p,v,a,b] of [[x,vx,x0,x1],[z,vz,z0,z1]]){
   if(!v){if(p<a||p>b)return null;continue}
   entry=Math.max(entry,((v>0?a:b)-p)/v);exit=Math.min(exit,((v>0?b:a)-p)/v)
  }
  if(exit<entry)return null;
  // MeshBVH's default raycastFirst rejects exact edge hits differently
  // from the server. Traverse the same tree, then test the candidate faces
  // with the server's determinant and barycentric tolerances.
  const ix=vx?1/vx:1e20,iy=vy?1/vy:1e20,iz=vz?1/vz:1e20,pad=.002;
  tree.shapecast({
   intersectsBounds({min:a,max:b}){
    const ux=(a.x-pad-x)*ix,wx=(b.x+pad-x)*ix;
    const uz=(a.z-pad-z)*iz,wz=(b.z+pad-z)*iz;
    const uy=(a.y-pad-y)*iy,wy=(b.y+pad-y)*iy;
    return Math.max(entry,Math.min(ux,wx),Math.min(uz,wz),Math.min(uy,wy))<=
      Math.min(best,exit+1e-8,Math.max(ux,wx),Math.max(uz,wz),Math.max(uy,wy))
   },
   intersectsRange(offset,count){
    for(let i=offset;i<offset+count;i++){
     best=intersectFace(faces,resolve(i)*9,x,y,z,vx,vy,vz,entry,exit,best,damage);
    }
    return false
   }
  });
  // The terrain consists of two linear triangles per square. Step across every
  // x, z and diagonal boundary, exactly as the server does in physical.js.
  const next=(p,v)=>!v?Infinity:v>0?(Math.floor(p+v*entry)+1-p)/v:(Math.ceil(p+v*entry)-1-p)/v;
  let fx=next(x,vx),fz=next(z,vz),fd=next(x+z,vx+vz);
  const gap=t=>y+t*vy-height(x+vx*t,z+vz*t);
  let t=entry,last=gap(entry);
  if(last<-.01)best=t;
  while(t<exit&&t<best){
   const end=Math.min(fx,fz,fd,exit),diff=gap(end);
   if(diff<=0&&last>0)best=Math.min(best,t+(end-t)*last/(last-diff));
   if(end>=exit)break;
   if(fx===end)fx+=1/Math.abs(vx);
   if(fz===end)fz+=1/Math.abs(vz);
   if(fd===end)fd+=1/Math.abs(vx+vz);
   last=diff;t=end
  }
  return Number.isFinite(best)?{x:x+vx*best,z:z+vz*best}:null
 }
 return {height,hit}
}
let index;
if(typeof self!=='undefined')self.onmessage=({data})=>{
 const start=performance.now();
 try{
  if(data.type==='init'){
   index=buildSight(data.bytes);
   self.postMessage({type:'ready',buildMs:performance.now()-start});
  }else if(data.type==='scan'&&index){
   const {id,points,cuts,count}=data;
   const coords=traceFans(index,points,cuts,count);
   self.postMessage({type:'fans',id,coords,queryMs:performance.now()-start},[coords.buffer])
  }
 }catch(err){
  self.postMessage({type:'error',message:err.message||'Worker error'})
 }
};

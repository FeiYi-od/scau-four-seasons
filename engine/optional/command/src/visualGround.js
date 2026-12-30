// Match the visible ground on loaded campus tiles. The navigation grid
// can sit several centimetres above the rubber, turf or paving. Index
// broad upward-facing triangles once per shared geometry and keep all
// corrections local to rendering. Unloaded tiles use physical heights.
const {abs,min,max,floor}=Math;
const cell=(x,z)=>floor(x/4)+floor(z/4)*2048;
function indexMesh(mesh){
 const cells=new Map(),{position,ink}=mesh.geometry.attributes;
 if(!ink||!position||position.itemSize!==3||ink.itemSize!==4)return cells;
 const xyz=position.array,colors=ink.array,origin=mesh.position,s=mesh.scale.x;
 // The native chunks use an independent vertex triple per source face.
 for(let i=0,j=0;i<xyz.length-8;i+=9,j+=12){
  const tag=colors[j+3];
  if(tag!==0&&tag!==4&&tag!==5&&tag!==7&&tag!==9)continue;
  // Exclude floating line pigment and tiny fittings. They have no bearing
  // on the height of the supporting slab below the boot.
  if(colors[j]>211&&colors[j+1]>211&&colors[j+2]>183)continue;
  const ax=origin.x+xyz[i]*s,ay=origin.y+xyz[i+1]*s,az=origin.z+xyz[i+2]*s;
  const bx=(xyz[i+3]-xyz[i])*s,by=(xyz[i+4]-xyz[i+1])*s,bz=(xyz[i+5]-xyz[i+2])*s;
  const cx=(xyz[i+6]-xyz[i])*s,cy=(xyz[i+7]-xyz[i+1])*s,cz=(xyz[i+8]-xyz[i+2])*s;
  const det=bx*cz-bz*cx;
  if(abs(det)<.16)continue;
  const dx=(by*cz-cy*bz)/det,dz=(cy*bx-by*cx)/det;
  if(dx*dx+dz*dz>.24)continue;
  const left=floor((ax+min(0,bx,cx))/4),right=floor((ax+max(0,bx,cx))/4);
  const top=floor((az+min(0,bz,cz))/4),bottom=floor((az+max(0,bz,cz))/4);
  if((1+right-left)*(1+bottom-top)>1800)continue;
  const tri={ax,ay,az,dx,dz,u:cz/det,v:-cx/det,w:-bz/det,q:bx/det};
  for(let x=left;x<=right;x++)for(let z=top;z<=bottom;z++){
   const key=x+z*2048;
   let list=cells.get(key);if(!list)cells.set(key,list=[]);
   list.push(tri)
  }
 }
 return cells
}
export function visualGround(land,P){
 const nearby=[],cache=new WeakMap();
 let px=Infinity,pz=Infinity,revision=-1,budget=0;
 function prepare(eye){
  if(!land?.loaded)return;
  budget=18000;
  if(land.groundRevision===revision&&(eye.x-px)**2+(eye.z-pz)**2<36)return;
  px=eye.x;pz=eye.z;revision=land.groundRevision;nearby.length=0;
  for(const e of land.loaded)for(const part of e.resident||[]){
   if(part.level!==0||part.material!==0)continue;
   const {min:a,max:b}=part.box;
   if(px<a.x-71||px>b.x+71||pz<a.z-71||pz>b.z+71)continue;
   nearby.push(part)
  }
 }
 function height(x,z){
  const base=P.height(x,z);
  if(!nearby.length||(x-px)**2+(z-pz)**2>65**2)return base;
  let value=base,error=.156;
  const key=cell(x,z);
  for(const part of nearby){
   const {min:a,max:b}=part.box;
   if(x<a.x||x>b.x||z<a.z||z>b.z||base<a.y-error||base>b.y+error)continue;
   const mesh=part.mesh,g=mesh.geometry;
   let cells=cache.get(g);
   if(!cells){
    if(budget<=0)continue;
    budget-=part.count;
    cells=indexMesh(mesh);cache.set(g,cells)
   }
   const list=cells.get(key);
   if(!list)continue;
   for(const f of list){
    const X=x-f.ax,Z=z-f.az,u=X*f.u+Z*f.v,v=X*f.w+Z*f.q;
    if(u<0||v<0||u+v>1)continue;
    const y=f.ay+X*f.dx+Z*f.dz,d=abs(y-base);
    if(d<error){value=y;error=d}
   }
  }
  return value
 }
 return {prepare,height}
}

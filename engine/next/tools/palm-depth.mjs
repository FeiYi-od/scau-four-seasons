// SPDX-License-Identifier: MIT
// Four oblique inside tests per skinned point. Only classify a point when
// all directions agree. Each connected render batch is tested separately.
// This is a conservative regression signal for closed accessories. It is
// not a signed distance field for open, intersecting or nonmanifold shells.
import {Ray,Vector3,Triangle,Box3} from 'three'
export function inspect(hands,objects){
 const mesh=[]
 function tree(cells){
  const bounds=new Box3()
  for(const t of cells)bounds.union(t.b)
  if(cells.length<=8)return {bounds,cells}
  const dims=bounds.getSize(new Vector3()),k=dims.x>=dims.y&&dims.x>=dims.z?'x':dims.y>=dims.z?'y':'z'
  cells.sort((a,b)=>a.offset[k]-b.offset[k])
  const mid=Math.floor(cells.length/2)
  return {bounds,children:[tree(cells.slice(0,mid)),tree(cells.slice(mid))]}
 }
 const point=new Vector3(),near=new Vector3()
 const directions=[[1,.34585,-.31533],[-.5323,.86923,.557],[-.17,-1,.66687],[.27,.33,-1]].map(v=>new Vector3(...v).normalize())
 const ray=new Ray()
 const closest=(p,node,d=1)=>{
   if(node.bounds.distanceToPoint(p)>d)return d
   if(node.cells)for(const t of node.cells){
     if(t.b.distanceToPoint(p)<d)d=Math.min(d,t.t.closestPointToPoint(p,near).distanceTo(p))
   }else for(const ch of node.children)d=closest(p,ch,d)
   return d
 }
 function inside(p,node,dir){
   ray.set(p,dir)
   const values=[]
   function trace(n){
     if(!ray.intersectsBox(n.bounds))return
     if(n.cells){
       for(const {t:{a,b,c}} of n.cells)if(ray.intersectTriangle(a,b,c,false,point)){
         const v=point.distanceTo(p)
         if(values.every(x=>Math.abs(x-v)>.00001))values.push(v)
       }
     }else for(const ch of n.children)trace(ch)
   }
   trace(node)
   return values.length%2===1
 }
 for(const {vertices,indices} of objects){
   const tris=[]
   const v=i=>new Vector3().fromArray(vertices,(indices?indices[i]:i)*3)
   for(let i=0;i<(indices?.length??vertices.length/3);i+=3){
     const t=new Triangle(v(i),v(i+1),v(i+2))
     if(t.getArea()<1e-11)continue
     const b=new Box3().setFromPoints([t.a,t.b,t.c])
     tris.push({t,b,offset:b.getCenter(new Vector3())})
   }
   if(tris.length)mesh.push(tree(tris))
 }
 return hands.map(h=>{
   const depths=[]
   for(let i=0;i<h.length;i+=3){
     const p=new Vector3().fromArray(h,i)
     let max=0
     for(const node of mesh){
       if(!node.bounds.containsPoint(p))continue
       if(directions.every(d=>inside(p,node,d)))max=Math.max(max,closest(p,node))
     }
     if(max>0)depths.push(max*1000)
   }
   depths.sort((a,b)=>b-a)
   return {maxMM:+(depths[0]??0).toFixed(2),mmAt10:+(depths[9]??0).toFixed(2),under:depths.length,over5:depths.filter(q=>q>5).length,over10:depths.filter(q=>q>10).length}
 })
}

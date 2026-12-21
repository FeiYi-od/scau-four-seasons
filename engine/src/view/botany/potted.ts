// SPDX-License-Identifier: MIT
// The author placed a group of narrow, tilted rectangular leaves in a
// planter. Use each solid's two end caps as a vein. Keep every other
// triangle, index order and the light, paint and signage channels intact.
import * as T from 'three'
import {refineSurface} from '../modelSource'
import {glazedRims,type Vessel} from './potLip'
import {random} from '../grounds/shape'

export function potLeaves(mesh:T.Mesh,first:number,count:number,compact:boolean,vessels?:Vessel){
  const g=mesh.geometry as T.BufferGeometry,f=g.index,p=g.attributes.position
  const attrs=Object.entries(g.attributes)
  if(!f||!p||!g.attributes.normal||!g.attributes.color||!Number.isSafeInteger(first)||first<0||!Number.isSafeInteger(count)||count%12||count<12||count>1200||
    first+count>f.count/3||mesh instanceof T.InstancedMesh||g.groups.length||attrs.some(([,a])=>
      !(a instanceof T.BufferAttribute)||a.count!==p.count))return 0
  const roots:{from:T.Vector3;to:T.Vector3}[]=[]
  for(let face=first;face<first+count;face+=12){
    const points:T.Vector3[]=[]
    for(let k=face*3;k<face*3+36;k++){
      const v=new T.Vector3().fromBufferAttribute(p,f.getX(k))
      if(points.every(q=>q.distanceToSquared(v)>1e-10))points.push(v)
    }
    if(points.length!==8)return 0
    points.sort((a,b)=>a.y-b.y)
    if(points[4].y-points[3].y<.10||points[7].y-points[0].y>.95)return 0
    const mean=(a:T.Vector3[])=>a.reduce((v,q)=>v.add(q),new T.Vector3()).multiplyScalar(.25)
    const from=mean(points.slice(0,4)),to=mean(points.slice(4))
    if(points.some((q,i)=>q.distanceTo(i<4?from:to)>.13))return 0
    roots.push({from,to})
  }
  const rng=random(673971),steps=compact?5:9,layers=compact?2:3
  const rims=vessels&&glazedRims(g,vessels)
  const n=roots.length*layers*2*(steps+1)*3+(rims?.vertices.length??0)
  const detail=new T.BufferGeometry()
  for(const [key,a] of attrs){
    if(!(a instanceof T.BufferAttribute))throw Error('Unexpected planter attribute')
    const array=new (a.array.constructor as T.TypedArrayConstructor)((p.count+n)*a.itemSize)
    array.set(a.array)
    detail.setAttribute(key,new T.BufferAttribute(array,a.itemSize,a.normalized))
  }
  const pos=detail.attributes.position,norm=detail.attributes.normal,col=detail.attributes.color
  const result:number[]=[],parents:number[]=[]
  const vec=new T.Vector3(),span=vec.clone(),across=vec.clone(),lift=vec.clone(),slope=vec.clone(),base=vec.clone(),center=vec.clone(),q=vec.clone()
  const add=(a:number,b:number,c:number,source:number)=>{result.push(a,b,c);parents.push(source)}
  let v=p.count
  for(const [i,{from,to}] of roots.entries()){
    const face=first+i*12
    for(let layer=0;layer<layers;layer++){
      span.subVectors(to,from)
      const yaw=layer?(layer===1?1:-1)*(.19+.40*rng()):0
      span.applyAxisAngle(T.Object3D.DEFAULT_UP,yaw)
      if(layer){span.x*=1.34;span.z*=1.34;span.y*=layer===1?.76:.52}
      across.set(-span.z,0,span.x).normalize()
      if(across.lengthSq()<.99)across.set(1,0,0)
      const radius=.028+rng()*.019,arch=.055+layer*.025+.036*rng()
      const turn=(rng()-.5)*1.28
      const shade=new T.Color().setHSL(.225+rng()*.087,.42+rng()*.25,.275+rng()*.132,T.SRGBColorSpace)
      const start=v
      for(const side of [1,-1]){
        for(let j=0;j<=steps;j++){
          const t=j/steps,curve=t*(1-t)*4
          center.copy(from).addScaledVector(span,t)
          center.y+=arch*curve*(.68+t*.51)
          slope.copy(span);slope.y+=arch*((4-8*t)*(.68+t*.51)+.51*curve)
          slope.normalize()
          vec.copy(across).applyAxisAngle(slope,turn*(t-.3))
          lift.crossVectors(vec,slope).normalize()
          const w=radius*(.026+.95*Math.pow(curve,.82)+.1*(1-t))
          for(const k of [-1,0,1]){
            q.copy(center).addScaledVector(vec,k*w).addScaledVector(lift,(1-k*k)*w*.36)
            base.copy(lift).addScaledVector(vec,k*.29).normalize().multiplyScalar(side)
            const gain=(.34+.79*t+.18*curve)*(k===0?1.26:1)*(side===1?1:.81)
            pos.setXYZ(v,q.x,q.y,q.z);norm.setXYZ(v,base.x,base.y,base.z)
            col.setXYZ(v,shade.r*gain,shade.g*gain,shade.b*gain)
            if(j>0&&k>-1){
              const source=face+(side===1?0:4)+(k===1?2:0)
              if(side===1){add(v-4,v-3,v,source);add(v-4,v,v-1,source+1)}
              else{add(v-4,v,v-3,source);add(v-4,v-1,v,source+1)}
            }
            v++
          }
        }
      }
      if(v-start!==(steps+1)*6)throw Error('Invalid blade length')
    }
  }
  if(rims){
    const start=v
    for(const {p,n,color} of rims.vertices){
      pos.setXYZ(v,p.x,p.y,p.z)
      norm.setXYZ(v,n.x,n.y,n.z)
      col.setXYZ(v,color.r,color.g,color.b)
      v++
    }
    for(const id of rims.faces)result.push(start+id)
    for(const face of rims.parents)parents.push(face)
  }
  const end=3*(first+count)
  const index=new Uint32Array(f.count-3*count+result.length)
  index.set(f.array.subarray(0,first*3))
  index.set(result,first*3)
  index.set(f.array.subarray(end),first*3+result.length)
  const refs=new Uint32Array(index.length/3)
  for(let k=0;k<first;k++)refs[k]=k
  refs.set(parents,first)
  for(let k=first+parents.length;k<refs.length;k++)refs[k]=k+count-parents.length
  detail.setIndex(new T.BufferAttribute(index,1))
  refineSurface(mesh,detail,refs)
  return roots.length*layers
}

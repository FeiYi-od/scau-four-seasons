// SPDX-License-Identifier: MIT
// Fit to the top polygons of upright glazed pots. Several pots can be
// interleaved in a joined Blender draw, even in the same source range.
import * as T from 'three'

export type Vessel={first:number;faces:number}
type Point={p:T.Vector3;n:T.Vector3;color:T.Color}
type Rim={vertices:Point[];faces:number[];parents:number[]}
export function glazedRims(g:T.BufferGeometry,{first,faces}:Vessel):Rim|undefined{
  const f=g.index,p=g.getAttribute('position')
  if(!p||!f||!Number.isSafeInteger(first)||!Number.isSafeInteger(faces)||first<0||faces<12||faces>900||
    (first+faces)*3>f.count)return
  const knots:T.Vector3[]=[],groups:{parent:number;corners:Set<number>}[]=[]
  const vertex=(i:number)=>new T.Vector3().fromBufferAttribute(p,f.getX(i))
  for(let i=first;i<first+faces;i++){
    const a=vertex(i*3),b=vertex(i*3+1),c=vertex(i*3+2)
    if(T.Triangle.getNormal(a,b,c,new T.Vector3()).y<.99999)continue
    const corners=[a,b,c].map(point=>{
      const id=knots.findIndex(q=>q.distanceToSquared(point)<1e-8)
      return id<0?knots.push(point)-1:id
    })
    for(let j=groups.length-1;j>=0;j--)if(corners.some(k=>groups[j].corners.has(k))){
      corners.push(...groups[j].corners);groups.splice(j,1)
    }
    groups.push({parent:i,corners:new Set(corners)})
  }
  if(!groups.length)return
  const out:Rim={vertices:[],faces:[],parents:[]}
  for(const {parent,corners} of groups){
    const rim=[...corners].map(i=>knots[i]),n=rim.length
    if(n<8||n>64)return
    const center=rim.reduce((v,q)=>v.add(q),new T.Vector3()).divideScalar(n)
    rim.forEach(q=>q.sub(center));rim.sort((a,b)=>Math.atan2(a.z,a.x)-Math.atan2(b.z,b.x))
    const size=rim.map(q=>q.length())
    if(Math.max(...size)>.58||Math.min(...size)<.078||rim.some(q=>Math.abs(q.y)>.0005))return
    // Follow the actual polygon, including its local yaw and ellipticity.
    const section=[
      [1.012,-.035,0xb3afa4],[1.035,-.029,0xd2a15d],[1.04,-.022,0xf1cc82],
      [1.045,-.021,0xe2dcd0],[1.045,.017,0xf6ecd8],[1.025,.022,0xfff7e4],
      [.89,.022,0xe2dbca],[.87,.018,0xb2ab9f],[.865,.004,0x756652],
      [.86,.004,0x3a2c21],[.71,.007,0x60422c],[.44,.008,0x4c3020],[.001,.009,0x271b13]
    ]
    for(let j=1;j<section.length;j++){
      const [a,h,tint]=section[j-1],[b,k]=section[j]
      const base=out.vertices.length
      for(let i=0;i<n;i++){
        const q=rim[i],t=rim[(i+1)%n],r=rim[(i+n-1)%n]
        const normal=q.clone().multiplyScalar(b-a).setY(k-h).cross(t.clone().sub(r)).normalize()
        const color=new T.Color(tint)
        if(j>9)color.multiplyScalar(.82+.39*(i*7%11)/10)
        for(const [u,v]of [[a,h],[b,k]])
          out.vertices.push({p:q.clone().multiplyScalar(u).setY(v).add(center),n:normal,color})
        const cur=base+i*2,next=base+((i+1)%n)*2
        out.faces.push(cur,cur+1,next,next,cur+1,next+1)
        out.parents.push(parent,parent)
      }
    }
  }
  return out
}

// SPDX-License-Identifier: MIT
import type {SurfaceData,ContactPage} from './surface'
import type {Point as P} from './xiyuanWest'
import {hallContact} from './huashanTwelve'

// Plane through the rear of the 12 service bay. Only the protruding end
// is pulled back; the risers, main landing, and the west wall stay fixed.
export const turn=(x:number,z:number)=>z+366.595-.535*(x+1084.216)
export const taper=.572
export const insideReturn=(x:number,z:number)=>x> -1084.36&&x< -1077&&z> -366.76&&z< -363.19
export function serviceZ(x:number,z:number){
  if(!insideReturn(x,z))return z
  return z-taper*Math.max(0,turn(x,z))
}

// A triangle with one vertex on the other side of the change in bearing
// is split there. Retain winding on both faces of the return. The first
// triangle stays at its source ordinal; append only the remaining pieces.
export function turnFace<A>(a:A,b:A,c:A,side:(p:A)=>number,mix:(p:A,q:A,t:number)=>A,add:(a:A,b:A,c:A)=>void){
  const u=side(a),v=side(b),w=side(c)
  if(Math.min(u,v,w)>=0||Math.max(u,v,w)<=0)return false
  if((u>0)===(v>0)){const f=a;a=c;c=b;b=f}
  else if((u>0)===(w>0)){const f=a;a=b;b=c;c=f}
  const m=side(a),n=side(b),k=side(c)
  const p=n===0?b:mix(a,b,m/(m-n))
  const q=k===0?c:mix(a,c,m/(m-k))
  add(a,p,q)
  if(n!==0)add(p,b,c)
  if(k!==0)add(p,c,q)
  return true
}

export function serviceWalls(s:SurfaceData,edges:Map<ContactPage,Float32Array>,place:(kind:string,points:number[])=>void){
  const filler:number[]=[]
  const keys=['surface.hs17-wall.-34.-12','surface.hsreal-1113-gallery-wall.-34.-12','surface.hsreal-east-rail.-34.-12']
  for(const page of s.pages.get(s.cell(-1082,-364))??[]){
    if(!keys.includes(page.key))continue
    const p=s.triangles(page).slice()
    hallContact(page.key,p)
    const side=(q:P)=>turn(q[0],q[2])
    const mix=(u:P,v:P,t:number):P=>[u[0]+t*(v[0]-u[0]),u[1]+t*(v[1]-u[1]),u[2]+t*(v[2]-u[2])]
    const point=(i:number):P=>[p[i],p[i+1],p[i+2]]
    for(let j=0;j<p.length;j+=9){
      const a=point(j),b=point(j+3),c=point(j+6)
      if(![a,b,c].some(v=>insideReturn(v[0],v[2])&&side(v)>0))continue
      let first=true
      const put=(u:P,v:P,w:P)=>{
        let i=j
        for(const [x,y,z]of [u,v,w]){
          if(first){p[i++]=x;p[i++]=y;p[i++]=serviceZ(x,z)}
          else filler.push(x,y,serviceZ(x,z))
        }
        first=false
      }
      if(!turnFace(a,b,c,side,mix,put))put(a,b,c)
    }
    edges.set(page,p)
  }
  if(filler.length)place('huashan-12-return',filler)
}

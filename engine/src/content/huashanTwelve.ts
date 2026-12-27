// SPDX-License-Identifier: MIT
// The west return of Hall 12. Distances use the placed world mesh, so the
// scale of the two dormitories is never applied a second time.
import {shoreSection} from './huashanLake'
import type {SurfaceData} from './surface'
import type {Point as P} from './xiyuanWest'

export const quaySocket=(x:number,z:number)=>shoreSection(x,z).y+.155
export const quayPole=[-1108.265,-374.78] as const

// Only the westernmost 3.23 m of the foundation protruded past the
// service pier. Cut back its south end without moving walls of rooms.
export const cutBack12=2.536
export function hallContact(key:string,p:Float32Array){
  const wall=key==='surface.hs17-wall.-34.-12'&&p.length===7227
  const floor=key==='surface.hsreal-1113-gallery-floor.-34.-12'&&p.length===414
  if(!wall&&!floor)return
  for(let i=wall?712*9:2*9;i<(wall?728*9:4*9);i+=3){
    const x=p[i],z=p[i+2]
    if(x< -1087.36||x> -1083.97||z< -363.987||z> -363.82)continue
    p[i]-=.003*cutBack12
    p[i+2]-=cutBack12
  }
}

// The two signed hslane masts and their separate contact rows. The near
// arm points back over the carriageway. Keep both bases on their own tile.
export const posts=[
  {x:-1100.64,z:-366.97,y:-2.86,u:-1091.14,v:-357.053,s:-1},
  {x:-1078.03,z:-345.38,y:-2.94,u:-1068.067,v:-336.976,s:1}
] as const
// The far lamp is beyond the end of the shore section. Its socket rests
// on the dry upper bank, following the same ground triangles as the road.
export function poleLevel(surface:SurfaceData,p:typeof posts[number]){
  return p.s===1?surface.height(p.u,p.v)+.15:quaySocket(p.u,p.v)
}

export function hallLamp(surface:SurfaceData,x:number,y:number,z:number,contact=false){
  if(x< -1102.3||x> -1076.5||z< -367.4||z> -345)return
  for(const post of posts){
    const {x:a,y:b,z:c,u,v,s}=post
    if(Math.abs(x-a)>1.68||Math.abs(z-c)>1.66)continue
    // A narrow concrete foot below the tubular shaft, then the original
    // crossarm and luminaire at full length. The base is 24 cm across.
    const h=poleLevel(surface,post),r=y-b
    const f=contact?.72:r<.46&&Math.hypot(x-a,z-c)>.22?.402:r<5.2?.718:1
    const shaft=s===1?1.235:1.047
    const heel=Math.min(surface.height(u,v)-.14,h-.29)
    const dy=r<.14?heel:r<=.46?h+.04+(r-.40)*.15:h+.055+(r-.34)*shaft
    return [u+(x-a)*s*f,dy,v+(z-c)*s*f,s] as const
  }
}

export function quayPostContact(place:(key:string,points:number[])=>void){
  const [x,z]=quayPole,h=quaySocket(x,z),a:number[]=[]
  const p=(i:number,y:number):P=>[x+.092*Math.cos(i*Math.PI/4),h+y,z+.092*Math.sin(i*Math.PI/4)]
  for(let i=0;i<8;i++){
    a.push(...p(i,-.21),...p(i+1,-.21),...p(i,5.88),
           ...p(i,5.88),...p(i+1,-.21),...p(i+1,5.88))
  }
  place('huashan-quay-post',a)
}

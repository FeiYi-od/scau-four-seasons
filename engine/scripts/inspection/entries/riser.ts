// SPDX-License-Identifier: MIT
import type {GeometryPlacements} from '../../../src/adapters/mapGeometryPlacement'
import type {Vec} from '../../../src/content/schema'
import type {ContactPage} from '../../../src/content/surface'
import {RADIUS} from '../../../src/kernel/protocol'
import type {Flight} from './flights'

type Cap=Flight['treads'][number]
// Physics.walk uses Rapier's 12 mm character-controller offset. This is
// a geometric prediction only. It never sets or relaxes a walk outcome.
const offset=.012,reach=RADIUS+offset

/** Only attach an explanation if the next measured stone has a matching
 * live vertical face. An arbitrary nearby wall, the end of a flight and
 * a support triangle directly below the feet do not establish this. */
export function riserProbe(placements:GeometryPlacements){
  const s=placements.surface,cache=new Map<ContactPage,Float32Array>()
  return ([x,y,z]:Vec,next:Cap)=>{
    const [cx,cy,cz]=next.p,[ux,uz]=next.axis
    const along=(x-cx)*uz-(z-cz)*ux
    if(cy<y-offset||cy>=y+RADIUS||Math.abs(along)<next.depth/2)return
    const leading=Math.sign(along)*next.depth/2
    const walls=new Set<ContactPage>()
    for(const a of [x-reach,x+reach])for(const b of [z-reach,z+reach])
      for(const page of s.pages.get(s.cell(a,b))??[])
        if(!page.support&&page.kind.startsWith('wall-'))walls.add(page)
    for(const page of cache.keys())if(!walls.has(page))cache.delete(page)

    let best:{id:string;activeFace:number;point:Vec;axisDistance:number;expectedY:number;error:number}|undefined
    for(const page of walls){
      let m=cache.get(page)
      if(!m){m=s.triangles(page);cache.set(page,m)}
      for(let i=0;i<m.length;i+=9){
        const h=Math.max(m[i+1],m[i+4],m[i+7])
        if(Math.abs(h-cy)>.012)continue
        // A horizontal top edge and a lower, coplanar third vertex.
        const k=m[i+1]<h?0:m[i+4]<h?1:2
        const a=i+(k+1)%3*3,b=i+(k+2)%3*3,c=i+k*3
        if(m[a+1]!==h||m[b+1]!==h||m[c+1]>=h)continue
        const dx=m[b]-m[a],dz=m[b+2]-m[a+2],length=Math.hypot(dx,dz)
        if(length<.01||Math.abs(dx*uz-dz*ux)>.015*length||
           Math.abs(dx*(m[c+2]-m[a+2])-dz*(m[c]-m[a]))>.001*length)continue
        const t=((x-m[a])*dx+(z-m[a+2])*dz)/(length*length)
        if(t<=0||t>=1)continue
        const px=m[a]+dx*t,pz=m[a+2]+dz*t
        // Match the actual board boundary in plan, including its width.
        if(Math.abs((px-cx)*ux+(pz-cz)*uz)>next.width/2+.012||
           Math.abs((px-cx)*uz-(pz-cz)*ux-leading)>.012)continue
        const r2=(px-x)**2+(pz-z)**2
        if(r2>=reach**2)continue
        const expectedY=h+Math.sqrt(reach**2-r2)-RADIUS,error=y-expectedY
        if(Math.abs(error)>.005||best&&Math.abs(error)>=Math.abs(best.error))continue
        best={id:page.key,activeFace:i/9,point:[px,h,pz],expectedY,error,
          axisDistance:Math.sqrt(r2+(y+RADIUS-h)**2)}
      }
    }
    if(!best)return
    const face=placements.contact({id:best.id,activeFace:best.activeFace})
    return {...best,sourceFace:face.sourceFace,asset:face.source?.path,radius:RADIUS,offset}
  }
}

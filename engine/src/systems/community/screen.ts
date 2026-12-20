// SPDX-License-Identifier: MIT
import {heightRatio} from './stature'
import type {Entity,Vec} from '../../content/schema'
import {forward,look,plane,right,vadd} from '../../kernel/math'
import type {World} from '../../kernel/world'
import {crouchDepth} from '../stance'
import {atHeight} from './motion'

// A rectangular padded screen is a fast conservative proof only if the
// whole ray crosses its inner face. Exclude trim and tilted props. Other
// facades still go through the physics engine.
function crosses(eye:Vec,to:Vec,panel:Entity){
  const body=panel.body
  if(!body||body.shape!=='box'||body.mode!=='fixed'||body.rotation||panel.yaw)return false
  const u=(panel.p[0]-eye[0])/(to[0]-eye[0])
  if(!(u>0&&u<1))return false
  const y=eye[1]+(to[1]-eye[1])*u-panel.p[1],z=eye[2]+(to[2]-eye[2])*u-panel.p[2]
  return y<body.size[1]*.5-.07&&y>-.5*body.size[1]+.025&&Math.abs(z)<body.size[2]*.5-.06
}
/** Test both stances and a clipped boom up to portrait max zoom. People,
 * parked bikes and loose items are never sufficient to hide a spawn. */
function cameras(w:World){
  const a=w.actor,p=w.physics,eyes=[w.eye,atHeight(a.p,1.67),atHeight(a.p,1.02)]
  const pivot=atHeight(a.p,1.42-.55*crouchDepth(a)),side=right(a.yaw),arm=forward(a.yaw,a.pitch-.205)
  const end=vadd(vadd(pivot,side,.24),arm,-9.5)
  const wall=p.cast(pivot,end,.185,[],true),panel=p.stream?.data.cover?.cast(pivot,end)
  const reach=Math.max(0,Math.min(wall?wall.distance-.055:9.5,panel?panel.distance-.21:9.5))
  for(const d of [1.86,3,4.25,5.25,6,7.5,9.5]){
    eyes.push(vadd(vadd(pivot,side,.24),arm,-Math.min(d,reach)))
    if(d>=reach)break
  }
  return eyes
}
export function screened(w:World,at:Vec,yaw:number,panel?:Entity,height?:number){
  if(plane(w.actor.p,at)<4)return false
  const k=heightRatio(height),top=Math.max(1.91,(height??0)+.05)
  const muzzle=vadd(atHeight(at,1.41*k),forward(yaw),1)
  for(const eye of cameras(w)){
    const lateral=right(look(eye,at))
    const blocked=(to:Vec)=>{
      if(panel&&crosses(eye,to,panel))return true
      // A grazing ray can meet a tree and several ground tiles before
      // the building. Only the architectural hit can screen a runner.
      const ignored:string[]=[]
      while(ignored.length<12){
        const id=w.physics.cast(eye,to,.004,ignored,true)?.id
        if(!id||ignored.includes(id))return false
        if(!id.startsWith('surface.ground.')&&!id.startsWith('surface.trunk.'))return true
        ignored.push(id)
      }
      return false
    }
    if(!blocked(muzzle))return false
    for(const y of [1.19*k,top,.055]){
      const centre=atHeight(at,y)
      if(!blocked(centre)||!blocked(vadd(centre,lateral,.5))||!blocked(vadd(centre,lateral,-.5)))return false
    }
  }
  return true
}

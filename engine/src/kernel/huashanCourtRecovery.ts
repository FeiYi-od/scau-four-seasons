// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from './world'

type Floor={id:string,y:number}
const west='surface.hsreal-1113-west-floor.'
const room='surface.huashan-13-slab.'

// The collision shell is absent from levels(). Check the physical
// support, including in gaps where the only archived level is a roof.
export function huashanCourtFooting(hit:Floor|undefined){
  return hit?.id.startsWith('surface.hsreal-1113-west-footing.')&&Math.abs(hit.y+2.2)<.005
}

// Only a settled foot on this shell, or the old west landing now
// enclosed by No. 13, can use the court arrival as an escape.
export function huashanCourtFoot(w:World,held:string[]){
  const p=w.physics,s=p.stream?.data,foot=w.actor.p,[x,y,z]=foot
  if(!s||x< -1107||x> -1041||z< -403||z> -366||
     Math.abs(y+2.2)>.04&&Math.abs(y-.6)>.04)return
  const ignore=['player',...held],hit=p.support(foot,.05,.07,ignore)
  if(!hit||Math.abs(hit.y-y)>.04)return
  const levels=s.levels(x,z)
  const inside=levels.some(q=>q.id.startsWith(room)&&Math.abs(q.y-.93)<.005)
  if(!huashanCourtFooting(hit)&&!(inside&&hit.id.startsWith(west)&&Math.abs(hit.y-.6)<.005))return
  // Keep XZ only above the first open-air landing. A closed room or
  // a blocked landing should use the outdoor arrival instead.
  const floor=!inside&&levels.find(q=>q.y>=-2.22)
  if(floor&&floor.y>=.59&&floor.y<=1.08&&
     (floor.id.startsWith(west)||floor.id.startsWith('surface.hs17-floor.'))){
    const top:Vec=[x,floor.y+.015,z]
    const live=p.support(top,.05,.07,ignore)
    if(live?.id===floor.id&&Math.abs(live.y-floor.y)<.006&&
       !p.waterAt(top)&&!p.standBlocker(top,ignore))return top
  }
  const yard=w.defs.get('campus.hs.yard')
  if(!yard?.anchor?.travel)return
  const at=w.landing(yard).p
  p.ensure(at)
  const live=p.support(at,.05,.07,ignore)
  if(live?.id.startsWith(west)&&Math.abs(live.y+.015-at[1])<.01&&
     !p.waterAt(at)&&!p.standBlocker(at,ignore))return at
}

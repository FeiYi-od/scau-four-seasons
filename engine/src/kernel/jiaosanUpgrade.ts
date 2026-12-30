// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {World} from './world'
import {delta,plane,vadd} from './math'
import {RADIUS} from './protocol'

const bed='surface.ground.-22.-4'
const footway='surface.hs2-third-walk1-deck-0.-22.-4'
const lane='surface.hs2-boulevard-deck-2-5.-22.-5'
const approach=(id:string)=>id===bed||id===footway||id===lane

// The published north approach was a single, almost level patch of
// survey ground. The new path drops to the boulevard by up to 2.2 m.
// Verify the old sole first, then sweep the new sole in the same column.
export function jiaosanFoot(w:World,from:Vec,held:string[]):Vec|undefined{
  const p=w.physics,s=p.stream?.data,entry=w.defs.get('campus.js.north')
  if(!s?.west?.court||!entry||plane(from,entry.p)>4.5)return
  const [x,y,z]=from,old=s.west.survey.levels(x,z)
  if(old.length!==1||old[0].id!==bed||Math.abs(y-old[0].y-.013)>.012)return
  const grade=s.height(x,z),levels=s.levels(x,z)
  if(y-grade<.29||y-grade>2.3||!levels.length||
     levels.some(f=>!approach(f.id)||Math.abs(f.y-grade)>.16))return
  const ignore=['player',...held],top=y+RADIUS+.02
  p.ensure(from)
  // Across the seam the uphill rim touches soil before the centre ray
  // meets the paving. Both must be on this specific approach.
  const hit=p.cast([x,top,z],[x,grade,z],RADIUS,ignore,true,undefined,true)
  if(!hit||!approach(hit.id))return
  const at:Vec=[x,top-hit.distance-RADIUS+.013,z]
  const floor=p.support(at,.06,RADIUS,ignore)
  if(!floor||!approach(floor.id)||Math.abs(at[1]-floor.y)>RADIUS||
     p.waterAt(at)||p.standBlocker(at,ignore))return
  for(const id of held){
    const body=p.object(id)
    if(p.blocked(vadd(p.p(id),delta(at,from)),body.collider(0).shape,ignore,p.q(id)))return
  }
  return at
}

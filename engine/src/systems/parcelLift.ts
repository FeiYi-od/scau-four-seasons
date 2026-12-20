// SPDX-License-Identifier: MIT
import type {Entity,Vec} from '../content/schema'
import type {World} from '../kernel/world'
import {EYE,RADIUS} from '../kernel/protocol'
import {vadd} from '../kernel/math'

/** Keep a compact parcel clear of the worktop while the player is
 * looking down. Sweep the actual oriented footprint: the last corner
 * can still be over the counter after the centre has passed its edge.
 * Only the spring endpoint moves. A shelf above still blocks the lift. */
export function parcelLift(w:World,e:Entity,carry:Vec):Vec{
  const p=w.physics,a=w.actor,size=p.looseBounds(e.id).parcel
  if(!size||Math.max(...size)>RADIUS||a.charge||a.water?.swimming)return carry
  const point=p.p(e.id),gap=Math.min(size[0],size[2])*.5
  if(carry[1]>point[1]+gap+.01)return carry
  const from=vadd(point,[0,.025,0]),to=vadd(point,[0,-gap-.04,0])
  const hit=p.castFixedShape(from,to,p.object(e.id).collider(0).shape,p.q(e.id))
  if(!hit)return carry
  const surface=w.defs.get(hit.id),b=surface?.body
  if(!surface||b?.mode!=='fixed'||b.shape!=='box'||b.rotation?.[0]||b.rotation?.[2])return carry
  const top=surface.p[1]+b.size[1]*.5,seated=top+p.extent(e)[1],raised=seated+gap
  if(Math.abs(from[1]-hit.distance-seated)>.007)return carry
  if(top-a.p[1]<RADIUS||raised-a.p[1]>EYE-RADIUS||raised<=carry[1])return carry
  return [carry[0],raised,carry[2]]
}

// SPDX-License-Identifier: MIT
// The fitted solver has its own spring contacts at 120 Hz. Feed those
// contacts into the same work and balance model as the 90 Hz campus fleet.
// Neither the driver nor the road needs a second collider or a speed zone.
import type {Entity,Vec} from '../../src/content/schema'
import {nearHump,humpBase,type SpeedHump} from '../../src/content/speedHumps'
import {humpResponse,humpSpeed,riderImpulse,riderRise,tyreLift} from '../../src/systems/humpWork'
import {rebalance,steeringShare,type Weave} from '../../src/systems/riderBalance'
import {clamp} from './ground'
import type {Motor} from './drive'

type Track=Parameters<typeof humpSpeed>[1]
const track=():Track=>({heights:[0,0,0,0],loose:0})

export function roadCoupling(e:Entity,humps:readonly SpeedHump[],wetness:()=>number){
 const spec=e.ride!
 const single=!spec.cabin&&!spec.cart
 let active:SpeedHump|undefined,drive=0,previous=track(),current=track()
 let shock=0,lean=0
 function profile(c:Motor,out:Track){
   out.loose=15
   out.heights.fill(0)
   const sn=Math.sin(c.yaw),cs=Math.cos(c.yaw)
   for(const p of c.axles.patches){
     p.rise=0
     if(!p.contact)continue
     const front=p.z>0
     const pair=single||front&&!!spec.cabin?.trike
     const index=(front?0:2)+(pair||p.x>0?0:1)
     const q:Vec=[c.x+cs*p.x+sn*p.z,p.bottom,c.z+cs*p.z-sn*p.x]
     const h=nearHump(humps,q[0],q[2],p.radius)
     if(h){
       const height=tyreLift(h,q,c.yaw+p.angle,p.radius)
       // An underpass or a roof may occupy the very same map coordinates.
       if(Math.abs(q[1]-humpBase(h,q[0],q[2])-height)>.048)continue
       p.rise=height
     }
     out.loose&=~((pair?3:1)<<index)
     out.heights[index]=p.rise
     if(pair)out.heights[index+1]=p.rise
   }
 }
 function exchange(c:Motor,dt:number,occupied:boolean){
   const h=active!
   profile(c,current)
   if(single&&occupied){
     let grade=0
     if(h.ground){
       const dx=Math.sin(c.yaw)*spec.wheelbase/2,dz=Math.cos(c.yaw)*spec.wheelbase/2
       grade=(h.ground(c.x+dx,c.z+dz)-h.ground(c.x-dx,c.z-dz))/spec.wheelbase
     }
     shock+=riderImpulse(e,riderRise(previous,current),c.speed,grade,wetness())
   }
   // Only the positive tractive work just received can be withheld.
   const gain=drive*c.speed>0?Math.max(0,Math.abs(c.speed)-Math.abs(drive)):0
   c.speed=humpSpeed(spec,previous,current,c.speed,dt,{
     response:humpResponse(e,h,0,occupied),height:h.height,drive:gain})
   const old=previous;previous=current;current=old
 }
 return {
   start(c:Motor){
     const was=active
     active=nearHump(humps,c.x,c.z,c.dims.length*.6+.6)
     if(!active&&was)for(const p of c.axles.patches)p.rise=0
     shock=0
     return active!==undefined
   },
   sample(c:Motor,phase:number,dt:number,occupied:boolean){
     if(phase===0)profile(c,previous)
     else exchange(c,dt,occupied)
     drive=c.speed
   },
   balance(c:Motor,occupied:boolean,left:number,gas:number,brake:boolean,dt:number){
     if(!single||!shock&&!c.weave)return
     const air=active?(previous.loose&1)+((previous.loose>>1)&2):c.grounded?0:3
     const next=occupied?rebalance(c.weave,shock,{
       speed:c.speed,steer:c.steer,roll:-c.roll,side:c.side,axles:{air}
     },{forward:gas,right:-left,brake},dt):undefined
     // Let the spring solver continue to own the cornering bank. Add
     // only the change in rider roll, never the full angle on every tick.
     const angle=next?.angle??0
     c.roll=clamp(c.roll+lean-angle,-.51,.51)
     lean=angle
     c.weave=next
   }
 }
}
export const rackShare=(w?:Weave)=>w?steeringShare(w):1

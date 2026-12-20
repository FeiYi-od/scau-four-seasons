// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import {clamp} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import type {Splash} from './fluid'

/** A short, non-authoritative contact trail. Sample in simulation time so
 * headless replay, missed draws and 120 Hz rendering agree. A save captures
 * bodies and contacts, not foam. Loading it clears the old timeline. */
export type Crest={
  tick:number;source:string;water:string;at:Vec;heading:[number,number]
  power:number;impulse:boolean;radius:number
}
export const wakeLifetime=2.55
const stride=10
export class Wakes{
  private trail:Crest[]=[]
  get samples():readonly Crest[]{return this.trail}
  clear(){this.trail.length=0}
  record(tick:number,before:Map<string,Splash>,after:Map<string,Splash>){
    const trail=this.trail
    while(trail.length&&tick-trail[0].tick>HZ*wakeLifetime)trail.shift()
    if(!after.size&&!before.size)return
    const add=(id:string,q:Splash,prev:Splash|undefined,impulse:boolean)=>{
      const speed=q.speed,person=id==='player'
      if(!Number.isFinite(speed)||speed<.09&&(!person||q.immersion<.8))return
      // Deep, wholly submerged objects don't draw tracks on the surface.
      if(!impulse&&q.immersion>(person?1.85:1.12))return
      const dx=prev?q.at[0]-prev.at[0]:0,dz=prev?q.at[2]-prev.at[2]:0
      const len=Math.hypot(dx,dz)
      const heading:[number,number]=len>.0001?[dx/len,dz/len]:[0,0]
      const impact=Math.abs(q.vertical)
      const power=impulse?clamp(.39+impact*.17+speed*.092,.32,1.75):
        clamp((person?.24:.09)+speed*.125+impact*.15,.12,1.1)
      trail.push({tick,source:id,water:q.id,at:q.at,heading,power,impulse,radius:person?.29:.145})
      if(trail.length>96)trail.shift()
    }
    for(const [id,q] of after){
      const prev=before.get(id)
      if(!prev||prev.id!==q.id)add(id,q,undefined,true)
      else if(tick%stride===0&&(q.speed>.12||id==='player'&&tick%(4*stride)===0))add(id,q,prev,false)
    }
    for(const [id,q] of before)if(after.get(id)?.id!==q.id)add(id,q,undefined,true)
  }
}

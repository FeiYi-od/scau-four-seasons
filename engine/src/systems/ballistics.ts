import type {Entity,Vec} from '../content/schema'
import {forward,clamp,look,plane,wave,mul,delta,dot} from '../kernel/math'
import {G} from '../kernel/protocol'
export type Shot={velocity:Vec;target?:string;flight:number;sweet:number}
export function trajectory(item:Entity,rings:Entity[],from:Vec,yaw:number,pitch:number,charge:number,assist:boolean):Shot{
  const r=rings.filter(r=>item.tags?.includes(r.ring!.accept)&&Math.abs(wave(look(from,r.p)-yaw))<.52&&plane(r.p,from)<11)
    .sort((a,b)=>plane(from,a.p)-plane(from,b.p))[0]
  const mass=item.body?.mass??1
  if(assist&&r&&pitch>-.46){
    const gap=plane(from,r.p)
    // Choose a descending arc. A narrow green interval forgives timing, not
    // obstructions. The result is an initial velocity, never a forced score.
    const t=clamp(.94+gap*.075,1.02,1.78)
    const sweet=clamp(.43+gap*.036,.44,.8)
    const error=charge-sweet,power=Math.sign(error)*Math.max(0,Math.abs(error)-.079)
    const correction=1+.029*t
    const angle=wave(look(from,r.p)-yaw)
    const aimError=Math.sign(angle)*Math.max(0,Math.abs(angle)-.215)*.60
    const flat=forward(look(from,r.p)-aimError)
    const velocity=mul(flat,gap/t*correction*(1+.82*power))
    velocity[1]=((r.p[1]-from[1])/t+G*(t+1/90)/2)*(1+.014*t)+1.35*power
    return {velocity,target:r.id,flight:t,sweet}
  }
  return {velocity:mul(forward(yaw,pitch+.16+charge*.14),(2.5+charge*10.5)/Math.max(1,Math.sqrt(mass*.68))),flight:1.45,sweet:.72}
}
export function scored(e:Entity,r:Entity,prev:Vec,p:Vec):boolean{
  if(!r.ring||!e.tags?.includes(r.ring.accept)||e.body?.shape!=='ball')return false
  const h=r.p[1]
  if(prev[1]<=h||p[1]>h)return false
  const t=(prev[1]-h)/(prev[1]-p[1])
  const x=prev[0]+(p[0]-prev[0])*t-r.p[0],z=prev[2]+(p[2]-prev[2])*t-r.p[2]
  return Math.hypot(x,z)<r.ring.radius-e.body.radius-r.ring.tube+.016
}

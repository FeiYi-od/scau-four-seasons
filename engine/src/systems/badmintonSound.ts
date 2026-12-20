// SPDX-License-Identifier: MIT
import type {Vec} from '../content/schema'
import type {Fact} from '../kernel/events'
import {clamp} from '../kernel/math'
import {placement,type Cue,type Pulse} from './acoustics'

const tone=(hz:number,end:number,level:number,duration:number,delay=0):Pulse=>({kind:'tone',hz,end,level,duration,delay})
const noise=(hz:number,end:number,level:number,duration:number,delay=0):Pulse=>({kind:'noise',hz,end,level,duration,delay})

/** Drive the shared room mixer with the actual contact point. The cork
 * transient precedes a short pair of detuned string modes. Off-centre
 * slices soften the ring, while a miss excites only moving air. */
export function badmintonCue(w:{eye:Vec;actor:{yaw:number}},e:Fact):Cue|undefined{
  const d=e.data,p=d?.p
  if(!d||!Array.isArray(p)||p.length!==3||!p.every(Number.isFinite))return
  const at=placement(w.eye,w.actor.yaw,p as Vec)
  if(at.distance>38)return
  const speed=typeof d.speed==='number'&&Number.isFinite(d.speed)?clamp(d.speed,0,55):0
  const power=clamp(speed/30,.21,1.2)
  const tension=(d.side==='opponent'?1.068:1)*(.973+.055*((Math.imul(e.id^e.tick,2654435761)>>>0)/4294967296))
  let parts:Pulse[]
  if(e.type==='racket.landed'&&!d.obstacle)return
  const kind=e.type.replace(/^racket\./,'badminton.')
  let group:string|undefined,gain=0
  switch(kind){
    case 'badminton.hit':{
      const soft=d.shot==='drop',hard=d.shot==='smash'
      group='shuttle';gain=(hard?.598:soft?.471:.58)*clamp(Math.pow(power,.24),.76,1.08)
      const n=tension*(hard?1260:soft?955:1140)
      const peak=(soft?.64:hard?1.18:1)*Math.sqrt(power)
      parts=[noise(1660,642,.42*peak,.098),
        noise(5840,2380,.67*peak,.056,.009),tone(675*tension,290,.23*peak,.045,.008),
        tone(n,n*.944,.184*peak,.151,.01),tone(1.634*n,1.58*n,.074*peak,.095,.011)]
      break
    }
    case 'badminton.missed':
      group='bat';gain=.164
      parts=[noise(2160,647,.36,.178),noise(3480,980,.16,.103,.03)]
      break
    case 'badminton.net':
      parts=[noise(1580,492,.43,.148),tone(211*tension,109,.14,.173),noise(2990,630,.207,.201,.055)]
      break
    case 'badminton.landed':
      group='cork';gain=.44
      parts=[tone(575*tension,312,.123,.068),noise(2970,1210,.244,.082),
        noise(1840,820,.119,.075,.052),tone(518,297,.049,.042,.061)]
      break
    default:return
  }
  // Retain direction, distance delay and room response. Preserve a little
  // more string attack at the far baseline so the return is audible.
  const index=group==='shuttle'?(d.shot==='smash'||speed>14?2:0)+(e.id%2):undefined
  // The softer takes have very short string transients. Match their
  // perceived energy before applying the player's contact speed.
  if(index!==undefined)gain*=[1.15,1.34,.922,.782][index]
  return {tick:e.tick,id:e.id,label:e.type,parts,...at,gain:Math.sqrt(at.gain)*.94,
    ...(group?{samples:[{group,gain,speed:tension,index}]}:{})}
}

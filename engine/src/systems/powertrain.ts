// SPDX-License-Identifier: MIT
import type {Entity} from '../content/schema'
import {approach,clamp} from '../kernel/math'
import {DT,type Motion,type Vehicle} from '../kernel/protocol'
type Spec=NonNullable<Entity['ride']>
export type DriveShaft={gear:number;rpm:number;shift:number;load:number}

/** A permanently meshed reduction has neither clutch slip nor an idle.
 * Motor rpm follows signed chassis travel; reverse is electrical. */
export function rotorRPM(radius:number,reduction:number,speed:number){
  return Math.abs(speed)*60*reduction/(2*Math.PI*radius)
}

/** A dry driveline for the presentation and instrument layers. Convert
 * signed wheel speed through a final drive and gear ratio. Low-speed
 * slip separates idle from road speed. Hysteresis prevents hunting.
 * No view clock, region, navigation or sound device affects these values. */
export function shaft(s:Spec,v:Vehicle,m:Motion):DriveShaft{
  const heavy=s.wheelbase>3.45
  const ratios=heavy?[0,4.72,2.71,1.67,1.05,.84]:[0,3.88,2.29,1.51,1.14,.88]
  const axle=heavy?5.14:4.02, idle=heavy?655:770
  const speed=Math.abs(v.speed),wheel=60*speed/(2*Math.PI*s.wheelRadius)
  const drive=!m.brake&&v.speed*m.forward>=0?clamp(Math.abs(m.forward)):0
  const old=v.engine,sign=Math.sign(v.speed)
  if(s.cabin?.electricReduction){
    const rpm=rotorRPM(s.wheelRadius,s.cabin.electricReduction,v.speed)
    const gear=speed<.03&&!drive?0:sign||Math.sign(m.forward)
    return {rpm,gear,load:approach(old?.load??0,drive,DT*9),shift:0}
  }
  let gear=old?.gear??0
  if(speed<.03&&!drive)gear=0
  else if(sign<0||!sign&&m.forward<0)gear=-1
  else {
    if(gear<=0)gear=1
    const up=(heavy?1640:2260)+(heavy?279:1390)*drive
    if(!old?.shift&&gear<5&&wheel*axle*ratios[gear]>up)gear++
    else if(!old?.shift&&gear>1&&wheel*axle*ratios[gear]<(heavy?823:1150))gear--
  }
  const changed=old&&old.gear>0&&gear>0&&old.gear!==gear
  const shift=changed?.235:Math.max(0,(old?.shift??0)-DT)
  const load=approach(old?.load??0,drive*(1-.83*clamp(shift*9)),DT*9)
  const floor=idle+(heavy?413:692)*load
  const target=Math.max(floor,wheel*axle*ratios[Math.abs(gear)]+load*(heavy?48:102))
  const rpm=approach(old?.rpm??idle,Math.min(target,heavy?2580:5160),DT*(heavy?2650:5160))
  return {rpm,load,gear,shift}
}

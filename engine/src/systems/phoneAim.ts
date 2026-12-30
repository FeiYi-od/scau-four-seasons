// SPDX-License-Identifier: MIT
import {clamp,wave} from '../kernel/math'

type Side='rear'|'selfie'
type Aim={yaw:number,pitch:number}
export type PhoneLens={side:Side,zoom:number,offset?:Partial<Record<Side,Aim>>}

// The sensor can swivel without turning the walker or writing to the
// replicated look vector. Offsets belong to this viewfinder session only.
export function panSensor(lens:PhoneLens,actor:Aim,dx:number,dy:number){
  const offsets=lens.offset??={}
  const d=offsets[lens.side]??={yaw:0,pitch:0}
  const self=lens.side==='selfie'
  const scale=1/lens.zoom
  const yaw=wave(d.yaw-dx*scale)
  d.yaw=self?clamp(yaw,-.48,.45):yaw
  d.pitch=clamp(actor.pitch+d.pitch-dy*scale,self?-.67:-1.36,self?.46:1.36)-actor.pitch
}

export function sensorAim(lens:PhoneLens,actor:Aim){
  const d=lens.offset?.[lens.side]
  return d?{yaw:wave(actor.yaw+d.yaw),pitch:clamp(actor.pitch+d.pitch,-1.36,1.36)}:actor
}

// SPDX-License-Identifier: MIT
import {Quaternion,Vector3} from 'three'
import {fitStep} from './fitStep'
import {createClipPlayer} from './drive'
import {joints,readClip,type ClipSample,type MotionClip} from './index'

export const locomotions=['walk','run','crouch','pivot'] as const
export type Locomotion=typeof locomotions[number]
export type StepKey=Exclude<Locomotion,'pivot'>|'turnL'|'turnR'
export const stances=['shallow','deep'] as const
export type Stance=typeof stances[number]
export type StepSource={id:string;label:string;stance?:Stance;clips:Partial<Record<StepKey,unknown>>}
type Rig=Parameters<typeof createClipPlayer>[1]
type Sizes=Parameters<typeof createClipPlayer>[2] & {ankle:number}
const up=new Vector3(0,1,0)
export const isStep=(key:string):key is Locomotion=>locomotions.some(k=>k===key)

/** Assets stay outside gameplay. Validate and index once per library. Never
 * invent a fallback for a missing recording or silently swap its author. */
export function stepLibrary(sets:readonly StepSource[]){
  const ids=new Set<string>()
  const bindings=new Set<Stance>()
  return sets.map(({id,label,stance,clips})=>{
    if(!/^[a-z][a-z0-9-]*$/.test(id)||ids.has(id)||id==='original')throw Error('动作库标识无效或重复')
    ids.add(id)
    const entries:Partial<Record<StepKey,MotionClip>>={}
    for(const key of ['walk','run','crouch','turnL','turnR'] as const){
      if(clips[key]!==undefined)entries[key]=readClip(clips[key])
    }
    if(!!entries.turnL!==!!entries.turnR)throw Error('需要左右两段转身')
    const supports=(key:Locomotion)=>!!entries[key==='pivot'?'turnL':key]
    if(stance!==undefined||entries.crouch){
      if(!entries.crouch||!stance||!stances.includes(stance)||bindings.has(stance))throw Error('蹲走档位缺失或重复')
      bindings.add(stance)
    }
    return {id,label,stance,entries,supports}
  })
}
export type StepLibrary=ReturnType<typeof stepLibrary>
export function stepOptions(sets:StepLibrary,key:Locomotion){
  const entries=sets.filter(p=>p.supports(key))
  return key==='crouch'?entries.sort((a,b)=>stances.indexOf(a.stance!)-stances.indexOf(b.stance!)):entries
}

export type MotionAction=Exclude<Locomotion,'crouch'>|`crouch.${Stance}`
export function motionCatalogue(sets:StepLibrary){
  return locomotions.flatMap(key=>stepOptions(sets,key).map(row=>({
    action:(key==='crouch'?'crouch.'+row.stance:key) as MotionAction,
    source:row.id,label:row.label,key,
    assets:(key==='pivot'?[row.entries.turnL!,row.entries.turnR!]:[row.entries[key]!])
      .map(clip=>({...clip.source,duration:clip.duration}))
  })))
}

/** All authored crouches start with a left lead. Choose the nearest
 * repetition in the other take without changing the supporting leg. */
export function matchStepPhase(from:MotionClip,to:MotionClip,phase:number,seconds:number){
  const cycles=(clip:MotionClip)=>Math.max(1,Math.round(seconds/clip.duration))
  const position=phase*cycles(from)
  const within=position-Math.floor(position)
  const n=cycles(to)
  const lap=Math.max(0,Math.min(n-1,Math.round(phase*n-within)))
  return (lap+within)/n
}
export interface StepProgress {yaw:number;x:number;z:number;travel:number;period:number;speed:number;contact:number}
type Bound=ReturnType<typeof createClipPlayer>

/** A reversible clock in seconds. No integrated deltas or playhead stored in
 * the pose solver; scrubbing and switching actors sample the same step. */
export function locomotionPlayer(library:StepLibrary,rig:Rig,sizes:Sizes){
  const cache=new Map<MotionClip,Bound>()
  function player(clip:MotionClip,key:Locomotion){
    let p=cache.get(clip)
    if(!p){p=createClipPlayer(fitStep(clip,key,sizes),rig,sizes);cache.set(clip,p)}
    return p
  }
  const q=new Quaternion(),offset=new Vector3()
  const initial=joints.map(k=>rig[k].quaternion.clone())
  const startHip=new Vector3(),from=new Quaternion(),a=new Quaternion()
  const sole=new Vector3(),p=new Vector3(),markers=new Float64Array(9)
  let fade=1,allowFlight=false
  function beginBlend(){
    // Capture the displayed pose in stage space (including a completed
    // pivot). A fast second click starts where the previous blend reached.
    q.setFromAxisAngle(up,out.yaw)
    for(const [i,k] of joints.entries())initial[i].multiplyQuaternions(q,rig[k].quaternion)
    startHip.copy(rig.hip.position).applyQuaternion(q)
    startHip.x+=out.x;startHip.z+=out.z
    fade=0
  }
  function fit(sample:ClipSample){
    if(fade<1){
      const u=fade*fade*(3-2*fade)
      q.setFromAxisAngle(up,-out.yaw)
      for(let i=0;i<joints.length;i++){
        const r=sample.q[joints[i]]
        from.multiplyQuaternions(q,initial[i]).slerp(a.fromArray(r),u).toArray(r)
      }
      p.set(startHip.x-out.x,startHip.y,startHip.z-out.z).applyQuaternion(q)
      p.lerp(sole.fromArray(sample.hip),u).toArray(sample.hip)
    }
    // FK between authored frames is curved, especially during toe-off.
    // Re-evaluate the lowest shoe point *after* interpolation. Preserve a
    // running flight phase instead of forcing one foot to touch each tick.
    let floor=Infinity,nearest=0
    for(const side of ['L','R'] as const){
      p.set(side==='L'?-.089:.089,0,0).applyQuaternion(a.fromArray(sample.q.hip))
      let y=p.y
      y+=p.set(0,-sizes.thigh,0).applyQuaternion(a.fromArray(sample.q[`thigh${side}`])).y
      y+=p.set(0,-sizes.shin,0).applyQuaternion(a.fromArray(sample.q[`shin${side}`])).y
      a.fromArray(sample.q[`foot${side}`])
      const heel=y+sole.set(0,-sizes.ankle,.054).applyQuaternion(a).y
      const toe=y+sole.set(0,-sizes.ankle,-.216).applyQuaternion(a).y
      const bit=side==='L'?1:4
      if(heel<floor){floor=heel;nearest=bit}
      if(toe<floor){floor=toe;nearest=bit*2}
      markers[bit]=heel;markers[bit*2]=toe
    }
    const h=sample.hip[1]+floor
    const air=allowFlight?Math.max(0,h-.003)*fade*fade:0
    sample.hip[1]=.003-floor+air
    for(let bit=1;bit<=8;bit*=2)if(markers[bit]+sample.hip[1]>.018)sample.contact&=~bit
    if(!sample.contact&&!allowFlight)sample.contact=nearest
  }
  const out:StepProgress={yaw:0,x:0,z:0,travel:0,period:1,speed:0,contact:0}
  function sample(id:string,key:Locomotion,phase:number,seconds:number,side:-1|1=-1,blend=1){
    const pack=library.find(p=>p.id===id)
    if(!pack?.supports(key))throw Error('动作库中没有所选动作')
    if(!(seconds>0)||!Number.isFinite(seconds+phase)||!Number.isFinite(blend))throw Error('动作时间无效')
    allowFlight=key==='run'
    fade=Math.max(0,Math.min(blend,1))
    out.yaw=out.x=out.z=out.travel=out.speed=0
    out.period=1
    const t=phase-Math.floor(phase)
    if(key==='pivot'){
      const a=pack.entries[side<0?'turnL':'turnR']!
      const b=pack.entries[side<0?'turnR':'turnL']!
      const back=t>=.5
      const take=back?b:a
      const u=(t*2%1)*seconds*.5
      const time=Math.min(take.duration,Math.max(0,u-.0475*seconds)*Math.max(1,take.duration/(seconds*.38)))
      if(back){
        out.yaw=a.frames.at(-1)!.yaw-a.frames[0].yaw
        q.setFromAxisAngle(up,out.yaw)
        offset.fromArray(b.frames[0].hip).applyQuaternion(q)
        out.x=a.frames.at(-1)!.hip[0]-offset.x
        out.z=a.frames.at(-1)!.hip[2]-offset.z
      }
      out.contact=player(take,key).apply(time,1,false,fit).contact
    }else{
      const take=pack.entries[key]!
      const cycles=Math.max(1,Math.round(seconds/take.duration))
      const stride=-take.frames.at(-1)!.travel[1]
      out.period=stride*cycles
      out.travel=out.period*t
      out.speed=out.period/seconds
      const pose=player(take,key).apply(t*cycles*take.duration,1,true,fit)
      out.contact=pose.contact
    }
    return out
  }
  return {sample,beginBlend}
}

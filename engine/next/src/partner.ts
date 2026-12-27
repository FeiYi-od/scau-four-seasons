// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import type {BodyCue} from '../../src/online/cue'
import {validCue} from '../../src/online/cue'
import type {PeerContacts} from '../../src/online/peers'
import {clamp} from './ground'
import {makeControls,bindContacts} from './body'
import {performer} from './performance'
import {contactFrame,type ContactFrame} from './scramble'
import type {Person} from './sim'

const kinds=['mount','vault','ledge'] as const
const phases=['approach','hang','pull','descent','release'] as const
const mm=(value:number)=>Math.round(value*1000)
const fraction=(value:number)=>mm(clamp(value))

/** Transmit two contact targets in the local frame, never a rig or a
 * geometry reference. The actor transform already travels in the same
 * snapshot. Ordinary walking, standing, driving and sports cost no cue. */
export function bodyCue(a:Person,phone=0):BodyCue|undefined{
  const h=contactFrame(a)
  if(h&&!h.tuck){
    const {edge,handline,grips:[l,r]}=h
    const flags=(h.lead?1:0)|(h.run?2:0)|(h.fall?4:0)|(h.over?8:0)|(h.airStart?16:0)|(handline?32:0)
    const cue:BodyCue=['edge',kinds.indexOf(h.kind),phases.indexOf(h.phase),flags,fraction(a.vault),
      mm(edge.x),mm(edge.y),mm(edge.z),mm(l.x),mm(l.y),mm(l.z),mm(r.x),mm(r.y),mm(r.z),
      mm(h.height),mm(h.rise??h.height),mm(h.start),mm(h.end),mm(h.drop),mm(h.travel),fraction(h.release),mm(h.strideEnd),
      mm(handline?.up??0),mm(handline?.forward??0),mm(handline?.grade??0)]
    if(validCue(cue))return cue
  }
  if(h||!a.grounded||a.air||a.prepare||a.landing||a.falling){
    const flags=(a.grounded?1:0)|(a.runout?2:0)|(a.jumpFoot?4:0)|(a.departure?8:0)
    return ['air',flags,Math.round(clamp(a.vy,-32,32)*100),fraction(a.air),fraction(a.prepare),fraction(a.landing),fraction(a.falling),fraction(a.touch)]
  }
  if(phone||a.crouch)return ['pose',fraction(a.crouch),fraction(phone)]
}

export function edgeFrame(cue:Extract<BodyCue,['edge',...number[]]>):ContactFrame{
  const [,k,p,flags,,x,y,z,lx,ly,lz,rx,ry,rz,height,rise,start,end,drop,travel,release,strideEnd,up,forward,grade]=cue
  const point=(x:number,y:number,z:number)=>new Vector3(x*.001,y*.001,z*.001)
  return {kind:kinds[k],phase:phases[p],lead:flags&1,run:!!(flags&2),fall:!!(flags&4),
    over:!!(flags&8),airStart:!!(flags&16),
    edge:point(x,y,z),grips:[point(lx,ly,lz),point(rx,ry,rz)],
    height:height*.001,rise:rise*.001,start:start*.001,end:end*.001,drop:drop*.001,
    travel:travel*.001,release:release*.001,strideEnd:strideEnd*.001,
    handline:flags&32?{up:up*.001,forward:forward*.001,grade:grade*.001,slope:0,radius:.031}:undefined}
}

// Share the loaded motion bank. Only a nearby peer performing a contact
// action needs controls. They own no second mesh, physics world or clock.
export function peerContacts(clips:Parameters<typeof performer>[1]):PeerContacts{
  function prepare(avatar:Parameters<PeerContacts>[0]){
    const joints=makeControls()
    return {drive:performer(joints,clips),apply:bindContacts(joints,avatar.human),travel:0}
  }
  const controls=new WeakMap<Parameters<PeerContacts>[0],ReturnType<typeof prepare>>()
  return (avatar,frame,cue,bodyFrame)=>{
    if(cue[0]==='pose'&&cue[2])return false // campus handset has its own two-arm solver
    let actor=controls.get(avatar)
    if(!actor){actor=prepare(avatar);controls.set(avatar,actor)}
    const speed=Math.hypot(frame.speed,frame.strafe)
    actor.travel=(actor.travel+speed*frame.dt)%141
    const f:Parameters<typeof actor.drive>[0]={time:frame.time,dt:frame.dt,speed,travel:actor.travel,turn:0,grounded:frame.grounded,
      air:0,vy:frame.vertical,vault:0,crouch:frame.crouch??0,sit:0,driving:false,steer:0,kick:0,carry:0,wave:0,look:0,feet:[0,0]}
    if(cue[0]==='edge'){
      f.vault=cue[4]*.001
      f.hold=edgeFrame(cue)
    }else if(cue[0]==='air'){
      const [,flags,,flight,gather,land,fall,touch]=cue
      f.runout=!!(flags&2);f.jumpFoot=flags&4?1:0;f.departure=flags&8?1:0
      f.air=flight*.001;f.prepare=gather*.001;f.landing=land*.001;f.falling=fall*.001;f.touch=touch*.001
    }
    avatar.rig.phone.visible=avatar.rig.helmet.visible=false
    avatar.human.setPocket(0)
    actor.drive(f)
    actor.apply(f,bodyFrame)
    return true
  }
}

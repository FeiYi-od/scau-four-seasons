// SPDX-License-Identifier: MIT
import {Vector3} from 'three'
import type {Badminton,BadmintonSide,BadmintonStroke} from '../../systems/badminton'
import type {HandPose} from '../../systems/handPose'
import {racketArm,strokePhase} from '../../systems/racket'
import type {PortableRacket} from '../../systems/racketPractice'

export type BadmintonPose={tick:number;stroke?:BadmintonStroke;serving:boolean;tool?:HandPose&{height:number}}
export function badmintonPose(b:Badminton|undefined,side:BadmintonSide,tick:number,
  portable?:PortableRacket,tool?:BadmintonPose['tool']):BadmintonPose|undefined{
  if(b?.phase==='invite'||b?.entry)b=undefined
  if(!b&&!portable)return
  const stroke=b?side==='player'?b.player:b.opponent.stroke:portable?.stroke
  const serving=b?b.phase==='serve'&&b.server===side:!!stroke?.serve&&!stroke.done
  return {tick,stroke,serving,tool}
}
const v=(x:number,y:number,z:number)=>new Vector3(x,y,z)
/** Supply the shoulder solver a wrist target in the actor frame. The
 * physical racket drives the hand even when a wall deflects it. A
 * borrowed racket and the opponent use the same shoulder solver. */
export function badmintonArm(p:BadmintonPose,s:number,shoulder:Vector3,wrist:Vector3,aim:Vector3,right:Vector3,pole:Vector3){
  if(s<0){
    const {wind,strike,active}=strokePhase(p.stroke,p.tick)
    const feeding=!!p.tool&&!!p.stroke?.serve
    const engaged=p.tool&&(!p.serving||feeding)?active:1
    const transfer=(p.serving?1:0)*(1-strike)*(feeding?wind:1)
    if(!engaged&&!transfer)return
    wrist.lerp(shoulder.clone().add(v(-.145-.18*active,-.288+.15*active,-.209+.31*active)),engaged)
    wrist.lerp(v(-.069,1.132,-.41),transfer)
    aim.lerp(v(.45,-.48,-.77),engaged).normalize()
    right.lerp(v(1,.14,.06),engaged)
    pole.lerp(v(-.55,-1,.14),engaged)
    return
  }
  const frame=racketArm(shoulder.toArray(),p.stroke,p.tick,p.serving)
  wrist.fromArray(frame.wrist)
  aim.fromArray(frame.axis)
  right.set(1,.11,-.12)
  pole.set(.74,-.97,.22)
}

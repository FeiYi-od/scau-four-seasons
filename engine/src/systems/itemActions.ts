// SPDX-License-Identifier: MIT
// Plan first, then let World apply a complete attachment. A denied
// second socket cannot move the first item or change a saved hand.
import type {Entity} from '../content/schema'
import type {Physics} from '../kernel/physics'
import type {TravelState} from '../kernel/protocol'
import {vadd} from '../kernel/math'
import {devicePose,reading,remaining} from './handheld'
import {canPair,eachHand,freeGrip,handItem,opposite,sideOf,type Side} from './hands'

export function attachment(defs:ReadonlyMap<string,Entity>,s:TravelState,p:Physics,
  id:string,hand?:Side,partner?:string){
  const a=s.actor,d=a.device,primary=defs.get(a.held??id)
  if(!primary?.grip?.tool)return {error:'not-a-tool'} as const
  const first=primary.id,adding=!!a.held&&first!==id
  if(adding&&partner||d?.offhand)return {error:'hands-full'} as const
  const second=adding?id:partner
  if(a.held&&!d||a.reach&&second)return {error:'actor-busy'} as const
  const side=d?.side??(d?'right':hand??'right')
  if(!freeGrip(primary)&&side==='left')return {error:'support-required'} as const
  if(hand&&hand!==(adding?opposite(side):side))return {error:'hand-occupied'} as const
  if(second&&(!defs.has(second)||!canPair(primary,defs.get(second)!)))return {error:'incompatible-grips'} as const
  const ids=second?[first,second]:[first],ignored=['player',...ids]
  const moves=ids.filter(key=>key!==a.held).map(key=>{
    const e=defs.get(key)!,pose=devicePose(e,s,a,key===first?side:opposite(side),!!second)
    return {id:key,...pose}
  })
  for(const item of moves){
    if(p.stored.has(item.id))return {error:'in-device'} as const
    if(p.outside(item.p)||p.cast(vadd(a.p,[0,1.15,0]),item.p,.13,ignored)||
      p.blocked(item.p,p.object(item.id).collider(0).shape,ignored,item.q))return {error:'no-clearance'} as const
  }
  return {first,second,side,moves} as const
}

/** Empty or loading tools yield to the other physical hand. An explicit
 * hand never fires a substitute. Each body has its own cycle time. */
export function actionTarget(defs:ReadonlyMap<string,Entity>,s:TravelState,hand?:Side){
  const d=s.actor.device!,first=handItem(d,hand)
  if(!first)return {error:'empty-hand'} as const
  const ids=hand?[first]:eachHand(d)
  if(!hand&&d.next===ids[1]&&ids.length===2)ids.reverse()
  let reason='empty-device'
  for(const id of ids){
    if(id===d.feed?.id){reason='device-busy';continue}
    const e=defs.get(id)!
    if(d.kind==='blaster'&&!remaining(e,s))continue
    const last=reading(s,id).last
    if(last!==undefined&&s.tick-last<(d.kind==='camera'?24:14)){reason='cooldown';continue}
    return {id,hand:sideOf(d,id)} as const
  }
  return {error:reason} as const
}
export function refillOrder(s:TravelState,hand?:Side){
  const d=s.actor.device!,first=handItem(d,hand)
  if(!first)return
  return (hand?[first]:eachHand(d)).filter(id=>!!s.devices?.[id]?.spent)
}

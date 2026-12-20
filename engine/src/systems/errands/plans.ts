// SPDX-License-Identifier: MIT
import {dist} from '../../kernel/math'
import type {World} from '../../kernel/world'
import type {Job,Offer} from './state'

export function objective(w:World,offer:Offer,j:Job){
  const r=offer.errand,s=w.state.social!
  const name=(id:string)=>w.defs.get(id)!.name
  if(j.stage==='done')return {label:'已经办好 · 回去聊聊',target:r.host,stop:offer.at}
  if(r.kind==='sketch'){
    const back=!!j.photo
    return back?{label:'把第 '+j.photo!.index+' 张照片给'+name(r.host)+'看',target:r.host,stop:offer.at}:
      {label:'拍下亭顶和湖水 · '+name(r.stop),target:r.stop,stop:r.stop}
  }
  const host=name(r.recipient)
  if(j.stage==='carry')return {label:'把餐袋递给'+host+' · '+name(r.stop),target:r.recipient,stop:r.stop}
  const p=w.position(r.parcel),from=dist(p,w.defs.get(offer.at)!.p),to=dist(p,s.people[r.recipient].p)
  // A basket is not inventory. A rider can follow the route, but a
  // passenger travelling separately must go back to the same basket.
  if(j.stage==='basket'&&j.carrier){
    const driving=w.actor.riding===j.carrier,near=dist(w.actor.p,p)<5
    if((driving||near)&&to>8)return {label:name(j.carrier)+' · 前往'+name(r.stop),target:r.recipient}
    return {label:'从'+name(j.carrier)+'的前筐取回餐袋',target:j.carrier}
  }
  const close=from<4.5
  return {label:close?'在取餐台拿上餐袋':'找回落下的餐袋',
    target:r.parcel,stop:close?offer.at:to<3?r.stop:undefined}
}

// SPDX-License-Identifier: MIT
import type {Activity,Vec} from '../../content/schema'

export type Favour=NonNullable<Activity['errand']>
export type Offer=Activity&{at:string;errand:Favour}
export type Delivery=Extract<Favour,{kind:'deliver'}>
export type Proof={
  id:number;shutter:number;index:number;at:number;distance:number;coverage:number;water:number
}
export type Stage='collect'|'carry'|'basket'|'recover'|'frame'|'show'|'done'
export type Job={
  id:string;start:number;cause:number;stage:Stage;step:number
  carrier?:string;photo?:Proof
  finished?:number;receipt?:number;seen?:number
}
export type Exchange={
  job:string;person:string;item:string;start:number;cause:number
  reach?:number;taken?:number;source?:Vec;yaw?:number;placed?:number
}
export type Notebook={
  jobs:Record<string,Job>
  focus?:string;route?:{job:string;target:string;cause:number}
  note?:{job:string;who?:string;text:string;tick:number;cause:number}
  exchange?:Exchange
}
export const notebook=():Notebook=>({jobs:{}})
export type Advice={speaker?:string;target:Vec;label:string;action?:'use';phase:'errand'}
export function parents(n?:Notebook){
  return !n?[]:[n.note?.cause,n.route?.cause,n.exchange?.cause,
    ...Object.values(n.jobs).flatMap(j=>[j.cause,j.step,j.receipt,j.photo?.id,j.photo?.shutter])]
}

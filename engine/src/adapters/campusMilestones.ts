// SPDX-License-Identifier: MIT
import {parkedInBay} from './arenaGarage'
import type {Milestone} from '../systems/milestones'
import type {Entity} from '../content/schema'
import type {Fact} from '../kernel/events'
import type {World} from '../kernel/world'

const westLake='campus.water.m1190.m349'
const bike=(e?:Entity)=>!!e?.ride&&!e.ride.cart&&!e.ride.deck&&!e.ride.cabin&&!e.ride.pedals
const onFoot=(w:World)=>!w.actor.riding&&!w.actor.seated&&!w.actor.transition
const goal=(e:Fact,w:World)=>{
  if(!e.cause||!e.target?.startsWith('arena.hoop.')||!w.defs.get(e.subject)?.tags?.includes('basketball'))return false
  // A dropped ball or a demonstration by the coach is not a player shot.
  const shot=w.events.trace(e.cause,1).path[0]
  return shot?.type==='grip.thrown'&&shot.subject===e.subject
}

export const campusMilestones:readonly Milestone[]=[
  {id:'arena.garage',group:'场馆',title:'别有洞天',hint:'开车或骑车沿坡道进入体育馆地下车库。',event:'zone.entered',
    accepts:(e,w)=>e.subject==='player'&&e.target==='arena.garage.arrival'&&!e.cause&&!!w.actor.riding&&
      !w.actor.transition&&!w.defs.get(w.actor.riding)?.ride?.cart&&
      Math.cos(w.state.vehicles[w.actor.riding].yaw)*w.state.vehicles[w.actor.riding].speed<0},
  {id:'arena.parking',group:'场馆',title:'一把入库',hint:'在地库的机动车位停好汽车并下车。',event:'vehicle.parked',
    accepts:(e,w)=>{
      const vehicle=w.state.vehicles[e.subject]
      if(e.target!=='player'||!vehicle||vehicle.odometer<2||!w.defs.get(e.subject)?.ride?.cabin||!e.cause)return false
      const leave=w.events.trace(e.cause,1).path[0]
      return leave?.type==='vehicle.dismounted'&&leave.target===e.subject&&leave.data?.speed===0&&
        !!parkedInBay(w.position(e.subject),vehicle.yaw,false)
    }},
  {id:'arena.walk',group:'场馆',title:'穿过球员通道',hint:'从门厅步行进入竞赛馆主球场。',event:'zone.entered',
    accepts:(e,w)=>e.subject==='player'&&e.target==='zone.court'&&!e.cause&&onFoot(w)&&w.actor.grounded},
  {id:'arena.basket',group:'场馆',title:'空心也好，打板也好',hint:'在竞赛馆亲手投进一球。',event:'ring.scored',accepts:goal},
  {id:'arena.sprint',group:'场馆',title:'趁手还热',hint:'完成一分钟投篮挑战。',event:'activity.completed',
    accepts:e=>e.subject==='sport.sprint'&&e.target==='player'},
  {id:'arena.bird',group:'场馆',title:'四楼有约',hint:'在四楼羽毛球馆赢下一场单打。',event:'badminton.finished',
    accepts:e=>e.subject==='player'&&!!e.target?.startsWith('sport.bird.')&&e.data?.side==='player'},
  {id:'campus.two-wheels',group:'出行',title:'拧动电门',hint:'第一次骑上校园电动车。',event:'vehicle.mounted',
    accepts:(e,w)=>e.subject==='player'&&!!e.target&&bike(w.defs.get(e.target))},
  {id:'campus.bus',group:'出行',title:'下一站，五山',hint:'乘坐紫荆小巴到站一次。',event:'shuttle.arrived',
    accepts:(e,w)=>e.target==='player'&&w.actor.seated?.host===e.subject},
  {id:'campus.west-lake',group:'奇遇',title:'西湖里没有停车位',hint:'骑着电动车掉进西湖。',secret:'和一辆电动车有关的水上奇遇。',event:'water.entered',
    accepts:(e,w)=>{
      const id=w.actor.riding
      if(e.target!==westLake||!id||!bike(w.defs.get(id))||w.actor.transition)return false
      // Both the rider and the vehicle emit splashes. Ignore ghost bikes,
      // dismounts and adjacent ponds even if they share a shoreline.
      return e.subject==='player'&&w.actor.water?.id===westLake&&!e.cause
    }},
  {id:'campus.lunch',group:'奇遇',title:'饭还热着',hint:'完成从西园到体育馆的送餐委托。',event:'errand.completed',
    accepts:e=>e.subject==='errand.lunch'},
  {id:'campus.flight',group:'奇遇',title:'轻轻落地',hint:'用飞索飞行后落地三次。',event:'flight.landed',goal:3,
    accepts:e=>e.subject==='player'&&Number(e.data?.distance)>0}
]

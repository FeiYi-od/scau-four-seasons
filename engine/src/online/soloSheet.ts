// SPDX-License-Identifier: MIT
import {ico} from '../ui/icons'
import {btn,row} from './labels'
import {printArt} from './partyArt'
import type {RoomFrame} from './types'
import {localPlayer,soloCourts,type CourtKey} from './solo'
import {handoff} from './layout'
import {localRound} from './types'
import type {Vec} from '../content/schema'

export const mealLabels={steps:'去体育馆',west:'回西园',deliver:'交给阿禾',receive:'接过饭袋'}
export function mealAction(f:RoomFrame,p:Vec){
  const bag=f.parcel
  if(!bag||bag.delivered||f[localRound]?.kind!=='parcel')return
  const action=handoff(f,localPlayer,p)
  if(action==='receive'||action==='deliver')return action
  if(bag.accepted)return 'steps'
  if(bag.offerUntil)return 'west'
}

export function courtSheet(sheet:'bird'|'ball',solo:boolean){
  function option(k:CourtKey,icon:Parameters<typeof row>[1],hint=''){
    const a=soloCourts[k]
    return row(k,icon,a.title,solo?a.detail:hint)
  }
  return sheet==='bird'?
    option('bird','person','1 对 1')+option('doubles','friends','缺人可补位')+option('spar','target','和阿澄练球'):
    option('pair','friends')+option('duel','ball')+option('drill','target','单人')
}
export function mealSheet(f?:RoomFrame){
  const p=f?.parcel,done=!!p?.delivered
  const label=done?'饭送到了':'顺路捎个饭'
  const line=done?'阿禾接过饭袋。还热着呢，谢啦！':p?.accepted?'把饭送到体育馆门口。可以自己走，也可以直接去找阿禾。':
    '在西园二楼接过阿扬的饭袋，送到体育馆门口，亲手交给阿禾。'
  return '<div class="outing-title">'+printArt('takeaway')+'<div><small>西园 · 体育馆</small><h2>'+label+'</h2></div></div>'+
    '<p class="outing-rule">'+line+'</p><div class="wl-row outing-intents">'+(!p?
      btn('solo-start',ico('go')+'去西园','wl-primary'):
      (done?btn('party-again','再来一局','wl-primary'):btn('resume-party','继续','wl-primary'))+
        btn('party-drop',done?'换个玩法':'退出这局'))+'</div>'
}

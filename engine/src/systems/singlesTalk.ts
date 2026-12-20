// SPDX-License-Identifier: MIT
import type {Badminton} from './badminton'
import type {Entity} from '../content/schema'

export const singlesNames={training:'练习',friendly:'友谊',challenge:'挑战'}
export function singlesTalk(b:Badminton,venue?:Entity){
  const partner=venue?.court?.partner??{id:'sport.partner',name:'球友',invite:'五分一局，你想怎么打？',
    win:'这局你赢了，还来吗？',loss:'我赢了。再来一局？'}
  const [us,them]=b.score
  if(b.phase==='invite')return {...partner,text:partner.invite}
  if(b.entry&&!b.entry.rematch)return {...partner,text:'你去对面吧。第一球你发。'}
  if(b.phase==='finished'){
    const last=us>them?partner.win:partner.loss
    const call=b.lastReason==='出界'?(b.last==='player'?'你这球出界了。':'我这球出界了。'):
      b.lastReason==='发球区错误'?'发错区了。':''
    return {...partner,text:call+us+' 比 '+them+'。'+last}
  }
  if(b.phase!=='point')return
  // Only talk over dead time. Prefer something that just happened on court.
  let text=''
  if(us===4&&them===4)text='四平。下一球，谁拿谁赢。'
  else if(b.lastReason==='出界')text=b.last==='player'?Math.abs(b.shuttle.p[2]-b.center[2])>2.59?'宽了。单打看里面那条线。':'长了点，下一拍收一点力。':'出去了，这分是你的。'
  else if(b.lastReason==='下网')text=b.last==='player'?'低了就先挑起来，别急着扣。':'哎，差一点就过去了。'
  else if(b.rally>=7)text='这球够长的，喘口气。'
  else if(b.server==='player'&&b.shot==='smash'&&Math.abs(b.readLane??0)>.74)text='又是这边！下个我可等着了。'
  else if(b.server==='player'&&b.shot==='drop')text='还以为你要扣，我都往后撤了。'
  else if(b.server==='opponent'&&b.shot==='drop')text='你站得太靠后了，往前收半步。'
  else if(us+them===1&&b.server==='player')text='好球。换到左边，你发。'
  else if(us+them===1)text='这球算我的，换我发。'
  return text?{...partner,text}:undefined
}

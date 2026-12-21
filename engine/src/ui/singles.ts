// SPDX-License-Identifier: MIT
import type {World} from '../kernel/world'
import {singlesNames} from '../systems/singlesTalk'
import {esc} from './icons'
import {askForGame,scoreLine,whistle,type SportHud} from './sportHud'

const serveKeys='<kbd>WASD</kbd> 跑位　<kbd>Shift</kbd> 冲刺　<kbd>A D</kbd> 选边　<kbd>J</kbd> 高远发球　<kbd>R</kbd> 短发球　<kbd>K</kbd> 扣杀'
const returnKeys='<kbd>A D</kbd> 选边　<kbd>J</kbd> 高远　<kbd>R</kbd> 吊球　<kbd>K</kbd> 扣杀'

export function singlesFrame(hud:SportHud,w:World,compact:boolean,hidden:boolean,pad=false){
  const b=w.state.badminton
  const name=(b?w.defs.get(b.venue):w.singlesHost)?.court?.partner?.name??'球友'
  if(!b)return hud.frame(!hidden&&(pad||!compact),{hint:askForGame(name,pad?(w.actor.racket?'→':'Y'):'E')})
  if(b.phase==='invite'||b.phase==='finished')return hud.frame(false,{listening:true})
  const exit={action:'cancel',label:'单打',key:pad?'↓':'X'}
  if(b.entry)return hud.frame(!hidden,{playing:true,exit})
  const serving=b.server==='player',wait=b.phase==='serve'
  const centre='<i>'+singlesNames[b.level??'friendly']+' · 五分</i>'+(wait?'发球':b.rally+' 拍')
  const score=scoreLine(serving&&wait?'你 •':'你',!serving&&wait?'• '+name:name,b.score,centre,b.score.includes(4))
  let hint='',message=''
  if(b.phase==='point')message=whistle(b.lastReason||'落地',(serving?'你':name)+'得分')
  else if(wait&&serving&&b.ready)hint=pad?'<kbd>左摇杆</kbd> 选边　<kbd>A</kbd> 长发球　<kbd>B</kbd> 短发球':compact?'摇杆选边 · 发长球或短球':serveKeys
  else if(b.phase==='flight'&&b.last==='opponent'&&(pad||!compact))hint=pad?'<kbd>Y</kbd> 高远　<kbd>B</kbd> 吊球　<kbd>X</kbd> 扣杀　<kbd>RT</kbd> 冲刺':returnKeys
  else if(wait||b.ready)hint=esc(b.message)
  hud.frame(!hidden,{playing:true,score,hint,message,exit})
}

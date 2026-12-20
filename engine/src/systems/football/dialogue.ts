// SPDX-License-Identifier: MIT
import {duration,type Match,type Roster} from './state'

/** Both the speaking gesture and the dialogue use this clock. A change of
 * speaker never replaces the choices the player is considering. */
export function teamTalk(m:Match|undefined,g:Roster|undefined,tick:number){
  if(!m||!g||(m.phase!=='invite'&&m.phase!=='huddle'))return
  const {field,host}=g,age=duration(m,tick),lines=field.pitch.talk
  const speaker=host??field
  if(m.phase==='invite')return {speaker,age,invite:true,
    text:lines?.invite??'还差一个人。踢不踢？你来的话，我在群里喊他们下来。'}
  const wing=g.players.find(r=>r.footballer.team===0&&r.footballer.role==='left'&&r!==host)
  const change=3.72
  if(age>=change&&wing)return {speaker:wing,invite:false,age:age-change,
    text:lines?.run??'我走左路。你一招手，我就把球给你。'}
  const p=field.pitch
  const time=p.seconds%60===0?p.seconds/60+' 分钟':p.seconds+' 秒'
  return {speaker,age,invite:false,text:lines?.gather??'齐了！一场 '+time+'，先进 '+p.win+' 个就算赢。怎么踢？'}
}

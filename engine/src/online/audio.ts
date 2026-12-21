// SPDX-License-Identifier: MIT
import type {RoomEvent} from './types'
import type {Cue} from '../systems/acoustics'
import {clamp} from '../kernel/math'

// Reuse the game's sample bank, mixer, recording and mute path. A remote hit
// is a presentation cue only: never inject a fabricated fact into solo play.
export function matchCue(event:RoomEvent,tick:number,distance:number,pan:number):Cue|undefined{
  const kick=event.kind==='kick',bird=event.kind==='swing'
  const whistle=event.kind==='whistle'
  if(!kick&&!bird&&!whistle&&event.kind!=='goal')return
  const speed=event.text==='轻吊'||event.text==='吊球'?.89:event.text==='扣杀'?1.13:1
  const cue:Cue={label:'room.'+event.kind,id:event.id,tick,pan:clamp(pan,-.82,.82),distance,
    gain:(whistle?.45:.8)/(1+distance*.044),occluded:false,cutoff:12000,parts:[]}
  if(kick||bird)cue.samples=[{group:bird?'shuttle':'bounce',gain:bird?.64:.32,speed:bird?speed:.82},
    {group:'cloth',gain:.06,speed:1.25,delay:.01}]
  else if(whistle)cue.parts=[{kind:'tone',hz:2150,end:2030,level:.055,duration:.159,delay:0,attack:.012},
    {kind:'tone',hz:2240,end:2090,level:.037,duration:.166,delay:0,attack:.009}]
  else cue.samples=[{group:'cloth',gain:.28,speed:.91}]
  return cue
}

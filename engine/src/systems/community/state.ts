// SPDX-License-Identifier: MIT
import type {Portrait} from '../../content/portrait'
import type {Activity,Entity,Quat,Vec} from '../../content/schema'
import type {Journal} from '../story/state'
import type {Notebook} from '../errands/state'
import type {Lesson} from '../courtMentor/lesson'
import type {Fact} from '../../kernel/events'

export type Resident=Entity&{resident:NonNullable<Entity['resident']>}
export type MatchDefinition=Activity&{scrimmage:NonNullable<Activity['scrimmage']>}
export type Emit=(type:string,subject:string,target?:string,data?:Record<string,unknown>,cause?:number)=>Fact
export const teams=['jade','amber'] as const
export type Team=typeof teams[number]
export const intents=['rest','stroll','watch','greet','help','yield','check','cover','reload','play','recover','support','search','partner'] as const
export type Intent=typeof intents[number]
export type Person={
  impact?:import('./impact').Impact
  appearance?:Partial<Portrait>
  p:Vec;v:Vec;yaw:number;pitch:number;intent:Intent;since:number;reason:string
  chats:number;step:number;restUntil:number;spent?:number;stride?:number
  seen?:{id:string;at:Vec;tick:number}
  heard?:{at:Vec;tick:number;cause:number}
  wave?:number;declined?:boolean;headYaw?:number;crouch?:number
  jump?:{at:number;cause:number;lead:1|-1}
  homeward?:number
  lace?:{at:number;cause:number;story:string}
  handling?:{item:string;at:number;held:boolean;sent:boolean;cause:number}
  approach?:{item:string;until:number;cause:number}
  retreat?:{p:Vec;until:number}
}
export type AsideTurn={topic:string;step:'open'|'reply'|'end';choice?:string;resume?:true}
export type Contact={who:string;topic:string;choice:string;tick:number;cause:number}
export type Reply={aside?:AsideTurn;id:string;tick:number;line:number;kind:'hello'|'offer'|'thanks'|'story';cause:number;story?:{id:string;page:string;variant?:string};page?:'brief'|'again'}
/** Short-lived, saveable court decision. 'mark' is an observation, not
 * a handle to anybody's current transform. A runner can only claim
 * shelter after checking the actual heading at the final foothold. */
export type PlayOrder={
  task:'check'|'watch'|'cross'|'shelter'
  start:number;until:number;mark?:Vec;arrived?:number
}
export type PlayerSlot={
  id:string;team:Team;spent:number;throws:number;tags:number;next:number
  tag?:number;reload?:number;fire?:number;invulnerable:number
  node:number;path:number[];target?:string;blocked:number
  order?:PlayOrder
  plan:number;role:'guest'|'bot'|'player';readyAt:number
}
// The incoming participant borrows one registered kit, never the owner's
// body. The story receipt and preceding result are independently verifiable.
export type Relief={in:string;out:string;receipt:number}
export type Tally={relief?:Relief;cause?:number;id:string;at:number;score:[number,number];seconds:number;reason:string;tags:number;winner:Team|'draw'}
export type SoftMatch={
  relief?:Relief
  call?:{who:string;tick:number;line:string;cause:number}
  id:string;cause:number;start:number;end:number;slots:PlayerSlot[];score:[number,number]
  shots:Record<string,{at:number;by:string;cause:number;index:number}>
  marker?:{at:number;out:boolean;target:string}
  away?:number
}
/** A single authorised item moves continuously from donor to receiver.
 * No second inventory copy. The contact and withdrawal are replay clocks. */
export type Handoff={
  host:string;item:string;tick:number;cause:number;at?:number;taken?:number;back?:number
  source?:{p:Vec;q:Quat};receipt?:number
}
export type Intro={
  relief?:Relief
  extra?:true
  id:string;host:string;tick:number;cause:number;walk:number;guide:number;skip?:boolean
  arrived?:number;spawned?:number;from:Vec
  partner?:{tick:number;cause:number;node:number}
  handoff?:Handoff;cover?:number;signal?:number;signalCause?:number;assemblyCause?:number
}
export type Transit={
  id:string;tick:number;mode:'in'|'out'
  members:Record<string,{active:boolean;path:number[];blocked:number;node?:number;exiting?:boolean}>
}
export type Objective={
  phase:'receive'|'follow'|'cover'|'signal'|'assemble'
  target:Vec;node?:number;distance:number;label:string;speaker?:string;who?:string;action?:'use'
}
export type Social={
  coaching?:Lesson;errands?:Notebook;journal?:Journal;contacts?:Contact[]
  intro?:Intro;transit?:Transit;loan?:Handoff
  people:Record<string,Person>
  reply?:Reply;match?:SoftMatch;result?:Tally
  thanks:Record<string,number>
}
export const isResident=(e:Entity):e is Resident=>!!e.resident
export const lane=(t:Team)=>t==='jade'?0:1
export const spawnSocial=(rows:readonly Resident[]):Social=>({
  people:Object.fromEntries(rows.map(e=>[e.id,{
    p:[...e.p] as Vec,v:[0,0,0] as Vec,yaw:e.yaw??0,pitch:0,
    intent:'rest' as const,reason:'home',since:0,chats:0,step:0,restUntil:0
  }])),thanks:{}
})

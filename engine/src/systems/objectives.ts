// SPDX-License-Identifier: MIT
import type {Activity} from '../content/schema'
import {dist,plane} from '../kernel/math'
import {HZ} from '../kernel/protocol'
import type {World} from '../kernel/world'
import {badmintonCourt} from './badminton'
import {assemblyTicks,call,waitingForSpace} from './community/arrival'
import type {Job,Offer} from './errands/state'
import {heldBy} from './hands'
import {rallyId} from './mission'
import {responses,storyPage,type Chapter,type Scene} from './story/state'

export type Mission={
  id:string
  kind:'deliver'|'photo'|'story'|'challenge'|'guide'|'basketball'|'scrimmage'|'badminton'
  title:string
  goal:string
  stage:string
  area?:string
  target?:string
  detail?:string
  progress?:{current:number;total:number}
  steps?:{label:string;status:'done'|'current'|'pending'}[]
}

function nodes(labels:string[],current:number):Pick<Mission,'steps'|'progress'>{
  return {progress:{current,total:labels.length},
    steps:labels.map((label,i)=>({label,status:i<current?'done':i===current?'current':'pending'}))}
}
function remaining(ticks:number){return '还剩 '+Math.max(0,Math.ceil(ticks/HZ))+' 秒'}
function join(...fields:(string|undefined)[]){return fields.filter(Boolean).join(' · ')}
const nickname=(w:World,id:string)=>w.targetName(id).split(' · ').at(-1)!

/** Do not turn a start point, inactive substitute, carried tool or current
 * map pin into a destination. A walking actor is tracked at their real feet.
 * The router handles obstacle checks only when the player requests a route. */
function place(w:World,id?:string,nearby?:string){
  const valid=(key?:string):key is string=>!!key&&w.defs.has(key)&&w.society.active(key)&&!w.physics.stored.has(key)
  const target=valid(id)&&!heldBy(w.actor,id)&&w.actor.riding!==id?id:undefined
  const point=target??(valid(nearby)?nearby:undefined)
  if(!point)return {}
  const p=w.position(point)
  const landmark=valid(nearby)&&w.defs.get(nearby)?.anchor&&dist(p,w.position(nearby))<5?nearby:undefined
  const area=landmark?w.targetName(landmark):w.locality.at(p).name
  return {...target&&{target},area}
}

/** The load sensor, not the last delivery notification, owns the parcel.
 * A parked carrier across campus must be recovered before heading onward. */
function errand(w:World,a:Offer,j:Job):Mission{
  const r=a.errand,base={id:a.id,title:a.title},book=w.society.errands.book!
  if(r.kind==='sketch'){
    const landmark=w.targetName(r.frame.landmark),host=w.targetName(r.host)
    const goal='把'+landmark+'和湖水一起拍下来'
    const show='给'+host+'看照片'
    const row={...base,kind:'photo' as const,...nodes([goal,show],j.photo?1:0)}
    if(j.photo)return {...row,stage:'show',goal:'给'+host+'看第 '+j.photo.index+' 张照片',
      ...place(w,r.host,a.at),detail:w.actor.device?.raised?'先放下镜头，再和'+host+'说话':undefined}
    const camera=heldBy(w.actor,r.frame.camera)
    return {...row,stage:'frame',goal,...place(w,r.stop,r.stop),
      detail:camera?'让屋顶和水面都留在画面里':(w.actor.held?'先腾出手，':'')+'从装备里拿出相机'}
  }
  const parcel=r.parcel,cargo=w.cargo(parcel),to=w.targetName(r.recipient)
  const item=w.defs.get(parcel)?.tags?.includes('takeaway')?'餐袋':w.targetName(parcel)
  const give='把'+item+'递给'+to,labels=['拿上'+item,give]
  const row={...base,kind:'deliver' as const}
  if(book.exchange?.job===j.id)
    return {...row,stage:'handoff',goal:'面向'+to+'，等对方接稳',...nodes(labels,1),...place(w,undefined,r.stop)}
  if(heldBy(w.actor,parcel))
    return {...row,stage:'carry',goal:give,...nodes(labels,1),...place(w,r.recipient,r.stop)}
  if(cargo?.kind==='item'&&cargo.state==='loaded'&&cargo.carrier){
    const carrier=cargo.carrier,name=nickname(w,carrier),at=w.position(parcel)
    const driving=w.actor.riding===carrier,close=dist(at,w.actor.p)<5
    const nearEnd=dist(at,w.position(r.recipient))<=8
    if((driving||close)&&!nearEnd)
      return {...row,stage:'basket',goal:'带着'+item+'去找'+to,detail:item+'在'+name+'的车筐里',
        ...nodes(labels,1),...place(w,r.recipient,r.stop)}
    return {...row,stage:'basket',goal:'从'+name+'的车筐取回'+item,
      detail:driving?w.defs.get(carrier)?.ride?.cart?'先松开推车':'先下车':give,
      ...nodes(labels,1),...place(w,carrier,carrier)}
  }
  const collect=j.stage==='collect'&&dist(w.position(parcel),w.defs.get(parcel)!.p)<.63
  const goal=collect?labels[0]:'找回落下的'+item
  return {...row,stage:collect?'collect':'recover',goal,...nodes([goal,give],0),...place(w,parcel,a.at)}
}

/** The journal records only committed replies. A paused walk still points
 * to the person who waited, never to an unvisited ending or an old post. */
function story(w:World,a:Scene,j:Chapter):Mission{
  const page=storyPage(a,j.page),k=j.journey,walking=k&&k.arrived===undefined
  const who=walking?a.story.cast[0].id:page.who,name=w.targetName(who)
  const talking=w.state.social?.reply?.story?.id===j.id
  let goal=(talking?'接着和':'找')+name+(talking?'聊聊':'继续聊')
  let stage='talk',detail:string|undefined
  if(walking){
    const apart=k.wait!==undefined||dist(w.position(who),w.actor.p)>5.55
    stage=apart?'wait':'walk'
    goal=apart?'回到'+name+'身边':'陪'+name+'走到'+w.targetName(a.story.walk!.arrival)
    if(w.actor.riding||w.actor.seated)detail=w.actor.riding?'下车后一起走':'站起来一起走'
    else if(k.stalled)detail='让开一点，给同伴留条路'
    else if(apart)detail=name+'在等你'
  }else if(a.story.topic&&!talking)detail='从组队邀请里接着聊'
  const previous=j.history.map(h=>{
    const at=storyPage(a,h.page)
    return {label:responses(at,h.variant)!.find(v=>v.id===h.choice)!.label,status:'done' as const}
  })
  return {id:j.id,title:a.title,kind:'story',goal,stage,detail,
    ...place(w,who,walking?undefined:w.society.stories.describe(j.id)?.at),
    steps:[...previous,{label:goal,status:'current'}]}
}

function scrimmage(w:World):Mission|undefined{
  const s=w.state.social,q=s?.intro,b=s?.match,id=q?.id??b?.id
  const game=id&&w.society.games.get(id)
  if(!game)return
  const g=game.scrimmage,size=b?b.slots.length/2:q?.extra?3:2
  const base={id:game.id,title:game.title,kind:'scrimmage' as const}
  const tally=size+' 对 '+size
  if(b){
    return {...base,stage:'play',goal:b.away!==undefined?'回到场内，和队友会合':'命中橙队得分，先拿到 '+g.points+' 分',
      detail:join(tally,'青 '+b.score[0]+' ∶ '+b.score[1]+' 橙',remaining(b.end-w.state.tick)),
      progress:{current:b.score[0],total:g.points},...place(w,b.away!==undefined?game.at:undefined,game.at)}
  }
  if(!q)return
  const phase=w.society.objective()!.phase,host=w.targetName(q.host)
  let goal:string,target:string|undefined
  switch(phase){
    case 'receive':
      goal=q.handoff?.taken!==undefined?'准备跟上'+host:'面向'+host+'，接过软弹玩具'
      if(q.handoff?.taken===undefined)target=q.host
      break
    case 'follow':goal='跟着'+host+'进场';target=game.at;break
    case 'cover':goal='选一根圆柱作掩护';break
    case 'signal':goal='向队友喊“'+call+'”';break
    case 'assemble':
      goal=q.spawned!==undefined&&w.state.tick-q.spawned>=assemblyTicks?'转个身，留点接手的空间':
        g.entrance&&waitingForSpace(w,g,q)?plane(w.actor.p,g.nodes[q.cover??g.spawns[0]])>2.8?
          '回到柱子旁边':'往旁边挪一步，让出过道':'在掩体旁等大家就位'
      break
  }
  return {...base,stage:phase,goal,detail:tally,...place(w,target,game.at)}
}

function basketball(w:World,a:Activity):Mission{
  const s=w.state,c=s.challenge,l=s.social?.coaching
  const mentor=l&&w.defs.get(l.host)?.resident
  const item=a.item??mentor?.returnItem
  const incoming=s.returnAt>s.tick
  const flying=l?.assessment.flight
  const hasBall=item&&heldBy(w.actor,item)
  const feeding=item&&Object.values(s.social?.people??{}).some(m=>m.handling?.item===item&&!m.handling.sent)
  const stage=hasBall?'shoot':flying?'flight':incoming||feeding?'return':'collect'
  const goal=hasBall?'瞄准篮筐，蓄力后松手投篮':flying?'看看这球进没进':incoming||feeding?'准备接回球':'拿起篮球，试投一球'
  const timed=a.timeLimit&&c?remaining(a.timeLimit*HZ-(s.tick-c.start)):undefined
  const stats=l?'投了 '+l.attempts+' 球，进了 '+l.hits+' 球':undefined
  return {id:a.id,title:a.title,kind:'basketball',stage,goal,detail:join(timed,stats)||undefined,
    ...a.progress&&c&&{progress:{current:c.count,total:a.goal??1}},
    ...place(w,stage==='collect'?item:undefined,a.at)}
}

/** A guarded waypoint still needs the exact physical item if it is dropped
 * or loaded on a different bike. Leave the authored step count untouched. */
function missingItem(w:World,id:string,vehicle?:string){
  const cargo=w.cargo(id),name=nickname(w,id)
  if(cargo?.kind==='item'&&cargo.state==='loaded'&&cargo.carrier){
    if(cargo.carrier===vehicle)return
    return {stage:'retrieve',goal:'从'+nickname(w,cargo.carrier)+'的车筐取回'+name,...place(w,cargo.carrier,cargo.carrier)}
  }
  if(!heldBy(w.actor,id))return {stage:'collect',goal:'先拿上'+name,...place(w,id)}
  if(vehicle)return {stage:'load',goal:'把'+name+'放进'+nickname(w,vehicle)+'的车筐',...place(w,vehicle)}
}

function challenge(w:World,a:Activity):Mission{
  const s=w.state,c=s.challenge!,step=a.steps?.[c.stage],route=a.route?.[c.stage],p=a.progress
  const timed=a.timeLimit?remaining(a.timeLimit*HZ-(s.tick-c.start)):undefined
  const base={id:a.id,title:a.title,detail:timed}
  if(step||route){
    const labels=a.steps?.map(v=>v.label)??a.route!.map(id=>'前往'+w.targetName(id))
    const kind:Mission['kind']=a.timeLimit||a.result?'challenge':'guide'
    const row={...base,kind,...nodes(labels,c.stage)}
    const load=step?.inBasket
    const need=(load&&missingItem(w,load.item,load.vehicle))??(step?.holding&&missingItem(w,step.holding))
    if(need)return {...row,...need}
    const target=step?.guide??route??step?.inside??(step?.on.type==='zone.entered'?step.on.target:undefined)
    return {...row,stage:step?'step':'route',goal:labels[c.stage],...place(w,target,a.at)}
  }
  const count=p?{progress:{current:c.count,total:a.goal??1}}:{}
  if(p?.type==='zone.settled'&&p.subject&&p.target){
    const from=p.subject,to=p.target,item=w.targetName(from),zone=w.targetName(to)
    const held=heldBy(w.actor,from),settling=!!s.settling?.[from+'/'+to]
    const goal=settling?'等'+item+'放稳':held?'把'+item+'放到'+zone:'拿起'+item
    return {...base,...count,kind:'challenge',stage:settling?'settle':held?'place':'collect',goal,
      ...place(w,settling?undefined:held?to:from,to)}
  }
  return {...base,...count,kind:'challenge',stage:'play',goal:a.description,...place(w,p?.target,a.at)}
}

/** Read-only view of accepted, unfinished activities. No new pins, player
 * commands, event scans, physics steps, progression writes or route plans. */
export function objectives(w:World):Mission[]{
  const rows:Mission[]=[],s=w.state,b=s.badminton,game=w.challenge,l=s.social?.coaching
  const round=s.social?.intro||s.social?.match?scrimmage(w):undefined
  if(round)rows.push(round)
  if(b&&b.phase!=='finished'){
    const goal=b.phase==='point'?'准备下一球':b.phase==='serve'?b.server==='player'?'轮到你发球':'准备接发球':
      b.last==='player'?'回到中场，准备接球':'迎上去，把球打过网'
    rows.push({id:rallyId(b.venue),kind:'badminton',title:'羽毛球单打',goal,stage:b.phase,
      progress:{current:b.score[0],total:badmintonCourt.win},
      detail:'你 '+b.score[0]+' ∶ '+b.score[1]+' 对手',...place(w,undefined,b.venue)})
  }
  if(game&&!game.scrimmage){
    const practice=game.item&&w.defs.get(game.item)?.tags?.includes('basketball')&&!game.steps&&!game.route&&
      (!game.progress||game.progress.type==='ring.scored')
    rows.push(practice?basketball(w,game):challenge(w,game))
  }else if(!game&&l?.why==='asked'){
    const id=w.defs.get(l.host)?.resident?.courtMentor?.practice
    const practice=w.def.actions.find(v=>v.id===id)
    if(practice)rows.push(basketball(w,practice))
  }
  const book=s.social?.errands
  if(book){
    const jobs=Object.values(book.jobs).filter(j=>j.stage!=='done'&&j.finished===undefined)
    jobs.sort((a,b)=>Number(b.id===book.focus)-Number(a.id===book.focus)||b.start-a.start)
    for(const j of jobs){
      const a=w.society.errands.offers.get(j.id)
      if(a)rows.push(errand(w,a,j))
    }
  }
  for(const j of Object.values(s.social?.journal?.chapters??{})){
    const scene=w.society.stories.scenes.get(j.id)
    if(scene&&j.finished===undefined)rows.push(story(w,scene,j))
  }
  return rows
}

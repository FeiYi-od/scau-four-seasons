// SPDX-License-Identifier: MIT
import {isPortraitPatch} from '../../content/portrait'
import {heightRatio,residentHeight} from './stature'
import {capacity,roundId} from '../../content/loads'
import type {Vec} from '../../content/schema'
import type {Fact} from '../../kernel/events'
import {clamp,dist,forward,norm,plane,right,vadd} from '../../kernel/math'
import {HZ,type Save} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {pickupAt,releaseAt,returnBallPoint} from '../returnBallPath'
import {call,coverNodes,coverRadius} from './arrival'
import {handoffTicks,recoverTicks,settleTicks} from './handoff'
import {expires,rematchTicks} from './conversation'
import {validContacts} from './asides'
import {transitGraph} from './routes'
import {lineup,players,teamAt} from './squads'
import {incoming,promise,sideline} from './relief'
import {validJournal} from '../story/restore'
import {laceDuration} from '../story/lace'
import {validNotebook} from '../errands/restore'
import {validateAssessment} from '../courtMentor/assessment'
import {passTicks,passEndTicks} from './habits'
import {intents,spawnSocial,type Handoff,type MatchDefinition,type Person,type Relief,type Resident,type Social,type SoftMatch} from './state'
import {spent} from './impact'

const record=(v:unknown)=>!!v&&typeof v==='object'&&!Array.isArray(v)&&Object.getPrototypeOf(v)===Object.prototype
const fields=(v:unknown,allowed:string[])=>record(v)&&Object.keys(v!).every(k=>allowed.includes(k))
const count=(n:number,max:number,min=0)=>Number.isSafeInteger(n)&&n>=min&&n<=max
const finite=(n:number,limit=1e5)=>Number.isFinite(n)&&Math.abs(n)<=limit
const vec=(p:Vec)=>Array.isArray(p)&&p.length===3&&finite(p[0])&&finite(p[1])&&finite(p[2])
const score=(v:number[],max:number)=>Array.isArray(v)&&v.length===2&&count(v[0],max)&&count(v[1],max)
type Court=MatchDefinition['scrimmage']
type Cause=(id:number,check:(e:Fact)=>boolean)=>boolean

function changed(f:Fact,r?:Relief){
  return f.data?.substitute===r?.in&&f.data?.replaced===r?.out&&f.data?.receipt===r?.receipt
}
function swap(w:World,s:Social,id:string,at:number,extra:boolean,r?:Relief){
  if(r===undefined)return true
  const j=promise(w,s,id),g=w.society.games.get(id)?.scrimmage
  if(!g||!fields(r,['in','out','receipt'])||!j?.receipt||j.finished!>at)return false
  const eligible=incoming(g,extra,j.receipt)
  return r.in===eligible.in&&r.out===eligible.out&&r.receipt===eligible.receipt
}

// An actual invitation after a completed regular game must precede an
// acceptance. Retain this short chain across long games and save/load.
function rematched(facts:Map<number,Fact>,id:string,r:Relief,cause:number){
  const accepted=facts.get(cause),reply=facts.get(accepted?.cause!),finished=facts.get(reply?.cause!)
  return !!accepted&&accepted.type==='scrimmage.accepted'&&accepted.subject===id&&
    accepted.target===r.in&&changed(accepted,r)&&
    reply?.type==='resident.replied'&&reply.subject===r.in&&reply.target==='player'&&
    reply.data?.offer===id&&reply.data?.page==='again'&&accepted.tick>=reply.tick&&accepted.tick-reply.tick<rematchTicks&&
    finished?.type==='scrimmage.finished'&&finished.tick===reply.tick&&finished.subject===id&&
    finished.target==='player'&&finished.id>r.receipt&&finished.data?.reason==='completed'&&changed(finished)
}

// Check against authored points and segments. Do not load tiles or ask
// live colliders (which belong to the world we might be replacing).
function segment(p:Vec,a:Vec,b:Vec,gap:number){
  const x=b[0]-a[0],z=b[2]-a[2]
  const u=clamp(((p[0]-a[0])*x+(p[2]-a[2])*z)/Math.max(1e-8,x*x+z*z))
  return Math.abs(a[1]+(b[1]-a[1])*u-p[1])<2.5&&Math.hypot(a[0]+x*u-p[0],a[2]+z*u-p[2])<=gap
}
const route=(p:Vec,points:Vec[],gap:number)=>points.some((b,i)=>segment(p,points[i-1]??points.at(-1)!,b,gap))
const onCourt=(p:Vec,g:Court)=>g.edges.some(([a,b])=>segment(p,g.nodes[a],g.nodes[b],1.8))
/** The handoff is a single item claim. Validate the donor, event chain,
 * object and short overlap on the save itself, before touching live Rapier. */
function validOffer(w:World,data:Save,h:Handoff,cause:Cause,claimed:Set<string>){
  const {social,tick:t}=data.state,q=social!.intro
  if(!fields(h,['host','item','tick','cause','at','back','source','taken','receipt'])||
    typeof h.host!=='string'||!count(h.tick,q?.tick??t))return false
  const offer=w.defs.get(h.host)?.resident?.offer,game=offer?w.society.games.get(offer):undefined
  if(!game||game.item!==h.item||game.scrimmage.host!==h.host||q&&q.id!==game.id||
    !cause(h.cause,f=>f.type==='resident.offered'&&f.subject===h.host&&f.target===h.item&&
      f.data?.activity===game.id&&f.tick>=h.tick&&f.tick<=t&&(!q||f.tick===q.tick&&f.cause===q.cause)))return false
  const donor=social!.people[h.host],source=h.source
  if(h.at!==undefined&&!count(h.at,t,h.tick))return false
  if(h.back!==undefined||h.taken!==undefined){
    if(h.at===undefined||!source||!fields(source,['p','q'])||!vec(source.p)||
       !Array.isArray(source.q)||source.q.length!==4||!source.q.every(x=>finite(x,1.001))||
       Math.abs(Math.hypot(...source.q)-1)>.001||dist(source.p,donor.p)>2.45)return false
  }else if(source!==undefined)return false
  if(h.taken!==undefined){
    return !!q&&h.back===undefined&&h.taken===h.at!+handoffTicks&&count(h.taken,t,Math.max(q.tick,t-settleTicks+1))&&
      h.receipt!==undefined&&h.receipt>h.cause&&cause(h.receipt,f=>f.type==='resident.handed'&&f.tick===h.taken&&
        f.subject===h.host&&f.target===h.item&&f.cause===h.cause&&f.data?.activity===game.id&&
        f.data.receiver==='player'&&vec(f.data.at as Vec)&&dist(f.data.at as Vec,source!.p)<.002)
  }
  if(h.receipt!==undefined||claimed.has(h.item))return false
  if(h.back!==undefined){
    if(!count(h.back,t,Math.max(h.at!,t-recoverTicks+1))||h.back-h.at!>handoffTicks+1)return false
  }else if(h.at!==undefined&&(!q||h.at<q.tick||t-h.at>=handoffTicks))return false
  const body=data.objects?.[h.item]
  if(!body||!vec(body.p)||dist(donor.p,body.p)>2.15||Math.abs(body.p[1]-donor.p[1]-1.12)>.55)return false
  claimed.add(h.item)
  return true
}

function nearHome(w:World,e:Resident,p:Vec,travelling:boolean){
  const r=e.resident,ground=w.physics.stream?.data
  if(ground&&dist(p,e.p)>.1&&Math.abs(ground.height(p[0],p[2])-p[1])>.24&&
     !ground.levels(p[0],p[2]).some(level=>Math.abs(level.y-p[1])<.24))return false
  if(travelling||route(p,[e.p,...r.walk??[]],r.returnItem?6.5:3.5))return true
  for(const {scrimmage:g} of w.society.games.values()){
    if(g.host===e.id&&route(p,[e.p,...g.guide],Math.max(3.5,r.inviteRange??0))||players(g,true).includes(e.id)&&onCourt(p,transitGraph(g)))return true
  }
  return false
}

export function atPost(w:World,e:Resident,p:Vec){
  return vec(p)&&!w.physics.outside(p)&&nearHome(w,e,p,false)
}

function person(w:World,data:Save,e:Resident,m:Person,cause:Cause,claimed:Set<string>,travelling:boolean){
  const {state:{tick:t,social}}=data,r=e.resident,kit=w.society.kit(e.id,social)
  const court=r.offer&&w.society.games.get(r.offer)?.scrimmage
  const playing=social?.match?.relief?.in===e.id
  if(!fields(m,['p','v','yaw','pitch','intent','since','reason','chats','step','restUntil','spent','stride',
    'seen','heard','wave','declined','handling','approach','retreat','headYaw','crouch','jump','lace','homeward','appearance','impact'])||
    m.appearance!==undefined&&!isPortraitPatch(m.appearance)||
    !vec(m.p)||w.physics.outside(m.p)||!nearHome(w,e,m.p,travelling||!!court&&(playing||m.homeward!==undefined)&&onCourt(m.p,court))||!vec(m.v)||m.v[1]!==0||norm(m.v)>3.8||
    !finite(m.yaw,Math.max(Math.PI,Math.abs(e.yaw??0)))||!finite(m.pitch,.75)||
    m.headYaw!==undefined&&!finite(m.headYaw,.8)||m.crouch!==undefined&&(!finite(m.crouch,1)||m.crouch<0)||
    !intents.includes(m.intent)||!count(m.since,t)||typeof m.reason!=='string'||!/^[-a-z]{1,48}$/.test(m.reason)||
    m.stride!==undefined&&(!finite(m.stride,1)||m.stride<0||m.stride>=1)||
    !count(m.chats,data.seq)||!count(m.step,r.walk?.length??0)||!count(m.restUntil,t+HZ*7)||
    m.wave!==undefined&&!count(m.wave,t)||m.declined!==undefined&&(typeof m.declined!=='boolean'||!r.offer))return false

  if(m.impact!==undefined){
    const hit=m.impact
    if(!fields(hit,['at','cause','response','dir','side','from','to'])||e.resident.kit||m.lace||m.jump||
      !count(hit.at,t)||!['flinch','stagger','fall'].includes(hit.response)||spent(hit,t)||
      (hit.side!==1&&hit.side!==-1)||!vec(hit.dir)||hit.dir[1]!==0||Math.abs(norm(hit.dir)-1)>.001||
      ![hit.from,hit.to].every(v=>vec(v)&&norm(v)<=1.18&&Math.abs(v[1])<=.121)||
      !cause(hit.cause,f=>f.type==='melee.hit'&&f.tick===hit.at&&f.subject==='player'&&f.target===e.id&&
        f.data?.response===hit.response))return false
  }
  if(m.homeward!==undefined&&(!court||playing||court.host!==e.id||!promise(w,social!,r.offer!)||
    !cause(m.homeward,f=>f.type==='scrimmage.finished'&&f.subject===r.offer&&f.data?.substitute===e.id&&
      f.data.receipt===promise(w,social!,r.offer!)!.receipt&&f.tick<=t)))return false
  if(m.lace!==undefined){
    const a=m.lace
    if(!fields(a,['at','cause','story'])||!count(a.at,t)||t-a.at>=laceDuration*HZ||norm(m.v)>.001||
      kit||m.retreat||m.handling||m.jump||typeof a.story!=='string')return false
    const scene=w.society.stories.scenes.get(a.story),j=data.state.social?.journal?.chapters[a.story]
    if(!scene||!j||scene.story.cast[0].id!==e.id)return false
    const ending=j.finished===a.at&&j.receipt===a.cause&&scene.story.pages.find(p=>p.id===j.page)?.gesture==='laces'
    const wait=j.journey?.wait,walk=scene.story.walk
    if(!ending&&(!walk?.waitGesture||wait===undefined||a.at!==wait+Math.round(HZ*.55)))return false
    if(!cause(a.cause,f=>f.tick===a.at&&(ending?
      f.type==='story.completed'&&f.subject===a.story&&f.target===e.id:
      f.type==='story.spoken'&&f.subject===e.id&&f.target===a.story&&f.data?.text===walk?.wait)))return false
  }
  if(m.jump!==undefined){
    const j=m.jump
    if(!kit||!fields(j,['at','cause','lead'])||!count(j.at,t)||(j.lead!==1&&j.lead!==-1)||
      !cause(j.cause,f=>f.type==='resident.jumped'&&f.subject===e.id&&f.tick===j.at&&f.data?.lead===j.lead))return false
  }
  const {seen,heard,handling:h,approach,retreat}=m
  if(seen!==undefined){
    if(!fields(seen,['id','at','tick'])||!count(seen.tick,t)||!vec(seen.at)||dist(seen.at,m.p)>40||w.physics.outside(seen.at))return false
    if(seen.id!=='player'&&(!kit||!w.society.kit(seen.id,social)||seen.id===e.id))return false
  }
  if(heard!==undefined&&(!fields(heard,['at','tick','cause'])||!count(heard.tick,t)||!vec(heard.at)||dist(heard.at,m.p)>40||
    !cause(heard.cause,f=>f.tick===heard.tick&&['vehicle.bell','toy.launched','scrimmage.launched'].includes(f.type))))return false
  if(retreat!==undefined&&(!fields(retreat,['p','until'])||!vec(retreat.p)||!count(retreat.until,t+91)||
    w.physics.outside(retreat.p)||dist(retreat.p,m.p)>7))return false
  if(m.spent!==undefined&&(!kit||!count(m.spent,capacity(kit))))return false
  if(kit){
    // The player can take a loose round and finish the game with it.
    // A round still inside a loaned toy cannot be in either hand.
    for(let i=m.spent??0;i<capacity(kit);i++)if(claimed.has(roundId(kit.id,i)))return false
  }

  const released=(f:Fact)=>f.type==='grip.thrown'?f.subject===r.returnItem:
    (f.type==='grip.lost'||f.type==='grip.released')&&f.subject==='player'&&f.target===r.returnItem
  if(approach!==undefined&&(!fields(approach,['item','until','cause'])||!r.returnItem||approach.item!==r.returnItem||
    !count(approach.until,t+12*HZ,t)||!cause(approach.cause,f=>released(f)&&[6*HZ,12*HZ].includes(approach.until-f.tick))))return false
  if(h!==undefined){
    if(!fields(h,['item','at','held','sent','cause'])||!r.returnItem||h.item!==r.returnItem||
      !count(h.at,t,Math.max(0,t-(h.sent?passEndTicks:passTicks)+1)))return false
    const u=(t-h.at)/passTicks
    if(h.held!==(u>=pickupAt&&u<releaseAt)||h.sent!==(u>=releaseAt)||approach&&!h.sent||
      !cause(h.cause,f=>u<pickupAt?released(f)&&f.tick<=h.at:
        f.type==='resident.received'&&f.subject===e.id&&f.target===h.item&&f.tick===h.at+Math.ceil(pickupAt*passTicks)))return false
    if(h.held){
      const body=data.objects?.[h.item]
      if(claimed.has(h.item)||!body||!vec(body.p))return false
      const [x,y,z]=returnBallPoint(u,heightRatio(residentHeight(e,m)))
      const hand=vadd(vadd([m.p[0],m.p[1]+y,m.p[2]],forward(m.yaw),-z),right(m.yaw),x)
      if(dist(hand,body.p)>.045)return false
      claimed.add(h.item)
    }
  }
  return true
}

function coaching(w:World,data:Save,cause:Cause){
  const {state:s,seq}=data,z=s.social!,l=z.coaching!,t=s.tick
  if(!fields(l,['host','start','cause','why','attempts','streak','hits','demo','interrupted','obscured','feedback','assessment'])||
    z.intro||z.match||z.reply||s.badminton||!count(l.start,t)||
    !['practice','asked','pickup','shot'].includes(l.why)||!count(l.attempts,seq)||!count(l.hits,l.attempts)||
    !count(l.streak,l.hits)||!validateAssessment(w,l.assessment,t))return false
  const r=w.defs.get(l.host)?.resident,c=r?.courtMentor
  if(!c||!r?.returnItem||s.challenge&&s.challenge.id!==c.practice||
    !cause(l.cause,f=>f.type==='mentor.began'&&f.tick===l.start&&f.subject===l.host&&f.target==='player'&&
      f.data?.why===l.why&&f.data.practice===c.practice&&f.data.ring===c.ring&&f.data.ball===r.returnItem))return false
  for(const tick of [l.demo,l.obscured,l.interrupted])if(tick!==undefined&&!count(tick,t,l.start))return false
  const {last,flight}=l.assessment
  // Advice, direction and streaks must describe the same recorded attempt.
  if(!last&&(l.attempts||l.feedback!==undefined)||last&&(!l.attempts||last.made!==(l.streak>0)||
      !l.feedback||!cause(l.feedback,e=>e.type==='mentor.feedback'&&e.tick===last.tick&&
        e.subject===l.host&&e.target===last.ball&&e.cause===last.throwId&&e.data?.streak===l.streak&&
        e.data.hits===l.hits&&e.data.count===l.attempts&&e.data.ring===last.ring&&e.data.made===last.made&&
        e.data.verdict===last.verdict&&e.data.text===last.tip&&e.data.trend===last.trend&&
        e.data.side===last.side&&e.data.depth===last.depth&&e.data.contact===last.contact)))return false
  const same=(a:unknown,b:Vec)=>vec(a as Vec)&&dist(a as Vec,b)<1e-5
  for(const shot of [flight,last])if(shot&&(shot.ball!==r.returnItem||shot.ring!==c.ring||shot.releaseTick<l.start||
      !cause(shot.throwId,f=>f.tick===shot.releaseTick&&f.type==='grip.thrown'&&f.subject===shot.ball&&
        f.target===(shot.assisted?shot.ring:undefined)&&f.data?.charge===shot.charge&&
        same(f.data.at,shot.at)&&same(f.data.velocity,shot.velocity))))return false
  if(flight){
    const body=data.objects?.[flight.ball]
    // Before first contact the incoming velocity is the live one. After a
    // bank or rim bounce it deliberately retains the pre-impact direction.
    if(data.transient?.causes?.items?.[flight.ball]!==flight.throwId||last&&flight.releaseTick<=last.tick||
      s.actor.held===flight.ball||z.people[l.host]?.handling?.held||!same(body?.p,flight.previous)||
      !flight.sample&&(!same(body?.v,flight.incoming)||flight.peak[1]<flight.previous[1]))return false
  }
  return true
}

function transit(w:World,data:Save){
  const {tick:t,social}=data.state,z=social!,r=z.transit!,q=z.intro
  const g=w.society.games.get(r?.id)?.scrimmage
  if(!g||!fields(r,['id','mode','tick','members'])||!count(r.tick,t)||z.match||
    !['in','out'].includes(r.mode)||!record(r.members)||Object.keys(r.members).length!==players(g,true).length)return false
  if(r.mode==='in'){
    if(!q||q.id!==r.id||!(g.entrance&&r.tick===q.tick||r.tick===q.signal&&!q.partner))return false
  }else if(q?.signal!==undefined||q?.spawned!==undefined)return false
  const graph=transitGraph(g)
  let present=0
  for(const id of players(g,true)){
    const entry=r.members[id],expected=players(g,q?.extra).includes(id)
    if(!fields(entry,['active','path','blocked','node','exiting'])||typeof entry.active!=='boolean'||
      !Array.isArray(entry.path)||entry.path.length>graph.nodes.length||!count(entry.blocked,90))return false
    if(!entry.active){
      if(entry.path.length||entry.blocked||entry.node!==undefined||entry.exiting!==undefined||expected&&q?.spawned!==undefined)return false
      continue
    }
    if(!expected&&r.mode==='in'&&!entry.exiting)return false
    const person=z.people[id]
    if(entry.node!==undefined&&!count(entry.node,graph.nodes.length-1))return false
    if(entry.exiting!==undefined&&(!g.entrance||entry.exiting!==true||r.mode!=='in'||
      id===g.roster[0]||q?.spawned!==undefined))return false
    if(!onCourt(person.p,graph)||q?.spawned!==undefined&&!q.partner&&(entry.path.length>0||
      person.reason!=='lineup'||plane(person.p,g.nodes[q.relief?.out===id?sideline(g):g.spawns[g.roster.indexOf(id)+1]])>1.5))return false
    present++
    const seen=new Set<number>()
    if(entry.node!==undefined)seen.add(entry.node)
    for(const [i,node] of entry.path.entries()){
      const prev=i>0?entry.path[i-1]:entry.node
      if(!count(node,graph.nodes.length-1)||seen.has(node)||
        prev!==undefined&&!graph.edges.some(([x,y])=>x===prev&&y===node||x===node&&y===prev))return false
      seen.add(node)
    }
  }
  return r.mode==='in'||present>0
}

function match(w:World,data:Save,b:SoftMatch,cause:Cause,claimed:Set<string>,facts:Map<number,Fact>){
  const {tick:t,actor:a,social,challenge:c,devices}=data.state
  const g=w.society.games.get(b?.id)?.scrimmage
  if(!g||!fields(b,['id','cause','start','end','slots','score','shots','marker','away','call','relief'])||
    !c||c.id!==b.id||c.stage!==0||c.start!==b.start||!count(b.start,t)||b.end!==b.start+HZ*g.seconds||t>=b.end||
    !score(b.score,g.points-1)||c.count!==b.score[0]||!Array.isArray(b.slots)||b.slots.length!==4&&!(g.extra&&b.slots.length===6)||
    !record(b.shots)||!c.cause||c.cause>=b.cause||
    !cause(c.cause,f=>f.type==='activity.started'&&f.subject===b.id&&f.target==='player'&&f.tick===b.start)||
    !cause(b.cause,f=>f.type==='scrimmage.started'&&f.subject===b.id&&f.target==='player'&&f.cause===c.cause&&
      f.tick===b.start&&changed(f,b.relief)&&f.data?.seconds===g.seconds&&f.data?.points===g.points&&f.data?.extra===(b.slots.length===6?true:undefined)))return false
  if(!swap(w,social!,b.id,b.start,b.slots.length===6,b.relief))return false
  if(b.relief){
    const activity=facts.get(c.cause),assembly=facts.get(activity?.cause!),signal=facts.get(assembly?.cause!)
    if(assembly?.type!=='scrimmage.assembled'||signal?.type!=='scrimmage.signalled'||
       !rematched(facts,b.id,b.relief,signal.cause!))return false
  }
  const away=dist(a.p,g.nodes[g.spawns[0]])>28
  if(away!==(b.away!==undefined)||b.away!==undefined&&(!count(b.away,t,b.start)||t-b.away>HZ*1.3))return false

  // Check the registered lineup selected by the round's start event.
  const ids=['player',...lineup(g,b.slots.length===6,b.relief)],totals=[0,0],validNode=(n:number)=>count(n,g.nodes.length-1)
  const opponent=(i:number,key:string)=>ids.includes(key)&&teamAt(i)!==teamAt(ids.indexOf(key))
  let latest=-1
  for(const [i,v] of b.slots.entries()){
    if(!fields(v,['id','team','spent','throws','tags','next','tag','reload','fire','invulnerable','node','path',
        'target','blocked','plan','role','readyAt','order'])||v.id!==ids[i]||v.team!==teamAt(i)||v.role!==(i?'bot':'player')||
      !count(v.throws,t-b.start+1)||!count(v.tags,v.throws)||!count(v.next,t+Math.round(2.85*HZ),b.start)||
      !count(v.plan,t+245,b.start)||v.readyAt!==b.start+65+i*18||!count(v.blocked,14)||
      !validNode(v.node)||!Array.isArray(v.path)||v.path.length>=g.nodes.length||
      (v.fire!==undefined)!==(v.throws>0)||v.fire!==undefined&&!count(v.fire,t,b.start)||
      v.target!==undefined&&!opponent(i,v.target))return false
    if(v.tag===undefined){
      if(v.invulnerable!==0)return false
    }else{
      if(!count(v.tag,t,b.start)||v.invulnerable!==v.tag+Math.round(HZ*2.85)||!b.score[v.team==='jade'?1:0])return false
      latest=Math.max(latest,v.tag)
    }
    totals[v.team==='jade'?0:1]+=v.tags
    if(!i){
      if(v.order!==undefined||v.spent!==0||v.reload!==undefined||v.node!==g.spawns[0]||v.path.length||v.target!==undefined||v.blocked)return false
      continue
    }
    const order=v.order
    if(order!==undefined&&(!fields(order,['task','start','until','mark','arrived'])||
      !['check','watch','cross','shelter'].includes(order.task)||!count(order.start,t,b.start)||
      !count(order.until,order.start+5*HZ,order.start)||t-order.start>5*HZ+1||
      order.arrived!==undefined&&!count(order.arrived,t,order.start)||
      order.mark!==undefined&&(!vec(order.mark)||w.physics.outside(order.mark)||dist(order.mark,social!.people[v.id].p)>52)))return false
    const m=social!.people[v.id],kit=w.society.kit(v.id,social)
    if(!kit||!onCourt(m.p,g)||v.spent!==(m.spent??0)||!count(v.spent,capacity(kit))||
      v.reload!==undefined&&(!count(v.reload,t,b.start)||!v.spent||v.fire!==undefined&&v.reload-v.fire<=27)||
      m.seen&&!opponent(i,m.seen.id)||v.target!==undefined&&v.target!==m.seen?.id)return false
    let from=v.node
    const seen=new Set([from])
    for(const to of v.path){
      if(!validNode(to)||seen.has(to)||!g.edges.some(([x,y])=>x===from&&y===to||x===to&&y===from))return false
      seen.add(to)
      from=to
    }
  }
  if(totals[0]!==b.score[0]||totals[1]!==b.score[1]||!!(totals[0]+totals[1])!==(b.marker!==undefined))return false
  const mark=b.marker
  if(mark!==undefined){
    if(!fields(mark,['at','out','target'])||typeof mark.out!=='boolean'||latest!==mark.at||
      !b.slots.some(v=>v.id===mark.target&&v.tag===mark.at)||
      mark.out&&(!opponent(0,mark.target)||!b.slots[0].tags)||!mark.out&&opponent(0,mark.target)&&!b.slots.some(v=>v.team==='jade'&&v.role!=='player'&&v.tags>0))return false
  }

  if(b.call!==undefined){
    const call=b.call
    if(!fields(call,['who','tick','line','cause'])||!ids.slice(1).includes(call.who)||
      !count(call.tick,t,b.start)||typeof call.line!=='string'||!call.line||call.line.length>80||
      !cause(call.cause,f=>f.tick===call.tick&&f.subject===call.who&&f.type==='scrimmage.call'&&
        f.target===b.id&&f.data?.line===call.line))return false
  }
  const launches=new Set<number>()
  for(const [id,f] of Object.entries(b.shots)){
    if(!fields(f,['at','by','cause','index'])||!count(f.at,t,b.start)||t-f.at>HZ*1.54||
      !ids.includes(f.by)||claimed.has(id)||f.cause<=b.cause||launches.has(f.cause))return false
    const player=f.by==='player',slot=b.slots[ids.indexOf(f.by)]
    const carrier=id.slice(0,id.lastIndexOf('.soft.'))
    const tool=player?w.defs.get(carrier):w.society.kit(f.by,social)
    const used=player?devices?.[carrier]?.spent:slot.spent
    const index=Number(id.slice(carrier.length+6))
    const uses=player?devices?.[carrier]?.uses:slot.throws
    const body=data.objects?.[id]
    if(!body||!vec(body.p)||w.physics.stream&&!w.containsPin(body.p))return false
    if(!tool||carrier!==tool.id||!used||!uses||!count(index,Math.min(used,capacity(tool)),1)||
      id!==roundId(carrier,index-1)||!w.defs.get(id)?.tags?.includes('softRound')||
      !count(f.index,uses,1)||f.index!==uses-used+index||slot.fire===undefined||f.at>slot.fire||
      !cause(f.cause,e=>e.type===(player?'toy.launched':'scrimmage.launched')&&e.subject===(player?carrier:f.by)&&e.target===id&&
        e.tick===f.at&&e.data?.index===f.index&&vec(e.data.at as Vec)&&
        dist(body.p,e.data.at as Vec)<95&&(player||e.cause===b.cause)))return false
    launches.add(f.cause)
  }
  return true
}

/** Preflight on validateSave's private clone. The sole migration is a save
 * made before the community existed. Missing individual people, shots or
 * task state must not silently create replacements. */
export function validCommunity(w:World,data:Save){
  const {state:s,seq}=data,{tick:t,actor:a}=s
  const {rows,games}=w.society
  if(!rows.length)return s.social===undefined
  if(s.social===undefined)s.social=spawnSocial(rows)
  const z=s.social
  if(!fields(z,['people','thanks','reply','intro','match','result','transit','loan','coaching','errands','journal','contacts'])||!record(z.people)||!record(z.thanks)||
    Object.keys(z.people).length!==rows.length||[z.reply,z.intro,z.match].filter(v=>v!==undefined).length>1||
    (z.intro!==undefined||z.match!==undefined)&&(s.badminton!==undefined||z.result!==undefined)||
    !!(s.challenge&&games.has(s.challenge.id))!==(z.match!==undefined))return false

  // The journal is bounded. Check every retained cause against its actual
  // fact. Events that aged out may be absent, but cannot have future IDs.
  const parents=data.transient?.parents
  const log=Array.isArray(parents)&&parents.length<=256?parents:undefined
  const facts=new Map(log?.map(f=>[f?.id,f]))
  const cause:Cause=(id,test)=>{
    if(!count(id,seq,1))return false
    const f=facts.get(id)
    return f?test(f):log?.length===256||seq-id>=w.events.capacity
  }
  if(!validContacts(w,z,t,cause))return false
  if(z.coaching!==undefined&&!coaching(w,data,cause))return false
  const claimed=new Set<string>(),excursion=new Set<string>()
  if(!validJournal(w,data,facts,excursion))return false
  if(a.held)claimed.add(a.held)
  if(a.device?.offhand)claimed.add(a.device.offhand.id)
  for(const e of rows){
    if(!Object.hasOwn(z.people,e.id)||!person(w,data,e,z.people[e.id],cause,claimed,excursion.has(e.id)))return false
  }
  if(!validNotebook(w,data,facts,claimed))return false
  for(const [id,at] of Object.entries(z.thanks))
    if(!count(at,t)||!rows.some(e=>e.resident.offer===id))return false

  const r=z.reply
  if(r!==undefined&&r?.kind!=='story'){
    const resident=w.defs.get(r?.id)?.resident
    if(!resident||resident.kit||!fields(r,['id','tick','kind','line','cause','page','aside'])||!count(r.tick,t)||
      !count(r.line,resident.lines.length-1)||!['offer','thanks','hello'].includes(r.kind)||
      r.kind==='offer'&&(!resident.offer||s.challenge||s.badminton)||r.kind==='thanks'&&!resident.thanks||
      r.page!==undefined&&(r.kind!=='offer'||!['brief','again'].includes(r.page)||
        games.get(resident.offer!)?.scrimmage.host!==r.id||r.line!==0)||
      r.page==='again'&&(!z.result||z.result.reason!=='completed'||z.result.id!==resident.offer||
        z.result.at!==r.tick||t-r.tick>=rematchTicks||dist(a.p,games.get(resident.offer!)!.scrimmage.walk.at(-1)!)>=14)||
      !(r.kind==='offer'&&resident.inviteRange)&&t-r.tick>expires(r)||
      !cause(r.cause,f=>f.tick===r.tick&&f.subject===r.id&&f.target==='player'&&f.data?.page===r.page&&
        f.data?.topic===r.aside?.topic&&
        (f.type==='resident.invited'?r.kind==='offer':f.type==='resident.replied'&&f.data?.line===r.line)&&
        f.data?.offer===(r.kind==='offer'?resident.offer:undefined)))return false
  }
  if(z.loan!==undefined&&(z.match||z.intro||!validOffer(w,data,z.loan,cause,claimed)))return false
  const q=z.intro
  if(q!==undefined){
    const g=games.get(q?.id)?.scrimmage
    if(!g||!fields(q,['id','host','tick','cause','walk','guide','skip','arrived','spawned','from','cover','signal','signalCause','handoff','assemblyCause','partner','extra','relief'])||
      q.extra!==undefined&&(!g.extra||q.extra!==true)||
      !swap(w,z,q.id,q.tick,!!q.extra,q.relief)||q.relief&&!rematched(facts,q.id,q.relief,q.cause)||
      q.host!==g.host||s.challenge||!count(q.tick,t)||!vec(q.from)||w.physics.outside(q.from)||
      !count(q.walk,g.walk.length)||!count(q.guide,g.guide.length)||q.skip!==undefined&&typeof q.skip!=='boolean'||
      dist(a.p,g.walk.at(-1)!)>28.25&&dist(a.p,q.from)>18.25||
      !cause(q.cause,f=>f.tick===q.tick&&f.type==='scrimmage.accepted'&&
        f.subject===q.id&&f.target===q.host&&changed(f,q.relief)&&f.data?.extra===q.extra&&vec(f.data?.at as Vec)&&dist(q.from,f.data!.at as Vec)<.001))return false
    if(q.partner!==undefined){
      const contact=q.partner,id=g.roster[0]
      if(!g.entrance||!fields(contact,['tick','cause','node'])||!count(contact.tick,t,q.tick)||
         !g.entrance.meet.includes(contact.node)||q.handoff||z.transit?.mode!=='in'||
         !z.transit.members?.[id]?.active||z.people[id].wave!==contact.tick||contact.cause<=q.cause||
         !cause(contact.cause,f=>f.type==='scrimmage.partner'&&f.subject===q.id&&f.target===id&&
           f.tick===contact.tick&&f.cause===q.cause&&f.data?.node===contact.node&&
           vec(f.data?.at as Vec)&&plane(f.data!.at as Vec,g.nodes[contact.node])<1.32))return false
    }
    if(q.handoff!==undefined&&(q.arrived!==undefined||q.spawned!==undefined||q.cover!==undefined||
       q.signal!==undefined||!validOffer(w,data,q.handoff,cause,claimed)))return false
    if(q.arrived!==undefined&&!count(q.arrived,t,q.tick)||
      q.cover!==undefined&&(q.arrived===undefined||!coverNodes(g).includes(q.cover)))return false
    if(q.signal===undefined){
      if(q.signalCause!==undefined||q.assemblyCause!==undefined||q.cover!==undefined&&(!a.grounded||plane(a.p,g.nodes[q.cover])>coverRadius||
        Math.abs(a.p[1]-g.nodes[q.cover][1])>=.52))return false
      // A save made during the older 111-tick lineup has no signal.
      if(q.spawned!==undefined&&(q.arrived===undefined||q.spawned!==q.arrived+21||q.spawned>t||
        t-q.spawned>=111||q.cover!==undefined||z.transit!==undefined||
        g.roster.some((id,i)=>dist(z.people[id].p,g.nodes[g.spawns[i+1]])>.001)))return false
    }else{
      const point=q.cover===undefined?undefined:g.nodes[q.cover],assembled=q.assemblyCause
      if(!point||q.arrived===undefined||!count(q.signal,t,q.arrived)||
        q.signalCause===undefined||q.signalCause<=q.cause||z.transit?.mode!=='in'||
        !cause(q.signalCause,f=>f.type==='scrimmage.signalled'&&f.subject===q.id&&f.target===q.host&&
          f.tick===q.signal&&f.cause===q.cause&&f.data?.node===q.cover&&f.data?.word===call&&
          vec(f.data.at as Vec)&&plane(f.data.at as Vec,point)<=coverRadius&&
          Math.abs((f.data.at as Vec)[1]-point[1])<.52))return false
      if(q.spawned===undefined&&assembled!==undefined)return false
      if(q.spawned!==undefined&&(!count(q.spawned,t,q.signal)||assembled===undefined||assembled<=q.signalCause||
        !cause(assembled,f=>f.type==='scrimmage.assembled'&&f.tick===q.spawned&&
          f.subject===q.id&&f.target==='player'&&f.cause===q.signalCause&&
          vec(f.data?.at as Vec)&&Array.isArray(f.data?.members)&&
          f.data.members.length===players(g,q.extra).length&&f.data.members.every((id,i)=>id===lineup(g,q.extra,q.relief)[i]))))return false
    }
  }
  if(z.transit!==undefined&&!transit(w,data))return false
  if(z.match!==undefined&&!match(w,data,z.match,cause,claimed,facts))return false
  const result=z.result
  if(result!==undefined){
    const g=games.get(result?.id)?.scrimmage
    if(!g||!fields(result,['id','at','score','seconds','reason','tags','winner','cause','relief'])||!count(result.at,t)||
      !count(result.seconds,g.seconds)||result.seconds>Math.round(result.at/HZ)||
      !score(result.score,g.points)||!count(result.tags,result.score[0])||
      !['completed','cancelled'].includes(result.reason))return false
    if(result.relief!==undefined&&(result.cause===undefined||
      !swap(w,z,result.id,result.at,result.relief?.out===g.extra?.roster[0],result.relief)))return false
    if(result.cause!==undefined&&(!promise(w,z,result.id)||!cause(result.cause,f=>f.type==='scrimmage.finished'&&
      f.subject===result.id&&f.target==='player'&&f.tick===result.at&&changed(f,result.relief)&&f.data?.reason===result.reason&&
      f.data.jade===result.score[0]&&f.data.amber===result.score[1]&&f.data.seconds===result.seconds&&f.data.winner===result.winner)))return false
    const [jade,amber]=result.score
    if(result.winner!==(jade===amber?'draw':jade>amber?'jade':'amber')||Math.min(jade,amber)>=g.points||
      (Math.max(jade,amber)===g.points?result.reason!=='completed':result.reason==='completed'&&result.seconds<g.seconds))return false
  }
  return true
}

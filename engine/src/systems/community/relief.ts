// SPDX-License-Identifier: MIT
import {stature} from './stature'
import {approach,dist,plane,zero} from '../../kernel/math'
import {DT} from '../../kernel/protocol'
import type {World} from '../../kernel/world'
import {advance,decide,face,project} from './motion'
import {matchGraph,routes} from './routes'
import type {Emit,MatchDefinition,Person,Relief,Social} from './state'

type Court=MatchDefinition['scrimmage']

/** Read the journal being validated, never the live save it may replace.
 * A pending choice, another ending, or a promise made at another venue
 * confers no right to play. The story compiler binds the speaker to host. */
export function promise(w:World,s:Social,id:string){
  if(!s.journal)return
  for(const [key,j] of Object.entries(s.journal.chapters)){
    const topic=w.society.stories.scenes.get(key)?.story.topic
    if(topic?.activity===id&&topic.relief&&j.page===topic.relief&&j.finished!==undefined&&j.receipt)return j
  }
}
export const incoming=(g:Court,extra:boolean,receipt:number):Relief=>
  ({in:g.host,out:(extra&&g.extra?g.extra:g).roster[0],receipt})
// Flat values are usable by rules' where filters as well as Agent clients.
export const change=(r?:Relief)=>r&&{substitute:r.in,replaced:r.out,receipt:r.receipt}

export function borrow(s:Social,from:string,to:string){
  const donor=s.people[from],receiver=s.people[to]
  if(donor.spent!==undefined)receiver.spent=donor.spent
  else delete receiver.spent
  delete donor.spent
  for(const m of [donor,receiver]){
    delete m.seen;delete m.heard;delete m.retreat;delete m.wave
    m.crouch=0;m.headYaw=0;m.pitch=0;m.v=zero()
  }
}

const positions=new WeakMap<Court,number>()
/** The registration guide already ends beside the court. Bring the
 * outgoing runner to the adjacent mark instead of sending them to the
 * opposite wing with a toy that is about to change hands. */
export function sideline(g:Court){
  const cached=positions.get(g)
  if(cached!==undefined)return cached
  const spot=g.guide.at(-1)!,nodes=g.nodes
  let chosen=g.spawns[0],cost=Infinity
  for(const [i,p] of nodes.entries()){
    if(g.entrance?.outside.includes(i))continue
    const d=dist(p,spot),score=d<.58?d+1.64:d
    if(score<cost){cost=score;chosen=i}
  }
  positions.set(g,chosen)
  return chosen
}

export function closest(g:Court,m:Person){
  let best=g.spawns[0],distance=Infinity
  for(const [i,p] of g.nodes.entries()){
    if(g.entrance?.outside.includes(i))continue
    const gap=dist(p,m.p)
    if(gap<distance){distance=gap;best=i}
  }
  return best
}

const costs=new WeakMap<Court,number[]>()
/** A finished round can leave its host well beyond the front columns.
 * Return via reachable game lanes. The short leg is kept in the resident's
 * existing movement state, so a restore or immediate replay can't warp
 * the body back to the entrance, or leave a second body at the desk. */
export function returnToDuty(w:World,g:Court,m:Person,emit:Emit){
  const id=g.host,t=w.state.tick,p=w.physics,goal=g.guide.at(-1)!
  const ignore=[id],height=stature(w,id,m)
  p.ensure(m.p)
  const d=plane(m.p,goal)
  if(d<.107||d<1.19&&p.standBlocker(goal,ignore,.094,0,height)){
    const q=w.state.social!.intro
    if(q?.host===id)q.guide=g.guide.length
    delete m.homeward;delete m.retreat
    return false
  }
  const leg=m.retreat
  if(!leg||t>=leg.until||plane(m.p,leg.p)<.08){
    delete m.retreat
    const graph=matchGraph(g)
    let cost=costs.get(g)
    if(!cost){cost=routes(graph,sideline(g),()=>0).cost;costs.set(g,cost)}
    const options=graph.nodes.map((at,i)=>{
      const d=dist(at,m.p)
      return {at,d,score:cost![i]+d}
    }).filter(v=>v.d>.12&&v.d<4.65&&Number.isFinite(v.score)).sort((a,b)=>a.score-b.score)
    const next=dist(m.p,goal)<4.65&&!p.traceWalk(m.p,goal,ignore,height)?{at:goal}:
      options.find(v=>!p.traceWalk(m.p,v.at,ignore,height))
    if(next)m.retreat={p:[...next.at],until:t+90}
  }
  decide(m,id,t,'stroll','back-on-duty',emit,undefined,m.homeward)
  m.pitch=approach(m.pitch,0,2*DT)
  if(m.retreat){
    if(!advance(w,id,m,m.retreat.p,2.51,{run:true,slide:true}))delete m.retreat
  }else{
    m.v=zero();face(m,goal)
  }
  project(w,id,m)
  return true
}

// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {enterWorld} from '../src/app/entry'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {radiusOf,roundId} from '../src/content/loads'
import type {Vec} from '../src/content/schema'
import {delta,dist,dot,forward,look,plane,right,vadd,yawQ,zero} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import {HZ} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {bench} from '../src/systems/community/arrival'
import {arrive,depart,play,release,start} from '../src/systems/community/game'
import {atHeight,projectHeight} from '../src/systems/community/motion'
import {stature} from '../src/systems/community/stature'
import {matchGraph,routes,transitGraph} from '../src/systems/community/routes'
import type {Emit,Intro} from '../src/systems/community/state'
import {releaseAt} from '../src/systems/handheld'
import {placeHandPose} from '../src/systems/handPose'
import {carryPose} from '../src/systems/toolPose'

await ready()
const campus=compile(loadSources('campus'),'campus')
function court(position=6){
  const w=new World(campus)
  enterWorld(w,'dorm')
  const p=w.physics,game=w.society.games.get('town.round')!,g=game.scrimmage,s=w.state.social!
  const a=w.actor
  a.p=[...g.nodes[position]];a.yaw=look(a.p,g.nodes[21]);a.pitch=-.1;p.place(a.p)
  s.people[g.host].p=[...g.guide.at(-1)!]
  p.warp(g.host,s.people[g.host].p,yawQ(0))
  const graph=transitGraph(g)
  for(const node of graph.nodes)p.ensure(node)
  const emit:Emit=(type,subject,target,data,cause)=>w.events.emit({type,subject,target,data,cause,tick:w.state.tick,origin:'system'})
  const step=()=>{p.step(()=>{});w.state.tick++}
  step()
  const q:Intro={id:game.id,host:g.host,tick:w.state.tick,walk:0,guide:0,from:[...a.p],
    signal:w.state.tick,cause:emit('scrimmage.accepted',game.id).id}
  return {w,p,game,g,s,a,emit,q,graph,step}
}

test('scrimmage / both approaches carry a walking capsule in both directions on the campus terrain',t=>{
  const {p,w,g,graph}=court()
  t.after(()=>w.dispose())
  const entry=g.entrance!,match=matchGraph(g)
  assert.equal(graph.nodes,match.nodes)
  assert(graph.edges.length>match.edges.length)
  const field=routes(match,g.spawns[0],()=>0),walk=routes(graph,g.spawns[0],()=>0)
  for(const i of graph.nodes.keys()){
    assert(Number.isFinite(walk.cost[i]))
    assert.equal(Number.isFinite(field.cost[i]),!entry.outside.includes(i))
  }
  const skip=['player',g.host,...g.roster]
  for(const [i,j] of graph.edges)for(const [a,b] of [[i,j],[j,i]]){
    const from=graph.nodes[a],to=graph.nodes[b],steps=Math.ceil(dist(from,to)/.06)
    assert.equal(p.traceWalk(from,to,skip),null,'blocked edge '+a+' → '+b)
    let y=from[1]
    for(let n=0;n<=steps;n++){
      const foot=vadd(from,delta(to,from),n/steps)
      foot[1]=y
      const floor=p.support(foot,.24,.31,skip)
      assert(floor)
      foot[1]=y=floor.y+.014
      assert.equal(p.standBlocker(foot,skip,.094),null)
    }
    assert(Math.abs(y-to[1])<.04)
  }
})

/** A separate witness from the player's eye and the actual clipped
 * third-person camera. Ignore bodies, so nobody can hide behind a friend. */
function behindWall(w:World,at:Vec){
  const p=w.physics,a=w.actor,pivot=atHeight(a.p,1.42)
  const eyes=[atHeight(a.p,1.66),atHeight(a.p,1.02)]
  for(const zoom of [3,5.25]){
    const goal=vadd(vadd(pivot,right(a.yaw),.24),forward(a.yaw,a.pitch-.205),-zoom)
    const wall=p.cast(pivot,goal,.185,[],true)
    eyes.push(wall?vadd(pivot,delta(goal,pivot),Math.max(0,wall.distance-.055)/dist(pivot,goal)):goal)
  }
  for(const eye of eyes)for(const y of [.08,1.1,1.86])for(const width of [-.41,0,.41])
    assert(p.cast(eye,vadd(atHeight(at,y),right(look(eye,at)),width),.004,[],true),'visible change in membership')
}

test('scrimmage / join, interrupt, turn back and leave on foot, even when the spectator occupies a waypoint',t=>{
  for(const node of [6,15]){
    const {p,w,s,g,emit,q,game,step}=court(node)
    t.after(()=>w.dispose())
    const active=new Set<string>(),appeared=new Set<string>(),left=new Set<string>()
    let longest=0
    function walk(join:boolean,limit:number){
      let done=false
      for(let n=0;n<limit&&!done;n++){
        const before=g.roster.map(id=>s.people[id].p)
        done=join?arrive(w,game,q,emit):depart(w,game,emit)
        for(const [i,id] of g.roster.entries()){
          const m=s.people[id],isPresent=p.object(id).isEnabled()
          assert.equal(isPresent,!!s.transit?.members[id].active)
          if(isPresent!==active.has(id)){
            behindWall(w,m.p)
            if(isPresent){active.add(id);appeared.add(id)}
            else{active.delete(id);left.add(id)}
          }else if(isPresent){
            const stride=plane(m.p,before[i])
            assert(stride<3.8/HZ)
            if(stride>1e-5)assert(dot(delta(m.p,before[i]),forward(m.yaw))>0)
            longest=Math.max(longest,stride)
          }
        }
        step()
      }
      return done
    }
    assert(!walk(true,420))
    assert.deepEqual([...active],[g.roster[0]])
    assert(!walk(false,98))
    assert.deepEqual([...active],[g.roster[0]])
    q.tick=q.signal=w.state.tick
    assert(walk(true,1550))
    assert.deepEqual([...appeared],g.roster)
    assert(q.partner&&q.partner.tick+1.5*HZ<w.state.tick)
    const rivals=g.roster.slice(1).map(id=>s.people[id].p)
    for(const [i,at] of rivals.entries()){
      const start=g.entrance!.wings[i].path[0]
      assert(plane(at,g.nodes[start])<3)
      assert(plane(at,g.nodes[g.spawns[0]])>16)
      assert.equal(s.transit!.members[g.roster[i+1]].node,start)
    }
    assert(plane(...rivals as [Vec,Vec])>7)
    assert(walk(false,1750))
    assert.equal(left.size,3)
    assert(!s.transit&&longest>.032)
  }
})

test('scrimmage / a visible opponent does not authorize fire through a column or a teammate',t=>{
  const {w,p,g,game,s,emit,q,step}=court()
  t.after(()=>w.dispose())
  const [id,target]=g.roster,m=s.people[id],e=w.society.kits.get(id)!
  m.p=[...g.nodes[3]];m.p[0]+=.2;m.p[1]=p.support(m.p)!.y+.014
  const to=s.people[target].p=[...g.nodes[19]] as Vec
  m.yaw=look(m.p,to)+Math.atan2(.186,plane(g.nodes[3],to))-.02
  bench(w,s,id,true);bench(w,s,target,true)
  step()
  start(w,game,q.cause,emit)
  const b=s.match!,slot=b.slots[1]
  slot.target=target;slot.next=w.state.tick
  const at=atHeight(to,1.14)
  assert(!p.cast(atHeight(m.p,1.53),at,.015,[id,target]))
  const pose=placeHandPose(carryPose(e,'right',false,0,10,1,0),m.p,m.yaw)
  const shot=releaseAt(p,e,0,pose.p,pose.q)
  assert(shot.start)
  assert(p.cast(shot.start,at,radiusOf(e)+.004,[id,target],true))
  assert(!release(w,b,slot,e,m,emit))
  slot.target='player'
  assert(!release(w,b,slot,e,m,emit))
  // Clear lane except for the player's capsule halfway along it.
  m.p=[...g.nodes[10]]
  s.people[target].p=[...g.nodes[16]]
  m.yaw=look(m.p,s.people[target].p)
  slot.target=target
  bench(w,s,id,true);bench(w,s,target,true)
  w.actor.p=[...g.nodes[1]];p.place(w.actor.p);step()
  assert(!release(w,b,slot,e,m,emit))
  assert.equal(slot.throws,0)
  assert(p.stored.has(roundId(id,0)))
  w.actor.p=[...g.nodes[6]];p.place(w.actor.p);step()
  assert(release(w,b,slot,e,m,emit))
  assert(!p.stored.has(roundId(id,0)))
})

test('scrimmage / crouching lowers the hit volume without lifting feet and firing requires a planted aim',t=>{
  const {w,p,g,game,s,emit,q,step}=court()
  t.after(()=>w.dispose())
  for(const [i,id] of g.roster.entries()){
    const m=s.people[id]
    m.p=[...g.nodes[g.spawns[i+1]]];m.v=zero();m.yaw=look(m.p,w.actor.p)
    bench(w,s,id,true)
  }
  step()
  const id=g.roster[0],m=s.people[id],c=p.object(id).collider(0)
  const bottom=()=>c.translation().y-c.halfHeight()-c.radius()
  const sole=bottom(),top=c.translation().y+c.halfHeight()+c.radius()
  m.crouch=1;projectHeight(w,id,m);step()
  assert(Math.abs(bottom()-sole)<.0001)
  assert(Math.abs(c.translation().y+c.halfHeight()+c.radius()-top+.35*((stature(w,id)??1.76)/1.76))<.0001)
  start(w,game,q.cause,emit)
  const b=s.match!,fired=new Set<string>()
  let cover=0,glances=0
  for(let n=0;n<315;n++){
    for(const [i,key] of g.roster.entries()){
      const slot=b.slots[i+1],actor=s.people[key]
      play(w,game,b,slot,i+1,w.society.kits.get(key)!,emit)
      if(slot.fire===w.state.tick){
        assert.equal(actor.reason,'sight')
        assert(w.state.tick-actor.since>=25)
        assert.deepEqual(actor.v,zero())
        assert((actor.crouch??0)<.13)
        assert.notEqual(b.slots.find(r=>r.id===slot.target)?.team,slot.team)
        fired.add(key)
      }
      if(actor.intent==='cover')cover++
      if(Math.abs(actor.headYaw??0)>.27)glances++
      const pace=Math.hypot(...actor.v)
      if(pace>.01&&dot(actor.v,forward(actor.yaw))<=0){
        // A cross-step must preserve a genuine recent sight line. A
        // backwards run to an unrelated waypoint would fail here.
        assert(actor.seen&&w.state.tick-actor.seen.tick<HZ)
        assert(actor.intent==='cover'||actor.intent==='search')
        assert(Math.cos(actor.yaw-look(actor.p,actor.seen.at))>.75)
        assert(pace<2.5)
      }
    }
    step()
  }
  assert.equal(fired.size,3)
  assert(cover>60&&glances>40)
})

test('scrimmage / tall and short shooters hit the opposite stature from the real unscaled short and long muzzles',()=>{
  for(const index of [1,2])for(const [cm,opponent] of [[145,205],[205,145]]){
    const {w,p,g,game,s,emit,q}=court()
    try{
      w.state.tick=400
      start(w,game,q.cause,emit)
      const b=s.match!,slot=b.slots[index],id=slot.id,target=b.slots[index===1?2:1].id
      const m=s.people[id],peer=s.people[target],kit=w.society.kits.get(id)!
      m.p=[...g.nodes[10]]
      peer.p=vadd(m.p,forward(look(m.p,g.nodes[16])),3.25)
      peer.p[1]=p.support(peer.p)!.y+.014
      Object.assign(m,{appearance:{height:cm}})
      Object.assign(peer,{appearance:{height:opponent}})
      m.yaw=look(m.p,peer.p)
      bench(w,s,id,true);bench(w,s,target,true);p.step(()=>{})
      slot.target=target;slot.next=432;slot.readyAt=400;slot.plan=500;slot.node=10
      m.seen={id:target,tick:400,at:[...peer.p]}
      const pellet=roundId(kit.id,0)
      let fired=false,hit=false
      for(let i=0;i<92&&!hit;i++){
        if(!fired)play(w,game,b,slot,index,kit,emit)
        const event=w.events.flush().find(f=>f.type==='scrimmage.launched')
        if(event){
          fired=true
          const hand=carryPose(kit,'right',false,m.pitch,10,1,0)
          hand.p[1]*=cm/176
          const pose=placeHandPose(hand,m.p,m.yaw)
          const expected=releaseAt(p,kit,0,pose.p,pose.q,id)
          assert(expected.start)
          assert(dist(expected.start,event.data!.at as Vec)<.0001)
          assert(dist(expected.velocity,event.data!.velocity as Vec)<.0001)
          assert(cm===145?m.pitch>0:m.pitch<0)
        }
        p.step((a,b)=>{if(a===target&&b===pellet||a===pellet&&b===target)hit=true})
        w.state.tick++
      }
      assert(fired&&hit,id+' at '+cm+' cm')
    }finally{w.dispose()}
  }
})

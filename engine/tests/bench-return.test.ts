// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {dist,plane,wave} from '../src/kernel/math'
import {HZ} from '../src/kernel/protocol'
import {ready} from '../src/kernel/physics'
import {cueFor} from '../src/systems/acoustics'
import {World} from '../src/kernel/world'
import {benchDuration,benchMotion,entryMotion,receivingSpot} from '../src/systems/benchReturn'

await ready()
const campus=compile(loadSources('campus'),'campus')
const courtId='sport.bird.4'
function invite(){
  const w=new World(campus)
  w.run({type:'travel',id:courtId})
  w.advance(10)
  w.run({type:'badminton',op:'invite'})
  assert.equal(w.state.badminton?.phase,'invite')
  return w
}
const accept=(w:World)=>w.run({type:'badminton',op:'start',level:'friendly'})
const quit=(w:World)=>w.run({type:'cancel'})
test('the partner plants alternate feet on the hall surface, including after a saved return',()=>{
  const w=invite()
  try{
    const partner=w.singlesHost!.court!.partner!.id
    const record=(ticks:number)=>{
      const marks:{foot:unknown;at:Vec;tick:number}[]=[]
      for(let i=0;i<ticks;i++){
        for(const e of w.step()){
          if(e.type!=='resident.footstep'||e.subject!==partner)continue
          const at=e.data!.at as Vec
          assert.equal(e.target,'sport.bird.floor')
          assert(Math.abs(at[1]-w.singlesHost!.court!.center[1])<.04)
          const b=w.state.badminton,r=w.state.benchReturn
          const root=b?.opponent.p??benchMotion(r!,w.singlesSeat!,w.state.tick).p
          assert(plane(root,at)<.1)
          assert(e.cause===(b?.cause??r?.cause))
          assert(cueFor(w,e)?.sole,'an audible footfall should use the regular shoe mixer')
          marks.push({foot:e.data!.foot,at,tick:e.tick})
        }
      }
      return marks
    }
    assert.deepEqual(record(90),[],'no footsteps while drinking or talking')
    accept(w)
    assert.deepEqual(record(100),[],'standing is not a walking step')
    const approach=record(348)
    const planted=(rows:typeof approach)=>{
      assert(rows.length>=4&&rows.length<14,'walk contacts: '+rows.length)
      for(let i=1;i<rows.length;i++){
        assert.notEqual(rows[i].foot,rows[i-1].foot)
        assert(rows[i].tick-rows[i-1].tick>22)
      }
    }
    planted(approach)
    assert.deepEqual(record(120),[],'no walking sounds in the receiving pose')
    quit(w)
    record(84)
    const saved=structuredClone(w.save())
    const returning=record(470)
    planted(returning)
    assert(!w.state.benchReturn)
    w.resume(structuredClone(saved))
    assert.deepEqual(record(470),returning,'return cadence survives a reload')
    saved.state.benchReturn!.stride=1
    assert.throws(()=>w.load(saved),/invalid-bench-return/)
  }finally{w.dispose()}
})

function seatedAgain(w:World){
  const seat=w.singlesSeat!,r=w.state.benchReturn!
  assert(r&&!w.state.badminton&&!w.seatChoice(seat.slot))
  const length=benchDuration(r,seat)
  let prev=benchMotion(r,seat,r.since)
  assert(dist(prev.p,r.from)<.001)
  let count=0
  for(let n=1;n<=length;n++){
    const m=benchMotion(r,seat,r.since+n)
    assert(dist(m.p,prev.p)<.025,'no skipped steps')
    assert(Math.abs(wave(m.yaw-prev.yaw))<.118,'no spin')
    assert(m.p[0]>=w.singlesHost!.court!.center[0],'stay on own half')
    if(m.speed>0)assert(w.physics.canStand([m.p[0],m.p[1]+.026,m.p[2]]),'walkable return lane')
    prev=m
    for(const e of w.step())if(e.type==='badminton.returned'){
      assert.equal(e.cause,r.cause);assert.equal(e.data?.seat,seat.slot)
      count++
    }
    if(n===Math.floor(length/2)){
      const saved=structuredClone(w.save())
      w.resume(saved)
      assert.deepEqual(w.state.benchReturn,r)
      saved.state.benchReturn!.from[0]+=40
      assert.throws(()=>w.load(saved),/invalid-bench-return/)
      assert.deepEqual(w.state.benchReturn,r)
    }
  }
  assert.deepEqual(prev.p,seat.p)
  assert.equal(prev.contact,1);assert.equal(prev.stowed,1)
  assert.equal(count,r.declined?0:1);assert(!w.state.benchReturn)
  assert(!w.seatChoice(seat.slot))
}
test('declining a conversation, rising, turning or leaving mid-stride all keep the reserved bench',()=>{
  const w=invite()
  try{
    const waiting=w.save()
    quit(w)
    assert(w.state.benchReturn?.declined)
    seatedAgain(w)
    for(const age of [2,48,86,116,210,402]){
      w.load(waiting);accept(w);w.advance(age)
      const pos=[...w.state.badminton!.opponent.p] as Vec
      assert.equal(w.state.badminton!.phase,'entering')
      quit(w)
      assert(dist(pos,w.state.benchReturn!.from)<.026)
      seatedAgain(w)
    }
  }finally{w.dispose()}
})

test('the player rounds a solid post and the partner walks from the bench before serving, also after a reload',()=>{
  const w=invite()
  try{
    const at=w.events.seq,seat=w.singlesSeat!,entry=[...w.actor.p] as Vec
    accept(w)
    const opts=w.state.badminton!,center=opts.center
    assert(opts.entry);assert(!opts.ready)
    let prev=[...seat.p] as Vec
    let byPost=0
    for(let i=0;i<550;i++){
      const b=w.state.badminton!
      if(!b.entry)break
      assert(!b.ready)
      assert(dist(prev,b.opponent.p)<.025)
      const motion=entryMotion(b.entry,seat,center,w.state.tick-b.since)
      assert.deepEqual(motion.p,b.opponent.p)
      if(motion.speed>0)assert(w.physics.canStand([motion.p[0],motion.p[1]+.026,motion.p[2]]))
      if(Math.abs(w.actor.p[0]-center[0])<.4){
        assert(Math.abs(w.actor.p[2]-center[2])>3.49);byPost++
      }
      assert(plane(w.actor.p,b.opponent.p)>.72)
      const before=[...w.actor.p] as Vec
      prev=b.opponent.p
      if(i===46||i===217){
        const saved=structuredClone(w.save())
        w.resume(saved)
        saved.state.badminton!.opponent.p[2]+=1
        assert.throws(()=>w.load(saved),/invalid-court-entry/)
      }
      w.step()
      assert(dist(before,w.actor.p)<.065)
    }
    const b=w.state.badminton!
    assert(b.ready&&b.phase==='serve'&&byPost>8)
    assert.deepEqual(b.opponent.p,receivingSpot(center))
    assert(plane(w.actor.p,entry)>10)
    assert(Math.abs(w.actor.p[0]-center[0]+4.35)<.06)
    const events=w.events.since(at).events
    assert(!events.some(e=>e.type==='actor.travelled'||e.type==='actor.blocked'))
    assert(events.some(e=>e.type==='actor.footstep'))
    assert.equal(events.filter(e=>e.type==='badminton.ready'&&e.cause===opts.cause).length,1)
    w.run({type:'swing',shot:'clear'});w.advance(55)
    assert.equal(w.state.badminton?.phase,'flight')
    quit(w)
    seatedAgain(w)
  }finally{w.dispose()}
})

test('a five-point game ends at the real last position, the next game starts there, leaving keeps the way out',()=>{
  const w=invite()
  try{
    const outside=w.actor.returnPoint
    accept(w)
    for(let i=0;i<90*HZ;i++){
      const b=w.state.badminton!
      if(b.phase==='finished')break
      if(b.phase==='serve'&&b.ready)w.request({type:'swing',shot:'clear'},'agent')
      w.step()
    }
    const last=w.state.badminton!
    assert.equal(last.phase,'finished')
    assert(last.score.includes(5))
    const replay=w.save()
    accept(w)
    assert.deepEqual(w.state.badminton!.entry?.rematch,last.opponent.p)
    w.advance(480)
    assert(w.state.badminton?.ready)
    assert.deepEqual(w.actor.returnPoint,outside)
    w.resume(replay)
    quit(w);assert.deepEqual(w.state.benchReturn?.from,last.opponent.p)
    seatedAgain(w)
    w.run({type:'back'})
    assert(plane(w.actor.p,outside!.p)<.05)
  }finally{w.dispose()}
})

test('outdoor directions stop at the lobby, an explicit transfer completes the mark, the return route rounds the post',()=>{
  const w=new World(campus)
  try{
    w.advance(10)
    const path=w.space.route({id:courtId},'walk')
    const lobby=w.defs.get('arena.point.lobby')!.p
    assert(path.reachable&&path.arrival)
    assert.equal(path.transfer?.destination,courtId)
    assert(plane(lobby,path.arrival)<.1)
    assert(!w.space.progress(path,lobby).arrived)
    assert(!w.space.arrived(courtId,lobby))
    w.run({type:'travel',id:'arena.point.lobby'})
    w.advance(12)
    assert(!w.floorTransfer)
    const cause=w.run({type:'mark',id:courtId}).find(e=>e.type==='navigation.marked')!.id
    w.advance(18)
    const link=()=>w.floorTransfer
    assert.equal(link()?.id,courtId)
    const events=w.run({type:'travel',id:link()!.id})
    assert(events.some(e=>e.type==='navigation.arrived'&&e.cause===cause))
    w.advance(15)
    assert(!link()&&!w.actor.destination&&w.courtPartner)
    w.run({type:'badminton',op:'invite'})
    accept(w);w.advance(480);quit(w)
    const here=w.space.route({id:courtId},'walk')
    assert(here.reachable&&!here.transfer,JSON.stringify(here.reasons))
    assert(here.points.length>=4)
    assert(plane(here.arrival!,w.defs.get(courtId)!.p)<.05)
    w.run({type:'back'})
    assert(plane(w.actor.p,lobby)<.05)
  }finally{w.dispose()}
})

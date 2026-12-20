// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Fact} from '../src/kernel/events'
import {look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {assess,createAssessment,validateAssessment,type ShotReport} from '../src/systems/courtMentor/assessment'

await ready()
const campus=compile(loadSources(),'campus')
const east='arena.hoop.east',west='arena.hoop.west'
const options={balls:['sport.second','sport.ball'],rings:[east,west]}

function court(drill='sport.sprint'){
  const w=new World(campus)
  function run(cmd:Cmd,n=1){
    const events=w.run(cmd,'player')
    assert.ok(!events.some(e=>e.type==='command.rejected'),JSON.stringify(events))
    if(n>1)w.advance(n-1)
  }
  run({type:'travel',id:'arena.point.court'},8)
  run({type:'action',id:drill},46)
  const a=w.actor,ball=a.held!,ring=w.shot(.6,true)!.target!,state=createAssessment()
  const face=(turn=0,pitch=.19)=>run({type:'look',yaw:look(a.p,w.position(ring))+turn,pitch},32)
  function attempt(charge:number,assist=true,observe?:(batch:Fact[])=>void){
    w.request({type:'throw',charge,assist},'player')
    const reports:ShotReport[]=[],events:Fact[]=[]
    for(let i=0;i<202;i++){
      const batch=w.step()
      events.push(...batch)
      const s=assess(w,state,batch,options)
      if(s)reports.push(s)
      observe?.(batch)
    }
    const thrown=events.find(e=>e.type==='grip.thrown'&&e.subject===ball)!
    assert.ok(thrown)
    assert.ok(validateAssessment(w,state))
    assert.ok(!state.flight&&reports.length<=1)
    const result=reports[0]
    if(result){
      const scored=events.find(e=>e.type==='ring.scored'&&e.subject===ball&&e.cause===thrown.id)
      assert.equal(result.made,!!scored)
      if(scored)assert.equal(result.tick,scored.tick)
      assert.equal(result.throwId,thrown.id)
      assert.equal(result.releaseTick,thrown.tick)
      assert.equal(result.ring,ring)
      assert.deepEqual(result.velocity,thrown.data?.velocity)
    }
    return result
  }
  return {w,run,ball,ring,state,face,attempt}
}

test('a long bank miss stays long after rebounding short, and only a credited basket counts',()=>{
  const {w,attempt,ring}=court()
  try{
    const short=attempt(.22),rim=attempt(.4),rattle=attempt(.43)
    assert.equal(short.verdict,'short')
    assert.ok(short.depth<-.8&&Math.abs(short.side)<.04)
    assert.deepEqual([rim.contact,rim.verdict,rim.trend],['rim','short','closer'])
    assert.equal(rattle.verdict,'short')
    assert.equal(rattle.contact,'rim')
    assert(rattle.tick-rattle.releaseTick>148) // a late miss after several contacts
    const long=attempt(.73)
    assert.deepEqual([long.contact,long.sample,long.verdict],['board','approach','long'])
    assert.ok(long.depth>.2)
    const bank=attempt(.77)
    assert.deepEqual([bank.contact,bank.sample,bank.verdict,bank.trend],['board','plane','made','closer'])
    const wrongCause=createAssessment(),excludedBall=createAssessment(),excludedRing=createAssessment()
    const clean=attempt(w.shot(.6,true)!.sweet,true,batch=>{
      assess(w,wrongCause,batch.map(e=>e.type==='ring.scored'?{...e,cause:e.id}:e))
      assess(w,excludedBall,batch,{balls:['sport.ball']})
      assess(w,excludedRing,batch,{rings:[west]})
    })
    assert.ok(clean.made&&clean.trend==='streak'&&clean.contact==='none')
    assert.ok(Math.hypot(clean.side,clean.depth)<.11)
    assert.equal(wrongCause.last?.made,false)
    assert.deepEqual(excludedBall,{})
    assert.deepEqual(excludedRing,{})
    assert.equal(w.state.points[ring],2)
  }finally{w.dispose()}
})

test('left and right are shooter-relative from either end, including after a lateral move',()=>{
  for(const drill of ['sport.sprint','sport.practice']){
    const {w,run,face,attempt,ring,ball}=court(drill)
    try{
      const start=w.position(ball)
      run({type:'move',forward:0,right:1},55)
      run({type:'move',forward:0,right:0},42)
      const left=ring===west
      face(left?.43:-.34)
      const origin=w.position(ball),shot=w.shot(.6,true)!
      assert.equal(shot.target,ring)
      const s=attempt(shot.sweet)
      assert.ok(plane(start,s.at)>1&&plane(origin,s.at)<.003)
      assert.ok(s.assisted&&Math.abs(s.distance-plane(s.at,w.position(ring)))<1e-6)
      assert.equal(s.verdict,left?'left':'right')
      assert.ok(left?s.side<-.25:s.side>.25)
      assert.match(s.tip,left?/往右/:/往左/)
      assert.equal(s.trend,'first')
    }finally{w.dispose()}
  }
})

test('manual arc advice excludes flat passes, off-court throws and released balls',()=>{
  const {w,face,state,attempt}=court()
  try{
    face(0,.45)
    const low=attempt(.62,false)
    assert.ok(!low.assisted&&low.rise<0&&low.verdict==='low')
    face(0,1.12)
    const high=attempt(.5,false)
    assert.ok(high.rise>1&&high.depth<-.9&&high.verdict==='high')
    assert.doesNotMatch(high.tip,/绿区/)
    face(0,0)
    assert.equal(attempt(.62,false),undefined)
    face(Math.PI/2,.67)
    assert.equal(attempt(.62),undefined)
    w.request({type:'drop'},'player')
    for(let i=0;i<90;i++)assert.equal(assess(w,state,w.step()),undefined)
    assert.equal(state.last?.throwId,high.throwId)
  }finally{w.dispose()}
})

test('JSON observation can resume mid-shot without replaying events or trusting injected evidence',()=>{
  const {w,ball,state,attempt}=court()
  try{
    let mirror=createAssessment()
    const origin=w.position(ball)
    const report=attempt(.73,true,batch=>{
      const exact=batch.map(e=>e.type==='grip.thrown'?{...e,data:{...e.data,at:origin,assist:true}}:e)
      assess(w,mirror,exact)
      if(mirror.flight&&mirror.flight.releaseTick===w.state.tick){
        const f=mirror.flight
        assert.deepEqual(f.at,origin)
        assert.equal(validateAssessment(w,mirror,w.state.tick-1),false)
        for(const invalid of [{ball:'sport.racket'},{ring:ball},{velocity:[Infinity,8,1]},{at:[1,2]},
          {throwId:0},{sample:{kind:'approach',p:origin}},{previous:[NaN,0,0]},{charge:1.2}])
          assert.equal(validateAssessment(w,{flight:{...f,...invalid}} as typeof mirror),false)
      }
      mirror=JSON.parse(JSON.stringify(mirror))
      assert.ok(validateAssessment(w,mirror))
    })
    assert.equal(mirror.last?.verdict,report.verdict)
    assert.ok(Math.abs(mirror.last!.depth-report.depth)<.01)
    assert.equal(validateAssessment(w,{last:{...report,tip:'<script>'}}),false)
    assert.equal(validateAssessment(w,{last:{...report,made:true}}),false)
    assert.equal(validateAssessment(w,{...state,extra:true} as typeof state),false)
  }finally{w.dispose()}
})

test('a real dribble is silent until release, and a saved flight still gets its one official score',()=>{
  const {w,state,ball}=court()
  try{
    w.request({type:'dribble',mode:'once'},'player')
    for(let i=0;i<90;i++){
      const batch=w.step()
      assert.equal(assess(w,state,batch),undefined)
      if(batch.some(e=>e.type==='dribble.released'))break
    }
    assert.ok(w.actor.dribble?.cycle?.release)
    const requested=w.state.tick
    w.request({type:'throw',charge:w.shot(.6,true)!.sweet},'player')
    for(let i=0;i<82;i++)assess(w,state,w.step())
    assert.ok(state.flight&&state.flight.releaseTick>requested+1&&state.flight.ball===ball)
    const saved=JSON.parse(JSON.stringify({world:w.save(),observer:state}))
    w.advance(120)
    w.resume(saved.world)
    assert.ok(validateAssessment(w,saved.observer))
    const results:ShotReport[]=[]
    for(let i=0;i<160;i++){
      const batch=w.step(),s=assess(w,saved.observer,batch)
      if(s){
        assert.ok(batch.some(e=>e.type==='ring.scored'&&e.cause===s.throwId))
        results.push(s)
      }
    }
    assert.equal(results.length,1)
    assert.ok(results[0].made)
  }finally{w.dispose()}
})

test('when no launch angle can reach the hoop, suggest power or moving closer',()=>{
  const {w,run,face,attempt}=court()
  try{
    face(0,.67)
    const weak=attempt(.43,false)
    assert.ok(weak.rise<0&&weak.verdict==='low')
    assert.match(weak.tip,/蓄/)
    run({type:'move',forward:-1,right:0},310)
    run({type:'move',forward:0,right:0},42)
    face(0,.54)
    assert.equal(w.shot(.6,true)?.target,undefined)
    const far=attempt(.6)
    assert.ok(!far.assisted&&far.distance>11)
    assert.match(far.tip,/往前走/)
    assert.doesNotMatch(far.tip,/绿区/)
  }finally{w.dispose()}
})

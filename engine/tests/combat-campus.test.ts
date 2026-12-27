// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {practice,stations} from '../src/app/combatStations'
import {ready} from '../src/kernel/physics'
import {dist,plane,norm,vadd} from '../src/kernel/math'
import {World} from '../src/kernel/world'
import {feet} from '../src/systems/community/bound'
import {CONTACT_TICKS,meleeCooldown} from '../src/systems/strike'
import {responseTicks,standTick} from '../src/systems/community/impact'
import {cueFor} from '../src/systems/acoustics'
import {strikeCast} from '../src/systems/strikeProps'

await ready()
const campus=compile(loadSources('campus'),'campus')
const who=stations[0].id
function act(w:World,op:'attack'|'kick'|'punch',length:number){
  const ev=w.run({type:'melee',op})
  for(let i=1;i<length;i++)ev.push(...w.step())
  return ev.filter(e=>e.type.startsWith('melee.')||e.type.startsWith('ragdoll.'))
}

test('campus combat / a single kick staggers, three actual contacts chain and nothing hits twice',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const station=practice(w,'1')!
  const person=()=>w.state.social!.people[who]
  const m=act(w,'kick',25)
  assert.deepEqual(m.filter(e=>e.type==='melee.hit').map(e=>e.data?.response),['stagger'])
  for(const delay of [meleeCooldown('punch'),25,38]){
    assert(station.reset(0))
    const ev=[...act(w,'attack',delay),...act(w,'attack',delay),...act(w,'attack',25)]
    const hits=ev.filter(e=>e.type==='melee.hit')
    assert.deepEqual(hits.map(e=>[e.target,e.data?.kind,e.data?.response]),[
      [who,'punch','flinch'],[who,'punch','stagger'],[who,'kick','fall']])
    assert.equal(ev.filter(e=>e.type==='ragdoll.started').length,1)
    for(const e of hits)assert(cueFor(w,e))
    assert.equal(person().impact?.cause,hits[2].id)
    assert.equal(person().impact?.response,'fall')
    assert(w.run({type:'talk',id:who}).some(e=>e.type==='command.rejected'))
    assert.equal(w.state.social?.reply,undefined)
  }
})

test('campus combat / a low stance commits to a short shin kick, with no standing-height extension',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const trial=practice(w,'1')!
  for(const far of [false,true]){
    assert(trial.reset(0,far))
    w.run({type:'crouch',low:true});w.advance(36)
    assert.equal(w.actor.stance?.phase,1)
    const events=[...act(w,'attack',19),...act(w,'attack',19),...act(w,'attack',24)]
    const swing=w.state.melee!
    assert.equal(swing.kind,'kick')
    assert(swing.aim&&swing.aim.y<.61)
    const hits=events.filter(e=>e.type==='melee.hit')
    if(far){
      assert.equal(hits.length,0)
      assert(!w.state.social!.people[who].impact)
    }else{
      assert.equal(hits.length,3)
      assert.equal(hits[2].target,who)
      assert.equal(hits[2].data?.response,'fall')
      assert(Math.abs(swing.aim.x)>.045)
    }
  }
})

test('campus combat / starting 70 cm further away whiffs three swings with no impact or contact sounds',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const trial=practice(w,'1')!
  const far=trial.reset(0,true)!
  assert(Math.abs(plane(far.foot,trial.origin.foot)-.70)<.002)
  for(let i=0;i<3;i++){
    const ev=act(w,'attack',25)
    assert.deepEqual(ev.map(e=>e.type),['melee.swing','melee.missed'])
    assert.equal(cueFor(w,ev[1]),undefined)
    assert(!w.state.social!.people[who].impact)
  }
  assert(trial.reset(0))
  assert(act(w,'attack',25).some(e=>e.type==='melee.hit'&&e.target===who))
})

test('campus combat / receiver waits for contact, saves in all stages, stands and resumes a route',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  assert(practice(w,'1'))
  const person=()=>w.state.social!.people[who]
  const home=structuredClone(person().p)
  const restore=()=>{
    const save=w.save(),before=person().impact
    assert(before)
    const at=feet(person(),w.state.tick)
    assert.equal(w.resume(save),'exact')
    assert.deepEqual(person().impact,before)
    assert(dist(at,w.physics.p(who))<.002)
  }
  for(const name of ['flinch','stagger','fall']){
    const at=w.state.tick
    w.run({type:'melee',op:'attack'})
    for(let i=0;i<22&&!w.state.melee!.hit;i++)w.step()
    const r=person().impact
    assert(r)
    assert.equal(r.response,name)
    const when=w.state.tick
    assert.equal(r.at,when)
    const pos=feet(person(),when)
    restore()
    w.advance(CONTACT_TICKS)
    assert(dist(feet(person(),w.state.tick),pos)<.0001)
    w.advance(5)
    assert(plane(feet(person(),w.state.tick),pos)>.001)
    restore()
    if(name!=='fall')w.advance(25-(w.state.tick-at))
  }
  const fallen=w.save()
  for(const alter of ['dir','time','cause','to']){
    const bad=structuredClone(fallen)
    const r=bad.state.social!.people[who].impact!
    if(alter==='dir')r.dir=[2,0,0]
    if(alter==='to')r.to=[3,0,0]
    if(alter==='time')r.at++
    if(alter==='cause')r.cause=1
    assert.throws(()=>w.load(bad))
    assert.deepEqual(w.save(),fallen)
  }
  const start=person().impact!.at
  for(const age of [69,standTick-15,standTick+18,responseTicks.fall-1]){
    w.advance(start+age+CONTACT_TICKS-w.state.tick)
    restore()
  }
  const up=w.step().filter(e=>e.type==='ragdoll.recovered')
  assert.equal(up.length,1)
  assert.equal(up[0].subject,who)
  assert.equal(person().impact,undefined)
  assert(plane(person().p,home)<.005)
  assert(dist(person().p,w.physics.p(who))<.002)
  w.load(w.save())
})

test('campus combat / driving envelopes stay solid while a strike fits through a step-through frame',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  const trial=practice(w,'4')!,p=w.physics,ignore=['player']
  const bike=p.p('fleet.blue')
  const cross=(z:number)=>strikeCast(w,vadd(bike,[.56,0,z]),vadd(bike,[-.35,0,z]),.048,ignore)
  assert.equal(p.cast(vadd(bike,[.56,0,0]),vadd(bike,[-.35,0,0]),.048,ignore)?.id,'fleet.blue')
  assert.equal(cross(0),null)
  assert.equal(cross(-.28)?.id,'fleet.blue')
  assert.equal(cross(.35)?.id,'fleet.blue')
  assert(trial.reset(2))
  const at=p.p('clean.bin0'),a=vadd(at,[0,.088,.6]),b=vadd(at,[0,.088,0])
  const body=p.cast(a,b,.05,ignore)!,side=strikeCast(w,a,b,.05,ignore)!
  assert.equal(side.id,'clean.bin0')
  assert(side.distance-body.distance>.058&&side.distance-body.distance<.073)
  assert(!strikeCast(w,a,vadd(b,[0,0,.33]),.05,ignore))
})

test('campus combat / four practice slots exercise real ball, bin and vehicle dynamics, then restore',t=>{
  const w=new World(campus)
  t.after(()=>w.dispose())
  assert.equal(practice(w,null),undefined)
  const trial=practice(w,'1')!
  for(const i of [1,2,3]){
    assert(trial.reset(i))
    const id=stations[i].id,old=w.physics.p(id)
    const hit=act(w,i===1?'attack':'kick',22).filter(e=>e.type==='melee.hit')
    assert.equal(hit.length,1)
    assert.equal(hit[0].target,id)
    assert.equal(hit[0].data?.kind,'kick')
    if(i===1)assert(norm(w.physics.velocity(id))>2)
    if(i===2)assert(w.physics.looseBins.has(id)&&w.state.collection!.bins[id].free)
    if(i===3)assert.equal(w.state.vehicles[id].fall?.phase,'loose')
    const pos=w.physics.p(id)
    w.load(w.save())
    assert(dist(w.physics.p(id),pos)<.002)
    w.advance(80)
    assert(dist(w.physics.p(id),old)>.2)
    assert(trial.reset(i))
    assert(dist(w.physics.p(id),old)<.002)
    assert(!w.state.vehicles[id]?.fall&&!w.physics.looseBins.has(id))
  }
})

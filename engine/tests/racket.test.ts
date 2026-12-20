// SPDX-License-Identifier: MIT
import {strict as assert} from 'node:assert'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {dist,norm} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {gripAt} from '../src/systems/handPose'
import {racketBed,racketSize} from '../src/systems/racket'

await ready()
const id='field.bat'
function field(rotation:Vec=[Math.PI/2,0,0],extra:Entity[]=[]){
  const data:Pack={schema:1,id:'field',map:'park',title:'草地训练',spawn:'field.start',entities:[
    {id:'field.start',name:'入口',p:[0,0,0],anchor:{target:[0,1.61,-3],travel:true}},
    {id:'field.floor',name:'地面',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[48,.2,48]}},
    {id,name:'自制羽毛球拍',p:[0,.033,-.644],
      body:{mode:'dynamic',shape:'box',size:racketSize,rotation,mass:.095,restitution:.18,friction:.68},
      grip:{reach:.46,tool:'racket'},view:{kind:'racket'}},
    {id:'field.court',name:'球场',p:[1,0,-4],court:{sport:'badminton',center:[1,0,-4]}},...extra
  ]}
  return compile([{file:'field.json',data}],'park')
}
const commands=(w:World,c:Cmd,n=0)=>{
  const facts=w.run(c,'agent')
  const rejected=facts.find(x=>x.type==='command.rejected')
  assert(!rejected,JSON.stringify(rejected))
  w.advance(n)
  return facts
}
function take(w:World){
  w.advance(49)
  commands(w,{type:'grab',id},107)
  assert.equal(w.describeActor().racket?.id,id)
  assert(w.describeActor().permissions.swing.ok)
}
const action=(w:World,type:string)=>w.events.since(0,{type}).events
const clear={type:'swing',shot:'clear'} as const

test('racket / a flat or overturned thin handle is reachable from the open side only',()=>{
  for(const turn of [Math.PI/2,-Math.PI/2]){
    const w=new World(field([turn,0,0]))
    try{
      w.advance(63)
      assert(w.position(id)[1]<.018)
      assert.equal(w.focus()?.id,id)
      const floor=w.position(id)
      commands(w,{type:'use'},22)
      assert.equal(w.actor.racket?.id,id)
      assert(!w.describeActor().permissions.swing.ok)
      assert(dist(floor,w.position(id))<.003,'premature lift')
      w.advance(90)
      assert.equal(w.actor.held,id)
      assert(dist(w.position(id),w.carryPoint(w.defs.get(id)!))<.003)
      commands(w,{type:'drop'},145)
      assert.equal(w.actor.racket,undefined)
      assert(w.position(id)[1]<.018)
      commands(w,{type:'grab',id},92)
      assert.equal(w.actor.held,id)
      commands(w,{type:'throw',charge:.3})
      assert(!w.actor.racket&&norm(w.physics.velocity(id))>1)
    }finally{w.dispose()}
  }
  const w=new World(field(undefined,[{id:'field.wall',name:'隔板',p:[0,.8,-.294],
    body:{mode:'fixed',shape:'box',size:[2,1.6,.022]}}]))
  try{
    w.advance(30)
    assert(!w.focus())
    assert.equal(w.run({type:'grab',id}).find(e=>e.type==='command.rejected')?.data?.reason,'not-in-reach')
  }finally{w.dispose()}
})

test('racket / the same held body serves in singles, leaves the court and replays without a loaner',()=>{
  const def=field(),w=new World(def),copy=new World(def)
  try{
    take(w)
    commands(w,clear,19)
    commands(w,{type:'badminton',op:'start'},53)
    assert.equal(w.actor.held,id)
    assert.deepEqual(w.actor.racket,{id})
    assert.equal(w.state.badminton?.phase,'serve')
    commands(w,clear,16)
    assert.equal(w.state.badminton?.phase,'flight')
    assert(dist(gripAt(w.physics.pose(id),racketBed()),w.state.badminton!.shuttle.p)<.018)
    const saved=JSON.parse(JSON.stringify(w.save()))
    copy.resume(saved)
    for(const world of [w,copy]){
      commands(world,{type:'badminton',op:'end'},45)
      assert(!world.state.badminton)
      assert.equal(world.actor.held,id)
      commands(world,{type:'travel',id:'field.start'},20)
      commands(world,{type:'swing',shot:'drop'},35)
      assert.equal(action(world,'racket.missed').length,1)
      assert(!world.actor.racket?.shuttle)
      commands(world,{type:'badminton',op:'start'},24)
      commands(world,{type:'drop'})
      assert(!world.state.badminton&&!world.actor.held&&!world.actor.racket)
    }
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    assert.equal(action(w,'badminton.hit').length,1)
    assert.equal(action(w,'badminton.ended').at(-1)?.data?.reason,'dropped')
  }finally{w.dispose();copy.dispose()}
})

test('racket / cork contacts the physical strings twice, hits a real surface, saves and resumes in mid-air',()=>{
  const def=field(),w=new World(def),copy=new World(def)
  try{
    take(w)
    const events=commands(w,clear,16)
    const cause=events.find(e=>e.type==='racket.swung')!.id
    assert.equal(action(w,'racket.hit').at(-1)?.cause,cause)
    const ball=w.actor.racket!.shuttle!
    assert(dist(gripAt(w.physics.pose(id),racketBed()),ball.p)<.015)
    assert(ball.v[1]>4)
    w.advance(21)
    const save=JSON.parse(JSON.stringify(w.save()))
    copy.resume(save)
    for(const world of [w,copy]){
      world.advance(32)
      const next=commands(world,{type:'swing',shot:'smash'})
      const at=world.actor.racket!.stroke!.at
      world.advance(at-world.state.tick)
      const hit=action(world,'racket.hit').at(-1)!
      assert.equal(hit.cause,next.find(e=>e.type==='racket.swung')?.id)
      assert.equal(hit.tick,at)
      assert.equal(world.actor.racket!.launched,at)
      world.advance(75)
      const landed=action(world,'racket.landed')[0]
      assert.equal(landed.data?.obstacle,'field.floor')
      assert(Math.abs((landed.data?.p as Vec)[1]-.013)<.002,JSON.stringify(landed))
    }
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    const before=copy.save()
    for(const bad of [{id:'elsewhere'},{launched:save.state.tick+1},{shuttle:{p:[0,0,0],v:[0,0,90]}},{stroke:{serve:true}}]){
      const changed=structuredClone(save)
      Object.assign(changed.state.actor.racket,bad)
      assert.throws(()=>copy.resume(changed),/invalid-racket/)
      assert.deepEqual(copy.save(),before)
    }
  }finally{w.dispose();copy.dispose()}
})

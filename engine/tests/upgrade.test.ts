// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {compile} from '../src/content/compiler'
import type {GroundChange,Pack} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {replay} from '../src/kernel/replay'

await ready()
const fixture:Pack={schema:1,id:'lab',map:'lab',title:'工坊',spawn:'lab.start',entities:[
  {id:'lab.start',name:'起点',p:[0,0,0],anchor:{target:[1,0,0]}},
  {id:'lab.slab',name:'步道',p:[0,-.1,0],body:{mode:'fixed',shape:'box',size:[5,.2,5]}}
]}
const build=(data:Pack,from?:string,to?:string)=>compile([{file:'test.json',data,
  upgrades:from&&to?[{from:[from],to}]:undefined}],'lab')
const adjust=(dy:number)=>{
  const draft=structuredClone(fixture)
  draft.entities[1].p[1]+=dy
  return draft
}

test('explicit player migration needs both exact simulation keys and does not weaken replay or load',()=>{
  const previous=build(fixture),before=new World(previous),newData=adjust(.14)
  const other=build(newData),updated=build(newData,previous.compatibility,other.compatibility)
  const world=new World(updated)
  try{
    before.advance(8)
    const save=before.save(),original=structuredClone(save)
    assert.throws(()=>world.load(save),/incompatible-save/)
    assert.throws(()=>replay(updated,before.recording),/version-conflict/)
    assert.throws(()=>world.resume({...save,compatibility:'0'.repeat(64)}),/incompatible-save/)
    assert.equal(world.resume(save),'upgrade')
    assert.deepEqual(save,original)
    assert(Math.abs(world.actor.p[1]-.155)<.001)
    assert.equal(world.actor.p[0],before.actor.p[0])
    assert.equal(world.actor.p[2],before.actor.p[2])
    assert.equal(world.state.tick,before.state.tick)
    assert.equal(world.save().compatibility,updated.compatibility)
    assert.equal(build(adjust(.15),previous.compatibility,other.compatibility).upgrades,undefined)
    const fresh=world.save()
    assert.equal(world.resume(fresh),'exact')
  }finally{world.dispose();before.dispose()}
})

test('an unsupported location cannot snap to another storey or mutate a live world',()=>{
  const previous=build(fixture),before=new World(previous),newData=adjust(1.2)
  const current=build(newData),updated=build(newData,previous.compatibility,current.compatibility)
  const world=new World(updated)
  try{
    world.request({type:'jump'})
    const snap=world.save(),pending=world.pendingCommands
    assert.throws(()=>world.resume(before.save()),/changed-support/)
    assert.deepEqual(world.save(),snap)
    assert.deepEqual(world.pendingCommands,pending)
  }finally{world.dispose();before.dispose()}
})

test('only a registered, grounded, obstructed pedestrian may use a replacement foothold',()=>{
  const old=build(fixture),before=new World(old),draft=structuredClone(fixture)
  draft.entities[0].p=[1,0,0]
  draft.entities[0].anchor={travel:true,target:[1,0,1]}
  draft.entities.push({id:'lab.post',name:'新立柱',p:[0,1,0],body:{mode:'fixed',shape:'box',size:[.32,2,.32]}})
  const from=[old.compatibility!],to=build(draft).compatibility!
  const upgrade=(rule:GroundChange)=>compile([{file:'lab.json',data:draft,
    upgrades:[{from,to,onGroundChange:[rule]}]}],'lab')
  const bounds:GroundChange['bounds']=[[-.5,-.1,-.5],[.5,.2,.5]]
  for(const fallback of ['lab.post','lab.absent',[8,0,0]] as const)
    assert.throws(()=>upgrade({bounds,fallback:typeof fallback==='string'?fallback:[...fallback]}),/invalid-checkpoint-ground/)
  assert.throws(()=>upgrade({bounds,layer:'imaginary',kind:'deck',maxShift:1}),/invalid-checkpoint-ground/)
  const w=new World(upgrade({bounds,fallback:'lab.start'}))
  const adjacent=new World(upgrade({bounds,fallback:[1,.015,0]}))
  const elsewhere=new World(upgrade({bounds:[[1,-.1,1],[2,.2,2]],fallback:'lab.start'}))
  try{
    before.advance(45)
    const save=before.save(),original=structuredClone(save)
    assert.throws(()=>w.resume({...save,compatibility:'a'.repeat(64)}),/incompatible-save/)
    assert.throws(()=>elsewhere.resume(save),/changed-clearance/)
    for(const world of [w,adjacent]){
      assert.equal(world.resume(save),'upgrade')
      assert.equal(world.actor.p[0],1)
      assert.deepEqual(world.state.lastSafe.p,world.actor.p)
      assert.deepEqual(save,original)
      world.advance(18)
      assert.ok(world.actor.grounded)
      assert.equal(world.resume(world.save()),'exact')
    }
    before.run({type:'jump'});before.advance(3)
    assert.ok(!before.actor.grounded)
    const intact=w.save()
    assert.throws(()=>w.resume(before.save()),/changed-clearance/)
    assert.deepEqual(w.save(),intact)
  }finally{w.dispose();adjacent.dispose();elsewhere.dispose();before.dispose()}
})

test('a changed foothold must clear the full walking capsule after a small grade adjustment',()=>{
  const prior=build(fixture),before=new World(prior)
  try{
    before.advance(20)
    const save=before.save()
    for(const [x,expected] of [[.44,1],[.5,0]]){
      const draft=adjust(.16)
      draft.entities[0].p=[1,.16,0]
      draft.entities[0].anchor={travel:true,target:[1,.16,1]}
      // At x=.44 the wall face is .28 m away. It clears the narrow
      // save tolerance, but overlaps a standing player's .29 m radius.
      draft.entities.push({id:'lab.post',name:'立柱',p:[x,1,0],
        body:{mode:'fixed',shape:'box',size:[.32,2,.32]}})
      const to=build(draft).compatibility!,from=[prior.compatibility!]
      const rule:GroundChange={bounds:[[-.5,-.06,-.5],[.5,.06,.5]],fallback:'lab.start'}
      const next=compile([{file:'test.json',data:draft,upgrades:[{from,to,onGroundChange:[rule]}]}],'lab')
      const w=new World(next)
      try{
        assert.equal(w.resume(save),'upgrade')
        assert.equal(w.actor.p[0],expected)
        assert.ok(w.physics.canStand(w.actor.p))
        w.advance(20)
        assert.ok(w.actor.grounded&&w.physics.canStand(w.actor.p))
      }finally{w.dispose()}
    }
  }finally{before.dispose()}
})

test('the same floor can clear an adjacent threshold without changing the saved XZ',()=>{
  const old=build(fixture),before=new World(old),draft=structuredClone(fixture)
  draft.entities.push({id:'lab.lip',name:'门槛',p:[.06,.0145,0],
    body:{mode:'fixed',shape:'box',size:[.06,.029,.4]}})
  const w=new World(build(draft,old.compatibility,build(draft).compatibility))
  try{
    before.advance(20)
    const saved=before.save(),start=saved.state.actor.p
    assert.equal(w.physics.standBlocker(start,['player']),'lab.lip')
    assert.equal(w.resume(saved),'upgrade')
    assert.ok(w.physics.canStand(w.actor.p))
    assert.equal(w.actor.p[0],start[0])
    assert.equal(w.actor.p[2],start[2])
    assert.ok(w.actor.p[1]>start[1]&&w.actor.p[1]-start[1]<.004)
    assert.deepEqual(before.save(),saved)
  }finally{w.dispose();before.dispose()}
})

test('new tools are opt-in for matching releases and cannot replace or regenerate an existing pose',()=>{
  const previous=build(fixture),old=new World(previous),draft=structuredClone(fixture)
  draft.entities.push({id:'lab.photo',name:'相机',p:[1,.08,-.16],
    body:{mode:'dynamic',shape:'box',mass:.43,size:[.18,.12,.18]},grip:{tool:'camera',reach:1}})
  const to=build(draft).compatibility!,from=[previous.compatibility!]
  const migrate=(introduced:string[])=>compile([{file:'workshop.json',data:draft,upgrades:[{to,from,introduced}]}],'lab')
  for(const items of [['lab.slab'],['lab.photo','lab.photo'],['lab.unknown']])assert.throws(()=>migrate(items),/checkpoint-introductions/)
  const fresh=new World(migrate(['lab.photo'])),missing=new World(migrate([]))
  try{
    old.advance(90)
    const save=old.save(),pose=fresh.save().objects['lab.photo']
    assert.throws(()=>missing.resume(save),/invalid-pose/)
    assert.equal(fresh.resume(save),'upgrade')
    assert.deepEqual(fresh.save().objects['lab.photo'],pose)
    assert.ok(!save.objects['lab.photo'])
    const tampered=fresh.save()
    delete tampered.objects['lab.photo']
    assert.throws(()=>fresh.resume(tampered),/invalid-pose/)
    save.objects['lab.photo']=pose
    assert.throws(()=>fresh.resume(save),/invalid-mapping/)
  }finally{fresh.dispose();old.dispose();missing.dispose()}
})

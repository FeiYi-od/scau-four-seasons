// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile,type Input} from '../src/content/compiler'
import {PackSchema,type Entity} from '../src/content/schema'
import {ci} from '../src/authoring/ci'
import {integrate,IntegrationFailure} from '../src/authoring/integrate'
import {discover,context} from '../src/authoring/discovery'
import {editPack} from '../src/authoring/edits'
import {spaceSchema,probeSchema,runSchema} from '../src/authoring/requests'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
await ready()

function project(){
  const start=discover([]).project
  const pack=PackSchema.parse(JSON.parse(readFileSync(start.example,'utf8')))
  const source:Input={file:start.pack.replace('<id>',pack.id),data:pack}
  return {pack,inputs:[source]}
}

test('new world / request schemas and discovery cover ordinary spatial queries before installation',()=>{
  const repo=discover([])
  assert.deepEqual(repo.maps,[])
  assert.ok(repo.repository.includes('schema')&&repo.operations.actor&&repo.operations.space)
  assert.equal(repo.stdin.probe,'probe')
  const point=[0,0,1]
  assert.equal(probeSchema.parse({p:point}).radius,3)
  assert.equal(runSchema.parse({steps:[{cmd:{type:'jump'}}]}).steps[0].ticks,1)
  assert.ok(spaceSchema.safeParse({op:'describe',point}).success)
  assert.ok(spaceSchema.safeParse({op:'route',target:{point},mode:'ride'}).success)
  assert.ok(!spaceSchema.safeParse({op:'resolve',target:{id:'seat',point}}).success)
  assert.ok(!spaceSchema.safeParse({op:'trace',from:point,to:[1,2]}).success)
})

test('new world / writable and writeTarget agree with the primitive editor, including nested slots',()=>{
  const {pack,inputs}=project(),w=new World(compile(inputs,pack.map))
  try{
    w.step()
    const id=w.physics.support(w.actor.p)!.id
    const floor=context(w,inputs,{schema:1,id}).items[0]
    assert.equal(floor.writable,false)
    assert.equal(floor.restriction,'prop-size')
    assert.equal(floor.writeTarget,undefined)
    assert.throws(()=>editPack(pack,{schema:1,map:pack.map,pack:pack.id,id:'edit.floor',author:'qa',
      edits:[{op:'move',id,p:[0,1,2]}]}),/prop-size/)
    const slot=context(w,inputs,{schema:1,kind:'slot',writable:true}).items[0]
    assert.ok(slot.parent)
    assert.equal(slot.writeTarget,slot.parent)
    assert.equal(slot.restriction,undefined)
  }finally{w.dispose()}
})

test('new world / the physical spawn floor can be a root, even when it fits the edit budget',()=>{
  const {pack,inputs}=project()
  const spawn=pack.entities.find(e=>e.id===pack.spawn)!
  const floor=pack.entities.find(e=>e.body?.shape==='box'&&e.p[1]<0)!
  pack.entities=[spawn,floor]
  if(floor.body?.shape==='box')floor.body.size=[8,.4,8]
  const inspected=()=>integrate(pack.map,inputs,{schema:1}).inspected
  assert.equal(inspected(),2)
  const prop:Entity={id:'visitor.prop',name:'空中平台',p:[2,1.8,2],view:{kind:'box'},
    body:{shape:'box',mode:'fixed',size:[1,.2,1]}}
  pack.entities.push(prop)
  const fails=(code:string)=>assert.throws(()=>ci(inputs,{schema:1}),
    e=>e instanceof IntegrationFailure&&e.issues.some(i=>i.code===code&&i.id===prop.id))
  fails('unsupported')
  prop.p=[2,0,2]
  fails('space-conflict')
  prop.p=[2,.1,2]
  assert.equal(inspected(),3)
})

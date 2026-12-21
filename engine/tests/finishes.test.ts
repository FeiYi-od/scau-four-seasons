// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {Finishes,type FinishHeader} from '../src/content/finishes'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

function small(){
  const source={geometry:'render',contact:'contact'}
  const header:FinishHeader={schema:1,...source,charts:[{
    hosts:['surface.ground.*','stage.far'],x:-3,z:11.5,step:.5,cols:32,rows:16,blocks:2,
    palette:['stone','grass','wood','metal']
  }]}
  const bytes=Buffer.from(JSON.stringify(header))
  const raw=Buffer.alloc(4+bytes.length+8+128)
  raw.writeUInt32LE(bytes.length);raw.set(bytes,4)
  raw.writeUInt32LE(1,4+bytes.length)
  raw.fill(0xe4,raw.length-64)
  return {raw,source}
}
test('finishes / signed supports, index bounds, negative coordinates and block edges',()=>{
  const {raw,source}=small(),m=new Finishes(raw,source)
  assert.equal(m.at('surface.ground.-7.2',-2.5,11.5),'grass')
  assert.equal(m.at('surface.ground.0.4',-1.6,13),'wood')
  assert.equal(m.at('stage.far',4.99,19.49),'metal')
  assert.equal(m.at('stage.far',5,19.49),'stone')
  assert.equal(m.at('stage.far',4,19.5),undefined)
  assert.equal(m.at('stage.far',-3.01,11.5),undefined)
  assert.equal(m.at('surface.deck.-7.2',-1.6,13),undefined)
  assert.throws(()=>new Finishes(raw,{...source,geometry:'obsolete'}),/source/)
  assert.throws(()=>new Finishes(raw.subarray(0,-1),source),/chart/)
  raw.writeUInt32LE(2,raw.length-132)
  assert.throws(()=>new Finishes(raw,source),/block/)
})

await ready()
test('campus / the split plaza and court keep the finishes under each landing, foot and basketball',()=>{
  const w=new World(compile(loadSources('campus'),'campus'),true)
  try{
    const slab=w.defs.get('arena.floor')!.body!
    assert.equal(slab.surface,undefined)
    assert.equal(slab.friction,.72)
    const event=(n:number,type:string)=>w.events.since(n,{type}).events
    const lookup=w.physics.stream!.data.finishes!
    const deck=w.def.entities.filter(e=>e.tags?.includes('arena.slab'))
    assert.equal(deck.length,7)
    for(const {id,p} of deck){
      const point:[number,number,number]=[p[0],.1,p[2]]
      assert.ok(lookup.at(id,p[0],p[2]),id)
      assert.equal(w.surfaceAt(id,point),w.surfaceAt('arena.floor',point))
    }
    assert.equal(w.surfaceAt('arena.garage.floor',[175,-4.7,548]),'stone')
    assert.equal(lookup.at('arena.garage.floor',175,548),undefined)
    // The grass under the old second drop is now the arboretum bank.
    // Exercise the same grass chart just south on the exposed slab.
    for(const [x,z,finish,host] of [
      [97,467,'stone','arena.floor'],[113,471,'grass','arena.floor'],
      [150,548,'wood','arena.floor'],[175,548,'wood','arena.deck.east']
    ] as const){
      w.run({type:'debug.pose',p:[x,.113,z],yaw:0},'debug')
      w.advance(12)
      const start=w.save().seq
      assert.equal(w.space.describe(w.actor.p).support?.finish,finish)
      w.run({type:'debug.place',id:'sport.ball',p:[x+1.23,1.3,z]},'debug')
      w.run({type:'jump'})
      w.advance(104)
      const land=event(start,'actor.landed'),hit=event(start,'body.impact').find(e=>e.subject==='sport.ball')
      assert.equal(land[0]?.target,host)
      assert.equal(land[0]?.data?.surface,finish)
      assert.equal(hit?.target,host)
      assert.equal(hit?.data?.otherSurface,finish)
      w.run({type:'move',forward:1,right:0})
      w.advance(70)
      w.run({type:'move',forward:0,right:0})
      const e=event(start,'actor.footstep')
      assert.ok(e.length>0)
      assert.ok(e.every(e=>e.target===host&&e.data?.surface===finish))
    }
    // A step across the edge of the authored venue is sampled from the
    // campus mesh. A different support id never inherits its finish.
    const data=w.physics.stream!.data
    for(const [x,material] of [[62,'grass'],[68,'solid'],[71,'stone'],[74,'grass']] as const){
      const p:[number,number,number]=[x,data.height(x,467)+.018,467]
      const floor=w.space.describe(p).support
      assert.ok(floor&&floor.id.startsWith('surface.ground.'))
      assert.equal(floor.finish,material)
      assert.equal(w.surfaceAt('surface.deck.2.14',p),'solid')
    }
  }finally{w.dispose()}
})

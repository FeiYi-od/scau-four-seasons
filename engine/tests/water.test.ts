// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Entity,Pack} from '../src/content/schema'
import {WaterField} from '../src/content/water'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {plane} from '../src/kernel/math'
import {replay} from '../src/kernel/replay'

await ready()
const campus=compile(loadSources('campus'),'campus')
const water:Entity={id:'quay.inlet',name:'水池',p:[0,0,0],water:{size:[14,20],depth:3,flow:[.15,0]}}
function inlet(extra:Entity[]=[],lake:Entity=water){
  const pack:Pack={schema:1,id:'quay',map:'quay',title:'港湾',spawn:'quay.gate',
    entities:[{id:'quay.gate',name:'出发点',p:[0,.1,4],anchor:{target:[0,1.7,-4],travel:true}},
      {id:'quay.floor',name:'池底',p:[0,-3.15,0],body:{mode:'fixed',shape:'box',size:[32,.3,40]}},
      {id:'quay.platform',name:'平台',p:[0,-.1,5.25],body:{mode:'fixed',shape:'box',size:[10,.4,4]}},
      lake,...extra],rules:[{id:'quay.observe',on:{type:'water.entered',subject:'player',target:lake.id},
        do:[{op:'increment',key:'entries',amount:1}]}]}
  return compile([{data:pack,file:'quay.json'}],'quay')
}
test('water / explicit sloped sheet, yaw and bounds share the same sampler',()=>{
  const mesh:Entity={...water,yaw:Math.PI/2,p:[3,2,3],water:{depth:1,faces:[[[0,0,0],[1,1,0],[0,0,1]]]}}
  const f=new WaterField([mesh])
  assert.equal(f.at(3.1,2.6)?.level,2.4)
  assert.equal(f.at(3.1,2.6,1),undefined)
  assert.equal(f.at(3.9,2.6),undefined)
  assert.throws(()=>inlet([],{...water,body:{mode:'fixed',shape:'box',size:[4,4,4]}}))
  assert.throws(()=>inlet([],{...water,water:{depth:1}}))
  assert.throws(()=>inlet([],{...water,water:{depth:1,faces:[[[1,0,1],[2,0,1],[3,0,1]]]}}))
})

test('water / buoyancy depends on mass, shape and immersion, not on a prop name',()=>{
  const ball=(id:string,x:number,mass:number):Entity=>({id,name:id,p:[x,.85,0],
    body:{mode:'dynamic',shape:'ball',mass,radius:.122},grip:{reach:.46}})
  const def=inlet([ball('light',-2,.6),ball('heavy',2,14),
    {id:'timber',name:'箱子',p:[0,1,0],body:{mode:'dynamic',shape:'box',size:[.4,.48,.51],mass:42}}])
  const w=new World(def)
  try{
    w.advance(720)
    const light=w.position('light'),heavy=w.position('heavy'),box=w.position('timber')
    assert(light[1]>.058&&light[1]<.12&&light[0]>-1.65,JSON.stringify(light))
    assert(Math.abs(heavy[1]+2.878)<.02,JSON.stringify(heavy))
    assert(box[1]>.015&&box[1]<.05,JSON.stringify(box))
    assert.equal(w.events.since(0,{type:'water.entered',subject:'heavy'}).events.length,1)
    assert(w.conditions.water.light.immersion>0)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('water / carried prop, release, rule, wet save and a return by phone use physical state',()=>{
  const def=inlet([{id:'quay.ball',name:'浮球',p:[0,.24,3.5],grip:{reach:.46},
    body:{mode:'dynamic',shape:'ball',radius:.122,mass:.6}}])
  const w=new World(def),copy=new World(def)
  try{
    w.advance(18)
    w.run({type:'grab',id:'quay.ball'})
    w.advance(65)
    assert(!Object.hasOwn(w.conditions.water,'player'),'a deck over water stays dry')
    w.run({type:'move',forward:1,right:0})
    w.advance(268)
    w.run({type:'move',forward:0,right:0})
    w.advance(210)
    assert.equal(w.actor.held,'quay.ball')
    assert(w.actor.water?.swimming)
    assert.equal(w.conditions.water.player.id,water.id)
    assert.equal(w.state.flags.entries,1)
    assert(Math.abs(w.actor.p[1]+1.27)<.01)
    assert(w.position('quay.ball')[1]>.085)
    copy.load(JSON.parse(JSON.stringify(w.save())))
    copy.advance(20)
    assert.equal(copy.events.since(0,{type:'water.entered'}).events.length,0)
    const bad=w.save()
    bad.state.actor.water!.level+=1
    assert.throws(()=>copy.load(bad),/invalid-immersion/)
    const release=w.events.seq
    w.run({type:'throw',charge:.16})
    w.advance(220)
    const hit=w.events.since(release,{type:'water.entered',subject:'quay.ball'}).events[0]
    assert(hit)
    assert(w.events.trace(hit.id).path.some(e=>e.type==='grip.thrown'))
    w.run({type:'travel',id:'quay.gate'})
    assert(!Object.hasOwn(w.conditions.water,'player'))
    w.run({type:'back'})
    assert(w.actor.water?.swimming)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose();copy.dispose()}
})

test('water / Ningyin shore-to-shore movement permits free swimming and an unaided walk out',()=>{
  const w=new World(campus)
  try{
    w.run({type:'travel',id:'campus.ningyin'})
    w.advance(34)
    const start=w.actor.p,angle=118*Math.PI/180
    w.request({type:'look',yaw:angle,pitch:-.085})
    w.request({type:'move',forward:1,right:0,sprint:true})
    w.advance(580)
    assert(w.actor.water?.swimming)
    const pos=w.actor.p
    assert.equal(w.defs.get(w.actor.water.id)?.name,'宁荫湖')
    assert.equal(w.physics.outside(pos),null)
    assert.equal(w.space.describe(pos).reason?.code,'edge.water')
    assert(w.actor.water.depth>1.18&&w.actor.water.depth<1.38)
    w.run({type:'look',yaw:angle+Math.PI,pitch:-.1})
    for(let i=0;i<1000&&plane(w.actor.p,start)>1.1;i++)w.step()
    assert(plane(w.actor.p,start)<1.2,JSON.stringify(w.actor.p))
    assert(!w.actor.water)
    for(const type of ['water.entered','water.exited','swim.started','swim.ended']){
      assert.equal(w.events.since(0,{type,subject:'player'}).events.length,1,type)
    }
    assert.equal(w.events.since(0,{type:'actor.recovered'}).events.length,0)
    assert.equal(w.events.since(0,{type:'actor.blocked',target:'edge.water'}).events.length,0)
    assert.deepEqual(replay(campus,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('water / a commanded dive has one trace, reaches the physical bed and floats back after reload',()=>{
  const def=inlet()
  const w=new World(def),again=new World(def)
  try{
    const kick=(vertical:number)=>({type:'move' as const,forward:0,right:0,vertical})
    w.advance(20);w.run({type:'move',forward:1,right:0});w.advance(220)
    w.run(kick(0));w.advance(220)
    assert(w.actor.water?.swimming&&!w.actor.water.submerged)
    const before=w.events.seq
    w.run(kick(-1));w.advance(56)
    const start=w.events.since(before,{type:'dive.started'}).events
    assert.equal(start.length,1)
    const info=w.describeActor()
    assert.equal(info.feet,'water')
    assert.equal(info.water?.vertical,-1)
    assert.equal(info.water?.submerged,true)
    assert.equal(start[0].target,water.id)
    const submerged=w.save()
    again.load(JSON.parse(JSON.stringify(submerged)))
    assert.equal(again.describeActor().water?.submerged,true)
    for(const world of [w,again]){
      world.advance(180)
      assert(Math.abs(world.actor.p[1]+3)<.05)
      assert.equal(world.state.flags.entries,1)
      world.run(kick(0));world.advance(227)
      assert(world.actor.water?.swimming&&!world.actor.water.submerged)
      assert(Math.abs(world.actor.water.depth-1.27)<.03)
      const end=world.events.since(before,{type:'dive.ended'}).events
      assert.equal(end.length,1)
      assert.deepEqual(world.events.trace(end[0].id).path.map(e=>e.type),['command.requested','dive.started','dive.ended'])
    }
    assert.equal(w.events.since(before,{type:'dive.started'}).events.length,1)
    assert.equal(again.events.since(submerged.seq,{type:'dive.started'}).events.length,0)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    const bad=structuredClone(submerged)
    delete bad.state.actor.water!.submerged
    assert.throws(()=>again.load(bad),/invalid-immersion/)
    const wrong=structuredClone(submerged)
    wrong.state.actor.motion.vertical=-1.25
    assert.throws(()=>again.load(wrong))
  }finally{w.dispose();again.dispose()}
})

test('water / active strokes surface earlier without re-entering the water',()=>{
  const def=inlet()
  const plain=new World(def),swim=new World(def)
  try{
    for(const w of [plain,swim]){
      w.advance(20);w.run({type:'move',forward:1,right:0});w.advance(240)
      w.run({type:'move',forward:0,right:0,vertical:-1});w.advance(160)
      assert(w.actor.water?.submerged)
      w.run({type:'move',forward:0,right:0,vertical:w===swim?1:0})
      w.advance(36)
    }
    assert(swim.actor.p[1]>plain.actor.p[1]+.17)
    for(const w of [plain,swim]){
      w.advance(360)
      assert.equal(w.state.flags.entries,1)
      assert(w.actor.water?.swimming&&!w.actor.water.submerged)
    }
  }finally{plain.dispose();swim.dispose()}
})

test('water / a submerged beam blocks ascents and swimming beyond it releases the body',()=>{
  const def=inlet([{id:'quay.beam',name:'水下平台',p:[0,-.6,-3.5],
    body:{mode:'fixed',shape:'box',size:[12,.32,3]}}])
  const w=new World(def)
  try{
    const swim=(forward:number,vertical:number,ticks:number)=>{
      w.run({type:'move',forward,right:0,vertical});w.advance(ticks-1)
    }
    w.advance(20)
    swim(1,0,188)
    swim(0,-1,191)
    assert(w.actor.water?.submerged)
    swim(1,-1,221)
    swim(0,1,122)
    assert(w.actor.p[2]<-2.35&&w.actor.p[2]>-4.65,JSON.stringify(w.actor.p))
    assert(w.actor.water?.submerged&&w.actor.p[1]<-2.505,JSON.stringify(w.actor.p))
    swim(1,0,257)
    swim(0,0,170)
    assert(w.actor.p[2]<-5.6)
    assert(w.actor.water?.swimming&&!w.actor.water.submerged)
    assert.equal(w.state.flags.entries,1)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

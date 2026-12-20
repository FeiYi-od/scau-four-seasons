// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {compile} from '../src/content/compiler'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {panelChecks} from '../scripts/blender/panels'

await ready()
const id='kit.hatch',gate='kit.control',pocket='kit.slot'
const leaf:Entity={id,name:'门板',p:[0,1.21,-1.1],slide:{manual:true,gate,pocket,seconds:.6,
  hinge:{pivot:[-.5,0,.02],angle:-Math.PI/2}},body:{mode:'kinematic',shape:'box',size:[1,1.22,.04]}}
const block=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
const shelf=block('kit.shelf',[0,.59,-1.34],[.95,.04,.42])
const post=block('kit.post',[.145,1.23,-.613],[.047,.62,.045])
function review({extra=[],support=shelf,door=leaf,reach=[0,1,-.2]}:
  {extra?:Entity[];support?:Entity;door?:Entity;reach?:Vec}={}){
  const kit:Pack={schema:1,id:'kit',map:'studio',title:'摄影室',spawn:'kit.entry',entities:[
    {id:'kit.entry',name:'棚内',p:[0,.1,.22],anchor:{target:door.p,travel:true}},
    block('kit.floor',[0,0,1],[10,.2,16]),
    {id:gate,name:'操作区',p:reach,zone:{size:[4,4,3]}},
    {id:pocket,name:'柜内',p:[0,1.21,-1.34],zone:{size:[.95,1.2,.42]}},
    support,door,...extra]}
  const w=new World(compile([{data:kit,file:'kit.json'}],'studio'))
  try{
    const before=w.save(),report=panelChecks(w,[door])
    assert.deepEqual(w.save(),before,'authoring must not move the real leaf or advance simulation')
    return report[0]
  }finally{w.dispose()}
}
test('Blender / check the whole sweep, including obstacles that miss both endpoint poses',()=>{
  const report=review()
  assert.deepEqual(report.shelf,{id:pocket,supports:[shelf.id]})
  assert.equal(report.samples,132)
  assert.throws(()=>review({extra:[post]}),(e:unknown)=>{
    const {message,detail}=e as {message:string;detail:{blockedBy:string;fraction:number}}
    return message==='panel-obstructed'&&detail.blockedBy===post.id&&detail.fraction>.1&&detail.fraction<.9
  })
  const loose:Entity={...post,body:{mode:'dynamic',shape:'box',size:[.047,.62,.045],mass:1}}
  assert.deepEqual(review({extra:[loose]}).movable,[post.id])
})
test('Blender / refuse sealed or unsupported pockets, unreachable gates, unbounded sweeps',()=>{
  assert.throws(()=>review({extra:[block('kit.plug',[0,1,-1.37],[.2,.1,.07])]}),/pocket-obstructed/)
  assert.throws(()=>review({support:block('kit.pin',shelf.p,[.01,.04,.01])}),/pocket-unsupported/)
  assert.throws(()=>review({reach:[7,1,0]}),/panel-gate-unreachable/)
  const door:Entity={...leaf,slide:{gate,manual:true,seconds:5,travel:[40,0,0]}}
  assert.throws(()=>review({door,reach:[20,1,0]}),/panel-sweep-budget/)
})

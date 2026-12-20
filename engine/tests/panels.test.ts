// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {dist} from '../src/kernel/math'
import {replay} from '../src/kernel/replay'
import {panelPose} from '../src/systems/panels'

await ready()
const id='studio.hatch'
const motion={gate:'studio.reach',seconds:.6,manual:true,hinge:{pivot:[-.5,0,.02] as Vec,angle:-Math.PI/2}}
const panel:Entity={id,name:'器材柜',p:[0,1.21,-1.1],slide:motion,
  view:{kind:'box'},body:{mode:'kinematic',shape:'box',size:[1,1.22,.04]}}
function studio(leaf=panel,extra:Entity[]=[]){
  const pack:Pack={schema:1,id:'studio',map:'studio',title:'摄影室',spawn:'studio.entry',
    entities:[
      {id:'studio.entry',name:'棚内',p:[0,.1,.22],anchor:{target:leaf.p,travel:true}},
      {id:'studio.far',name:'外景',p:[0,.1,5],anchor:{target:leaf.p,travel:true}},
      {id:'studio.floor',name:'地板',p:[0,0,1],body:{mode:'fixed',shape:'box',size:[10,.2,16]}},
      {id:motion.gate,name:'可操作区',p:[0,1,-.2],zone:{size:[4,4,3]}},
      leaf,...extra
    ],rules:[{id:'studio.count',on:{type:'gate.opened',subject:id},do:[{op:'increment',key:'openings',amount:1}]}]}
  return compile([{data:pack,file:'studio.json'}],'studio')
}
const command={type:'panel',id,open:true} as const

test('panel / a local hinge is invariant under yaw and rejects ambiguous or unbounded motion',()=>{
  const quarter=panelPose({...panel,yaw:Math.PI/2},1)
  assert(dist(quarter.p,[.52,1.21,-.62])<1e-8)
  assert.equal(quarter.yaw,0)
  for(const slide of [
    {...motion,travel:[1,0,0]},
    {...motion,seconds:.001},
    {...motion,hinge:{...motion.hinge,angle:0}},
    {...motion,hinge:{...motion.hinge,pivot:[20,0,0]}},
    {...motion,gate:'studio.missing'}
  ])assert.throws(()=>studio({...panel,slide:slide as Entity['slide']}))
})

test('panel / aim, physical pose, rules, checkpoint in motion and replay share one gate state',()=>{
  const def=studio(),w=new World(def),copy=new World(def)
  try{
    w.advance(75)
    assert.equal(w.state.gates[id].fraction,0,'manual leaves wait for a request')
    assert.equal(w.panelFocus()?.id,id)
    const events=w.run(command,'agent')
    const request=events.find(e=>e.type==='gate.requested')!
    assert.equal(request.origin,'agent')
    assert.equal(request.target,'player')
    assert.equal(events.find(e=>e.type==='gate.opening')?.cause,request.id)
    w.advance(26)
    const checkpoint=w.save()
    assert(Math.abs(checkpoint.state.gates[id].fraction-.5)<1e-8)
    copy.load(checkpoint)
    w.advance(72);copy.advance(72)
    assert.equal(w.state.flags.openings,1)
    assert.deepEqual(copy.physics.pose(id),w.physics.pose(id))
    assert.deepEqual(copy.state.gates,w.state.gates)
    assert(dist(w.position(id),[-.48,1.21,-.58])<.001)
    w.run(command,'agent')
    assert.equal(w.state.gates[id].fraction,1,'repeating an explicit request is idempotent')
    w.run({type:'use'})
    w.advance(90)
    assert.equal(w.state.gates[id].fraction,0)
    assert(dist(w.position(id),panel.p)<.001)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
    checkpoint.objects[id].p[0]+=.12
    assert.throws(()=>copy.load(checkpoint),/invalid-gate-pose/)
  }finally{copy.dispose();w.dispose()}
})

test('panel / fixed obstacles and the player stop a rotating edge; no repeated blocked events',()=>{
  for(const actor of [false,true]){
    const w=new World(studio(actor?{...panel,p:[0,1.21,-.42]}:panel,actor?[]:[
      {id:'studio.pole',name:'支架',p:[.145,1.23,-.613],body:{mode:'fixed',shape:'box',size:[.047,.62,.045]}}
    ]))
    try{
      w.run(command)
      w.advance(135)
      const gate=w.state.gates[id]
      assert(gate.fraction>0&&gate.fraction<1,JSON.stringify({actor,gate,p:w.actor.p}))
      assert.equal(gate.blocked,actor?'player':'studio.pole')
      assert.equal(w.events.since(0,{type:'gate.blocked'}).events.length,1)
      if(actor){
        w.run({type:'travel',id:'studio.far'})
        w.advance(90)
        assert.equal(gate.fraction,1)
        assert(!gate.blocked)
      }else{
        w.run({...command,open:false})
        w.advance(90)
        assert.equal(gate.fraction,0)
      }
    }finally{w.dispose()}
  }
})

test('panel / manual sliders use the same request and block out-of-reach or occluded calls',()=>{
  const slider:Entity={...panel,slide:{manual:true,gate:motion.gate,travel:[1.03,0,0],seconds:.57}}
  for(const wall of [true,false]){
    const w=new World(studio(slider,wall?[
      {id:'studio.screen',name:'隔断',p:[0,1,-.55],body:{mode:'fixed',shape:'box',size:[2,2,.05]}}
    ]:[]))
    try{
      if(!wall){
        w.run({type:'use'});w.advance(72)
        assert.equal(w.state.gates[id].fraction,1)
        w.run({type:'travel',id:'studio.far'})
      }
      assert(!w.panelFocus())
      assert.equal(w.run(command,'agent').find(e=>e.type==='command.rejected')?.data?.reason,'not-in-reach')
    }finally{w.dispose()}
  }
})

test('panel / a guided shelf is optional, linked and reachable through an open leaf only',()=>{
  const pocket:Entity={id:'studio.inside',name:'设备层',p:[0,1.21,-1.34],zone:{size:[.95,1.2,.42]}}
  const leaf:Entity={...panel,slide:{...motion,pocket:pocket.id}}
  assert.throws(()=>studio(leaf))
  assert.throws(()=>studio(leaf,[{...pocket,p:[.14,1.21,-1.34]}]))
  assert.throws(()=>studio({...leaf,slide:{...motion,pocket:motion.gate}}))
  const def=studio(leaf,[pocket,
    {id:'studio.lens',name:'镜头箱',p:[0,.21,-.3],body:{mode:'dynamic',shape:'box',size:[.19,.14,.17],mass:.91},grip:{reach:.5}},
    {id:'studio.sill',name:'托板',p:[0,.59,-1.34],body:{mode:'fixed',shape:'box',size:[.95,.04,.42]}}])
  const w=new World(def)
  try{
    w.advance(60)
    assert(!w.storageFocus())
    w.run(command);w.advance(75)
    assert.equal(w.state.gates[id].fraction,1)
    w.run({type:'grab',id:'studio.lens'});w.advance(55)
    assert.equal(w.actor.held,'studio.lens')
    w.run({type:'look',yaw:0,pitch:-.46})
    w.run({type:'move',forward:1,right:0});w.advance(31)
    w.run({type:'move',forward:0,right:0});w.advance(75)
    assert.equal(w.storageFocus()?.id,pocket.id,JSON.stringify({gate:w.state.gates[id],at:w.actor.p,held:w.actor.held,box:w.position('studio.lens')}))
    assert.equal(w.storageFocus()?.inside,true)
    w.run({type:'drop'});w.advance(160)
    assert(w.state.settled.includes('studio.lens/'+pocket.id))
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('settlement / a bouncing prop needs support; the apex of its flight never counts as landed',()=>{
  const ball='studio.ball',zone='studio.volume'
  const def=studio(panel,[
    {id:ball,name:'弹力球',p:[1.53,2.3,.3],body:{mode:'dynamic',shape:'ball',radius:.12,mass:.63,restitution:.77},grip:{reach:.5}},
    {id:zone,name:'检验区',p:[1.53,1.25,.3],zone:{size:[1,2.5,1]}}])
  const w=new World(def),copy=new World(def)
  try{
    let count=0,slowFlight=false
    for(let i=0;i<700;i++){
      const events=w.step(),h=w.position(ball)[1]
      if(h>.26&&Math.abs(w.physics.velocity(ball)[1])<.09)slowFlight=true
      if(events.some(e=>e.type==='zone.settled'&&e.subject===ball&&e.target===zone)){
        count++
        assert(h<.224&&h>.21)
      }
    }
    assert(slowFlight)
    assert.equal(count,1)
    copy.load(w.save());copy.advance(40)
    assert(copy.state.settled.includes(ball+'/'+zone))
  }finally{w.dispose();copy.dispose()}
})

test('settlement / a tiny rebound is filtered and delivery progress survives a short checkpoint',()=>{
  const ball='studio.ball',zone='studio.volume',key=ball+'/'+zone
  const def=studio(panel,[
    {id:ball,name:'弹力球',p:[1.53,2.7448333333333332,.3],body:{mode:'dynamic',shape:'ball',radius:.12,mass:.63,restitution:.77},grip:{reach:.5}},
    {id:zone,name:'检验区',p:[1.53,1.85,.3],zone:{size:[1,3.5,1]}}])
  const w=new World(def),copy=new World(def)
  try{
    const count=()=>w.events.since(0,{type:'zone.settled',subject:ball,target:zone}).events.length
    for(let i=0;i<800&&!w.state.settled.includes(key);i++){
      w.step()
      if(w.state.settling?.[key]!==3)continue
      const checkpoint=w.save()
      copy.load(checkpoint)
      copy.step();assert(!copy.state.settled.includes(key))
      copy.step();assert(copy.state.settled.includes(key),JSON.stringify({start:checkpoint.objects[ball],new:copy.physics.pose(ball),age:copy.state.settling}))
      checkpoint.state.settling![key]=5
      assert.throws(()=>copy.load(checkpoint),/invalid-settling/)
    }
    w.advance(100)
    assert(copy.state.settled.includes(key))
    assert.equal(count(),1)
  }finally{w.dispose();copy.dispose()}
})

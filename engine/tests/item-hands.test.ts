// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {compile} from '../src/content/compiler'
import type {Entity,Pack} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {dist,norm} from '../src/kernel/math'
import {replay} from '../src/kernel/replay'
import {passTicks,exchange} from '../src/systems/hands'

await ready()
const kit:Pack=JSON.parse(readFileSync('content/packs/campus.kit.json','utf8'))
const left='demo.tangerine',right='demo.blue',long='demo.spin'
function item(id:string,model:string,x:number){
  const e=structuredClone(kit.entities!.find(e=>e.id==='kit.'+model)!)
  e.id=id;e.p=[x,1,-3.7]
  return e
}
function studio(extra:Entity[]=[]){
  const pack:Pack={schema:1,id:'demo',map:'demo',title:'双手与道具',spawn:'demo.entry',
    entities:[
      {id:'demo.entry',name:'棚内',p:[0,.1,0],anchor:{target:[0,1.7,-6],travel:true}},
      {id:'demo.away',name:'外景',p:[0,.1,5],anchor:{target:[0,1.7,-6],travel:true}},
      {id:'demo.floor',name:'地板',p:[0,0,1],body:{mode:'fixed',shape:'box',size:[18,.2,18]}},
      item(left,'sun',-3),item(right,'toy',3),item(long,'wave',2),item('demo.photo','camera',-2),
      ...extra
    ],rules:[{id:'demo.shots',on:{type:'toy.launched',where:{hand:'left'}},do:[{op:'increment',key:'hits',amount:1}]}]}
  return compile([{data:pack,file:'demo.json'}],'demo')
}
function send(w:World,cmd:Cmd){
  const events=w.run(cmd,'agent')
  assert.equal(events.find(e=>e.type==='command.rejected')?.data?.reason,undefined,JSON.stringify(cmd))
  return events
}
function deny(w:World,cmd:Cmd,reason:string){
  const events=w.run(cmd,'agent')
  assert.equal(events.find(e=>e.type==='command.rejected')?.data?.reason,reason,JSON.stringify(cmd))
}
function two(w:World){
  w.advance(90);send(w,{type:'equip',id:right,partner:left})
  send(w,{type:'aim',raised:true});w.advance(52)
}
const tool=(w:World,id:string)=>w.equipment().find(u=>u.id===id)!
test('hands / independently held items alternate, travel, release and replay on a second map',()=>{
  const def=studio(),w=new World(def)
  try{
    two(w)
    for(const id of [left,right]){
      const row=tool(w,id)
      assert.equal(row.held,true);assert.equal(row.partner,id===left?right:left)
      assert.equal(w.physics.looseBounds(id).held,true)
      assert.deepEqual(row.hands,[id===left?'left':'right'])
      assert.equal(row.contents?.length,6)
    }
    assert(w.position(left)[0]<-.17&&w.position(right)[0]>.17)
    for(let i=0;i<6;i++){send(w,{type:'activate'});w.advance(10)}
    const shots=w.events.since(0,{type:'toy.launched'}).events
    assert.deepEqual(shots.map(e=>e.subject),[right,left,right,left,right,left])
    assert.equal(w.state.flags.hits,3)
    for(const id of [left,right]){
      assert.equal(tool(w,id).remaining,3)
      assert.equal(w.physics.stored.has(id+'.soft.1'),false)
      assert.equal(w.physics.stored.has(id+'.soft.6'),true)
      const ejected=w.cargo(id+'.soft.1'),stored=w.cargo(id+'.soft.6')
      assert(ejected?.kind==='item'&&ejected.state==='loose'&&ejected.carrier===null)
      assert(stored?.kind==='item'&&stored.state==='stored'&&stored.carrier===id)
    }
    send(w,{type:'travel',id:'demo.away'})
    assert(w.position(left)[2]>4&&w.position(right)[2]>4)
    send(w,{type:'drop',hand:'right'})
    assert.equal(w.actor.held,left);assert.equal(w.actor.device?.side,'left')
    assert(!tool(w,right).held);assert(!w.physics.looseBounds(right).held)
    assert.equal(tool(w,left).remaining,3)
    send(w,{type:'drop'})
    assert(!w.actor.held);assert(!w.physics.looseBounds(left).held)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})
test('hands / a cassette moves before the latch, resumes from a save and never duplicates a soft body',()=>{
  const def=studio(),w=new World(def),copy=new World(def)
  try{
    w.advance(90);send(w,{type:'equip',id:long});send(w,{type:'aim',raised:true});w.advance(52)
    assert.deepEqual(tool(w,long).hands,['right','left'])
    deny(w,{type:'equip',id:right},'incompatible-grips')
    send(w,{type:'activate'});w.advance(24)
    const shot=w.events.since(0,{type:'toy.launched'}).events[0]
    assert(shot);assert(Math.abs(norm(shot.data!.velocity as [number,number,number])-15.4)<1e-5)
    const key=long+'.soft.1',e=w.defs.get(long)!
    assert.equal(w.physics.stored.size,19)
    const request=send(w,{type:'reload'}).find(e=>e.type==='toy.reloading')!
    assert.equal(request.target,long)
    w.advance(70);const saved=w.save()
    const frame=exchange(e,w.state)!
    assert.equal(frame.stage,'exchange')
    assert(norm(frame.offset)>.16)
    assert(!w.physics.stored.has(key))
    copy.load(saved)
    assert.deepEqual(copy.physics.stored.get(long+'.soft.5'),w.physics.stored.get(long+'.soft.5'))
    for(const run of [w,copy]){
      deny(run,{type:'activate'},'device-busy')
      run.advance(frame.seat-frame.age-2)
      assert(!run.physics.stored.has(key))
      run.advance(1)
      assert(run.physics.stored.has(key));assert(!run.physics.dynamic.includes(key))
      const event=run.events.since(request.id,{type:'toy.reloaded'}).events[0]
      assert(event);assert.equal(event.cause,request.id)
      assert.deepEqual(event.data?.returned,[key])
      assert.equal(run.events.trace(event.id).missing,null)
      run.advance(35);assert(!run.actor.device?.feed)
      assert.equal(tool(run,long).contents?.length,8)
    }
    assert.deepEqual(copy.state.devices,w.state.devices)
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{copy.dispose();w.dispose()}
})
test('hands / each refill is interruptible, including the queued second hand',()=>{
  const w=new World(studio())
  try{
    two(w)
    send(w,{type:'activate',hand:'left'});w.advance(15)
    send(w,{type:'activate',hand:'right'});w.advance(15)
    send(w,{type:'reload'});w.advance(44)
    send(w,{type:'cancel'});assert(!w.actor.device?.feed)
    assert.equal(tool(w,left).remaining,5);assert.equal(tool(w,right).remaining,5)
    send(w,{type:'reload'});w.advance(135)
    assert.equal(tool(w,left).remaining,5);assert.equal(tool(w,right).remaining,6)
    assert.equal(w.state.actor.device?.feed?.id,left)
    send(w,{type:'drop'});w.advance(82)
    assert.equal(tool(w,left).remaining,5);assert.equal(tool(w,right).remaining,6)
    assert(!w.actor.held)
  }finally{w.dispose()}
})
test('hands / a handover takes time, preserves object identity, and rejects forged relationships without mutation',()=>{
  const w=new World(studio())
  try{
    w.advance(70);send(w,{type:'equip',id:left,hand:'left'});w.advance(8)
    const before=w.position(left)
    send(w,{type:'swap'});w.advance(passTicks/2-1)
    assert.equal(tool(w,left).side,'left')
    assert(dist(before,w.position(left))>.025)
    w.advance(1);assert.equal(tool(w,left).side,'right')
    w.advance(passTicks/2);assert(!w.actor.device?.pass)
    send(w,{type:'equip',id:right})
    const save=w.save()
    for(const bad of [{id:left},{id:'demo.photo'},{id:long},{id:left+'.soft.1'},{id:right,jam:-2}]){
      const invalid=structuredClone(save)
      invalid.state.actor.device!.offhand=bad
      assert.throws(()=>w.load(invalid),/invalid-device/)
      assert.deepEqual(w.save(),save)
    }
  }finally{w.dispose()}
})
test('hands / one obstructed partner refuses the entire attachment and leaves the first body at rest',()=>{
  const w=new World(studio([{id:'demo.block',name:'墙',p:[-.272,1.27,-.52],body:{mode:'fixed',shape:'box',size:[.1,.5,.11]}}]))
  try{
    w.advance(135)
    const p=w.position(right)
    deny(w,{type:'equip',id:right,partner:left},'no-clearance')
    assert.equal(w.actor.held,null);assert(dist(p,w.position(right))<.002)
    assert(!w.physics.looseBounds(right).held)
  }finally{w.dispose()}
})

test('hands / a post and an oblique wall fold the wrists without pushing the rigid body behind the player',()=>{
  const post:Entity={id:'demo.post',name:'廊柱',p:[.32,1,-2.6],body:{mode:'fixed',shape:'box',size:[.51,4,.41]}}
  const wall:Entity={...post,yaw:.51,body:{mode:'fixed',shape:'box',size:[5,4,.41]}}
  for(const surface of [post,wall])for(const id of [right,long])for(const raised of [false,true]){
    const w=new World(studio([surface]))
    try{
      w.advance(90);send(w,{type:'equip',id})
      send(w,{type:'look',yaw:0,pitch:0});send(w,{type:'aim',raised});w.advance(55)
      send(w,{type:'move',forward:1,right:0})
      let depth=0
      for(let i=0;i<170;i++){
        w.step()
        assert.equal(w.actor.held,id)
        assert(w.actor.p[2]-w.position(id)[2]>.03)
        depth=Math.max(depth,w.actor.device!.brace??0)
        if(i===75){
          const save=w.save()
          w.load(JSON.parse(JSON.stringify(save)))
          assert.equal(w.actor.device!.brace,save.state.actor.device!.brace)
          save.state.actor.device!.brace=2
          assert.throws(()=>w.load(save))
        }
      }
      assert(depth>.5)
      send(w,{type:'move',forward:0,right:0});w.advance(84)
      assert(norm(w.physics.pose(id).spin)<.035)
    }finally{w.dispose()}
  }
})

test('hands / a blocked press cannot fire on withdrawal, and either hand resumes a real shot',()=>{
  const wall:Entity={id:'demo.wall',name:'墙',p:[0,1,-2.6],body:{mode:'fixed',shape:'box',size:[5,4,.41]}}
  for(const id of [right,long]){
    const w=new World(studio([wall]))
    try{
      w.advance(80);send(w,{type:'equip',id,partner:id===right?left:undefined})
      send(w,{type:'aim',raised:true})
      send(w,{type:'move',forward:1,right:0,sprint:true});w.advance(89)
      send(w,{type:'move',forward:0,right:0});w.advance(44)
      assert(tool(w,id).brace!>.7)
      if(id===right){
        assert(tool(w,left).brace!>.7)
        send(w,{type:'drop',hand:'right'})
        assert.equal(w.actor.held,left)
        assert(w.actor.device!.brace!>.7)
      }
      const pressed=send(w,{type:'activate'})
      assert(pressed.some(e=>e.type==='device.interrupted'&&e.data?.reason==='obstructed'))
      send(w,{type:'move',forward:-1,right:0});w.advance(68)
      send(w,{type:'move',forward:0,right:0});w.advance(33)
      assert.equal(w.events.since(0,{type:'toy.launched'}).events.length,0)
      assert.equal(w.actor.device?.brace,undefined)
      send(w,{type:'activate'});w.advance(38)
      assert.equal(w.events.since(0,{type:'toy.launched'}).events.length,1)
    }finally{w.dispose()}
  }
})

test('market / one parcel, two independent hands, tick-accurate arrival and replay',()=>{
  const def=studio(),w=new World(def),copy=new World(def)
  try{
    w.advance(60)
    const order=send(w,{type:'order',id:right,partner:left}).find(e=>e.type==='parcel.ordered')!
    assert.equal(order.target,right)
    const box=w.state.parcel!
    assert.equal(box.cause,order.id)
    assert(!w.actor.held&&box.height>2&&!w.parcelPrompt())
    deny(w,{type:'order',id:'demo.photo'},'order-pending')
    deny(w,{type:'parcel',op:'collect'},'in-transit')
    w.advance(42)
    const saved=w.save()
    copy.resume(saved)
    const invalid=structuredClone(saved)
    invalid.state.parcel!.arrival++
    assert.throws(()=>copy.resume(invalid),/invalid-parcel/)
    for(const sim of [w,copy]){
      const leftTicks=box.arrival-sim.state.tick
      sim.advance(leftTicks-1)
      assert(!sim.parcelPrompt())
      const arrivals=sim.step().filter(e=>e.type==='parcel.arrived')
      assert.equal(arrivals.length,1)
      assert.equal(arrivals[0].cause,order.id)
      assert.equal(sim.parcelPrompt()!.id,right)
      assert.equal(sim.describeActor().parcel?.reachable,true)
      const facts=send(sim,{type:'use'})
      assert.equal(facts.filter(e=>e.type==='parcel.collected').length,1)
      assert.equal(sim.actor.device?.offhand?.id,left)
      assert.equal(sim.actor.held,right)
      assert(!sim.state.parcel)
      deny(sim,{type:'parcel',op:'collect'},'no-parcel')
    }
    // Resume reconstructs Rapier contact manifolds. Positions of loose
    // props can settle by micrometres; ownership and event IDs are exact.
    const restored=copy.save(),live=w.save()
    assert.equal(restored.seq,live.seq)
    assert.deepEqual(restored.state,live.state)
    for(const [id,pose] of Object.entries(live.objects)){
      assert(dist(restored.objects[id].p,pose.p)<.0001,id+' changed location')
      assert(Math.abs(restored.objects[id].q.reduce((sum,v,i)=>sum+v*pose.q[i],0))>.99999,id+' changed orientation')
    }
    assert.deepEqual(replay(def,w.recording).snapshot,w.save())
  }finally{copy.dispose();w.dispose()}
})

test('market / low ceiling, distance, cancellation and direct pickup never duplicate tools',()=>{
  const def=studio([{id:'demo.roof',name:'棚顶',p:[0,2.8,0],body:{mode:'fixed',shape:'box',size:[9,.24,9]}}])
  const w=new World(def)
  try{
    w.advance(60)
    deny(w,{type:'order',id:'demo.away'},'not-a-tool')
    deny(w,{type:'order',id:left,partner:left},'not-a-tool')
    send(w,{type:'order',id:'demo.photo'})
    assert(w.state.parcel!.height<2)
    w.advance(200)
    send(w,{type:'travel',id:'demo.away'})
    deny(w,{type:'parcel',op:'collect'},'parcel-too-far')
    send(w,{type:'parcel',op:'cancel'})
    assert(!w.actor.held&&!w.state.parcel)
    w.advance(50)
    send(w,{type:'order',id:left})
    send(w,{type:'equip',id:left})
    assert(w.step().some(e=>e.type==='parcel.cancelled'&&e.data?.reason==='occupied'))
    assert(!w.state.parcel)
  }finally{w.dispose()}
})

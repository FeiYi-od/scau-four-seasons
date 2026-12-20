// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import type {Entity,Pack,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {replay} from '../src/kernel/replay'
import {World} from '../src/kernel/world'
import {dist,look,plane} from '../src/kernel/math'
import {deskRest,sideLanding} from '../src/systems/chairStep'
import {transferSample} from '../src/systems/transfer'

await ready()
const host='room.chair',slot=host+'.place'
const box=(id:string,p:Vec,size:Vec):Entity=>({id,name:id,p,body:{mode:'fixed',shape:'box',size}})
const chair:Entity={
  ...box(host,[0,.2225,0],[.424,.445,.378]),
  seat:{slots:[{id:'place',at:[0,.2225,0],height:.445,depth:.378}]}
}
const back=box('room.back',[0,.654,.237],[.428,.338,.043])
const desk=box('room.top',[0,.726,-.56],[2.6,.044,.716])
const floor=box('room.floor',[0,-.1,0],[7,.2,7])
function room(items:Entity[]=[],place:Vec=[.39,.014,1.21],seat:Entity=chair,base=[floor],work=[desk,back]){
  const pack:Pack={id:'room',map:'room',title:'Chairs',schema:1,spawn:'room.start',entities:[
    {id:'room.start',name:'Aisle',p:place,anchor:{target:[0,1,0]}},
    ...base,seat,...work,...items]}
  return compile([{file:'chairs',data:pack}],'room')
}
function run(w:World,cmd:Cmd){
  const batch=w.run(cmd,'player')
  const fail=batch.find(e=>e.type==='command.rejected')
  assert(!fail,JSON.stringify({cmd,fail}))
}
function finish(w:World){
  let peak=0,steps=0
  assert(w.actor.transition)
  while(w.actor.transition&&steps++<330){
    const p=w.actor.p
    for(const e of w.step())assert(!['actor.recovered','transfer.blocked'].includes(e.type),JSON.stringify(e))
    peak=Math.max(peak,dist(p,w.actor.p))
  }
  assert(!w.actor.transition)
  assert(peak<.05,'unexpected displacement '+peak)
}
const standing=(w:World)=>!w.actor.transition&&!w.actor.seated&&w.actor.grounded&&w.physics.canStand(w.actor.p)

test('compact chair / a clear aisle and open knee space allow both approaches without crossing the back',()=>{
  for(const side of [-1,1]){
    const other=box('room.post',[-side*.439,.71,0],[.21,1.42,.63])
    const w=new World(room([other],[side*.39,.014,1.21]))
    try{
      w.advance(24)
      assert(!w.physics.canStand([0,.014,0],host))
      const snap=w.save()
      const focus=w.seatChoice()
      assert(focus&&focus.seat.slot===slot)
      assert.deepEqual(w.save(),snap)
      assert(sideLanding(focus.t)&&focus.t.side===side)
      assert(deskRest(w.physics,host,focus.seat.p,0))
      run(w,{type:'use'})
      finish(w)
      assert.equal(w.actor.seated?.slot,slot)
      assert(plane(w.actor.p,[0,0,0])<.002)
      run(w,{type:'stand'})
      finish(w)
      assert(standing(w)&&w.actor.p[2]>.5)
      run(w,{type:'move',forward:-1,right:0})
      const then=w.actor.p[2]
      w.advance(38)
      assert(w.actor.p[2]>then+.42)
      assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
    }finally{w.dispose()}
  }
})

test('compact chair / reverse during the sidestep or during rising, load either way and release reservation',()=>{
  const movable:Entity={...chair,body:{mode:'dynamic',shape:'box',size:[.424,.445,.378],mass:12},grip:{reach:.7}}
  const w=new World(room([],undefined,movable,[floor],[desk]))
  try{
    w.advance(55)
    const where=w.actor.p,origin=w.position(host)
    run(w,{type:'sit',id:slot})
    for(let i=0;i<330&&w.actor.transition&&transferSample(w.actor.transition).stage<.612;i++)w.step()
    assert(w.actor.transition&&transferSample(w.actor.transition).stage>=.612)
    const saved=w.save()
    const damaged=structuredClone(saved)
    damaged.state.actor.transition!.side*=-1
    assert.throws(()=>w.load(damaged))
    assert.deepEqual(w.save(),saved)
    w.load(JSON.parse(JSON.stringify(saved)))
    run(w,{type:'cancel'})
    finish(w)
    assert(standing(w)&&dist(w.actor.p,where)<.006)
    assert(w.physics.object(host).isDynamic())
    run(w,{type:'sit',id:slot});finish(w)
    run(w,{type:'stand'});w.advance(76)
    w.load(JSON.parse(JSON.stringify(w.save())))
    run(w,{type:'cancel'});finish(w)
    assert.equal(w.actor.seated?.slot,slot)
    assert(!w.physics.object(host).isDynamic())
    assert(dist(origin,w.position(host))<.004)
    run(w,{type:'stand'});finish(w)
    assert(standing(w)&&w.physics.object(host).isDynamic())
  }finally{w.dispose()}
})

test('compact chair / no shortcut through a wall, desk cabinet, ankle rail, solid backs or missing floor',()=>{
  for(const [name,blocks,base,table] of [
    ['wall',[box('wall',[0,.951,.674],[5,1.9,.08])]],
    ['cabinet',[box('cabinet',[0,.352,-.49],[2,.704,.493])]],
    ['rail',[box('rail',[0,.118,-.44],[2,.066,.092])]],
    ['sides',[-1,1].map(s=>box('wall'+(s+1),[s*.44,.743,.01],[.122,1.486,.645]))],
    ['pit',[],[box('aisle',[0,-.1,1.7],[6,.2,2.8])]],
    ['no desk',[],[floor],[back]]
  ] as [string,Entity[],Entity[]?,Entity[]?][]){
    const w=new World(room(blocks,undefined,chair,base,table))
    try{
      w.advance(24)
      assert(standing(w),name)
      assert(!w.seatChoice(slot),name)
      assert.equal(w.run({type:'sit',id:slot}).find(e=>e.type==='command.rejected')?.data?.reason,'seat-blocked',name)
      assert(standing(w),name)
    }finally{w.dispose()}
  }
})

test('compact chair / look at one station across an aisle rather than selecting its nearer neighbour',()=>{
  const other={...chair,id:'room.other',p:[.902,.2225,0] as Vec}
  const w=new World(room([other],[.617,.014,.781],chair,[floor],[desk]))
  try{
    w.advance(20)
    for(const [p,key] of [[[0,0,0],slot],[other.p,other.id+'.place']] as [Vec,string][]){
      run(w,{type:'look',yaw:look(w.actor.p,p),pitch:-.48})
      assert.equal(w.seatChoice()?.seat.slot,key)
      run(w,{type:'use'});finish(w)
      assert.equal(w.actor.seated?.slot,key)
      run(w,{type:'stand'});finish(w)
      assert(standing(w))
    }
  }finally{w.dispose()}
})

test('compact chair / a newly obstructed aisle reverses before seating and leaves the original host free',()=>{
  const box:Entity={id:'room.parcel',name:'Parcel',p:[-2,.124,0],
    body:{mode:'dynamic',shape:'box',size:[.218,.248,.228],mass:7},grip:{reach:.78}}
  const w=new World(room([box]),true)
  try{
    w.advance(40)
    const where=w.actor.p
    const target=w.seatChoice()?.t
    assert(target&&sideLanding(target))
    // Drop the parcel from above the swept pose. It falls into the gap
    // after the decision but before the leading shoe gets there.
    assert(w.run({type:'debug.place',id:box.id,p:[target.via[0],2.22,-.048]},'debug')
      .some(e=>e.type==='debug.moved'))
    run(w,{type:'sit',id:slot})
    w.advance(260)
    assert(w.events.since(0).events.some(e=>e.type==='transfer.blocked'&&e.target===box.id))
    assert(standing(w)&&dist(w.actor.p,where)<.009)
    w.run({type:'debug.place',id:box.id,p:[-2,.129,0]},'debug')
    w.advance(8)
    run(w,{type:'use'});finish(w)
    assert.equal(w.actor.seated?.slot,slot)
  }finally{w.dispose()}
})

test('compact chair / navigation stops at the same guarded standing point used by a real sit',()=>{
  const w=new World(room([],[-1.72,.014,1.35]))
  try{
    w.advance(16)
    const before=w.save()
    for(const id of [host,slot]){
      const route=w.space.route({id},'walk')
      assert(route.reachable&&route.arrival&&route.interaction)
      assert.equal(route.interaction.slot,slot)
      const q=route.arrival
      assert(q[2]>.5&&q[0]<-.3&&w.physics.canStand(q))
      assert(w.space.arrived(id,q))
      assert(!w.space.arrived(id,[q[0],q[1]+.4,q[2]]))
      assert(!w.space.arrived(id,[0,0,-1.2]))
    }
    assert.deepEqual(w.save(),before)
  }finally{w.dispose()}
  const blocked=new World(room([box('locked',[0,.35,-.558],[2.3,.7,.585])]))
  try{
    blocked.advance(16)
    assert(!blocked.space.route({id:slot}).reachable)
    assert(!blocked.space.arrived(slot,[.422,.014,.695]))
  }finally{blocked.dispose()}
})

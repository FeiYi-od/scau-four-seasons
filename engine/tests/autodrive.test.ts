// SPDX-License-Identifier: MIT
// node --import tsx --test tests/autodrive.test.ts
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {surfaceFor} from '../src/content/surface'
import {look,plane} from '../src/kernel/math'
import {ready} from '../src/kernel/physics'
import type {Cmd} from '../src/kernel/protocol'
import {World} from '../src/kernel/world'
import {AutoDrive,driveLeg} from '../src/systems/autodrive'

test('auto / a walking tail cannot lead the car past a parking point',()=>{
  const points:Vec[]=[[0,0,0],[0,0,0],[9,0,0],[9,1,4],[1,1,4],[0,0,1]]
  assert.deepEqual(driveLeg(points,[4,1,4]),[points[0],points[2],points[3],[4,1,4]])
  assert.deepEqual(driveLeg(points,points[2]),[points[0],points[2]])
  assert.equal(points.length,6)
})

await ready()
const d=compile(loadSources('campus'),'campus'),surface=surfaceFor(d)!
const at=(x:number,z:number):Vec=>[x,surface.height(x,z),z]
const road=[at(175,486.7),at(227,486.7)]
const cross=[at(184,479.25),at(146.5,498.75)]

test('auto / normal summons, ride physics, steering and braking on the campus',async t=>{
  const w=new World(d,true),base=w.save()
  const go=(cmd:Cmd,n=1)=>{
    w.request(cmd,'agent')
    for(let k=0;k<n;k++)for(const e of w.step()){
      if(['command.rejected','vehicle.impact','vehicle.scraped','actor.recovered','transfer.cancelled'].includes(e.type))
        assert.fail(JSON.stringify(e))
    }
  }
  function start(id:string,[p,target]:Vec[],angle=0){
    w.load(base)
    const a=w.actor,drive=new AutoDrive()
    go({type:'visit',p,yaw:look(p,target)+angle},14)
    go({type:'summon',id},10)
    go({type:'ride',id})
    go({type:'move',forward:0,right:0},(a.transition?.duration??0)+13)
    assert.equal(a.riding,id)
    go({type:'pin',p:target},2)
    assert.equal(drive.start(w,a.destination),undefined)
    assert(drive.active)
    return drive
  }
  function run(id:string,path:Vec[],angle=0){
    const drive=start(id,path,angle),a=w.actor,v=w.state.vehicles[id]
    const events:string[]=[],seq=w.events.seq
    drive.onEnd=reason=>events.push(reason)
    let ticks=0
    while(drive.active&&ticks++<2400){
      const input=drive.sample(w,a.destination,false)
      assert(input)
      go({type:'move',...input})
    }
    assert(!drive.active,'timeout')
    assert.equal(events.length,1)
    assert.equal(a.riding,id)
    assert(Math.abs(v.speed)<.02,'still rolling when the control was released')
    const p:Vec=[...a.p]
    go({type:'move',forward:0,right:0},60)
    assert(plane(a.p,p)<.05,'rollaway')
    const arrived=w.events.since(seq).events.some(e=>e.type==='navigation.arrived'&&e.target==='navigation.pin')
    const gap=plane(a.p,path[1])
    t.diagnostic([id,angle,events[0],ticks,gap.toFixed(3)].join(' '))
    return {message:events[0],arrived,gap}
  }
  try{
    await t.test('manual input, saved-state changes and moving the same pin interrupt before a stale steering update',()=>{
      const c=start('fleet.blue',road),a=w.actor
      assert(c.sample(w,a.destination,false))
      assert.equal(c.sample(w,a.destination,true),undefined)
      assert(!c.active)
      assert.equal(c.start(w,a.destination),undefined)
      w.load(w.save())
      assert.equal(c.sample(w,w.actor.destination,false),undefined)
      assert(!c.active)
      assert.equal(c.start(w,w.actor.destination),undefined)
      go({type:'pin',p:at(207,486.7)})
      assert(c.sample(w,w.actor.destination,false)?.brake)
      assert(!c.active)
    })
    for(const [id,angle] of [['fleet.blue',Math.PI/2],['fleet.so7',Math.PI/4],['fleet.so7',Math.PI/2]] as const)
      await t.test('road with initial heading offset '+id+' '+angle,()=>{
        const {message,arrived,gap}=run(id,road,angle)
        assert(arrived&&gap<1.6,message+' '+gap)
      })
    await t.test('the gate to Liuyi route clears the narrow wall gap before accelerating',()=>{
      // Use the normal spawn and approach. On the old .62 m sampling grid
      // both neighbouring steering candidates clipped the gate near z=543.
      w.load(base)
      const id='fleet.so7',drive=new AutoDrive()
      go({type:'travel',id:'campus.gate'},20)
      go({type:'summon',id},15)
      go({type:'ride',id})
      go({type:'move',forward:0,right:0},(w.actor.transition?.duration??0)+25)
      assert.equal(w.actor.riding,id)
      go({type:'mark',id:'campus.liuyi'},2)
      assert.equal(drive.start(w,w.actor.destination),undefined)
      for(let tick=0;tick<1800&&w.actor.p[2]>504;tick++){
        const input=drive.sample(w,w.actor.destination,false)
        assert(input,'stopped at the gate')
        go({type:'move',...input})
      }
      assert(w.actor.p[2]<=504,'still waiting inside the pinch point')
      assert(drive.active)
    })
    await t.test('the car steers round an offset parked bike and finishes without contact',()=>{
      const {message,arrived,gap}=run('fleet.so7',cross)
      assert(arrived&&gap<1.6,message+' '+gap)
    })
    await t.test('a full-width obstruction leaves no escape, brakes and releases the driver',()=>{
      // Deliberately close every lateral alternative across the straight.
      const blocked=w.physics.blocked.bind(w.physics)
      w.physics.blocked=(p,...args)=>p[0]>198&&p[0]<203?'temporary.crossing':blocked(p,...args)
      try{
        const {message,arrived,gap}=run('fleet.so7',road)
        assert(!arrived&&gap>26&&message.includes('障碍'),message+' '+gap)
      }finally{w.physics.blocked=blocked}
    })
    await t.test('a two-wheeler can take the same crossing without a premature stop',()=>{
      const {arrived,gap}=run('fleet.cycle',cross,Math.PI)
      assert(arrived&&gap<1.6)
    })
  }finally{w.dispose()}
})

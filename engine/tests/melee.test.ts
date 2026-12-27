// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {eventCatalog} from '../src/kernel/catalog'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'

function makeWorkshop(){
  const base=loadSources('workshop')
  return new World(compile(base,'workshop'),true)
}

test('unarmed punch & kick alternate sides, knock dynamic props, and stay in event catalog',async()=>{
  await ready()
  const w=makeWorkshop()
  try{
    const known=eventCatalog(w.def)
    const itemId=w.physics.dynamic[0]
    assert.ok(itemId,'workshop should have a dynamic prop')

    // Place a dynamic prop directly 1.05m in front of the player (yaw=0 -> -Z).
    const ap=w.actor.p
    w.run({type:'look',yaw:0,pitch:0})
    w.run({type:'debug.place',id:itemId!,p:[ap[0],ap[1]+.65,ap[2]-1.05],yaw:0,velocity:[0,0,0]},'debug')
    w.advance(2)

    // 1. Punch (right fist first)
    const ev1=w.run({type:'melee',op:'punch'})
    assert.ok(ev1.some(e=>e.type==='melee.swing'&&e.data?.kind==='punch'&&e.data?.side===1))
    let hitEv:typeof ev1=[]
    for(let i=0;i<18;i++)hitEv.push(...w.step())
    assert.ok(hitEv.some(e=>e.type==='melee.hit'&&e.target===itemId&&e.data?.kind==='punch'),'punch should hit prop')
    const velAfterPunch=w.physics.velocity(itemId!)
    assert.ok(Math.hypot(...velAfterPunch)>2.0,'punched prop should gain real velocity')

    // 2. Second punch within combo window alternates to left fist (side = -1)
    const ev2=w.run({type:'melee',op:'punch'})
    assert.ok(ev2.some(e=>e.type==='melee.swing'&&e.data?.kind==='punch'&&e.data?.side===-1))
    w.advance(30)

    // Return the loose prop to the kick arc below the fist trajectory.
    w.run({type:'debug.place',id:itemId!,p:[ap[0],ap[1]+.24,ap[2]-.94],yaw:0,velocity:[0,0,0]},'debug')
    w.advance(2)
    w.run({type:'melee',op:'kick'})
    let kickEvents:typeof ev1=[]
    for(let i=0;i<22;i++)kickEvents.push(...w.step())
    assert.ok(kickEvents.some(e=>e.type==='melee.hit'&&e.target===itemId&&e.data?.kind==='kick'))

    // Verify all emitted melee/ragdoll events are registered in eventCatalog
    for(const e of [...ev1,...hitEv,...ev2,...kickEvents]){
      assert.ok(Object.hasOwn(known,e.type),`unregistered event type: ${e.type}`)
    }
  }finally{w.dispose()}
})

test('ragdoll flop launches, blocks normal actions, supports save/load, and recovers cleanly',async()=>{
  await ready()
  const w=makeWorkshop()
  try{
    const startEvents=w.run({type:'melee',op:'flop'})
    assert.ok(startEvents.some(e=>e.type==='ragdoll.started'&&e.subject==='player'))
    assert.ok(w.state.ragdoll,'ragdoll state should be active')

    // Save/load round-trip while ragdoll is active must validate cleanly
    const saved=w.save()
    w.load(saved)
    assert.ok(w.state.ragdoll,'ragdoll state should survive save/load')

    // Normal jump rejected while tumbling, cancel recovers early
    const rej=w.run({type:'jump'})
    assert.ok(rej.some(e=>e.type==='command.rejected'&&e.data?.reason==='in-transition'))

    const rec=w.run({type:'cancel'})
    assert.ok(rec.some(e=>e.type==='ragdoll.recovered'&&e.subject==='player'))
    assert.equal(w.state.ragdoll,undefined)

    // Auto-recovery after FLOP_TICKS
    w.run({type:'melee',op:'flop'})
    let autoRecovered=false
    for(let i=0;i<240;i++){
      if(w.step().some(e=>e.type==='ragdoll.recovered'&&e.subject==='player')){autoRecovered=true;break}
    }
    assert.ok(autoRecovered,'ragdoll should auto-recover after duration')
    assert.equal(w.state.ragdoll,undefined)
  }finally{w.dispose()}
})

test('GTA Left-Click smart attack: 3-hit combo finishes with kick and low targets auto-kick',async()=>{
  await ready()
  const w=makeWorkshop()
  try{
    // Move away from any low objects into open space
    w.run({type:'debug.pose',p:[0,w.actor.p[1],0],yaw:Math.PI,pitch:0},'debug')
    w.advance(2)

    // Hit 1 in open air -> right punch
    const h1=w.run({type:'melee',op:'attack'})
    assert.ok(h1.some(e=>e.type==='melee.swing'&&e.data?.kind==='punch'&&e.data?.side===1))
    w.advance(20)

    // Hit 2 -> left side (punch or random kick)
    const h2=w.run({type:'melee',op:'attack'})
    assert.ok(h2.some(e=>e.type==='melee.swing'&&e.data?.side===-1))
    w.advance(30)

    // Hit 3 (combo finisher) -> guaranteed kick!
    const h3=w.run({type:'melee',op:'attack'})
    assert.ok(h3.some(e=>e.type==='melee.swing'&&e.data?.kind==='kick'),'3rd combo hit should auto-kick')
    w.advance(120) // reset combo

    // Looking down at the ground should request a low kick even on the first strike.
    w.run({type:'look',yaw:0,pitch:-.7})
    const lowEv=w.run({type:'melee',op:'attack'})
    assert.ok(lowEv.some(e=>e.type==='melee.swing'&&e.data?.kind==='kick'),'aiming low should auto-kick on first hit')

    // Kicking a parked two-wheeler (e-bike/bike) tips it over into real loose Rapier physics!
    const bike=w.rides.find(e=>e.ride&&!e.ride.cabin&&!e.ride.cart&&e.body?.shape==='box')
    if(bike){
      const bp=w.position(bike.id)
      w.run({type:'debug.pose',p:[bp[0],bp[1],bp[2]+1.2],yaw:0,pitch:0},'debug')
      w.advance(30)
      w.run({type:'melee',op:'kick'})
      let bikeEvents:typeof lowEv=[]
      for(let i=0;i<24;i++)bikeEvents.push(...w.step())
      assert.ok(bikeEvents.some(e=>e.type==='melee.hit'&&e.target===bike.id),'kick should hit parked bike')
      assert.ok(w.state.vehicles[bike.id].fall,'kicked bike should enter loose falling state')
      const savedFallen=w.save()
      w.load(savedFallen)
      assert.ok(w.state.vehicles[bike.id].fall,'fallen bike state from melee should survive save/load')
    }
  }finally{w.dispose()}
})

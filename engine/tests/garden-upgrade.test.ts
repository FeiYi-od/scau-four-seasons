// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Pack,Resurfacing,Vec} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {VehicleRestoreError} from '../src/kernel/upgrade'
import {dist,look,plane} from '../src/kernel/math'
import {vehicleFoot} from '../src/systems/riding'
import {cabinEntries} from '../src/systems/cabin'

await ready()
// Reproduce the original body centres. Retaining the old slab underneath
// the new mesh lets us reproduce the buried saves with real commands.
const repark:Record<string,Vec>={
  'fleet.cycle':[96,.650979,455],'fleet.moped':[110.2,.650979,455],
  'fleet.so7':[147,.8475,452.05],'fleet.cove':[164.2,.92,455.62]
}
const change:Resurfacing={base:'arena.floor',layer:'garden',rise:3.55,
  cover:['garden-ridge','garden-return','garden-flight','garden-porch','garden-terrace']}
const to=compile(loadSources('campus'),'campus').compatibility!
function scenario(repark:Record<string,Vec>){
  const old=loadSources('campus')
  for(const e of (old.find(s=>s.file==='content/vehicles/parking.json')!.data as Pack).entities)
    if(repark[e.id])e.p=repark[e.id]
  const original=compile(old,'campus')
  function registration(replacement:Resurfacing){
    const inputs=loadSources('campus')
    const atlas=inputs.find(i=>i.upgrades)!
    const bases=atlas.upgrades!.find(r=>r.resurfaced?.some(c=>c.base===change.base))!.resurfaced!
    const resurfaced=bases.map(({base})=>({...replacement,base}))
    atlas.upgrades=[{from:[original.compatibility!],to,repark,resurfaced}]
    return compile(inputs,'campus')
  }
  const updated=registration(change)
  return {original,updated,registration}
}
const {original,updated,registration}=scenario(repark)
// The historical lane at 147,452 is now clear. Exercise the obstruction
// and explicit-recovery paths with a separate occupied edge, next to the
// actual grove-06 trunk. Keep the old save coordinates for the open case.
const verge=scenario({...repark,'fleet.so7':[151.5,.8475,457.58]})

function outside(w:World,id:string){
  const s=w.defs.get(id)!.ride!,v=w.state.vehicles[id]
  const foot=vehicleFoot(w.position(id),s,v.yaw,v.pitch,v.roll)
  const via=cabinEntries(foot,s,v)[0]
  w.run({type:'debug.pose',p:via,yaw:look(via,foot)},'debug');w.advance(18)
  assert.equal(w.focus()?.id,id)
}
test('garden restores / exact original bays, walking clearance and a moving car keep distinct contact states',()=>{
  const before=new World(original,true),w=new World(updated)
  try{
    const id='fleet.cove'
    outside(before,id)
    const walking=before.save(),here=walking.state.actor
    assert.equal(w.resume(walking),'upgrade')
    for(const key of Object.keys(repark))assert(dist(w.position(key),w.defs.get(key)!.p)<.001)
    const top=w.physics.support(w.actor.p)!
    assert(top.id.startsWith('surface.garden-ridge.')&&top.y>2.6)
    assert(plane(w.actor.p,here.p)<.0001&&w.actor.yaw===here.yaw)
    assert(Math.abs(w.actor.p[1]-top.y-(here.p[1]-.1))<.001)
    assert.deepEqual(before.save(),walking)
    w.advance(12)
    assert(w.actor.grounded&&w.actor.p[1]>2.6)

    before.run({type:'ride',id});before.advance(before.actor.transition!.duration+3)
    before.run({type:'move',forward:1,right:0});before.advance(40)
    const drive=before.save(),car=drive.state.vehicles[id]
    assert.equal(w.resume(drive),'upgrade')
    assert.equal(w.actor.riding,id)
    const restored=w.state.vehicles[id]
    assert(restored.odometer>0&&restored.speed>0)
    assert.equal(restored.odometer,car.odometer)
    assert.equal(restored.speed,car.speed)
    assert.equal(restored.yaw,car.yaw)
    assert(w.actor.p[1]>2.6&&plane(w.actor.p,drive.state.actor.p)<.0001)
    w.advance(12)
    assert(restored.odometer>car.odometer&&w.actor.p[1]>2.6)
    assert.deepEqual(before.save(),drive)
  }finally{before.dispose();w.dispose()}
})

test('garden restores / no interrupted boarding or automatic escape through a tree',()=>{
  const before=new World(verge.original,true),w=new World(verge.updated)
  try{
    const id='fleet.so7'
    outside(before,id)
    before.run({type:'ride',id});before.advance(50)
    const active=w.save()
    assert.throws(()=>w.resume(before.save()),(e:unknown)=>e instanceof VehicleRestoreError&&e.vehicle===id)
    before.advance(185)
    assert.equal(before.actor.riding,id)
    const input=before.save()
    assert.throws(()=>w.resume(input),(e:unknown)=>e instanceof VehicleRestoreError&&
      e.vehicle===id&&e.message==='changed-vehicle-clearance'&&!!e.obstacle)
    assert.deepEqual(before.save(),input)
    assert.deepEqual(w.save(),active)
  }finally{before.dispose();w.dispose()}
})

test('garden restores / compiler rejects an unregistered wall family and enforces the signed rise limit',()=>{
  assert.throws(()=>registration({...change,cover:['garden-pavilion']}),/invalid-checkpoint-grade/)
  const before=new World(original,true),w=new World(registration({...change,rise:1}))
  try{
    outside(before,'fleet.cove')
    const active=w.save()
    assert.throws(()=>w.resume(before.save()),/changed-support/)
    assert.deepEqual(w.save(),active)
  }finally{before.dispose();w.dispose()}
})

test('garden restores / explicit recovery parks the confirmed driver without losing progress or writing into a busy bay',()=>{
  const before=new World(verge.original,true),w=new World(verge.updated)
  try{
    const id='fleet.so7',options={recover:'parking',vehicle:id} as const
    before.run({type:'appearance',outfit:'trail',reel:true,mask:true})
    before.state.flags['visit.proof']=true
    outside(before,id)
    before.run({type:'ride',id});before.advance(45)
    const boarding=before.save()
    assert.equal(boarding.state.actor.transition?.kind,'mount')
    before.advance(185)
    before.run({type:'move',forward:1,right:0});before.advance(15)
    const source=before.save(),initial=w.save(),bay=w.defs.get(id)!.p
    assert(source.state.vehicles[id].odometer>0&&source.state.vehicles[id].speed>0)
    assert.throws(()=>w.resume(source,{recover:'parking',vehicle:'fleet.cove'}),
      (e:unknown)=>e instanceof VehicleRestoreError&&e.vehicle===id)
    const busy=structuredClone(source)
    busy.objects['kit.case'].p=[...bay]
    assert.throws(()=>w.resume(busy,options),/recovery-parking-unavailable/)
    const corrupt=structuredClone(source)
    corrupt.state.vehicles[id].odometer=-1
    assert.throws(()=>w.resume(corrupt,options),/invalid-vehicle/)
    assert.deepEqual(w.save(),initial)
    for(const snapshot of [boarding,source]){
      const old=structuredClone(snapshot)
      assert.equal(w.resume(snapshot,options),'upgrade')
      assert.equal(w.actor.riding,id)
      assert.equal(w.actor.transition,null)
      assert.equal(w.state.vehicles[id].odometer,snapshot.state.vehicles[id].odometer)
      assert.equal(w.state.vehicles[id].speed,0)
      assert.deepEqual(w.state.appearance,snapshot.state.appearance)
      assert.deepEqual(w.state.flags,snapshot.state.flags)
      assert(dist(w.position(id),bay)<.025)
      w.advance(10)
      assert.equal(w.state.vehicles[id].speed,0)
      w.run({type:'dismount'});w.advance(185)
      assert(!w.actor.riding&&!w.actor.transition&&w.actor.grounded)
      assert.deepEqual(snapshot,old)
    }
    assert.deepEqual(before.save(),source)
  }finally{before.dispose();w.dispose()}
})

test('garden restores / recovery of an unattended vehicle leaves the pedestrian in place',()=>{
  const before=new World(verge.original,true),w=new World(verge.updated)
  try{
    const id='fleet.so7'
    before.advance(18)
    const source=before.save()
    source.state.vehicles[id].lastUsed=source.state.tick
    assert.throws(()=>w.resume(source),(e:unknown)=>e instanceof VehicleRestoreError&&e.vehicle===id)
    assert.equal(w.resume(source,{recover:'parking'}),'upgrade')
    assert(dist(w.position(id),w.defs.get(id)!.p)<.025)
    assert(!w.actor.riding&&!w.actor.transition)
    assert(dist(w.actor.p,source.state.actor.p)<.02)
  }finally{before.dispose();w.dispose()}
})

test('garden restores / the cleared original lane accepts a real driver without recovery',()=>{
  const before=new World(original,true),w=new World(updated)
  try{
    const id='fleet.so7'
    outside(before,id)
    before.run({type:'ride',id});before.advance(50)
    assert.throws(()=>w.resume(before.save()),(e:unknown)=>e instanceof VehicleRestoreError&&e.vehicle===id)
    before.advance(185)
    const driving=before.save()
    assert.equal(driving.state.actor.riding,id)
    assert.equal(w.resume(driving),'upgrade')
    assert.equal(w.actor.riding,id)
    assert(plane(w.actor.p,driving.state.actor.p)<.001&&w.actor.p[1]>2)
    assert.equal(w.state.vehicles[id].odometer,driving.state.vehicles[id].odometer)
    assert.deepEqual(before.save(),driving)
    w.advance(18);assert.equal(w.actor.riding,id)
  }finally{before.dispose();w.dispose()}
})

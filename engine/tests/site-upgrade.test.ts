// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {simulationKey} from '../src/content/compatibility'
import {priorDistrict} from '../src/content/districtRevision'
import {sitePositions} from '../src/content/reliefRevision'
import {siteReleases} from '../src/content/reliefRevision'
import {surfaceFor} from '../src/content/surface'
import type {Pack} from '../src/content/schema'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist,plane} from '../src/kernel/math'

await ready()
const inputs=loadSources('campus')
const route=inputs.find(p=>p.atlas)!.upgrades!.find(r=>r.reliefHistory)!
const sites=route.reliefHistory!.revision!.alignment!
const earlier=sites.earlier!
const current=compile(inputs,'campus')
// Build a real source world with its original positions. In particular,
// the player's saved vehicle poses do not come from an upgrade rule.
for(const input of inputs)for(const e of (input.data as Pack).entities){
  const old=sites.positions[e.id]
  if(old){
    e.p=[...old]
    if(e.plot)e.plot.base=old[1]
  }
}
const original=compile(inputs,'campus')

test('site survey / admit only the signed parent, released map and verified previews',()=>{
  assert.equal(current.compatibility,simulationKey(current))
  // Check the signed survey in its original atlas. The newer district
  // layers each have an independently reproducible pre-survey sibling.
  const rows=inputs.find(p=>p.atlas)!.upgrades!
  let base=current
  const history:{key:string;changes:NonNullable<(typeof rows)[number]['onGroundChange']>}[]=[]
  while(base.compatibility!==route.to){
    const step=rows.find(r=>r.to===base.compatibility&&r.district)
    assert(step?.district)
    const key=simulationKey({...base,entities:sitePositions(base,sites.positions)})
    history.unshift({key,changes:step.onGroundChange??[]})
    base=priorDistrict(base,step.district,step.from[0]).parent
  }
  const aligned={...base,entities:sitePositions(base,sites.positions)}
  assert.equal(simulationKey(aligned),sites.from)
  assert.equal(original.compatibility,history.at(-1)?.key??sites.from)
  assert.notEqual(current.compatibility,original.compatibility)
  assert.equal(simulationKey({...aligned,atlas:{...aligned.atlas!,layers:aligned.atlas!.layers!.slice(0,-1)}}),sites.parent)
  const relief=current.atlas!.layers!.at(-1)!.sha256
  const later=(n:number)=>{
    const onGroundChange=history.slice(n).flatMap(r=>r.changes)
    return onGroundChange.length?{onGroundChange}:{}
  }
  assert.deepEqual(current.siteUpgrades,[
    {from:earlier.playable.map(r=>r.from),relief,entriesOnly:true,...later(0),
      arrivals:route.reliefHistory!.approaches!.map(({id,target,tail})=>({id,p:tail.at(-1),target}))},
    {from:[earlier.parent],relief,...later(0)},
    {from:[sites.from],...later(0)},
    {from:[sites.parent],relief,...later(0)},
    ...history.map(({key},i)=>({from:[key],...later(i+1)}))
  ])
  assert.deepEqual(siteReleases(base,sites,true),[sites.from])
  const moved=structuredClone(sites)
  moved.positions['campus.engineering'][1]+=.001
  assert.throws(()=>siteReleases(base,moved,true),/invalid-checkpoint-site/)
  const preview=structuredClone(sites)
  preview.previews=[{from:'0'.repeat(64),positions:sites.positions}]
  assert.throws(()=>siteReleases(base,preview,true),/invalid-checkpoint-site/)
  const bad=loadSources('campus')
  const packet=bad.find(p=>p.atlas)!.upgrades!.find(r=>r.reliefHistory)!
  packet.reliefHistory!.revision!.alignment!.earlier!.playable[1].from='0'.repeat(64)
  assert.throws(()=>compile(bad,'campus'),/invalid-checkpoint-site/)
  const changed={...base,entities:base.entities.map(e=>e.id==='fleet.stock.139'?
    {...e,p:[e.p[0]+.01,e.p[1],e.p[2]] as typeof e.p}:e)}
  assert.throws(()=>siteReleases(changed,sites,true),/invalid-checkpoint-site/)
})

test('site survey / preserve a borrowed bike, all bays and the selected destination without another relief pass',()=>{
  const w=new World(original),copy=new World(current)
  try{
    const id='fleet.commuter.hs-067-09',target='district.tsexpress.aisle'
    w.run({type:'summon',id});w.advance(30)
    assert.ok(dist(w.position(id),w.defs.get(id)!.p)>1)
    w.run({type:'mark',id:target})
    const save=w.save(),unchanged=structuredClone(save)
    assert.throws(()=>copy.load(save),/incompatible-save/)
    assert.equal(copy.resume(save),'upgrade')
    assert.deepEqual(save,unchanged)
    const after=copy.save()
    assert.equal(after.compatibility,current.compatibility)
    assert.equal(after.state.actor.destination,target)
    assert.deepEqual(after.state.vehicles,save.state.vehicles)
    for(const key of Object.keys(save.state.vehicles))
      assert.ok(dist(after.objects[key].p,save.objects[key].p)<.001,key)
    assert.equal(copy.resume(after),'exact')
    assert.throws(()=>copy.resume({...save,compatibility:'0'.repeat(64)}),/incompatible-save/)
    const broken=structuredClone(save)
    broken.state.vehicles[id].yaw=NaN
    const before=copy.save()
    assert.throws(()=>copy.resume(broken))
    assert.deepEqual(copy.save(),before)
  }finally{copy.dispose();w.dispose()}
})

test('site survey / both old stops settle on the new pavement in the same XZ column',()=>{
  const w=new World(original),copy=new World(current)
  try{
    for(const id of ['huashan.lakegate','campus.engineering']){
      const save=w.save(),old=w.defs.get(id)!.p,next=copy.defs.get(id)!.p
      save.state.actor.p=[...old]
      save.state.actor.grounded=true
      save.state.lastSafe.p=[...old]
      assert.equal(copy.resume(save),'upgrade')
      assert.equal(plane(copy.actor.p,old),0)
      assert.ok(Math.abs(copy.actor.p[1]-next[1])<.025,id)
      assert.deepEqual(copy.state.lastSafe.p,copy.actor.p)
      const fresh=copy.save()
      assert.equal(copy.resume(fresh),'exact')
      assert.deepEqual(copy.actor.p,fresh.state.actor.p)
      copy.advance(22)
      assert.ok(copy.actor.grounded&&!copy.actor.water&&plane(copy.actor.p,old)<.02,id)
      assert.ok(Math.abs(copy.actor.p[1]-next[1])<.025,id)
    }
  }finally{copy.dispose();w.dispose()}
})

test('site survey / apply relief once to the old parent and never again to a playable preview',()=>{
  const surface=surfaceFor(current)!,w=new World(original),copy=new World(current)
  try{
    const x=524.5,z=461.5,h=surface.height(x,z)
    const rise=surface.layers!.relief!.at(x,z,'terraces')
    assert.ok(Math.abs(rise-.225)<.001)
    for(const key of [sites.parent,sites.from,earlier.parent,...earlier.playable.map(p=>p.from)]){
      const save=w.save()
      save.version=save.compatibility=key
      save.state.actor.grounded=true
      save.state.actor.p=[x,h+.013-(key===sites.parent||key===earlier.parent?rise:0),z]
      const before=structuredClone(save)
      assert.equal(copy.resume(save),'upgrade')
      assert.deepEqual(save,before)
      assert.equal(plane(copy.actor.p,save.state.actor.p),0)
      assert.ok(Math.abs(copy.actor.p[1]-h-.013)<.025,key)
    }
  }finally{copy.dispose();w.dispose()}
})

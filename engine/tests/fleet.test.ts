// SPDX-License-Identifier: MIT
import {preDepot,preGarage,preParcel} from './fixtures/preGarage'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {strict as assert} from 'node:assert'
import {compile} from '../src/content/compiler'
import {beforeArt,beforeFive,buildingParents,beforeRelief as surveyParent} from './fixtures/preArt'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {dist,look,plane,vadd} from '../src/kernel/math'
import {toVehicle,vehicleClearance,vehicleFoot,vehicleQ} from '../src/systems/riding'
import {surfaceFor} from '../src/content/surface'
import {matchesPlace,placeMatcher} from '../src/content/places'
import {personalFleet} from '../src/ui/vehicles'
import {designs} from '../scripts/qa/vehicle-designs'
import {replay} from '../src/kernel/replay'
import {vehicleSignals} from '../src/view/vehicleLighting'

await ready()
const def=compile(loadSources('campus'),'campus')
const units=JSON.parse(readFileSync('content/vehicles/stock.json','utf8')).units as
  {id:string;pitch:number;yaw:number;asset:string;p:Vec;approach:Vec;exit:number}[]
const bike=units.find(u=>u.id==='fleet.stock.023')!

test('parking / real entities expose the upstream unit, authored slope, asset and independent pose',()=>{
  const w=new World(def)
  try{
    assert.equal(units.length,220)
    const bays=w.physics.stream!.data.west!.bikeBays
    const moved=new Set([172,173,174,175,176,177,178,179,184,185,186,187].map(n=>'fleet.stock.'+n))
    assert.equal(bays.length,moved.size)
    assert.deepEqual(new Set(bays.map(b=>b.id)),moved)
    const checkBays=(world:World)=>{
      assert.deepEqual(world.physics.fleet.displaced,moved)
      for(const bay of bays){
        const u=units.find(u=>u.id===bay.id)!,e=world.defs.get(u.id)!,v=world.state.vehicles[u.id]
        assert.deepEqual(bay.from,u.p)
        assert.equal(bay.asset,u.asset)
        assert.equal(v.pitch,bay.pitch)
        assert.equal(v.yaw,bay.yaw??u.yaw)
        assert(dist(bay.p,vehicleFoot(world.position(u.id),e.ride!,v.yaw,v.pitch))<.001,u.id)
        assert(world.physics.fleet.near(bay.p,1).includes(e),u.id)
        assert(!world.physics.fleet.near(u.p,1).includes(e),u.id)
      }
    }
    checkBays(w)
    const surveyed=w.save()
    // The new-game layout must leave the upstream definitions intact.
    // Return the twelve bikes to their original bays, then load both saves.
    for(const bay of bays){
      const e=w.defs.get(bay.id)!,v=w.state.vehicles[e.id]
      v.yaw=e.yaw??0
      v.pitch=e.ride!.parkPitch??0
      w.physics.warp(e.id,e.p,vehicleQ(v.yaw,v.pitch))
    }
    assert.equal(w.physics.fleet.displaced.size,0)
    assert.equal(personalFleet(w).filter(e=>e.tags?.includes('shared')).length,0)
    const corrected=new Set<string>()
    if(surfaceFor(def)?.layers?.relief?.entries?.sites.has('relief-steps-205381523'))
      for(const n of [84,85,86,87,88])corrected.add('fleet.stock.0'+n)
    const library=new Set<string>()
    if(surfaceFor(def)?.layers?.relief?.entries?.heights.has(938735))
      for(const n of [119,120,121])library.add('fleet.stock.'+n)
    const ids=new Set<string>()
    const westEave=new Set(['001','002','097','098','099','100','101'].map(code=>'fleet.stock.'+code))
    for(const [i,u] of units.entries()){
      const e=w.defs.get(u.id)!,v=w.state.vehicles[u.id]
      assert.equal(e.view?.asset,u.asset)
      assert.equal(e.ride!.parkPitch,u.pitch)
      assert(dist(u.p,vehicleFoot(e.p,e.ride!,u.yaw,u.pitch))<.001)
      assert.equal(v.yaw,u.yaw)
      const foot=vehicleFoot(w.position(u.id),e.ride!,v.yaw,v.pitch)
      if(westEave.delete(u.id)){
        const shift=u.id==='fleet.stock.097'||u.id==='fleet.stock.098'?-.27:0
        const rest=w.physics.fleet.fittedBay(e.id)!
        assert(rest&&v.pitch===rest.pitch)
        assert(dist(w.position(u.id),rest.p)<.001)
        assert(plane(rest.p,[e.p[0]+shift,e.p[1],e.p[2]])<.001)
        w.physics.ensure(foot)
        const top=w.physics.support(foot,.09,.09,[u.id])
        assert(top?.id.startsWith('surface.songshan-market-floor.')&&Math.abs(top.y-foot[1])<.018)
      }else if(corrected.delete(u.id)){
        assert.equal(v.pitch,0)
        const origin=vehicleFoot(e.p,e.ride!,u.yaw,0)
        assert(dist(foot,[origin[0],2.023,origin[2]])<.0001)
        w.physics.ensure(foot)
        assert.equal(w.physics.support(foot,.08,.09,[u.id])?.id,'surface.relief-steps-205381523.24.17')
      }else if(library.delete(u.id)){
        const edge=u.id==='fleet.stock.120'
        if(edge)assert.ok(Math.abs(v.pitch-.014)<.0005)
        else assert.equal(v.pitch,0)
        const center=vehicleFoot(e.p,e.ride!,u.yaw,v.pitch)
        assert(dist(foot,[center[0],edge?4.16048:4.153,center[2]])<.0005)
        w.physics.ensure(foot)
        assert.equal(w.physics.support(foot,.08,.09,[u.id])?.id,'surface.ground.-16.0')
      }else{
        assert.equal(v.pitch,u.pitch)
        assert(dist(u.p,foot)<.001)
      }
      assert(w.physics.fleet.near(u.p,1).includes(e))
      assert(!ids.has(u.id));ids.add(u.id)
      assert(JSON.stringify(def.index[u.id]).includes('stock.json#/units/'+i))
    }
    assert.equal(corrected.size,0)
    assert.equal(library.size,0)
    assert.equal(westEave.size,0)
    const sample=w.defs.get(units[0].id)!,other=structuredClone(sample)
    other.ride!.maxSpeed-=1
    assert.equal(designs([sample,structuredClone(sample),other]).length,2)
    const copy=new World(def)
    try{
      copy.load(surveyed)
      checkBays(copy)
      copy.load(w.save())
      assert.equal(copy.physics.fleet.displaced.size,0)
      assert.equal(copy.rides.length,w.rides.length)
    }finally{copy.dispose()}
  }finally{w.dispose()}
})

test('parking / Teaching II cars start in their fitted stalls and a saved move stays independent',()=>{
  const street=JSON.parse(readFileSync('content/vehicles/street-parked.json','utf8')).units as
    {id:string;asset:string;p:Vec;yaw:number;pitch:number}[]
  const w=new World(def),copy=new World(def)
  try{
    const p=w.physics,fresh=w.save(),initial=new Set(p.fleet.displaced)
    for(const asset of ['wagon','fastback','hatch','sedan']){
      const id='fleet.street.teaching-'+asset,u=street.find(row=>row.id===id)!
      const source=def.entities.find(e=>e.id===id)!,e=w.defs.get(id)!,r=e.ride!,v=w.state.vehicles[id]
      assert.equal(u.asset,asset)
      assert.equal(e.view?.asset,asset)
      assert.equal(source.ride!.parkPitch,u.pitch)
      assert(dist(vehicleFoot(source.p,source.ride!,u.yaw,u.pitch),u.p)<.001,id)
      assert.equal(v.yaw,u.yaw)
      assert.equal(v.pitch,r.parkPitch)
      assert.deepEqual(p.fleet.fittedBay(id),{p:w.position(id),pitch:v.pitch})
      assert(!initial.has(id),id)
      assert(p.fleet.near(e.p,.01).includes(e),id)
      const foot=vehicleFoot(w.position(id),r,v.yaw,v.pitch)
      assert(plane(foot,u.p)<.001,id)
      p.ensure(foot)
      assert.equal(vehicleClearance(p,e,foot,v.yaw,v.pitch),null,id)
      for(const hub of [r.frontHub!,r.rearHub!]){
        const errors=[-.5,.5].map(side=>{
          const tyre=vadd(foot,toVehicle([side*r.cabin!.track,0,hub[2]],v.yaw,v.pitch))
          const hit=p.support(tyre,.08,.12,[id])
          assert(hit&&hit.id.startsWith('surface.ground.'),id)
          return tyre[1]-hit.y
        })
        assert(errors.every(d=>Math.abs(d)<.016),id)
        assert(Math.abs(errors[0]+errors[1])<.0002,id)
      }
      // A changed position survives load. Returning to the fitted stall
      // clears just this car without affecting independently moved bikes.
      p.warp(id,vadd(e.p,[0,0,1]),vehicleQ(v.yaw,v.pitch))
      const moved=w.save()
      assert.equal(copy.resume(moved),'exact')
      assert.deepEqual(copy.physics.fleet.displaced,new Set([...initial,id]))
      assert.deepEqual(copy.position(id),moved.objects[id].p)
      assert.deepEqual(copy.state.vehicles[id],moved.state.vehicles[id])
      p.warp(id,e.p,vehicleQ(v.yaw,v.pitch))
      assert.deepEqual(p.fleet.displaced,initial)
    }
    assert.equal(copy.resume(fresh),'exact')
    assert.deepEqual(copy.physics.fleet.displaced,initial)
    const restored=copy.save()
    assert.deepEqual(restored.state.vehicles,fresh.state.vehicles)
    for(const {id} of copy.rides){
      assert.deepEqual(restored.objects[id].p,fresh.objects[id].p,id)
      assert.deepEqual(restored.objects[id].q,fresh.objects[id].q,id)
    }
  }finally{w.dispose();copy.dispose()}
})

test('parking / explicit mobile number can ping, summon and replay without moving its neighbour',()=>{
  const w=new World(def)
  try{
    const id=bike.id,neighbour=units.find(e=>e.id!==id&&e.asset===bike.asset)!.id
    const still=w.position(neighbour)
    w.advance(8);w.run({type:'bell',id})
    assert.equal(vehicleSignals(w.state,id).head,1)
    assert.equal(vehicleSignals(w.state,neighbour).head,0)
    w.advance(18);assert.equal(vehicleSignals(w.state,id).head,0)
    w.advance(15);assert.equal(vehicleSignals(w.state,id).head,1)
    w.advance(17);assert.equal(vehicleSignals(w.state,id).head,0)
    w.run({type:'summon',id});w.advance(8)
    assert.equal(w.focus()?.id,id)
    assert(w.physics.fleet.displaced.has(id))
    assert(w.physics.fleet.near(w.actor.p,3.6).some(e=>e.id===id))
    assert(!w.physics.fleet.near(bike.p,2).some(e=>e.id===id))
    assert(personalFleet(w).some(e=>e.id===id))
    assert.deepEqual(w.position(neighbour),still)
    assert.deepEqual(replay(w.def,w.recording).snapshot,w.save())
  }finally{w.dispose()}
})

test('parking / a dormant sensor is invalidated for both a warp and a return to the exact original bay',()=>{
  const w=new World(def,true)
  try{
    w.advance(3)
    const id=bike.id,zone=w.zones.find(e=>!e.zone!.door)!
    const old=w.physics.pose(id)
    const moved=w.run({type:'debug.place',id,p:zone.p},'debug')
    assert(moved.some(e=>e.type==='zone.entered'&&e.subject===id&&e.target===zone.id))
    assert.equal(w.step().filter(e=>e.type==='zone.entered'&&e.subject===id).length,0)
    w.physics.warp(id,old.p,old.q)
    Object.assign(w.state.vehicles[id],{pitch:bike.pitch,yaw:bike.yaw})
    assert(!w.physics.fleet.displaced.has(id))
    assert(w.step().some(e=>e.type==='zone.exited'&&e.subject===id&&e.target===zone.id))
  }finally{w.dispose()}
})

test('parking / gaze picks a particular number and a moving exit clears the next staggered row',()=>{
  for(const u of units.filter(e=>['023','025','026','147','172','174'].includes(e.id.slice(-3)))){
    const w=new World(def,true)
    try{
      // The new aisle is to the right of 174 (175 is on its left).
      // The same local offset turns with 172 at the copy shop.
      const bay=w.physics.stream!.data.west!.bikeBays.find(b=>b.id===u.id)
      const foot=bay?.p??u.p
      const approach=bay?vadd(foot,toVehicle([.655,.04,.12],bay.yaw??u.yaw,bay.pitch)):u.approach
      w.run({type:'debug.pose',p:approach,yaw:look(approach,foot)},'debug');w.advance(9)
      assert.equal(w.focus()?.id,u.id)
      w.run({type:'use'});w.advance(w.actor.transition!.duration+2)
      assert.equal(w.actor.riding,u.id)
      w.run({type:'move',forward:u.exit,right:0})
      for(let t=0;t<162&&Math.hypot(w.actor.p[0]-foot[0],w.actor.p[2]-foot[2])<1.45;t+=4)w.advance(4)
      const before=w.state.vehicles[u.id].speed,at=w.events.seq
      assert(Math.abs(before)>1)
      w.run({type:'use'})
      const save=w.save()
      assert.equal(save.state.actor.transition?.rolling,before)
      w.advance(90)
      const after=w.events.since(at).events
      assert(after.some(e=>e.type==='vehicle.dismounted'),u.id)
      assert(!after.some(e=>e.type==='transfer.cancelled'),u.id)
      assert(!w.actor.riding)
      const copy=new World(def)
      try{
        copy.load(save);copy.advance(90)
        assert(!copy.actor.riding&&!copy.actor.transition,u.id)
        assert(dist(copy.actor.p,w.actor.p)<.03)
      }finally{copy.dispose()}
    }finally{w.dispose()}
  }
})

test('directions / parking aisles and numbered machines do not follow the machine to its next bay',()=>{
  const w=new World(def),id='fleet.commuter.hs-067-01'
  try{
    w.advance(12)
    const unchanged=w.save(),before=w.physics.stream!.loads
    const old=w.space.route({id},'walk')
    assert.ok(old.reachable&&old.arrival&&old.boarding?.id===id)
    assert.ok(old.via.includes('walk.'+id))
    assert.ok(dist(old.arrival,w.defs.get(id)!.ride!.access!.stand)<.06)
    assert.equal(w.physics.stream!.loads,before)
    assert.deepEqual(w.save(),unchanged)
    w.run({type:'summon',id});w.advance(5)
    assert.equal(w.focus()?.id,id)
    assert.equal(w.space.progress(old,old.arrival).arrived,false)
    const plan=w.space.route({id},'walk')
    assert.ok(plan.reachable&&plan.arrival&&plan.boarding?.id===id)
    assert.ok(!plan.via.includes('walk.'+id))
    assert.ok(plan.distance<6)
    assert.ok(dist(old.arrival,plan.arrival)>500)
    assert.ok(dist(w.position(id),plan.arrival)>.66)
    assert.equal(w.space.progress(plan,plan.arrival).arrived,true)
    w.run({type:'use'});w.advance(w.actor.transition!.duration+2)
    assert.equal(w.actor.riding,id)
  }finally{w.dispose()}
})
test('directions / exact public badge, archived key and common vehicle types are searchable',()=>{
  const matches=(s:string)=>def.entities.filter(e=>e.ride&&matchesPlace(def,e,placeMatcher(s))).map(e=>e.id)
  for(const query of ['#113','113号车','小黄113','车牌113'])assert.deepEqual(matches(query),['fleet.stock.113'])
  for(const query of ['H6716','hs-067-16','自行车H6716'])assert.deepEqual(matches(query),['fleet.commuter.hs-067-16'])
  assert.ok(matches('单车').includes('fleet.commuter.pond-001-02'))
  assert.ok(!matches('电车').includes('fleet.commuter.pond-001-02'))
})
const huashanEastBase='d04625270b470e630c6cc44248b39192027bd6f923c87f2ea5d746e1c98b1deb'
const afterHuashanEast=['3091900fd59393c910663279596872c434b3001eb135379a1c077ac337f8e261',
  'a52fd5dd480b8f92ae2f2eae44313e165bef66edd7065da75eaf3ff29cac09ba']
// Later maps already contain both the east lots and the shuttle bays.
// An upgrade from those baselines must never repark a vehicle a second time.
const beforePoolJoin='9db5c6b0f87165cdc12834b05b1d8c9f51c31e0c3e4ce25176049da4523a10dc'
const beforeBankJoin='e9236f4c94c9724d96ea9b4d878032b73b3f7c99a82d14f336df898669d1fa8f'
// Both previous cabinet installations postdate the parking moves. Neither
// of their save upgrades may change a player's vehicle ownership or bays.
const firstCabinet='dbccd5da10ca4da22d64b92ac0dc0350a477d3ca9d76c2aa096d7d48e25c7d3f'
const secondCabinet='f2ed94af5006c78531d2a10053159e41f9832c7d962716c5bbcbbbc72d50c43a'
const beforeCollection='ae7e1ef8ded9b3d9149927a149bdac6c635b4e3b97140871200c51bf944b12a1'
const beforeExpressPath='9255ffa0f23784923c453507cc04d23e40e7018678e90f57f2d385136f657044'
// Ground-only upgrades start with the full Huashan fleet already in place.
const beforeNorthField='0a202b9ef03bcd8531e41cf00b3526fd53b0c5d6b5ff106c5f8dcdf1969d4dc8'
const beforeResurvey='36a715e9d7f9430d5971a453803c51c486bb1ddfff381e50bc84d239a166ba26'
// This release already has the revised HS67 bays. The earlier survey
// keeps the east lots but still needs the second HS67 move.
const beforeEntries='2a3de9de61b2b36ef992ba6a3b558e9588110d349c4d8cfe07c77c63409d8903'
// Moving the Xiyuan entrance changes the unmounted map hash, never a parking bay.
const beforeDoorApproach='d58d4fda65f70aea354ed79f8255bd5293be50d35ab351a13cc1a2fbfc58adc7'
const alreadyParked=[beforeFive,...buildingParents,beforeArt,beforeDoorApproach,beforeNorthField,'909770c39132b360c3b230f53824b2b86be44b943013943b8ac4d5fb21f3b05f',
  '469da498af1f8ce138239bbc5286c9e916f636bab4904b0a9e991c17e8e78643',beforePoolJoin,beforeBankJoin,firstCabinet,secondCabinet,beforeCollection,
  'd37a4f990f2dde9ae5c8d2ddcdae2910003609b5300c11158757f1272e948832',
  '08ae0e7bb4d69c74aa02e182ee4b05d0282e3169d08401b693166aa78b1dd780',
  '9ecb00f413ae424dcd1811a730c88291a233bb5ff346982ffdffa0f4c21c4307',
  '76d7c186d3f31867a2f734370a8e3a6a5e47ab23f243c7c2269a23ece11f2f74',
  'fbbf35ad96ddf37937c9e3f644214da6a12276692e059ce86b8fb875121e89e2',
  'dc4f18a106e030272450cf24cb511c986d8fbf2a6f75b47511a675691a813beb',
  'c74386eaccaa2d664b3044d7801b4d2993b79459a1fc0d17a50ba7e46a68f825',
  '5c2c17f88ce2bef1d41b79a59cf31666b8b7f7a4d2cd30538ceaed8b94dcd338',
  '523d0f800ec7f7345a51ea956cf746d6c7bcbdfb930ecacc5a4fdd86b193d0e7',beforeExpressPath,
  // The two survey previews and the completed shore predate the depot.
  // All three already have the existing east and loop parking spaces.
  '16c1205afef291ce47ffecb7b075433baa5f4d94c06540403b9ff8f194863c6e',
  'd4ede3b56ce501caa8d50b3c14219be9754d18a7fefe1beef5a708559ff0d3d3',
  'a4552a463cec274baccd9e7c55fc97a9b5da607b1b7a5d6e7120fcbffed9f2bc',
  '676b8c47cc582e4d02433248d964052439d02fc5356cc0d66c9fc50e61c96af1',
  beforeEntries,
  '079bf67abba8265617555a2e6b07c0684a7300f158f97ff205c971933cdba6fc']
const depotRoster=def.entities.filter(e=>e.tags?.includes('depot.parked')).map(e=>e.id)
assert.equal(depotRoster.length,29)
const loopBays=['fleet.arrow','fleet.cove','fleet.furrow','fleet.orchard','fleet.ruby']
test('checkpoints / a new walking path leaves a borrowed bike, parked fleet and active destination in place',()=>{
  const w=new World(def),copy=new World(def)
  try{
    const id='fleet.commuter.hs-067-09',target='district.tsexpress.aisle'
    assert(!w.run({type:'summon',id}).some(e=>e.type==='command.rejected'))
    w.advance(30)
    assert(dist(w.position(id),w.defs.get(id)!.p)>1)
    w.run({type:'mark',id:target})
    w.advance(10)
    const full=w.save(),data=preDepot(w.save())
    assert.equal(data.state.actor.destination,target)
    data.version=data.compatibility=beforeExpressPath
    const input=structuredClone(data)
    assert.equal(copy.resume(data),'upgrade')
    assert.deepEqual(data,input)
    const after=copy.save()
    assert.equal(after.state.actor.destination,target)
    assert.deepEqual(after.state.vehicles,full.state.vehicles)
    for(const key of Object.keys(data.state.vehicles))
      assert(dist(after.objects[key].p,data.objects[key].p)<.001,key)
    const route=copy.space.route({id:target},'walk')
    assert(route.reachable&&route.arrival&&dist(route.arrival,w.defs.get(target)!.p)<.06)
  }finally{w.dispose();copy.dispose()}
})

test('checkpoints / the new Huashan ground preserves every current bay and borrowed vehicle',()=>{
  const w=new World(def),copy=new World(def)
  try{
    const rule=def.upgrades!.find(r=>r.from.includes(beforePoolJoin))!
    assert(rule&&rule.from.includes(beforeBankJoin))
    assert.deepEqual(Object.keys(rule.repark!),['fleet.arrow'])
    assert.deepEqual(rule.parked,['fleet.parcel42',...depotRoster])
    assert(!w.run({type:'summon',id:'fleet.stock.139'}).some(e=>e.type==='command.rejected'))
    w.advance(30)
    const expected=w.save(),data=preParcel(w.save())
    data.version=data.compatibility=beforePoolJoin
    const original=structuredClone(data)
    assert.equal(copy.resume(data),'upgrade')
    assert.deepEqual(data,original)
    const next=copy.save()
    assert.deepEqual(next.state.vehicles,expected.state.vehicles)
    for(const id of Object.keys(data.state.vehicles)){
      assert(dist(next.objects[id].p,data.objects[id].p)<.001,id)
    }
  }finally{w.dispose();copy.dispose()}
})

for(const prior of [firstCabinet,secondCabinet])
test('checkpoints / unchanged lobby and borrowed and parked vehicles after cabinet refit · '+prior.slice(0,7),()=>{
  const w=new World(def),copy=new World(def)
  try{
    const rule=def.upgrades!.find(r=>r.from.includes(prior))
    assert(rule)
    assert.deepEqual(Object.keys(rule.repark!),['fleet.arrow'])
    assert.deepEqual(rule.parked,['fleet.parcel42',...depotRoster])
    const called='fleet.commuter.hs-067-09'
    assert(!w.run({type:'summon',id:called}).some(e=>e.type==='command.rejected'))
    w.advance(30)
    assert.ok(dist(w.position(called),w.defs.get(called)!.p)>1)
    w.run({type:'travel',id:'campus.arcade'},'agent')
    w.advance(36)
    const expected=w.save(),save=preParcel(w.save())
    assert.ok(dist(save.state.actor.p,w.position('campus.arcade'))<.1)
    save.version=save.compatibility=prior
    const original=structuredClone(save)
    assert.equal(copy.resume(save),'upgrade')
    assert.deepEqual(save,original)
    const after=copy.save()
    assert.deepEqual(after.state.vehicles,expected.state.vehicles)
    assert.ok(dist(after.state.actor.p,save.state.actor.p)<.001)
    for(const id of Object.keys(save.state.vehicles))
      assert.ok(dist(after.objects[id].p,save.objects[id].p)<.001,id)
  }finally{w.dispose();copy.dispose()}
})
test('checkpoints / before and after the Xiyuan edit the same survey keeps the same borrowed vehicle',()=>{
  const player=new World(def),copy=new World(def)
  try{
    const id='fleet.commuter.hs-067-01'
    assert(!player.run({type:'summon',id}).some(e=>e.type==='command.rejected'))
    player.advance(30)
    const input=player.save()
    for(const hash of [beforeDoorApproach,surveyParent]){
      const rule=def.upgrades!.find(r=>r.from.includes(hash))!
      assert.deepEqual(Object.keys(rule).sort(),['from','onGroundChange','relief'])
      assert.deepEqual(rule.onGroundChange,def.upgrades!.find(r=>r.from.includes(beforeArt))!.onGroundChange)
      const data=structuredClone(input)
      data.version=data.compatibility=hash
      assert.equal(copy.resume(data),'upgrade')
      assert.ok(dist(copy.position(id),input.objects[id].p)<.001)
      assert.equal(copy.state.vehicles[id].yaw,input.state.vehicles[id].yaw)
    }
  }finally{player.dispose();copy.dispose()}
})
test('checkpoints / Huashan east and loop bays move only unclaimed vehicles',()=>{
  const ids=['fleet.stock.139','fleet.post']
  const rule=def.upgrades!.find(r=>r.from.includes(huashanEastBase))!
  assert.deepEqual(Object.keys(rule.repark!).sort(),[...ids,...loopBays].sort())
  for(const r of def.upgrades!)for(const id of ids)
    assert.equal(Number(!!r.parked?.includes(id))+Number(!!r.repark?.[id]),
      Number(![...alreadyParked,...afterHuashanEast,beforeResurvey,surveyParent].includes(r.from[0])),r.from[0]+' '+id)
  const w=new World(def),copy=new World(def)
  try{
    const data=preGarage(w,huashanEastBase)
    for(const id of ids){
      data.objects[id].p=[...rule.repark![id]]
      assert.ok(dist(data.objects[id].p,w.position(id))>1,id)
    }
    const original=structuredClone(data)
    assert.equal(copy.resume(data),'upgrade')
    assert.deepEqual(data,original)
    for(const id of ids)assert.deepEqual(copy.position(id),w.position(id))
    for(const id of ids){
      assert.ok(!w.run({type:'summon',id}).some(e=>e.type==='command.rejected'),id)
      w.advance(30)
      const used=preGarage(w,huashanEastBase)
      assert.equal(copy.resume(used),'upgrade')
      assert.ok(dist(copy.position(id),w.position(id))<.001)
    }
  }finally{w.dispose();copy.dispose()}
})
test('checkpoints / the 16 former HS67 bays move as one set, without reclaiming a borrowed bike',()=>{
  const ids=def.entities.filter(e=>e.tags?.includes('site.hs')&&e.ride).map(e=>e.id)
  assert.equal(ids.length,16)
  const from='1f0bfd1fd73e0a82133f6e17244e6a5df3eb4bc82198c0020f5c8c782555ec5e'
  const rule=def.upgrades!.find(r=>r.from.includes(from))!
  const revision=def.upgrades!.find(r=>r.from.includes(beforeResurvey))!
  const history=JSON.parse(readFileSync('content/campus/bay-history.json','utf8'))
  assert.deepEqual(revision.repark,history['hs67-lower-court'])
  assert.deepEqual(Object.keys(revision.repark!).sort(),[...ids].sort())
  // Only the earlier survey needs another move from its lower court.
  for(const r of def.upgrades!)for(const id of ids){
    const entered=Number(!!r.parked?.includes(id))+Number(!!r.repark?.[id])
    assert.equal(entered,Number(![huashanEastBase,...alreadyParked,...afterHuashanEast,surveyParent].includes(r.from[0])),r.from[0]+' '+id)
  }
  const w=new World(def),copy=new World(def)
  try{
    const called=ids[8]
    assert(!w.run({type:'summon',id:called}).some(e=>e.type==='command.rejected'))
    w.advance(30)
    const data=preGarage(w,from)
    for(const id of ids)if(id!==called)data.objects[id].p=[...rule.repark![id]]
    const input=structuredClone(data)
    assert.equal(copy.resume(data),'upgrade')
    assert.deepEqual(data,input)
    assert.ok(dist(copy.position(called),rule.repark![called])>50)
    assert.ok(dist(copy.position(called),w.position(called))<.001)
    for(const id of ids)if(id!==called){
      assert.ok(dist(copy.position(id),w.defs.get(id)!.p)<.001,id)
      assert.equal(copy.state.vehicles[id].yaw,w.state.vehicles[id].yaw)
    }
  }finally{copy.dispose();w.dispose()}
})
test('checkpoints / re-site only the unused original, never a summoned machine or invalid data',()=>{
  const id='fleet.stock.102',w=new World(def),copy=new World(def)
  try{
    const rule=def.upgrades!.find(r=>r.repark?.[id])!
    const old=()=>{const data=w.save()
      data.version=rule.from[0];data.compatibility=rule.from[0]
      for(const k of rule.parked??[]){delete data.state.vehicles[k];delete data.objects[k]}
      for(const k of rule.introduced??[])delete data.objects[k]
      return data
    }
    const home=w.position(id)
    const data=old()
    data.objects[id].p=[...rule.repark![id]]
    assert.ok(dist(data.objects[id].p,home)>5)
    assert.equal(copy.resume(data),'upgrade')
    assert.deepEqual(copy.position(id),home)
    const bad=structuredClone(data)
    bad.state.vehicles[id].yaw=NaN
    const before=copy.save()
    assert.throws(()=>copy.resume(bad))
    assert.deepEqual(copy.save(),before)
    w.run({type:'summon',id});w.advance(30)
    const borrowed=old()
    assert.ok(dist(borrowed.objects[id].p,home)>50)
    assert.equal(copy.resume(borrowed),'upgrade')
    assert.ok(dist(copy.position(id),w.position(id))<.001)
    assert.equal(copy.state.vehicles[id].lastUsed,w.state.vehicles[id].lastUsed)
  }finally{copy.dispose();w.dispose()}
})

test('checkpoints / a used vehicle remains borrowed while empty loop bays move to the verge',()=>{
  const w=new World(def),copy=new World(def)
  try{
    for(const base of afterHuashanEast){
      const rule=def.upgrades!.find(r=>r.from.includes(base))!
      assert.deepEqual(Object.keys(rule.repark!).sort(),loopBays)
      const data=preGarage(w,base)
      for(const id of loopBays)data.objects[id].p=[...rule.repark![id]]
      data.state.vehicles['fleet.arrow'].lastUsed=0
      assert.equal(copy.resume(data),'upgrade')
      for(const id of loopBays){
        assert(dist(copy.position(id),id==='fleet.arrow'?rule.repark![id]:w.position(id))<.001,id)
      }
    }
  }finally{w.dispose();copy.dispose()}
})

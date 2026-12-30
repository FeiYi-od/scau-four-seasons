// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {mkdirSync,mkdtempSync,readFileSync,rmSync,symlinkSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join,resolve} from 'node:path'
import test from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {registerSurface,surfaceFor} from '../src/content/surface'
import {lip} from '../src/content/huashanLake'
import {applyStreetAccess,streetPaths} from '../src/content/reliefAccess'
import {priorSurvey} from '../src/content/reliefRevision'
import {entryKerb,huashanPath} from '../src/content/entryKerb'
import {World} from '../src/kernel/world'
import {courseFoot,gateSlab,thresholdFoot} from '../src/kernel/entryUpgrade'
import {solidTerrace} from '../src/kernel/lectureUpgrade'
import {archFoot} from '../src/kernel/archUpgrade'
import {yuquanFloor,yuquanFoot,yuquanTyres,yuquanShoulder} from '../src/kernel/yuquanUpgrade'
import {zhiyuanFoot} from '../src/kernel/zhiyuanUpgrade'
import {courtShoulder} from '../src/content/teachingCourt'
import {copingFoot,onCoping} from '../src/kernel/copingFoot'
import {onCourtEdge} from '../src/kernel/courtFoot'
import {pitchBankSource} from '../src/content/pitchBank'
import {northCourt,northBasin} from '../src/content/zhuyuanCourt'
import {yanshanKind} from '../src/content/yanshanPorch'
import {landingFoot} from '../src/kernel/landingUpgrade'
import {poyangFoot} from '../src/kernel/poyangUpgrade'
import {dingyingSide} from '../src/content/dingyingKerb'
import {GeometryPlacements} from '../src/adapters/mapGeometryPlacement'
import {yanshanApron} from '../src/content/yanshanFootings'
import {ready} from '../src/kernel/physics'
import {RADIUS} from '../src/kernel/protocol'
import type {Vec} from '../src/content/schema'
import {dist,look,plane,vadd,yawQ,zero} from '../src/kernel/math'
import {planTransfer,transferSample} from '../src/systems/transfer'
import {courtyardCabin} from '../src/kernel/gradedCabin'
import {toVehicle,vehicleClearance,vehicleFoot} from '../src/systems/riding'
import {beforeArtSources,beforeArt,beforeRelief,buildingParents} from './fixtures/preArt'
import {priorDistrict} from '../src/content/districtRevision'
import {preDepot} from './fixtures/preGarage'

await ready()

// Generate a genuine save from the parent, with all its route approvals,
// without editing the installed atlas or copying its 3D assets.
function unmounted(){
  const dir=mkdtempSync(join(tmpdir(),'wushan-parent-'))
  try{
    const file='content/campus/atlas.json',atlas=JSON.parse(readFileSync(file,'utf8'))
    assert.equal(atlas.layers.pop().path,'campus/relief.bin.gz')
    assert.equal(atlas.layers.pop().path,'campus/five.bin.gz')
    assert.equal(atlas.layers.pop().path,'campus/buildings.bin.gz')
    assert.equal(atlas.layers.pop().path,'campus/art24.bin.gz')
    mkdirSync(join(dir,'content/campus'),{recursive:true})
    symlinkSync(resolve('public'),join(dir,'public'),'junction')
    writeFileSync(join(dir,file),JSON.stringify(atlas))
    return compile(beforeArtSources(),'campus',{root:dir})
  }finally{rmSync(dir,{recursive:true,force:true})}
}
const parent=unmounted(),now=compile(loadSources('campus'),'campus')
const old=surfaceFor(parent)!,next=surfaceFor(now)!
const eastGate='9255ffa0f23784923c453507cc04d23e40e7018678e90f57f2d385136f657044'
const previews=[
  '16c1205afef291ce47ffecb7b075433baa5f4d94c06540403b9ff8f194863c6e',
  'd4ede3b56ce501caa8d50b3c14219be9754d18a7fefe1beef5a708559ff0d3d3'
]
const finishedShore='a4552a463cec274baccd9e7c55fc97a9b5da607b1b7a5d6e7120fcbffed9f2bc'
const beforeCourts='676b8c47cc582e4d02433248d964052439d02fc5356cc0d66c9fc50e61c96af1'
const beforeResurvey='36a715e9d7f9430d5971a453803c51c486bb1ddfff381e50bc84d239a166ba26'
const courtBikes=next.layers?.relief?.entries?.sites.has('relief-steps-205381523')?
  [84,85,86,87,88].map(n=>'fleet.stock.0'+n):[]
const libraryBikes=next.layers?.relief?.entries?.heights.has(938735)?
  [119,120,121].map(n=>'fleet.stock.'+n):[]
// Pitch in milliradians, independently measured against the new apron.
const marketPitch=new Map(['001','002','097','098','099','100','101'].map((n,i)=>
  ['fleet.stock.'+n,[14.06,13.18,-6.31,-6.44,-5.17,4.59,13.92][i]] as const))
const beforeEntries='2a3de9de61b2b36ef992ba6a3b558e9588110d349c4d8cfe07c77c63409d8903'

test('relief / only the exact parent and its approved older saves are admitted',()=>{
  const approvals=parent.upgrades!.flatMap(r=>r.from)
  assert.equal(parent.compatibility,beforeRelief)
  const local=now.upgrades!.find(r=>r.from.includes(beforeArt))!.onGroundChange!
  const prior=parent.upgrades!.find(r=>r.from.includes(eastGate))!
  const base={...prior,onGroundChange:[...prior.onGroundChange!,...local]}
  assert.equal(base.parked?.length,29)
  // All three contain the survey and predate the depot, north field and
  // east approach. Only the two earlier ones need the bank correction.
  for(const trial of previews){
    assert.deepEqual(now.upgrades!.filter(r=>r.from.includes(trial)),
      [{...base,from:[trial],relief:next.layers!.relief!.file.sha256,bankOnly:true}])
  }
  const patch=next.layers!.relief!
  const courts=patch.spec.terraces?{relief:patch.file.sha256,terracesOnly:true}:{}
  assert.deepEqual(now.upgrades!.filter(r=>r.from.includes(finishedShore)),[{...base,from:[finishedShore],...courts}])
  const playable=now.upgrades!.filter(r=>r.from.includes(beforeCourts))
  assert.deepEqual(playable,patch.spec.terraces?[{from:[beforeCourts],...courts,onGroundChange:local}]:[])
  const previousWorld=now.upgrades!.filter(r=>r.from.includes(beforeResurvey))
  assert.equal(previousWorld.length,1)
  assert.equal(previousWorld[0].relief,patch.entries?patch.file.sha256:undefined)
  assert.equal(previousWorld[0].entriesOnly,patch.entries?true:undefined,'never lift the already surveyed campus twice')
  const currentSurvey=now.upgrades!.filter(r=>r.from.includes(beforeEntries))
  assert.deepEqual(currentSurvey,patch.entries?[{from:[beforeEntries],onGroundChange:local,relief:patch.file.sha256,entriesOnly:true,
    arrivals:[{id:'campus.xy.stairdoor',p:[-1112.3108,2.39734,-453.1434],target:[-1115.7495,3.707,-456.6591]}]}]:[])
  assert.equal(Object.keys(previousWorld[0].repark!).length,16)
  assert.equal(now.upgrades!.flatMap(r=>r.from).length,approvals.length+6+buildingParents.length+playable.length+previousWorld.length+currentSurvey.length)
  for(const hash of [...approvals,parent.compatibility!]){
    const rules=now.upgrades!.filter(r=>r.from.includes(hash))
    assert.equal(rules.length,1)
    assert.equal(rules[0].relief,next.layers!.relief!.file.sha256)
  }
  const inputs=loadSources('campus'),source=inputs.find(p=>p.atlas)!
  const rule=source.upgrades!.find(r=>r.to===beforeArt&&r.relief)!
  const oldTrial=source.upgrades!.find(r=>r.to===beforeArt&&r.priorRelief)!
  const previous=oldTrial.priorRelief!
  oldTrial.priorRelief='a'.repeat(64)
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-previous-relief/)
  oldTrial.priorRelief=previous
  const history=rule.reliefHistory!
  const priorDoor=history.approaches!.find(p=>p.id==='campus.xy.stairdoor')!
  const oldParent='d58d4fda65f70aea354ed79f8255bd5293be50d35ab351a13cc1a2fbfc58adc7'
  assert(approvals.includes(oldParent))
  assert.deepEqual(now.upgrades!.find(r=>r.from.includes(oldParent)),{from:[oldParent],onGroundChange:local,relief:next.layers!.relief!.file.sha256})
  const doorway=priorDoor.tail.at(-1)![0]
  priorDoor.tail.at(-1)![0]=doorway+.01
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-entry-parent/)
  priorDoor.tail.at(-1)![0]=doorway
  const revision=history.revision!
  assert.equal(revision.from,beforeResurvey)
  const repark=source.upgrades!.find(r=>r.from.includes(beforeResurvey))!.repark!
  const bay=repark['fleet.commuter.hs-067-01'],height=bay[1]
  bay[1]+=.01
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-relief-revision/)
  bay[1]=height
  const first=revision.points[0][1]
  revision.points[0][1]+=.01
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-relief-revision/)
  revision.points[0][1]=first
  const layer=history.layers['campus/roadbed.bin.gz']
  history.layers['campus/roadbed.bin.gz']='0'.repeat(64)
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-relief-history/)
  history.layers['campus/roadbed.bin.gz']=layer
  const path=history.paths.pop()!
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-relief-history/)
  history.paths.push(path)
  const digest=rule.relief
  rule.relief='0'.repeat(64)
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-relief/)
  rule.relief=digest
  rule.from=['1'.repeat(64)]
  assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-relief-parent/)
})

test('relief / a content row cannot claim a completed bank or survey',()=>{
  const inputs=loadSources('campus'),source=inputs.find(p=>p.atlas)!
  const rules=source.upgrades!,k=rules.findIndex(r=>r.to===beforeArt&&r.from.includes(finishedShore))
  assert.notEqual(k,-1)
  const original=rules[k]
  for(const key of ['terracesOnly','bankOnly','entriesOnly']){
    rules[k]={...original,[key]:true}
    assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-mode/)
  }
  rules[k]=original
  const playable=rules.find(r=>r.to===beforeArt&&r.from.includes(beforeCourts))
  if(next.layers!.relief!.spec.entries){
    const j=rules.findIndex(r=>r.to===beforeArt&&r.from.includes(beforeEntries))
    assert.notEqual(j,-1)
    const approved=rules[j]
    assert.equal(approved.priorRelief,next.layers!.relief!.spec.entries.previous)
    rules[j]={...approved,priorRelief:original.priorRelief}
    assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-entry-parent/)
    rules[j]={...approved,from:[beforeCourts]}
    assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-entry-parent/)
    rules[j]={...approved,parkedTag:'depot.parked'}
    assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-previous-relief/)
    rules[j]=approved
  }
  if(playable){
    playable.priorRelief=original.priorRelief
    assert.throws(()=>compile(inputs,'campus'),/invalid-checkpoint-previous-relief/)
  }
})

test('entries / settle on the named flight, never the roof, and keep a carried ball and phone return',()=>{
  const patch=next.layers!.relief!
  if(!patch.entries)return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    // Real original support. The second foot bears on a stone riser even
    // though the centre ray sees the old soil another 32 cm below it.
    const samples:[number,number,string][]=[[-923.5,21,'614119155'],[-925,22,'614119155'],
      [-782.5187,-303.8023,'360701428'],[-1014.92,81.19,'3749349564'],[-680,42,'205503560']]
    if(patch.entries.sites.has('relief-steps-614119172'))samples.push([-491.27,202.5,'614119172'])
    for(const [x,z,kind] of samples){
      w.load(blank)
      const h=old.height(x,z),top=h+3*RADIUS,foot:Vec=[x,h,z]
      w.physics.ensure(foot)
      const hit=w.physics.cast([x,top,z],foot,RADIUS,['player'],true)!
      if(x===-925)assert.match(hit.id,/^surface\.wall-built\./)
      foot[1]=Math.max(h,top-hit.distance-RADIUS)+.013
      assert.ok(w.run({type:'visit',p:foot,yaw:0}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      assert(w.actor.grounded)
      const standing=w.save(),prior=standing.state.actor.p
      const check=()=>{
        const [u,y,v]=target.actor.p
        assert.ok(plane(target.actor.p,prior)<.002)
        const ignore=['player',target.actor.held??'']
        const current=target.physics.support(target.actor.p,.08,.29,ignore)
        assert.ok(current&&current.id.startsWith('surface.relief-steps-'+kind+'.'),String(current?.id))
        assert.ok(y>=current.y&&y-current.y<RADIUS)
        assert.equal(target.physics.standBlocker([u,y,v],ignore),null)
      }
      assert.equal(target.resume(standing),'upgrade')
      check()
      if(kind==='614119172'){
        const rise=target.actor.p[1]-prior[1]
        assert.ok(rise>2.3&&rise<2.6,'solid portico '+rise)
      }
      const save=target.save()
      assert.equal(target.resume(save),'exact')
      assert.deepEqual(target.actor.p,save.state.actor.p)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      const away=w.save()
      assert.equal(target.resume(away),'upgrade')
      assert.deepEqual(target.actor.p,away.state.actor.p)
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      check()
      if(x!==-925)continue
      w.load(standing)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[x+.26,prior[1]+.18,z-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      assert.equal(w.actor.held,id)
      const carrying=w.save(),snapshot=structuredClone(carrying)
      assert.equal(target.resume(carrying),'upgrade')
      assert.deepEqual(carrying,snapshot)
      assert.equal(target.actor.held,id)
      check()
      const rise=target.actor.p[1]-carrying.state.actor.p[1]
      assert.ok(rise>.07&&rise<.11)
      assert.ok(Math.abs(target.position(id)[1]-carrying.objects[id].p[1]-rise)<.001)
      assert.equal(plane(target.position(id),carrying.objects[id].p),0)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / a north stair can meet the toe before it is beneath the centre ray',()=>{
  const entries=next.layers!.relief!.entries
  if(!entries?.sites.has('relief-steps-614119172'))return
  const w=new World(parent,true),target=new World(now,true)
  try{
    const x=-491.27,z=166.95
    const p:Vec=[x,old.height(x,z)+.013,z]
    assert.ok(w.run({type:'visit',p,yaw:Math.PI}).some(e=>e.type==='actor.travelled'))
    w.advance(20)
    const save=w.save(),q=save.state.actor.p
    target.physics.ensure(q)
    assert.match(target.physics.standBlocker(q,['player'])??'',/^surface\.relief-steps-614119172\./)
    assert.equal(target.resume(save),'upgrade')
    const first=target.actor.p.slice() as Vec
    assert.equal(plane(q,first),0)
    assert.ok(first[1]-q[1]>.05&&first[1]-q[1]<.08)
    for(const away of [false,true]){
      if(away){
        assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
        w.advance(16)
        assert.equal(target.resume(w.save()),'upgrade')
        assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      }
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      target.advance(24)
      assert.ok(target.actor.grounded)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      assert.ok(plane(first,target.actor.p)<.005)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / both sides of the administration ramp seam carry the same rounded foot',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-614119172'))return
  const w=new World(parent,true),target=new World(now,true)
  try{
    // Recorded at the centroid of the west ramp's second triangle.
    const q:Vec=[-512.2833251953125,-1.40756530046463,209.72000122070312], [x,,z]=q
    standByCourse(w,x,z,0)
    const input=w.save()
    assert.ok(dist(input.state.actor.p,q)<.003)
    input.state.actor.p=[...q]
    assert.equal(w.resume(input),'exact')
    const first='surface.relief-steps-614119172.-17.6',second='surface.relief-steps-614119172.-16.6'
    const p=target.physics
    p.ensure(q)
    assert.equal(p.standBlocker(q,['player',first,second]),null)
    const h=next.levels(x,z).find(r=>r.id===first)!.y
    assert.ok(Math.abs(h-.25)<.0001)
    const lowest:Vec=[x,h,z],top:Vec=[x,h+3*RADIUS,z]
    const a=zero(),b=zero()
    assert.equal(p.cast(top,lowest,RADIUS,['player',first],true,a)?.id,second)
    assert.equal(p.cast(top,lowest,RADIUS,['player',second],true,b)?.id,first)
    assert.ok(dist(a,b)<.001)
    input.version='8977093035a055783eea8823f03bfeb0ee4a85280da5ca02f7fb172539073515'
    input.compatibility=beforeEntries
    const original=JSON.stringify(input)
    assert.equal(target.resume(input),'upgrade')
    assert.equal(JSON.stringify(input),original)
    const at=target.actor.p
    assert.equal(plane(at,q),0)
    assert.ok(Math.abs(at[1]-.29676)<.001)
    assert.equal(p.standBlocker(at,['player']),null)
    assert.equal(target.resume(target.save()),'exact')
    assert.deepEqual(target.actor.p,at)
    target.advance(24)
    assert.ok(target.actor.grounded&&dist(at,target.actor.p)<.005)
  }finally{w.dispose();target.dispose()}
})

test('entries / the east court preserves both seated transfers on the raised stone, never an invented route',()=>{
  if(!next.layers?.relief?.entries?.heights.has(1366844))return
  const w=new World(parent,true),target=new World(now,true)
  const finish=(v:World)=>{
    for(let i=0;i<330&&v.actor.transition;i++)v.step()
    assert.equal(v.actor.transition,null)
  }
  try{
    for(const id of ['street.east.3.left','street.east.3.right']){
      const seat=w.seats.resolve(id)!
      w.physics.ensure(seat.p)
      const exit=planTransfer(w.physics,{p:seat.p,yaw:seat.yaw,pitch:0},'stand',seat.host,id,seat.p,seat.yaw)!
      w.run({type:'visit',p:exit.walk,yaw:look(exit.walk,seat.p)},'agent')
      w.advance(18)
      for(const type of ['sit','stand'] as const){
        w.run(type==='sit'?{type,id}:{type},'agent')
        w.advance(4)
        const input=w.save(),a=input.state.actor,t=a.transition!
        assert.equal(t.kind,type)
        assert.equal(t.id,id)
        input.version='8977093035a055783eea8823f03bfeb0ee4a85280da5ca02f7fb172539073515'
        input.compatibility=beforeEntries
        const original=JSON.stringify(input)
        assert.equal(target.resume(input),'upgrade')
        assert.equal(JSON.stringify(input),original)
        const after=target.actor.transition!
        assert.deepEqual({...after,walk:t.walk,via:t.via},t)
        for(const key of ['walk','via'] as const){
          assert.equal(plane(after[key],t[key]),0)
          assert.ok(after[key][1]-t[key][1]>.035&&after[key][1]-t[key][1]<.055)
        }
        assert.equal(plane(target.actor.p,a.p),0)
        assert.deepEqual(target.actor.p,transferSample(after).p)
        const exact=target.save()
        assert.equal(target.resume(exact),'exact')
        assert.deepEqual(target.actor.transition,after)
        for(const [key,k,d] of [['via',0,.02],['via',1,.02],['dock',1,.01]] as const){
          const bad=structuredClone(input),actor=bad.state.actor
          actor.transition![key][k]+=d
          actor.p=transferSample(actor.transition!).p
          assert.throws(()=>target.resume(bad),/changed-support|invalid-transfer/)
          assert.deepEqual(target.save(),exact)
        }
        finish(w);finish(target)
        w.advance(12);target.advance(12)
        if(type==='sit')assert.equal(target.actor.seated?.slot,id)
        else{
          assert.equal(target.actor.seated,null)
          assert.ok(target.actor.grounded)
          assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
        }
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / a tree across a page seam only moves an obstructed standing foot or return point',()=>{
  const patch=next.layers!.relief!
  if(!patch.entries)return
  const moved=patch.entries.spec.trees.find(t=>t.tree===15988)!
  assert.equal(moved.kind,'relief-steps-614119155')
  const [x,z]=moved.target.map(q=>q*.01)
  assert.notEqual(old.cell(moved.before[0]*.01,moved.before[2]*.01),next.cell(x,z))
  const w=new World(parent,true),target=new World(now,true)
  try{
    const start:Vec=[x,old.height(x,z)+.013,z]
    assert.ok(w.run({type:'visit',p:start,yaw:0}).some(e=>e.type==='actor.travelled'))
    w.advance(20)
    const save=w.save(),stand=save.state.actor.p
    target.physics.ensure(stand)
    assert.match(target.physics.standBlocker(stand,['player'])??'',/^surface\.trunk\./)
    assert.equal(target.resume(save),'upgrade')
    const at=target.actor.p.slice() as Vec
    assert.ok(plane(at,stand)>.3&&plane(at,stand)<.6)
    assert.equal(target.physics.standBlocker(at,['player']),null)
    assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
    w.advance(16)
    const away=w.save()
    assert.equal(target.resume(away),'upgrade')
    assert.deepEqual(target.actor.p,away.state.actor.p)
    assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
    assert.ok(plane(target.actor.p,at)<.001)
  }finally{w.dispose();target.dispose()}
})

test('terraces / the playable release keeps all 341 vehicles including an already summoned depot bike',()=>{
  const w=new World(parent,true),target=new World(now,true)
  const id='fleet.depot.west-01',destination='district.tsexpress.aisle'
  try{
    w.run({type:'summon',id});w.advance(24)
    assert.ok(plane(w.position(id),w.actor.p)<5)
    w.run({type:'mark',id:destination})
    const input=w.save()
    input.version='36e248cc017758458d3a94d83dc6943d75671046c3882122aaf8a6863af9bc6e'
    input.compatibility=beforeCourts
    const frozen=structuredClone(input)
    const kind=target.resume(input)
    assert.equal(kind,next.layers!.relief!.spec.terraces?'upgrade':input.version===now.version?'exact':'presentation')
    assert.deepEqual(input,frozen)
    const restored=target.save()
    assert.equal(Object.keys(restored.state.vehicles).length,341)
    const expected=structuredClone(input.state.vehicles)
    // The signed podium, library and market changes affect only their original
    // parking rows. Compare the complete state of all 341 vehicles.
    for(const key of courtBikes){
      assert.ok(expected[key].pitch>.046&&expected[key].pitch<.064)
      expected[key].pitch=0
    }
    for(const key of libraryBikes){
      const pitch=restored.state.vehicles[key].pitch
      if(key==='fleet.stock.120')assert.ok(Math.abs(pitch-.014)<.0005)
      else assert.equal(pitch,0)
      expected[key].pitch=pitch
    }
    for(const [key,mrad] of marketPitch){
      const pitch=restored.state.vehicles[key].pitch
      assert(Math.abs(1000*pitch-mrad)<.1,key)
      expected[key].pitch=pitch
    }
    assert.deepEqual(restored.state.vehicles,expected)
    assert.deepEqual(restored.objects[id].p,input.objects[id].p)
    assert.equal(restored.state.actor.destination,destination)
    // This release owns those vehicles. A missing body is corrupt data,
    // not an instruction to manufacture 29 replacements.
    delete input.objects[id]
    assert.throws(()=>target.resume(input),/invalid-pose/)
    assert.deepEqual(target.save(),restored)
  }finally{w.dispose();target.dispose()}
})

test('terraces / apply a court raise or cut once, including the phone return point',()=>{
  const patch=next.layers!.relief!
  const finished=now.upgrades!.find(r=>r.from.includes(finishedShore))!
  if(!patch.spec.terraces){
    assert.equal(finished.relief,undefined)
    assert.equal(finished.terracesOnly,undefined)
    return
  }
  assert.equal(finished.terracesOnly,true)
  assert.equal(finished.bankOnly,undefined)
  // Neither an already surveyed hill nor the finished bank belongs to
  // this adjustment, even though they remain in the same relief layer.
  assert.equal(patch.at(126,138,'terraces'),0)
  assert.equal(patch.at(-1104,-366,'terraces'),0)
  const w=new World(parent,true),target=new World(now,true)
  const blank=w.save()
  try{
    for(const [x,z,expected] of [[686,343,-.84],[524.5,461.5,.225],[510,434,-.09]]){
      w.load(blank)
      const h=old.height(x,z),dy=next.height(x,z)-h
      assert.ok(Math.abs(dy-expected)<.001)
      assert.equal(patch.at(x,z,'survey'),0)
      const visit=w.run({type:'visit',p:[x,h+.013,z],yaw:0})
      assert.ok(!visit.some(e=>e.type==='command.rejected'),JSON.stringify(visit))
      w.advance(16)
      assert.ok(w.actor.grounded)
      const [u,y,v]=w.actor.p,delta=next.height(u,v)-old.height(u,v)
      assert.ok(Math.abs(patch.at(u,v,'terraces')-delta)<.00001)
      for(const prior of [parent.compatibility!,previews[0],finishedShore,beforeCourts]){
        const save=prior===parent.compatibility||prior===beforeCourts?w.save():preDepot(w.save())
        if(prior!==parent.compatibility)save.version=save.compatibility=prior
        const input=structuredClone(save)
        assert.equal(target.resume(save),'upgrade')
        assert.deepEqual(save,input)
        const p=target.actor.p
        assert.equal(plane(p,w.actor.p),0)
        assert.ok(Math.abs(p[1]-y-delta)<.04)
        assert.ok(!target.physics.standBlocker(p,['player']))
        assert.equal(target.resume(target.save()),'exact')
        assert.deepEqual(target.actor.p,p)
        target.advance(24)
        assert.ok(target.actor.grounded&&!target.actor.water&&plane(target.actor.p,p)<.04)
      }
      w.run({type:'visit',p:blank.state.actor.p,yaw:0})
      const away=preDepot(w.save())
      away.version=away.compatibility=finishedShore
      assert.equal(target.resume(away),'upgrade')
      const back=target.run({type:'back'})
      assert.ok(!back.some(e=>e.type==='command.rejected'),JSON.stringify(back))
      assert.ok(plane(target.actor.p,[u,y,v])<.01)
    }
  }finally{w.dispose();target.dispose()}
})

test('terraces / keep a sleeping or rolling basketball on its bed and an airborne one in flight',()=>{
  const w=new World(parent,true),target=new World(now,true)
  const blank=w.save(),id='sport.ball'
  const earlier=()=>{
    const save=preDepot(w.save())
    save.version=save.compatibility=finishedShore
    return save
  }
  try{
    for(const [x,z,sleep] of [[510,434,true],[524.5,461.5,false]] as const){
      w.load(blank)
      const h=old.height(x,z)
      w.run({type:'visit',p:[x+1,old.height(x+1,z)+.023,z],yaw:0})
      w.advance(16)
      w.run({type:'debug.place',id,p:[x,h+.123,z]},'debug')
      w.advance(230)
      const save=earlier(),b=save.objects[id],input=structuredClone(save)
      const [u,y,v]=b.p
      assert.equal(b.sleep,sleep)
      assert.ok(Math.abs(y-old.height(u,v)-.122)<.003)
      assert.equal(target.resume(save),'upgrade')
      assert.deepEqual(save,input)
      const out=target.save().objects[id]
      assert.equal(out.sleep,b.sleep)
      assert.deepEqual(out.v,b.v)
      assert.deepEqual(out.spin,b.spin)
      assert.equal(plane(out.p,b.p),0)
      assert.ok(Math.abs(out.p[1]-next.height(u,v)-.122)<.005)
      target.advance(30)
      const [a,alt,c]=target.position(id)
      assert.ok(Math.abs(alt-next.height(a,c)-.122)<.005)
      w.run({type:'debug.place',id,p:[x,h+.85,z]},'debug')
      w.advance(3)
      const air=earlier()
      assert.ok(air.objects[id].p[1]>h+.6)
      assert.equal(target.resume(air),'upgrade')
      assert.deepEqual(target.position(id),air.objects[id].p)
      assert.deepEqual(target.physics.velocity(id),air.objects[id].v)
    }
  }finally{w.dispose();target.dispose()}
})

test('terraces / keep the pilot seated and a borrowed bike at its recorded XZ',()=>{
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const id='fleet.commuter.hs-067-09'
  try{
    for(const [x,z] of [[692.64,354.74],[517.17,447.4]]){
      w.load(blank)
      w.run({type:'visit',p:[x,old.height(x,z)+.013,z],yaw:0})
      w.advance(16)
      w.run({type:'summon',id});w.advance(30)
      assert.ok(plane(w.position(id),w.actor.p)<4)
      for(const aboard of [false,true]){
        if(aboard){
          w.run({type:'ride',id})
          for(let i=0;i<480&&w.actor.transition;i++)w.step()
          w.advance(15)
          assert.equal(w.actor.riding,id)
        }
        const input=preDepot(w.save()),before=input.state.vehicles[id]
        input.version=input.compatibility=finishedShore
        assert.equal(target.resume(input),'upgrade')
        assert.equal(target.actor.riding,w.actor.riding)
        assert.ok(plane(target.actor.p,w.actor.p)<.005)
        assert.ok(plane(target.position(id),w.position(id))<.005)
        const after=target.state.vehicles[id]
        assert.equal(after.lastUsed,before.lastUsed)
        assert.equal(after.odometer,before.odometer)
        assert.equal(after.speed,before.speed)
        assert.equal(after.steer,before.steer)
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('relief / a borrowed bike survives both previews and the finished shore without a second grade change',()=>{
  const w=new World(now,true),target=new World(now,true)
  try{
    const id='fleet.commuter.hs-067-09',destination='district.tsexpress.aisle'
    w.run({type:'summon',id});w.advance(30)
    assert.ok(plane(w.position(id),w.defs.get(id)!.p)>1)
    const x=126,z=138,y=next.height(x,z)
    assert.ok(Math.abs(y-old.height(x,z))>2)
    assert.ok(!w.run({type:'visit',p:[x,y+.013,z],yaw:0}).some(e=>e.type==='command.rejected'))
    w.advance(15);w.run({type:'mark',id:destination})
    // Compare with ordinary restoration of the same parked kinematic
    // body. A live frame may still report the previous step's velocity.
    const live=w.save()
    target.load(live)
    const current=target.save()
    for(const prior of [...previews,finishedShore]){
      const input=preDepot(structuredClone(live))
      input.compatibility=input.version=prior
      const original=structuredClone(input)
      assert.equal(target.resume(input),'upgrade')
      assert.deepEqual(input,original)
      const restored=target.save()
      assert.deepEqual(restored.state.actor.p,current.state.actor.p)
      assert.equal(restored.state.actor.destination,destination)
      assert.deepEqual(restored.state.vehicles,current.state.vehicles)
      assert.deepEqual(restored.objects[id],current.objects[id])
      // A partial depot registration must not be repaired by overwriting it.
      const duplicate='fleet.depot.crest'
      input.objects[duplicate]=current.objects[duplicate]
      assert.throws(()=>target.resume(input),/invalid-mapping/)
      assert.deepEqual(target.save(),restored)
    }
  }finally{w.dispose();target.dispose()}
})

test('relief / preserve XZ and carry a live ball through a surveyed slope in both directions',()=>{
  const w=new World(parent,true),target=new World(now,true)
  const newSave=w.save()
  try{
    for(const [x,z] of [[126,138],[432,-16]]){
      const y=old.height(x,z),dy=next.height(x,z)-y
      assert.ok(x===126?dy< -2:dy>1)
      w.run({type:'visit',p:[x,y+.013,z],yaw:0})
      w.advance(15)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[x+.26,y+.18,z-.64]},'debug')
      w.advance(6)
      w.run({type:'grab',id})
      w.advance(6)
      assert.equal(w.actor.held,id)
      assert.equal(w.actor.dribble?.mode,'auto')
      const save=w.save(),frozen=structuredClone(save)
      assert.equal(target.resume(save),'upgrade')
      assert.deepEqual(save,frozen)
      assert.equal(plane(target.actor.p,w.actor.p),0)
      assert.ok(Math.abs(target.actor.p[1]-w.actor.p[1]-dy)<.001)
      assert.ok(Math.abs(target.physics.p(id)[1]-w.physics.p(id)[1]-dy)<.001)
      assert.equal(target.actor.held,id)
      w.advance(30)
      w.run({type:'dribble',mode:'once',side:1})
      let released=false
      for(let tick=0;tick<90;tick++)if(w.step().some(e=>e.type==='dribble.released')){released=true;break}
      assert.equal(released,true)
      const [u,h,v]=w.physics.p(id),offset=next.height(u,v)-old.height(u,v)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.deepEqual(target.actor.dribble,w.actor.dribble)
      assert.ok(Math.abs(target.physics.p(id)[1]-h-offset)<.001)
      const phases=[]
      for(let tick=0;tick<108;tick++)for(const e of target.step())
        if(e.type==='dribble.bounced'||e.type==='dribble.caught')phases.push(e.type)
      assert.deepEqual(phases,['dribble.bounced','dribble.caught'])
      assert.equal(target.actor.held,id)
      w.load(newSave)
    }
  }finally{w.dispose();target.dispose()}
})

// Replay the signed relief edit against the saved pre-WestGrade contacts.
// Bind independent world definitions so neither live atlas is mutated.
function surveyStage(def:typeof now){
  const stage={...def}
  registerSurface(stage,surfaceFor(def)!.west!.survey)
  return stage
}
const survey={parent:surveyStage(parent),now:surveyStage(now)}
const live={parent,now}

test('bank / only the last three dry road vertices are returned to their surveyed precursor',()=>{
  const relief=next.layers!.relief!
  assert.deepEqual(relief.spec.restoreBank,[629440,629441,629442])
  for(const [x,prior,change] of [[-1106,-577,-357],[-1104,-495,-247],[-1102,-421,-145]]){
    assert.equal(Math.round(next.height(x,-366)*100),prior)
    assert.equal(Math.round((next.height(x,-366)-old.height(x,-366))*100),change)
    assert.equal(relief.at(x,-366,'survey'),0)
    assert.equal(Math.round(relief.at(x,-366,'banks')*100),change)
  }
  assert.equal(relief.at(126,138,'banks'),0)
  assert.ok(Math.abs(relief.at(126,138,'survey'))>2)
  const tree=4490*6
  const before=surfaceFor(survey.parent)!,after=surfaceFor(survey.now)!
  assert.equal(before.trees[tree],after.trees[tree])
  assert.equal(before.trees[tree+2],after.trees[tree+2])
  assert.ok(Math.abs(after.trees[tree+1]-after.height(after.trees[tree],after.trees[tree+2]))<.004)
  // Tree 4490 now stands beyond the railing, rooted in the lip's turf.
  assert.equal(old.trees[tree],next.trees[tree])
  assert.equal(old.trees[tree+2],next.trees[tree+2])
  const [x,y,z]=lip(12,.643,.76,-.20)
  for(const surface of [old,next]){
    assert.ok(Math.abs(surface.trees[tree]-x)<.004&&Math.abs(surface.trees[tree+2]-z)<.004)
    assert.ok(Math.abs(surface.trees[tree+1]-y)<.004)
    assert.ok(surface.forest.get(surface.cell(x,z))!.includes(tree))
    assert.ok(!surface.forest.get(surface.cell(after.trees[tree],after.trees[tree+2]))?.includes(tree))
  }
})

test('bank / no buried travel level and no second correction when restoring an incline',()=>{
  restoreIncline(survey,[[-1105.47,-365.99],[-1101.9,-366.25],[-1097.6,-328.6]])
  restoreIncline(live,[[-1105.47,-365.99],[-1097.6,-328.6]])
  // A new concrete deck covers the middle probe. The grid remains
  // queryable below the deck only with sufficient headroom.
  const x=-1101.9,z=-366.25
  for(const surface of [old,next]){
    const deck=surface.levels(x,z)
    assert.equal(deck.length,1)
    assert.match(deck[0].id,/^surface\.huashan-quay-deck\./)
    const gap=deck[0].y-surface.height(x,z)
    assert.ok(gap>0&&gap<1.76)
    const lower=surface.levels(x,z,gap-.001)
    assert.equal(lower.length,2)
    assert.match(lower[0].id,/^surface\.ground\./)
    assert.equal(lower[0].y,surface.height(x,z))
    assert.deepEqual(lower[1],deck[0])
  }
})
function restoreIncline({parent,now}:typeof live,points:number[][]){
  const old=surfaceFor(parent)!,next=surfaceFor(now)!
  const w=new World(parent,true),target=new World(now,true)
  try{
    for(const [x,z] of points){
      const previous=old.levels(x,z).at(-1)!.y
      const current=next.levels(x,z)
      if(x===-1097.6){
        assert.equal(current.length,1)
        assert.match(current[0].id,/^surface\.relief-kerb\./)
        assert.ok(Math.abs(next.roadHeight(x,z)-current[0].y)<.002)
        assert.deepEqual(next.levels(x,z,1.76,true),old.levels(x,z))
      }
      assert.ok(!w.run({type:'visit',p:[x,previous+.013,z],yaw:0}).some(e=>e.type==='command.rejected'))
      w.advance(15)
      const checkpoint=w.save(),saved=w.actor.p.slice()
      assert.equal(target.resume(checkpoint),'upgrade')
      const after=target.actor.p.slice()
      assert.equal(saved[0],after[0])
      assert.equal(saved[2],after[2])
      assert.ok(Math.abs(after[1]-saved[1])>.25)
      const support=target.physics.support(target.actor.p,.05,.3,['player'])
      assert.ok(support&&after[1]>support.y&&after[1]-support.y<=.29)
      assert.ok(!target.physics.standBlocker(target.actor.p,['player']))
      target.resume(target.save())
      assert.deepEqual(target.actor.p,after)
      target.advance(24)
      assert.equal(target.actor.grounded,true)
      assert.ok(!target.actor.water)
      assert.ok(Math.abs(target.actor.p[1]-after[1])<.05)
      // The published shore bake already adjusted this sloping sole. Its
      // depot upgrade must not push the person down to the centre ray.
      const standing=[...target.actor.p]
      const shore=preDepot(target.save())
      shore.version=shore.compatibility=finishedShore
      assert.equal(target.resume(shore),'upgrade')
      assert.deepEqual(target.actor.p,standing)
      assert.ok(!target.physics.standBlocker(target.actor.p,['player']))
    }
  }finally{w.dispose();target.dispose()}
}

test('street / restore at a new post or transplanted trunk only as far as the free edge',()=>{
  restoreFixtures(survey,[[-1120.5,-398.5,.52],[-1087.95,-428.32,.44],[-1100.64,-366.97,.44],
    [-1119.66,-398.5,0]])
  restoreFixtures(live,[[-1120.5,-398.5,0],[-1087.95,-428.32,.44],[-1091.14,-357.053,.44],
    [-1091.14,-357.91,0],[-1119.66,-398.5,0]])
})
function restoreFixtures({parent,now}:typeof live,points:number[][]){
  const old=surfaceFor(parent)!
  const w=new World(parent,true),target=new World(now,true)
  try{
    if(now===live.now){
      // Both current maps already have the tree off the turning lane.
      const x=-1116.63,z=-398.51
      for(const world of [w,target]){
        const surface=world.physics.stream!.data
        const y=surface.levels(x,z).at(-1)!.y+.013
        world.physics.ensure([x,y,z])
        assert.equal(world.physics.standBlocker([x,y,z],['player']),'surface.trunk.-35.-13')
      }
    }
    for(const [x,z,shift] of points){
      const y=old.levels(x,z).at(-1)!.y
      const visit=w.run({type:'visit',p:[x,y+.013,z],yaw:0})
      assert.ok(!visit.some(e=>e.type==='command.rejected'),JSON.stringify({x,z,visit}))
      w.advance(15)
      const save=w.save(),input=structuredClone(save)
      assert.equal(target.resume(save),'upgrade')
      assert.deepEqual(input,save)
      const q=target.actor.p
      assert.ok(Math.abs(plane(w.actor.p,q)-shift)<.003,JSON.stringify({x,z,q}))
      const hit=target.physics.support(q,.07,.25,['player'])
      assert.ok(hit&&Math.abs(hit.y-q[1])<.04)
      assert.ok(!target.physics.standBlocker(q,['player'])&&!target.physics.waterAt(q))
      const second=target.save()
      target.resume(second)
      assert.deepEqual(target.actor.p,q)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water)
      assert.ok(plane(q,target.actor.p)<.015)
    }
  }finally{w.dispose();target.dispose()}
}

test('street / a refitted depot lamp moves only a foot inside its new footprint',()=>{
  const post=next.layers!.relief!.spec.posts!.find(p=>p.asset==='hscourts'&&p.post===1)!
  assert.deepEqual(post.base,[-96336,471,-31327])
  const [x,,z]=post.base.map(cm=>cm*.01)
  const w=new World(parent,true),target=new World(now,true)
  const blank=w.save(),both=[parent.compatibility!,finishedShore]
  try{
    // The finished shore already had a lamp at the original pavement,
    // so only the bare parent could have stood in that third column.
    for(const [u,v,expected,sources] of [[x,z,.44,both],[x,z+.63,0,both],[-964.5,-311.7,0,[parent.compatibility!]]] as const){
      w.load(blank)
      const y=old.levels(u,v).at(-1)!.y
      const visit=w.run({type:'visit',p:[u,y+.013,v],yaw:0})
      assert.ok(!visit.some(e=>e.type==='command.rejected'),JSON.stringify(visit))
      w.advance(15)
      assert.ok(w.actor.grounded&&!w.physics.standBlocker(w.actor.p,['player']))
      for(const prior of sources){
        const save=prior===finishedShore?preDepot(w.save()):w.save()
        if(prior===finishedShore)save.compatibility=save.version=prior
        const input=structuredClone(save)
        assert.equal(target.resume(save),'upgrade')
        assert.deepEqual(save,input)
        const q=target.actor.p,shift=plane(q,w.actor.p)
        assert.ok(Math.abs(shift-expected)<.003,JSON.stringify({prior,u,v,q}))
        assert.ok(!target.physics.standBlocker(q,['player'])&&!target.physics.waterAt(q))
        assert.equal(target.resume(target.save()),'exact')
        assert.deepEqual(target.actor.p,q)
        target.advance(24)
        assert.ok(target.actor.grounded&&!target.actor.water&&plane(target.actor.p,q)<.022)
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('street / repair a blocked return point or a carry at the depot, never a released dribble',()=>{
  const w=new World(parent,true),target=new World(now,true)
  const x=-963.36,z=-313.27,y=old.levels(x,z).at(-1)!.y,id='sport.ball'
  const shore=()=>{
    const data=preDepot(w.save())
    data.version=data.compatibility=finishedShore
    return data
  }
  try{
    const spawn=w.actor.p
    w.run({type:'visit',p:[x,y+.013,z],yaw:0});w.advance(15)
    assert.ok(w.actor.grounded&&Math.abs(w.actor.p[0]-x)<.001)
    const atLamp=w.save()
    w.run({type:'visit',p:spawn,yaw:0})
    for(const input of [w.save(),shore()]){
      assert.equal(target.resume(input),'upgrade')
      assert.equal(plane(w.actor.p,target.actor.p),0)
      const events=target.run({type:'back'})
      assert.ok(!events.some(e=>e.type==='command.rejected'),JSON.stringify(events))
      assert.ok(Math.abs(plane(atLamp.state.actor.p,target.actor.p)-.44)<.003)
    }
    w.load(atLamp)
    w.run({type:'debug.place',id,p:[x+.26,y+.18,z-.64]},'debug')
    w.advance(6);w.run({type:'grab',id});w.advance(6)
    assert.equal(w.actor.dribble?.mode,'auto')
    assert.equal(target.resume(shore()),'upgrade')
    assert.equal(target.actor.held,id)
    assert.deepEqual(target.actor.dribble,w.actor.dribble)
    assert.ok(Math.abs(plane(w.position(id),target.position(id))-.44)<.003)
    const safe=target.save()
    w.advance(30);w.run({type:'dribble',mode:'once',side:1})
    for(let i=0;i<90;i++)if(w.step().some(e=>e.type==='dribble.released'))break
    assert.ok(w.actor.dribble?.cycle?.release!==undefined)
    assert.throws(()=>target.resume(shore()),/changed-clearance/)
    assert.deepEqual(target.save(),safe)
  }finally{w.dispose();target.dispose()}
})

test('street / a ball retains the clearance of its own paving during the free part of a dribble',()=>{
  restoreDribble(survey,[[-1124.73,-408.37,'land'],[-1117,-406,'ground']])
  // The original sites now intersect the grove and parking bays. Play
  // on both adjacent junction slabs, which already have the final grade.
  restoreDribble(live,[[-1124,-404,'xiyuan-junction-0'],[-1117,-404,'xiyuan-junction-1']])
})
function restoreDribble({parent,now}:typeof live,points:[number,number,string][]){
  const old=surfaceFor(parent)!,next=surfaceFor(now)!
  const w=new World(parent,true),target=new World(now,true)
  const blank=w.save(),id='sport.ball'
  try{
    for(const [x,z,kind] of points){
      w.load(blank)
      const previous=old.levels(x,z).at(-1)!,current=next.levels(x,z)
      assert.ok(previous.id.startsWith('surface.'+kind+'.'))
      if(kind.startsWith('xiyuan-junction-'))assert.deepEqual(current.at(-1),previous)
      else{
        assert.match(current.at(-1)!.id,/^surface\.relief-kerb\./)
        assert.ok(!current.some(r=>r.id===previous.id))
      }
      const amount=current.at(-1)!.y-previous.y
      w.run({type:'visit',p:[x,previous.y+.013,z],yaw:0})
      w.advance(15)
      w.run({type:'debug.place',id,p:[x+.26,previous.y+.18,z-.64]},'debug')
      w.advance(6)
      w.run({type:'grab',id})
      w.advance(6)
      assert.equal(w.actor.held,id)
      assert.equal(w.actor.dribble?.mode,'auto')
      assert.equal(target.resume(w.save()),'upgrade')
      assert.equal(target.actor.held,id)
      assert.ok(Math.abs(target.physics.p(id)[1]-w.physics.p(id)[1]-amount)<.002)
      w.advance(30)
      w.run({type:'dribble',mode:'once',side:1})
      let released=false
      for(let i=0;i<90;i++)if(w.step().some(e=>e.type==='dribble.released')){released=true;break}
      assert.ok(released)
      const [u,h,v]=w.physics.p(id)
      const offset=next.levels(u,v).at(-1)!.y-old.levels(u,v).at(-1)!.y
      if(kind==='land')assert.ok(Math.abs(offset-amount)>.045)
      if(kind.startsWith('xiyuan-junction-'))assert.equal(offset,0)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.deepEqual(target.actor.dribble,w.actor.dribble)
      assert.ok(Math.abs(target.physics.p(id)[1]-h-offset)<.001)
      const phases=[]
      for(let i=0;i<110;i++)for(const e of target.step())
        if(e.type==='dribble.bounced'||e.type==='dribble.caught')phases.push(e.type)
      assert.deepEqual(phases,['dribble.bounced','dribble.caught'])
      assert.equal(target.actor.held,id)
    }
  }finally{w.dispose();target.dispose()}
}


test('street / the prior ramp stays reversible and its approach is never applied to the new survey twice',()=>{
  const revision=loadSources('campus').find(p=>p.atlas)!.upgrades!.find(r=>r.reliefHistory)!.reliefHistory!.revision!
  const chain=loadSources('campus').find(p=>p.atlas)!.upgrades!.filter(r=>r.district)
  const prior=chain.reverse().reduce((d,r)=>{
    assert.equal(d.compatibility,r.to)
    return priorDistrict(d,r.district!,r.from[0]).parent
  },now)
  assert.equal(prior.compatibility,beforeArt)
  const {before,after}=priorSurvey(prior,revision),access=revision.access
  const addresses=['huashan.lowsteps','huashan.westgarden','huashan.shore']
  assert.deepEqual(after.entities.filter((e,i)=>e.p.some((n,k)=>before.entities[i].p[k]!==n)).map(e=>e.id),addresses)
  // Removing each district also restores the original plot links.
  assert.deepEqual(prior.entities,parent.entities)
  assert.deepEqual(prior.paths,parent.paths)
  assert.equal(applyStreetAccess(now,next),undefined)
  for(const [i,id] of addresses.entries()){
    const a=before.entities.find(e=>e.id===id)!,b=after.entities.find(e=>e.id===id)!
    assert.notEqual(a.p[1],b.p[1])
    assert.deepEqual({...b,p:a.p},a)
    assert.equal(plane(a.p,b.p),0)
    const [x,y,z]=now.entities.find(e=>e.id===id)!.p
    const contact=next.levels(x,z).at(-1)!
    assert.ok(contact.id.startsWith('surface.'+['hsreal-1113-west-floor','xiyuan-junction-1','huashan-quay-deck'][i]+'.'))
    assert.ok(Math.abs(contact.y+[0,.014,0][i]-y)<.001)
  }
  const paths=new Set(access.paths)
  assert.equal(paths.size,16)
  assert.equal(before.paths.length,after.paths.length)
  for(let i=0;i<before.paths.length;i++){
    const original=before.paths[i],moved=after.paths[i]
    assert.equal(original.id,moved.id)
    if(!paths.delete(original.id)){
      assert.deepEqual(original,moved)
      continue
    }
    assert.deepEqual(original.points.slice(0,5),access.before.slice(1))
    assert.deepEqual(moved.points.slice(0,4),access.after.slice(1))
    assert.deepEqual(original.points.slice(4),moved.points.slice(4))
    assert.equal(original.destination,moved.destination)
  }
  assert.equal(paths.size,0)
  // Even the last bay must still own the original route. Validation is
  // atomic and cannot partially apply the earlier bays or travel points.
  const source={...before,paths:structuredClone(before.paths)}
  source.paths.find(p=>p.id===access.paths.at(-1))!.points[2][0]+=.125
  const saved=source.paths
  assert.throws(()=>streetPaths(source.paths,access),/Stale street waypoints/)
  assert.equal(source.entities,before.entities)
  assert.equal(source.paths,saved)
})

test('entries / a buried foot clears the new column corner on its own floor, never through the pier',()=>{
  if(!next.layers?.relief?.entries)return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    // Two true centroids of the chime floor and the survey knot beside
    // the observatory. The fourth foot just clears the same column.
    const points:[number,number,number,number][]=[[-1013.38,81.08015,.02,.04],
      [-1015.78662,79.91697,.02,.04],[-786,-302,.24,.29],[-1013.43,81.08015,0,0]]
    for(const [x,z,lo,hi] of points){
      w.load(blank)
      const start:Vec=[x,old.height(x,z)+.013,z]
      assert.ok(w.run({type:'visit',p:start,yaw:0}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      const save=w.save(),before=save.state.actor.p
      assert.equal(w.physics.standBlocker(before,['player']),null)
      const floor=next.levels(x,z)[0]
      target.physics.ensure(before)
      const obstacle=target.physics.standBlocker([x,floor.y+.015,z],['player'])
      if(hi)assert.match(obstacle??'',x===-786?/^surface\.relief-steps-360701428\./:/^surface\.wall-built\./)
      else assert.equal(obstacle,null)
      assert.equal(target.resume(save),'upgrade')
      const after=[...target.actor.p] as Vec
      const lateral=plane(before,after)
      assert.ok(lateral>=lo-.0001&&lateral<=hi+.0001,JSON.stringify({x,z,lateral,after}))
      assert.equal(target.physics.standBlocker(after,['player']),null)
      assert.equal(target.physics.support(after,.1,.2,['player'])?.id,floor.id)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,after)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      const away=w.save()
      assert.equal(target.resume(away),'upgrade')
      assert.deepEqual(target.actor.p,away.state.actor.p)
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(plane(after,target.actor.p)<.003)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / sloping roofs above the rebuilt entrances stay at the actual round-foot contact',()=>{
  if(!next.layers?.relief?.entries)return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of [[-918.33,-25.41789],[-894.5921,16.2331]]){
      const roof=old.levels(x,z).find(h=>h.id.startsWith('surface.architecture-roof-614119155.'))!
      assert.ok(roof&&next.levels(x,z).some(h=>h.id.startsWith('surface.relief-steps-614119155.')))
      w.load(blank)
      const foot:Vec=[x,roof.y,z],top=roof.y+3*RADIUS
      w.physics.ensure(foot)
      const hit=w.physics.cast([x,top,z],foot,RADIUS,['player'],true)!
      assert.equal(hit.id,roof.id)
      foot[1]=top-hit.distance-RADIUS+.013
      assert.ok(w.run({type:'visit',p:foot,yaw:0}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      const save=w.save(),p=save.state.actor.p
      assert.ok(w.actor.grounded&&p[1]-roof.y>.045)
      assert.equal(target.resume(save),'upgrade')
      assert.deepEqual(target.actor.p,p)
      assert.equal(target.physics.standBlocker(p,['player']),null)
      assert.equal(target.physics.support(p,.08,.3,['player'])?.id,roof.id)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / distinguish the new Huashan stone apron from an already surveyed shoreline',()=>{
  const spec=next.layers?.relief?.spec
  if(!spec?.entries)return
  const signed=surfaceFor(survey.now)!
  const page=signed.pages.get(signed.cell(-1165,-307))?.find(r=>r.key===huashanPath.id)
  assert.equal(entryKerb(spec,'surface.relief-kerb.-34.-10'),false)
  assert.equal(entryKerb({...spec,entries:{...spec.entries,previous:'a'.repeat(64)}},huashanPath.id),false)
  assert.equal(entryKerb({...spec,verges:[]},huashanPath.id),false)
  assert.equal(entryKerb(spec,huashanPath.id),!!page)
  if(!page)return
  assert.equal(page.length,132)
  const samples=[[-1167,-307,-1.3328421],[-1165,-307,-1.368634],[-1163,-307,-1.4846461]]
  for(const [x,z,y] of samples){
    const levels=signed.levels(x,z)
    assert.equal(levels.length,1)
    assert.equal(levels[0].id,huashanPath.id)
    assert.ok(Math.abs(levels[0].y-y)<.0001)
    assert.ok(levels[0].y>signed.height(x,z)&&levels[0].y-signed.height(x,z)<.1)
    const walk=next.levels(x,z)
    assert.deepEqual(walk.map(q=>q.id),['surface.hs2-inner-door1-deck-0.-37.-10'])
    assert.ok(walk[0].y<y-.8&&walk[0].y>next.height(x,z))
    assert.notEqual(next.roadEdge(x,z)?.id,huashanPath.id)
  }
})

test('entries / retain a moving held ball when it meets a column first or the new stone incline flattens',()=>{
  const spec=next.layers?.relief?.spec
  if(!spec?.entries)return
  for(const {parent,now} of [survey,live])checkHeldApron(parent,now)
})
function checkHeldApron(parent:typeof live.parent,now:typeof live.now){
  const old=surfaceFor(parent)!,spec=surfaceFor(now)!.layers!.relief!.spec
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    const samples=[[-1013.43,81.08015]]
    if(entryKerb(spec,huashanPath.id))samples.push([-1163.70,-306.09],[-1163.70,-306.35],[-1162.88,-306.45],[-1163,-307])
    for(const [x,z] of samples){
      w.load(blank)
      const h=old.height(x,z),p:Vec=[x,h,z],top=h+3*RADIUS
      w.physics.ensure(p)
      const contact=w.physics.cast([x,top,z],p,RADIUS,['player'],true)!
      p[1]=Math.max(h,top-contact.distance-RADIUS)+.013
      assert.ok(w.run({type:'visit',p,yaw:0}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      const id='sport.ball',[u,y,v]=w.actor.p
      w.run({type:'debug.place',id,p:[u+.26,y+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      assert.equal(w.actor.held,id)
      const saved=w.save(),before=saved.state.actor.p
      assert.equal(target.resume(saved),'upgrade')
      const q=target.actor.p,o=target.save().objects[id],ignore=['player',id]
      if(x===-1013.43)assert.ok(plane(before,q)>.1&&plane(before,q)<=RADIUS)
      else assert.equal(plane(before,q),0)
      if(z===-306.09&&!old.west){
        // The centre ray now finds stone, but the actual ball of the
        // foot still touches the same uphill soil as it did before.
        assert.deepEqual(q,before)
        const [u,y,v]=q
        target.physics.ensure(q)
        assert.equal(target.physics.support(q,.09,.12,ignore)?.id,huashanPath.id)
        assert.equal(target.physics.cast([u,y+RADIUS*2,v],[u,y-.1,v],RADIUS,ignore,true)?.id,
          'surface.ground.-37.-10')
      }
      assert.equal(target.actor.held,id)
      assert.deepEqual(target.actor.dribble,saved.state.actor.dribble)
      assert.deepEqual(o.v,saved.objects[id].v)
      assert.deepEqual(o.spin,saved.objects[id].spin)
      for(let k=0;k<3;k++)assert.ok(Math.abs(o.p[k]-saved.objects[id].p[k]-q[k]+before[k])<.0001)
      assert.equal(target.physics.standBlocker(q,ignore),null)
      assert.equal(target.physics.blocked(o.p,target.physics.object(id).collider(0).shape,ignore,o.q),null)
      target.advance(24)
      assert.ok(target.actor.grounded&&target.actor.held===id)
    }
  }finally{w.dispose();target.dispose()}
}

test('entries / East Court, library and market initial and restored bikes agree without moving a recalled cycle',()=>{
  if(!courtBikes.length)return
  // No WestGrade means no displaced bikes. On the playable map the
  // copy shop and Hall 2 placements already exist on both sides of restore.
  restoreEntryBikes(survey,[])
  restoreEntryBikes(live,[172,173,174,175,176,177,178,179,184,185,186,187].map(n=>'fleet.stock.'+n))
})
function restoreEntryBikes({parent,now}:typeof live,bays:string[]){
  const initial=new Set(bays)
  const w=new World(parent,true),target=new World(now,true)
  try{
    const original=w.save(),fresh=target.save()
    assert.deepEqual(w.physics.fleet.displaced,initial)
    assert.deepEqual(target.physics.fleet.displaced,initial)
    assert.equal(target.resume(original),'upgrade')
    const revised=target.save()
    assert.deepEqual(target.physics.fleet.displaced,initial)
    for(const e of target.rides){
      const id=e.id,body=original.objects[id],upright=fresh.objects[id],after=revised.objects[id]
      assert.deepEqual(after.p,upright.p,id)
      assert.deepEqual(after.q,upright.q,id)
      assert.deepEqual(revised.state.vehicles[id],fresh.state.vehicles[id],id)
      if(libraryBikes.includes(id)){
        const v=fresh.state.vehicles[id],r=e.ride!,physics=target.physics
        const fall=body.p[1]-upright.p[1]
        assert.ok(fall>.059&&fall<.083)
        if(id==='fleet.stock.120')assert.ok(Math.abs(v.pitch-.014)<.0005)
        else assert.equal(v.pitch,0)
        assert.equal(r.parkPitch,original.state.vehicles[id].pitch)
        assert.deepEqual(v,{...original.state.vehicles[id],pitch:v.pitch})
        assert.deepEqual(v,revised.state.vehicles[id])
        assert.equal(plane(body.p,upright.p),0)
        assert.deepEqual(after.p,upright.p)
        const foot=vehicleFoot(after.p,r,v.yaw,v.pitch,v.roll)
        physics.ensure(foot)
        assert.equal(physics.support(foot,.08,.09,[id])?.id,'surface.ground.-16.0')
        assert.equal(vehicleClearance(physics,e,foot,v.yaw,v.pitch,0,true),null)
        continue
      }
      if(now===live.now&&marketPitch.has(id)){
        const v=fresh.state.vehicles[id],r=e.ride!,p=target.physics
        const dx=id==='fleet.stock.097'||id==='fleet.stock.098'?-.27:0
        assert(Math.abs(upright.p[0]-body.p[0]-dx)<.001,id)
        assert.equal(upright.p[2],body.p[2],id)
        assert(Math.abs(v.pitch*1000-marketPitch.get(id)!)<.1,id)
        assert.deepEqual(v,{...original.state.vehicles[id],pitch:v.pitch})
        const foot=vehicleFoot(after.p,r,v.yaw,v.pitch,v.roll)
        p.ensure(foot)
        assert(p.support(foot,.08,.09,[id])?.id.startsWith('surface.songshan-market-floor.'),id)
        assert.equal(vehicleClearance(p,e,foot,v.yaw,v.pitch,0,true),null,id)
        continue
      }
      if(!courtBikes.includes(id)){
        assert.deepEqual(upright.p,body.p,id)
        assert.deepEqual(fresh.state.vehicles[id],original.state.vehicles[id],id)
        continue
      }
      const v=fresh.state.vehicles[id],r=e.ride!
      assert.equal(r.parkPitch,original.state.vehicles[id].pitch)
      assert.deepEqual(v,{...original.state.vehicles[id],pitch:0})
      assert.deepEqual(v,revised.state.vehicles[id])
      assert.equal(plane(body.p,upright.p),0)
      assert.ok(dist(after.p,upright.p)<.00001)
      const foot=vehicleFoot(after.p,r,v.yaw,v.pitch,v.roll),p=target.physics
      p.ensure(foot)
      assert.ok(Math.abs(foot[1]-2.023)<.0001)
      assert.equal(p.support(foot,.08,.09,[id])?.id,'surface.relief-steps-205381523.24.17')
      assert.equal(vehicleClearance(p,e,foot,v.yaw,v.pitch,0,true),null)
    }
    for(const id of [courtBikes[0],...libraryBikes,...bays.slice(0,1),...(now===live.now?['fleet.stock.097']:[])]){
      w.load(original)
      if(marketPitch.has(id)){
        // Exercise a long-distance call even for bikes near the default start.
        assert(!w.run({type:'travel',id:'campus.arcade'}).some(e=>e.type==='command.rejected'))
        w.advance(24)
      }
      assert.ok(!w.run({type:'summon',id}).some(e=>e.type==='command.rejected'))
      w.advance(24)
      const loan=w.save()
      assert.ok(plane(loan.objects[id].p,original.objects[id].p)>600)
      assert.equal(target.resume(loan),'upgrade')
      assert.deepEqual(target.physics.fleet.displaced,new Set([...initial,id]))
      assert.deepEqual(target.position(id),loan.objects[id].p)
      assert.deepEqual(target.state.vehicles[id],loan.state.vehicles[id])
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.physics.fleet.displaced,new Set([...initial,id]))
      assert.deepEqual(target.position(id),loan.objects[id].p)
      assert.equal(target.resume(fresh),'exact')
      assert.deepEqual(target.physics.fleet.displaced,initial)
      assert.deepEqual(target.position(id),fresh.objects[id].p)
    }
  }finally{w.dispose();target.dispose()}
}

test('entries / both East Court flights keep the actual round foot above the retained risers',()=>{
  if(!courtBikes.length)return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of [[798.85,551.74],[800.02,566.7],[806.61,561.22],[803.54,605.6],[804.651,613.36]]){
      w.load(blank)
      const h=old.height(x,z),p:Vec=[x,h,z],top=h+3*RADIUS
      w.physics.ensure(p)
      const past=w.physics.cast([x,top,z],p,RADIUS,['player'],true)!
      p[1]=Math.max(h,top-past.distance-RADIUS)+.013
      assert.ok(w.run({type:'visit',p,yaw:0}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      const save=w.save(),before=save.state.actor.p
      assert.equal(target.resume(save),'upgrade')
      const q=target.actor.p.slice() as Vec,[a,y,b]=q,physics=target.physics
      assert.equal(plane(before,q),0)
      const floor=physics.support(q,.08,.21,['player'])!
      assert.match(floor.id,/^surface\.relief-steps-205381523\./)
      const start=floor.y+3*RADIUS
      const contact=physics.cast([a,start,b],[a,floor.y,b],RADIUS,['player'],true)!
      assert.match(contact.id,/^surface\.wall-urban\./)
      assert.ok(Math.abs(start-contact.distance-RADIUS+.013-y)<.01,JSON.stringify({x,z,q,contact,start,expected:start-contact.distance-RADIUS+.013}))
      assert.equal(physics.standBlocker(q,['player']),null)
      target.advance(24)
      assert.ok(target.actor.grounded)
      assert.ok(plane(target.actor.p,q)<.01)
    }
  }finally{w.dispose();target.dispose()}
})

const westBricks='surface.wall-life.-30.0'
const westCourse='surface.relief-steps-614119155.-30.0'
function standByCourse(w:World,x:number,z:number,yaw=-Math.PI/2,castRadii=3){
  const h=surfaceFor(w.def)!.height(x,z),top=h+castRadii*RADIUS,p:Vec=[x,h,z]
  w.physics.ensure(p)
  const hit=w.physics.cast([x,top,z],p,RADIUS,['player'],true)!
  p[1]=Math.max(h,top-hit.distance-RADIUS)+.013
  assert.ok(w.run({type:'visit',p,yaw}).some(e=>e.type==='actor.travelled'))
  w.advance(20)
  assert.ok(w.actor.grounded)
  return hit.id
}

test('entries / replay removed brick sides for the foot, held ball and return point, including a rim over soil',()=>{
  const entries=next.layers?.relief?.entries
  if(!entries?.spec.courses)return
  const wall=entries.retiredWalls.get(westBricks)!
  const original=old.pages.get(old.cell(-947,22))!.find(r=>r.key===westBricks)!
  assert.equal(wall.length,334)
  assert.deepEqual(next.triangles(wall),old.triangles(original))
  assert(!next.pages.get(next.cell(-947,22))!.some(r=>r.key===westBricks))
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of [[-947,22],[-942.815,25.35],[-948.065,26.656]]){
      w.load(blank)
      assert.equal(standByCourse(w,x,z),westBricks)
      const original=w.save(),before=original.state.actor.p
      const [a,h,b]=before
      const sole=courseFoot(target,before,[])!
      assert.ok(sole)
      assert.equal(courseFoot(target,[a,h+.1,b],[]),undefined)
      assert.equal(courseFoot(target,[a,h+20,b],[]),undefined)
      assert.ok(x===-947?sole[1]-h>.03:sole[1]-h<-.05)
      assert.equal(target.resume(original),'upgrade')
      assert.ok(dist(target.actor.p,sole)<.0001)
      const support=target.physics.support(sole,.08,.14,['player'])!
      assert.equal(support.id,z>26.64?'surface.ground.-30.0':westCourse)
      const top=support.y+3*RADIUS
      const contact=target.physics.cast([a,top,b],[a,support.y,b],RADIUS,['player'],true)!
      assert.equal(contact.id,westCourse)
      assert.ok(Math.abs(top-contact.distance-RADIUS+.013-sole[1])<.001)
      assert.equal(target.resume(target.save()),'exact')
      target.advance(24)
      assert.ok(target.actor.grounded&&plane(target.actor.p,before)<.01)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(dist(target.actor.returnPoint!.p,sole)<.0001)
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(plane(target.actor.p,before)<.002)
      if(z>26.64)continue
      w.load(original)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[a+.26,h+.18,b-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      assert.equal(w.actor.held,id)
      const carry=w.save(),point=carry.objects[id]
      assert.equal(target.resume(carry),'upgrade')
      assert.equal(target.actor.held,id)
      const after=target.save().objects[id]
      assert.deepEqual(target.actor.dribble,carry.state.actor.dribble)
      assert.deepEqual(after.v,point.v)
      assert.deepEqual(after.spin,point.spin)
      assert.equal(plane(target.actor.p,carry.state.actor.p),0)
      assert.ok(Math.abs(after.p[1]-point.p[1]-target.actor.p[1]+carry.state.actor.p[1])<.0001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / only archived paving spans can lower a foot, even where two original strips overlap',()=>{
  const entries=next.layers?.relief?.entries
  if(!entries?.retiredSides.size)return
  const before=new GeometryPlacements(old,parent.atlas),after=new GeometryPlacements(next,now.atlas)
  for(const [id,{row,drop}] of entries.retiredSides){
    let survivor=0
    for(let sourceFace=0;sourceFace<row.length;sourceFace++){
      const a=before.contact({id,sourceFace}),b=after.contact({id,sourceFace}),index=a.activeFace
      assert.deepEqual(b.triangle,a.triangle)
      if(index===null){
        assert.equal(b.activeFace,null)
        assert.deepEqual(b.placement,a.placement)
      }else if(drop.some(([first,n])=>index>=first&&index<first+n)){
        assert.equal(b.activeFace,null)
        assert.equal(b.placement?.sha256,next.layers!.relief!.file.sha256)
      }else{
        assert.deepEqual(b.activeTriangle,a.activeTriangle)
        assert.equal(b.activeFace,survivor)
        assert.equal(after.contact({id,activeFace:survivor++}).sourceFace,sourceFace)
      }
    }
    assert.throws(()=>after.contact({id,activeFace:survivor}),/out-of-range/)
  }
  const bank='surface.wall-ground.1.12',campus='surface.wall-ground.21.-9'
  if(entries.retiredSides.has(bank))assert.deepEqual(entries.retiredSides.get(bank)!.drop,[[5,2]])
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [id,x,z,minimum] of [
      [bank,53.30372,399.7,.30],[bank,54.6293,403.6,.17],[bank,49.14558,388.1,0],
      [campus,678,-263.1,.24],[campus,688.840768,-268.991799,.29]
    ] as const){
      if(!entries.retiredSides.has(id))continue
      w.load(blank)
      standByCourse(w,x,z,0)
      const saved=w.save(),q=saved.state.actor.p,[u,y,v]=q
      const goal=landingFoot(target,q,[],0)
      assert.equal(landingFoot(w,q,[],0),undefined)
      assert.equal(landingFoot(target,q,[],.01),undefined)
      // At the overlap a second legal sole is 12.2 cm higher on
      // triangle 5. Both old contacts converge on the same pavement.
      if(x===54.6293)assert.deepEqual(landingFoot(target,[u,y+.12,v],[],0),goal)
      else assert.equal(landingFoot(target,[u,y+.08,v],[],0),undefined)
      assert.equal(landingFoot(target,[u,y+.21,v],[],0),undefined)
      assert.equal(landingFoot(target,[u,y-1,v],[],0),undefined)
      if(minimum){
        assert.ok(goal&&y-goal[1]>minimum)
        assert.equal(plane(q,goal),0)
        assert.ok(Math.abs(goal[1]-next.height(u,v)-.013)<.004)
      }else assert.equal(goal,undefined)
      assert.equal(target.resume(saved),'upgrade')
      assert.deepEqual(target.actor.p,goal??q)
      assert.equal(target.resume(target.save()),'exact')
      target.advance(24)
      assert.ok(target.actor.grounded&&dist(target.actor.p,goal??q)<.01)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / a retained wall, stair or east walk carries the round sole above the centre ray',()=>{
  if(!next.layers?.relief?.entries?.retiredSides.has('surface.wall-ground.19.14'))return
  // Before the west ramp refit this shoe rests on a removed side.
  // The live ramp already carries it on land in both maps (no fit).
  restoreSoles(survey,[[-1195.9013626236635,-424.4820977722837,.095465,'land.-38.-14']])
  // The old wall toe is now just outside the widened pool drive. The
  // centre ray hits the verge but the round sole catches the slab edge.
  // Check the same cross-section on the road and on exposed ground.
  const toe=-1361.9410759,z=-126.3116959,slab='hs2-pool-drive-deck-4.-43.-4'
  restoreSoles(survey,[[toe,z,0,'wall-ground.-43.-4']])
  restoreSoles(live,[
    [toe,z,null,slab,'hs2-pool-2-deck.'],
    [-1362.45,z,null,slab,slab],
    [-1361.5,z,null,'ground.-43.-4','ground.-43.-4'],
    [-1278.040116,-237.9340981,0,'architecture-steps-way-865860588-0.'],
    [-1130.444,-268.096,0,'architecture-steps-way-865860590-0.'],
    [-654.2292856,-364.0317853,0,'wall-ground.-21.-12'],
    [-1195.9013626236635,-424.4820977722837,null,'land.-38.-14'],
    [-390.304,-156.478,.300873,'ground.-13.-5'],
    [459.997,423.785,.10065,'ground.14.13'],
    [632,474.3,.187754,'eastapproach-wall.'],
    [632.1349987240256,474.299413049026,.166789,'eastapproach-walk.'],
    [618.66,474.358,0,'eastapproach-']
  ])
})
function restoreSoles({parent,now}:typeof live,samples:[number,number,number|null,string,string?][]){
  const next=surfaceFor(now)!
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    // Actual public-world visits. The two east returns straddle the
    // original outer lip, so the wall and walk both remain load-bearing.
    for(const [x,z,expected,face,centre] of samples){
      w.load(blank)
      // Keep the parent survey's five-radius search. Starting lower
      // picks a different millimetre on a shallow, projected edge.
      const prior=standByCourse(w,x,z,0,5)
      const original=w.save(),q=original.state.actor.p,[u,y,v]=q
      const fit=landingFoot(target,q,[],0)
      if(!next.west&&face==='land.-38.-14')assert.equal(prior,'surface.wall-ground.-38.-14')
      if(expected===null){
        assert.equal(prior,'surface.'+face)
        assert.equal(fit,undefined)
      }else assert.ok(fit,face)
      const goal=fit??q
      assert.equal(plane(q,goal),0)
      const floor:Vec=[u,next.height(u,v),v],top=floor[1]+3*RADIUS
      const hit=target.physics.cast([u,top,v],floor,RADIUS,['player'],true)
      assert.ok(hit&&hit.id.startsWith('surface.'+face),face+' hit '+hit?.id)
      if(centre){
        const ray=target.physics.support(floor,.3,.35,['player'])
        assert.ok(ray&&ray.id.startsWith('surface.'+centre),centre+' centre hit '+ray?.id)
        if(centre!==face)assert.ok(top-hit.distance-RADIUS>ray.y+.005,'sole missed the edge of '+face)
      }
      if(expected){
        assert.ok(Math.abs(y-goal[1]-expected)<.0005,face+' drop '+(y-goal[1]))
        assert.ok(Math.abs(top-hit.distance-RADIUS+.013-goal[1])<.0001)
      }else assert.deepEqual(goal,q)
      assert.equal(landingFoot(target,[u,y+1,v],[],0),undefined)
      assert.equal(target.resume(original),'upgrade')
      assert.deepEqual(target.actor.p,goal)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,goal)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water&&plane(target.actor.p,goal)<.025,face+' drift '+plane(target.actor.p,goal))
    }
  }finally{w.dispose();target.dispose()}
}

test('entries / Dingying retires only the proven kerb toe, including a held ball and return point',()=>{
  const terrain=next.layers?.relief
  if(!terrain?.groundEdges?.rims?.get('d7276bd282ea2425',4)?.[6].some(row=>row[0]===212))return
  const archive=terrain.entries?.retiredWalls.get(dingyingSide)
  assert.ok(archive)
  const raw=old.pages.get(old.cell(-494.43,103))!.find(r=>r.key===dingyingSide)!
  assert.deepEqual(next.triangles(archive),old.triangles(raw))
  assert.equal(next.triangles(archive).length,9)
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    // Include the adjoining tile, a tip contact beyond the end and a
    // nearby control with ordinary ground already supporting the foot.
    for(const [x,z] of [[-494.46577,95.6],[-494.43,103],[-494.43,107.4],[-494.43,110.1],
      [-494.4,110.2],[-494.39928,110.36],[-494.39811,110.62]]){
      w.load(blank)
      const oldHit=standByCourse(w,x,z,0)
      const saved=w.save(),before=saved.state.actor.p,[u,h,v]=before
      const at=landingFoot(target,before,[],0)
      if(z===110.62){
        assert.match(oldHit,/^surface\.ground\./)
        assert.equal(at,undefined)
        assert.equal(target.resume(saved),'upgrade')
        assert.deepEqual(target.actor.p,before)
        continue
      }
      assert.equal(oldHit,dingyingSide)
      assert.ok(at)
      assert.equal(landingFoot(w,before,[],0),undefined)
      assert.equal(landingFoot(target,before,[],.01),undefined)
      assert.equal(landingFoot(target,[u,h+.08,v],[],0),undefined)
      assert.equal(landingFoot(target,[u,h+10,v],[],0),undefined)
      assert.equal(plane(at,before),0)
      assert.ok(h-at[1]>.10&&h-at[1]<.32)
      if(z===110.2)assert.ok(h-at[1]>RADIUS)
      assert.ok(Math.abs(at[1]-next.height(u,v)-.013)<.003)
      assert.equal(target.resume(saved),'upgrade')
      assert.deepEqual(target.actor.p,at)
      assert.equal(target.resume(target.save()),'exact')
      target.advance(24)
      assert.ok(target.actor.grounded&&dist(target.actor.p,at)<.01)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(dist(target.actor.returnPoint!.p,at)<.0001)
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(plane(target.actor.p,before)<.002)
      if(z!==110.1)continue
      w.load(saved)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[u+.26,h+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      const carry=w.save()
      assert.equal(carry.state.actor.held,id)
      assert.equal(target.resume(carry),'upgrade')
      const ball=target.save().objects[id],original=carry.objects[id]
      assert.deepEqual(target.actor.dribble,carry.state.actor.dribble)
      assert.equal(plane(ball.p,original.p),0)
      assert.ok(Math.abs(ball.p[1]-original.p[1]-target.actor.p[1]+carry.state.actor.p[1])<.0001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / keep a parked tyre across the rim and a moving rider on the west course',()=>{
  if(!next.layers?.relief?.entries?.retiredWalls.has(westBricks))return
  const w=new World(parent,true),target=new World(now,true),id='fleet.commuter.hs-067-09'
  try{
    w.advance(16)
    const blank=w.save(),e=target.defs.get(id)!,r=e.ride!
    for(const [x,z,aboard] of [[-949,25,false],[-944,22,true]] as const){
      w.load(blank)
      standByCourse(w,x,z)
      assert.ok(!w.run({type:'summon',id}).some(e=>e.type==='command.rejected'))
      w.advance(24)
      if(aboard){
        w.run({type:'ride',id})
        for(let i=0;i<480&&w.actor.transition;i++)w.step()
        w.advance(16)
        assert.equal(w.actor.riding,id)
        w.request({type:'move',forward:.35,right:0})
        w.advance(16)
        assert.ok(w.state.vehicles[id].speed>.12)
      }
      const save=w.save(),v=save.state.vehicles[id],original=save.objects[id].p
      assert.equal(target.resume(save),'upgrade')
      assert.equal(target.actor.riding,aboard?id:null)
      const a=target.state.vehicles[id],body=target.position(id)
      assert.deepEqual(a,{...v,pitch:a.pitch,roll:a.roll})
      const q=vehicleFoot(body,r,a.yaw,a.pitch,a.roll),p=target.physics
      assert.equal(p.support(q,.1,.16,['player',id])?.id,westCourse)
      assert.equal(vehicleClearance(p,e,q,a.yaw,a.pitch,a.steer,aboard,a.roll),null)
      if(aboard){
        assert.equal(plane(target.actor.p,save.state.actor.p),0)
        assert.ok(plane(q,target.actor.p)<.005)
      }else{
        assert.ok(plane(q,[-950.25,0,26.444])<.003)
        assert.ok(plane(body,original)<.0001)
        assert.ok(body[1]-original[1]>.017&&body[1]-original[1]<.018)
      }
      assert.equal(target.resume(target.save()),'exact')
      target.advance(24)
      assert.equal(target.actor.riding,aboard?id:null)
      assert.ok(!target.state.vehicles[id].fall)
      if(!aboard)assert.deepEqual(target.position(id),body)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / south-west slab replaces a former hill, without moving the existing arrival',()=>{
  if(!gateSlab(next,'surface.southwest-slab.-22.16'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    w.run({type:'travel',id:'campus.southwest-gate'})
    w.advance(28)
    const arrival=w.save()
    assert.equal(target.resume(arrival),'upgrade')
    assert.deepEqual(target.actor.p,arrival.state.actor.p)
    for(const z of [512,514]){
      w.load(blank)
      const x=-696,h=old.height(x,z),road=next.height(x,z)
      assert.ok(Math.abs(h-(z===514?-4.39:-4.59))<.001)
      const slab=next.levels(x,z).find(f=>gateSlab(next,f.id))!
      assert.ok(slab.y>road&&slab.y<h-.5)
      standByCourse(w,x,z)
      const saved=w.save()
      assert.equal(target.resume(saved),'upgrade')
      assert.equal(plane(target.actor.p,saved.state.actor.p),0)
      assert.ok(Math.abs(target.actor.p[1]-slab.y-.013)<.003)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      assert.ok(gateSlab(next,target.physics.support(target.actor.p,.05,.08,['player'])!.id))
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(Math.abs(target.actor.p[1]-slab.y-.013)<.006)
      // The former slope also carried balls. Use contact measured on the
      // old terrain for a sleeping fixture and the real solver for a roll.
      w.load(blank)
      standByCourse(w,x+1.5,z)
      const id='sport.ball',r=.122,from:Vec=[x,h+2*r+.1,z]
      const hit=w.physics.cast(from,[x,h,z],r,[id],true)!
      assert.ok(hit.id.startsWith('surface.ground.'))
      w.physics.warp(id,[x,from[1]-hit.distance-.0015,z],yawQ(0),zero(),zero(),true)
      w.advance(2)
      for(const sleep of [true,false]){
        if(!sleep){
          w.run({type:'debug.place',id,p:[x,h+r+.002,z]},'debug')
          w.advance(10)
        }
        const data=w.save(),before=data.objects[id]
        assert.equal(before.sleep,sleep)
        assert.equal(target.resume(data),'upgrade')
        const after=target.save().objects[id]
        assert.equal(after.sleep,sleep)
        assert.deepEqual(after.v,before.v)
        assert.deepEqual(after.spin,before.spin)
        assert.equal(plane(before.p,after.p),0)
        const [u,y,v]=after.p
        const floor=next.levels(u,v).find(f=>gateSlab(next,f.id))!
        assert.ok(Math.abs(y-floor.y-r)<.004)
        if(sleep){
          target.advance(24)
          assert.deepEqual(target.position(id),after.p)
          assert.equal(target.save().objects[id].sleep,true)
        }
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / re-seat the complete south-west wheelbase, keep the driver and the original bay',()=>{
  if(!gateSlab(next,'surface.southwest-slab.-22.16'))return
  const w=new World(parent,true),target=new World(now,true)
  try{
    w.advance(16)
    const blank=w.save()
    for(const [id,x,z] of [['fleet.cove',-697.865,514.466],['fleet.commuter.hs-067-09',-694.69806,515.39752]] as const){
      w.load(blank)
      const p:Vec=[x,old.height(x,z)+.016,z]
      assert.ok(w.run({type:'visit',p,yaw:0}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      assert.ok(!w.run({type:'summon',id}).some(e=>e.type==='command.rejected'))
      w.advance(24)
      for(const aboard of [false,true]){
        if(aboard){
          w.run({type:'ride',id})
          for(let n=0;n<480&&w.actor.transition;n++)w.step()
          w.advance(16)
          assert.equal(w.actor.riding,id)
        }
        const data=w.save(),before=data.state.vehicles[id],e=target.defs.get(id)!,r=e.ride!
        const q=vehicleFoot(data.objects[id].p,r,before.yaw,before.pitch,before.roll)
        assert.ok(plane(q,[-696,0,514])<.005)
        assert.equal(target.resume(data),'upgrade')
        assert.equal(target.actor.riding,aboard?id:null)
        const current=target.state.vehicles[id],body=target.position(id)
        assert.deepEqual(current,{...before,pitch:current.pitch,roll:current.roll,...r.cabin&&{springs:current.springs}})
        if(!aboard)assert.ok(plane(body,data.objects[id].p)<.005)
        assert.equal(plane(target.actor.p,data.state.actor.p),0)
        const foot=vehicleFoot(body,r,current.yaw,current.pitch,current.roll)
        assert.ok(foot[1]<q[1]-.5)
        assert.ok(gateSlab(next,target.physics.support(foot,.1,.16,['player',id])!.id))
        assert.equal(vehicleClearance(target.physics,e,foot,current.yaw,current.pitch,current.steer,aboard,current.roll),null)
        assert.equal(target.resume(target.save()),'exact')
        target.advance(24)
        assert.equal(target.actor.riding,aboard?id:null)
        assert.equal(target.state.vehicles[id].speed,0)
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Qilin lip uses the three archived wall faces, including an occupied hand',()=>{
  if(!next.layers?.relief?.entries?.spec.recipes?.includes('tools/terrain_survey/qilin_portal.py#fit'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const edge='surface.wall-ground.13.-6'
  try{
    const row=next.pages.get(next.cell(436,-186))!.find(r=>r.key===edge)!
    const original=old.pages.get(old.cell(436,-186))!.find(r=>r.key===edge)!
    assert.deepEqual(next.triangles(row,true),old.triangles(original))
    assert.notDeepEqual(next.triangles(row),old.triangles(original))
    for(const [x,z] of [[435,-190],[435.375,-188.6],[436.05,-186.5]]){
      w.load(blank)
      assert.equal(standByCourse(w,x,z,-1.87),edge)
      const id='sport.ball',[u,h,v]=w.actor.p
      if(x!==435){
        w.run({type:'debug.place',id,p:[u+.26,h+.18,v-.64]},'debug')
        w.advance(6);w.run({type:'grab',id});w.advance(6)
        assert.equal(w.actor.held,id)
      }
      const data=w.save(),prior=data.state.actor.p
      assert.equal(thresholdFoot(target,[u,h+.2,v],0,[id]),undefined)
      assert.equal(target.resume(data),'upgrade')
      assert.equal(target.actor.held,x===435?null:id)
      assert.equal(plane(prior,target.actor.p),0)
      assert.ok(prior[1]-target.actor.p[1]>.12&&prior[1]-target.actor.p[1]<.18)
      if(x===435)assert.deepEqual(target.position(id),data.objects[id].p)
      else assert.ok(Math.abs(data.objects[id].p[1]-target.position(id)[1]-prior[1]+target.actor.p[1])<.0001)
      target.advance(24)
      assert.ok(target.actor.grounded)
      assert.equal(target.physics.standBlocker(target.actor.p,['player',id]),null)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / round halls retain the sole, skirt a shifted rail and clear the glass on the same ring',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-205495146'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const fixtures:[number,number,'foot'|'ring'|'rail'|'clear'][]=[
    [707.40973,559.71722,'foot'],[744.15668,562.27209,'rail'],[744.36176,561.93,'rail'],
    [702.96008,563.52032,'ring'],[738.63586,566.43939,'ring'],[739.73053,567.10272,'ring'],
    [740.94226,567.83691,'clear'],
  ]
  try{
    for(const [x,z,kind] of fixtures){
      w.load(blank)
      assert.match(standByCourse(w,x,z,-1.026),/^surface\.ground\./)
      const save=w.save(),original=structuredClone(save),before=save.state.actor.p
      const [u,,v]=before,top=next.levels(u,v).at(-1)!
      assert.equal(target.resume(save),'upgrade')
      assert.deepEqual(save,original)
      const q=target.actor.p.slice() as Vec,[a,y,b]=q,shift=plane(q,before),p=target.physics
      const foot=p.support(q,.03,.25,['player'])!
      assert.equal(p.standBlocker(q,['player']),null)
      assert.equal(target.actor.yaw,save.state.actor.yaw)
      if(kind==='foot'||kind==='clear'){
        assert.equal(shift,0)
        if(kind==='foot')assert.ok(y-top.y>.04&&y-top.y<RADIUS)
      }else{
        const steps=next.pages.get(next.cell(u,v))!.filter(r=>r.kind==='relief-steps-205495146'&&r.support)
        const at:Vec=[u,top.y+.013,v]
        const block=p.standBlocker(at,['player',...steps.map(r=>r.key)])
        assert.match(block!,/^surface\.wall-urban(_near)?\./)
        assert.ok(Math.abs(foot.y-top.y)<.002)
        assert.ok(shift>0)
        if(kind==='rail'){
          assert.equal(foot.id,top.id)
          assert.match(foot.id,/^surface\.ground\./)
          assert.ok(shift<=.111&&a>u)
        }else{
          assert.match(foot.id,/^surface\.relief-steps-205495146\./)
          const [cx,cz]=x<720?[698.47,574.47]:[732.40,579.20]
          assert.ok((a-u)*(u-cx)+(b-v)*(v-cz)>0)
          assert.ok(shift<=.531)
          const via:Vec=[a,before[1],b],ignore=['player',...steps.map(r=>r.key)]
          assert.equal(p.traceWalk(before,via,ignore),null)
          assert.equal(p.traceWalk(via,q,ignore),null)
        }
      }
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,q)
      target.advance(24)
      assert.ok(target.actor.grounded&&plane(q,target.actor.p)<.01)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / east hall saves stay above the plinth, on their own side and in the same row',()=>{
  const kind='relief-steps-205495143',site=next.layers?.relief?.entries?.sites.get(kind)
  if(!site)return
  assert.equal(site.fillCM,682)
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const deck='surface.'+kind+'.23.18'
  try{
    assert.ok(solidTerrace(target,deck,6.81))
    assert.ok(!solidTerrace(target,deck,6.83))
    assert.ok(!solidTerrace(w,deck,6.81))
    assert.ok(!solidTerrace(target,'surface.relief-steps-205381523.24.18',6.81))
    for(const [x,z,kind] of [
      [771.81,587.21,'chair'],[771.467,583.673,'aisle'],[770.933,583.673,'edge'],
      [760.448,583.673,'outer'],[786.792,597.050,'glass'],[757.01,596.945,'glass'],
      [790.45,587.21,'terrace'],[777.6845,566.8675,'door'],[780.38,597.46,'front'],
    ] as const){
      w.load(blank)
      assert.match(standByCourse(w,x,z,0),/^surface\.ground\./)
      const save=w.save(),original=structuredClone(save)
      const [u,,v]=save.state.actor.p
      const column=next.levels(u,v)
      assert.ok(!column.some(h=>h.id.startsWith('surface.relief-steps-205381523.')))
      const floor=column.find(h=>h.id.startsWith('surface.relief-steps-205495143.'))!
      assert.ok(floor)
      assert.equal(target.resume(save),'upgrade')
      assert.deepEqual(save,original)
      const point=target.actor.p.slice() as Vec,[a,h,b]=point
      const d=plane(point,original.state.actor.p)
      assert.ok(h>=floor.y&&h<=floor.y+.16)
      assert.equal(target.physics.standBlocker(point,['player']),null)
      if(kind==='chair'){
        assert.equal(a,u)
        assert.ok(Math.abs(b-590.497)<.0001)
        assert.ok(h>6.94&&h<7.04)
      }else if(kind==='outer'){
        assert.ok(a<760.28&&d<.18)
        assert.equal(b,v)
      }else if(kind==='front'){
        assert.ok(Math.abs(a-780.537)<.0001)
        assert.equal(b,v)
      }else if(kind==='glass'){
        const side=(x:number,z:number)=>Math.hypot((x-771.81)/17.24,(z-587.21)/19.62)-1
        assert.ok(side(u,v)*side(a,b)>0&&Math.abs(side(u,v))<Math.abs(side(a,b)))
        assert.ok(d>0&&d<=1.29)
      }else assert.equal(d,0)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,point)
      target.advance(24)
      assert.ok(target.actor.grounded&&plane(target.actor.p,point)<.01)
      if(kind!=='chair')continue
      w.run({type:'travel',id:'arena.point.plaza'})
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(plane(target.actor.p,point)<.001)
      w.load(original)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[u+.26,w.actor.p[1]+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      assert.equal(w.actor.held,id)
      const carry=w.save()
      assert.equal(target.resume(carry),'upgrade')
      assert.equal(target.actor.held,id)
      assert.ok(plane(target.actor.p,point)<.001)
      const item=target.position(id)
      for(let i=0;i<3;i++)assert.ok(Math.abs(item[i]-carry.objects[id].p[i]-
        target.actor.p[i]+carry.state.actor.p[i])<.0001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / west bridge restores the dry stone, held ball and return point above the old grid',()=>{
  const kind='relief-steps-693383709',site=next.layers?.relief?.entries?.sites.get(kind)
  if(!site)return
  assert.equal(site.fillCM,undefined)
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of [[-576.812,-335.4524],[-576.812,-336.1],[-567.812,-336.4034],
      [-566.812,-334.5014],[-585.812,-336.4034]]){
      w.load(blank)
      assert.match(standByCourse(w,x,z),/^surface\.ground\./)
      const save=w.save(),copy=structuredClone(save),[u,y,v]=save.state.actor.p
      const before:Vec=[u,y,v],grade=next.layers!.relief!.at(u,v,'entries')
      const foot=archFoot(target,before,[],grade)
      assert.ok(foot)
      assert.equal(archFoot(w,before,[],grade),undefined)
      assert.equal(archFoot(target,[u,y+.35,v],[],grade),undefined)
      assert.equal(archFoot(target,before,[],grade+.2),undefined)
      assert.equal(target.resume(save),'upgrade')
      assert.deepEqual(save,copy)
      const point=target.actor.p
      assert.ok(dist(point,foot)<.001)
      assert.equal(plane(point,before),0)
      const surface=target.physics.support(point,.18,.21,['player'])
      assert.ok(surface?.id.startsWith('surface.'+kind+'.'))
      assert.equal(target.physics.standBlocker(point,['player']),null)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,point)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water&&plane(target.actor.p,point)<.01)
      if(x!==-585.812)continue
      assert.ok(y-old.height(u,v)>.2&&point[1]-y>.4)
      w.run({type:'travel',id:'arena.point.plaza'});w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(dist(target.actor.p,point)<.01)
      w.load(save)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[u+.26,y+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      assert.equal(w.actor.held,id)
      const carry=w.save()
      assert.equal(target.resume(carry),'upgrade')
      assert.equal(target.actor.held,id)
      assert.equal(plane(target.actor.p,carry.state.actor.p),0)
      for(let k=0;k<3;k++)assert.ok(Math.abs(target.position(id)[k]-carry.objects[id].p[k]
        -target.actor.p[k]+carry.state.actor.p[k])<.0001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / neither a dive nor a point below the barrel inherits the Ningyin deck',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-693383709'))return
  const w=new World(parent,true),target=new World(now,true)
  try{
    const x=-576.812,z=-335.4524
    assert.equal(archFoot(target,[x,-2,z],[],next.layers.relief.at(x,z,'entries')),undefined)
    assert.ok(w.run({type:'visit',p:[x,-5.1,z-10.35],yaw:Math.PI}).some(e=>e.type==='actor.travelled'))
    w.advance(60)
    assert.ok(w.actor.water?.swimming&&!w.actor.water.submerged)
    w.run({type:'move',forward:0,right:0,vertical:-1});w.advance(72)
    assert.ok(w.actor.water?.submerged)
    const save=w.save()
    assert.equal(target.resume(save),'upgrade')
    assert.deepEqual(target.actor.p,save.state.actor.p)
    assert.deepEqual(target.actor.water,save.state.actor.water)
    assert.equal(target.resume(target.save()),'exact')
    w.load(save)
    for(const world of [w,target]){
      world.run({type:'move',forward:0,right:0,vertical:0})
      world.advance(64)
      assert.equal(world.events.since(save.seq,{type:'actor.recovered'}).events.length,0)
    }
    assert.deepEqual(target.actor.p,w.actor.p)
    assert.deepEqual(target.actor.water,w.actor.water)
  }finally{w.dispose();target.dispose()}
})

test('entries / a rebuilt north rail keeps the arch return outside and the tread inside',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-693383709'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const band='surface.relief-steps-693383709.',centre=-335.4524
  try{
    for(const [dx,u,side] of [[0,1.49,'inside'],[-.5,1.72,'inside'],[-3.5,1.79,'outside'],[-2.5,1.865,'bank']] as const){
      w.load(blank)
      standByCourse(w,-576.812+dx,centre,dx>0?1.5708:-1.5708)
      w.run({type:'look',yaw:0,pitch:0})
      w.run({type:'move',forward:.45,right:0})
      for(let i=0;i<146&&centre-w.actor.p[2]<u;i++)w.step()
      const before=w.save(),a=before.state.actor,[x,y,z]=a.p
      assert.ok(a.grounded&&!a.water&&centre-z>=u&&centre-z<u+.03)
      assert.equal(target.resume(before),'upgrade')
      const q=target.actor.p
      const deck=next.levels(q[0],q[2]).find(r=>r.id.startsWith(band))
      const ignore=['player']
      assert.equal(target.physics.standBlocker(q,ignore),null)
      if(side==='inside'){
        assert.ok(deck&&Math.abs(deck.y-q[1])<.12)
        assert.equal(q[0],x)
        assert.ok(q[2]>z&&q[2]-z<.43&&q[2]<centre-.951)
      }else{
        assert.ok(!deck&&q[2]===z)
        if(side==='outside'){
          assert.ok(q[1]<y&&y-q[1]<1.3&&Math.abs(x-q[0])<=.011)
          assert.match(target.physics.standBlocker(a.p,ignore)!,/^surface\.relief-rail-693383709\./)
        }else assert.deepEqual(q,a.p)
      }
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,q)
      target.run({type:'move',forward:0,right:0});target.advance(63)
      assert.ok(target.actor.grounded&&!target.actor.water&&plane(target.actor.p,q)<.1)
      assert.equal(target.events.since(before.seq,{type:'actor.recovered'}).events.length,0)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / library keeps existing treads where the old soil stood above the landing',()=>{
  if(!libraryBikes.length)return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of [[-502,16],[-510,18],[-502.39,15.61],[-510.39,17.61],[-500,16]]){
      w.load(blank)
      const contact=standByCourse(w,x,z,0)
      const saved=w.save(),q=saved.state.actor.p
      const [u,y,v]=q,change:number=next.layers!.relief!.at(u,v,'entries')
      const toe=landingFoot(target,q,[],change)
      assert.ok(toe,JSON.stringify({q,contact,change}))
      assert.equal(landingFoot(w,q,[],change),undefined)
      assert.equal(landingFoot(target,q,[],change+.1),undefined)
      assert.equal(landingFoot(target,[u,y+3,v],[],change),undefined)
      assert.equal(target.resume(saved),'upgrade')
      const here:Vec=[...target.actor.p]
      assert.ok(dist(here,toe)<.001)
      assert.equal(plane(here,q),0)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      const top=here[1]+2*RADIUS
      const step=target.physics.cast([u,top,v],here,RADIUS,['player'],true)!
      // The sole may touch the actual vertical riser before the centre ray hits the tread.
      assert.ok(step.id==='surface.wall-urban.-16.0'||step.id==='surface.ascent-library.-16.0')
      assert.equal(target.physics.support(here,.09,.55,['player'])!.id,'surface.ascent-library.-16.0')
      assert.ok(Math.abs(top-step.distance-RADIUS+.013-here[1])<.015)
      if(x===-502||x===-510){
        assert.ok(here[1]<y-.07&&here[1]>next.height(u,v)+.15)
      }else assert.deepEqual(here,q)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&dist(target.actor.p,here)<.015)
      if(x!==-502&&x!==-510)continue
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(dist(target.actor.returnPoint!.p,here)<.001)
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(dist(target.actor.p,here)<.01)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / east court south lip keeps a single level and the original kerb toe',()=>{
  if(!courtBikes.length)return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const deck='surface.relief-steps-205381523.25.19'
  try{
    for(const [x,z] of [[816,621.42],[820,624],[820,624.53],[820,626],[820.96,624.53],[822.18,623.09]]){
      w.load(blank)
      standByCourse(w,x,z,Math.PI)
      const saved=w.save(),q=saved.state.actor.p
      const [u,y,v]=q,change:number=next.layers!.relief!.at(u,v,'entries')
      const toe=landingFoot(target,q,[],change)
      assert.equal(landingFoot(w,q,[],change),undefined)
      assert.equal(landingFoot(target,q,[],change+.1),undefined)
      assert.equal(landingFoot(target,[u,y+3,v],[],change),undefined)
      assert.equal(target.resume(saved),'upgrade')
      const here:Vec=[...target.actor.p]
      assert.equal(plane(q,here),0)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      if(x===822.18)assert.deepEqual(here,q)
      else{
        const levels=next.levels(u,v)
        assert.equal(levels.filter(h=>h.id===deck||h.id.startsWith('surface.ground.')).length,1)
        const ground=next.height(u,v)
        const hit=target.physics.support([u,ground,v],.09,.12,['player','surface.ground.25.19'])
        const extended=next.roads!.survey?.(820.75,624)?.id===deck
        if(x===816||extended){
          assert.ok(hit?.id===deck)
          assert.ok(Math.abs(hit.y-ground)<.005)
          assert.ok(toe&&dist(here,toe)<.001)
          if(levels[0].id===deck){
            const road=next.roads!.survey!(u,v)!
            assert.equal(road.id,deck)
            assert.ok(Math.abs(road.y-hit.y)<.0001)
          }
          const base=Math.max(ground,levels[0].y),top=base+3*RADIUS
          const sole=target.physics.cast([u,top,v],[u,base,v],RADIUS,['player'],true)!
          assert.ok(sole.id===deck||sole.id==='surface.ground.25.19')
          assert.ok(Math.abs(top-sole.distance-RADIUS+.013-here[1])<.002)
        }else assert.equal(hit,undefined)
      }
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded)
      if(x===822.18){
        // The avatar was settling beside the original wall. Compare the
        // actual old trajectory rather than manufacturing a stationary foot.
        w.advance(24)
        assert.ok(dist(target.actor.p,w.actor.p)<.002)
      }else assert.ok(dist(target.actor.p,here)<.015)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Yanshan 5 keeps the rounded sole behind the wall, including a live dribble',()=>{
  if(!yanshanApron(next.layers?.relief))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const atRelease=(data:ReturnType<World['save']>)=>{
    data.version='8977093035a055783eea8823f03bfeb0ee4a85280da5ca02f7fb172539073515'
    data.compatibility=beforeEntries
    return data
  }
  try{
    for(const [x,z] of [[140.04,-579.975],[140.04,-579.96],[140.41,-580.08],[140.41,-579.90]]){
      w.load(blank)
      standByCourse(w,x,z,0)
      const saved=w.save(),input=atRelease(structuredClone(saved)),q=saved.state.actor.p
      const [u,y,v]=q,grade=next.height(u,v)
      assert.equal(next.layers!.relief!.at(u,v,'entries'),0)
      assert.ok(y-grade>.05&&y-grade<.08)
      assert.equal(target.resume(input),'upgrade')
      assert.deepEqual(target.actor.p,q)
      const p=target.physics
      assert.equal(p.standBlocker([u,grade+.015,v],['player']),'surface.ground.4.-19')
      assert.equal(p.standBlocker(q,['player']),null)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,q)
      w.advance(24);target.advance(24)
      assert.ok(target.actor.grounded&&dist(w.actor.p,target.actor.p)<.002)
      if(x!==140.04)continue
      w.load(saved)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(atRelease(w.save())),'upgrade')
      assert.deepEqual(target.actor.returnPoint!.p,q)
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(dist(target.actor.p,q)<.002)
      w.load(saved)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[u+.26,y+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      const carry=atRelease(w.save())
      assert.equal(carry.state.actor.held,id)
      assert.equal(target.resume(carry),'upgrade')
      assert.deepEqual(target.actor.p,carry.state.actor.p)
      assert.deepEqual(target.actor.dribble,carry.state.actor.dribble)
      assert.deepEqual(target.save().objects[id],carry.objects[id])
      assert.equal(target.resume(target.save()),'exact')
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Zhiyuan keeps the original curb sole or the new lower floor under the stair',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-205495147'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const step='surface.relief-steps-205495147.23.13',wall='surface.wall-urban.23.13'
  try{
    for(const [x,z] of [[743.15,430.32],[746.3,431.57],[747.94,429.07],[748.6,430.32],
      [748.86,444.04],[749.4,444.04],[752.4,443.06],[752.55,444.04],[753.3,445.02],
      [754,444.04],[757.9,444.04]]){
      w.load(blank)
      const contact=standByCourse(w,x,z)
      const saved=w.save(),copy=structuredClone(saved),q=saved.state.actor.p
      const [u,y,v]=q
      const change:number=next.layers!.relief!.at(u,v,'entries')
      const toe=zhiyuanFoot(target,q,[],change)
      assert.ok(toe,JSON.stringify({q,contact}))
      assert.equal(zhiyuanFoot(w,q,[],change),undefined)
      assert.equal(zhiyuanFoot(target,q,[],change+.1),undefined)
      assert.equal(zhiyuanFoot(target,[u,y+1,v],[],change),undefined)
      assert.equal(target.resume(saved),'upgrade')
      assert.deepEqual(saved,copy)
      const here=target.actor.p
      assert.ok(dist(here,toe)<.001)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      assert.equal(here[2],v)
      if(x<750){
        assert.equal(contact,wall)
        assert.equal(plane(here,q),0)
        if(x===747.94||x===748.6)assert.deepEqual(here,q)
      }else{
        const decks=next.levels(here[0],v).filter(h=>h.id===step)
        assert.equal(decks.length,2)
        assert.ok(Math.abs(here[1]-decks[0].y)<.02&&decks[1].y-here[1]>2)
        if(x<753.4){
          const skip=['player',step],via:Vec=[here[0],y,v]
          assert.equal(target.physics.standBlocker([u,here[1],v],skip),wall)
          assert.ok(here[0]>u&&here[0]-u<=1.03)
          assert.equal(target.physics.traceWalk(q,via,skip),null)
          assert.equal(target.physics.traceWalk(via,here,skip),null)
          assert.ok(target.physics.standBlocker([here[0]-.01,here[1],v],skip,0,.004))
        }else assert.equal(plane(here,q),0)
      }
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&dist(target.actor.p,here)<.015)
      if(x!==752.55)continue
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(dist(target.actor.p,here)<.01)
      w.load(saved)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[u+.26,y+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      const carry=w.save()
      assert.equal(carry.state.actor.held,id)
      assert.equal(target.resume(carry),'upgrade')
      assert.equal(target.actor.held,id)
      assert.ok(dist(target.actor.p,here)<.01)
      for(let i=0;i<3;i++)
        assert.ok(Math.abs(target.position(id)[i]-carry.objects[id].p[i]-target.actor.p[i]+carry.state.actor.p[i])<.0001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Yuquan Road uses the old concrete underside, both end walls and the actual dry foot',()=>{
  const site=next.layers?.relief?.entries?.sites.get('relief-steps-205495144')
  if(!site)return
  assert.equal(site.fillCM,undefined)
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of [[-440.29709,-216.57318],[-436.85666,-209.85228],[-437.55582,-198.37257],
      [-441.51,-196.61],[-439.07,-236.77],[-440.35968,-237.01418]]){
      w.load(blank)
      const origin=standByCourse(w,x,z)
      const saved=w.save(),copy=structuredClone(saved),q=saved.state.actor.p
      const [u,y,v]=q,change=next.layers!.relief!.at(u,v,'entries')
      const toe=yuquanFoot(target,q,[],change)
      assert.ok(toe,JSON.stringify({x,z,origin,q,change}))
      assert.equal(yuquanFoot(w,q,[],change),undefined)
      assert.equal(yuquanFoot(target,q,[],change+.1),undefined)
      assert.equal(yuquanFoot(target,[u,y+.4,v],[],change),undefined)
      if(z< -236||z> -197)assert.match(origin,/^surface\.wall-ground\./)
      if(z< -205&&z> -224){
        assert.ok(toe[1]-y>1.76)
        assert.ok(yuquanFloor(target,q,change))
        assert.equal(yuquanFloor(target,[u,-5,v],change),undefined)
      }
      assert.equal(target.resume(saved),'upgrade')
      assert.deepEqual(saved,copy)
      const here=target.actor.p
      assert.equal(plane(here,q),0)
      assert.ok(dist(here,toe)<.001)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water)
      assert.ok(dist(target.actor.p,here)<.015)
      if(x!==-440.29709)continue
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(dist(target.actor.p,here)<.01)
      w.load(saved)
      const id='sport.ball'
      w.run({type:'debug.place',id,p:[u+.26,y+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      const carry=w.save()
      assert.equal(carry.state.actor.held,id)
      assert.equal(target.resume(carry),'upgrade')
      assert.equal(target.actor.held,id)
      for(let k=0;k<3;k++)assert.ok(Math.abs(target.position(id)[k]-carry.objects[id].p[k]
        -target.actor.p[k]+carry.state.actor.p[k])<.0001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Yuquan Road keeps both asphalt joints, including a sub-centimetre tie over the old grid',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-188246586'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z,id] of [
      [-441.52759,-196.32054,'surface.relief-steps-855268106.-14.-7'],
      [-439.06030,-236.93062,'surface.relief-steps-188246586.-14.-8'],
      [-437.1968994,-237.9185181,'surface.relief-steps-188246586.-14.-8']
    ] as const){
      w.load(blank)
      standByCourse(w,x,z)
      const saved=w.save(),copy=structuredClone(saved)
      assert.equal(target.resume(saved),'upgrade')
      assert.deepEqual(saved,copy)
      const p=target.actor.p
      assert.equal(plane(p,saved.state.actor.p),0)
      const surface=target.physics.support(p,.16,.31,['player'])!
      assert.equal(surface.id,id)
      assert.ok(Math.abs(surface.y-p[1])<.035)
      if(z< -237.9){
        const levels=next.levels(p[0],p[2])
        const gap=surface.y-next.height(p[0],p[2])
        assert.ok(gap>0&&gap<.005)
        assert.deepEqual(levels.filter(a=>Math.abs(a.y-surface.y)<.005).map(a=>a.id),[id])
      }
      assert.equal(target.physics.standBlocker(p,['player']),null)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,p)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water)
      assert.ok(dist(target.actor.p,p)<.015)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Yuquan Road refits a parked and occupied bike or car without moving the driver',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-205495144'))return
  const w=new World(parent,true),target=new World(now,true)
  try{
    w.advance(16)
    const blank=w.save()
    for(const [id,x,z] of [['fleet.cove',-441.06744,-204.13104],['fleet.commuter.hs-067-09',-439.32489,-211.10664]] as const){
      w.load(blank)
      standByCourse(w,x,z,Math.atan2(-2.44,40.16))
      assert.ok(!w.run({type:'summon',id}).some(e=>e.type==='command.rejected'))
      w.advance(24)
      for(const aboard of [false,true]){
        if(aboard){
          w.run({type:'ride',id})
          for(let k=0;k<480&&w.actor.transition;k++)w.step()
          w.advance(16)
          assert.equal(w.actor.riding,id)
        }
        const save=w.save(),e=target.defs.get(id)!,r=e.ride!,v=save.state.vehicles[id]
        const q=vehicleFoot(save.objects[id].p,r,v.yaw,v.pitch,v.roll)
        if(r.cabin){
          assert.ok(q[1]-old.height(q[0],q[2])>.18)
          assert.ok(yuquanTyres(target,e,v,q))
          assert.equal(yuquanTyres(target,e,v,[q[0],q[1]+.2,q[2]]),false)
        }
        assert.equal(target.resume(save),'upgrade')
        const now=target.state.vehicles[id],body=target.position(id)
        const foot=vehicleFoot(body,r,now.yaw,now.pitch,now.roll)
        assert.deepEqual(now,{...v,pitch:now.pitch,roll:now.roll,...r.cabin&&{springs:now.springs}})
        assert.ok(foot[1]>q[1]+1)
        assert.equal(plane(target.actor.p,save.state.actor.p),0)
        if(!aboard)assert.ok(plane(body,save.objects[id].p)<.005)
        if(save.state.actor.arrivalAim){
          const aim=target.actor.arrivalAim!
          assert.equal(aim.id,id)
          assert.ok(dist(aim.p,target.actor.p)<.01)
        }
        assert.equal(target.actor.riding,aboard?id:null)
        assert.equal(vehicleClearance(target.physics,e,foot,now.yaw,now.pitch,now.steer,aboard,now.roll),null)
        assert.equal(target.resume(target.save()),'exact')
        target.advance(24)
        assert.equal(target.actor.riding,aboard?id:null)
        assert.equal(target.state.vehicles[id].speed,0)
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Yuquan Road keeps the lower water column and the original dive trajectory',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-205495144'))return
  const w=new World(parent,true),target=new World(now,true)
  try{
    const x=-428.56177,z=-211.85281
    assert.ok(w.run({type:'visit',p:[x,-5.1,z],yaw:Math.atan2(-2.44,40.16)}).some(e=>e.type==='actor.travelled'))
    w.advance(28)
    assert.ok(w.actor.water?.swimming&&!w.actor.water.submerged)
    w.run({type:'move',forward:0,right:0,vertical:-1});w.advance(72)
    assert.ok(w.actor.water?.submerged)
    const save=w.save()
    assert.equal(target.resume(save),'upgrade')
    assert.deepEqual(target.actor.p,save.state.actor.p)
    assert.deepEqual(target.actor.water,save.state.actor.water)
    assert.equal(target.resume(target.save()),'exact')
    w.load(save)
    for(const world of [w,target])world.run({type:'move',forward:0,right:0,vertical:0})
    for(let i=0;i<64;i++){
      w.step();target.step()
      assert.deepEqual(target.actor.p,w.actor.p)
      assert.deepEqual(target.actor.water,w.actor.water)
    }
    assert.equal(target.events.since(save.seq,{type:'actor.recovered'}).events.length,0)
  }finally{w.dispose();target.dispose()}
})

test('entries / Yuquan Road keeps a loose ball on its own surface and the rising arc in reach',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-205495144'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const id='sport.ball',r=.122
  function gap(world:World){
    const [x,y,z]=world.position(id),top=y+2*r+.05
    world.physics.ensure([x,y,z])
    const hit=world.physics.cast([x,top,z],[x,y-2,z],r,[id],true)!
    assert.match(hit.id,world===w?/^surface\.ground\./:/^surface\.relief-steps-205495144\./)
    return y-top+hit.distance
  }
  try{
    for(const [x,z] of [[-440.29709,-216.57318],[-441.30539,-229.65756]]){
      w.load(blank)
      standByCourse(w,x,z,Math.atan2(-2.44,40.16))
      const [u,h,v]=w.actor.p
      w.run({type:'debug.place',id,p:[u+.26,h+.18,v-.64]},'debug')
      w.advance(6);w.run({type:'grab',id});w.advance(6)
      assert.equal(w.actor.held,id)
      const carry=w.save()
      function check(returning:boolean){
        const save=w.save(),object=save.objects[id],oldGap=gap(w)
        assert.equal(target.resume(save),'upgrade')
        const after=target.save().objects[id]
        assert.equal(plane(after.p,object.p),0)
        assert.deepEqual(after.v,object.v)
        assert.deepEqual(after.spin,object.spin)
        assert.deepEqual(target.actor.dribble,save.state.actor.dribble)
        if(returning){
          assert.ok(gap(target)>.003)
          assert.ok(Math.abs(after.p[1]-object.p[1]-target.actor.p[1]+save.state.actor.p[1])<.0001)
        }else assert.ok(Math.abs(gap(target)-oldGap)<.001)
        assert.equal(target.resume(target.save()),'exact')
      }
      assert.ok(!w.run({type:'dribble',mode:'once',side:1}).some(e=>e.type==='command.rejected'))
      for(const type of ['dribble.released','dribble.bounced']){
        let seen=false
        for(let i=0;i<70&&!seen;i++)seen=w.step().some(e=>e.type===type)
        assert.ok(seen)
        check(type==='dribble.bounced')
      }
      target.advance(90)
      assert.equal(target.actor.held,id)
      if(x!==-440.29709)continue
      w.load(carry)
      w.run({type:'drop'})
      let rolling=false
      for(let i=0;i<440&&!rolling;i++){
        w.step()
        if(i<10||Math.abs(w.physics.object(id).linvel().y)>.05)continue
        const offset=gap(w)
        rolling=offset>=-.004&&offset<=.001
      }
      assert.ok(rolling)
      assert.equal(w.actor.held,null)
      check(false)
      assert.ok(Math.abs(gap(target))<.004)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Poyang keeps the old water under the slab, returning trapped feet to the slate',()=>{
  if(!next.layers?.relief?.entries?.sites.has('relief-steps-962341680'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z]of [[-348,306],[-346.5,305.5],[-348,305],[-337,299],[-366.5,306]]){
      w.load(blank)
      const bed:Vec=[x,old.height(x,z),z],p=w.physics
      p.ensure(bed)
      const base=p.support(bed,.35,.5,['player'])!
      assert.match(base.id,/^surface\.ground\./)
      const top=base.y+3*RADIUS,cast=p.cast([x,top,z],[x,base.y,z],RADIUS,['player'],true)!
      const goal:Vec=[x,top-cast.distance-RADIUS+.013,z]
      assert.ok(w.run({type:'visit',p:goal,yaw:Math.PI/2}).some(e=>e.type==='actor.travelled'))
      w.advance(20)
      const saved=w.save(),q=saved.state.actor.p,[u,y,v]=q,wet=saved.state.actor.water
      assert.equal(!!wet,x===-346.5||x===-348&&z===306)
      assert.ok(saved.state.actor.grounded&&!wet?.swimming)
      const change:number=next.layers!.relief!.at(u,v,'entries')
      const toe=poyangFoot(target,q,[],change,wet)
      assert.ok(toe)
      assert.equal(poyangFoot(w,q,[],change,wet),undefined)
      assert.equal(poyangFoot(target,q,[],change+.01,wet),undefined)
      assert.equal(poyangFoot(target,[u,y-1,v],[],change,wet),undefined)
      if(wet){
        assert.equal(poyangFoot(target,q,[],change,{...wet,swimming:true}),undefined)
        assert.equal(poyangFoot(target,q,[],change,{...wet,level:wet.level+.1}),undefined)
        assert.equal(poyangFoot(target,q,[],change),undefined)
        assert.equal(target.physics.waterAt(q)?.id,wet.id)
      }
      const input=structuredClone(saved)
      assert.equal(target.resume(input),'upgrade')
      assert.deepEqual(input,saved)
      const here:Vec=[...target.actor.p]
      assert.equal(plane(here,q),0)
      assert.ok(dist(here,toe)<.0001,JSON.stringify({q,wet,here,toe,foot:target.physics.support(here)}))
      assert.equal(target.actor.water,undefined)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      assert.match(target.physics.support(here,.06,.12,['player'])!.id,/^surface\.relief-steps-962341680\./)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water&&dist(here,target.actor.p)<.005)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      assert.ok(target.run({type:'back'}).some(e=>e.type==='actor.travelled'))
      assert.ok(dist(here,target.actor.p)<.001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Bank soles keep the uphill contact, the porch edge and the exact return column',()=>{
  const e=next.layers?.relief?.entries
  if(!e)return
  const signed=(key:string)=>e.spec.recipes?.includes(key)
  const samples:number[][]=[]
  if(e.sites.has(yanshanKind))samples.push([-202.7571145,-516.30327],[-202.9221328,-512.996688],[-204.6222808,-514.840743])
  if(signed(northCourt))samples.push([-245,267.75],[-218,267.75],[-197,267.55],[-180,268])
  if(signed(northBasin))samples.push([-195,266.5])
  if(signed(pitchBankSource))samples.push([-257,-535],[-256,-536],[-270.5,-533])
  if(signed('tools/terrain_survey/arena_road.py#fit')){
    assert.ok(e.nearRoad(next,-12,610,RADIUS))
    assert.equal(e.nearRoad(next,-12,580,RADIUS),false)
    samples.push([-12,610],[-38,600])
  }
  if(!samples.length)return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of samples){
      w.load(blank)
      standByCourse(w,x,z,0)
      const saved=w.save(),q=saved.state.actor.p
      const [u,y,v]=q,change=next.layers!.relief!.at(u,v,'entries')
      const before=JSON.stringify(saved)
      const fit=landingFoot(target,q,[],change)
      assert.ok(fit,JSON.stringify({q,x,z,change}))
      assert.equal(landingFoot(w,q,[],change),undefined)
      assert.equal(landingFoot(target,q,[],change+.1),undefined)
      assert.equal(landingFoot(target,[u,y+3,v],[],change),undefined)
      assert.equal(target.resume(saved),'upgrade')
      assert.equal(JSON.stringify(saved),before)
      const here:Vec=[...target.actor.p]
      assert.ok(dist(here,fit)<.001)
      assert.equal(plane(q,here),0)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water&&dist(target.actor.p,here)<.015)
      const [i,h,j]=target.actor.p
      const sole=target.physics.cast([i,h+2*RADIUS,j],[i,h-.45,j],RADIUS,['player'],true)!
      assert.ok(Math.abs(RADIUS-sole.distance+.013)<.012,JSON.stringify({x,z,sole}))
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(evt=>evt.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      const marker=target.actor.returnPoint!.p
      assert.equal(plane(marker,here),0)
      assert.ok(dist(marker,here)<.001)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.returnPoint!.p,marker)
      assert.ok(target.run({type:'back'}).some(evt=>evt.type==='actor.travelled'))
      assert.ok(dist(target.actor.p,here)<.01)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Basin wheel contacts retain the parked centre or the exact occupied seat',()=>{
  if(!next.layers?.relief?.entries?.spec.recipes?.includes(northBasin))return
  const w=new World(parent,true),target=new World(now,true)
  try{
    const id='fleet.cove',e=target.defs.get(id)!,r=e.ride!,yaw=-Math.PI/2
    const entry=r.cabin!.entry[0]
    const edge=toVehicle([entry[0]+Math.sign(entry[0])*.33,0,entry[2]],yaw,0)
    w.advance(16)
    const blank=w.save()
    for(const [x,z] of [[-204,264],[-202,262],[-194,264]]){
      w.load(blank)
      standByCourse(w,x+edge[0],z+edge[2],yaw)
      assert.ok(!w.run({type:'summon',id}).some(event=>event.type==='command.rejected'))
      w.advance(24)
      for(const aboard of [false,true]){
        if(aboard){
          w.run({type:'ride',id})
          for(let i=0;i<480&&w.actor.transition;i++)w.step()
          w.advance(16)
          assert.equal(w.actor.riding,id)
        }
        const save=w.save(),v=save.state.vehicles[id],body=save.objects[id].p
        const q=vehicleFoot(body,r,v.yaw,v.pitch,v.roll)
        if(x===-204)assert.ok(Math.abs(next.height(q[0],q[2])-old.height(q[0],q[2]))<.001)
        const fit=courtyardCabin(target,e,v,q,body,aboard?save.state.actor.p:undefined)
        assert.ok(fit,JSON.stringify({x,z,q,aboard}))
        assert.equal(courtyardCabin(w,e,v,q,body),undefined)
        assert.equal(courtyardCabin(target,e,v,vadd(q,[0,.2,0]),body),undefined)
        assert.equal(courtyardCabin(target,e,{...v,speed:.1},q,body),undefined)
        assert.equal(courtyardCabin(target,e,{...v,axles:{front:0,rear:0,air:1}},q,body),undefined)
        assert.equal(target.resume(save),'upgrade')
        const current=target.state.vehicles[id],after=target.position(id)
        assert.deepEqual(current,{...v,pitch:fit.pitch,roll:fit.roll,springs:fit.springs})
        assert.equal(plane(target.actor.p,save.state.actor.p),0)
        assert.ok(after[1]>body[1]+.05)
        if(!aboard)assert.ok(plane(body,after)<.0001)
        const foot=vehicleFoot(after,r,current.yaw,current.pitch,current.roll)
        assert.equal(vehicleClearance(target.physics,e,foot,current.yaw,current.pitch,current.steer,aboard,current.roll),null)
        assert.equal(target.resume(target.save()),'exact')
        target.advance(24)
        assert.equal(target.actor.riding,aboard?id:null)
        assert.equal(target.state.vehicles[id].speed,0)
        assert.ok(plane(target.actor.p,save.state.actor.p)<.005)
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Court kerb tops, planter stone and the bank keep independent contacts',()=>{
  if(!courtShoulder(next))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z,unchanged,wall] of [[801,623.1,true,true],[804,623.1,true,true],[805,623.1,false,true],
          [809,623.1,false,true],[811,549.5,false,true],[804.5,624.5,false,false]] as const){
      w.load(blank)
      standByCourse(w,x,z,0)
      const saved=w.save(),q=saved.state.actor.p
      const [u,y,v]=q,change=next.layers!.relief!.at(u,v,'entries')
      assert.equal(landingFoot(w,q,[],change),undefined)
      assert.equal(landingFoot(target,[u,y+3,v],[],change),undefined)
      assert.equal(landingFoot(target,q,[],change+.1),undefined)
      assert.equal(target.resume(saved),'upgrade')
      const here:Vec=[...target.actor.p]
      assert.equal(plane(q,here),0)
      if(unchanged)assert.deepEqual(here,q)
      else assert.ok(here[1]<y-.05)
      assert.equal(onCourtEdge(target,here,['player']),wall)
      assert.equal(onCourtEdge(target,[u,here[1]+.03,v],['player']),false)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&dist(target.actor.p,here)<.025)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(evt=>evt.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      const marker=target.actor.returnPoint!.p
      assert.equal(plane(marker,here),0)
      assert.ok(dist(marker,here)<.001)
      if(x===801){
        target.physics.ensure(marker)
        assert.equal(target.physics.support(marker,.28,.34),undefined)
        assert.ok(target.run({type:'visit',p:[...marker],yaw:0}).some(evt=>evt.type==='command.rejected'))
      }
      const events=target.run({type:'back'})
      assert.ok(events.some(evt=>evt.type==='actor.travelled'),JSON.stringify({x,z,events}))
      assert.ok(dist(target.actor.p,here)<.01)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Proof of the old road contact protects the unchanged toe and genuine buried soles',()=>{
  const e=next.layers?.relief?.entries
  if(!e)return
  const samples:[number,number,boolean][]=[
    [552,-242,false],[558,-246,false],[560,-246,false],[562,-246,false],[564,-246,false],[654,-244,false],
  ]
  if(e.spec.recipes?.includes('tools/terrain_survey/east_service.py#fit'))
    samples.push([542,-320,false],[500,-396,true],[504,-392,true])
  if(e.spec.recipes?.includes('tools/terrain_survey/ruyuan_road.py#fit'))
    samples.push([-402,314,false],[-402,316,false])
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z,buried] of samples){
      w.load(blank)
      standByCourse(w,x,z,0)
      const saved=w.save(),q=saved.state.actor.p,[u,y,v]=q
      const bed=next.height(u,v,next.grid,e.heights)
      const change:number=next.layers!.relief!.at(u,v,'entries')
      assert.ok(Math.abs(old.height(u,v)-bed)<.0001)
      assert.ok(y-bed>.04&&y-bed<=RADIUS)
      if(buried){
        assert.ok(change>4)
        assert.ok(w.physics.standBlocker(q,['player'])?.startsWith('surface.ground.'))
      }else{
        assert.equal(w.physics.standBlocker(q,['player']),null)
        assert.equal(landingFoot(target,q,[],change),undefined)
      }
      // Only the exact published survey is eligible for this path.
      const fit=landingFoot(target,q,[],change,true)
      assert.ok(fit,JSON.stringify({x,z,q,change}))
      assert.equal(landingFoot(target,q,[],change+.02,true),undefined)
      assert.equal(landingFoot(target,[u,y+1,v],[],change,true),undefined)
      assert.equal(landingFoot(target,[u,bed-.2,v],[],change,true),undefined)
      if(buried)assert.ok(Math.abs(fit[1]-next.height(u,v)-.013)<.005)
      else assert.deepEqual(fit,q)
      const input=structuredClone(saved)
      input.version='8977093035a055783eea8823f03bfeb0ee4a85280da5ca02f7fb172539073515'
      input.compatibility=beforeEntries
      const bytes=JSON.stringify(input)
      assert.equal(target.resume(input),'upgrade')
      assert.equal(JSON.stringify(input),bytes)
      assert.equal(plane(target.actor.p,q),0)
      const here:Vec=[...target.actor.p]
      // Independent casts in the staged and loaded Rapier worlds
      // can differ by a few micrometres on a newly profiled road.
      if(buried)assert.ok(dist(here,fit)<.00001)
      else assert.deepEqual(here,q)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      if(!change){
        w.advance(24)
        assert.deepEqual(target.actor.p,w.actor.p)
      }
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Yuquan west bank uses only the original plate, lining and adjacent round-foot slope',()=>{
  const survey=next.layers?.relief
  if(!survey?.entries?.sites.has('relief-steps-205495144'))return
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  try{
    for(const [x,z] of [[-446,-202],[-446.4,-203.5],[-446.1,-203],[-446,-203.25],[-446,-203],[-446,-202.75]]){
      w.load(blank)
      standByCourse(w,x,z,0)
      const saved=w.save(),q=saved.state.actor.p,[u,y,v]=q
      const change:number=survey.at(u,v,'entries')
      assert.ok(change<0)
      const fit=yuquanFoot(target,q,[],change)
      assert.ok(fit,JSON.stringify({x,z,q,change}))
      assert.equal(yuquanFoot(target,q,[],change+.01),undefined)
      assert.equal(yuquanFoot(target,[u,y+1,v],[],change),undefined)
      const input=JSON.stringify(saved)
      assert.equal(target.resume(saved),'upgrade')
      assert.equal(input,JSON.stringify(saved))
      const here:Vec=[...target.actor.p]
      assert.equal(plane(here,q),0)
      assert.ok(dist(here,fit)<.001)
      assert.equal(target.physics.standBlocker(here,['player']),null)
      if(here[1]-next.height(u,v)>.29){
        assert.equal(yuquanShoulder(target,here,['player']),true)
        assert.equal(yuquanShoulder(target,[u,here[1]+.06,v],['player']),false)
      }
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,here)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water&&plane(target.actor.p,q)<.025)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(a=>a.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(w.save()),'upgrade')
      const marker=target.actor.returnPoint!.p
      assert.equal(plane(marker,here),0)
      assert.deepEqual(marker,here)
      if(x===-446&&z===-203.25){
        target.physics.ensure(marker)
        assert.equal(target.physics.support(marker,.28,.34),undefined)
        assert.ok(target.run({type:'visit',p:[...marker],yaw:0}).some(a=>a.type==='command.rejected'))
      }
      const back=target.run({type:'back'})
      assert.ok(back.some(a=>a.type==='actor.travelled'),JSON.stringify({x,z,back}))
      assert.ok(dist(target.actor.p,here)<.001)
    }
  }finally{w.dispose();target.dispose()}
})

test('entries / Yanshan coping carries a proven side contact and the exact return, without opening a free visit',()=>{
  const site=next.layers?.relief?.entries?.sites.get('relief-steps-969710168')
  if(!site)return
  assert.equal(site.count,20)
  const w=new World(parent,true),target=new World(now,true),blank=w.save()
  const published=()=>{
    const saved=w.save()
    saved.version='8977093035a055783eea8823f03bfeb0ee4a85280da5ca02f7fb172539073515'
    saved.compatibility=beforeEntries
    return saved
  }
  try{
    for(const [x,z] of [[135.212,-583.58],[135.212,-583.51],[135.212,-583.37],[135.212,-583.16],[130.721,-582.95]]){
      w.load(blank)
      standByCourse(w,x,z,0)
      const saved=published(),q=saved.state.actor.p,[u,y,v]=q
      const fit=copingFoot(target,q,[])
      assert.ok(fit,JSON.stringify({x,z,q}))
      assert.equal(copingFoot(w,q,[]),undefined)
      assert.equal(copingFoot(target,[u,y+.6,v],[]),undefined)
      assert.equal(copingFoot(target,[u,y,v+2],[]),undefined)
      assert.equal(plane(fit,q),0)
      if(z===-582.95)assert.deepEqual(q,fit)
      else assert.ok(fit[1]-y>.04&&fit[1]-y<.13)
      const initial=JSON.stringify(saved)
      assert.equal(target.resume(saved),'upgrade')
      assert.equal(JSON.stringify(saved),initial)
      assert.deepEqual(target.actor.p,fit)
      assert.equal(target.resume(target.save()),'exact')
      assert.deepEqual(target.actor.p,fit)
      target.advance(24)
      assert.ok(target.actor.grounded&&!target.actor.water&&plane(target.actor.p,q)<.025)
      assert.equal(target.physics.standBlocker(target.actor.p,['player']),null)
      if(z===-582.95)continue
      assert.ok(w.run({type:'travel',id:'arena.point.plaza'}).some(e=>e.type==='actor.travelled'))
      w.advance(16)
      assert.equal(target.resume(published()),'upgrade')
      assert.deepEqual(target.actor.returnPoint?.p,fit)
      if(z===-583.58){
        target.physics.ensure(fit)
        assert.equal(target.physics.support(fit,.28,.34),undefined)
        assert.ok(onCoping(target,fit,['player']))
        assert.equal(onCoping(target,[u,fit[1]+.06,v],['player']),false)
        assert.ok(target.run({type:'visit',p:[...fit],yaw:0}).some(e=>e.type==='command.rejected'))
      }
      const events=target.run({type:'back'})
      assert.ok(events.some(e=>e.type==='actor.travelled'))
      assert.ok(dist(target.actor.p,fit)<.005)
    }
  }finally{w.dispose();target.dispose()}
})

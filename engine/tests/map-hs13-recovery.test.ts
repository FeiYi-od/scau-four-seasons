// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import type {Vec} from '../src/content/schema'
import {World} from '../src/kernel/world'
import {ready} from '../src/kernel/physics'
import {dist,plane} from '../src/kernel/math'
import {buildingParents} from './fixtures/preArt'

await ready()
const def=compile(loadSources('campus'),'campus')
const yard='campus.hs.yard'
const below:Vec=[-1082.4,-2.188,-388.9]
const published={
  version:'2b1522d856d39957b03cc43d6ac168788ed1ac590b13da3dfba8b712f23a3f96',
  compatibility:'388683afc63dbc0aa259e7cc69dfb10887067ce881fbc8d5e1e155cd2e003111'
}

// Before the fix a shared pin on the footing was accepted. After
// settling the player and lastSafe both had a sole height of -2.18792.
function stranded(w:World,foot:Vec=below){
  const save=w.save()
  save.state.actor.p=[...foot]
  save.state.actor.grounded=true
  save.state.actor.returnPoint={p:[...foot],yaw:.8,pitch:.1}
  save.state.lastSafe.p=[...foot]
  return save
}

test('HS13 / refuse the buried footing as a pin, return or recovery point',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:yard})
    w.advance(45)
    const safe=w.save()
    safe.state.lastSafe.p=[...below]
    safe.state.actor.returnPoint={p:[...below],yaw:0,pitch:0}
    w.load(safe)
    for(const cmd of [{type:'visit',p:below,yaw:0},{type:'visit',p:[-1082.4,-1.9,-388.9] as Vec,yaw:0},
      {type:'visit',p:[-1083.4,-2.188,-392.9] as Vec,yaw:0},
      {type:'back'},{type:'recover'}] as const){
      const ev=w.run(cmd)
      assert(ev.some(e=>e.type==='command.rejected'&&e.data?.reason==='landing-blocked'),cmd.type)
      assert(dist(w.actor.p,safe.state.actor.p)<.02)
    }
    for(const id of ['campus.hs.west',yard]){
      assert(w.run({type:'travel',id}).some(e=>e.type==='actor.travelled'))
      w.advance(40)
      const before=w.save()
      assert.equal(w.resume(before),'exact')
      assert.deepEqual(w.actor.p,before.state.actor.p)
      assert(dist(w.actor.p,w.position(id))<.03)
    }
  }finally{w.dispose()}
})

test('HS13 / player resume restores the court while raw loads preserve recorded coordinates',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:yard})
    w.advance(45)
    const base=stranded(w)
    w.load(base)
    assert.deepEqual(w.actor.p,below)
    assert.match(w.physics.support(below)!.id,/^surface\.hsreal-1113-west-footing\./)
    const from=buildingParents.at(-1)!
    for(const save of [base,{...base,version:'0'.repeat(64)},{...base,version:from,compatibility:from}]){
      const expected=save===base?'exact':save.version===from?'upgrade':'presentation'
      const input=structuredClone(save)
      assert.equal(w.resume(save),expected)
      assert.deepEqual(save,input)
      assert(plane(w.actor.p,below)<.001&&Math.abs(w.actor.p[1]-.675)<.001)
      assert.deepEqual(w.actor.p,w.state.lastSafe.p)
      assert.deepEqual(w.actor.p,w.actor.returnPoint?.p)
      assert.match(w.physics.support(w.actor.p)!.id,/^surface\.hsreal-1113-west-floor\./)
      assert(!w.physics.standBlocker(w.actor.p,['player']))
      w.advance(90)
      assert(w.actor.grounded&&Math.abs(w.actor.p[1]-.672)<.005)
      const stable=w.save()
      assert.equal(w.resume(stable),'exact')
      assert.deepEqual(w.actor.p,stable.state.actor.p)
    }
    assert.throws(()=>w.resume({...base,version:'unknown',compatibility:'unknown'}),/incompatible-save/)
  }finally{w.dispose()}
})

test('HS13 / preserve a crouched player on resume, including a prior campus release',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:yard})
    w.advance(45)
    const base=stranded(w,[-1081.965,-2.188,-388.939])
    base.state.actor.stance={low:true,phase:1}
    w.load(base)
    assert.deepEqual(w.actor.p,base.state.actor.p)
    const from=buildingParents.at(-1)!
    for(const save of [base,{...base,version:from,compatibility:from}]){
      assert.equal(w.resume(save),save===base?'exact':'upgrade')
      assert(plane(w.actor.p,base.state.actor.p)<.001&&Math.abs(w.actor.p[1]-.675)<.001)
      assert.deepEqual(w.actor.stance,base.state.actor.stance)
      w.advance(24)
      assert(w.actor.grounded&&w.actor.stance?.low&&Math.abs(w.actor.p[1]-.672)<.005)
      const stable=w.save()
      assert.equal(w.resume(stable),'exact')
      assert.deepEqual(w.actor.p,stable.state.actor.p)
      assert.deepEqual(w.actor.stance,base.state.actor.stance)
    }
  }finally{w.dispose()}
})

test('HS13 / old landing under the new room slab returns to the outdoor arrival only',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:yard})
    w.advance(45)
    const from=buildingParents.at(-1)!
    for(const y of [.612,-2.188]){
      const base=stranded(w,[-1097,y,-393])
      for(const save of [base,{...base,version:from,compatibility:from}]){
        assert.equal(w.resume(save),save===base?'exact':'upgrade')
        assert(dist(w.actor.p,w.position(yard))<.03)
        assert(!w.physics.standBlocker(w.actor.p,['player']))
      }
    }
    const legit=stranded(w,[-1091.7,-1.728,-384.61])
    assert.equal(w.resume(legit),'exact')
    assert.deepEqual(w.actor.p,legit.state.actor.p)
  }finally{w.dispose()}
})

test('HS13 / retreat from a new sill or pier only on the original west landing',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:yard})
    w.advance(45)
    const p=w.physics,skip=['player']
    for(const [x,z] of [[-1097,-391.95],[-1097,-391.8],[-1097.45,-391.65]]){
      const foot:Vec=[x,.612,z],base=stranded(w,foot)
      w.load(base)
      const original=p.support(foot,.05,.07,skip)!.id
      assert.match(original,/^surface\.hsreal-1113-west-floor\./)
      assert.match(p.standBlocker(foot,skip)!,/^surface\.huashan-13-(slab|wall)\./)
      for(const save of [base,{...base,...published}]){
        const before=structuredClone(save)
        assert.equal(w.resume(save),save===base?'exact':'upgrade')
        assert.deepEqual(save,before)
        const at=w.actor.p
        assert.equal(at[0],x)
        assert(at[2]>z&&at[2]-z<.35)
        assert.equal(p.support(at,.05,.07,skip)?.id,original)
        assert.equal(p.standBlocker(at,skip),null)
        assert.deepEqual(w.state.lastSafe.p,at)
        assert.deepEqual(w.actor.returnPoint?.p,at)
        w.advance(24)
        assert(w.actor.grounded&&dist(w.actor.p,at)<.01)
      }
    }
    // Adjacent clear paving, lower court, the room and its roof, and
    // two walkable floors sharing the same stair column must stay put.
    const clear:Vec[]=[[-1097,.612,-391.55],[-1091.7,-1.728,-384.61],
      [-1097,.942,-393],[-1097,14.032,-393],[-1078.9,.962,-393.22],[-1078.9,4.132,-393.22]]
    for(const at of clear){
      const base=stranded(w,at)
      for(const save of [base,{...base,...published}]){
        assert.equal(w.resume(save),save===base?'exact':'upgrade')
        assert.deepEqual(w.actor.p,at)
        assert.equal(p.standBlocker(at,skip),null)
        assert(p.support(at,.05,.07,skip))
      }
    }
  }finally{w.dispose()}
})

test('HS13 / an obstruction at the lip sends the buried save to the checked outdoor arrival',()=>{
  const w=new World(def,true)
  try{
    w.run({type:'travel',id:yard})
    w.advance(45)
    const blocked:Vec=[-1082.4,-2.188,-391.4]
    assert(w.physics.standBlocker([blocked[0],.675,blocked[2]],['player']))
    const saved=stranded(w,blocked)
    assert.equal(w.resume(saved),'exact')
    assert(dist(w.actor.p,w.position(yard))<.03)
    assert(!w.physics.standBlocker(w.actor.p,['player']))
    assert(w.physics.support(w.actor.p)?.id.startsWith('surface.hsreal-1113-west-floor.'))
    const airborne=stranded(w)
    airborne.state.actor.grounded=false
    assert.equal(w.resume(airborne),'exact')
    assert.deepEqual(w.actor.p,below)
  }finally{w.dispose()}
})

test('HS13 / legitimate bicycle stands and riders remain unchanged',()=>{
  const w=new World(def,true)
  try{
    const bike=w.defs.get('fleet.commuter.hs-067-01')!,stand=bike.ride!.access!.stand
    assert(w.run({type:'visit',p:stand,yaw:0}).some(e=>e.type==='actor.travelled'))
    w.advance(40)
    assert.match(w.physics.support(w.actor.p)!.id,/^surface\.hs17-floor\./)
    const valid=w.save()
    assert.equal(w.resume(valid),'exact')
    assert.deepEqual(w.actor.p,valid.state.actor.p)
    w.run({type:'ride',id:bike.id})
    for(let i=0;i<480&&w.actor.transition;i++)w.step()
    assert.equal(w.actor.riding,bike.id)
    const seated=w.save()
    assert.equal(w.resume(seated),'exact')
    assert.equal(w.actor.riding,bike.id)
    assert.deepEqual(w.actor.p,seated.state.actor.p)
  }finally{w.dispose()}
})

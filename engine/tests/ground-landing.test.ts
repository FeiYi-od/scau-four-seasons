// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test from 'node:test'
import {landingPlan,reviewLandings} from '../scripts/inspection/sitefit/groundLanding'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {surfaceFor} from '../src/content/surface'

const page='c78090533f3e60dc',lake='eae1f3c59df19bc3',world='1'.repeat(64)
function region(x:number,z:number,bed:number,sourcePage=page){
  return {kind:'lost-clearance',samples:1,span:[x,z,x,z],cells:[[x,z]],peak:{xz:[x,z],
    before:{state:'below-foot',point:[x,bed-1,z]},
    after:{state:'blocked',point:[x,bed,z],bed,source:{page:sourcePage,chunk:2,face:57},
      atBed:{id:'surface.ground.'+Math.floor(x/32)+'.'+Math.floor(z/32),y:bed,clear:false}}}}
}
function delta(...regions:ReturnType<typeof region>[]){
  return {schema:1,before:'0'.repeat(64),after:world,reports:['2'.repeat(64),'3'.repeat(64)],
    step:.5,box:[-1600,-1152,1600,832],counts:{'lost-clearance':regions.reduce((n,r)=>n+r.samples,0)},regions}
}

test('Landing review / accept only complete distinct cells from the exact after-world',()=>{
  const first=region(-240,-540,.38),other=region(-1197.5,-451.5,-1.4,lake)
  first.cells.push([-239.5,-540]);first.samples++;first.span[2]= -239.5
  const doc=delta(first,other),plan=landingPlan(doc,world,[page])
  assert.equal(plan.total,3)
  assert.equal(plan.rows.length,2)
  assert.equal(plan.rows[1].peak,undefined)
  assert.throws(()=>landingPlan(doc,doc.before),/after-world/)
  assert.throws(()=>landingPlan(doc,world,['a'.repeat(16)]),/No lost-clearance/)
  assert.throws(()=>landingPlan(delta(first,first),world),/Invalid delta cell/)
  assert.throws(()=>landingPlan({...doc,regions:[first]},world),/Missing lost-clearance/)
  assert.throws(()=>landingPlan(delta({...first,cells:first.cells.slice(0,1)}),world),/Incomplete/)
  assert.throws(()=>landingPlan(delta({...first,span:other.span}),world),/extent/)
  assert.throws(()=>landingPlan(delta(region(-240.25,-540,.38)),world),/Invalid delta cell/)
  assert.equal(landingPlan(delta(),world).total,0)
})

test('Landing review / physical slope contact is distinct from a lamp or an already clear point',async()=>{
  const game=compile(loadSources('campus'),'campus'),s=surfaceFor(game)!
  const sites=[[-240,-540],[-256,-534],[-1197.5,-451.5],[-262,-546]]
  const doc=delta(...sites.map(([x,z])=>region(x,z,s.height(x,z),x< -1000?lake:page)))
  const plan=landingPlan({...doc,after:game.version},game.version)
  const {checks,skin,minY}=await reviewLandings(game,plan)
  assert.equal(checks.length,4)
  for(const q of checks.slice(0,2)){
    assert.equal(q.state,'grounded')
    assert('sole' in q&&q.sole.normal&&q.sole.settledNormal)
    assert(q.clear&&q.sole.clear&&q.rest>=4&&!q.events.length)
    assert(q.drift<skin&&q.lift>.009&&q.sole.normal[1]>=minY&&q.sole.settledNormal[1]>=minY)
    assert(Math.abs(q.sole.exact[1]-q.foot[1])<skin)
  }
  assert.equal(checks[2].state,'launch-blocked')
  assert('startBlocker' in checks[2]&&checks[2].startBlocker.startsWith('surface.wall'))
  assert.equal(checks[3].state,'not-reproduced')
})

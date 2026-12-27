// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import {accessPlan} from '../scripts/inspection/sitefit/accessPlan'
import {accessProfile} from '../scripts/inspection/sitefit/accessProfile'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'

const input=JSON.parse(readFileSync('scripts/inspection/sitefit/accessProfile.example.json','utf8'))
const route={id:'threshold',intent:'entrance'}
const plan=(points:number[][],frame:unknown='world')=>({schema:1,frame,routes:[{...route,points}]})
const local={kind:'local-blender',anchors:[
  {local:[10,20,3],world:[417,.9,480]},
  {local:[12,20,3],world:[417,.9,482]},
  {local:[10,21,4],world:[418,1.9,480]}
]}

test('world, campus Blender and signed local frames agree at the surveyed entrance',()=>{
  for(const p of [plan([[417,.9,480]]),plan([[417,-480,7.03]],'campus-blender'),plan([[10,20,3]],local)]){
    const q=accessPlan(p).routes[0].stations[0]
    assert.deepEqual(q.xz,[417,480])
    assert(Math.abs(q.expectedY!-.9)<1e-6)
  }
  const line=accessPlan(plan([[10,20],[10.3,20],[10.3,20.4]],local)).routes[0].stations
  assert.equal(line.length,5)
  assert(line.every(q=>q.expectedY===undefined))
  assert(Math.abs(line[4].distance-.7)<1e-6)
  assert.deepEqual(line.map(q=>q.vertex),[0,undefined,1,undefined,2])
  assert.deepEqual(line[4].xz,[417.4,480.3])
})

test('no automatic scaling, elevation guessing, coincident anchors or implicit frames',()=>{
  const [a,b]=local.anchors
  for(const anchors of [[a],[a,a],[a,{...b,world:[417,.9,484]}],[a,{...b,world:[417,1.5,482]}]])
    assert.throws(()=>accessPlan(plan([[10,20,3]],{...local,anchors})))
  assert.throws(()=>accessPlan({...plan([[1,2]]),frame:undefined}))
  assert.throws(()=>accessPlan(plan([[1,2],[2,3,4]])),/Mixed/)
  assert.throws(()=>accessPlan(plan([[1,2,3],[1,7,3]])),/Vertical/)
  assert.throws(()=>accessPlan(plan([[0,0],[500,0]])),/1024/)
  assert.throws(()=>accessPlan({...input,routes:[input.routes[0],input.routes[0]]}),/Duplicate/)
})

const sources=loadSources('campus'),campus=compile(sources,'campus')
test('actual Zijing deck and ground at a page seam, East Court and fitted archives roof',async()=>{
  const report=await accessProfile(campus,input)
  assert.equal(report.summary.state,'measured')
  assert.equal(report.summary.stations,12)
  const [span,below,court,archives]=report.routes
  assert(span.physicalWalk&&span.walk?.stage==='complete')
  assert.equal(span.walk.air,0)
  assert.equal(span.walk.missed.length,0)
  assert.equal(span.rows[2].main?.y,9.26)
  assert.equal(span.rows[2].sides.length,2)
  assert(span.spans.every(q=>!q.review.length))
  const ground=below.rows[0]
  assert(!below.physicalWalk&&ground.foot?.sameLayer)
  assert.deepEqual(ground.levels.map(q=>q.y),[.9,9.26])
  assert.equal(ground.foot.y,.9)
  assert.equal(ground.sides.length,4)
  assert(Math.abs(ground.overhead!.clearance-8.36)<.01)
  const stair=court.rows[2]
  assert(stair.source&&'entrance' in stair.source&&stair.source.entrance?.host==='campus.plot.205381523')
  assert.equal(archives.rows[0].main?.y,16.73)
  assert(archives.rows[0].geometry.every(q=>q.y<16.73))

  // An actual new body underneath the bridge leaves the upper walk alone.
  // Only the lower station loses its headroom, even though its bed is intact.
  const previous=JSON.parse(JSON.stringify(report))
  const draft={file:'content/packs/profile.json',data:{schema:1,id:'survey.access',map:'campus',title:'入口净空核验',
    entities:[{id:'survey.slab',name:'低梁',p:[417,2.31,480],body:{mode:'fixed',shape:'box',size:[2,.2,2]}}]}}
  const candidate=compile([...sources,draft],'campus')
  const current=await accessProfile(candidate,input,previous)
  const low=current.routes[1].rows[0]
  assert.equal(low.foot?.blocked,'survey.slab')
  assert.equal(low.footDelta,0)
  assert(Math.abs(low.overhead!.clearance-1.31)<.01)
  assert.equal(current.summary.state,'conflict')
  assert.equal(current.routes[0].state,'measured')
  assert(current.comparison?.changes.some(q=>q.route===below.id&&q.reasons.includes('stack-change')))
  assert(current.comparison!.changes.filter(q=>q.route===span.id).every(q=>q.reasons.length===1&&q.reasons[0]==='stack-change'))
  await assert.rejects(accessProfile(campus,{...input,routes:input.routes.slice(1)},previous),/same access plan/)
  previous.routes[0].rows.pop()
  await assert.rejects(accessProfile(campus,input,previous),/incomplete/)

  // A proposed landing may have no corresponding footprint on the old map.
  const added={...input,routes:[{...route,points:[[417,480]],layer:'survey.slab'}]}
  const initial=await accessProfile(campus,added)
  const installed=await accessProfile(candidate,added,initial)
  assert(initial.routes[0].issues.includes('layer-missing'))
  assert.equal(installed.routes[0].rows[0].main?.id,'survey.slab')
  assert(installed.comparison?.changes[0].reasons.includes('edge-change'))
})

test('ambiguous levels, stale heights and a solid foundation cannot be accepted as open ground',async()=>{
  const report=await accessProfile(campus,{schema:1,frame:'world',routes:[
    {id:'no-y',intent:'floor',points:[[417,480]]},
    {id:'same-page',intent:'roof',layer:'surface.architecture-roof-205503562',points:[[-476.253,-160.665]]},
    {id:'roof',intent:'roof',points:[[-476.253,24.05,-160.665]],radius:0},
    {id:'retired',intent:'roof',points:[[-464.735,30.572,-95.577]],radius:0},
    {id:'buried',intent:'floor',points:[[806.1,-.91,550.07]],layer:'surface.ground',radius:0},
    {id:'edge',intent:'entrance',points:[[806.1,2.02,550.07]]},
    {id:'wall',intent:'floor',points:[[822.1,-1.09,550.2]],radius:0},
    {id:'r78',intent:'entrance',points:[[822.1,-.832,550.2]],radius:0},
    {id:'road',intent:'shoulder',points:[[417,.9,480]]},
    {id:'slope',intent:'lawn',points:[[802.3,.56,588]],radius:0}
  ]})
  const [unknown,tie,roof,stale,buried,edge,wall,entry,road,grass]=report.routes.map(r=>r.rows[0])
  assert(!unknown.main&&unknown.review.includes('needs-height-or-layer'))
  assert(!tie.main&&tie.review.includes('ambiguous-layer'))
  assert(roof.foot?.sameLayer&&roof.geometry.some(q=>q.roofCandidate))
  assert(stale.issues.includes('height-mismatch'))
  assert.equal(stale.main?.dy,-13.842)
  assert.equal(stale.expectedY,30.572)
  assert.equal(buried.terrain?.rawY,-.91)
  assert(!buried.main&&buried.issues.includes('layer-missing'))
  assert(!edge.foot?.blocked&&edge.review.includes('edge-gap'))
  assert(edge.sides.some(q=>q.dy!< -2.5))
  assert.equal(wall.foot?.blocked,'surface.wall-urban.25.17')
  assert(wall.review.includes('low-headroom'))
  assert(entry.foot&&!entry.foot.blocked&&entry.main?.id.startsWith('surface.ascent-r78-d3west.'))
  assert(road.review.includes('road-height-mismatch'))
  assert.equal(road.roadDelta,-8.358)
  assert(grass.foot?.sameLayer&&grass.review.length===0)
})

test('both East Court flights can carry the uphill edge of the sole while the north drop stays impassable',async()=>{
  const {routes:[stairs,drop]}=await accessProfile(campus,{schema:1,frame:'world',routes:[
    {id:'flights',intent:'stairs',step:.45,walk:true,points:[
      [797.924,2.02,561.22],[801.65,.59,561.22],[802.995,.59,561.22],[806.76,-.84,561.22]
    ]},
    {id:'ledge',intent:'entrance',layer:'surface.relief-steps-205381523',radius:0,points:[[806.1,550.07],[806.1,550.25]]}
  ]})
  assert.equal(stairs.state,'measured')
  assert.equal(stairs.walk?.stage,'complete')
  assert.equal(stairs.walk.air,0)
  assert(stairs.rows.some(r=>r.foot?.centerBlocker&&r.foot.sole?.id===r.foot.centerBlocker&&!r.foot.blocked))
  assert(drop.review.includes('exceeds-step')&&drop.review.includes('sweep-hit'))
  assert(drop.spans[0].dy!< -2.5)
})

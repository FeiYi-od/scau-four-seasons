// SPDX-License-Identifier: MIT
// The sole debug pose is the start of each pass. Movement uses normal look
// and walk commands. Compare the player's sole with independently decoded
// visible triangles, not with the same heights that moved the player.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {ready} from '../../../src/kernel/physics'
import {RADIUS} from '../../../src/kernel/protocol'
import {World} from '../../../src/kernel/world'
import {audit} from './audit'
import {trial} from './trial'
import {look,plane,clamp} from '../../../src/kernel/math'
import {Rays,provenance,type Observation} from '../../qa/support-pages'

const stage=process.argv[2]==='--stage'
const folder=resolve(process.argv[stage?4:2])
if(stage)process.chdir(resolve(process.argv[3]))
const file=(name:string)=>join(folder,name)
if(stage)mkdirSync(folder,{recursive:true})
const tracks=[
  ...[-2,0,2].map(offset=>({id:'852603769.0',segment:0,from:3.8,to:0,offset})),
  {id:'693294862.0',segment:0,from:17,to:38,offset:2},
  {id:'1052608578.0',segment:0,from:108,to:0,offset:-.6},
  {id:'1052608578.0',segment:1,from:0,to:7,offset:0},
  {id:'986109450.0',segment:3,from:3,to:26,offset:2.7},
  {id:'613986272.0',segment:7,from:1,to:14,offset:-2},
  {id:'852603772.0',segment:0,from:2,to:18,offset:1.8},
  {id:'857432458.0',segment:9,from:.5,to:0,offset:0},
  {id:'693376765.0',segment:14,from:.5,to:0,offset:-.6}
]
if(process.argv.includes('--gate'))for(const offset of [-2,0,2]){
  // The outer lane terminates at the rear of the parked campus coach.
  tracks.push({id:'914308010.0',segment:3,from:15,to:offset===2?47:62,offset})
}
if(process.argv.includes('--edges'))tracks.push(...[
 {id:'613986272.0',segment:8,from:8,to:16,offset:-1.80},
 {id:'613986272.0',segment:9,from:1,to:8.5,offset:-1.80},
 {id:'865860594.0',segment:1,from:7,to:13.5,offset:2.20},
 {id:'857432458.0',segment:3,from:1,to:8,offset:0},
 {id:'857432458.0',segment:4,from:1,to:12,offset:0},
 {id:'857432458.0',segment:5,from:.5,to:6.5,offset:0},
 {id:'857432458.0',segment:6,from:1,to:15,offset:0},
 {id:'986109450.0',segment:2,from:6,to:15,offset:2.15},
 {id:'856024874.0',segment:3,from:2,to:16,offset:-2.6}
])
const originalCount=tracks.length
if(process.argv.includes('--verges'))tracks.push(...[
 {id:'188246622.0',segment:6,from:65,to:73,offset:3.95},
 {id:'865860597.0',segment:0,from:4.9,to:10,offset:-3.6},
 {id:'865561499.0',segment:0,from:49,to:67,offset:2.95},
 {id:'693383724.0',segment:2,from:2,to:10,offset:-2.8},
 {id:'858352692.0',segment:21,from:4,to:12,offset:-3.95},
 {id:'858352692.0',segment:22,from:.3,to:8,offset:-4},
 {id:'854103390.0',segment:0,from:4,to:17,offset:-2.95},
 {id:'613986241.0',segment:0,from:.85,to:7,offset:.5},
 {id:'693376765.0',segment:7,from:4,to:9,offset:.95},
 {id:'693376765.0',segment:16,from:7,to:13.9,offset:-.25},
])
const firstShoulder=tracks.length*2
if(process.argv.includes('--treads'))for(const offset of [-1.75,-1.65,-1.5,-1.35,-1.15,-.9])
  tracks.push({id:'1062376769.0',segment:1,from:27,to:36,offset})
function traverse(def:WorldDef){
  const surface=surfaceFor(def)!
  const w=new World(def,true),passes=[],continued=[]
  try{
    for(const {id,segment,from,to,offset} of tracks)for(const direction of [1,-1]){
      const way=surface.roads!.meta.roads.find(r=>r[0]===id)!
      const [[a,b],[c,d]]=way[4].slice(segment),dx=c-a,dz=d-b,n=Math.hypot(dx,dz)
      function pose(distance:number):Vec{
        const x=a+(dx*distance-dz*offset)/n,z=b+(dz*distance+dx*offset)/n
        const edges=surface.levels(x,z).filter(q=>q.id.startsWith('surface.roadbed-edge.'))
        return [x,Math.max(surface.height(x,z),...edges.map(q=>q.y))+.16,z]
      }
      const [start,target]=direction===1?[pose(from),pose(to||n)]:[pose(to||n),pose(from)]
      w.run({type:'debug.pose',p:start,yaw:look(start,target)},'debug')
      w.advance(32)
      const taps:Observation[]=[]
      for(let i=0;i<Math.ceil(((to||n)-from)*5)+30&&plane(w.actor.p,target)>.18;i++){
        const distance=plane(w.actor.p,target)
        w.run({type:'look',yaw:look(w.actor.p,target),pitch:-.09})
        w.run({type:'move',forward:clamp(distance,.22,1),right:0})
        w.advance(5)
        const support=w.physics.support(w.actor.p,.35,.6)
        taps.push({p:[...w.actor.p],tick:(i+1)*5,part:'feet',air:!w.actor.grounded,
          support:support?.id,y:support?.y,faces:[]})
      }
      passes.push({id,segment,offset,direction,start,target,taps,end:[...w.actor.p] as Vec})
      if(id==='914308010.0'&&offset===2&&direction===1){
        const origin=pose(to),destination=pose(to+9)
        origin[1]+=.7;destination[1]+=.7
        const hit=w.physics.cast(origin,destination,.18,['player'])
        continued.push({id,offset,origin,destination,hit})
      }
      w.run({type:'move',forward:0,right:0});w.advance(20)
    }
  }finally{w.dispose()}
  new Rays(def,passes.flatMap(p=>p.taps),false).read()
  const traces=passes.map(({taps,...meta})=>{
    let peak=0
    const samples=taps.map(({p,tick,air,support,y,faces},i)=>{
      const visible=faces.filter(f=>f.kind===5&&[0x747775,0x797b77,0x777773].includes(f.rgb)||f.kind===0&&[0xb5ad99,0xaa947a].includes(f.rgb)).at(-1)
      if(i)peak=Math.max(peak,Math.abs(p[1]-taps[i-1].p[1]))
      // The bottom of a capsule tangent to a slope lies above the plane
      // at its centre. Keep the unadjusted value AND test the actual
      // contact and tangent prediction separately on the new side slopes.
      const tangent=visible?visible.y+RADIUS*(1/visible.up-1):NaN
      return {p,tick,air,support,y,visible:visible?.y,gap:visible?Math.abs(p[1]-visible.y):NaN,
        contactGap:visible&&y!==undefined?Math.abs(y-visible.y):NaN,tangentGap:Math.abs(p[1]-tangent),
        address:visible&&provenance(def.atlas!.pages[visible.page],visible)}
    })
    const gaps=samples.map(s=>s.gap).filter(Number.isFinite).sort((a,b)=>a-b)
    const summary={id:meta.id,
      contactMean:samples.reduce((a,b)=>a+b.contactGap,0)/samples.length,
      tangentMean:samples.reduce((a,b)=>a+b.tangentGap,0)/samples.length,offset:meta.offset,direction:meta.direction,samples:samples.length,
      offRoad:samples.length-gaps.length,air:samples.filter(s=>s.air).length,missing:samples.filter(s=>!s.support).length,
      residual:plane(meta.end,meta.target),peak,mean:gaps.reduce((a,b)=>a+b,0)/gaps.length,
      p95:gaps[Math.floor(.95*gaps.length)],max:gaps.at(-1)!}
    return {...meta,summary,samples}
  })
  return {version:def.version,runs:traces,continued}
}
const base=stage?compile(loadSources('campus'),'campus'):trial(folder)
const fixed=stage?base:trial(folder,true)
assert.ok(surfaceFor(fixed)!.layers?.roadbed)
await ready()
const check=audit(fixed)
writeFileSync(file('audit.json'),JSON.stringify(check)+'\n')
console.log(JSON.stringify(check).slice(0,460))
const before=stage?undefined:traverse(base),after=traverse(fixed)
writeFileSync(file('walk.json'),JSON.stringify({before,after})+'\n')
for(const c of [before,after])if(c)console.table(c.runs.map(({summary:q})=>[Number(q.id),q.offset,q.direction,q.samples,q.air,q.missing,
  q.residual,q.peak,q.mean,q.p95,q.max].map(n=>Number.isFinite(n)?+n.toFixed(4):null)))
if(before&&originalCount)for(const {summary:q} of before.runs.slice(0,6))assert.ok(q.max>1.3)
for(const [i,{summary:q}] of after.runs.entries()){
  assert.ok(q.offRoad===0&&q.air===0&&q.missing===0&&q.residual<.18)
  assert.ok(q.max<.11)
  if(i>=firstShoulder){
    assert.ok(q.max<.025)
    if(before)assert.ok(before.runs[i].summary.max>.25)
  }
  if(i<originalCount*2)assert.ok(q.mean<.028)
  else assert.ok(q.contactMean<.028&&q.tangentMean<.028)
}
assert.deepEqual(check.protectedHits,[])
assert.deepEqual(check.masking,[])
if(process.argv.includes('--edges')){
  assert.ok(check.edge&&check.edge.faces>0)
  assert.equal(check.edge.rendered,check.edge.faces)
  assert.equal(check.edge.covered,0)
}

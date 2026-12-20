// SPDX-License-Identifier: MIT
// Independently test both sides of the facade, the retained basement, the
// carrying surface of all ten bays, and movement between dining and arcade.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {arcadeAt,pageSample} from '../../../src/adapters/mapGroundSite'
import {look,plane,clamp} from '../../../src/kernel/math'
import {Rays,provenance,type Observation} from '../../qa/support-pages'
import {trial} from './trial'
import {arcadeFrame} from './arcade'

const [folder,raw,stage]=process.argv.slice(2).map(t=>resolve(t))
mkdirSync(folder,{recursive:true})
if(stage)process.chdir(stage)
const def=stage?compile(loadSources('campus'),'campus'):trial(folder,true)
const s=surfaceFor(def)!,f=arcadeFrame(raw)
assert.ok(s.layers?.roadbed?.spec.arcade)
const width=(73-3.513-12.55)/10
await ready()
const w=new World(def,true)
type Trace={kind:string;direction:number;start:Vec;target:Vec;taps:Observation[];residual:number}
const passes:Trace[]=[],checks=[]
function move(kind:string,a:Vec,b:Vec){
  for(const direction of [1,-1]){
    const [start,target]=direction===1?[a,b]:[b,a]
    w.run({type:'debug.pose',p:start,yaw:look(start,target)},'debug');w.advance(36)
    const taps:Observation[]=[]
    for(let i=0;i<plane(start,target)*5+40&&plane(w.actor.p,target)>.18;i++){
      w.run({type:'look',yaw:look(w.actor.p,target),pitch:-.09})
      w.run({type:'move',forward:clamp(plane(w.actor.p,target),.22,1),right:0})
      w.advance(5)
      const q=w.physics.support(w.actor.p,.35,.65)
      taps.push({p:[...w.actor.p],tick:(i+1)*5,part:'feet',air:!w.actor.grounded,support:q?.id,y:q?.y,faces:[]})
    }
    passes.push({kind,direction,start,target,taps,residual:plane(w.actor.p,target)})
    w.run({type:'move',forward:0,right:0});w.advance(20)
  }
}
try{
  for(const d of [1.1,1.68,2.28,-1.15]){
    const pose=(x:number)=>{
      const p=f.world(x,d,.04)
      if(d<0)p[1]=Math.max(...s.levels(p[0],p[2]).filter(q=>Math.abs(q.y-p[1])<2).map(q=>q.y),s.height(p[0],p[2]))
      p[1]+=.15
      return p
    }
    move(d<0?'street':'arcade',pose(1),pose(width*10-1))
  }
  for(let i=0;i<10;i++){
    const t=(i+.5)*width,p=f.world(t,1.68,.15)
    move('dining',f.world(t,1.68,.20),f.world(t,4.5,.20))
    w.run({type:'debug.pose',p,yaw:0},'debug');w.advance(32)
    const cast=(t:number,h:number)=>w.physics.cast(f.world(t,-1,h),f.world(t,1,h),.02,['player'])
    const levels=s.levels(p[0],p[2])
    const slab=w.physics.support(w.actor.p,.4,.45)
    const source=slab&&arcadeAt(s,slab.id,[p[0],slab.y,p[2]])
    checks.push({bay:i+1,p,levels,slab,source,landed:[...w.actor.p],hits:[
      cast(t+width*.064,2),cast(t+width*.5-.33,.88),cast(t,.82)
    ]})
  }
}finally{w.dispose()}

new Rays(def,passes.flatMap(p=>p.taps),false).read()
const traces=passes.map(({taps,...p})=>{
  const samples=taps.map(({faces,...q})=>{
    const floor=q.support?.startsWith('surface.roadbed-arcade.')
    const visible=faces.find(h=>Math.abs(h.y-q.p[1])<.1&&
      (floor?h.rgb===0xc2b7ac:p.kind==='street'?h.kind===5||h.rgb===0xb5ad99:h.rgb===0xcebfa4))
    return {...q,visible:visible?.y,gap:visible?Math.abs(visible.y-q.p[1]):null,
      source:visible&&provenance(def.atlas!.pages[visible.page],visible)}
  })
  return {...p,samples}
})
const all=traces.flatMap(q=>q.samples)
const summary={passes:passes.length,distance:passes.reduce((n,q)=>n+plane(q.start,q.target),0),
  checks:checks.length,samples:all.length,air:all.filter(q=>q.air).length,
  unsupported:all.filter(q=>!q.support).length,unmatched:all.filter(q=>q.gap===null).length,
  peak:Math.max(...all.map(q=>q.gap??0)),maximumResidual:Math.max(...traces.map(q=>q.residual))}
writeFileSync(join(folder,'arcade.json'),JSON.stringify({version:def.version,summary,traces,checks})+'\n')
console.log(summary)
for(const q of checks){
  assert.equal(q.source?.host,'317102401')
  assert.equal(q.source?.bay,q.bay)
  assert.ok(q.slab&&pageSample(s,q.slab.id))
  assert.ok(q.levels.some(l=>l.id.startsWith('surface.floor.')&&Math.abs(l.y+2.57)<.01))
  for(const h of q.hits)assert.ok(h?.id.startsWith('surface.roadbed-facade.')&&h.distance>.9&&h.distance<1.22)
}
assert.equal(summary.air+summary.unsupported+summary.unmatched,0)
assert.ok(summary.maximumResidual<.18&&summary.peak<.04)
for(const q of traces){
  const arcade=q.samples.filter(t=>t.support?.startsWith('surface.roadbed-arcade.')).length
  if(q.kind==='street')assert.equal(arcade,0)
  if(q.kind==='arcade')assert.equal(arcade,q.samples.length)
  if(q.kind==='dining')assert.ok(arcade&&q.samples.some(t=>t.support?.startsWith('surface.floor.')))
}

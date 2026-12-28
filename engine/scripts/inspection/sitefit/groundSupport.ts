// SPDX-License-Identifier: MIT
// From engine/: node --import tsx scripts/inspection/sitefit/groundSupport.ts sites.json NEW.json
// Ground offsets are relative to the survey. Cast from BOTH the drawn
// point and the bed. A supported bridge, bank or step may replace the bed.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {z} from 'zod'
import {flightInputs} from '../../../src/adapters/artSources'
import {SpatialPages,type Block} from '../../../src/adapters/mapGeometryPages'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {captureMetadata} from './flightSource'

const [input,output,mode]=process.argv.slice(2)
assert(output&&(!mode||mode==='--recheck'),'Expected ground_offsets.py sites.json NEW.json')
// ground_delta replays the other version's exact rays, including samples
// under the shortlist threshold. Never export them as an entire survey.
const replay=mode==='--recheck'
const raw=readFileSync(input),doc=JSON.parse(raw.toString('utf8'))
const n=z.number(),id=z.int().nonnegative(),rect=z.tuple([n,n,n,n])
const source=z.object({page:z.string().regex(/^[0-9a-f]{16}$/),chunk:id,band:id.max(1),fragment:id,face:id,
  ink:z.string().regex(/^[0-9a-f]{8}$/),material:z.enum(['soil','road','walk','pad','brick','quartz','finish','slate'])})
const probe=z.object({point:z.tuple([n,n,n]),bed:n,source})
const site=z.object({samples:id.positive(),median:n,span:rect,probes:z.array(probe).min(1)})
const rows=z.array(site).parse(doc.sites),box=rect.parse(doc.box),minimum=n.positive().parse(doc.minimum)
assert(doc.schema===1&&typeof doc.dense==='boolean'&&rows.length===doc.summary.sites&&[.25,.5,1].includes(doc.step),'Invalid offset report')
assert(replay===(doc.recheck===true))
const minSamples=id.positive().parse(doc.minSamples)
const game=compile(loadSources('campus'),'campus'),atlas=game.atlas!,s=surfaceFor(game)!
const {x:left,z:top,width,height}=s.shape
const expect=captureMetadata(game,[left,top,left+width,top+height],doc.capture.step,flightInputs(game),true)
assert.deepEqual(doc.capture,JSON.parse(JSON.stringify(expect)),'Rebuild from the active world and projection')
assert(left<=box[0]&&box[0]<box[2]&&box[2]<=left+width&&top<=box[1]&&box[1]<box[3]&&box[3]<=top+height)
const seen=new Set<string>()
const requests=rows.flatMap(({span,median,probes,samples},site)=>{
  assert(doc.dense?probes.length===samples:probes.length<=3)
  assert(samples>=probes.length&&samples>=minSamples&&(replay?samples===1:Math.abs(median)>=minimum-1e-6))
  return probes.map(({point,bed,source},probe)=>{
    const [x,y,z]=point
    assert(x>=box[0]&&z>=box[1]&&x<box[2]&&z<box[3]&&x>=span[0]&&z>=span[1]&&x<=span[2]&&z<=span[3]&&
      x%doc.step===0&&z%doc.step===0&&!seen.has(x+','+z),'Invalid sample '+site)
    seen.add(x+','+z)
    assert(Math.abs(s.height(x,z)-bed)<1e-5&&(replay?Math.abs(y-bed-median)<1e-6:
      (y-bed)*median>0&&Math.abs(y-bed)>=minimum-1e-6),'Stale grade '+site)
    return {site,probe,point,bed,source,cell:s.cell(x,z)}
  })
})
assert.equal(requests.length,doc.summary.probes)
assert.equal(rows.reduce((n,row)=>n+row.samples,0)+(doc.summary.isolatedSamples??0),doc.summary.exposed??0)
const pages=new SpatialPages(atlas,'.')
let page='',blocks:Block[]=[]
for(const {source:q,point} of requests.sort((a,b)=>a.source.page.localeCompare(b.source.page))){
  if(page!==q.page){
    page=q.page
    blocks=pages.blocks(pages.locate({page,chunk:q.chunk,sourceFace:q.face}))
  }
  const b=blocks[q.chunk]
  assert(b&&b.ref.level===q.band&&b.fragment===q.fragment&&b.part[5]===0&&q.face<b.part[0]&&
    point.every((v,d)=>Math.abs(v-b.part[d+1])<=32768*b.part[4]+.001),'Stale WSP source '+page)
}

await ready()
const world=new World(game,true),p=world.physics
const counts:Record<string,number>={},round=(v:number)=>+v.toFixed(6)
function support(point:Vec){
  const h=p.support(point,.38,.43,['player'])
  if(!h)return null
  const foot:Vec=[point[0],h.y+.009,point[2]]
  const clear=p.canStand(foot)
  return {id:h.id,y:round(h.y),clear,blocker:clear?undefined:p.outside(foot)??p.standBlocker(foot,['player']),
    water:p.waterAt(foot)?.id}
}
let cell:number|undefined
try{
  const checks=requests.sort((a,b)=>a.cell-b.cell).map(({site,probe,point,bed,source,cell:k})=>{
    const [x,y,z]=point
    if(cell!==k){p.refresh(point);cell=k}
    p.ensure(point)
    const atBed=support([x,bed,z]),atView=support(point)
    const {wet,bridge,deck,levels}=s.describe(point)
    const ids=[...levels,atView,atBed].map(h=>h?.id??'').join(' ')
    const other=levels.filter(h=>!h.id.startsWith('surface.ground.'))
    // A nearby second contact, even a blocked one, warrants separate review.
    // Never count a submerged or hidden floor as a visible walking problem.
    const delta=atBed?round(y-atBed.y):null
    const different=atView&&(!atBed||atView.id!==atBed.id||Math.abs(atView.y-atBed.y)>.01)
    const state=bridge||deck!==undefined||/deck|viaduct/.test(ids)?'deck':
      wet||atView?.water||atBed?.water||/quay|shore/.test(ids)?'water-or-bank':
      /roof|floor|footing/.test(ids)?'building':
      source.material==='quartz'||/stair|steps|entry|ascent/.test(ids)?'stairs-or-trim':
      other.length||different||atBed&&!atBed.id.startsWith('surface.ground.')?'other-support':
      !atBed||delta===null?'no-contact':!atBed.clear?'blocked':
      Math.abs(delta)<minimum?'aligned':
      delta>1.6?'check-upper-storey':delta>0?'above-foot':'below-foot'
    counts[state]=(counts[state]??0)+1
    return {site,probe,state,point,bed,source,atBed,atView,visibleMinusBedContact:delta,
      visibleMinusViewContact:atView?round(y-atView.y):null,
      bridge,deck,otherLevels:other.length?other:undefined}
  }).sort((a,b)=>a.site-b.site||a.probe-b.probe)
  // Rank repeated standable offsets only. In sparse mode three rays cannot
  // establish the area of a whole cluster. Retain isolated checks separately.
  const hits=rows.map(()=>[] as number[])
  checks.forEach((q,k)=>{if(q.state==='above-foot'||q.state==='below-foot')hits[q.site].push(k)})
  const gap=(k:number)=>checks[k].visibleMinusBedContact!
  const priorities=hits.flatMap((indices,site)=>{
    if(indices.length<2)return []
    const peak=indices.reduce((a,b)=>Math.abs(gap(a))>=Math.abs(gap(b))?a:b)
    const mean=round(indices.reduce((sum,k)=>sum+gap(k),0)/indices.length)
    const score=round(Math.abs(mean)*Math.sqrt(indices.length))
    const {source,point,state}=checks[peak]
    return [{site,checked:rows[site].probes.length,standable:indices.length,mean,peak,score,
      point,state,source,peakDelta:gap(peak)}]
  }).sort((a,b)=>b.score-a.score||a.site-b.site)
  const report={schema:1,recheck:replay||undefined,world:game.version,reportSHA256:createHash('sha256').update(raw).digest('hex'),
    box,minimum,step:doc.step,dense:doc.dense,counts,priorities,checks,
    note:'Zero-based site, probe and peak check index. Signed metres. Priority = abs(mean) × sqrt(clear offset count). Static point clearance only, not a route or a verified defect.'}
  writeFileSync(output,JSON.stringify(report)+'\n',{flag:'wx'})
  console.log(checks.length,counts)
  for(const {site,standable,checked,mean,source:q,point,peakDelta} of priorities.slice(0,8)){
    console.log(site,q.material,standable+'/'+checked,'mean',mean,'peak',peakDelta,point,[q.page,q.chunk,q.face].join('/'))
  }
}finally{world.dispose()}

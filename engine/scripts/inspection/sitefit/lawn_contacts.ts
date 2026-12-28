// SPDX-License-Identifier: MIT
// node --import tsx scripts/inspection/sitefit/lawn_contacts.ts OVERLAP.json OUT.json [SAMPLES.json]
// A negative canStand is a review flag (e.g. a steep incline), never authority
// to change collision. Streamed direct casts see newly loaded contact pages.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {roadSupport} from './roadSupport'

type Sample={point:Vec;gap:number;area:number}
const [input,output,plan,...extra]=process.argv.slice(2)
assert(input&&output&&!extra.length,'Expected OVERLAP.json OUT.json [SAMPLES.json]')
const hash=(b:Buffer)=>createHash('sha256').update(b).digest('hex')
const file=readFileSync(input),source=hash(file),report=JSON.parse(file.toString()).visibleLawn.after
const game=compile(loadSources('campus'),'campus'),s=surfaceFor(game)!,atlas=game.atlas!
assert.equal(report.world,game.version)
assert.equal(report.source,atlas.source)
assert.equal(report.geometry,atlas.geometry.sha256)
assert.equal(report.navigation,atlas.navigation?.sha256)
assert.equal(report.contact,atlas.contact.sha256)
assert.deepEqual(report.layers,atlas.layers)
const bytes=plan?readFileSync(plan):undefined
const batch=bytes?JSON.parse(bytes.toString()):null
if(bytes)assert.equal(batch?.source,source)
const samples:Sample[]=batch?batch.samples:report.sites
assert(Array.isArray(samples)&&samples.every(q=>q.point.length===3&&q.point.every(Number.isFinite)
  &&Number.isFinite(q.gap)&&q.gap>=0&&Number.isFinite(q.area)&&q.area>=0))
await ready()
const w=new World(game,true),p=w.physics

function contact(x:number,y:number,z:number){
  const h=p.support([x,y,z],.38,.43,['player'])
  if(!h)return null
  const foot:Vec=[x,h.y+.009,z],clear=p.canStand(foot)
  return {id:h.id,y:h.y,clear,...(clear?{}:{blocker:p.outside(foot)??p.standBlocker(foot,['player'])}),water:p.waterAt(foot)?.id}
}
function probe(id:number,site:Sample){
  const point=site.point,[x,y,z]=point
  p.ensure(point)
  const bed=s.height(x,z),describe=s.describe(point),road=roadSupport(s,x,z)
  const hits=[bed,y,y+site.gap].map(yy=>contact(x,yy,z))
  const ground=(id?:string)=>id?.startsWith('surface.ground.')
  const levels=describe.levels.filter(l=>!ground(l.id))
  const reason=!describe.bounds?'outside':describe.wet||road.water||hits.some(h=>h?.water)?'water':
    describe.bridge||describe.deck!==undefined?'deck':levels.length?'multi':
    hits.some(q=>!q)?'no-hit':hits.some(q=>!ground(q?.id)||Math.abs(q!.y-bed)>.006)?'other-contact':
    hits.some(q=>!q!.clear)?'blocked':!ground(road.id)||Math.abs(road.y-hits[0]!.y)>.01?'road-support':'ground'
  return {id,point,bed,road,levels,walkCost:describe.walkCost,roadCost:describe.roadCost,
    nearEdge:describe.nearEdge,pedestrian:describe.pedestrian,hits,reason}
}
const stats:Record<string,[number,number]>={},rows:ReturnType<typeof probe>[]=[]
let cell:number|undefined
try{
  const order=samples.map(({point},i)=>[i,s.cell(point[0],point[2])]).sort((a,b)=>a[1]-b[1])
  for(const [i,k] of order){
    if(k!==cell){p.refresh(samples[i].point);cell=k}
    const row=rows[i]=probe(i+1,samples[i])
    const count=stats[row.reason]??=[0,0]
    count[0]++
    count[1]+=samples[i].area
  }
}finally{w.dispose()}
assert.equal(rows.filter(Boolean).length,samples.length)
writeFileSync(output,JSON.stringify({world:report.world,source,plan:bytes&&hash(bytes),rows,stats}),{flag:'wx'})
console.log(stats)

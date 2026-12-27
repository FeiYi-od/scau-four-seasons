// SPDX-License-Identifier: MIT
// From engine/: node --import tsx scripts/inspection/sitefit/detours.ts NEW.json [--replay] [way.id ...]
// Registered axes only. --replay walks the indicated pins both ways. No car
// is driven, and no result here establishes a right of way or a visual defect.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {RoadPlanner} from '../../../src/systems/roadPlanner'
import {traverse} from '../entries/replay'
import {roadWindows,rounded} from './roadWindows'

const [out,...args]=process.argv.slice(2),replay=args.includes('--replay')
const ids=new Set(args.filter(id=>id!=='--replay'))
assert(out&&!out.startsWith('-')&&![...ids].some(id=>id.startsWith('-')),
  'Expected NEW.json [--replay] [way.id ...]')
const game=compile(loadSources('campus'),'campus'),s=surfaceFor(game)!,atlas=game.atlas!
assert(atlas.navigation,'Campus has no navigation input')
const planner=new RoadPlanner(s,game.entities),ways=planner.roads.meta.roads
for(const id of ids)assert(ways.some(w=>w[0]===id),'Unknown road '+id)
if(replay)await ready()
type Run=ReturnType<typeof roadWindows>
function play(run:Run,q:Run['windows'][number]){
  const [a,b]=q.walk.pins
  if(!a||!b||q.walk.kind==='no-pair')return
  const [i,j]=q.m,n=Math.ceil((j-i)/4)
  const via=Array.from({length:n-1},(_,k):Vec=>{
    const [x,z]=run.at(i+(j-i)*(k+1)/n)
    return [x,0,z] // only XZ is used for steering
  })
  // The same pins, one spawn, no intermediate travel. Isolate runs so a
  // targeted replay does not inherit dynamic objects from a different way.
  const world=new World(game,true)
  try{
    const {stage,error,blockedBy,air,rise,ticks,supports}=traverse(world,a,b,false,via)
    const stairs=supports.some(id=>id.includes('steps')&&
      !(run.source.bridge&&id.startsWith('surface.relief-steps-'+run.source.id.split('.')[0]+'.')))
    return {stage,error,blockedBy,air,rise:rounded(rise),ticks,supports,stairs}
  }finally{world.dispose()}
}
const roads=[],counts:Record<string,number>={}
const review:{id:string;index:number;extra:number;walkEvidence:string}[]=[]
const count=(k:string)=>counts[k]=(counts[k]??0)+1
for(const [row,[id]] of ways.entries()){
  if(ids.size&&!ids.has(id))continue
  const run=roadWindows(planner,row),{source,windows}=run
  if(source.skip)count('skip.'+source.skip)
  const checks=windows.map((q,index)=>{
    count('walk.'+q.walk.kind)
    count('car.'+(q.car?.kind??'not-applicable'))
    if(!q.review)return q
    const walk=replay?play(run,q):undefined
    const observed=walk?.stage==='complete'&&!walk.blockedBy.length&&!walk.air&&!walk.stairs&&
      q.walk.kind==='detour'&&!q.flags.includes('other-deck')&&!q.flags.includes('endpoint-level')
    const extra=Math.max(0,...[q.walk,q.car].map(r=>Math.min(r?.forward??0,r?.reverse??0)-(r?.baseline??0)))
    review.push({id,index,extra:rounded(extra),walkEvidence:observed?'round-trip':walk?'review':'unverified'})
    return {...q,replay:walk}
  })
  roads.push({...source,checks})
}
review.sort((a,b)=>b.extra-a.extra)
const report={schema:1,world:game.version,source:atlas.source,navigation:atlas.navigation.sha256,
  geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,layers:atlas.layers,
  settings:{replay,minimum:12,window:48,overlap:24,ratio:2,extra:24},
  counts,review,roads,note:'Review candidates only. Distances in metres. Static RoadPlanner both ways. Optional actor replay on foot only.'}
writeFileSync(out,JSON.stringify(report)+'\n',{flag:'wx'})
console.log(roads.length,'roads,',review.length,'windows to review',counts)

// SPDX-License-Identifier: MIT
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {registerSurface} from '../../../src/content/surface'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {buildTerraces,centre,terraceVariant} from './build'

type Trial=ReturnType<typeof buildTerraces>
export function inspectSupports(trial:Trial,variant:ReturnType<typeof terraceVariant>){
  const misses=[]
  let checked=0,worst=0
  for(const t of trial.items){
    const [x,y,z]=centre(t.triangle),levels=variant.surface.levels(x,z)
    const match=levels.find(l=>t.support?l.id===t.support:l.id.startsWith('surface.'+t.kind+'.'))
    checked++
    if(!match||Math.abs(match.y-y)>.012)
      misses.push({page:t.page,chunk:t.chunk,sourceFace:t.sourceFace,x,y,z,levels})
    else worst=Math.max(worst,Math.abs(match.y-y))
  }
  return {checked,worst,misses}
}

function exercise(def:WorldDef,trial:Trial,variant:ReturnType<typeof terraceVariant>){
  const map={...def,atlas:variant.meta}
  registerSurface(map,variant.surface)
  const w=new World(map,true),a=w.actor
  function drop(p:Vec,yaw:number){
    const [x,y,z]=p,start:Vec=[x,y+1.2,z]
    w.physics.ensure(start)
    const intended=w.physics.support(p,.12,.12)?.id,blocker=w.physics.standBlocker(p,['player'])
    w.run({type:'debug.pose',p:start,yaw,pitch:-.16},'debug')
    w.advance(225)
    const foot=a.p.slice(),support=w.physics.support(a.p)?.id
    return {p,foot,support,intended,blocker,grounded:a.grounded,stood:a.grounded&&Math.abs(foot[1]-y)<.075}
  }
  try{
    const paths=trial.proof.probes.map(({site,p,yaw})=>{
      const landing=drop(p,yaw)
      w.run({type:'move',forward:1,right:0});w.advance(42)
      w.run({type:'move',forward:0,right:0});w.advance(15)
      const distance=Math.hypot(landing.foot[0]-a.p[0],landing.foot[2]-a.p[2])
      const walked=landing.stood&&distance>1.05&&a.grounded&&Math.abs(a.p[1]-p[1])<.075
      return {site,...landing,end:a.p.slice(),distance,walked}
    })
    // Keep centre tests separate. A narrow triangle beside a higher step
    // can support a ray while the capsule comes to rest on its neighbour.
    const ring=trial.items.filter(t=>t.kind==='terraces-1492101746').map(t=>({
      page:t.page,chunk:t.chunk,sourceFace:t.sourceFace,...drop(centre(t.triangle),0)
    }))
    return {paths,ring}
  }finally{w.dispose()}
}

export async function verifyTerraces(stationsOnly=false){
  const base=compile(loadSources('campus'),'campus'),trial=buildTerraces('.',stationsOnly)
  const installed=base.atlas?.layers?.find(r=>r.path===trial.proof.ref.path)
  if(installed&&!stationsOnly&&installed.sha256!==trial.proof.ref.sha256)throw Error('stale-installed-terraces')
  const withLayer=terraceVariant('.',trial),supports=inspectSupports(trial,withLayer)
  await ready()
  const before=exercise(base,trial,terraceVariant('.')),after=exercise(base,trial,withLayer)
  const ok=!supports.misses.length&&after.paths.every(r=>r.walked)
  return {ok,installed,proof:trial.proof,supports,before,after}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const args=process.argv.slice(2),root=args.find(s=>s!=='--stations-only')
  if(root)process.chdir(root)
  const report=await verifyTerraces(args.includes('--stations-only'))
  console.log(JSON.stringify(report,null,2))
  if(!report.ok)process.exitCode=1
}

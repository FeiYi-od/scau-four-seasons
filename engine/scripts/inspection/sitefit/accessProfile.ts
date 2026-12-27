// SPDX-License-Identifier: MIT
// From engine/: node --import tsx scripts/inspection/sitefit/accessProfile.ts INPUT.json NEW.json [--before PREVIOUS.json] [--strict]
// Re-run the SAME plan in each checkout. Neither a collision probe nor a WSP
// roof candidate is a walked route. Only walk:true drives the actual motor.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {traverse} from '../entries/replay'
import {accessPlan,type Route} from './accessPlan'
import {sectionReader} from './accessSection'

type Section=ReturnType<ReturnType<typeof sectionReader>['profile']>
const hash=(data:unknown)=>createHash('sha256').update(JSON.stringify(data)).digest('hex')
const state=(issues:number,review:number)=>issues?'conflict':review?'review':'measured'

function inspectRoute(world:World,spec:Route,{rows,spans}:Section){
  const issues=rows.flatMap(q=>q.issues),review=[...rows.flatMap(q=>q.review),...spans.flatMap(s=>s.review)]
  function replay(){
    if(!spec.walk)return
    if(rows.some(q=>!q.foot?.sameLayer||q.issues.includes('height-mismatch'))){
      review.push('unresolved-walk-layer')
      return
    }
    const path=rows.filter(q=>q.vertex!==undefined).map<Vec>(q=>[q.xz[0],q.foot!.sole?.y??q.foot!.y,q.xz[1]])
    const {frames,...run}=traverse(world,path[0],path.at(-1)!,true,path.slice(1,-1))
    if(run.error)review.push('walk-'+run.error)
    if(run.air)review.push('walk-airborne')
    // A debug start or a turn can land on the wrong floor. Check the route
    // between the endpoints, not just their final heights after stopping.
    const missed:number[]=[]
    if(run.stage==='complete')rows.forEach((q,i)=>{
      if(!frames!.some(({p,grounded})=>grounded&&Math.hypot(p[0]-q.xz[0],p[2]-q.xz[1])<=.19&&
        Math.abs(p[1]-q.foot!.at[1])<=.12))missed.push(i)
    })
    if(missed.length)review.push('walk-missed-station')
    return {...run,missed}
  }
  const walk=replay()
  return {id:spec.id,intent:spec.intent,step:spec.step,radius:spec.radius,tolerance:spec.tolerance,
    state:state(issues.length,review.length),issues:[...new Set(issues)],review:[...new Set(review)],
    rows,spans,physicalWalk:!!walk&&walk.stage!=='approach',walk}
}

type Profile=ReturnType<typeof inspectRoute>
type Prior={schema:1;kind:'access-profile';world:string;plan:unknown;routes:Profile[];sha256:string}

function baseline(value:unknown,plan:unknown){
  assert(value&&typeof value==='object','Expected a previous access profile')
  const {sha256,...body}=value as Prior
  assert(body.schema===1&&body.kind==='access-profile'&&/^[a-f0-9]{64}$/.test(body.world)&&
    sha256===hash(body),'Invalid or incomplete previous access profile')
  assert(hash(plan)===hash(body.plan),'Use the same access plan for both reports')
  return {sha256,...body}
}

function compare(before:Prior,profiles:Profile[]){
  assert.equal(before.routes.length,profiles.length,'Route count changed')
  const changes=profiles.flatMap((route,i)=>{
    const old=before.routes[i]
    assert(old.id===route.id&&old.rows.length===route.rows.length,'Route or station count changed')
    return route.rows.flatMap((row,j)=>{
      const prev=old.rows[j],reasons:string[]=[]
      assert(hash(prev.xz)===hash(row.xz)&&prev.expectedY===row.expectedY,'Misaligned before profile')
      const dy=prev.foot&&row.foot?row.foot.at[1]-prev.foot.at[1]:undefined
      if(prev.main?.id!==row.main?.id)reasons.push('layer-change')
      if(prev.foot?.id!==row.foot?.id)reasons.push('support-change')
      if(dy!==undefined&&Math.abs(dy)>route.tolerance)reasons.push('height-change')
      if(prev.foot?.blocked!==row.foot?.blocked)reasons.push('blocker-change')
      if(prev.levels.length!==row.levels.length||row.levels.some((q,k)=>
        q.id!==prev.levels[k].id||Math.abs(q.y-prev.levels[k].y)>route.tolerance))reasons.push('stack-change')
      if(prev.overhead?.id!==row.overhead?.id||prev.overhead&&row.overhead&&
          Math.abs(prev.overhead.clearance-row.overhead.clearance)>route.tolerance)reasons.push('overhead-change')
      if(prev.ceiling?.id!==row.ceiling?.id||prev.ceiling&&row.ceiling&&
          Math.abs(prev.ceiling.clearance-row.ceiling.clearance)>route.tolerance)reasons.push('cover-change')
      if(row.sides.length!==prev.sides.length||row.sides.some((s,k)=>{
        const a=prev.sides[k]
        return s.gap!==a.gap||s.id!==a.id||a.y!==undefined&&s.y!==undefined&&Math.abs(s.y-a.y)>route.tolerance
      }))reasons.push('edge-change')
      if(prev.navigation?.upper!==row.navigation?.upper||
          prev.navigation&&row.navigation&&Math.abs(prev.navigation.y-row.navigation.y)>route.tolerance)reasons.push('road-change')
      if(hash(old.spans[j]?.review??[])!==hash(route.spans[j]?.review??[]))reasons.push('span-change')
      if(j===0&&old.walk?.stage!==route.walk?.stage)reasons.push('walk-change')
      return reasons.length?[{route:route.id,station:j,xz:row.xz,reasons,dy,
        previous:{main:prev.main,foot:prev.foot,levels:prev.levels,overhead:prev.overhead,ceiling:prev.ceiling,
          sides:prev.sides,navigation:prev.navigation,span:old.spans[j]}}]:[]
    })
  })
  return {world:before.world,sha256:before.sha256,changes}
}

export async function accessProfile(def:WorldDef,input:unknown,previous?:unknown){
  const {plan,transform,routes}=accessPlan(input)
  const before=previous===undefined?undefined:baseline(previous,plan)
  await ready()
  const world=new World(def,true)
  try{
    const reader=sectionReader(world)
    // One tick populates Rapier's broad phase for all declared sites.
    // Guarded casts still include any tile added by a footprint sample.
    for(const route of routes)for(const {xz:[x,z],expectedY} of route.stations)
      world.physics.ensure([x,expectedY??0,z])
    world.step()
    // Complete every static query before driving the optional walks.
    const sections=routes.map(reader.profile)
    const profiles=routes.map(({spec},i)=>inspectRoute(world,spec,sections[i]))
    const comparison=before&&compare(before,profiles)
    const issues=profiles.filter(r=>r.issues.length).length,review=profiles.filter(r=>r.review.length).length
    const changed=comparison?.changes.length??0,atlas=def.atlas!
    const summary={state:state(issues,review+changed),routes:profiles.length,stations:profiles.reduce((n,r)=>n+r.rows.length,0),
      walked:profiles.filter(r=>r.walk?.stage==='complete').length,conflictRoutes:issues,reviewRoutes:review,changedStations:changed}
    const report={schema:1,kind:'access-profile',world:def.version,atlas:{source:atlas.source,
      geometry:atlas.geometry.sha256,contact:atlas.contact.sha256,layers:atlas.layers?.map(l=>l.sha256)},
      plan,transform,method:reader.method,summary,routes:profiles,comparison}
    return {...report,sha256:hash(report)}
  }finally{world.dispose()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{before:{type:'string'},strict:{type:'boolean'}}})
  assert.equal(positionals.length,2,'accessProfile.ts INPUT.json NEW.json [--before PREVIOUS.json] [--strict]')
  const [input,out]=positionals
  const read=(file:string):unknown=>JSON.parse(readFileSync(file,'utf8'))
  const plan=accessPlan(read(input)).plan
  const previous=values.before===undefined?undefined:baseline(read(values.before),plan)
  const report=await accessProfile(compile(loadSources('campus'),'campus'),plan,previous)
  writeFileSync(out,JSON.stringify(report)+'\n',{flag:'wx'})
  console.log(report.summary)
  if(values.strict&&report.summary.state!=='measured')process.exitCode=1
}

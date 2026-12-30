// SPDX-License-Identifier: MIT
// From engine/: node --import tsx scripts/inspection/sitefit/groundLanding.ts delta.json NEW.json
// Options: --peak-page <full WSP hash> (repeatable), --strict (fail if any need review).
// Keep ground_delta's original verdict intact. A successful drop only tests this
// one vertical approach. It cannot clear a through route, a wall or a save.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {z} from 'zod'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {vec} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import {HEIGHT,RADIUS} from '../../../src/kernel/protocol'
import {World} from '../../../src/kernel/world'

const n=z.number(),xz=z.tuple([n,n]),point=z.tuple([n,n,n]),box=z.tuple([n,n,n,n])
const digest=z.string().regex(/^[0-9a-f]{64}$/),page=z.string().regex(/^[0-9a-f]{16}$/)
const source=z.object({page,chunk:z.int().nonnegative(),face:z.int().nonnegative()})
const peak=z.object({xz,before:z.object({state:z.enum(['above-foot','below-foot']),point}),
  after:z.object({state:z.literal('blocked'),point,bed:n,source,atBed:z.object({id:z.string(),y:n,clear:z.literal(false)})})})
const lost=z.object({samples:z.int().positive(),span:box,cells:z.array(xz),peak})
const schema=z.object({schema:z.literal(1),before:digest,after:digest,reports:z.tuple([digest,digest]),box,step:n,
  counts:z.record(z.string(),z.int().nonnegative()),regions:z.array(z.looseObject({kind:z.string()}))})

export function landingPlan(input:unknown,world:string,pages:string[]=[]){
  const doc=schema.parse(input),[left,top,right,bottom]=doc.box,seen=new Set<string>()
  assert.equal(doc.after,world,'Use the mounted after-world from ground_delta.py')
  assert(left<right&&top<bottom&&[.25,.5,1].includes(doc.step),'Invalid delta extent')
  const selected=new Set(pages.map(k=>page.parse(k))),found=new Set<string>()
  const rows=doc.regions.flatMap((region,index)=>{
    if(region.kind!=='lost-clearance')return []
    const {cells,samples,span,peak:{xz:centre,before,after}}=lost.parse(region)
    const [x,z]=centre,peakPage=after.source.page
    assert(samples===cells.length&&before.point[0]===x&&before.point[2]===z&&after.point[0]===x&&after.point[2]===z&&
      cells.some(([a,b])=>a===x&&b===z),'Incomplete lost-clearance cluster')
    const bounds=[Infinity,Infinity,-Infinity,-Infinity]
    for(const [u,v]of cells){
      const key=u+','+v
      assert(u>=left&&u<right&&v>=top&&v<bottom&&u%doc.step===0&&v%doc.step===0&&!seen.has(key),'Invalid delta cell '+key)
      seen.add(key)
      bounds[0]=Math.min(bounds[0],u);bounds[1]=Math.min(bounds[1],v)
      bounds[2]=Math.max(bounds[2],u);bounds[3]=Math.max(bounds[3],v)
    }
    assert.deepEqual(bounds,span,'Changed lost-clearance extent')
    // Only the peak has a WSP address. A group can cross a page boundary.
    if(selected.size&&!selected.has(peakPage))return []
    found.add(peakPage)
    return cells.map(([u,v])=>({region:index,peakPage,x:u,z:v,peak:u===x&&v===z?after:undefined}))
  })
  assert.equal(seen.size,doc.counts['lost-clearance']??0,'Missing lost-clearance cells')
  for(const id of selected)assert(found.has(id),'No lost-clearance peak on '+id)
  return {before:doc.before,after:doc.after,reports:doc.reports,total:seen.size,rows}
}

const release=.32,ticks=36
export async function reviewLandings(def:WorldDef,plan:ReturnType<typeof landingPlan>){
  assert.equal(def.version,plan.after)
  const s=surfaceFor(def)!
  await ready()
  const w=new World(def,true),p=w.physics,player=p.object('player')
  // Read the same walk controller as Physics.onIncline. The separate vehicle
  // controller and its slope, snap and autostep settings are not applicable.
  const walk=p['walk'],skin=walk.offset(),minY=Math.cos(walk.maxSlopeClimbAngle())
  const tile=s.shape.tile,maxLift=(RADIUS+2*skin)/minY-RADIUS
  function localGround(id:string|undefined,x:number,z:number,radius:number){
    // At an exact 32 m joint the centre ray, stand blocker and uphill sole
    // can legitimately name different ground colliders.
    const match=/^surface\.ground\.(-?\d+)\.(-?\d+)$/.exec(id??'')
    if(!match)return false
    const dx=x-Number(match[1])*tile,dz=z-Number(match[2])*tile
    return Math.hypot(Math.max(0,-dx,dx-tile),Math.max(0,-dz,dz-tile))<=radius
  }
  function inspect(row:typeof plan.rows[number]){
    const {x,z,peak}=row,bed=s.height(x,z),point:Vec=[x,bed,z]
    assert(Number.isFinite(bed)&&(!peak||Math.abs(peak.bed-bed)<1e-5),'Stale ground at '+[x,z])
    p.refresh(point);p.ensure(point)
    const floor=p.support(point,.38,.43,['player'])
    const result={...row,bed,initial:'blocked',floor}
    if(!floor)return {...result,state:'no-floor'}
    const probe:Vec=[x,floor.y+.009,z]
    const blocker=p.outside(probe)??p.standBlocker(probe,['player'])
    const launch:Vec=[x,floor.y+release,z],startBlocker=p.outside(launch)??p.standBlocker(launch,['player'])
    const check={...result,probe,blocker,launch}
    if(!blocker)return {...check,state:'not-reproduced'}
    if(startBlocker)return {...check,state:'launch-blocked',startBlocker}
    if(p.waterAt(probe)||!localGround(floor.id,x,z,.001))return {...check,state:'other-support'}
    // Only the initial pose is staged. Never project, relocate or correct
    // the player during the drop. Require four consecutive resting ticks.
    let rest=0,drift=0
    const events:string[]=[]
    for(let i=0;i<ticks;i++){
      const batch=i?w.step():w.run({type:'debug.pose',p:[...launch],yaw:0,pitch:0},'debug')
      if(!i)assert(batch.some(e=>e.type==='debug.moved'),'Ground staging rejected')
      for(const e of batch)if(['actor.blocked','actor.recovered','actor.travelled','command.rejected'].includes(e.type))
        events.push(e.type)
      const a=w.actor
      rest=a.grounded&&!a.water?rest+1:0
      drift=Math.max(drift,Math.hypot(a.p[0]-x,a.p[2]-z))
    }
    const foot:Vec=[...w.actor.p],lift=foot[1]-floor.y,shift=[foot[0]-x,foot[2]-z]
    const settled={...check,foot,lift,shift,drift,rest,events,clear:p.canStand(foot),incline:p.onIncline(foot)}
    // A bare refresh() may leave colliders in stream.pending. Cast only
    // after real simulation ticks have installed the resident query pipeline.
    const capsule=player.collider(0).shape,rot=player.rotation(),from={x,y:launch[1]+HEIGHT/2,z}
    const hit=p.world.castShape(from,rot,{x:0,y:-1,z:0},capsule,skin,release+RADIUS,false,
      undefined,undefined,undefined,player)
    if(!hit)return {...settled,state:'no-contact'}
    const id=p.id(hit.collider),y=from.y-hit.time_of_impact,exact:Vec=[x,y-HEIGHT/2,z]
    const contact=hit.collider.contactShape(capsule,{x,y,z},rot,2*skin)
    const actual=hit.collider.contactShape(capsule,player.translation(),rot,2*skin)
    const sole={id,exact,clear:p.canStand(exact),point:contact&&vec(contact.point1),
      normal:contact&&vec(contact.normal1),distance:contact?.distance,
      settledPoint:actual&&vec(actual.point1),settledNormal:actual&&vec(actual.normal1),settledDistance:actual?.distance}
    const state=!localGround(blocker,x,z,RADIUS+skin)?'other-blocker':
      events.length||rest<4||!settled.clear||!sole.clear?'unstable':
      drift>skin||Math.abs(foot[1]-exact[1])>skin?'displaced':
      !actual||!contact||!localGround(id,contact.point1.x,contact.point1.z,.001)?'other-contact':
      contact.normal1.y<minY||actual.normal1.y<minY?'steep':
      actual.distance<0||contact.distance<0||lift<0||lift>maxLift?'unexpected-gap':'grounded'
    return {...settled,sole,state}
  }
  try{
    const checks=plan.rows.map(inspect),counts:Record<string,number>={}
    for(const row of checks)counts[row.state]=(counts[row.state]??0)+1
    return {schema:1,before:plan.before,after:def.version,reports:plan.reports,total:plan.total,
      reviewed:checks.length,counts,release,ticks,skin,minY,radius:RADIUS,checks,
      note:'Metres. peakPage identifies the group, not each cell. Grounded verifies this capsule drop only, never a route.'}
  }finally{w.dispose()}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const {values,positionals}=parseArgs({allowPositionals:true,options:{
    'peak-page':{type:'string',multiple:true},strict:{type:'boolean'}}})
  assert.equal(positionals.length,2,'groundLanding.ts delta.json NEW.json [--peak-page page] [--strict]')
  const [input,out]=positionals,raw=readFileSync(input),def=compile(loadSources('campus'),'campus')
  const plan=landingPlan(JSON.parse(raw.toString('utf8')),def.version,values['peak-page'])
  const report=await reviewLandings(def,plan)
  writeFileSync(out,JSON.stringify({...report,deltaSHA256:createHash('sha256').update(raw).digest('hex')})+'\n',{flag:'wx'})
  console.log(report.reviewed,'of',report.total,report.counts)
  if(values.strict&&report.reviewed!==(report.counts.grounded??0))process.exitCode=1
}

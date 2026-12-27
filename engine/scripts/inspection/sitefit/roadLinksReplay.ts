// SPDX-License-Identifier: MIT
// From engine/  node --import tsx scripts/inspection/sitefit/roadLinksReplay.ts
//   REPORT.json NEW.json '188244779.0|931675664.0#0' [more keys] [--source base.json]
// Replay a *local* turn. Even a clean crossing of the active ground does
// not make differently tagged layers an authorised turn or a signed deck.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {z} from 'zod'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec,WorldDef} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {plane,vec} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import {World} from '../../../src/kernel/world'
import {RoadPlanner} from '../../../src/systems/roadPlanner'
import {traverse} from '../entries/replay'
import {roadLinks,settings} from './roadLinks'
import {roadSources} from './roadLinksSupport'

type Link=ReturnType<typeof roadLinks>['links'][number]
type Arm=Link['a']['arms'][number]
const address=z.object({id:z.string()})
const schema=z.object({world:z.string(),base:z.string(),settings:z.unknown(),
  links:z.array(z.looseObject({key:z.string(),a:address.loose(),b:address.loose()}))})

// Never drive from unchecked JSON coordinates. Rebuild each selected pair
// against this mount, including the original source, even for a box report.
export function selectLinks(game:WorldDef,doc:unknown,keys:string[],src=roadSources()){
  const old=schema.parse(doc)
  assert.deepEqual(old.settings,settings,'Incompatible review')
  assert.equal(old.world,game.version,'Different installed world')
  assert.equal(old.base,src.sha256,'Different source survey')
  assert(keys.length&&new Set(keys).size===keys.length,'Name distinct junction keys')
  const rows=keys.map(key=>{
    const matches=old.links.filter(j=>j.key===key)
    assert(matches.length===1,'Missing or duplicate junction '+key)
    return matches[0]
  })
  const ids=[...new Set(rows.flatMap(r=>[r.a.id,r.b.id]))]
  const planner=new RoadPlanner(surfaceFor(game)!,game.entities)
  const current=roadLinks(planner,src,{ids})
  return rows.map(r=>{
    const live=current.links.find(q=>q.key===r.key)
    assert(live,'No installed junction '+r.key)
    assert.deepEqual(JSON.parse(JSON.stringify(live)),r,'Stale junction '+r.key)
    return live
  })
}

// The centre ray can miss the actual support on the high side of a bank,
// or report a buried earth bed. Record all contacts within two controller
// skins and keep the motor's result, including stopped and bad-height runs.
function contacts(world:World){
  const p=world.physics,body=p.object('player'),at=body.translation()
  const touches:{id:string;point:Vec;normal:Vec;distance:number}[]=[]
  p.world.collidersWithAabbIntersectingAabb(at,{x:.4,y:1,z:.4},c=>{
    const id=p.id(c)
    if(id!=='player'){
      const q=c.contactShape(body.collider(0).shape,at,body.rotation(),2*p['walk'].offset())
      if(q)touches.push({id,point:vec(q.point1),normal:vec(q.normal1),distance:q.distance})
    }
    return true
  })
  return touches.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:a.distance-b.distance)
}

function motor(game:WorldDef,from:Vec,to:Vec,via:Vec[]){
  const w=new World(game,true)
  try{
    const result=traverse(w,from,to,true,via)
    const plan=(a:Vec,b:Vec)=>{
      const {points,distance,evidence,reasons,reachable,arrival}=w.space.route({point:b},'walk',a)
      return {points,distance,evidence,reasons,reachable,arrival}
    }
    const frames=result.frames!
    const nearest=via.map(p=>frames.length?Math.min(...frames.map(q=>plane(p,q.p))):null)
    return {...result,nearest,contacts:contacts(w),forward:plan(from,to),reverse:plan(to,from)}
  }finally{w.dispose()}
}
function turn(game:WorldDef,row:Link,a:Arm,b:Arm){
  const {a:left,b:right}=row,dirs=[a.dir,b.dir]
  if(!left.anchor.floor||!right.anchor.floor||!a.finish||!b.finish)return {dirs,skip:'missing-contact'}
  const from:Vec=[a.xz[0],a.finish.y,a.xz[1]],to:Vec=[b.xz[0],b.finish.y,b.xz[1]]
  if(plane(from,to)<.3)return {dirs,skip:'coincident-arms'}
  const via:Vec[]=[[left.xz[0],left.anchor.floor.y,left.xz[1]]]
  if(row.gap>0)via.push([right.xz[0],right.anchor.floor.y,right.xz[1]])
  const first=motor(game,from,to,via)
  // A failed ascent never attempts a descent. Start an independent return
  // in that case. No relocation is permitted within either measured run.
  const back=first.stage==='complete'||first.stage==='down'?undefined:motor(game,to,from,[...via].reverse())
  return {dirs,via,first,back}
}

export async function replayLinks(game:WorldDef,selected:Link[]){
  await ready()
  return selected.map(row=>{
    const {key,state,reason,a,b}=row
    if(row.kind==='overlap'||row.parallel)return {key,state,reason,skip:'not-a-turn'}
    const turns=a.arms.flatMap(x=>b.arms.map(y=>turn(game,row,x,y)))
    return {key,state,reason,turns}
  })
}

async function main([input,out,...args]:string[]){
  assert(input&&out,'Expected REPORT.json NEW.json KEY [KEY ...] [--source base.json]')
  const source=args.indexOf('--source')
  if(source>=0)assert(source===args.length-2,'Expected --source base.json last')
  const raw=readFileSync(input),game=compile(loadSources('campus'),'campus')
  const keys=source<0?args:args.slice(0,source)
  const links=selectLinks(game,JSON.parse(raw.toString()),keys,roadSources(source<0?undefined:args[source+1]))
  const rows=await replayLinks(game,links)
  const report={schema:1,world:game.version,reportSHA256:createHash('sha256').update(raw).digest('hex'),rows,
    note:'Normal walk input after staging. Plans are separate, may bypass a junction and are not followed. A completed turn does not authorise connecting layers.'}
  writeFileSync(out,JSON.stringify(report)+'\n',{flag:'wx'})
  for(const r of rows)console.log(r.key,r.skip??r.turns?.map(q=>q.skip??q.first?.error??q.first?.stage).join(','))
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main(process.argv.slice(2))

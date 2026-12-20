// SPDX-License-Identifier: MIT
// Traverse the exterior porch from existing terrain and return. The only
// debug pose is set before the approach. A floor on the far side of a wall
// can never count as a successful entry through that wall.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {surfaceFor} from '../../../src/content/surface'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {clamp,dist,look,plane} from '../../../src/kernel/math'
import type {Vec} from '../../../src/content/schema'

const [root,file,...args]=process.argv.slice(2)
const out=resolve(file)
const table=JSON.parse(gunzipSync(readFileSync('content/authoring/structures/entrances.json.gz')).toString())
type Portal={row:number;name:string;key:string;index:number;category:string;status:string
  width:number;bridge?:number;route:{frame:string;centers:Vec[];outside:[number,number];halfDepth:number}}
const exterior=(table.items as Portal[]).filter(e=>e.status==='exterior')
const pick=(key:string)=>args.find(v=>v.startsWith(key+'='))?.split('=')[1]
const [i,n]=(pick('part')??'0/1').split('/').map(Number)
const selected=pick('rows')?.split(',').map(Number)
const traceOn=args.includes('--trace'),baseline=args.includes('--before')
process.chdir(resolve(root))
const map=compile(loadSources('campus'),'campus'),surf=surfaceFor(map)!
assert.equal(map.atlas!.geometry.sha256,table.geometry)
assert.equal(map.atlas!.contact.sha256,table.contact)
const replaced=surf.layers?.cuts?.renewal?.entries??[]
const withdrawn=new Set(replaced.map(e=>e.row))
const rows=exterior.filter(e=>!withdrawn.has(e.row))
assert.equal(rows.length+withdrawn.size,exterior.length)
for(const e of exterior)if(withdrawn.has(e.row)){
  const host='campus.plot.'+e.key
  assert.ok(!surf.layers?.components(host).some(c=>c.id===host+'.entry-'+e.index),'retired door still active')
}
await ready()
const world=new World(map,true),actor=world.actor
const f=(v:number)=>+v.toFixed(4)
function travel(e:Portal,offset=0){
  const r=e.route
  const host='campus.plot.'+e.key,part=host+'.entry-'+e.index
  const points=r.centers,door=points[0],last=points.at(-1)!,outward=r.outside
  const lateral:Vec=[-outward[1]*offset,0,outward[0]*offset]
  const x=last[0]+outward[0]*(r.halfDepth+.94)+lateral[0]
  const z=last[2]+outward[1]*(r.halfDepth+.94)+lateral[2]
  const approach:Vec=[x,surf.height(x,z),z]
  const gap=points.map(([x,y,z])=>f(y-surf.height(x,z)))
  const row={id:part,row:e.row,category:e.category,offset,door,approach,
    entryDelta:f(last[1]-approach[1]),minimumGap:Math.min(...gap),maximumGap:Math.max(...gap)}
  if(!surf.inBounds(x,z,.4))return {...row,error:'outside'}
  const trace:[number,...Vec,number,string?][]=[]
  const hits=new Set<string>(),blocks=new Set<string>()
  let ticks=0,distance=0,delta=0,air=0,longest=0
  let stage='approach',error:string|undefined,foot:string|undefined,threshold:Vec|undefined
  const support=()=>world.physics.support(actor.p)?.id
  function advance(count:number,record=true){
    for(let t=0;t<count;t++){
      const from=actor.p.slice() as Vec
      const events=world.step()
      for(const ev of events){
        if(['actor.recovered','command.rejected','actor.travelled'].includes(ev.type))throw Error(ev.type)
        if(ev.type==='actor.blocked'&&blocks.size<12)blocks.add(ev.target??'unknown')
      }
      if(!record)continue
      ticks++
      const d=dist(from,actor.p)
      if(d>.36)throw Error('discontinuous')
      delta=Math.max(delta,d);distance+=d
      air=actor.grounded?0:air+1;longest=Math.max(longest,air)
      const hit=support()
      if(hit)hits.add(hit)
      if(traceOn)trace.push([ticks,f(actor.p[0]),f(actor.p[1]),f(actor.p[2]),+actor.grounded,hit])
    }
  }
  function follow(p:Vec,end=false){
    let best=Infinity,jam=0
    for(let k=0;;k++){
      const d=plane(actor.p,p)
      if(d<.085)break
      if(d<best-.005){best=d;jam=0}
      if(++jam>12||k>400)throw Error('blocked')
      world.request({type:'look',yaw:look(actor.p,p),pitch:-.18})
      world.request({type:'move',forward:clamp(2*d,.22,1),right:0})
      advance(3)
    }
    if(end){
      world.request({type:'move',forward:0,right:0})
      advance(18)
    }
  }
  const turn=e.bridge!==undefined?points[1]:undefined
  try{
    world.run({type:'debug.pose',p:[x,approach[1]+.2,z],yaw:look(approach,turn??door),pitch:-.18},'debug')
    world.request({type:'move',forward:0,right:0})
    advance(34,false)
    if(!actor.grounded||plane(actor.p,approach)>.19)throw Error('bad-start')
    stage='ascent'
    if(turn)follow(turn)
    const goal:Vec=turn?door:[door[0]+lateral[0],door[1],door[2]+lateral[2]]
    follow(goal,true)
    threshold=[...actor.p]
    foot=support()
    if(!actor.grounded||plane(actor.p,goal)>.18||Math.abs(actor.p[1]-door[1])>.045)
      throw Error('bad-landing')
    if(!baseline&&surf.layers?.source(foot??'')?.component?.id!==part)throw Error('wrong-support')
    stage='descent'
    if(turn)follow(turn)
    follow(approach,true)
    if(!actor.grounded||plane(actor.p,approach)>.18||Math.abs(actor.p[1]-approach[1])>.12)throw Error('bad-return')
    stage='complete'
  }catch(err){
    error=String((err as Error).message)
    world.request({type:'move',forward:0,right:0})
    world.step()
  }
  return {...row,error,stage,threshold,foot,ticks,distance:f(distance),peak:f(delta),air:longest,end:actor.p.map(f),
    support:[...hits],blockedBy:[...blocks],trace:traceOn?trace:undefined}
}

try{
  const trials=rows.filter((e,j)=>(!selected||selected.includes(e.row))&&j%n===i)
  const results=trials.map(e=>travel(e,Number(pick('offset')??0)))
  if(!results.length)throw Error('No selected entrance')
  const reasons:Record<string,number>={}
  for(const r of results){
    const k=r.error??'passed'
    reasons[k]=(reasons[k]??0)+1
  }
  console.log({version:map.version.slice(0,12),total:results.length,reasons})
  writeFileSync(out,JSON.stringify({version:map.version,source:table.source,before:baseline,replaced,results})+'\n',{flag:'wx'})
}finally{world.dispose()}

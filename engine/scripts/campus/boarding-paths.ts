// SPDX-License-Identifier: MIT
/** Link the 1 m outdoor graph to the exact, sub-metre boarding aisle of
 * a parked machine. An access corridor and the live physics probes share
 * the same support layers. Keep authored interior corridors separate. */
import assert from 'node:assert/strict'
import {writeFileSync,readFileSync,mkdirSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {dist,plane,look} from '../../src/kernel/math'
import type {Vec} from '../../src/content/schema'
import type {Entity} from '../../src/content/schema'
await ready()
const source='content/vehicles/links.json'
// A surveyed turn may sit between metre-grid nodes. Read it from the
// original bay correction, never from the link file being verified.
const stock=JSON.parse(readFileSync('content/vehicles/stock.json','utf8')).units as
  {id:string;correction?:{turn?:Vec}}[]
const turns=new Map(stock.flatMap(u=>u.correction?.turn?[[u.id,u.correction.turn] as const]:[]))
const out=process.env.QA_OUT??'local/boarding-links'
mkdirSync(out,{recursive:true})
const def=compile(loadSources('campus',{projectBays:true}),'campus'),w=new World(def,true)
// Only the shared stock adapter reads links.json. The seven garage
// vehicles and pushcart own their authored access, as do the indoor
// corridors, street vehicles and buses.
const units=w.rides.filter(e=>e.tags?.includes('shared')&&e.ride?.access&&!e.ride.cabin&&
  !e.tags.includes('site.hs')&&!e.tags.includes('street')&&!e.tags.includes('garage.parked'))
const ids=process.argv.slice(2).filter(k=>!k.startsWith('--'))
const list=units.filter(e=>!ids.length||ids.some(k=>e.id.endsWith('.'+k)))
const nav=w.space.navigation,road=nav.outdoor!,g=road.roads
const origin:Vec=[...w.actor.p],links:Record<string,Vec[]>={}
assert.ok(list.length&&road)
const log:unknown[]=[]
const rounded=(p:Vec)=>p.map(n=>+n.toFixed(5)) as Vec
function probe(e:Entity){
  const {entry,stand}=e.ride!.access!,avoid=nav.avoid()
  w.run({type:'debug.pose',p:entry,yaw:look(entry,stand)},'debug')
  w.advance(7)
  const options:{p:Vec;d:number}[]=[]
  for(let j=-17;j<=17;j++)for(let i=-17;i<=17;i++){
    const k=g.cell(entry[0]+i,entry[2]+j)
    if(!road.allowed(k,{avoid}))continue
    const p=road.point(k),d=dist(p,entry)
    if(d>16||Math.abs(p[1]-entry[1])>d*.48+.25)continue
    options.push({p,d})
  }
  options.sort((a,b)=>a.d-b.d)
  const check=(a:Vec,b:Vec)=>dist(a,b)<.065||w.space.trace(a,b,'walk').status==='clear'
  const rejected:Record<string,number>={}
  const count=(k:string)=>rejected[k]=(rejected[k]??0)+1
  function connect(start:Vec){
    const k=g.cell(start[0],start[2])
    for(const n of [k-1,k+1,k-g.meta.cols,k+g.meta.cols])if(road.allowed(n,{avoid}))return true
    return false
  }
  let chosen:Vec[]|undefined
  const reachable=(p:Vec,goal:Vec)=>{
    const q:Vec=[p[0],p[1]+.016,p[2]]
    if(w.physics.standBlocker(q,['player'],.03))return false
    const n=Math.ceil(plane(q,goal)/.24)
    for(let i=1;i<=n;i++){
      const t=i/n,x=p[0]+(goal[0]-p[0])*t,z=p[2]+(goal[2]-p[2])*t
      const floor=w.physics.support([x,p[1]+(goal[1]-p[1])*t,z],.25,.31)
      if(!floor)return false
      const at:Vec=[x,floor.y+.014,z]
      if(w.physics.traceWalk(q,at,['player'])||w.physics.standBlocker(at,['player'],.048))return false
      q.splice(0,3,...at)
    }
    return true
  }
  const valid=(p:Vec)=>{
    if(!connect(p)){count('island');return false}
    const trail=road.route(origin,p,{avoid,radius:.1,startRadius:4.25})
    if(!trail||trail.endGap>.1){count('route');return false}
    return true
  }
  const turn=turns.get(e.id)
  if(turn){
    assert.ok(turn.length===3&&turn.every(Number.isFinite)&&w.physics.support(turn,.08,.12,['player'])&&
      check(turn,entry)&&reachable(turn,entry)&&
      options.some(({p})=>dist(p,turn)<1.25&&check(p,turn)&&reachable(p,turn)&&valid(p)),
      'Unreachable authored bay turn '+e.id)
    chosen=[turn,entry]
  }else for(const {p} of options){
    if(!check(p,entry)||!reachable(p,entry)){count('trace');continue}
    if(!valid(p))continue
    chosen=[p,entry];break
  }
  if(!chosen)for(const {p} of options){
    if(!check(p,stand)||!reachable(p,stand)||!valid(p))continue
    chosen=[p];break
  }
  // Narrow bays often sit behind a hedge or below a retaining wall. Search
  // the walkable contacts from the actual bay, never join a road by radius.
  if(!chosen){
    // The road graph can deliberately omit complete wings of a building.
    // Keep looking through the same walkable floor to the next real street.
    w.physics.stream?.ensure(entry,65)
    w.step()
    const exit=(k:number)=>k>=0&&road.allowed(k,{avoid})?road.point(k):undefined
    type Visit={p:Vec;x:number;z:number;parent?:Visit}
    const open:Visit[]=[{p:entry,x:0,z:0}],seen=new Set<number>([0])
    const step=.45
    let expanded=0
    for(let i=0;i<open.length&&!chosen&&i<65000;i++){
      const node=open[i],p=node.p
      expanded++
      const key=g.cell(p[0],p[2])
      const target=exit(key)
      if(target&&Math.abs(target[1]-p[1])<.33&&check(target,p)&&valid(target)){
        const stages:Vec[]=[target]
        for(let a:Visit|undefined=node;a;a=a.parent)stages.push(a.p)
        const trail=[target]
        for(let j=0;j<stages.length-1;){
          let next=stages.length-1
          while(next>j+1&&!check(stages[j],stages[next]))next--
          trail.push(stages[next])
          j=next
        }
        chosen=trail;break
      }
      for(const [a,b] of [[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){
        const x=node.x+a,z=node.z+b,k=x*65536+z
        if(x*x+z*z>138*138||seen.has(k))continue
        const q:Vec=[entry[0]+x*step,p[1],entry[2]+z*step]
        const floor=w.physics.support(q,.37,.41,['player'])
        if(!floor)continue
        q[1]=floor.y+.014
        if(w.physics.standBlocker(q,['player'],.035)||!check(q,p))continue
        seen.add(k)
        open.push({p:q,x,z,parent:node})
      }
    }
    if(!chosen)writeFileSync(out+'/'+e.id+'.json',JSON.stringify({walk:open.map(x=>x.p),options}))
    console.log(e.id,'walk graph',expanded,'nodes',chosen?.length??0,'waypoints')
  }
  if(!chosen)console.log('Gap',e.id,options.length,options[0]?.d,rejected)
  else links[e.id]=chosen.map(rounded)
  log.push({id:e.id,entry,stand,options:options.length,nearest:options[0],rejected,chosen})
}
try{
  for(const e of list)probe(e)
  const index={schema:1,contact:def.atlas!.contact.sha256,navigation:def.atlas!.navigation!.sha256,links}
  console.log('Linked',Object.keys(links).length,'/',list.length)
  writeFileSync(out+'/probes.json',JSON.stringify(log,null,2))
  const text=JSON.stringify(index).replace(/,"fleet\./g,',\n"fleet.')+'\n'
  writeFileSync(out+'/links.json',text)
  if(process.argv.includes('--write')||process.argv.includes('--verify')){
    assert.equal(Object.keys(links).length,list.length,'Unreachable shared bay')
  }
  if(process.argv.includes('--write')){
    assert.equal(list.length,units.length)
    writeFileSync(source,text)
  }else if(process.argv.includes('--verify'))assert.deepEqual(JSON.parse(readFileSync(source,'utf8')),index)
}finally{w.dispose()}

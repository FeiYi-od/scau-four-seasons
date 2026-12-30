// SPDX-License-Identifier: MIT
// Run in engine/ against the unmodified content/ and public/ of a predecessor.
// Never edit a version string: each input save must first work on its own map.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import type {Vec} from '../../../src/content/schema'
import {surfaceFor} from '../../../src/content/surface'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {dist} from '../../../src/kernel/math'

const [dir,report,...filter]=process.argv.slice(2)
if(!dir||!report)throw Error('restore.ts <previous-engine> <output.json> [HS-000 ...]')
const root=process.cwd(),base=resolve(dir)
await ready()
process.chdir(base)
const prior=compile(loadSources('campus'),'campus',{root:base})
process.chdir(root)
const d=compile(loadSources('campus'),'campus')
if(!prior.compatibility||!d.upgrades?.some(u=>u.from.includes(prior.compatibility!)))
  throw Error('Unrecognised source revision')
const s=surfaceFor(prior)!,sites=JSON.parse(readFileSync('content/authoring/districts/index.json','utf8')).sites as
  {codes:string[];asset:string;buildingGroup?:string;parcel:string;anchors:string[];bounds:[Vec,Vec]}[]
const w=new World(prior,true),target=new World(d,true)
const tests:{code:string;source:string;p:Vec;valid:boolean;input?:Vec;output?:Vec;kind?:string;error?:string}[]=[]
const restored=new Set<string>()
try{
  w.run({type:'cycle',pace:'paused'})
  w.advance(24)
  const start=w.save()
  for(const row of sites){
    if(!row.buildingGroup||prior.models[row.asset])continue
    const code=row.codes[0]
    if(filter.length&&!filter.includes(code))continue
    const [[x,,z],[u,,v]]=row.bounds
    const notes=new Map<string,Vec[]>(),id=row.anchors[0]
    const add=(label:string,p:Vec)=>{
      const group=notes.get(label)??[]
      if(!group.some(q=>dist(q,p)<.25))group.push(p)
      notes.set(label,group)
    }
    const sample=(a:number,b:number,all=false)=>{
      for(const q of s.levels(a,b)){
        if(q.id.includes(row.parcel)||all)add(q.id,[a,q.y,b])
      }
    }
    for(let i=0;i<=42;i++)for(let j=0;j<=32;j++)sample(x-1+i*(u-x+2)/42,z-1+j*(v-z+2)/32)
    const dest=target.position(id)
    const path=d.paths.find(p=>p.destination===id)!
    for(const [a,,b]of path.points)sample(a,b,true)
    const aim=target.defs.get(id)!.anchor!.target!
    const n=Math.ceil(Math.hypot(aim[0]-dest[0],aim[2]-dest[2])*3)
    for(let i=0;i<=n;i++)sample(dest[0]+(aim[0]-dest[0])*i/n,dest[2]+(aim[2]-dest[2])*i/n,true)
    for(const [,,,,a,,b]of surfaceFor(d)!.layers!.cuts!.sites.find(q=>q.asset===row.asset)?.trees??[])sample(a/100,b/100,true)
    for(const [source,group]of notes){
      const count=Math.min(group.length,source.includes(row.parcel)?8:3)
      const sorted=[...group].sort((a,b)=>a[1]-b[1])
      for(let i=0;i<count;i++){
        const p=sorted[Math.round(i*(sorted.length-1)/Math.max(1,count-1))]
        const result:typeof tests[number]={code,source,p,valid:false}
        tests.push(result)
        w.load(start)
        const events=w.run({type:'visit',p:[p[0],p[1]+.018,p[2]],yaw:0},'agent')
        if(events.some(e=>e.type==='command.rejected'))continue
        w.advance(30)
        if(!w.actor.grounded||dist(w.actor.p,p)>.13||w.physics.standBlocker(w.actor.p,['player']))continue
        const data=w.save()
        try{w.resume(data)}catch{continue}
        result.valid=true
        result.input=[...w.actor.p]
        restored.add(code)
        try{
          result.kind=target.resume(data)
          let recovered=false
          for(let frame=0;frame<30;frame++)if(target.step().some(e=>e.type==='actor.recovered'))recovered=true
          result.output=[...target.actor.p]
          if(result.kind!=='upgrade'||!target.actor.grounded||target.actor.water||
            recovered||target.physics.standBlocker(target.actor.p,['player']))
            result.error='Not a stable landing'
        }catch(e){result.error=String(e)}
      }
    }
  }
}finally{w.dispose();target.dispose()}
const failed=tests.filter(q=>q.error),valid=tests.filter(q=>q.valid)
writeFileSync(report,JSON.stringify({before:prior.version,from:prior.compatibility,after:d.version,tests})+'\n',{flag:'wx'})
console.log('Submitted',tests.length,'valid before',valid.length,'errors',failed.length)
for(const name of new Set(tests.map(t=>t.code))){
  const items=valid.filter(t=>t.code===name)
  console.log(name,items.length,'old roofs',items.filter(t=>t.source.includes('roof')).length,
    'repositioned',items.filter(t=>t.output&&dist(t.output,t.input!)>.3).length,'failed',items.filter(t=>t.error).length)
}
if(!valid.length||filter.some(k=>!restored.has(k))||failed.length)process.exitCode=1

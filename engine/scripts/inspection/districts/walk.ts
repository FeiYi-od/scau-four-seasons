// SPDX-License-Identifier: MIT
/** Input-driven regression routes. Each journey starts at a real player destination. */
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {clamp,dist,look,plane} from '../../../src/kernel/math'
import type {Vec} from '../../../src/content/schema'
const [root,file,...names]=process.argv.slice(2)
type Step=[number,number]|string
type Walk={from:string;require?:string[];swim?:number;seat?:string}&({path:string;via?:never}|{via:Step[];path?:never})
const routes:Record<string,Walk>=JSON.parse(readFileSync(file,'utf8'))
process.chdir(resolve(root))
const def=compile(loadSources('campus'),'campus')
await ready()
const out=resolve(process.env.QA_OUT||'checks','walk')
mkdirSync(out,{recursive:true})
// Follow the installed path, in either direction, without a second set of
// baked coordinates in the test plan. Walk-only paths may end off an anchor.
function journey(row:Walk):{via:Step[];last?:Vec}{
  if(row.via)return {via:row.via}
  const path=def.paths.find(p=>p.id===row.path)
  if(!path?.walkOnly||path.site!==row.from&&path.destination!==row.from)throw Error('Unbound walk '+row.path)
  const points=path.points.slice()
  if(path.destination===row.from)points.reverse()
  const a=def.entities.find(e=>e.id===row.from)
  if(!a?.anchor?.travel||dist(points[0],a.p)>.3)throw Error('Path does not start at '+row.from)
  return {via:points.slice(1).map(([x,,z])=>[x,z]),last:points.at(-1)}
}
if(!Object.keys(routes).length||names.some(k=>!Object.hasOwn(routes,k)))throw Error('Empty or unknown journey')
const r=(v:number)=>+v.toFixed(3)
for(const [name,row] of Object.entries(routes)){
  if(names.length&&!names.includes(name))continue
  if(!name||/[\\/]/.test(name)||name.startsWith('.'))throw Error('Invalid route key')
  const {from,require=[],swim=0,seat}=row,{via,last}=journey(row)
  const world=new World(def,true),a=world.actor,trace:unknown[]=[],stops:unknown[]=[]
  const blocks=new Set<string>(),hits=new Set<string>()
  let step=0,swimming=0,metres=0,air=0,longest=0,highest=0,index=-1,passed=false
  const entity=(id:string)=>{
    const e=def.entities.find(e=>e.id===id)
    if(!e)throw Error('No destination '+id)
    return e
  }
  function tick(n:number){
    for(let i=0;i<n;i++){
      const last=a.p.slice() as Vec
      for(const ev of world.step()){
        if(['actor.recovered','transfer.blocked','command.rejected','actor.travelled'].includes(ev.type))throw Error(JSON.stringify(ev))
        if(ev.type==='actor.blocked')blocks.add(ev.target??'unknown')
      }
      const d=dist(last,a.p)
      if(d>.47)throw Error('discontinuous movement')
      metres+=d
      highest=Math.max(highest,Math.abs(a.p[1]-last[1]))
      if(a.water?.swimming)swimming++
      air=a.grounded||a.water?.swimming?0:air+1
      longest=Math.max(longest,air)
      const support=world.physics.support(a.p)?.id
      if(support)hits.add(support)
      if(++step%3===0)trace.push([step,index,...a.p.map(r),+a.grounded,support])
    }
  }
  try{
    const begin=entity(from)
    world.run({type:'travel',id:from})
    world.advance(48)
    if(!a.grounded||plane(a.p,begin.p)>.6||Math.abs(a.p[1]-begin.p[1])>1.1)throw Error('unexpected arrival '+begin.p)
    tick(3)
    stops.push(a.p.map(r))
    for(const [j,key]of via.entries()){
      index=j
      const target:Vec=typeof key==='string'?entity(key).p:[key[0],0,key[1]]
      let best=Infinity,jam=0
      for(let i=0;;i++){
        const d=plane(a.p,target)
        if(d<.105)break
        if(d<best-.006){best=d;jam=0}
        if(++jam>18||i>1600)throw Error('blocked at '+key)
        world.request({type:'look',yaw:look(a.p,target),pitch:-.16})
        world.request({type:'move',forward:clamp(2*d,.18,1),right:0})
        tick(3)
      }
      if(typeof key==='string'||j===via.length-1){
        world.request({type:'move',forward:0,right:0})
        tick(20)
        if(!a.grounded||typeof key==='string'&&Math.abs(a.p[1]-target[1])>.7)throw Error('missed '+key)
      }
      stops.push(a.p.map(r))
    }
    if(last&&(!a.grounded||dist(a.p,last)>.35))throw Error('Missed path landing '+row.path)
    if(seat){
      const finish=()=>{
        world.advance(1)
        for(let i=0;i<340&&a.transition;i++)world.advance(1)
        if(a.transition)throw Error('stalled transition')
        world.advance(6)
      }
      world.request({type:'sit',id:seat})
      finish()
      if(a.seated?.slot!==seat)throw Error('missed seat '+seat)
      world.request({type:'stand'})
      finish()
      if(a.seated||!a.grounded)throw Error('unable to rise')
    }
    for(const part of require)if(![...hits].some(k=>k.includes(part)))throw Error('missing support '+part)
    if(longest>25)throw Error('drop')
    if(swimming<swim)throw Error('swim not recorded')
    passed=true
  }catch(e){process.exitCode=1;console.error(name,String(e))}
  finally{
    const report={name,from,path:row.path,version:def.version,passed,seat,swimming,step,index,p:a.p.map(r),metres:r(metres),longest,highest:r(highest),blocks:[...blocks]}
    console.log(name,passed,index,report.p,report.metres,longest,report.highest,report.blocks.slice(-3))
    writeFileSync(resolve(out,name+'.json'),JSON.stringify({...report,hits:[...hits],stops,trace}))
    world.dispose()
  }
}

// SPDX-License-Identifier: MIT
// Sample many legal departures, including off-road directions. A collision
// is evidence for inspection, not a failure to be hidden by rerouting.
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {forward,vadd,plane} from '../../src/kernel/math'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import type {Cmd} from '../../src/kernel/protocol'

await ready()
const def=compile(loadSources('campus'),'campus')
const w=new World(def),out=process.env.QA_OUT||'local/radial'
const sample=/^(?:campus\.(?:lake|ningyin|hs.front|xy.fan|js.north|east-bank|red)|arena.point.(?:north|plaza))$/
const all=process.argv.includes('--all')
const filter=process.env.SITES?new RegExp(process.env.SITES):all?/.*/:sample
const group=Number(process.env.GROUP??0),of=Number(process.env.OF??1)
const n=Number(process.env.DIRECTIONS||16),budget=Number(process.env.TICKS||381)
const rides=process.env.BIKE?[process.env.BIKE]:['fleet.blue','fleet.yellow']
const directions=process.env.ANGLES?process.env.ANGLES.split(',').map(Number):Array.from({length:n},(_,i)=>360*i/n)
const points=w.anchors.filter(x=>x.anchor?.travel&&filter.test(x.id)).filter((_,i)=>i%of===group)
mkdirSync(out,{recursive:true})
const mm=(x:number)=>Math.round(x*1e3)/1e3
type Result={id:string;site:string;dir:number;denied?:unknown;yaw?:number;from?:number[];at?:number[];metres?:number;
  high?:number;low?:number;peak?:number;wet?:number;air?:number;steps?:number;impact?:string;reason?:string;fault?:string;profile?:(number|null)[]}
const rows:Result[]=[]
function send(c:Cmd){
  const denied=w.run(c).find(e=>e.type==='command.rejected')
  return denied?.data?.reason
}
function profile(p:Vec,yaw:number){
  // Consecutive elevations distinguish a dry drop from an approaching riser.
  const f=forward(yaw)
  return Array.from({length:26},(_,i)=>{
    const q=vadd(p,f,i*.1)
    const surface=w.physics.support(q,.81,2.6)
    return surface?mm(surface.y-p[1]):null
  })
}
function shoot(id:string,site:string,dir:number):Result{
  const base={id,site,dir}
  const cause=send({type:'look',yaw:dir*Math.PI/180,pitch:-.085})||send({type:'summon',id})
  if(cause)return {...base,denied:cause}
  w.advance(9)
  const denied=send({type:'ride',id})
  if(denied)return {...base,denied}
  const since=w.events.since(0,{type:'actor.blocked'}).events.at(-1)?.id??0
  w.advance((w.actor.transition?.duration||0)+4)
  if(w.actor.riding!==id)return {...base,denied:'not-mounted'}
  const v=w.state.vehicles[id],from=w.actor.p,start=v.odometer,yaw=v.yaw
  let impact='',reason='',fault='',high=from[1],low=from[1],wet=0,air=0,peak=0,i=0,stalled=0
  let stop:Vec|undefined
  const onMount=w.events.since(since,{type:'actor.blocked'}).events.at(-1)
  if(onMount){
    impact=onMount.target||'';reason=String(onMount.data?.reason);stop=from
  }
  w.request({type:'move',forward:1,right:0})
  for(;i<budget;i++){
    const events=w.step(),p=w.actor.p
    high=Math.max(high,p[1]);low=Math.min(low,p[1]);peak=Math.max(peak,v.speed)
    if(w.actor.water)wet=Math.max(wet,w.actor.water.depth)
    if((v as {axles?:{air:number}}).axles?.air===3)air++
    const land=w.physics.stream?.data
    if(!p.every(Number.isFinite)||land&&p[1]<land.height(p[0],p[2])-12)fault='lost-surface'
    for(const event of events){
      if(event.type==='actor.blocked'){
        impact=event.target||'';reason=String(event.data?.reason);stop=p
      }
      if(event.type==='actor.recovered'||event.type==='command.rejected')fault=event.type
    }
    if(fault)break
    stalled=stop&&v.speed<.1&&plane(stop,p)<.06?stalled+1:0
    if(stalled>=12)break
    if(stop&&plane(stop,p)>.35){impact=reason='';stop=undefined}
  }
  const p=w.actor.p
  if(!fault&&v.odometer===start&&!impact)fault='no-motion'
  return {...base,yaw:mm(yaw*180/Math.PI),from:from.map(mm),at:p.map(mm),metres:mm(v.odometer-start),
    high:mm(high-from[1]),low:mm(low-from[1]),peak:mm(peak),wet:mm(wet),air,steps:i,
    impact,reason,fault,profile:stop?profile(p,v.yaw):undefined}
}
try{
  w.run({type:'cycle',pace:'paused'})
  const reset=w.save()
  for(const site of points){
    w.load(reset)
    if(send({type:'travel',id:site.id}))throw Error('Unreachable '+site.id)
    w.advance(23)
    const at=w.save()
    const local=[]
    for(const dir of directions)for(const id of rides){
      w.load(at)
      const row=shoot(id,site.id,dir)
      local.push(row);rows.push(row)
    }
    console.log(site.id,local.length,'denied',local.filter(a=>a.denied).length,'contact',local.filter(a=>a.impact).length,
      'support',local.filter(a=>a.reason==='support').length,'wet',local.filter(a=>a.wet).length,'air',local.filter(a=>a.air).length)
    writeFileSync(out+'/radial-'+group+'.json',JSON.stringify(rows))
  }
  const faults=rows.filter(x=>x.fault)
  console.log('Samples',rows.length,'faults',faults.length,'metres',Math.round(rows.reduce((a,r)=>a+(r.metres||0),0)))
  if(!rows.length||faults.length||rows.some(row=>row.denied))process.exitCode=1
}finally{w.dispose()}

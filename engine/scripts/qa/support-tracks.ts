// SPDX-License-Identifier: MIT
// Diagnostic runs use authored travel, summoning, transfers and steering.
// No actor or vehicle poses, terrain, or source packs are modified.
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {plane,vadd} from '../../src/kernel/math'
import {toVehicle} from '../../src/systems/riding'
import {loadSources} from '../../src/content/load'
import {compile} from '../../src/content/compiler'
import type {Vec,WorldDef} from '../../src/content/schema'
import {writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'

type Probe='feet'|'front'|'rear'
export type Tap={tick:number;part:Probe;p:Vec;support?:string;y?:number;wet?:boolean;air?:boolean}
export type Track={
  anchor:string;angle:number;ride?:string;heading?:number;start?:Vec;end?:Vec;travel:number;samples:Tap[]
  outcome?:string;events:{tick:number;type:string;target?:string;reason?:unknown}[]
}
export type Run={map:string;version:string;ticks:number;stride:number;tracks:Track[]}
export function trace(def:WorldDef,id:string,angle:number,ticks:number,stride:number,ride?:string){
  const w=new World(def),a=w.actor,h=w.physics
  const t:Track={anchor:id,angle,ride,travel:0,samples:[],events:[]}
  try{
    const fail=(stage:string)=>{t.outcome=stage;return t}
    const rejected=w.run({type:'travel',id}).some(e=>e.type==='command.rejected')
    if(rejected)return fail('travel')
    w.advance(34)
    w.run({type:'look',yaw:angle*Math.PI/180,pitch:-.085})
    w.advance(9)
    const vehicle=ride?w.defs.get(ride)?.ride:undefined
    if(ride){
      if(!vehicle?.frontHub||!vehicle.rearHub)return fail('no-hubs')
      if(w.run({type:'summon',id:ride}).some(e=>e.type==='command.rejected'))return fail('summon')
      w.advance(8)
      if(w.run({type:'ride',id:ride}).some(e=>e.type==='command.rejected'))return fail('mount')
      w.advance((w.actor.transition?.duration??0)+5)
      if(a.riding!==ride)return fail('transfer')
    }
    const here=(tick:number,part:Probe,p:Vec,air:boolean)=>{
      const s=h.support(p,.34,.42)
      t.samples.push({tick,part,p,support:s?.id,y:s?.y,wet:a.water?true:undefined,air:air||undefined})
    }
    const sample=(tick:number)=>{
      if(ride&&vehicle){
        const v=w.state.vehicles[ride]
        for(const [n,hub] of [vehicle.frontHub!,vehicle.rearHub!].entries()){
          const hubWorld=vadd(a.p,toVehicle(hub,v.yaw,v.pitch,v.roll))
          hubWorld[1]-=vehicle.wheelRadius
          here(tick,n?'rear':'front',hubWorld,!!((v.axles?.air??0)&1<<n))
        }
      }else here(tick,'feet',[...a.p],!a.grounded)
    }
    t.start=[...a.p]
    t.heading=(ride?w.state.vehicles[ride].yaw:a.yaw)*180/Math.PI
    sample(0)
    w.request({type:'move',forward:1,right:0,sprint:!ride})
    for(let i=1;i<=ticks;i++){
      const prev=a.p
      w.step()
      t.travel+=plane(a.p,prev)
      if(i%stride===0||i===ticks)sample(i)
    }
    t.end=[...a.p];return t
  }finally{
    t.events=w.events.since().events.filter(e=>/^(actor\.(blocked|landed|recovered)|vehicle\.impact|command\.rejected|transfer\.(blocked|cancelled)|water\.(entered|exited))$/.test(e.type))
      .map(e=>({tick:e.tick,type:e.type,target:e.target,reason:e.data?.reason}))
    w.dispose()
  }
}
export function config(){
  const env=process.env
  const map=env.MAP??'campus',out=env.QA_OUT??'local/support'
  const def=compile(loadSources(map),map)
  mkdirSync(out,{recursive:true})
  return {map,def,out}
}
export async function run(){
  await ready()
  const {def,map,out}=config(),env=process.env,ticks=Number(env.TICKS??230),stride=Number(env.STRIDE??7)
  const angles=(env.DEGREES??'0,45,90,135,180,225,270,315').split(',').map(Number)
  if(!Number.isInteger(ticks)||ticks<1||!Number.isInteger(stride)||stride<1||!angles.every(Number.isFinite))throw Error('Bad probe dimensions')
  const list=def.entities.filter(e=>e.anchor?.travel&&(!env.ONLY||env.ONLY.split(',').includes(e.id)))
  if(!list.length)throw Error('No matching travel anchors')
  const ride=env.VEHICLE??def.entities.find(e=>e.ride?.summon&&e.ride.frontHub&&e.ride.rearHub)?.id
  const modes=ride?[undefined,ride]:[undefined]
  const report:Run={map,version:def.version,ticks,stride,tracks:[]}
  for(const [i,e] of list.entries()){
    const start=performance.now()
    for(const angle of angles)for(const vehicle of modes)report.tracks.push(trace(def,e.id,angle,ticks,stride,vehicle))
    console.log(i+1,list.length,e.id,Math.round(performance.now()-start)+'ms')
  }
  writeFileSync(resolve(out,'tracks.json'),JSON.stringify(report)+'\n')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await run()

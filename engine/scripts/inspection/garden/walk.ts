// SPDX-License-Identifier: MIT
/** Single continuous walk using only in-game inputs after one arrival. */
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {World} from '../../../src/kernel/world'
import {ready} from '../../../src/kernel/physics'
import {clamp,dist,look,plane} from '../../../src/kernel/math'
import type {Vec} from '../../../src/content/schema'
const [root,...opts]=process.argv.slice(2)
process.chdir(resolve(root))
const def=compile(loadSources('campus'),'campus')
await ready()
const world=new World(def,true),actor=world.actor
const f=(v:number)=>+v.toFixed(4)
const trace:unknown[]=[],stops:unknown[]=[],hits=new Set<string>(),blocks=new Set<string>()
let ticks=0,distance=0,air=0,maxAir=0,maxStep=0,stage='start',seated=0
function advance(n:number,animation=false){
  for(let i=0;i<n;i++){
    const from=actor.p.slice() as Vec
    for(const ev of world.step()){
      if(['actor.recovered','transfer.blocked','command.rejected','actor.travelled'].includes(ev.type))throw Error(JSON.stringify(ev))
      if(ev.type==='actor.blocked')blocks.add(ev.target??'unknown')
    }
    const step=dist(actor.p,from)
    if(!animation){
      if(step>.36)throw Error('discontinuous')
      maxStep=Math.max(maxStep,Math.abs(actor.p[1]-from[1]))
      air=actor.grounded?0:air+1;maxAir=Math.max(air,maxAir)
      distance+=step
    }
    ticks++
    const support=world.physics.support(actor.p)?.id
    if(support)hits.add(support)
    if(ticks%3===0)trace.push([ticks,stage,...actor.p.map(f),+actor.grounded,support])
  }
}
function walk(label:string,x:number,z:number,stay=false){
  stage=label
  const dest:Vec=[x,0,z]
  let best=Infinity,jam=0
  for(let i=0;;i++){
    const d=plane(actor.p,dest)
    if(d<.09)break
    if(d<best-.005){best=d;jam=0}
    if(++jam>20||i>1400)throw Error('blocked at '+label+' '+actor.p.map(f)+' '+[...blocks])
    world.request({type:'look',yaw:look(actor.p,dest),pitch:-.18})
    world.request({type:'move',forward:clamp(2*d,.22,1),right:0})
    advance(3)
  }
  if(stay){
    world.request({type:'move',forward:0,right:0})
    advance(18)
    assert(actor.grounded,'floating at '+label)
  }
  stops.push([stage,...actor.p.map(f),world.physics.support(actor.p)?.id])
}
function finish(){
  advance(1,true)
  for(let i=0;i<340&&actor.transition;i++)advance(1,true)
  assert(!actor.transition)
  advance(6,true)
}
function rest(){
  walk('approach',100.24,451.13,true)
  world.request({type:'look',yaw:look(actor.p,[101.12,3.149,451.656]),pitch:-.21})
  advance(10)
  stage='seat'
  world.request({type:'sit',id:'garden.seat.1.center'})
  finish()
  assert.equal(actor.seated?.slot,'garden.seat.1.center')
  seated++
  world.request({type:'stand'})
  finish()
  assert(!actor.seated&&!actor.transition&&actor.grounded)
  walk('center',99,450.4,true)
}
const guidance:{from:string;to:string;metres:number;points:number}[]=[]
function guide(to:string){
  const plan=world.space.route({id:'garden.'+to},'walk')
  assert(plan.reachable&&!plan.approach&&plan.distance<125,'missing route '+stage+' to '+to)
  guidance.push({from:stage,to,metres:f(plan.distance),points:plan.points.length})
}
const reverse=opts.includes('--reverse')
let success=false
const ring:[string,number,number,boolean?][]=[
  ['apron',98.835,465.02],['white',98.98,453.55],['pavilion',99,450.4,true],
  ['rear',99.04,446.2],['fork',96.31,438.42],['ridge',117.2,444.05],
  ['junction',137.93,449.58],['arrival',154.69,438.02],['gate',158.085,435.668],
  ['board',164.93,429.80,true],['exit',158.085,435.668],['crossing',137.93,449.58],
  ['branch',124.25,455.65],['return',124.19,473.48],['plaza',98.78,473.27]]
try{
  world.run({type:'travel',id:'garden.stairs'})
  world.advance(48)
  assert(actor.grounded&&plane(actor.p,[98.79,0,471])<.2,'entry')
  guide('guide')
  for(const p of reverse?ring.reverse():ring){
    walk(...p)
    if(stage==='board')guide('east')
    if(stage==='pavilion'){
      guide(reverse?'stairs':'gate')
      if(!opts.includes('--no-seat'))rest()
    }
  }
  walk('loop',98.79,471,true)
  for(const part of ['flight','terrace','ridge','return'])
    assert([...hits].some(k=>k.includes('garden-'+part)),'missing '+part)
  assert.ok(maxAir<=25,'uncontrolled drop '+maxAir)
  success=true
}finally{
  const result={success,reverse,stage,position:actor.p.map(f),ticks,metres:f(distance),seated,maxAir,maxStep:f(maxStep),
    guidance,blocks:[...blocks],supports:[...hits],stops}
  const name=reverse?'garden-reverse':'garden-walk'
  writeFileSync(name+'.json',JSON.stringify({...result,trace}))
  console.log(JSON.stringify({...result,supports:undefined,stops:undefined}))
  world.dispose()
}

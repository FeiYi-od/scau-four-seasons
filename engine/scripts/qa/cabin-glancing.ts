// SPDX-License-Identifier: MIT
// node --import tsx scripts/qa/cabin-glancing.ts [coach wagon ...]
// All incident coordinates are fixtures. No site or example-specific
// contact exceptions belong in the driving code.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {look,plane,vadd} from '../../src/kernel/math'
import type {Fact} from '../../src/kernel/events'
import {ready} from '../../src/kernel/physics'
import {HZ} from '../../src/kernel/protocol'
import {World} from '../../src/kernel/world'
import {parkingPose} from '../../src/systems/chassis'
import {vehicleBody} from '../../src/systems/riding'
import {driveLane,witness,type Lane} from './cabin-lane'
import {designs} from './vehicle-designs'

await ready()
const root=process.env.QA_OUT??'local/cabin-glancing',selected=process.argv.slice(2)
mkdirSync(root,{recursive:true})
const def=compile(loadSources('campus'),'campus')
const cars=designs(def.entities).filter(e=>e.ride?.cabin&&(!selected.length||selected.includes(e.view!.asset!)))
assert(cars.length&&selected.every(key=>cars.some(e=>e.view?.asset===key)))
type Sample=ReturnType<typeof witness>

/** One second with the original throttle, another with a steering command.
 * Keep secondary contacts: a tyre can be wider than the passenger cabin. */
function observe(w:World,side:number,dir:number,limit:number){
  const id=w.actor.riding!,events:Fact[]=[]
  let before:Sample|undefined,after:Sample|undefined,later:Sample|undefined
  let previous=witness(w,id),peak=0,at=-1,overlap=0
  for(let n=0;n<HZ*10;n++){
    const facts=w.step(),now=witness(w,id)
    assert(!facts.some(e=>e.type==='actor.recovered'||e.type==='command.rejected'))
    if(now.collision)overlap++
    peak=Math.max(peak,plane(previous.p,now.p))
    const hit=facts.filter(e=>e.type==='vehicle.scraped'||e.type==='vehicle.impact'||e.type==='actor.blocked')
    if(hit.length){
      if(!before){before=previous;after=now;at=n}
      events.push(...hit)
    }
    previous=now
    if(!before&&now.metres>limit)break
    if(before&&n===at+HZ){
      later=now
      if(!side)break
      w.request({type:'move',forward:dir,right:-side},'player')
    }
    if(before&&n===at+HZ*2)break
  }
  return {before,after,later,end:previous,events,overlap,peak}
}

const trials:Lane[]=[]
for(const side of [-1,1] as const){
  for(const dir of [1,-1] as const)for(const degrees of [5,12,20,35,55,75,90])
    trials.push({dir,side,degrees,obstacle:'wall'})
  for(const degrees of [5,12,20,35,55,90])trials.push({side,degrees,dir:1,obstacle:'post'})
  for(const height of [.08,.145,.19,.245,.3,.38])for(const degrees of [7,22,45,90])
    trials.push({side,degrees,height,dir:1,obstacle:'curb'})
}
const lanes=[]
for(const car of cars){
  for(const test of trials){
    const w=driveLane(car,test)
    try{lanes.push({asset:car.view!.asset,...test,...observe(w,test.side!,test.dir,22)})}finally{w.dispose()}
  }
  console.log('lane',car.id,lanes.length)
}
writeFileSync(root+'/lanes.json',JSON.stringify(lanes))

// A trunk with a measured radius of 180 mm. Test a real gap, grazing
// contacts and a direct impact. Only move the vehicle before each run.
const w=new World(def,true),p=w.physics,site=[]
try{
  w.advance(190)
  const base=w.save()
  for(const car of cars){
    assert(car.body?.shape==='box')
    const {id}=car,s=car.ride!
    for(const dir of [1,-1])for(const gap of [.24,.178,.168,.15,.122,.085,0,-.5]){
      w.load(base)
      const x=-127.4-car.body.size[0]*.5-gap,z=569.1+dir*(car.body.size[2]*.5+(dir===1?9:4))
      const foot:Vec=[x,p.stream!.data.height(x,z),z]
      p.refresh(foot);p.ensure(foot)
      const fit=parkingPose(p,car,foot,0)
      assert(fit)
      const place=vehicleBody(fit.p,s,0,0)
      w.run({type:'debug.place',id,p:place,yaw:0},'debug')
      const entry=vadd(fit.p,s.cabin!.entry.find(q=>q[0]<0)!)
      entry[1]=p.support(entry,.64,.64)!.y+.016
      const yaw=look(entry,vadd(foot,s.seat)),pitch=-.34
      w.run({type:'debug.pose',p:entry,yaw,pitch},'debug')
      w.advance(10)
      w.run({type:'use'},'player')
      assert.equal(w.actor.transition?.host,id)
      w.advance(w.actor.transition.duration)
      assert.equal(w.actor.riding,id)
      w.request({type:'move',forward:dir,right:0},'player')
      site.push({id,asset:car.view!.asset,dir,gap,place,entry,yaw,pitch,...observe(w,0,dir,dir===1?13:8)})
    }
  }
}finally{w.dispose()}
writeFileSync(root+'/site.json',JSON.stringify(site))
const wall=lanes.filter(q=>q.obstacle==='wall')
const summary={lanes:lanes.length,site:site.length,clean:site.filter(q=>!q.before).length,
  grazes:site.filter(q=>q.events[0]?.type==='vehicle.scraped').length,
  impacts:site.filter(q=>q.events[0]?.type==='vehicle.impact').length,
  unexpected:[...lanes,...site].filter(q=>q.overlap||q.peak>.18).length}
console.log(summary)
assert(!summary.unexpected)
for(const q of wall){
  const name=q.asset+' '+q.side+' '+q.dir+' '+q.degrees
  assert.equal(q.events[0]?.target,'lane.wall',name)
  if(q.degrees<50){
    assert(q.events[0].type==='vehicle.scraped'&&q.later!.speed*q.dir>1&&q.end.speed*q.dir>1,name)
    assert(!q.events.some(e=>e.type==='vehicle.impact'),name)
  }else assert(q.after?.speed===0&&q.later?.speed===0,name)
}
for(const q of site){
  const name=q.asset+' '+q.dir+' '+q.gap
  assert(q.events.every(e=>e.target?.startsWith('surface.trunk.')),name)
  if(q.gap<=0)assert(q.after?.speed===0,name)
  if(q.gap>=.24)assert(!q.after||Math.abs(q.after.speed)>1,name)
}
assert(summary.grazes>0&&summary.impacts>0)

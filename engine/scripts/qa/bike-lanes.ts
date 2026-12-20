// SPDX-License-Identifier: MIT
// QA_OUT=local/checks node --import tsx scripts/qa/bike-lanes.ts [cycle blue ...]
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Entity} from '../../src/content/schema'
import type {Fact} from '../../src/kernel/events'
import {dist} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import {HZ} from '../../src/kernel/protocol'
import {designs} from './vehicle-designs'
import {driveLane,driver,witness,type Lane} from './cabin-lane'

await ready()
const out=process.env.QA_OUT??'local/bike-lanes',selected=process.argv.slice(2).filter(s=>s!=='--unwind')
const map=process.env.WUSHAN_MAP??'campus',world=compile(loadSources(map),map)
const bikes=designs(world.entities).filter(e=>e.ride&&!e.ride.cabin&&!e.ride.cart&&(!selected.length||selected.includes(e.view?.asset??e.id)))
assert(bikes.length&&selected.every(id=>bikes.some(e=>(e.view?.asset??e.id)===id)))
mkdirSync(out,{recursive:true})
type Sample=ReturnType<typeof witness>

/** Log the first contact, the next second on the original course, and
 * one second of steering away. Releasing the fork must let us move
 * again even if the far end of the machine swept into the obstacle. */
function observe(bike:Entity,lane:Lane){
  const w=driveLane(bike,lane),{dir,side=1,obstacle}=lane
  try{
    let previous=witness(w),first:Fact|undefined,at=-1,hits=0,impacts=0,stops=0
    let before:Sample|undefined,after:Sample|undefined,later:Sample|undefined,turned:Sample|undefined
    let peak=0,detach=0,overlap=0,air=0
    const errors:Fact[]=[]
    for(let n=0;n<10*HZ;n++){
      const batch=w.step(),now=witness(w)
      if(now.collision)overlap++
      if(w.state.vehicles[driver].axles?.air)air++
      detach=Math.max(detach,w.actor.riding===driver?dist(w.actor.p,now.p):Infinity)
      peak=Math.max(peak,dist(previous.p,now.p))
      for(const event of batch){
        if(['actor.recovered','command.rejected'].includes(event.type))errors.push(event)
        if(!['vehicle.scraped','vehicle.impact','actor.blocked'].includes(event.type))continue
        if(event.target!=='lane.'+obstacle)errors.push(event)
        if(!first){first=event;before=previous;after=now;at=n}
        hits++
        if(event.type==='vehicle.impact')impacts++
        if(event.type==='actor.blocked')stops++
      }
      previous=now
      if(!first){
        if(now.metres>(dir<0?14:22))break
        continue
      }
      if(n===at+HZ){
        later=now
        w.request({type:'move',forward:dir,right:-side*dir},'player')
      }
      if(n===at+2*HZ){
        turned=now
        w.request({type:'move',forward:-dir,right:0},'player')
      }
      if(n===at+3*HZ)break
    }
    return {asset:bike.view?.asset??bike.id,...lane,first,before,after,later,turned,end:previous,hits,impacts,stops,peak,detach,overlap,air,errors}
  }finally{w.dispose()}
}

const cases:Lane[]=[]
for(const side of [-1,1] as const)for(const dir of [-1,1] as const){
  for(const degrees of [3,5,8,12,15,20,25,30,35,40,45,55,65,90])cases.push({side,dir,degrees,obstacle:'wall'})
  for(const degrees of [5,12,20,30,40,55,90])cases.push({side,dir,degrees,obstacle:'post'})
}
for(const height of [.08,.145,.19,.245,.3,.38])for(const degrees of [7,22,45,90])
  cases.push({dir:1,degrees,height,obstacle:'curb'})
for(const height of [.18,.24,.36,.52,.67,1.2])for(const gap of [.34,.31,.285,.26,.23,.205,.17,.125])
  cases.push({dir:1,degrees:0,height,gap,obstacle:'shoulder'})

/** Save at the instant a rider might be pinched. Test neutral and both
 * throttle directions from precisely that state, never a fresh spawn. */
function unwind(bike:Entity,lane:Lane){
  const w=driveLane(bike,lane),asset=bike.view?.asset??bike.id
  function run(forward:number,right:number){
    const v=w.state.vehicles[driver],from=v.odometer
    w.request({type:'move',forward,right},'player')
    for(let i=0;i<HZ;i++){
      const events=w.step()
      assert(!events.some(e=>e.type==='actor.recovered'||e.type==='command.rejected'))
    }
    const {p,collision}=witness(w)
    assert(!collision&&w.actor.riding===driver&&dist(w.actor.p,p)<.0001)
    return {travel:v.odometer-from,speed:v.speed,steer:v.steer,roll:v.roll}
  }
  try{
    let contact:Fact|undefined
    for(let i=0;i<HZ*10&&!contact;i++)contact=w.step().find(e=>e.type==='vehicle.scraped'||e.type==='actor.blocked')
    assert(contact?.target==='lane.'+lane.obstacle)
    const first=w.save(),stopped=[]
    for(const delay of [0,HZ/2,HZ]){
      w.load(first);w.advance(delay)
      const before=w.save()
      for(const turn of [-1,1]){
        w.load(before)
        const tried=run(lane.dir,turn*lane.side!*lane.dir)
        if(tried.speed!==0)continue
        const start=w.save(),idle=run(0,0)
        w.load(start);const forward=run(1,0)
        w.load(start);const reverse=run(-1,0)
        stopped.push({asset,...lane,event:contact.id,tick:contact.tick,delay,turn,tried,idle,forward,reverse})
      }
    }
    return stopped
  }finally{w.dispose()}
}

if(process.argv.includes('--unwind')){
  const contacts=cases.filter(c=>(c.obstacle==='post'||c.obstacle==='wall')&&c.degrees<=35)
  // Use the same angles for both obstacle shapes for an equal comparison.
  const trials=contacts.filter(c=>c.obstacle==='wall'&&c.degrees!==15)
    .flatMap(c=>[c,{...c,obstacle:'post' as const}])
  const stops=bikes.flatMap(b=>trials.flatMap(q=>unwind(b,q)))
  const failures=stops.filter(q=>q.idle.travel>1e-5||Math.abs(q.idle.steer)>.01||
    Math.max(q.forward.travel,q.reverse.travel)<.05)
  const report={trials:bikes.length*trials.length*6,stops:stops.length,failures:failures.length}
  writeFileSync(out+'/bike-unwind.json',JSON.stringify({report,failures,stops}))
  console.log(report)
  assert(!failures.length)
  process.exit()
}

const rows:ReturnType<typeof observe>[]=[]
for(const bike of bikes){
  for(const lane of cases)rows.push(observe(bike,lane))
  console.log('lane',bike.id,rows.length)
}
writeFileSync(out+'/bike-lanes.json',JSON.stringify(rows))
const failures:Array<Lane&{asset:string;tick?:number;event?:number;reason:string}>=[]
for(const r of rows){
  const fail=(reason:string)=>failures.push({asset:r.asset,dir:r.dir,side:r.side,obstacle:r.obstacle,
    degrees:r.degrees,gap:r.gap,height:r.height,tick:r.first?.tick,event:r.first?.id,reason})
  if(r.errors.length||r.overlap||r.detach>.0001)fail('unexpected contact, command, overlap or separation')
  if(r.obstacle==='post'||r.obstacle==='wall'){
    if(!r.first||!r.after||!r.later||!r.turned){fail('contact missing');continue}
    if(r.degrees<=35){
      if(r.first.type!=='vehicle.scraped'||r.impacts||r.later.speed*r.dir<=.5)fail('lost tangential motion')
      if(r.turned.speed===0&&r.end.metres-r.turned.metres<.05)fail('could not steer free')
    }
    if(r.degrees===90&&r.after.speed!==0)fail('missed head-on contact')
  }
  if(r.obstacle==='curb'&&(r.impacts||r.stops))fail('unexpected step stop')
  if(r.obstacle==='shoulder'&&r.gap===.285){
    if(r.height===.24&&(r.air||r.hits||r.end.metres<20))fail('false low obstruction')
    if(r.height===1.2&&!r.hits)fail('missed high obstruction')
  }
}
const total=(obstacle:string)=>rows.filter(r=>r.obstacle===obstacle).length
const report={map,designs:bikes.length,trials:rows.length,walls:total('wall'),posts:total('post'),
  curbs:total('curb'),shoulders:total('shoulder'),maxSeparation:Math.max(...rows.map(r=>r.detach)),failures}
writeFileSync(out+'/bike-report.json',JSON.stringify(report,null,2))
console.log(report)
assert.equal(failures.length,0)

// SPDX-License-Identifier: MIT
// One initial pavement fixture per parked vehicle. No direct ride command,
// per-bay world edit, synthetic collision mask, mid-trip reload or search.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import type {Fact} from '../../src/kernel/events'
import {look,plane,dist,forward,vadd,wave} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import {HZ,type Cmd} from '../../src/kernel/protocol'
import {World} from '../../src/kernel/world'
import {vehicleFoot} from '../../src/systems/riding'
import {garageSteering,type GarageRoute} from './garage-control'
import {garageFleet} from '../../src/adapters/arenaGarage'

type Leg=[gear:-1|0|1,meters:number,steer?:-1|0|1,angle?:number]
type Unit={key:string;id:string;asset:string;entry:Vec;approach:Vec;p:Vec;origin?:{site:string}}
type Courses={schema:1;drive:{legs:Leg[];keys:string[]}[];walk:{turn:number;keys:string[]}[]}
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'))
const fixture:Courses=read('scripts/qa/fleet-courses.json')
assert.equal(fixture.schema,1)
const files=['stock','commuter','coach-parked','street-parked'].map(k=>read('content/vehicles/'+k+'.json'))
const units:Unit[]=files.flatMap(f=>f.units),byKey=new Map(units.map(u=>[u.key,u]))
assert.equal(byKey.size,units.length)
function index<T>(groups:{keys:string[]}[],value:(i:number)=>T){
  const entries=new Map<string,T>()
  for(const [i,g] of groups.entries())for(const k of g.keys){
    assert(byKey.has(k)&&!entries.has(k),'Unknown or duplicate parking key '+k)
    entries.set(k,value(i))
  }
  return entries
}
const courses=index(fixture.drive,i=>fixture.drive[i].legs)
const angles=index(fixture.walk,i=>fixture.walk[i].turn)
const garage=(u:Unit):GarageRoute|undefined=>u.origin&&files[1].summary.sites?.[u.origin.site]?.route
for(const u of units)assert.notEqual(!!garage(u),courses.has(u.key),'Supply one departure course: '+u.key)
const out=process.env.QA_OUT??'local/fleet-loop',chosen=process.argv.slice(2)
// On a round stick the simultaneous full W+A used on a keyboard is
// unreachable. Record a real deflection before measuring turn duration.
// FLEET_THUMB is the vertical fraction at full radius on a diagonal.
const thumb=Number(process.env.FLEET_THUMB??0)
assert(thumb===0||thumb>.095&&thumb<.995,'FLEET_THUMB must give both components beyond the dead zone')
const stickRight=(Math.sqrt(1-thumb*thumb)-.095)/.905,stickForward=(thumb-.07)/.93
mkdirSync(out,{recursive:true})
const sample=units.filter(u=>!chosen.length||chosen.includes(u.key))
assert(sample.length&&(!chosen.length||chosen.length===sample.length),'Unknown or duplicate key')
await ready()
const def=compile(loadSources('campus'),'campus'),w=new World(def,true),base=w.save()
const road=w.space.navigation.outdoor!
// These routes return to outdoor roads. Indoor departures use the garage
// aisle in fleet.ts and the full ramp and stair trip in arena-garage.test.ts.
// Depot departures use scripts/inspection/hsdepot/ride.ts --from-grade.
// Keep those bays in the inventory check alongside the indoor garage.
const depot:Unit[]=read('content/vehicles/depot.json').units
assert.deepEqual(def.entities.filter(e=>e.tags?.includes('shared')).map(e=>e.id).sort(),
  [...units,...garageFleet(),...depot].map(u=>u.id).sort())

const faults=new Set(['actor.blocked','actor.recovered','actor.travelled','transfer.blocked','transfer.cancelled',
  'vehicle.impact','vehicle.scraped','command.rejected','vehicle.summoned'])
function trip(u:Unit){
  const {id,key,asset,entry,approach}=u
  w.load(base)
  const v=w.state.vehicles[id],entity=w.defs.get(id)!,spec=entity.ride!
  const foot=()=>vehicleFoot(w.position(id),spec,v.yaw,v.pitch,v.roll)
  const records:Fact[]=[]
  const observe=(events:readonly Fact[])=>{
    for(const e of events){
      if(faults.has(e.type))throw Error(JSON.stringify(e))
      if(e.type==='vehicle.mounted'||e.type==='vehicle.dismounted')records.push(e)
    }
  }
  const input=(c:Cmd)=>observe(w.run(c))
  const step=(n:number)=>{for(let j=0;j<n;j++)observe(w.step())}
  const move=(forward=0,right=0,brake=false)=>input({type:'move',forward,right,brake})
  const walk=(target:Vec)=>{
    input({type:'look',yaw:look(w.actor.p,target),pitch:-.21})
    let n=1
    move(1)
    while(plane(w.actor.p,target)>.14&&n<145){step(1);n++}
    move();step(18)
    assert(dist(w.actor.p,target)<.18&&w.actor.grounded,'Missed walking target')
    return n
  }
  const use=(kind:'mount'|'dismount')=>{
    if(kind==='mount'){
      input({type:'look',yaw:look(w.actor.p,foot()),pitch:-.25})
      assert.equal(w.focus()?.id,id,'Wrong target')
    }
    input({type:'use'})
    const t=w.actor.transition
    assert(t&&t.host===id&&t.kind===kind,'Wrong transition')
    step(t.duration-1+21)
    assert(!w.actor.transition)
    assert.equal(w.actor.riding,kind==='mount'?id:null)
  }
  assert(dist(foot(),u.p)<.001)
  w.run({type:'debug.pose',p:entry,yaw:look(entry,approach),pitch:-.22},'debug')
  step(14)
  const arrive=walk(approach)
  use('mount')
  const controls:[number,number,number][]=[],stages:string[]=[]
  let speed=0,peakPitch=0,peakAir=0,air=0,leg=0,run=0,connected=0,paved=0,hard=0,positive=0
  const terrain:Record<string,number>={}
  function probe(){
    const p=foot(),d=v.odometer-leg
    leg=v.odometer
    const floor=w.physics.support(p,.28,.33)
    const material=floor?w.surfaceAt(floor.id,p):'unsampled'
    terrain[material]=(terrain[material]??0)+d
    if(v.speed>0)positive+=d
    if(material==='solid'||material==='stone')paved+=d
    else paved=0
    hard=Math.max(hard,paved)
    const cell=road.roads.cell(p[0],p[2])
    if(Math.abs(p[1]-road.surfaceAt(p[0],p[2]))<.45&&road.allowed(cell))run+=d
    else run=0
    connected=Math.max(connected,run)
  }
  function advance(){
    step(1)
    speed=Math.max(speed,Math.abs(v.speed))
    peakPitch=Math.max(peakPitch,Math.abs(v.pitch))
    air=v.axles?.air===3?air+1:0
    peakAir=Math.max(peakAir,air)
    if(w.state.tick%9===0)probe()
  }
  // Outside the garage each leg holds ordinary W/S or Space plus A/D.
  // Release steering at the first of the distance or yaw targets.
  const path=garage(u)
  if(path){
    const steer=garageSteering(path)
    for(let i=0;i<110*HZ;i+=3){
      const turn=steer(w.actor.p,v.yaw)
      if(!turn)break
      if(stages.at(-1)!==turn.stage.name)stages.push(turn.stage.name)
      move(2/spec.maxSpeed,turn.right);advance();advance()
      if(i%9===0)probe()
    }
    assert.deepEqual(stages,path.stages.map(s=>s.name))
  }else for(const [gear,target,right=0,angle] of courses.get(key)!){
    const distance=v.odometer,yaw=v.yaw
    if(thumb&&right&&gear)move(gear*stickForward,right*stickRight)
    else move(gear,right,!gear)
    let n=1
    while(n<11*HZ&&(gear?v.odometer-distance<target&&(!angle||Math.abs(wave(v.yaw-yaw))<angle):Math.abs(v.speed)>.006)){
      advance();n++
    }
    assert(n<11*HZ,'Stalled in parking area')
    controls.push([gear,right,n])
  }
  move(0,0,true)
  let stop=1
  while(stop<180&&(Math.abs(v.speed)>.006||v.axles?.air===3)){advance();stop++}
  step(12);move();step(20);probe()
  const after=foot(),linear=plane(u.p,after),meters=v.odometer
  assert(linear>=7.1&&meters>=linear-.06&&peakAir<30,JSON.stringify({linear,meters,peakAir,peakPitch,terrain}))
  assert(Math.abs(v.speed)<.01&&v.axles?.air!==3,'Not parked')
  use('dismount')
  assert(!v.coast&&w.actor.grounded)
  const home:Vec=[...w.actor.p],offset=angles.get(key)??0
  const target=vadd(home,forward(look(after,home)+offset),1.92)
  const ground=w.physics.support(target,.31,.44)
  assert(ground)
  target[1]=ground.y+.014
  const away=walk(target),off:Vec=[...w.actor.p],walked=plane(home,off)
  assert(walked>1.55&&plane(after,off)>plane(after,home)+.37,'Stayed beside vehicle')
  const preview=w.space.route({id},'walk',off)
  const back=walk(home)
  use('mount')
  assert.equal(w.state.vehicles[id].odometer,meters)
  assert(w.physics.fleet.displaced.has(id))
  assert(!w.rides.some(e=>e.id!==id&&w.state.vehicles[e.id].odometer>0),'Moved a neighbour')
  assert.deepEqual(records.map(e=>[e.type,e.target]),[
    ['vehicle.mounted',id],['vehicle.dismounted',id],['vehicle.mounted',id]])
  return {key,id,asset,name:entity.name,entry:arrive,controls,stop,stages,offset,away,back,walked,home,off,
    parked:{after,linear,meters,speed,peakPitch,peakAir,terrain,connected,hard,positive},
    preview:{reachable:preview.reachable,arrival:preview.arrival,blocked:preview.blocked},
    events:records.map(({id,tick,type,target})=>({id,tick,type,target}))}
}
const started=performance.now(),rows=[],failed=[]
try{
  for(const u of sample){
    try{rows.push(trip(u))}
    catch(err){
      const failure={key:u.key,id:u.id,tick:w.state.tick,foot:w.actor.p,vehicle:w.position(u.id),reason:(err as Error).message}
      failed.push(failure);console.error(JSON.stringify(failure))
    }
    if((rows.length+failed.length)%25===0)console.log('checked',rows.length+failed.length,'of',sample.length)
  }
}finally{w.dispose()}
const summary={world:def.version,elapsedMs:Math.round(performance.now()-started),...thumb&&{thumb},
  total:sample.length,passed:rows.length,failed:failed.length,garages:rows.filter(r=>r.stages.length).length,
  travelled:rows.reduce((n,r)=>n+r.parked.meters,0),turning:rows.filter(r=>r.stages.length||r.controls.some(c=>c[1])).length}
writeFileSync(out+'/report.json',JSON.stringify({summary,rows,failed}))
console.log(summary)
assert.equal(failed.length,0)

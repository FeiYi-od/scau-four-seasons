// SPDX-License-Identifier: MIT
// The goal of an on-foot route is a boarding position. The nominal body
// centre and the nearest outdoor road cell are not useful substitutes.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {look,dist,plane} from '../../src/kernel/math'
import type {Vec} from '../../src/content/schema'

await ready()
const home=process.env.QA_OUT??'local/directions'
mkdirSync(home,{recursive:true})
// --natural keeps the player's last walking heading. At 90 simulation
// ticks/sec a cadence of 3 and 8 models 30 and 11.25 input frames/sec.
const natural=process.argv.includes('--natural')
const cadence=Number(process.argv.find(s=>s.startsWith('--cadence='))?.split('=')[1]??3)
assert.ok(Number.isSafeInteger(cadence)&&cadence>=1&&cadence<=30,'invalid --cadence')
const def=compile(loadSources('campus'),'campus')
const w=new World(def,true),walk=natural||process.argv.includes('--walk'),tests=process.argv.slice(2).filter(k=>!k.startsWith('--'))
const units=['stock','commuter','coach-parked','street-parked'].flatMap(name=>JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8')).units) as
  {id:string;key:string;entry:Vec;approach:Vec;p:Vec}[]
const sample=units.filter(u=>!tests.length||tests.includes(u.key))
assert.ok(sample.length)
const records=[]
function walkToBay(u:typeof sample[number],points:Vec[]){
  const trail=def.paths.find(p=>p.destination===u.id)?.points??w.defs.get(u.id)!.ride!.access?.trail
  assert.ok(trail?.length)
  let index=points.length-1
  while(index>=0&&dist(points[index],trail[0])>=.1)index--
  assert.ok(index>=0,'street node missing from directions '+u.id)
  const start:Vec=[...points[index]],legs=points.slice(index+1)
  // The road planner samples pavement height. Start on the controller skin.
  start[1]+=.016
  assert.ok(legs.length)
  w.run({type:'debug.pose',p:start,yaw:look(start,legs[0])},'debug')
  w.advance(8)
  w.run({type:'mark',id:u.id})
  let walked=0,peak=0
  const issues=new Set<string>()
  for(const [i,goal] of legs.entries()){
    const last=i===legs.length-1,cap=150+Math.ceil(dist(w.actor.p,goal)*68)
    let j=0
    for(;j<cap&&plane(w.actor.p,goal)>(last?.08:.145);j++){
      const from=[...w.actor.p] as Vec
      if(!(j%cadence)){
        w.request({type:'look',yaw:look(from,goal),pitch:-.12})
        w.request({type:'move',forward:Math.min(1,1.42*plane(from,goal)+(last?.11:.39)),right:0})
      }
      for(const e of w.step())if(['actor.blocked','actor.recovered','actor.travelled'].includes(e.type))issues.add(e.type+' '+e.target)
      const step=dist(from,w.actor.p)
      walked+=step;peak=Math.max(peak,step)
      if(!w.actor.grounded)issues.add('airborne')
    }
    if(j===cap){issues.add('stuck on leg '+i);break}
    if(Math.abs(w.actor.p[1]-goal[1])>.24)issues.add('wrong floor')
  }
  w.run({type:'move',forward:0,right:0});w.advance(15)
  const error=dist(w.actor.p,u.approach)
  if(!natural)w.run({type:'look',yaw:look(w.actor.p,u.p),pitch:-.37})
  const arrived=w.actor.destination===null
  const yaw=w.actor.yaw,selected=w.focus()?.id
  if(selected!==u.id)issues.add('focus')
  if(!arrived)issues.add('late arrival')
  w.run({type:'use'})
  const mount=w.actor.transition
  if(mount?.kind==='mount'&&mount.host===u.id){
    w.advance(mount.duration+1)
    if(w.actor.riding!==u.id)issues.add('mount reversed')
  }else issues.add('wrong use')
  const trace={start,legs:legs.length,walked,peak,error,arrived,natural,cadence,yaw,selected,mounted:w.actor.riding,issues:[...issues]}
  if(issues.size||peak>.26||error>.17)console.log(u.key,JSON.stringify(trace))
  return trace
}
try{
  w.advance(12)
  const plaza:[number,number,number]=[...w.actor.p]
  const before=w.save(),loads=w.physics.stream?.loads
  const plans=sample.map(u=>w.space.route({id:u.id},'walk',plaza))
  assert.equal(w.physics.stream?.loads,loads,'Map preview loaded collision pages')
  assert.deepEqual(w.save(),before,'Map preview edited simulation state')
  const base=w.save()
  for(const [i,u] of sample.entries()){
    if(walk)w.load(base)
    const plan=plans[i]
    const {arrival,reachable,distance,approach,via,blocked}=plan
    const error=arrival?dist(arrival,u.approach):null
    const last=arrival?plane(arrival,u.p):null
    const start=w.space.route({id:u.id},'walk',u.entry)
    const end=start.arrival
    let selected='',failure=''
    if(end){
      w.run({type:'debug.pose',p:end,yaw:look(end,u.p),pitch:-.33},'debug')
      w.advance(14)
      selected=w.focus()?.id??''
      const board=w.boarding(u.id)
      failure=typeof board==='string'?board:''
    }
    const trace=walk&&error!==null&&error<.16?walkToBay(u,plan.points):undefined
    const record={trace,id:u.id,reachable,distance,approach,via,blocked,error,last,selected,failure,
      direct:!!end&&dist(end,u.approach)<.16,near:!!end&&plane(end,u.p)>.48,arrival,
      from:plan.points.slice(-4)}
    records.push(record)
  }
}finally{w.dispose()}
writeFileSync(home+'/directions.json',JSON.stringify(records,null,2))
const rows=records
const stat=(fn:(r:typeof rows[number])=>boolean)=>rows.filter(fn).length
console.log('Units',records.length,'via campus',stat(r=>r.reachable),'to bay',stat(r=>r.error!==null&&r.error<.16),
  'from entry',stat(r=>r.direct),'clear',stat(r=>r.near),'focus',stat(r=>r.selected===r.id),'boarding',stat(r=>r.near&&!r.failure))
if(walk)console.log('Natural heading',natural,'ticks/input',cadence,'on arrival',stat(r=>r.trace?.selected===r.id),
  'completed mounts',stat(r=>r.trace?.mounted===r.id))
if(!process.env.OBSERVE){
  assert.equal(stat(r=>r.error!==null&&r.error<.16),records.length)
  if(walk)assert.equal(stat(r=>!!r.trace&&!r.trace.issues.length&&r.trace.peak<.26&&r.trace.error<.17),records.length)
  assert.equal(stat(r=>r.near&&r.direct&&!r.failure&&r.selected===r.id),records.length)
}

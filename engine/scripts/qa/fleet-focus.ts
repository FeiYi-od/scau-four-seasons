// SPDX-License-Identifier: MIT
// Independent of the route pilot. Stand on the other side, between rows,
// in front of each wheel and at the doors, then use the ordinary E action.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {delta,dist,dot,forward,look,plane,right,vadd} from '../../src/kernel/math'
import {toVehicle,vehicleFoot} from '../../src/systems/riding'
import {interactAt} from '../../src/systems/cabin'
import {coachTree} from './coach-tree'

await ready()
const home=process.env.QA_OUT??'local/fleet-focus'
mkdirSync(home,{recursive:true})
const world=new World(compile(loadSources('campus'),'campus'),true),physics=world.physics
type Unit={id:string;key:string;p:Vec;approach:Vec;entry:Vec;asset:string}
const selected=process.argv.slice(2)
const units:Unit[]=['stock','commuter','coach-parked','street-parked'].flatMap(name=>
  JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8')).units)
  .filter(u=>!selected.length||selected.includes(u.key)||selected.includes(u.id))
assert(units.length)
const rows:object[]=[],failures:string[]=[],controls:object[]=[]
let available=0,blocked=0,selections=0,opposite=0,aim10=0,aim20=0,occluded=0,skipped=0,loading=0
const fresh:number[]=[],idle:number[]=[]
const time=(samples:number[])=>{
  const start=performance.now(),id=world.focus()?.id
  samples.push(performance.now()-start)
  return id
}
const ms=(samples:number[])=>[.5,.95,.99].map(q=>+samples.sort((a,b)=>a-b)[Math.floor(q*samples.length)]?.toFixed(4))
const pose=(p:Vec,yaw:number,pitch:number)=>world.run({type:'debug.pose',p,yaw,pitch},'debug')
const turn=(yaw:number,pitch:number)=>world.run({type:'look',yaw,pitch},'player')
const pick=()=>{
  const e=world.focus(),slot=world.seatChoice()
  return world.chooseSeat(e,slot?.seat)?slot!.seat.slot:e?.id
}
try{
  world.advance(12)
  for(const u of units){
    const id=u.id,e=world.defs.get(id)!,s=e.ride!,v=world.state.vehicles[id]
    assert(e.body?.shape==='box'&&e.view?.asset===u.asset,id)
    const origin=vehicleFoot(world.position(id),s,v.yaw,v.pitch,v.roll)
    assert(dist(origin,u.p)<.001,id+' original registration drifted')
    const seat=vadd(origin,toVehicle(s.seat,v.yaw,v.pitch,v.roll))
    const rel=delta(u.approach,u.p),lateral=dot(rel,right(v.yaw)),along=dot(rel,forward(v.yaw))
    const point=(x:number,z:number)=>vadd(u.p,toVehicle([x,0,z],v.yaw,0))
    const x=Math.sign(lateral)*(e.body.size[0]*.5+.45)
    // Local z is negative in the forward direction. Reflect the visitor
    // across the centreline and keep their longitudinal station.
    const stations:[string,Vec][]=[['approach',u.approach],['entry',u.entry],['other',point(-lateral,-along)],
      ['side',point(x,0)],['side-o',point(-x,0)]]
    for(const m of [1,-1])for(const z of [-1,1])
      stations.push(['diag'+(m>0?'':'-o')+(z>0?'-rear':'-front'),point(x*m+.18*m*Math.sign(lateral),(s.cabin?.63:1.02)*z)])
    for(const z of [1,-1])stations.push(['end-'+(z>0?'rear':'front'),point(0,(e.body.size[2]*.5+.91)*z)])
    physics.refresh(u.p);physics.ensure(u.p)
    for(const [key,q] of stations){
      const label=id+' '+key
      const reject=(reason:string)=>{
        rows.push({id,key,q,invalid:reason});skipped++
        if(key==='approach')failures.push(label+' '+reason)
      }
      const floor=physics.support(q,.4,.44)
      if(!floor){reject('no-floor');continue}
      const p:Vec=[q[0],floor.y+.016,q[2]]
      const obstruction=physics.standBlocker(p,['player'])
      if(obstruction){reject(obstruction);continue}
      pose(p,look(p,u.p),-.17);world.advance(5)
      const a=world.actor
      if(!a.grounded||plane(a.p,p)>.1){reject('no-footing');continue}
      const target=s.cabin?interactAt(origin,s,v,a.p):seat
      const yaw=look(a.p,target),pitch=Math.max(-1.25,Math.atan2(target[1]-world.eye[1],plane(a.p,target)))
      const center=pick()
      const offsets=[-.34,-.17,.17,.34].map(rad=>{turn(yaw+rad,pitch);return pick()})
      turn(yaw,pitch)
      const at:Vec=[...a.p],ray=physics.cast(world.eye,target,.012,['player',id])
      const before=physics.stream?.loads??0,seq=world.events.seq
      const focus=time(fresh)
      assert.equal(time(idle),focus)
      const choice=pick(),plan=world.boarding(id)
      loading+=(physics.stream?.loads??0)-before
      assert.equal(world.events.seq,seq)
      const record={id,key,asset:u.asset,cabin:!!s.cabin,at,yaw,pitch,target,body:u.p,name:e.name,center,offsets,focus,choice,
        obstruction:ray?.id,plan:typeof plan==='string'?plan:'ok'}
      if(ray){occluded++;rows.push(record);continue}
      if(record.plan!=='ok'&&record.plan!=='boarding-blocked'){reject(record.plan);continue}
      selections++
      const events=world.run({type:'use'},'player')
      const used=world.actor.transition?.host
      const reason=events.find(e=>e.type==='command.rejected')?.data?.reason
      rows.push({...record,used,reason})
      if(record.plan==='ok'){
        available++
        if(key==='other')opposite++
        if(offsets[1]===id&&offsets[2]===id)aim10++
        if(offsets[0]===id&&offsets[3]===id)aim20++
        if(used!==id||choice!==id||center!==id)failures.push(label+' center='+center+' prompt='+choice+' used='+used+' '+reason)
      }else{
        blocked++
        if(focus||used||reason!=='boarding-blocked')failures.push(label+' blocked, prompt='+focus+' used='+used+' '+reason)
      }
      if(world.actor.transition){world.run({type:'cancel'},'player');world.advance(2)}
      assert(!world.actor.transition&&!world.actor.riding,label+' unable to cancel')
    }
  }
  if(!selected.length)controls.push(...coachTree(world))
}finally{world.dispose()}
const summary={vehicles:units.length,stations:rows.length,selections,available,opposite,aim10,aim20,blocked,occluded,skipped,
  loadedByQuery:loading,msP50_P95_P99:{focus:ms(fresh),unchanged:ms(idle)},failures}
writeFileSync(home+'/focus.json',JSON.stringify({summary,rows,controls},null,2))
console.log(JSON.stringify(summary,null,2))
if(!process.env.OBSERVE){
  assert.equal(loading,0)
  assert.equal(failures.length,0)
  assert(available>=units.length)
  if(!selected.length)assert(available>=units.length*6&&opposite>0&&blocked>0&&occluded>0)
}

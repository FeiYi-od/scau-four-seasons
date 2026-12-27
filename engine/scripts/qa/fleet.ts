// SPDX-License-Identifier: MIT
// Each fixture starts the actor outside the selected bike. No vehicle is
// teleported. Approach, generic use, mount, throttle, exit and coasting run
// through the same public commands as keyboard or touch. Test one parked
// position per fresh world; all the other parked units remain present.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {strict as assert} from 'node:assert'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {look,plane,dist} from '../../src/kernel/math'
import {vehicleFoot} from '../../src/systems/riding'
import {designs} from './vehicle-designs'
import {garageFleet} from '../../src/adapters/arenaGarage'

await ready()
const def=compile(loadSources('campus'),'campus')
const units=['stock','commuter','coach-parked','street-parked','depot'].flatMap(group=>JSON.parse(readFileSync('content/vehicles/'+group+'.json','utf8')).units) as {id:string;key:string;p:Vec;entry:Vec;approach:Vec;exit:number;asset:string}[]
for(const {id,p,access,asset} of garageFleet())
  units.push({id,key:id.slice(6),p,asset,entry:access.entry,approach:access.stand,exit:1})
const out=process.env.QA_OUT||'local/fleet'
mkdirSync(out,{recursive:true})
const compact=Boolean(process.env.DIRECT),quick=Boolean(process.env.QUICK)
const results=[],started=performance.now()
console.log('catalog',def.entities.filter(e=>e.ride).length,'designs',designs(def.entities).length)
assert.equal(def.entities.filter(e=>e.tags?.includes('shared')).length,units.length)
const targets=units.filter(u=>process.argv.length<3||process.argv.slice(2).includes(u.key))
for(const u of targets){
  const w=new World(def,true)
  const here=u.id
  let focus='',near=0,path=0,away=0,launch=0,exitPlanMs=0,reason='',foot:Vec=[0,0,0]
  try{
    const start=compact?u.approach:u.entry??u.approach,range=plane(start,u.approach)
    const prior=w.position(here),v=w.state.vehicles[here]
    assert(dist(vehicleFoot(prior,w.defs.get(here)!.ride!,v.yaw,v.pitch),u.p)<.001)
    const yaw=range>.14?look(start,u.approach):look(start,u.p)
    w.run({type:'debug.pose',p:start,yaw},'debug');w.advance(6)
    if(range>.14){
      w.run({type:'move',forward:.58,right:0})
      for(let step=0;step<Math.max(95,Math.ceil(range*70))&&plane(w.actor.p,u.approach)>.13;step++)w.step()
      w.run({type:'move',forward:0,right:0});w.advance(12)
    }
    foot=[...w.actor.p]
    near=plane(w.actor.p,u.approach)
    path=plane(w.actor.p,start)
    w.run({type:'look',yaw:look(foot,u.p),pitch:-.37})
    focus=w.focus()?.id??''
    const plan=w.boarding(here)
    if(focus!==here)reason='focus'
    else if(typeof plan==='string')reason=plan
    else if(!quick){
      const ev=w.run({type:'use'})
      if(!w.actor.transition)throw Error('mount '+JSON.stringify(ev.at(-1)))
      w.advance(plan.duration+2)
      assert.equal(w.actor.riding,here)
      const seat:Vec=[...w.actor.p]
      w.run({type:'move',forward:u.exit,right:0})
      for(let t=0;t<162&&plane(w.actor.p,seat)<1.45;t+=4)w.advance(4)
      away=plane(w.actor.p,seat);launch=w.state.vehicles[here].speed
      if(away<1.4)reason='drive'
      if(!w.physics.fleet.near(w.position(here),2).some(e=>e.id===here))reason='index'
      const at=performance.now()
      const exit=w.run({type:'use'}).find(e=>e.type==='command.rejected')
      exitPlanMs=performance.now()-at
      if(exit)reason=reason||'exit-'+exit.data?.reason
      if(!reason){
        if(process.env.TRACE){
          const frames=[]
          for(let i=0;i<244;i++){
            const t=w.actor.transition
            const events=w.step().filter(e=>/block|cancel|dismount|impact/.test(e.type))
            if(i%6===0||events.length)frames.push({i,index:t?.index,side:t?.side,p:w.actor.p,walk:t?.walk,events})
          }
          writeFileSync(out+'/'+here+'.trace.json',JSON.stringify(frames))
        }else w.advance(244)
        assert(!w.actor.riding&&!w.actor.transition,w.actor.transition?'still transferring':'exit reversed')
        // A bicycle's freewheel can roll for over ten seconds on a gentle
        // descent. Observe the physical stop without applying the brakes.
        for(let n=0;n<(w.defs.get(here)?.ride?.cabin?80:v.crank!==undefined?40:18)&&v.coast;n++)w.advance(30)
        assert(w.physics.fleet.displaced.has(here),'still at origin')
        assert(!w.state.vehicles[here].coast,'still moving '+v.speed.toFixed(3))
        assert(w.state.vehicles[here].odometer>1.4,'odometer '+v.odometer.toFixed(3))
        // A released bike may actually hit another frame. A parked
        // neighbour may NEVER move without a contact chain back to it.
        const touched=new Set([here])
        for(const e of w.events.since(0).events)if(e.type==='vehicle.displaced'){
          assert.ok(e.target&&touched.has(e.target)&&Number(e.data?.impulse)>0,'unrelated contact')
          touched.add(e.subject)
        }
        for(const e of w.rides)if(w.state.vehicles[e.id].odometer>0)
          assert.ok(touched.has(e.id),'moved without a contact '+e.id)
      }
    }
  }catch(e){reason=(e as Error).message.slice(0,90)}
  finally{w.dispose()}
  results.push({id:here,asset:u.asset,ok:!reason,reason,focus,near,foot,path,away,launch,exitPlanMs})
  if(reason)console.log(here,reason,focus,near.toFixed(2),away.toFixed(2))
  if(results.length%25===0)console.log('checked',results.length,'of',targets.length)
}
const elapsed=performance.now()-started,failed=results.filter(r=>!r.ok)
writeFileSync(out+'/fleet.json',JSON.stringify({world:def.version,compact,quick,elapsed,failed:failed.length,results},null,2))
console.log(results.length,'tested,',failed.length,'failed',Math.round(elapsed),'ms')
assert(targets.length>0)
assert.equal(failed.length,0)

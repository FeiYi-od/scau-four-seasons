// SPDX-License-Identifier: MIT
// Cross both curbs in both directions and follow the first and last lanes.
// Run the ordinary Rapier world and controls, including summon and dismount.
import assert from 'node:assert/strict'
import {compile} from '../../../src/content/compiler'
import {loadSources} from '../../../src/content/load'
import {isField,worldPoint} from '../../../src/content/pitch'
import {surfaceFor} from '../../../src/content/surface'
import type {Vec} from '../../../src/content/schema'
import {look,plane} from '../../../src/kernel/math'
import {ready} from '../../../src/kernel/physics'
import type {Cmd} from '../../../src/kernel/protocol'
import {World} from '../../../src/kernel/world'
import {driver} from '../../qa/path-driver'

await ready()
const d=compile(loadSources('campus'),'campus'),s=surfaceFor(d)!,field=d.entities.find(isField)!
const run=(name:string,path:Vec[],id:string)=>{
  const w=new World(d,true),a=w.actor
  let moving=false,air=0,step=0,ticks=0,distance=0
  const advance=(n:number)=>{
    for(let i=0;i<n;i++){
      const p=[...a.p] as Vec,batch=w.step()
      for(const e of batch)assert(!['command.rejected','actor.recovered','transfer.cancelled','vehicle.impact'].includes(e.type),JSON.stringify(e))
      if(!moving)continue
      if(id)assert.equal(a.riding,id)
      if(id?w.state.vehicles[id].axles?.air:!a.grounded)air++
      step=Math.max(step,Math.abs(p[1]-a.p[1]))
      distance+=plane(p,a.p)
      ticks++
    }
  }
  const go=(cmd:Cmd,n=1)=>{w.request(cmd,'agent');advance(n)}
  const {walk,rideTo}=driver(w,id,go)
  try{
    go({type:'visit',p:path[0],yaw:look(path[0],path[1])},12)
    if(id){
      go({type:'summon',id},12)
      go({type:'ride',id})
      advance(a.transition!.duration+12)
      assert.equal(a.riding,id)
    }
    moving=true
    if(id)rideTo(path)
    else walk(path)
    moving=false
    const end=plane(a.p,path.at(-1)!)
    assert(end<(id?1.3:.14))
    const metres=id?w.state.vehicles[id].odometer:distance
    if(id){
      go({type:'dismount'})
      advance((a.transition?.duration??0)+16)
      assert.equal(a.riding,null)
    }
    assert(a.grounded)
    console.log(JSON.stringify({name,mode:id||'walk',ticks,air,metres:+metres.toFixed(2),maxStep:+step.toFixed(4),end:+end.toFixed(3)}))
    assert.equal(air,0)
    assert(step<.045)
  }catch(e){console.error({name,id,player:a.p});throw e}
  finally{w.dispose()}
}
for(const side of [-1,1]){
  const name=side<0?'north':'south'
  const at=(angle:number,r:number)=>{
    const p=worldPoint(field,[r*Math.sin(angle),0,side*(42.195+r*Math.cos(angle))])
    p[1]=s.height(p[0],p[2])
    return p
  }
  const across=Array.from({length:13},(_,i)=>at(.255,29+20*i/12))
  const arc=(r:number)=>Array.from({length:31},(_,i)=>at(-.56+.04*i,r))
  for(const id of ['','fleet.blue','fleet.cycle']){
    run(name+'.out',across,id)
    run(name+'.in',across.slice().reverse(),id)
    run(name+'.inner',arc(37.11),id)
    run(name+'.outer',arc(45.65),id)
  }
}

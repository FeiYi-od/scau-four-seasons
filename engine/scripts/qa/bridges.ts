// SPDX-License-Identifier: MIT
/** The only travel command is to the start bank, no debug poses. */
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {look,plane,clamp,wave} from '../../src/kernel/math'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
await ready()
const def=compile(loadSources('campus'),'campus')
const out=process.env.QA_OUT||'local/runs'
mkdirSync(out,{recursive:true})
const results=[]
for(const pair of [['south','north'],['west','east']]){
  for(const [from,to] of [pair,pair.slice().reverse()]){
    const start='campus.'+from+'-link',end='campus.'+to+'-link'
    for(const id of ['fleet.blue','fleet.yellow']){
      const w=new World(def),a=w.actor,s=w.state,v=s.vehicles[id],goal=w.position(end)
      const shots=[],errors:unknown[]=[]
      w.events.subscribe(batch=>{
        for(const e of batch)if(['actor.blocked','actor.recovered','vehicle.impact','command.rejected'].includes(e.type))errors.push(e)
      })
      try{
        w.run({type:'travel',id:start},'agent');w.advance(18)
        w.run({type:'summon',id},'agent')
        const mount=w.run({type:'ride',id},'agent')
        assert(a.transition,JSON.stringify(mount))
        w.advance(a.transition.duration)
        assert.equal(a.riding,id)
        for(let i=0;i<340;i++){
          const d=plane(a.p,goal)
          if(d<.1+v.speed*v.speed/15.3)break
          const err=wave(look(a.p,goal)-v.yaw)
          w.request({type:'move',forward:.71,right:clamp(-3*err,-1,1)},'agent')
          for(let j=0;j<5;j++){
            w.step()
          }
          shots.push([s.tick,...a.p,v.yaw,v.speed,v.pitch])
          if(i>10&&Math.abs(v.speed)<.001)break
        }
        w.request({type:'move',forward:0,right:0,brake:true},'agent')
        for(let i=0;i<91;i++){
          w.step()
          if(i%4===0)shots.push([s.tick,...a.p,v.yaw,v.speed,v.pitch])
        }
        const gap=plane(a.p,goal)
        w.run({type:'dismount'},'agent');w.advance(w.actor.transition!.duration+2)
        const result={start,end,id,gap,distance:v.odometer,shots,errors,grounded:a.grounded,riding:a.riding}
        results.push(result)
        writeFileSync(out+'/bridge-'+from+'-'+id+'.recording.json',JSON.stringify(w.recording))
        console.log(start,id,gap.toFixed(3),v.odometer.toFixed(2),errors.length,a.grounded,a.riding)
        if(errors.length)console.log(errors.slice(0,3))
        assert(gap<.42&&a.grounded&&!a.riding&&!a.transition&&errors.length===0)
      }catch(e){process.exitCode=1;console.error(start,id,String(e).slice(0,370))}
      finally{w.dispose()}
    }
  }
}
writeFileSync(out+'/bridges.json',JSON.stringify(results))

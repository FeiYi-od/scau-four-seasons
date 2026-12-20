// SPDX-License-Identifier: MIT
/** Sweep foot travel outwards from every authored site entrance, room,
 * terrace and landing. A physical wall is fine. A recovery warp is not. */
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {plane} from '../../src/kernel/math'
import {mkdirSync,writeFileSync} from 'node:fs'
await ready()
const def=compile(loadSources('campus'),'campus'),w=new World(def)
const out=process.env.QA_OUT??'local/runs'
mkdirSync(out,{recursive:true})
const results=[],failures=[]
const sites=def.entities.filter(e=>e.anchor?.travel&&/^campus\.(xy|hs|js)\./.test(e.id))
const directions=Array.from({length:16},(_,i)=>22.5*i)
try{
  for(const e of sites){
    w.run({type:'move',forward:0,right:0})
    w.run({type:'travel',id:e.id})
    w.advance(38)
    if(plane(w.actor.p,e.p)>.8)throw Error('Bad spawn '+e.id)
    const base=w.save()
    let count=0
    for(const dir of e.id==='campus.xy.fan'?[...directions,177]:directions){
      w.load(structuredClone(base))
      w.request({type:'look',yaw:Math.PI*dir/180,pitch:-.09})
      w.request({type:'move',forward:1,right:0,sprint:true})
      let min=w.actor.p[1],max=min,metres=0,steps=0,contact='',fault='',last=0
      for(;steps<770;steps++){
        const start=w.actor.p,facts=w.step(),p=w.actor.p
        min=Math.min(min,p[1]);max=Math.max(max,p[1])
        metres+=plane(start,p)
        for(const f of facts){
          if(f.type==='actor.blocked')contact=f.target??''
          if(f.type==='actor.recovered'||f.type==='command.rejected')fault=f.type
        }
        if(p[1]<-11)fault='underworld'
        if(fault)break
        if(plane(start,p)>.003||!w.actor.grounded)last=steps
        if(steps-last>90)break
      }
      const result={id:e.id,dir,min,max,metres,steps,contact,at:w.actor.p,fault}
      results.push(result)
      if(fault){failures.push(result);console.error(result)}
      else count++
    }
    console.log(e.id,count,'trajectories OK')
  }
}finally{w.dispose()}
writeFileSync(out+'/sites.json',JSON.stringify(results,null,2))
console.log(sites.length,'anchors',results.length,'sprints',Math.round(results.reduce((s,x)=>s+x.metres,0)),'m',failures.length,'faults')
if(sites.length<21||failures.length)process.exitCode=1

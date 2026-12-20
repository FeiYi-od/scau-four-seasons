// SPDX-License-Identifier: MIT
/** Entrances only use travel once. All other motion is through normal walk
 * commands. Stop at the first missed storey or obstacle, never warp past it. */
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {clamp,look,plane,dist} from '../../src/kernel/math'
import type {Vec} from '../../src/content/schema'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
type Course={id:string;branches:Record<string,Vec[]>;approach:Vec[]}
const routes=JSON.parse(readFileSync('content/campus/corridors.json','utf8')) as Course[]
await ready()
const def=compile(loadSources('campus'),'campus')
const output=process.env.QA_OUT??'local/runs'
mkdirSync(output,{recursive:true})
const results=[]
const keys=process.argv.slice(2)
for(const site of routes){
  const start=Object.keys(site.branches)[0]
  for(const [target,corridor] of Object.entries(site.branches)){
    if(keys.length&&!keys.some(k=>target.includes(k)))continue
    const w=new World(def),a=w.actor
    const stats={target,from:start,passed:false,stage:'approach',at:[] as number[],goal:[] as number[],error:'',
      ticks:0,min:100,max:-100,walked:0,peak:0,samples:[] as number[][],blockage:[] as unknown[]}
    const step=(steps:number)=>{
      for(let i=0;i<steps;i++){
        const p=a.p,t=performance.now()
        const facts=w.step()
        stats.peak=Math.max(stats.peak,performance.now()-t)
        stats.ticks++;stats.walked+=dist(p,a.p)
        stats.min=Math.min(stats.min,a.p[1]);stats.max=Math.max(stats.max,a.p[1])
        if(w.state.tick%12===0)stats.samples.push([w.state.tick,...a.p])
        for(const e of facts){
          if(e.type==='actor.blocked'&&stats.blockage.length<20)stats.blockage.push(e)
          if(e.type==='actor.recovered'||e.type==='command.rejected')throw Error(e.type)
        }
      }
    }
    const walk=(pt:Vec,i:number)=>{
      stats.goal=pt
      let last=Infinity,n=0
      for(let j=0;j<450;j++){
        const d=plane(a.p,pt)
        if(d<.09&&Math.abs(a.p[1]-pt[1])<.245)return
        if(d<last-.009){last=d;n=0}
        if(++n>16||Math.abs(a.p[1]-pt[1])>d*1.1+.7)throw Error('segment '+i+' blocked')
        w.request({type:'look',yaw:look(a.p,pt),pitch:-.135},'agent')
        w.request({type:'move',forward:clamp(d*1.45,.19,1),right:0},'agent')
        step(4)
      }
      throw Error('timeout '+i)
    }
    const stop=()=>{w.request({type:'move',forward:0,right:0},'agent');step(25)}
    try{
      w.request({type:'travel',id:start},'agent')
      w.step()
      step(24)
      if(target===start){
        site.approach.slice().reverse().forEach(walk)
        stop()
        site.approach.forEach(walk)
      }
      stats.stage='in'
      corridor.forEach(walk)
      walk(w.position(target),corridor.length);stop()
      if(dist(a.p,w.position(target))>.23||!a.grounded)throw Error('bad landing')
      stats.stage='out'
      corridor.slice().reverse().forEach(walk)
      walk(w.position(start),corridor.length);stop()
      if(dist(a.p,w.position(start))>.23||!a.grounded)throw Error('bad return')
      stats.passed=true
    }catch(error){
      stats.error=String(error)
      process.exitCode=1
    }finally{
      stats.at=a.p
      writeFileSync(output+'/'+target+'.recording.json',JSON.stringify(w.recording))
      writeFileSync(output+'/'+target+'.json',JSON.stringify(stats))
      results.push(stats)
      console.log(target,stats.passed?'PASS':'FAIL',stats.stage,stats.ticks,Math.round(stats.walked)+'m',
        stats.error,stats.at.map(x=>+x.toFixed(3)),stats.goal,stats.blockage.at(-1))
      w.dispose()
    }
  }
}
console.log('Pass',results.filter(r=>r.passed).length,'/',results.length)

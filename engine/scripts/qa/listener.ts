// SPDX-License-Identifier: MIT
// Probe the live map without mounting new contact pages. Events marked
// remote are fixtures at the real parking coordinates for builds in which
// the phone app has not yet been installed.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {Hearing} from '../../src/systems/hearing'
import {ambience,cueFor} from '../../src/systems/acoustics'

await ready()
const folder=resolve(process.env.QA_OUT??'local/runs/soundscape')
mkdirSync(folder,{recursive:true})
const w=new World(compile(loadSources('campus'),'campus'))
const points=['plaza','westWalk','north','lobby','court','east'].map(x=>'arena.point.'+x)
points.push('campus.xy.dining','campus.xy.lake','campus.lake','campus.east-link')
const read=new Hearing()
function stats(raw:number[]){
  const values=[...raw].sort((a,b)=>a-b)
  return {median:values[values.length>>1],p95:values[Math.floor(values.length*.95)]}
}
function profile(call:()=>void,count:number){
  const times=[]
  for(let i=-4;i<32;i++){
    const start=performance.now()
    for(let j=0;j<count;j++)call()
    if(i>=0)times.push((performance.now()-start)/count)
  }
  return stats(times)
}
try{
  w.advance(90)
  const fixtures=points.map(id=>{
    w.run({type:'travel',id});w.advance(53)
    const baseline=w.save(),stream=w.physics.stream!.stats
    const bed=ambience(w,read.read(w)),probes=read.probes
    const raw=profile(()=>ambience(w),400)
    const hot=profile(()=>ambience(w,read.read(w)),400)
    const probe=profile(()=>ambience(w,new Hearing().read(w)),3)
    const bell=cueFor(w,{id:123,tick:9,subject:'fleet.blue',origin:'player',type:'vehicle.bell',
      data:{remote:true,at:w.position('fleet.blue')}})
    assert.equal(read.probes,probes)
    assert.deepEqual(w.physics.stream!.stats,stream)
    assert.deepEqual(w.save(),baseline)
    return {id,at:w.eye,bed,bell,ms:{raw,hot,probe}}
  })
  const peak=Math.max(...fixtures.map(x=>x.ms.probe.p95))
  const cached=Math.max(...fixtures.map(x=>x.ms.hot.p95))
  console.log('hearing probes, 10 positions, ms per sample, worst p95',peak,'cached',cached)
  writeFileSync(resolve(folder,'listener.json'),JSON.stringify(fixtures,null,2))
}finally{w.dispose()}

// SPDX-License-Identifier: MIT
// Real input audit. A registered future fixture is expected to change the
// measured clearances, so don't make passing through a stone a test invariant.
import {writeFileSync,mkdirSync} from 'node:fs'
import {resolve} from 'node:path'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {look} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import type {Vec} from '../../src/content/schema'
import fittings from '../../src/view/gateFit.json'
import {trace} from './support-tracks'

await ready()
const out=process.env.QA_OUT??'local/gate-fit'
const def=compile(loadSources('campus'),'campus')
const gate='campus.gate',ride=process.env.VEHICLE??'fleet.blue'
const point=trace(def,gate,0,1,1).start
if(!point)throw Error('Gate travel unavailable')
const pairs=[]
for(const [id,x,z] of [...fittings.bases.map(([,,id,,x,z])=>[id,x,z]),
  [819769,-138.2046,554.69],[828517,-130.782,554.53]]){
  const target:Vec=[x,0,z]
  const heading=look(point,target)*180/Math.PI
  for(const mounted of [false,true]){
    const dx=x-point[0],dz=z-point[2],d=Math.hypot(dx,dz)
    let angle=heading
    if(mounted){
      // Measure where the current vehicle actually appeared relative to
      // the travel anchor. Steer a separate run passing closer to the axis.
      const probe=trace(def,gate,angle,1,1,ride)
      if(probe.start&&probe.heading!==undefined){
        const theta=probe.heading*Math.PI/180
        const offset=(point[0]-probe.start[0])*Math.cos(theta)+(probe.start[2]-point[2])*Math.sin(theta)
        if(Math.abs(offset)<d)angle-=Math.asin(offset/d)*180/Math.PI
      }
    }
    const track=trace(def,gate,angle,145,1,mounted?ride:undefined)
    const near=track.samples.map(s=>({tick:s.tick,part:s.part,d:Math.hypot(s.p[0]-x,s.p[2]-z)}))
      .sort((a,b)=>a.d-b.d)[0]
    pairs.push({source:id,x,z,near,track})
    console.log(id,mounted?ride:'walk',near?.d.toFixed(3),track.outcome??'ok',track.events.map(e=>e.type))
  }
}
mkdirSync(out,{recursive:true})
writeFileSync(resolve(out,'fittings.json'),JSON.stringify({version:def.version,pairs})+'\n')

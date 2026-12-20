// SPDX-License-Identifier: MIT
/** Regression points from the signed WSP faces of the outer terraces. */
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {mkdirSync,writeFileSync} from 'node:fs'
import type {Vec} from '../../src/content/schema'

const xy='317102401',hs='613986275',hall='1492101746'
const points:[string,Vec,number][]=[
 [xy,[-1166.87956,7.138,-496.893],-Math.PI/2],
 [xy,[-1157.06218,7.138,-487.07405],0],
 [xy,[-1179.53593,7.138,-510.15153],-Math.PI/2],
 [hs,[-1100.30255,17.4,-397.12915],-Math.PI/2],
 [hs,[-1081.52783,17.4,-372.06184],-Math.PI/2],
 [hs,[-1088.34487,20.9,-397.50917],0],
 [hs,[-1088.77586,20.9,-397.11417],-Math.PI/2],
 [hs,[-1070.0003,20.9,-372.04746],-Math.PI/2],
 [hall,[-67.8855,1.566176,507.17367],0],
 [hall,[-68.288667,1.525833,506.877667],0]
]
await ready()
const def=compile(loadSources('campus'),'campus'),s=surfaceFor(def)!
const out=process.env.QA_OUT??'local/roofs'
mkdirSync(out,{recursive:true})
const w=new World(def,true),a=w.actor,results=[]
try{
 for(const [key,p,yaw] of points){
  w.run({type:'debug.pose',p:[p[0],p[1]+1.2,p[2]],yaw,pitch:-.1},'debug')
  w.advance(120)
  const spot:Vec=[...a.p]
  const supported=()=>{
   const id=w.physics.support(a.p)?.id
   const surface=s.levels(a.p[0],a.p[2]).find(q=>q.id===id)
   return a.grounded&&!!surface&&Math.abs(surface.y-a.p[1])<.035&&
     s.layers?.source(id??'')?.component?.host==='campus.plot.'+key
  }
  const landed=supported()&&Math.abs(a.p[1]-p[1])<.035
  w.run({type:'move',forward:1,right:0})
  w.advance(20)
  w.run({type:'move',forward:0,right:0})
  w.advance(36)
  const distance=Math.hypot(a.p[0]-spot[0],a.p[2]-spot[2])
  const walked=supported()&&distance>.42
  results.push({key,p,yaw,spot,landed,distance,walked,end:[...a.p],support:w.physics.support(a.p)?.id})
  console.log(key,p,landed,walked,distance.toFixed(2),a.p[1].toFixed(3))
 }
 writeFileSync(out+'/decks.json',JSON.stringify({version:def.version,results}))
 assert.equal(results.filter(r=>r.landed&&r.walked).length,points.length)
}finally{w.dispose()}

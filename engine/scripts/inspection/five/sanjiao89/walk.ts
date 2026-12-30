// SPDX-License-Identifier: GPL-3.0-only
// Installed layer only. After one arrival the entire loop is player input.
import assert from 'node:assert/strict'
import {compile} from '../../../../src/content/compiler'
import {loadSources} from '../../../../src/content/load'
import type {Vec} from '../../../../src/content/schema'
import {look,plane} from '../../../../src/kernel/math'
import {ready} from '../../../../src/kernel/physics'
import {World} from '../../../../src/kernel/world'
import site from './site.json'

await ready()
const map=compile(loadSources('campus'),'campus'),w=new World(map)
const station='district.sanjiao89.arrival'
const arrival=site.entry as Vec,street=site.road[0] as Vec
const angle=-88.404*Math.PI/180,s=Math.sin(angle),c=Math.cos(angle)
function local(u:number,v:number,y=1):Vec{
  return [site.p[0]+u*c-v*s,y,site.p[2]-u*s-v*c]
}
const report=(p:Vec)=>p.map(x=>Number(x.toFixed(3)))
let airborne=0,blocked=0,distance=0
function drive(name:string,target:Vec,checkHeight=false){
  let stop=0
  const start=distance
  const budget=150+Math.ceil(plane(w.actor.p,target)*50)
  for(let i=0;i<budget;i++){
    const p=w.actor.p,d=plane(p,target)
    if(stop||d<.045)stop++
    w.request({type:'look',yaw:look(p,target),pitch:-.1})
    w.request({type:'move',forward:stop?0:Math.min(1,d*5),right:0,sprint:false,orient:'travel'})
    for(const e of w.step()){
      assert(!/^(command\.rejected|actor\.(travelled|recovered))$/.test(e.type),name+' '+e.type)
      if(e.type==='actor.blocked'&&++blocked<=3)console.log('blocked',name,e.target,report(w.actor.p))
    }
    distance+=plane(w.actor.p,p)
    if(!w.actor.grounded)airborne++
    if(stop===18)break
  }
  console.log(name,report(w.actor.p),Number((distance-start).toFixed(2))+' m',blocked,'blocked',airborne,'air')
  assert(w.actor.grounded&&plane(w.actor.p,target)<.10,name+' could not reach '+report(target))
  if(checkHeight)assert(Math.abs(w.actor.p[1]-target[1])<.08,name+' foot height')
}
try{
  assert(w.run({type:'travel',id:station}).some(e=>e.type==='actor.travelled'))
  w.advance(60)
  console.log('station',map.version,report(w.actor.p))
  assert(w.actor.grounded&&plane(w.actor.p,arrival)<.05&&Math.abs(w.actor.p[1]-arrival[1])<.08)
  const faces=site.support.map(t=>[0,1,2].map(k=>(t[k]+t[k+3]+t[k+6])/3) as Vec)
  for(const p of faces){
    const hit=w.physics.support(p,.065,.065,['player'])
    assert(hit?.id.includes('five-sanjiao89-floor')&&Math.abs(hit.y-p[1])<.015,
      'support '+report(p)+' '+JSON.stringify(hit))
  }
  console.log('floor and roof centroids',faces.length)
  drive('street',street,true)
  drive('plaza',arrival,true)
  for(const [label,u] of [['door',-.677],['shop',2.90]] as const){
    drive(label+' approach',local(u,-5))
    drive(label+' landing',local(u,-1.25),true)
    if(label==='shop')drive('open bay',local(u,.48,1.193),true)
    else drive('timber door',local(u,-.59),true)
    drive(label+' return',local(u,-5))
    drive('plaza',arrival,true)
  }
  assert.equal(blocked,0)
  assert.equal(airborne,0)
  console.log('round trips',Number(distance.toFixed(2))+' m')
}finally{w.dispose()}

// SPDX-License-Identifier: MIT
// QA_OUT=local/interiors tsx scripts/qa/interior-paths.ts [dorm9 east ts13]
// One normal travel per building. Every leg after that follows the actual
// navigation plan using movement commands, including all return flights.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {isDeepStrictEqual} from 'node:util'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {replay} from '../../src/kernel/replay'
import {clamp,dist,look,plane} from '../../src/kernel/math'

const out=process.env.QA_OUT??'local/interiors-'+Date.now()
const def=compile(loadSources('campus'),'campus')
const tours={
  dorm9:['dorm9.south','dorm9.lobby','dorm9.hall','dorm9.room','dorm9.balcony'],
  east:['east.south','east.landing','east.corridor','east.door','east.room','east.roof'],
  ts13:['campus.ts13','ts13.entry','ts13.aisle']
}
const selected=process.argv.slice(2)
for(const id of selected)assert(Object.hasOwn(tours,id),id)
mkdirSync(out,{recursive:true})
await ready()
for(const [site,stops] of Object.entries(tours)){
  if(selected.length&&!selected.includes(site))continue
  const w=new World(def),a=w.actor
  let ticks=0,distance=0,peak=0,air=0,longestAir=0
  const marks:{id:string;p:Vec;points:Vec[];tick:number;on:string}[]=[]
  function step(n:number){
    for(let i=0;i<n;i++){
      const prev:Vec=[...a.p]
      for(const f of w.step())assert(!['command.rejected','actor.recovered','actor.traveled'].includes(f.type),JSON.stringify(f))
      const d=dist(a.p,prev)
      assert(d<.42,'discontinuity '+JSON.stringify({prev,p:a.p}))
      distance+=d;peak=Math.max(peak,d);ticks++
      air=a.grounded?0:air+1
      longestAir=Math.max(longestAir,air)
    }
  }
  function walk(id:string){
    const plan=w.space.navigation.to(id)
    assert(plan.reachable&&!plan.approach&&dist(plan.points.at(-1)!,w.position(id))<.1,id)
    for(const target of plan.points.slice(1)){
      let best=Infinity,stall=0
      for(let i=0;;i++){
        const r=plane(a.p,target)
        if(r<.089&&Math.abs(a.p[1]-target[1])<.246)break
        if(best-r>.006){stall=0;best=r}
        if(++stall>22||i>720)throw Error('stalled '+JSON.stringify({id,at:a.p,target,
          support:w.physics.support(a.p)?.id,obstacle:w.physics.standBlocker(target,['player']),plan:plan.points}))
        w.request({type:'look',yaw:look(a.p,target),pitch:-.1},'agent')
        w.request({type:'move',forward:clamp(1.6*r,.18,1),right:0},'agent')
        step(4)
      }
    }
    w.request({type:'move',forward:0,right:0},'agent')
    step(24)
    const on=w.physics.support(a.p)?.id
    assert(on&&a.grounded&&dist(a.p,w.position(id))<.2,JSON.stringify({id,at:a.p,on,goal:w.position(id)}))
    marks.push({id,p:[...a.p],points:plan.points,tick:ticks,on})
  }
  try{
    w.request({type:'travel',id:stops[0]},'agent')
    w.advance(34)
    assert(a.grounded&&plane(a.p,w.position(stops[0]))<.1,stops[0])
    for(const id of stops.slice(1)){
      assert.equal(def.index['walk.'+id]?.pack,'campus.interiors.paths',id)
      walk(id)
    }
    walk(stops[0])
    const verified=isDeepStrictEqual(replay(def,w.recording).snapshot,w.save())
    const report={site,version:def.version,ticks,distance,peak,longestAir,verified}
    console.log(JSON.stringify(report))
    writeFileSync(out+'/'+site+'.json',JSON.stringify({...report,marks}),{flag:'wx'})
    assert(verified,'replay diverged')
    assert.equal(longestAir,0,'lost floor contact')
  }finally{
    writeFileSync(out+'/'+site+'.recording.json',JSON.stringify(w.recording),{flag:'wx'})
    w.dispose()
  }
}

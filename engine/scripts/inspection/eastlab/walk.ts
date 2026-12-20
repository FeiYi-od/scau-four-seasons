// SPDX-License-Identifier: MIT
// Follow the original R60 authored paths through the actual player controller.
import {readFileSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {loadSources} from '../../../src/content/load'
import {compile} from '../../../src/content/compiler'
import {World} from '../../../src/kernel/world'
import {planTransfer,seatEntries,seatApproach,footSpace} from '../../../src/systems/transfer'
import {ready} from '../../../src/kernel/physics'
import {clamp,dist,look,plane} from '../../../src/kernel/math'
import type {Vec} from '../../../src/content/schema'

const root=resolve(process.argv[2]),assembled=process.argv[3]==='--assembled'
process.chdir(root)
const paths:Record<string,Vec[]>=JSON.parse(readFileSync(resolve(root,'source.json'),'utf8'))
const d=assembled?compile(loadSources('campus'),'campus'):compile(loadSources('eastlab'),'eastlab')
await ready()
const results=[]
if(assembled){
  assert.equal(d.version,JSON.parse(readFileSync('evidence.json','utf8')).version)
  assert.ok(!d.entities.find(e=>e.id==='east.plaza'))
  const w=new World(d,true)
  const aisle=(x:number):Vec=>[x,-10.9,500.039-(x-1013.32)*.003875]
  const checkpoints=[]
  try{
    const start=aisle(1007)
    start[1]=-11.32
    w.run({type:'debug.pose',p:start,yaw:-Math.PI/2},'debug')
    w.advance(20)
    for(const x of [1012,1016,1020,1024,1027,1020,1014,1007]){
      const dest=aisle(x)
      for(let i=0;i<110;i++){
        const delta=plane(dest,w.actor.p)
        if(delta<.15)break
        w.run({type:'look',yaw:look(w.actor.p,dest),pitch:-.09})
        w.run({type:'move',forward:clamp(delta,.2,1),right:0})
        w.advance(5)
      }
      w.run({type:'move',forward:0,right:0});w.advance(15)
      const p=w.actor.p
      const support=w.physics.support(p)?.id
      checkpoints.push({x,p:[...p],support})
      assert.ok(plane(p,dest)<.24&&w.actor.grounded,JSON.stringify(checkpoints))
    }
    assert.ok(checkpoints.some(c=>c.support==='ts13.floor'))
    console.log('shop',checkpoints.length)
    results.push({kind:'shop',checkpoints})
  }finally{w.dispose()}
}
for(const kind of ['steps','ramp']){
  const w=new World(d),a=w.actor
  const points=paths[kind].concat(paths.upstairs)
  const stats={kind,ticks:0,distance:0,arrived:0,peak:0,checkpoints:[] as Vec[],end:[] as number[]}
  function advance(n:number){
    for(let i=0;i<n;i++){
      const before=a.p.slice() as Vec
      const facts=w.step()
      for(const e of facts)assert(!['actor.recovered','command.rejected'].includes(e.type),JSON.stringify(e))
      stats.distance+=dist(before,a.p)
      stats.peak=Math.max(stats.peak,a.p[1])
      stats.ticks++
    }
  }
  try{
    if(assembled)w.request({type:'travel',id:'east.south'},'agent')
    advance(30)
    stats.distance=0
    stats.ticks=0
    assert.ok(plane(a.p,paths.steps[0])<3)
    const start=a.p.slice() as Vec
    function follow(points:Vec[]){
      for(const pt of points){
        let min=1e8,stuck=0
        for(let j=0;;j++){
          const r=plane(a.p,pt),dy=Math.abs(a.p[1]-pt[1])
          if(r<.093&&dy<.248)break
          if(r<min-.006){min=r;stuck=0}
          if(++stuck>20||j>340)throw Error(JSON.stringify({kind,stats:{...stats,checkpoints:undefined},at:a.p,target:pt,
            obstacle:w.physics.standBlocker(pt,['player'],.18),support:w.physics.support(pt,.4,1)}))
          w.request({type:'look',yaw:look(a.p,pt),pitch:-.105},'agent')
          w.request({type:'move',forward:clamp(r*1.6,.18,1),right:0},'agent')
          advance(4)
        }
        assert.ok(plane(a.p,pt)<.093&&Math.abs(a.p[1]-pt[1])<.248)
        stats.arrived++
        stats.checkpoints.push(a.p.slice() as Vec)
      }
      w.request({type:'move',forward:0,right:0},'agent')
      advance(24)
    }
    follow(points)
    assert.ok(a.grounded&&Math.abs(a.p[1]-13.942)<.05)
    stats.end=a.p.slice()
    console.log({...stats,checkpoints:undefined})
    results.push({...stats,checkpoints:[...stats.checkpoints]})
    stats.checkpoints.length=0
    stats.arrived=0;stats.distance=0;stats.ticks=0
    follow([...points.slice(0,-1).reverse(),start])
    stats.end=a.p.slice()
    assert.ok(a.grounded&&plane(a.p,start)<.23&&Math.abs(a.p[1]-start[1])<.1)
    results.push({...stats,kind:kind+'-return'})
    console.log(kind+'-return',stats.arrived,stats.distance,stats.end)
    const roof=w.position('east.roof')
    assert.ok(w.physics.canStand(roof))
    assert.equal(d.entities.filter(e=>e.seat&&e.id.startsWith('east.')).length,47)
    assert.ok(!w.defs.get('east.room.chair20')?.seat)
  }finally{w.dispose()}
}
// The per-seat transfer check starts each isolated trial at an exit point.
const seats={reachable:[] as string[],blocked:[] as string[],failures:[] as object[]}
const trial=new World(d,true)
try{
  trial.advance(5)
  for(const key of trial.seats.byKey.keys()){
    if(!key.startsWith('east.'))continue
    const s=trial.seats.resolve(key)!
    trial.physics.ensure(s.p)
    const exit=planTransfer(trial.physics,{p:s.p,yaw:s.yaw,pitch:0},'stand',s.host,key,s.p,s.yaw)
    if(!exit){
      seats.blocked.push(key)
      const opts=seatEntries(s.p,s.yaw,seatApproach(trial.physics,s.host,s.p,s.yaw),true)
      const clearance=opts.map(q=>footSpace(trial.physics,q)?'free':
        trial.physics.standBlocker(q,['player'])??trial.physics.support(q,.32,.37)?.id??'no-support')
      seats.failures.push({key,source:trial.seats.byKey.get(key)?.slot.source,p:s.p,
        dock:trial.physics.standBlocker(s.p,['player',s.host]),clearance})
      continue
    }
    trial.run({type:'debug.pose',p:exit.walk,yaw:s.yaw+Math.PI},'debug')
    trial.advance(12)
    trial.run({type:'sit',id:key});trial.advance(135)
    if(trial.actor.seated?.slot!==key){seats.blocked.push(key);continue}
    trial.run({type:'stand'});trial.advance(135)
    if(trial.actor.seated||!trial.actor.grounded)seats.blocked.push(key)
    else seats.reachable.push(key)
  }
}finally{trial.dispose()}
console.log(seats.reachable.length,'sit and stand,',seats.blocked.length,'blocked')
writeFileSync(resolve(root,assembled?'campus-walk.json':'walk.json'),JSON.stringify({version:d.version,results,seats}))

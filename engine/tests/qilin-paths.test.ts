// SPDX-License-Identifier: MIT
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driver} from '../scripts/qa/path-driver'
import {compile} from '../src/content/compiler'
import {loadSources} from '../src/content/load'
import {ready} from '../src/kernel/physics'
import {World} from '../src/kernel/world'
import {dist} from '../src/kernel/math'
import type {Cmd} from '../src/kernel/protocol'

await ready()
const def=compile(loadSources('campus'),'campus')
const key=(name:string)=>'district.qilin'+name

test('Qilin / route to actual landings via the surveyed stair, including adjacent buildings',()=>{
  const w=new World(def),nav=w.space.navigation,road=nav.outdoor!
  try{
    w.advance(24)
    const stairs={
      '31.entry':['31.bridge','31.upper','31.gallery','31.roof','32.north','32.west'],
      '35.entry':['35.bridge','35.gallery','36.gallery'],
      '36.entry':['36.west'],
      '37.yard':['37.north','37.arc','40.gallery']
    }
    for(const [start,stops] of Object.entries(stairs))for(const stop of stops){
      const id=key(stop),goal=w.position(id),entry=w.position(key(start)),path=nav.corridors.get(id)
      assert(path?.walkOnly&&dist(entry,path.points[0])<.08,id)
      assert(Math.abs(road.surfaceAt(entry[0],entry[2])-entry[1])<.15,id)
      assert(goal[1]-road.surfaceAt(goal[0],goal[2])>2,id)
      for(const mode of ['ride','walk'] as const){
        const trip=nav.to(id,w.actor.p,mode)
        assert(trip.reachable&&!trip.approach&&trip.via.includes(path.id),id)
        assert(dist(trip.points.at(-1)!,goal)<.08,id)
        assert.equal(!!trip.parking,mode==='ride',id)
      }
    }
    // Replanning on the raised landings must not visit the street underneath,
    // even where the turns of the tall switchback stair overlap in XZ.
    for(const [from,to] of [['31.upper','31.roof'],['31.upper','32.west'],
      ['35.bridge','36.gallery'],['37.arc','40.gallery']]){
      const start=w.position(key(from)),end=w.position(key(to))
      const path=nav.toPoint(end,start,'walk')
      assert(path.reachable&&!path.approach&&dist(path.points.at(-1)!,end)<.08,to)
      assert(path.points.every(p=>p[1]>=Math.min(start[1],end[1])-.12),to)
    }
  }finally{w.dispose()}
})

test('Qilin / ride, park voluntarily, ask again on foot and climb to the east bridge',()=>{
  const w=new World(def),a=w.actor,nav=w.space.navigation,id='fleet.blue',goal=key('31.bridge')
  try{
    assert(w.run({type:'travel',id:key('31.south')}).some(e=>e.type==='actor.travelled'))
    w.advance(24)
    const floors=new Set<string>()
    let arrived=false
    const advance=(n:number)=>{
      for(let i=0;i<n;i++){
        for(const e of w.step()){
          if(e.type==='navigation.arrived'&&e.target===goal)arrived=true
          assert(!['command.rejected','actor.travelled','actor.recovered','transfer.cancelled','vehicle.impact']
            .includes(e.type),e.type)
        }
        if(!a.riding&&!a.transition){
          const foot=w.physics.support(a.p)
          if(foot)floors.add(foot.id)
        }
      }
    }
    const go=(cmd:Cmd,n=1)=>{w.request(cmd,'agent');advance(n)}
    const {walk,rideTo}=driver(w,id,go)
    go({type:'summon',id});go({type:'ride',id});advance(a.transition!.duration+2)
    go({type:'mark',id:goal})
    const {points,parking}=nav.to(goal)
    assert(parking)
    const last=points.findIndex((p,i)=>i>0&&Math.abs(dist(points[i-1],p)-dist(points[i-1],parking)-dist(parking,p))<.01)
    assert(last>0)
    rideTo([...points.slice(0,last),parking])
    assert(a.riding===id&&!arrived&&dist(a.p,parking)<1.4)
    go({type:'dismount'});advance(a.transition!.duration+2)
    const foot=nav.to(goal)
    assert(!a.riding&&foot.reachable&&!foot.approach&&!foot.parking)
    walk(foot.points)
    for(const kind of ['qilin31-foot','qilin31-floor'])assert([...floors].some(k=>k.includes(kind)),kind)
    assert(arrived&&a.grounded&&dist(a.p,w.position(goal))<.2)
  }finally{w.dispose()}
})

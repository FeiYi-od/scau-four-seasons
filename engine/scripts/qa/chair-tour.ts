// SPDX-License-Identifier: MIT
/** Walk a row or a room in a single recording. Only the initial anchor uses
 * travel. No debug placement, known chair coordinates or explicit sit command.
 * QA_OUT=local/tour tsx scripts/qa/chair-tour.ts ASSEMBLY MAP ANCHOR SLOT_PREFIX COUNT */
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import type {Vec} from '../../src/content/schema'
import {clamp,dist,look,plane} from '../../src/kernel/math'
import {ready} from '../../src/kernel/physics'
import type {Cmd} from '../../src/kernel/protocol'
import {replay} from '../../src/kernel/replay'
import {World} from '../../src/kernel/world'

const [folder,map,start,prefix,count]=process.argv.slice(2)
assert(folder&&map&&start&&prefix&&Number.isInteger(+count)&&+count>0,
  'chair-tour.ts ASSEMBLY MAP ANCHOR SLOT_PREFIX COUNT')
const output=resolve(process.env.QA_OUT??'local/chairs-'+Date.now())
mkdirSync(output,{recursive:true})
process.chdir(resolve(folder))
const def=compile(loadSources(map),map)
await ready()
const w=new World(def),a=w.actor
const rejected=new Set(['command.rejected','actor.recovered','transfer.blocked','transfer.cancelled'])
const stops:{slot:string;at:Vec;landing:Vec;points:Vec[];enter:number;exit:number}[]=[]
let walk=0,peak=0
function tick(n:number,cmd?:Cmd){
  if(cmd)w.request(cmd,'agent')
  for(let j=0;j<n;j++){
    const p=a.p,transfer=!!a.transition
    for(const fact of w.step())if(rejected.has(fact.type))throw Error(JSON.stringify({fact,p,cmd}))
    if(transfer)peak=Math.max(peak,dist(p,a.p))
    else if(cmd?.type!=='travel'&&a.grounded)walk+=plane(p,a.p)
  }
}
function follow(points:Vec[]){
  for(const target of points.slice(points.length>1?1:0)){
    const limit=170+Math.ceil(dist(a.p,target)*12)
    for(let j=0;;j++){
      const r=plane(a.p,target)
      if(r<.039)break
      assert(j<limit,JSON.stringify({from:a.p,target}))
      w.request({type:'look',yaw:look(a.p,target),pitch:-.1},'agent')
      tick(4,{type:'move',forward:clamp(r*1.75,.13,1),right:0})
      assert(a.grounded,JSON.stringify({from:a.p,target}))
    }
  }
  tick(21,{type:'move',forward:0,right:0})
}
function plan(id:string){
  const route=w.space.route({id},'walk')
  assert(route.allowed&&route.arrival&&route.interaction?.slot===id,JSON.stringify(route))
  return route.points
}

try{
  tick(36,{type:'travel',id:start})
  const home=a.p
  const pending=[...w.seats.byKey.keys()].filter(k=>k.startsWith(prefix))
  assert.equal(pending.length,+count)
  // Check every approach independently from the entrance before following
  // them in sequence. This also catches a disconnected island of seats.
  const first=pending[0],wayBack=plan(first).reverse()
  for(const id of pending.slice(1))plan(id)
  while(pending.length){
    const near=(id:string)=>dist(a.p,w.seats.resolve(id)!.p)
    pending.sort((x,y)=>near(x)-near(y))
    const slot=pending.shift()!,points=plan(slot)
    tick(1,{type:'mark',id:slot})
    follow(points)
    const at=a.p,enter=w.state.tick
    tick(1,{type:'look',yaw:look(at,w.seats.resolve(slot)!.p),pitch:-.49})
    assert(!a.destination&&w.seatChoice()?.seat.slot===slot,slot)
    tick(1,{type:'use'})
    assert.equal(a.transition?.id,slot)
    tick(a.transition!.duration+1)
    assert.equal(a.seated?.slot,slot)
    tick(1,{type:'stand'})
    tick(a.transition!.duration+4)
    assert(!a.seated&&!a.transition&&a.grounded&&w.physics.canStand(a.p),slot)
    stops.push({slot,points,at,landing:a.p,enter,exit:w.state.tick})
  }
  follow(plan(first))
  follow(wayBack)
  assert(peak<.05&&dist(home,a.p)<.1,'discontinuous motion or incorrect return point')
  const verified=isDeepStrictEqual(replay(def,w.recording).snapshot,w.save())
  const report={map,version:def.version,start,prefix,entries:stops.length,walk,peak,ticks:w.state.tick,home,end:a.p,verified}
  writeFileSync(output+'/route.json',JSON.stringify({...report,stops},null,2)+'\n',{flag:'wx'})
  console.log(report)
  assert(verified,'replay diverged')
}finally{
  writeFileSync(output+'/tour.recording.json',JSON.stringify(w.recording),{flag:'wx'})
  w.dispose()
}

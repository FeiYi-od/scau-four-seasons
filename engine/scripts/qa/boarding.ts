// SPDX-License-Identifier: MIT
// First run every journey through public commands. A second, clearly
// separated fixture places the capsule at the rim of each approach angle.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {designs} from './vehicle-designs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import {dist,forward,vadd} from '../../src/kernel/math'
import {RADIUS,type Cmd} from '../../src/kernel/protocol'
import type {Origin} from '../../src/kernel/events'
await ready()
const def=compile(loadSources('campus'),'campus')
const out=process.env.QA_OUT||'local/boarding'
mkdirSync(out,{recursive:true})
function send(w:World,cmd:Cmd,origin:Origin='player'){
  const fail=w.run(cmd,origin).find(e=>e.type==='command.rejected')
  assert(!fail,JSON.stringify({cmd,reason:fail?.data?.reason,site:w.actor.p}))
}
const result=[]
const requested=process.argv.slice(2)
// This sweep covers handlebar approaches on both sides of a bike. Cabins
// are approached at the doors, not on a fixed radius about the centre.
const vehicles=designs(def.entities).filter(e=>e.ride?.summon&&!e.ride.cabin&&!e.ride.cart&&(!requested.length||requested.includes(e.id)))
assert(vehicles.length&&requested.every(id=>vehicles.some(e=>e.id===id)),'Specify a summonable vehicle design')
for(const ride of vehicles){
  const {id}=ride
  const w=new World(def),positions=[]
  try{
    w.advance(18)
    for(const point of w.anchors.filter(x=>x.anchor?.travel)){
      send(w,{type:'travel',id:point.id});w.advance(6)
      const at=performance.now()
      send(w,{type:'summon',id})
      const ms=performance.now()-at
      w.advance(12)
      assert.equal(w.focus()?.id,id,point.id)
      assert.equal(typeof w.boarding(id),'object',point.id)
      const distance=dist(w.actor.p,w.position(id))
      send(w,{type:'use'})
      const duration=w.actor.transition!.duration
      w.advance(duration+1)
      assert.equal(w.actor.riding,id,point.id)
      send(w,{type:'use'})
      w.advance(w.actor.transition!.duration+2)
      assert(!w.actor.riding&&w.actor.grounded,point.id)
      positions.push({id:point.id,distance,duration,ms})
    }
  }finally{w.dispose()}
  const probe=new World(def,true)
  let angles=0,corners=0,rejectedIntersections=0
  try{
    probe.advance(10)
    const center=probe.position(id)
    for(let j=0;j<36;j++)for(const radius of [1.1,1.45,2,2.4,2.59,2.68]){
      const a=j*Math.PI/18
      const body=ride.body!
      assert(body.shape==='box')
      const local=a-(ride.yaw??0)
      const gap=(r:number)=>Math.hypot(Math.max(0,Math.abs(Math.sin(local))*r-body.size[0]/2),
        Math.max(0,Math.abs(Math.cos(local))*r-body.size[2]/2))-RADIUS
      const place=(r:number)=>{
        const p=vadd(center,forward(a),r)
        p[1]=center[1]-ride.ride!.offset[1]+.015
        send(probe,{type:'debug.pose',p,yaw:a+Math.PI},'debug')
        probe.advance(10)
      }
      place(radius)
      // A long wheelbase can put a forced 1.1 m fixture *inside* the
      // chassis. Verify rejection there, then approach the same bearing
      // from the actual capsule tangent. No retry of a clear approach.
      if(gap(radius)<-.019){
        assert.equal(probe.physics.standBlocker(probe.actor.p,['player']),id)
        assert.equal(probe.boarding(id),'boarding-blocked')
        rejectedIntersections++
        let lo=radius,hi=radius+RADIUS
        for(let n=0;n<16;n++){
          const mid=(lo+hi)/2
          if(gap(mid)<.003)lo=mid;else hi=mid
        }
        assert(Math.abs(gap(hi)-.003)<.0001)
        place(hi)
      }
      assert.equal(probe.focus()?.id,id)
      send(probe,{type:'use'})
      const t=probe.actor.transition!
      assert(t&&!t.reversing)
      if(t.corner)corners++
      probe.advance(t.duration+1)
      assert.equal(probe.actor.riding,id)
      send(probe,{type:'use'})
      probe.advance(probe.actor.transition!.duration+2)
      assert(!probe.actor.riding)
      angles++
    }
  }finally{probe.dispose()}
  console.log(id,'public',positions.length,'radial',angles,'via corner',corners,'deep overlaps rejected',rejectedIntersections)
  result.push({id,positions,angles,corners,rejectedIntersections})
}
writeFileSync(out+'/approaches.json',JSON.stringify(result,null,2)+'\n')

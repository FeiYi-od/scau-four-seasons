// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {surfaceFor} from '../../src/content/surface'
import {ready} from '../../src/kernel/physics'
import {World} from '../../src/kernel/world'
import {balanceWindow} from '../../src/systems/riderBalance'
import {vehicleBody,vehicleQ} from '../../src/systems/riding'
import {Motor} from '../src/drive'
import {Ground,type Box} from '../src/ground'
import {campusContacts} from '../src/campusContacts'
import {roadCoupling} from '../src/humpRide'

await ready()
const def=compile(loadSources('campus'),'campus')
const id='fleet.blue'
const blue=JSON.parse(readFileSync('local/v15/rebind/fleet/blue.json','utf8'))
const fixed:Box[]=[]
for(const e of def.entities){
 const b=e.body
 if(b?.mode==='fixed'&&b.shape==='box')fixed.push([e.id,...e.p,...b.size,b.rotation??e.yaw??0])
}

test('Fitted tyres follow both directions of the Zijing approach; a deck above the same strips has no impulse',t=>{
 const w=new World(def),g=new Ground(surfaceFor(def)!,fixed,[],false)
 try{
   const humps=w.physics.speedHumps,road=humps.find(h=>h.center[0]===628)!
   const z=482.1,e=w.defs.get(id)!
   w.physics.ensure([628,road.ground!(628,z),z]);w.physics.world.step()
   campusContacts(w,g);g.focus([{x:628,z}])
   function cross(sign:number,active:boolean){
     const x=628-sign*6,c=new Motor(x,road.ground!(x,z),z,sign*Math.PI/2,blue)
     c.road=active?roadCoupling(e,humps,()=>0):undefined
     for(let i=0;i<12;i++)c.drive(g,0,0,true,true)
     c.speed=7
     let peak=0,sway=0,low=c.speed
     for(let i=0;i<240&&(c.x-628)*sign<5;i++){
       c.drive(g,0,0,false,true)
       for(const p of c.axles.patches)peak=Math.max(peak,p.rise)
       low=Math.min(low,c.speed)
       sway=Math.max(sway,Math.abs(c.weave?.rate??0))
     }
     return {distance:(c.x-x)*sign,peak,sway,low,end:c.speed}
   }
   for(const sign of [1,-1]){
     const baseline=cross(sign,false),hit=cross(sign,true)
     t.diagnostic(JSON.stringify({sign,baseline,hit}))
     assert(hit.distance>10&&hit.peak>.02&&hit.sway>0)
     assert(hit.end<baseline.end)
   }
   const c=new Motor(628,road.ground!(628,z)+4,z,Math.PI/2,blue)
   const track=roadCoupling(e,humps,()=>0)
   c.speed=8
   for(const p of c.axles.patches){p.contact=true;p.bottom=c.y}
   assert(track.start(c))
   track.sample(c,0,1/120,true)
   c.x+=.1
   track.sample(c,1,1/120,true)
   track.balance(c,true,0,0,false,1/60)
   assert.equal(c.speed,8)
   assert(!c.weave&&c.axles.patches.every(p=>!p.rise))
 }finally{g.world.free();w.dispose()}
})

test('A fitted rider losing balance hands one moving exit to the campus, then the actual bike falls',()=>{
 const w=new World(def,true)
 try{
   const p=w.physics,e=w.defs.get(id)!,v=w.state.vehicles[id],x=643,z=482.1
   const y=p.speedHumps.find(h=>h.center[0]===628)!.ground!(x,z)
   const yaw=-Math.PI/2,roll=.19
   w.run({type:'debug.pose',p:[x,y+.08,z-1],yaw,pitch:0},'debug')
   w.advance(3)
   v.yaw=yaw;v.roll=roll
   p.warp(id,vehicleBody([x,y,z],e.ride!,yaw,0,roll),vehicleQ(yaw,0,roll))
   let transfers=0
   const weave={angle:roll,rate:.3,outside:balanceWindow}
   w.movement={vehicle:()=>transfers?undefined:id,campusStep:()=>!!transfers,
     tick:()=>[0,0,0],driver:()=>transfers?undefined:{id,weave,speed:6,steer:0},
     riding:()=>({phase:'riding',speed:6}),spillRide:key=>{assert.equal(key,id);transfers++}}
   w.advance(1)
   assert.equal(transfers,1)
   assert.equal(w.actor.transition?.tip,true)
   w.advance(138)
   assert.equal(transfers,1)
   assert(!w.actor.riding&&!w.actor.transition&&v.fall)
 }finally{w.dispose()}
})

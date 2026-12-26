// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import test,{after} from 'node:test'
import {readFileSync} from 'node:fs'
import {compile} from '../../src/content/compiler'
import {loadSources} from '../../src/content/load'
import {World} from '../../src/kernel/world'
import {ready} from '../../src/kernel/physics'
import type {AvatarFrame} from '../../src/view/avatar'
import type {PalmSocket,Vec} from '../../src/content/schema'
import {fitActivity} from '../src/activities'
import {campusScale} from '../src/locomotion'

await ready()
const w=new World(compile(loadSources('campus'),'campus'))
after(()=>w.dispose())
let busy=false
w.movement={tick:()=>[0,0,0],campusStep:()=>true,handsBusy:()=>busy,
 vehicle:()=>undefined,riding:()=>({phase:'parked',speed:0})}
function arrive(p:Vec,heading=0,pitch=-.91){
 const a=w.actor
 a.p=p;a.v=[0,0,0];a.yaw=-heading*Math.PI/180;a.pitch=pitch
 w.physics.place(p);w.advance(9)
}
test('Looking through a group of reachable props selects the first real surface of each one',()=>{
 for(const [x,z,heading,expected] of [
   [95.3,469,190,'kit.case'],[95.7,469.1,260,'kit.rack'],[93.7,470,50,'kit.sun']
 ] as const){
   arrive([x,.11,z],heading)
   assert.equal(w.focus()?.id,expected)
 }
})
test('A transfer or a climb cannot be interrupted by the gear UI taking either wrist',()=>{
 arrive([96,.11,470.2],270,-.2)
 busy=true
 try{
   w.run({type:'grab',id:'kit.camera'})
   w.run({type:'order',id:'kit.toy',partner:'kit.sun'})
   w.advance(65)
   assert(!w.actor.held&&!w.actor.reach&&!w.actor.device&&!w.state.parcel)
 }finally{busy=false}
 w.run({type:'grab',id:'kit.camera'})
 w.advance(60)
 assert.equal(w.actor.held,'kit.camera')
 w.run({type:'drop'})
 w.advance(60)
 assert(!w.actor.held)
})
test('A handoff on the East Lab paving keeps both the player and dropped object on its actual surface',()=>{
 const deck=JSON.parse(readFileSync('local/v15/web/apron.json','utf8'))
 const p=w.physics
 p.installWalkSurface('east.apron',deck)
 p.installWalkSurface('east.apron',deck)
 arrive([745,2.024,556])
 const floor=p.support([745,2.03,556],.10,.4)
 assert(floor&&floor.id==='east.apron'&&Math.abs(floor.y-2.024)<.003)
 w.run({type:'order',id:'kit.toy',partner:'kit.sun'})
 const pack=w.state.parcel
 assert(pack)
 w.advance(Math.max(0,pack.arrival-w.state.tick)+7)
 w.run({type:'parcel',op:'collect'})
 w.advance(70)
 assert.equal(w.actor.held,'kit.toy')
 assert.equal(w.actor.device?.offhand?.id,'kit.sun')
 assert(Math.abs(w.actor.p[1]-floor.y)<.027)
 w.run({type:'drop'})
 w.advance(195)
 for(const id of ['kit.toy','kit.sun']){
   const pt=p.p(id)
   assert(pt[1]>floor.y&&pt[1]<floor.y+.15,JSON.stringify({id,pt}))
 }
})
test('First person, switching hands and reloading work in unscaled bone space without changing shared sockets',()=>{
 const p:Vec=[.23,.11,-.29],button:Vec=[.015,.026,-.085]
 const socket:PalmSocket={p,shape:'trigger',radius:.021,button,fingers:[0,0,1],back:[0,1,0]}
 const f={action:'phone',handset:.8,carry:p,held:{halfWidth:.134,ledge:.067},
   tool:{kind:'blaster',p,right:socket,left:socket,offhand:{p,socket},reload:{feed:p}}} as AvatarFrame
 const before=structuredClone(socket)
 fitActivity(f)
 const t=f.tool!
 for(const v of [t.p,t.right.p,t.left!.p,t.offhand!.socket.p,t.reload!.feed,f.carry!]){
   assert.deepEqual(v,p.map(n=>n/campusScale))
 }
 assert.equal(t.right.radius,.021/campusScale)
 assert.deepEqual(t.right.button,button.map(n=>n/campusScale))
 assert.equal(f.held!.ledge,.067/campusScale)
 assert.equal(f.handset,0);assert.equal(f.action,'carry')
 assert.deepEqual(socket,before)
})

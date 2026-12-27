// SPDX-License-Identifier: MIT
import {readFileSync} from 'node:fs'
import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import {fixture} from './fixture'
import {Ground,off} from '../src/ground'
import {Game,Person,blank} from '../src/sim'
import {Motor} from '../src/drive'
import {Doors} from '../src/doors'
import {vehicleSurface} from '../src/fleet/deck'
import type {Mount} from '../src/fleet/schema'
import profiles from '../data/vehicle-decks.json'

const campus=await fixture(),floor=75
const ground=()=>new Ground(campus.data,[['pad',0,floor-.08,0,38,.16,38,0]],[],false)
after(()=>campus.world.free())
for(const id of Object.keys(profiles)){
 test(id+' · the visible roof and bonnet support a pair of shoes without touching their suspension',t=>{
   const m:Mount|undefined=id==='so7'?undefined:JSON.parse(readFileSync('local/v15/rebind/fleet/'+id+'.json','utf8'))
   const g=ground()
   t.after(()=>g.world.free())
   g.kind=()=>'paved'
   const s=new Game(g,undefined,undefined,false),c=new Motor(0,floor,0,0,m)
   s.select(c,new Doors(c))
   s.p.place({x:5,y:floor,z:5});s.refresh()
   for(let j=0;j<170;j++)s.step(blank())
   const initial=c.y
   assert(!s.deck.present)
   let reached=0
   for(const [edge,angle,depth] of [['nose',Math.PI,c.dims.length/2],['rear',0,c.dims.length/2],['side',Math.PI/2,c.dims.width/2]] as const){
     for(const gap of [.24,.55,.98,1.67,2.46]){
       const q=off(c,angle,0,-depth-gap),a=s.p=new Person(0,q.x,q.z,angle)
       a.y=floor;a.last=a.point();s.events=[]
       for(let j=0;j<5;j++)s.step(blank())
       assert(!s.deck.present)
       const running=gap>1.24
       if(running){
         a.speed=5.46;a.vx=a.speed*Math.sin(angle);a.vz=a.speed*Math.cos(angle)
       }
       let top=0
       for(let j=0;j<200;j++){
         s.step({...blank(),yaw:angle,move:+(j<60&&gap>.4||a.climb?.phase==='hang'),run:running,actions:j?[]:['jump']})
         if(a.grounded&&!a.climb)top=Math.max(top,a.y-c.y)
       }
       const note=id+'/'+edge+'/'+gap+' '+s.events.map(e=>e.name)
       assert(a.grounded&&!a.climb&&!s.ride&&Math.abs(c.y-initial)<.012,note)
       assert(!s.events.some(e=>e.name.endsWith('.drop')||e.name.includes('recover')),note)
       // Only the cab of the box truck is reachable. The rear is over
       // three metres tall and has no lip below the full-height wall.
       if(id==='hsparcel42'){
         if(edge==='rear'||edge==='side')assert(top<.08,note)
         if(edge==='nose'&&gap>=.55)assert(top>2.5,note)
       }else assert(top>.59,note)
       if(top>.59)reached++
     }
   }
   t.diagnostic('supported '+reached+'/15')
 })
}
test('Static and currently selected cars have the same contact surface in rotated world space',t=>{
 const g=ground()
 t.after(()=>g.world.free())
 const c=new Motor(-2,floor,.2,-1.036),at=off(c,c.yaw,0,.04)
 const rest=vehicleSurface(g,c,'resident')!
 g.world.step()
 const parked=g.floor(at.x,at.z,floor+3,4)
 assert(!rest.isSensor()&&parked>floor+1.32)
 g.world.removeCollider(rest,false)
 g.names.delete(rest.handle)
 const active=vehicleSurface(g,c,'active',true)!
 g.world.step()
 assert(active.isSensor())
 assert(Math.abs(g.floor(at.x,at.z,floor+3,4)-parked)<.001)
})

// SPDX-License-Identifier: MIT
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Game,blank} from '../src/sim'
import {fixture} from './fixture'
import {local} from '../src/ground'
import type {Mount} from '../src/fleet/schema'

const ground=await fixture()
const use=(s:Game,key='use')=>s.step({...blank(),actions:[key]})
function finish(s:Game,walking=false){
 for(let n=0;n<500&&s.trip;n++)s.step({...blank(),move:walking?1:0,yaw:s.p.yaw})
 assert.equal(s.trip,undefined)
}
test('Ordinary campus keeps independent doors after walking away, re-entry, or pushing one closed',()=>{
 for(const id of ['so7','cove','sedan','hatch','wagon','fastback','hsparcel42']){
   const m:Mount|undefined=id==='so7'?undefined:JSON.parse(readFileSync('local/v15/rebind/fleet/'+id+'.json','utf8'))
   for(const rear of [false,true]){
     const s=new Game(ground,undefined,m,false)
     assert.equal(s.others.length,0)
     assert.equal(s.seats.length,0)
     assert.equal(s.practice,false)
     if(rear&&m?.id==='hsparcel42'){
       // A shared passenger door exists only on the other side of this cab.
       s.p.place(s.car.at(-2,0,1.41));s.p.last=s.p.point()
     }
     const key=rear?'rear':'use'
     use(s,key);const seat=s.seatIndex
     finish(s)
     assert(s.ride&&s.rear===rear,id+' enter '+seat+' '+JSON.stringify(s.events))
     use(s);finish(s,true)
     assert(!s.onBoard&&s.doors.angle(seat)===1,id+' leave '+seat+' '+JSON.stringify(s.events))
     for(let i=0;i<45;i++)s.step(blank())
     assert.equal(s.doors.angle(seat),1)
     assert(s.nearDoor!==undefined,id+' missing handle '+seat+' '+JSON.stringify(local(s.car,s.car.yaw,s.p)))
     if(rear){
       use(s,'close')
       for(let j=0;j<350&&s.shutting;j++)s.step(blank())
       assert.equal(s.doors.angle(seat),0,id+' push '+seat+' '+JSON.stringify(s.events))
     }else{
       use(s,key)
       assert(s.trip?.keepOpen,id+' driver returns')
       finish(s)
       assert(s.ride&&s.doors.angle(seat)===0)
       assert(!s.events.some(e=>e.name==='car.recover'))
     }
   }
 }
})

test('A stop, residual steering or an early tap never leaves the door open',()=>{
 for(const rear of [false,true]){
   for(const mode of ['neutral','throttle','reverse','steering','tap','drift','lateTap','afterClose','turnAway','releaseAndWalk']){
     const s=new Game(ground,undefined,undefined,false)
     use(s,rear?'rear':'use');finish(s)
     const seat=s.seatIndex
     assert(s.ride)
     let entered=false,closing=false,last=0,across=0,tail=0
     for(let n=0;n<450;n++){
       const t=s.trip?.progress??1
       const prev=s.p.point()
       const move=mode==='afterClose'&&t<.344?1:mode==='throttle'?1:mode==='reverse'?-1:mode==='tap'&&n>5&&n<11?1:
         mode==='drift'&&n>4?.32:mode==='lateTap'&&t<.525?1:
         mode==='releaseAndWalk'&&(n<8||n>26)?1:mode==='turnAway'?(n<27?1:-1):0
       s.step({...blank(),actions:n?[]:['use'],move,left:mode==='steering'?1:0})
       const u=s.doors.angle(seat)
       if(t>.49&&t<.54)across=Math.max(across,Math.hypot(prev.x-s.p.x,prev.z-s.p.z,prev.y-s.p.y))
       if(entered&&u===0)tail++
       if(u>.99)entered=true
       if(u<last&&u>0)closing=true
       assert(Math.abs(u-last)<.11,mode+' snapped the panel')
       last=u
       if(!s.onBoard)break
     }
     const events=s.events.map(e=>e.name)
     const open=mode==='releaseAndWalk'||mode==='turnAway'
     const msg=mode+' '+seat+' '+events.join(',')
     assert(entered&&!s.onBoard,msg)
     assert(across<.048,msg+' step '+across)
     if(mode==='afterClose')assert(tail<25,msg+' tail '+tail)
     assert.equal(last,+open,msg)
     assert.equal(closing,!open,msg)
     assert.equal(events.includes('door.leftOpen'),open,msg)
     assert(!events.some(k=>k.endsWith('.recover')),msg)
   }
 }
})

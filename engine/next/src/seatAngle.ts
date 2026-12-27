// SPDX-License-Identifier: MIT
import type {World} from '../../src/kernel/world'
import {clamp,forward,right,vadd,wave} from '../../src/kernel/math'
import type {Transition} from '../../src/kernel/protocol'
import {transferSample} from '../../src/systems/transfer'
import {lensTravel} from '../../src/view/nearFocus'

// A chair can turn the body directly away from a trunk. Pick a shoulder
// once, before the automatic turn. Only the third-person orbit changes.
// The normal camera sweep still runs every frame, including manual orbit.
export function seatAngle(w:World){
 let slot='',offset=0,host='',height=0,approach:Transition|undefined
 function choose(key:string,initial:number){
   host=''
   const s=w.seats.resolve(key)
   if(!s||w.state.vehicles[s.host]||s.entry)return 0
   host=s.host;height=s.height
   const skip=['player',host]
   const pivot=vadd(s.p,forward(s.yaw),.24)
   pivot[1]+=s.height+.686
   const room=(turn:number)=>{
     const yaw=s.yaw+turn
     const eye=vadd(vadd(pivot,right(yaw),.084),forward(yaw,-.27),-2.85)
     return 2.85*lensTravel(w.physics,skip,pivot,eye)
   }
   if(room(0)>1.47)return 0
   const side=wave(initial-s.yaw)<0?-1:1
   let best=0,free=1.58
   for(const angle of [.74,1.04,1.32,1.56]){
     for(const sign of [side,-side]){
       const turn=angle*sign,d=room(turn)
       if(d>2.53)return turn
       if(d>free){free=d;best=turn}
     }
   }
   return best
 }
 function bias(t:Transition,index:number,yaw:number){
   if(t.kind==='sit'){
     const span=Math.abs(wave(t.yaw-t.initialYaw))
     if(span>.15)return offset*clamp(1-Math.abs(wave(t.yaw-yaw))/span)
   }
   const u=clamp((t.kind==='stand'?1-index/t.duration:index/t.duration)*1.34)
   return offset*u*u*(3-2*u)
 }
 // A narrow trunk can enter the boom in a single frame as the seat
 // releases. Anticipate the automatic turn (also on cancel) and start
 // retracting gradually. The actual sweep still limits every frame.
 function preview(t:Transition){
   let room=Infinity
   const skip=['player',host]
   for(const n of [5,11,18,26,36,46]){
     const index=clamp(t.index+(t.reversing?-n:n),0,t.duration)
     const stage=index/t.duration
     const f=transferSample(t,t.kind==='sit'?stage:1-stage)
     const pivot=vadd(f.p,forward(t.yaw),.24*f.dock)
     pivot[1]+=1.42+f.dock*(height+.686-1.42)
     const yaw=f.yaw+bias(t,index,f.yaw)
     const eye=vadd(vadd(pivot,right(yaw),.24-.156*f.dock),forward(yaw,f.pitch-.205),-3.6)
     const free=3.6*lensTravel(w.physics,skip,pivot,eye)
     if(free<3.59)room=Math.min(room,Math.max(1.16,free)+.029*Math.max(0,n-9))
     if(!index||index===t.duration)break
   }
   return room
 }
 return (first:boolean)=>{
   const a=w.actor,t=a.transition
   const key=t?(t.kind==='sit'||t.kind==='stand'?t.id:''):a.seated?.slot??''
   if(slot!==key||t?.kind==='sit'&&approach!==t){
     slot=key
     offset=key?choose(key,t?.initialYaw??a.yaw):0
   }
   approach=t?.kind==='sit'?t:undefined
   if(first||!key||!host)return
   return {yaw:t?bias(t,t.index,a.yaw):offset,room:t?preview(t):Infinity}
 }
}

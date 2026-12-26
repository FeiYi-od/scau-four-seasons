// SPDX-License-Identifier: MIT
import {launch} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'

const root=process.env.OUTPUT||'local/v15/furniture'
mkdirSync(root,{recursive:true})
const browser=await launch()
const p=await browser.newPage({viewport:{width:1440,height:810}})
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
const snap=async tag=>{
 await p.mouse.move(-6,-3)
 await p.waitForTimeout(380)
 await p.screenshot({path:join(root,tag+'.jpg'),quality:95})
}
try{
 await p.goto((process.env.BASE||'http://127.0.0.1:46153/worlds/campus/')+'?qa&movement=1')
 await p.waitForFunction(()=>window.wushanNext?.stats?.().frames>22)
 for(const bench of [true,false]){
   const id=bench?'bench':'stool'
   const slot=await p.evaluate(bench=>{
     const w=wushanNext.game().g.live.w
     const key=Array.from(w.seats.byKey.keys()).find(k=>k.startsWith('district.ys8.')&&k.includes('.bench.')===bench&&k.endsWith('.place'))
     const seat=w.seats.resolve(key)
     if(!seat)throw Error('No matching seat')
     const [x,y,z]=seat.p,d=seat.yaw
     const p=bench?[x-Math.sin(d)*.77,y+.02,z-Math.cos(d)*.77]:[x+Math.cos(d)*.84,y+.02,z-Math.sin(d)*.84]
     wushan.command({type:'visit',p,yaw:Math.atan2(p[0]-x,p[2]-z),pitch:-.36})
     return key
   },bench)
   await p.waitForFunction(key=>wushanNext.game().g.live.w.seatChoice()?.seat.slot===key,slot)
   await p.waitForTimeout(1000)
   await snap(id+'Arrive')
   await p.evaluate(()=>{
     const x=wushanNext,w=x.game().g.live.w,frames=[]
     let running=true
     function poll(){
       if(!running)return
       const a=w.actor,m=x.activity(),t=a.transition
       frames.push({tick:x.game().tick,phase:t?.kind,j:t?.index,seat:a.seated?.slot,eye:m.eye,wall:m.close,first:x.input.first})
       requestAnimationFrame(poll)
     }
     window.endSeat=()=>{running=false;return frames}
     poll()
   })
   await p.keyboard.press('e')
   await p.waitForFunction(key=>wushanNext.game().g.live.w.actor.seated?.slot===key,slot)
   await snap(id+'Seated')
   await p.keyboard.press('e')
   await p.waitForFunction(()=>!wushanNext.activity().active)
   await snap(id+'Stand')
   const frames=await p.evaluate(()=>window.endSeat())
   writeFileSync(join(root,id+'.json'),JSON.stringify({slot,frames}))
   assert(frames.some(f=>f.phase==='sit')&&frames.some(f=>f.phase==='stand'))
   assert(frames.some(f=>f.seat===slot&&!f.phase))
   assert(!frames.some(f=>f.wall||f.first),'forced eye view at '+slot)
   const distances=frames.slice(1).map(({tick,eye},i)=>
     Math.hypot(...eye.map((v,j)=>v-frames[i].eye[j]))/Math.max(1,tick-frames[i].tick))
   const peak=Math.max(...distances)
   console.log(id,slot,frames.length,'frames, max camera travel per tick',peak)
   assert(peak<(bench?.36:.64),'camera jumped at '+slot)
   if(bench){
     await p.keyboard.press('e')
     await p.waitForFunction(key=>wushanNext.game().g.live.w.actor.seated?.slot===key,slot)
     await p.keyboard.press('c')
     await p.waitForFunction(()=>wushanNext.input.first&&wushanNext.activity().close)
     await snap('benchFirst')
     await p.keyboard.press('c')
     await p.waitForFunction(()=>!wushanNext.input.first&&!wushanNext.activity().close)
     await snap('benchReturn')
     await p.keyboard.press('e')
     await p.waitForFunction(()=>!wushanNext.activity().active)
   }
 }
 assert.deepEqual(errors,[])
}finally{
 writeFileSync(join(root,'errors.json'),JSON.stringify(errors))
 await browser.close()
}

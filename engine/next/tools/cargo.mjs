// SPDX-License-Identifier: MIT
// The only fixture placement moves the existing takeaway bag to a free
// hand's reach. Board, load, drive, brake and dismount use ordinary input.
import {launch} from './browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const out=process.env.OUTPUT??'local/v15/cargo'
mkdirSync(out,{recursive:true})
const browser=await launch(),item='errand.supper',vehicle='fleet.blue'
try{
 const p=await browser.newPage({viewport:{width:1280,height:720}}),keys=p.keyboard,errors=[],log=[]
 p.on('pageerror',e=>errors.push(e.message))
 const wait=(f,t=6200)=>p.waitForFunction(f,null,{timeout:t})
 const delay=ms=>p.waitForTimeout(ms)
 const shot=async tag=>{
   const r=await p.evaluate(({item,vehicle})=>{
     const g=wushanNext.game(),a=wushan.data().state.actor,ft=wushan.fleet({limit:500}).items.find(e=>e.id===vehicle)
     return {t:g.tick,player:g.p.point(),gy:g.p.yaw,p:a.p,yaw:wushanNext.input.yaw,pitch:wushanNext.input.pitch,focus:wushan.actor().focus?.id,v:ft?.position,r:a.riding,motor:g.vehicleId,seat:g.ride,active:wushanNext.activity().active,
       loading:a.loading?.phase,item:wushan.cargo(item,vehicle),last:wushan.events(0,{}).events.filter(e=>/cargo|basket|transfer|reject/.test(e.type)).slice(-4).map(e=>e.type+':'+(e.data?.reason??''))}
   },{item,vehicle})
   log.push({tag,...r});console.log(tag,r.t,r.v?.map(n=>+n.toFixed(2)).join(','),r.loading,r.item.state,r.motor,r.r,r.last.join(','))
   await p.mouse.move(-6,-6)
   await p.screenshot({path:join(out,tag+'.jpg'),quality:91})
   writeFileSync(join(out,'cargo.json'),JSON.stringify({errors,log},null,2))
   return r
 }
 await p.goto(process.env.BASE+'?qa&movement=1&debug#here_1012_-4661_270_0_600')
 await wait(()=>!!window.wushanNext?.game&&window.wushan?.debug&&wushanNext.stats().frames>4,26000)
 await delay(750)
 await shot('start')
 await keys.press('e');await wait(()=>wushanNext.game().ride&&!wushanNext.game().trip)
 await delay(680)
 const seat=await shot('mounted')
 assert.equal(seat.motor,vehicle)
 await keys.press('e')
 await wait(()=>!wushanNext.game().ride&&!wushanNext.game().trip)
 await delay(420)
 const start=await shot('ready')
 await p.evaluate(({item})=>{
   const a=wushan.data().state.actor,[x,y,z]=a.p
   wushan.debug({type:'debug.place',id:item,p:[x-.56,y+.18,z]})
 },{item})
 await delay(382)
 await p.evaluate(item=>wushan.command({type:'grab',id:item}),item)
 await delay(1242)
 await p.evaluate(()=>wushan.command({type:'look',yaw:-Math.PI/2,pitch:-.15}))
 await delay(832)
 assert.equal((await shot('carry')).item.state,'held')
 await keys.press('e');await delay(340);await shot('lift')
 await delay(1080);await shot('stow')
 await delay(2860)
 const aboard=await shot('aboard')
 assert.equal(aboard.item.state,'loaded')
 assert(aboard.r===vehicle||aboard.seat)
 // A delivery is not a collection route. T still explicitly opts in,
 // the acknowledgement expires, and opting out preserves the basket.
 if(aboard.r===vehicle&&await p.evaluate(()=>!!wushan.data().state.collection)){
   assert.equal(await p.locator('#status .tow').count(),0)
   await keys.press('t')
   await wait(()=>wushan.data().state.collection.enabled&&!!document.querySelector('#status .tow'))
   await wait(()=>!document.querySelector('#status .tow'))
   assert(await p.evaluate(()=>wushan.data().state.collection.enabled))
   await keys.press('t')
   await wait(()=>!wushan.data().state.collection.enabled&&!document.querySelector('#status .tow'))
   assert((await shot('quiet')).item.loaded)
 }
 await keys.down('w');await delay(2490);await keys.up('w')
 const away=await shot('away')
 assert(Math.hypot(away.v[0]-start.v[0],away.v[2]-start.v[2])>2)
 assert(away.item.loaded)
 await keys.down('Space');await delay(1090);await keys.up('Space')
 await keys.press('e');await delay(2800)
 const end=await shot('exit')
 assert(!end.seat&&!end.r&&end.item.loaded)
 assert(Math.abs(end.v[2]-start.v[2])>5)
 await delay(620)
 await keys.press('e')
 await delay(2690)
 const resume=await shot('resume')
 assert(resume.r===vehicle&&resume.item.loaded&&!resume.motor)
 await keys.press('e')
 await delay(2700)
 const off=await shot('off')
 assert(!off.r&&off.item.loaded)
 const aim=async (yaw,pitch)=>{
   const {x,y}=await p.evaluate(({yaw,pitch})=>{
     const i=wushanNext.input,d=i.yaw-yaw
     return {x:Math.atan2(Math.sin(d),Math.cos(d))/.00345,y:(pitch-i.pitch)/.0026}
   },{yaw,pitch})
   const anchor=x<0?1080:126
   await p.mouse.move(anchor,290);await p.mouse.down({button:'middle'})
   await p.mouse.move(anchor+x,290+y,{steps:14});await p.mouse.up({button:'middle'})
   await delay(520)
 }
 await keys.down('w');await delay(475);await keys.up('w');await delay(420)
 await shot('approach')
 // W acquires mouse look. Use the regular release key before dragging
 // so an absolute mouse move cannot also turn the locked camera.
 await keys.press('l');await delay(270)
 await aim(Math.PI/2,.655)
 await shot('basket')
 await keys.press('g')
 await delay(1100)
 const retrieved=await shot('retrieved')
 assert.equal(retrieved.item.state,'held')
 assert.deepEqual(errors,[])
}finally{await browser.close()}

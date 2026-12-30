// SPDX-License-Identifier: MIT
import {campusTake} from './campus-take.mjs'
import assert from 'node:assert/strict'
const routes=[['pair','7450_-5560_0'],['pairWide','7450_-5560_0','wide'],['basket','7025_-4443_90'],['door','7690_-5550_180'],['rear','7714_-5590_284'],['saddle','1012_-4661_270'],['saddleWide','1012_-4661_270','wide']]
const chosen=process.argv.slice(2)
await campusTake(routes.filter(([k])=>!chosen.length||chosen.includes(k)),async({p,k,m,name,handheld,el,wait,capture,delay})=>{
 const button=async selector=>{
   const item=p.locator(selector).first()
   if(handheld)await item.tap({timeout:3400})
   else await item.click({timeout:3400})
   await m.move(-4,-4)
 }
 const phone=async()=>{
   if(handheld)await button('#quick [data-action="phone"]')
   else await k.press('p')
   await wait(()=>wushan.overlay()==='home'&&Number(document.querySelector('#modal').style.getPropertyValue('--lift'))>=.999)
   await delay(224)
   await button('#handset [data-action="gear"]')
   await wait(()=>wushan.overlay()==='gear')
   await delay(548)
 }
 const close=async()=>{
   await button('#handset .phone-sleep')
   await wait(()=>!wushan.overlay()&&document.querySelector('#modal').hidden)
 }
 const get=()=>p.evaluate(()=>{const a=wushan.data().state.actor
   return {held:a.held,side:a.device?.side,other:a.device?.offhand?.id,feed:a.device?.feed?.id}})
 const press=async(code,id)=>handheld?el(id).tap({timeout:2200}):k.press(code)
 await phone()
 const swim=name==='basket',single=!name.startsWith('pair')
 await capture('gear')
 await button(single?'#handset [data-action="equip:kit.camera"]':'#handset [data-action^="pair:"]')
 await wait(()=>!!wushan.data().state.parcel,null,2300)
 await delay(370)
 if(await p.evaluate(()=>!!wushan.overlay()))await close()
 await wait(()=>{const s=wushan.data().state;return s.parcel&&s.tick>=s.parcel.arrival})
 await delay(385)
 const onGround=await capture('arrived')
 await press('e',onGround.labels.some(r=>r[1]==='parcel-collect')?'parcel-collect':'use')
 await wait(()=>!!wushanNext.activity().holding,null,3000)
 await delay(880)
 const grasp=await capture('grasp')
 assert(Math.abs(grasp.p[1]-onGround.p[1])<.035,'paving changed on pickup')
 const both=await get()
 console.log(name,'received',JSON.stringify(both))
 assert(grasp.active&&!grasp.reading)
 if(single&&!swim){
   const state=()=>p.evaluate(()=>{
     const a=wushan.data().state.actor,g=wushanNext.game()
     return {on:g.ride,seat:g.seatIndex,busy:!!g.trip,hint:g.hint(),motor:g.vehicleId,cargo:a.loading,stock:a.riding,mid:a.transition?.kind,focus:wushan.actor().focus?.id}
   })
   if(name==='door'){
     await k.down('w');await delay(2180);await k.up('w');await delay(263)
     const near=await capture('bumper')
     console.log(name,'stopped',near.p,await state())
     assert(near.p[2]>555.42&&near.p[2]<556.45,'the carried prop must stop at the car')
   }
   console.log(name,'before',await state())
   await press('g','drop')
   await wait(()=>!wushanNext.activity().holding)
   await delay(130)
   const here=await capture('clear')
   console.log(name,'free',await state())
   if(handheld){
     const action=here.labels.find(t=>t[1].endsWith('use'))
     if(action)await press('e',action[1])
   }else await k.press(name==='rear'?'Shift+f':'e')
   await delay(628)
   await capture('transfer')
   console.log(name,'transit',await state())
   await wait(()=>wushanNext.game().ride&&!wushanNext.game().trip,null,6900)
   await delay(354)
   const riding=await capture('aboard')
   console.log(name,'after',await state())
   assert(riding.ride&&!riding.holding&&!riding.active)
   assert.equal(await p.evaluate(()=>!!wushanNext.game().rear),name==='rear'||name==='door')
   await press('e','movement:use')
   await wait(()=>!wushanNext.game().trip&&!wushanNext.game().ride,null,7200)
   await delay(493)
   const back=await capture('out')
   assert(!back.holding&&!back.ride&&!back.active)
   return
 }
 if(swim){
   await k.down('w');await k.down('Shift')
   await wait(()=>wushanNext.activity().swim>.95,null,8400)
   await delay(870);await k.up('w');await k.up('Shift')
   const water=await capture('water')
   assert(water.holding==='kit.camera'&&water.water.swimming)
   await k.press('g');await wait(()=>!wushanNext.activity().holding)
   await delay(580)
   await capture('released')
   await k.down('s');await wait(()=>wushanNext.game().p.climb?.shore,null,8100)
   await wait(()=>wushanNext.game().p.grounded&&!wushanNext.game().p.climb)
   await k.up('s');await delay(410)
   const back=await capture('bank')
   assert(!back.active&&!back.water&&!back.holding)
   return
 }
 assert(both.held&&both.other&&both.held!==both.other)
 if(!handheld){
   await k.down('q');await delay(610)
   await k.press('Enter');await delay(265)
   await k.press('Enter');await delay(256)
   await capture('use')
   await k.up('q');await delay(425)
   await k.press('r')
   await wait(()=>!!wushanNext.activity().reload,null,2140)
   await delay(392);await capture('loading')
   await wait(()=>!wushanNext.activity().reload,null,3400)
   await delay(586)
 }
 await phone()
 assert(!(await capture('check')).reading)
 await button('#handset [data-action="release-hand:left"]')
 await wait(()=>!wushanNext.activity().secondary)
 if(await p.evaluate(()=>!!wushan.overlay()))await close()
 await delay(723)
 const remaining=await capture('one')
 assert(remaining.holding&&!(await get()).other)
 await press('g','drop')
 await wait(()=>!wushanNext.activity().holding&&!wushanNext.activity().active)
 await delay(410)
 const end=await capture('done')
 assert(!end.reading)
})

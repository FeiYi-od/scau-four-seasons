// SPDX-License-Identifier: MIT
import {campusTake} from './campus-take.mjs'
import assert from 'node:assert/strict'
const rows=[
 ['crest','1016_-4642_0'],['hold','1016_-4630_0'],['letGo','1016_-4630_0'],
 ['otherSide','1015_-4613_180'],['angle','1009_-4639_24'],
 ['tall','1016_-4642_0','tall'],['wide','1016_-4642_0','wide']
]
const chosen=process.argv.slice(2)
const list=rows.filter(([k])=>!chosen.length||chosen.includes(k))
assert(list.length&&(!chosen.length||list.length===chosen.length))
await campusTake(list,async({name,k,p,el,handheld,stick,touch,point,heading,wait,capture,delay,film})=>{
 const jump=()=>k.press('Space')
 const pause=name==='hold'||name==='letGo'
 const first=await p.evaluate(()=>readTake())
 assert(!first.labels.some(([text,id])=>id?.includes('wave')||text?.includes('打招呼')))
 if(!pause){
   if(!handheld)await k.down('w')
 }
 if(handheld){
   // Reuse the actual screen positions observed while the ride prompt
   // was present. A moving button can turn the same press into a crouch.
   const target=await point(el('movement:jump'),2),low=await point(el('movement:low'),3)
   assert(first.labels.some(([,id])=>id==='movement:use'))
   const q=await point(p.locator('#stick'),1),aim={...q,y:q.y-43}
   await touch('touchStart',q);await touch('touchMove',aim)
   await wait(()=>!document.querySelector('#touch-buttons [data-action="movement:use"]'),null,1600)
   assert.deepEqual(await point(el('movement:jump'),2),target)
   assert.deepEqual(await point(el('movement:low'),3),low)
   await touch('touchStart',aim,target)
   await delay(65)
   await touch('touchEnd')
   await stick(0,-43)
 }else await jump()
 await wait(()=>wushanNext.game().p.climb?.kind==='ledge',null,2700)
 if(!film)await capture('reach')
 await wait(()=>wushanNext.game().events.some(e=>e.name==='ledge.hang'),null,3000)
 if(!pause){
   if(!handheld)await k.up('w')
   else await touch('touchEnd')
 }
 if(pause&&name==='hold')await heading(Math.PI*.615,19,470,28)
 const mark=await capture('brace')
 if(pause){
   assert.equal(mark.route,'ledge')
   await delay(380)
   await k.press(name==='hold'?'Space':'x')
 }else if(await p.evaluate(()=>wushanNext.game().p.climb?.phase==='hang'))await jump()
 if(name!=='letGo'&&!film){
   await wait(()=>{const p=wushanNext.game().p;return !p.climb||p.vault>=.60},null,3100)
   await capture('pull')
 }
 await wait(()=>{const p=wushanNext.game().p;return !p.climb&&p.grounded},null,4600)
 await delay(540)
 const v=await capture('settled')
 assert(!v.events.includes('support.recover'))
 if(name==='letGo')assert(v.events.includes('ledge.drop')&&v.p[1]<.28)
 else{
   assert(v.events.includes('ledge.done')&&v.p[1]>2.45)
   const t=await p.evaluate(()=>{
     const {g,p}=wushanNext.game()
     return g.safe(p)&&Math.abs(g.floor(p.x,p.z,p.y+.07)-p.y)<.013
   })
   assert(t)
 }
})
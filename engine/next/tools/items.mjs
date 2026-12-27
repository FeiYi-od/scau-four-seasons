// SPDX-License-Identifier: MIT
// Walk the real campus with the normal grab/drop, item and photo controls.
// The running game supplies both the body transform and the rendered bones.
import {campusTake} from './campus-take.mjs'
import assert from 'node:assert/strict'
const routes=[
 ['camera','960_-4702_270','kit.camera'],['toy','949_-4714_0','kit.toy'],
 ['two','943_-4684_180','kit.wave'],['racket','1482_-5222_0','sport.racket'],
 ['second','1583_-5500_0','sport.second'],['warmup','1456_-5416_0','sport.entryball'],
 ['ball','1429_-5491_0','sport.ball'],['box','1444_-5074_0','freight.crate'],
 ['supper','-11420_4420_0','errand.supper'],['bench','1496_-5234_0','freight.bench'],
 ['case','953_-4690_190','kit.case'],['rack','957_-4691_260','kit.rack'],
 ['orange','937_-4700_50','kit.sun'],['football','-2812_5854_0','liuyi.ball'],
 ['lowDrop','949_-4714_0','kit.toy'],
 ['camTall','960_-4702_270','kit.camera','tall'],['ballWide','1429_-5491_0','sport.ball','wide'],
 ['boxTall','1444_-5074_0','freight.crate','tall'],['racketWide','1482_-5222_0','sport.racket','wide']
]
const chosen=process.argv.slice(2)
const rows=routes.filter(([k])=>!chosen.length||chosen.includes(k))
assert(rows.length&&(!chosen.length||rows.length===chosen.length))
const d=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]))
await campusTake(rows.map(([n,h,,m])=>[n,h,m]),async({name,p,k,el,capture,wait,delay,stick,touch,handheld,film,heading})=>{
 const id=rows.find(r=>r[0]===name)[2]
 const ball=['sport.ball','sport.second','sport.entryball'].includes(id),racket=id==='sport.racket',box=id.startsWith('freight')||id==='kit.case'||id==='kit.rack'
 const camera=id==='kit.camera',toy=id==='kit.toy'||id==='kit.sun',two=id==='kit.wave'
 const shelf=['case','rack','orange'].includes(name)
 if(shelf){
   const {yaw,pitch}=await p.evaluate(()=>({yaw:wushanNext.input.yaw,pitch:wushanNext.input.pitch}))
   await heading(yaw,8,140,(.908-pitch)/.0026)
   await delay(340)
 }
 const start=await p.evaluate(()=>({focus:wushan.actor().focus?.id,labels:readTake().labels}))
 console.log(name,'focus',start.focus)
 const press=async(key,action)=>handheld?el(action).tap({timeout:1700}):k.press(key)
 const move=()=>handheld?stick(-35,0):k.down('a')
 const stop=()=>handheld?touch('touchEnd'):k.up('a')
 if(handheld)await press('g',start.labels.some(r=>r[1]==='lift')?'lift':'use')
 else await k.press(['football','bench','case','rack'].includes(name)?'g':'e')
 await delay(304);await capture('reach')
 await delay(690)
 const taken=await capture('grasp')
 assert.equal(taken.holding,id)
 if(shelf){
   const [yaw,pitch]=await p.evaluate(()=>[wushanNext.input.yaw,wushanNext.input.pitch])
   await heading(yaw,8,190,(.197-pitch)/.0026)
   await delay(440)
 }
 assert(taken.active&&!taken.reading&&taken.grip)
 console.log(name,'grip',taken.hands.map((x,i)=>[d(x,taken.grip),d(taken.fingers[i],taken.grip)].map(v=>+v.toFixed(3))))
 if(camera||toy||two){
   if(!handheld){
     await k.press('y');await delay(686)
     const swap=await capture('swap')
     if(toy)assert.notEqual(swap.hand,taken.hand)
     if(camera||two)assert.equal(swap.hand,taken.hand)
   }
   if(handheld)await press('q','aim')
   else await k.down('q')
   await delay(755)
   const raised=await capture('aim')
   assert(raised.aimed>.92)
   if(camera){
     await press('r','device-alt');await delay(455)
     assert((await capture('zoom')).fov<raised.fov-5)
   }
   await press('Enter','activate')
   await delay(434)
   const event=camera?'camera.captured':'toy.launched'
   assert(await p.evaluate(t=>wushan.events(0,{}).events.some(e=>e.type===t),event),event)
   await capture('used')
   if(handheld)await press('q','aim')
   else await k.up('q')
   await wait(()=>wushanNext.activity().aimed<.06,null,2800)
 }else if(racket){
   await press('j','clear')
   await wait(()=>!!wushanNext.activity().stroke,null,1300)
   await delay(132)
   await capture('swing')
   await delay(685)
 }else if(box&&!handheld){
   await k.press('r');await delay(710)
   const rotated=await capture('turn')
   assert(1-Math.abs(taken.axes.reduce((s,x,i)=>s+x*rotated.axes[i],0))>.02,'the load did not rotate')
 }
 if(!handheld&&['toy','ball','box','supper'].includes(name)&&!film){
   await k.press('p');await wait(()=>wushan.overlay()==='home',null,2000);await delay(640)
   const f=await capture('phone')
   assert(!f.reading&&f.holding===id)
   await k.press('p');await wait(()=>!wushan.overlay(),null,2200)
 }
 if(!handheld){
   await k.press('c');await delay(450)
   const f=await capture('eyes')
   assert(f.first&&f.holding===id)
   await k.press('c');await delay(426)
 }
 await move();await delay(940)
 const walking=await capture('moving')
 await stop()
 assert(walking.holding===id)
 if(ball){
   const events=await p.evaluate(()=>wushan.events(0,{subject:'player'}).events.map(e=>e.type))
   for(const type of ['dribble.released','dribble.bounced','dribble.caught'])assert(events.includes(type),type)
 }
 if(!handheld||walking.labels.some(e=>e[1]==='crouch')){
   await press('n','crouch')
   await delay(756)
   const f=await capture('low')
   assert(f.holding===id&&f.low>.90)
   if(name!=='lowDrop'){
     await press('n','crouch');await delay(678)
     if(name==='toy')assert(await p.evaluate(()=>!wushan.data().state.actor.stance),'bicycle blocked the rise')
   }
 }
 if(ball&&!handheld){
   await k.down('Enter');await delay(466)
   await capture('loaded')
   await k.up('Enter');await delay(277)
   await capture('cast')
 }else await press('g','drop')
 await wait(()=>!wushanNext.activity().holding&&!wushanNext.activity().active,null,3100)
 await delay(450)
 const end=await capture('done')
 assert(!end.reading&&!end.holding&&!end.active&&!end.ride)
 if(name==='lowDrop'||name==='toy'){
   if(name==='lowDrop'){
     assert(end.low>.9)
     await k.press('n');await delay(730)
   }
   assert((await capture('stood')).low<.01)
   await k.press('e')
   await wait(()=>wushanNext.game().ride&&!wushanNext.game().trip,null,6900)
   assert.equal(await p.evaluate(()=>wushanNext.game().vehicleId),'fleet.cycle')
   await capture('ride')
   await k.press('e')
   await wait(()=>!wushanNext.game().ride&&!wushanNext.game().trip,null,7200)
   await capture('off')
 }
})

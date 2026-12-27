// SPDX-License-Identifier: MIT
// Exercise the published arrival positions and the existing HUD. No
// synthetic contact planes, camera overrides or teleports during a run.
import {campusTake} from './campus-take.mjs'
import assert from 'node:assert/strict'
const all=[
 ['pool','7025_-4443_90'],['lake','-5213_2982_242'],['shallow','7026_-4018_90'],
 ['swimTall','7025_-4443_90','tall'],['swimWide','7025_-4443_90','wide'],
 ['roof','7690_-5559_180'],['bonnet','7660_-5575_90'],['parked','1469_-4755_5'],
 ['roofTall','7690_-5559_180','tall'],['roofWide','7690_-5559_180','wide'],
 ['clearSeat','6990_-5580_0'],['clearWide','6990_-5580_0','wide'],['clearRail','-9954_3343_180'],
 ['leap','7450_-5560_0'],['twice','7450_-5560_0']
]
const chosen=process.argv.slice(2)
const rows=all.filter(([k])=>!chosen.length||chosen.includes(k))
assert(rows.length&&(!chosen.length||rows.length===chosen.length))
await campusTake(rows,async({p,k,el,name,handheld,capture,delay,wait,touch,point,stick,film})=>{
 const press=async()=>handheld?el('movement:jump').tap({timeout:3100}):k.press('Space')
 const moving=async(dir)=>{
   if(handheld)await stick(0,-dir*46)
   else await k.down(dir===1?'w':'s')
 }
 const stop=async()=>{if(handheld)await touch('touchEnd');else{await k.up('w');await k.up('s')}}
 if(/^(pool|lake|shallow|swim)/.test(name)){
   const low=name==='shallow',lake=name==='lake'
   if(!handheld)await k.down('Shift')
   await moving(1)
   if(low)await wait(()=>wushanNext.activity().water?.depth>.19)
   else await wait(()=>wushanNext.activity().swim>.94)
   await delay(lake?1570:910)
   const entered=await capture('active')
   assert(entered.active&&entered.water?.swimming===!low)
   await stop()
   await delay(520)
   const current=await capture('still')
   if(low)assert(current.ground&&current.swim<.1)
   else{
     assert(Math.abs(current.water.depth-1.27)<.112)
     if(handheld)await touch('touchStart',await point(el('dive'),1))
     else await k.down('q')
     await wait(()=>wushanNext.activity().water?.submerged,null,4000)
     await delay(530)
     const deep=await capture('dive')
     assert(deep.dive>.5)
     if(handheld){await touch('touchEnd');await touch('touchStart',await point(el('surface'),1))}
     else{await k.up('q');await k.down('Space')}
     await wait(()=>!wushanNext.activity().water?.submerged&&wushanNext.activity().water?.depth<1.4,null,4000)
     if(handheld)await touch('touchEnd')
     else await k.up('Space')
     await delay(430)
     await capture('surface')
     if(!handheld&&!film){
       await k.press('c');await delay(450)
       const first=await capture('eyes')
       assert(first.first)
       await k.press('c');await delay(440)
     }
   }
   await moving(-1)
   if(!lake){
     await wait(()=>wushanNext.game().p.climb?.shore,null,7200)
     await delay(low?280:475)
     await capture('rim')
   }
   await wait(()=>{const q=wushanNext.game().p
     return q.grounded&&!q.climb&&!wushanNext.activity().water&&!wushanNext.activity().active},null,12000)
   if(lake)await wait(()=>wushanNext.game().p.x> -531,null,7400)
   await delay(280);await stop()
   if(!handheld)await k.up('Shift')
   await delay(680)
   const exit=await capture('exit')
   assert(exit.ground&&!exit.water&&!exit.active&&!exit.events.includes('support.recover'))
   assert(!exit.reading)
 }else if(name.startsWith('clear')){
   const rail=name==='clearRail'
   const dir=rail?1:-1,edge=rail?-328.45:554.243
   let jump,aim
   if(!handheld)await k.down('Shift')
   else{
     const origin=await point(p.locator('#stick'),1)
     aim={...origin,y:origin.y-48};jump=await point(el('movement:jump'),2)
     await touch('touchStart',origin);await touch('touchMove',aim)
   }
   if(!handheld)await moving(1)
   await wait(({dir,edge})=>dir*(edge-wushanNext.game().p.z)<2.28,{dir,edge},3200)
   if(handheld){
     await touch('touchStart',aim,jump);await delay(56);await touch('touchEnd');await stick(0,-45)
   }else await press()
   await wait(()=>wushanNext.game().p.vy>2.4,null,1500)
   await delay(253)
   const middle=await capture('air')
   assert(!middle.ground&&!middle.route)
   await wait(()=>wushanNext.game().p.grounded,null,1500)
   await stop()
   if(!handheld)await k.up('Shift')
   await delay(610)
   const landed=await capture('land')
   assert(dir*(landed.p[2]-edge)>.36)
   assert(landed.events.includes('jump')&&landed.events.includes('land'))
   assert(!landed.events.some(v=>/vault|ledge|mount|recover/.test(v)),landed.events.join(','))
 }else if(/^(roof|bonnet|parked)/.test(name)){
   const nose=name==='bonnet',parked=name==='parked'
   await press()
   await wait(()=>!!wushanNext.game().p.climb)
   await delay(360);await capture('brace')
   await wait(()=>!wushanNext.game().p.climb&&wushanNext.game().p.grounded)
   const onto=await capture('onto')
   assert(!onto.ride&&onto.p[1]>(parked?1.25:nose?2.6:3.34))
   if(nose){
     await moving(1);await wait(()=>wushanNext.game().p.x>768.8)
     await stop();await delay(450)
     assert((await capture('roof')).p[1]>3.38)
   }
   if(!handheld)await k.down('Shift')
   if(handheld){
     await el('movement:jump').waitFor({state:'visible',timeout:2200})
     const q=await point(p.locator('#stick'),1),aim={...q,y:q.y-45}
     await touch('touchStart',q);await touch('touchMove',aim)
     const j=await point(el('movement:jump'),2)
     await delay(90);await touch('touchStart',aim,j);await delay(73);await touch('touchEnd')
     await stick(0,-44)
   }else{
     await moving(1);await delay(nose?242:116);await press()
   }
   await wait(()=>wushanNext.game().p.vy>2.2)
   await delay(250);await capture('takeoff')
   await wait(park=>{const a=wushanNext.game().p;return a.grounded&&a.y<(park?.34:2.23)},parked)
   await stop()
   if(!handheld)await k.up('Shift')
   await delay(680)
   const end=await capture('return')
   assert(end.events.includes('jump')&&end.events.includes('land')&&!end.events.includes('support.recover')&&!end.ride)
 }else{
   const fast=name==='leap',feet=[]
   if(fast){await k.down('a');await k.down('Shift');await wait(()=>wushanNext.game().p.speed>5.4)}
   for(const phase of [.973,.473]){
     if(fast)await wait(target=>{const u=wushanNext.game().p.stride.phase;return Math.abs(u-target)<.044},phase,3900)
     await press()
     await wait(()=>wushanNext.game().p.vy>3)
     await delay(278)
     const middle=await capture('flight'+feet.length)
     assert(!middle.route&&!middle.ground)
     const loaded=middle.knees[middle.jumpFoot],lead=middle.knees[1-middle.jumpFoot]
     const push=(lead[0]-loaded[0])*Math.sin(middle.yaw)+(lead[2]-loaded[2])*Math.cos(middle.yaw)
     assert(push>(fast?.21:.056),'the rendered knee did not change with the push-off foot')
     feet.push(middle.jumpFoot)
     await wait(()=>wushanNext.game().p.grounded)
     await delay(fast?155:550)
   }
   if(fast){await k.up('a');await k.up('Shift')}
   await delay(790)
   const end=await capture('recover')
   assert.deepEqual(end.events.filter(e=>e==='jump'||e==='land'),['jump','land','jump','land'])
   assert.notEqual(feet[0],feet[1],'same takeoff foot at opposite phases')
 }
})

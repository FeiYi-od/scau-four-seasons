// SPDX-License-Identifier: MIT
// Stock phone and keyboard on the campus. Observe the actor actually in the scene.
import {launch} from './browser.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const out=join(process.env.OUTPUT??'local/v15','handset')
mkdirSync(out,{recursive:true})
const b=await launch(),errors=[],frames=[]
const p=await b.newPage({viewport:{width:1280,height:760}})
const k=p.keyboard
p.on('pageerror',e=>errors.push(e.stack??e.message))
const wait=f=>p.waitForFunction(f,null,{timeout:18000})
const sample=async(tag,photo=true)=>{
 const f=await p.evaluate(()=>{
   const {rig}=wushanNext.actors[0].skin.human,g=wushanNext.game()
   const point=b=>b.getWorldPosition(b.position.clone())
   const device=point(rig.phone),wrist=point(rig.handL),fingers=point(rig.fingersL)
   return {screen:rig.phone.visible,left:device.distanceTo(wrist),grasp:device.distanceTo(fingers),
    reach:device.distanceTo(point(rig.head)),overlay:wushan.overlay(),p:g.p.point(),
    low:g.p.crouch,ride:g.ride,first:wushanNext.input.first,speed:g.p.speed}
 })
 frames.push({tag,...f});console.log(tag,f.screen,f.overlay,f.left.toFixed(3),f.grasp.toFixed(3),f.reach.toFixed(3))
 if(photo){await p.mouse.move(-10,-10);await p.screenshot({path:join(out,tag+'.jpg'),quality:95})}
 return f
}
const raise=async tag=>{
 await k.press('p')
 await wait(()=>wushan.overlay()==='home'&&Number(document.querySelector('#modal').style.getPropertyValue('--lift'))>=.999)
 await p.waitForTimeout(260)
 const f=await sample(tag)
 assert.ok(f.screen&&f.left<.19&&f.grasp<.115&&f.reach<.64,tag)
}
const close=async()=>{
 await k.press('p')
 await wait(()=>!wushanNext.actors[0].skin.human.rig.phone.visible&&wushan.overlay()!=='home')
 await p.waitForTimeout(220)
}
try{
 await p.goto(process.env.BASE+'?movement=1&qa#here_7450_-5560_0_0_600')
 await wait(()=>!!window.wushanNext?.actors?.length&&!!window.wushan?.overlay)
 await p.mouse.move(-5,-5)
 await p.waitForTimeout(970)
 assert.ok(!(await sample('idle',false)).screen)
 await raise('reading')
 const screen=async key=>{
   await p.locator(key).first().click({timeout:2600})
   await p.mouse.move(-5,-5)
 }
 const rev=await p.evaluate(()=>wushanNext.activity().revision)
 await screen('#handset [data-action="settings"]')
 await p.waitForTimeout(170)
 const tap=await sample('touch')
 assert(tap.screen)
 await wait(()=>wushan.overlay()==='settings'&&wushanNext.activity().revision>0)
 await p.waitForTimeout(470)
 const detail=await sample('settings')
 assert(detail.screen&&detail.grasp<.115)
 assert((await p.evaluate(()=>wushanNext.activity().revision))>rev)
 await screen('#handset [data-action="phone-back"]')
 await wait(()=>wushan.overlay()==='home')
 await p.waitForTimeout(650)
 await screen('#handset [data-action="photo"]')
 await wait(()=>!document.querySelector('#camera').hidden)
 await p.waitForTimeout(550)
 assert(!(await sample('rearLens')).screen)
 await screen('#camera [data-action="camera"]')
 await p.waitForTimeout(640)
 const selfie=await sample('selfie')
 assert(!selfie.screen&&selfie.left<.14&&selfie.grasp<.065&&selfie.reach>.44)
 await screen('#camera [data-action="shoot"]')
 await wait(()=>!!document.querySelector('#camera img'))
 await p.waitForTimeout(480)
 await sample('saved')
 await screen('#camera [data-action="end-photo"]')
 await wait(()=>document.querySelector('#camera').hidden)
 await p.waitForTimeout(570)
 if(await p.evaluate(()=>!!wushan.overlay()))await close()
 await raise('back')
 await k.down('a')
 await wait(()=>wushanNext.game().p.speed>.82)
 await p.waitForTimeout(515)
 const walk=await sample('moving')
 assert.ok(walk.screen&&walk.grasp<.115&&walk.speed>.5)
 await k.up('a')
 await p.waitForTimeout(690)
 await close()
 await k.press('n')
 await wait(()=>wushanNext.game().p.crouch>.99)
 await raise('low')
 await close()
 await k.press('n')
 await wait(()=>wushanNext.game().p.crouch<.01)
 await k.press('c');await p.waitForTimeout(480)
 await k.press('p')
 await wait(()=>wushan.overlay()==='home')
 await p.waitForTimeout(950)
 const eye=await sample('first')
 assert.ok(eye.first&&!eye.screen)
 await close()
 await k.press('c')
 await p.waitForTimeout(400)
 await k.press('p');await p.waitForTimeout(180);await k.press('p')
 await p.waitForTimeout(940)
 assert.ok(!(await sample('reverse',false)).screen)
 assert.deepEqual(errors,[])
}finally{
 console.log('errors',errors.slice(0,2))
 writeFileSync(join(out,'handset.json'),JSON.stringify({frames,errors},null,2))
 await b.close()
}

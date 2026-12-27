// SPDX-License-Identifier: MIT
// Real campus, one browser. A route and a summon use standard commands.
// A virtual pad supplies buttons, the phone supplies menus and file import.
import assert from 'node:assert/strict'
import {launch,enterWorld,cleanShot,rejectedDraw} from '../../scripts/chrome.mjs'
import {virtualPad} from '../../scripts/qa/room-journey.mjs'
import {mkdirSync} from 'node:fs'
const bow=await launch(),out=process.env.QA_OUT,base=process.env.BASE||'http://127.0.0.1:4187/worlds/campus/'
if(out)mkdirSync(out,{recursive:true})
const p=await bow.newPage({viewport:{width:1280,height:720},locale:'zh-CN'})
p.setDefaultTimeout(7600)
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{const fault=rejectedDraw(m.text());if(fault)errors.push(fault)})
await p.addInitScript(virtualPad)
const shot=async(name)=>{if(out)await cleanShot(p,out+'/'+name+'.jpg')}
const state=async(tag)=>{
 const u=await p.evaluate(()=>{
   const g=wushanNext.game(),q=wushan.data().state.actor
   return {id:g.vehicleId,d:q.destination,ride:g.ride,trip:g.trip?.progress,at:q.p.map(x=>+x.toFixed(2)),yaw:+g.car.yaw.toFixed(3),
    speed:+g.car.speed.toFixed(2),steer:+g.car.steer.toFixed(2),overlay:wushan.overlay(),
    last:wushan.events(0).events.filter(e=>['navigation.arrived','vehicle.recovered','command.rejected','vehicle.impact','vehicle.dismounted'].includes(e.type)).slice(-3).map(e=>[e.type,e.target,e.data?.reason])}
 })
 console.log(tag,JSON.stringify(u));return u
}
const wait=(q,v=null,timeout=8000)=>p.waitForFunction(q,v,{timeout})
const control=c=>p.evaluate(c=>wushan.command(c),c)
const btn=name=>p.locator('button[data-action="'+name+'"]:visible').first()
const pad=async(key=-1,axes=[0,0,0,0])=>p.evaluate(({key,axes})=>{
 const data=window.qaPad
 data.axes=axes;data.buttons.forEach((b,i)=>{b.pressed=i===key;b.value=+b.pressed})
 return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true))))
},{key,axes})
const press=async key=>{await pad(key);await pad()}
async function restore(id){
 await pad(7)
 await wait(()=>wushanNext.game().car.speed>1.8)
 const save=await p.evaluate(()=>JSON.stringify(wushan.data()))
 const {actor,vehicles}=JSON.parse(save).state
 assert.equal(actor.riding,id)
 assert.ok(vehicles[id].speed>1.7)
 await pad(5)
 await wait(()=>Math.abs(wushanNext.game().car.speed)<.16)
 await pad()
 await press(3)
 await wait(()=>!wushanNext.game().onBoard)
 await p.keyboard.press('p')
 await btn('saves').click()
 const [picker]=await Promise.all([p.waitForEvent('filechooser'),btn('import').click()])
 await picker.setFiles({name:'campus.json',mimeType:'application/json',buffer:Buffer.from(save)})
 await wait(()=>document.querySelector('#modal').hidden)
 await wait(id=>wushanNext.game().ride&&wushanNext.game().vehicleId===id,id)
 const restored=await state('restored')
 assert.ok(Math.hypot(...actor.p.map((n,i)=>n-restored.at[i]))<4.5)
 await pad(7)
 await wait(()=>wushanNext.game().car.speed>2)
 await pad(5)
 await wait(()=>Math.abs(wushanNext.game().car.speed)<.15)
 await pad()
}
async function drive(id){
 await p.goto(base+'?qa',{waitUntil:'domcontentloaded',timeout:60000})
 await enterWorld(p,false)
 await wait(()=>!!window.wushanNext?.game)
 await p.waitForTimeout(360)
 await control({type:'visit',p:[175,.1,486.7],yaw:-Math.PI/2,pitch:-.1})
 await wait(()=>Math.abs(wushanNext.game().p.z-486.7)<.18)
 const yaw=await p.evaluate(()=>wushanNext.input.yaw)
 await pad(-1,[0,0,.7,0])
 await p.waitForTimeout(290)
 await pad()
 assert.ok(await p.evaluate(v=>Math.abs(Math.sin(wushanNext.input.yaw-v))>.1,yaw),'look stick')
 await control({type:'look',yaw:-Math.PI/2,pitch:-.1})
 await control({type:'summon',id})
 await wait(id=>wushan.actor().focus?.id===id,id)
 await press(3)
 await wait(id=>wushanNext.game().vehicleId===id&&wushanNext.game().ride,id)
 await state('mounted')
 await pad(7)
 await wait(()=>wushanNext.game().car.speed>1.5)
 await pad(5)
 await wait(()=>Math.abs(wushanNext.game().car.speed)<.1)
 await pad(6)
 await wait(()=>wushanNext.game().car.speed<-.31)
 await pad(5)
 await wait(()=>Math.abs(wushanNext.game().car.speed)<.1)
 await pad()
 await state('triggers')
 await restore(id)
 await control({type:'pin',p:[227,1.655,486.7]})
 await wait(()=>wushan.data().state.actor.destination==='navigation.pin')
 const r=await p.evaluate(()=>{const r=wushan.route('navigation.pin');return {mode:r.mode,reachable:r.reachable,points:r.points?.length}})
 console.log('route',r);assert.ok(r.mode==='ride'&&r.reachable)
 await p.keyboard.press('p')
 await btn('garage').click()
 await btn('autodrive').waitFor()
 await p.waitForSelector('.bike-preview[data-spin]')
 await shot(id+'-garage')
 await btn('autodrive').click()
 await wait(()=>wushanNext.game().car.speed>.95)
 await state('auto')
 // A deliberate brake must end the route follower before the next steer.
 await pad(5)
 await wait(()=>Math.abs(wushanNext.game().car.speed)<.12)
 await pad()
 await p.waitForTimeout(340)
 assert.ok(await p.evaluate(()=>Math.abs(wushanNext.game().car.speed)<.18))
 await p.keyboard.press('i')
 await wait(()=>wushanNext.game().car.speed>.95)
 await p.keyboard.press('o')
 const view=await p.evaluate(()=>new Promise(resolve=>{
   let start,minHeight=Infinity,minDistance=Infinity,frames=0
   const read=t=>{
     start??=t
     const {eye}=wushanNext.activity(),c=wushanNext.game().car
     minHeight=Math.min(minHeight,eye[1]-c.y)
     minDistance=Math.min(minDistance,Math.hypot(eye[0]-c.x,eye[1]-c.y,eye[2]-c.z))
     ++frames
     if(t-start>=1850)return resolve({frames,minDistance,minHeight})
     requestAnimationFrame(read)
   }
   requestAnimationFrame(read)
 }))
 console.log('lens',view)
 await shot(id+'-cinema')
 assert.ok(view.frames>8&&view.minDistance>1.78&&view.minHeight>.65,'exterior travel camera')
 await p.keyboard.press('o')
 const before=await state('camera')
 const end=Date.now()+29000
 let last=before
 do{
   await p.waitForTimeout(1150)
   last=await state('drive')
 }while(Date.now()<end&&(Math.abs(last.speed)>.1||last.at[0]<186))
 assert.ok(last.last.some(e=>e[0]==='navigation.arrived'&&e[1]==='navigation.pin'))
 assert.ok(last.ride&&Math.abs(last.speed)<.2&&last.at[0]>219&&Math.abs(last.at[2]-486.7)<4,'navigation and auto stop')
 await p.keyboard.press('p')
 await btn('settings').click()
 await btn('ride-reset').click()
 await btn('ride-reset-confirm:'+id).click()
 await wait(()=>wushan.events(0).events.some(e=>e.type==='vehicle.recovered'))
 await wait(id=>wushanNext.game().ride&&wushanNext.game().vehicleId===id,id)
 await state('recovered')
 await p.keyboard.press('p')
 await btn('garage').click()
 await btn('use').click()
 await wait(()=>!wushanNext.game().onBoard)
 const foot=await state('walk')
 assert.ok(foot.last.some(([event])=>event==='vehicle.dismounted'))
}
try{
 for(const id of (process.env.QA_IDS||'fleet.blue fleet.so7').split(' '))await drive(id)
 assert.deepEqual(errors,[])
 console.log('PASS')
}catch(e){await state('failure').catch(()=>{});await shot('failure').catch(()=>{});console.log(errors);throw e}
finally{await bow.close()}

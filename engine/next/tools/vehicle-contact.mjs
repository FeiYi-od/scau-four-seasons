// SPDX-License-Identifier: MIT
// Arrange starting poses and drive with the campus controls.
// In the head-on case give the second car a single initial velocity.
import {launch} from './browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const base=process.env.BASE??'http://127.0.0.1:4187/worlds/campus/'
const root=process.env.OUTPUT??'local/v15/contacts'
const cases=process.argv.slice(2)
if(!cases.length)cases.push('bus:so7:push:-.97:.32','pair:coach:head:-.95:.43','side:so7:side:-.94:.36','offset:coach:offset:-.88:.47')
const b=await launch()
try{
for(const args of cases){
 const [name,model='so7',kind='push',a='0.88',d='.35']=args.split(':')
 const id=kind==='offset'?'fleet.parcel42':'fleet.coach.yuehan',head=kind==='head',side=kind==='side'
 const out=join(root,name)
 mkdirSync(out,{recursive:true})
 const p=await b.newPage({viewport:{width:1440,height:810},deviceScaleFactor:1}),k=p.keyboard
 const errors=[],log=[]
 const wait=(f,x=null,t=30000)=>p.waitForFunction(f,x,{timeout:t,polling:'raf'})
 const sleep=t=>p.waitForTimeout(t)
 p.on('pageerror',e=>errors.push(e.message))
 p.on('response',r=>{if(r.status()>=400)errors.push(r.url()+' '+r.status())})
 const snap=async tag=>{
   const r=await p.evaluate(tag=>{
      const t=measure()
      return {...t,tag}
   },tag)
   log.push(r)
   console.log(name,tag,r.tick,...[r.x,r.speed,r.other,r.roll,r.spin,r.travel].map(n=>+n.toFixed(3)),r.hit)
   await p.mouse.move(-10,-10)
   await p.screenshot({path:join(out,tag+'.jpg'),quality:94})
   return r
 }
 let proof
 try{
   await p.goto(base+'?movement=1&qa'+(model==='so7'?'':'&vehicle='+model))
   await wait(()=>window.wushanNext?.stats?.().frames>20,null,32000)
   await p.mouse.move(-8,-8);await k.press('Shift');await sleep(570)
   await k.press('e')
   await wait(()=>wushanNext.game().ride)
   await sleep(260)
   const placed=await p.evaluate(({id,kind,model,head,side,a,d})=>{
     const g=wushanNext,s=g.game(),c=s.car,w=s.g.live.w
     if((s.mount?.id??'so7')!==model)throw Error('wrong car '+s.mount?.id)
     const e=w.defs.get(id),u=w.state.vehicles[id]
     if(u.service)throw Error('service in progress')
     const q=side?0:head?-Math.PI/2:Math.PI/2
     const length=e.body.size[side?0:2],span=c.dims.length/2+length/2
     const space=head?10.7:kind==='offset'?6.85:kind==='side'?3.4:1.76
     const start=c.x-span-space,p0=[start,c.y+e.ride.offset[1],c.z+(kind==='offset'?1.26:0)]
     w.physics.warp(id,p0,[0,Math.sin(q/2),0,Math.cos(q/2)])
     Object.assign(u,{yaw:q,pitch:0,roll:0,speed:0})
     s.refresh()
     const first=w.events.seq
     window.launchPair=()=>{
       if(head){u.coast={cause:Math.max(1,w.events.seq),slide:{x:10.7,z:0,spin:0,source:'fleet.street.teaching-sedan'}};u.speed=10.7}
     }
     g.input.yaw=c.yaw+Number(a);g.input.pitch=Number(d);g.input.lastLook=s.time+60
     window.measure=()=>{
       const x=w.physics.p(id)[0]
       return {ms:performance.now(),tick:s.tick,x:c.x,z:c.z,yaw:c.yaw,roll:c.roll,pitch:c.pitch,
        speed:c.speed,side:c.side,other:x,otherZ:w.physics.p(id)[2],travel:start-x,otherSpeed:u.coast?.slide?.x??0,
        spin:u.yaw-q,hit:s.events.some(e=>e.name==='car.displace'),eye:g.camera.position.toArray()}
     }
     const rows=[]
     let active=true
     const poll=()=>{if(active){rows.push(measure());requestAnimationFrame(poll)}}
     window.finishPair=()=>{active=false;return {rows,contacts:w.events.since(first).events.filter(e=>e.type.startsWith('vehicle.'))}}
     poll()
     return {first,id,name:e.name,initial:p0,span,space,loading:s.car.loadedMass,manualLook:[g.input.yaw,g.input.pitch]}
   },{id,kind,model,head,side,a,d})
   await sleep(1120)

   await sleep(300)
   const before=await snap('before')
   await k.down('w')
   if(head){await wait(()=>wushanNext.game().car.speed>4);await p.evaluate(()=>launchPair())}
   await wait(()=>measure().hit,null,8000)
   if(head||kind==='offset')await k.up('w')
   const impact=await snap('bump')
   await sleep(head?640:kind==='offset'?1280:1980)
   const press=await snap('roll')
   await k.up('w')
   await k.down('Space')
   await wait(()=>Math.abs(wushanNext.game().car.speed)<.04)
   await sleep(670)
   await k.up('Space')
   const stop=await snap('settled')
   await k.down('s')
   await wait(x=>wushanNext.game().car.x>x+1.25,stop.x,4200)
   await k.up('s');await k.down('Space');await sleep(930);await k.up('Space')
   const last=await snap('back')
   const recorded=await p.evaluate(()=>finishPair())
   proof={placed,...recorded}
   const contact=proof.contacts.find(e=>e.subject===id&&e.type==='vehicle.displaced')
   assert(contact,'Expected an impulse on '+id)
   assert(last.x-stop.x>1.18)
   assert(contact.data.impulse>0&&contact.data.mass>0)
   if(head){
     const i=proof.rows.findIndex(r=>r.hit)
     assert(i>0&&proof.rows[i-1].speed>0&&proof.rows[i-1].otherSpeed>0)
     assert(proof.rows[i].speed<0&&Math.abs(proof.rows[i].otherSpeed)<proof.rows[i-1].otherSpeed)
   }else{
     assert(press.travel-before.travel>.5)
     if(kind==='push'||side)assert(press.travel-impact.travel>.5)
     assert(stop.travel+.01>=press.travel)
     assert(Math.abs(stop.travel-last.travel)<.1)
   }
   if(kind==='offset')assert(Math.max(...proof.rows.map(a=>Math.abs(a.spin)))>.03)
 }catch(e){errors.push(e.message);await p.screenshot({path:join(out,'issue.jpg'),quality:93}).catch(()=>{})}
 finally{
   console.log(name,errors)
   writeFileSync(join(out,'drive.json'),JSON.stringify({model,kind,id,errors,log,...proof}))
   if(errors.length)process.exitCode=1
   await p.close()
 }
}
}finally{await b.close()}

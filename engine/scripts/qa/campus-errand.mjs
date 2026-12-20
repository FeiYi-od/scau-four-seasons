// SPDX-License-Identifier: MIT
// One ordinary session using the actual keyboard, camera toggle and phone.
// The capture API advances the clock and observes only. No poses, spawns,
// commands, map travel, activity shortcuts or spectator cameras.
// ERRAND=1 starts an optional observational activity in the public author kit.
// It does not supply a ride, move the player or generate the ball.
const errand=process.env.ERRAND==='1'
import {launch} from '../chrome.mjs'
import {PerspectiveCamera,Vector3} from 'three'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
const dir=process.env.QA_OUT||'local/runs/campus-errand'
mkdirSync(dir,{recursive:true})
url.searchParams.set('capture','')
const bike='fleet.blue',ball='sport.entryball'
const spec=JSON.parse(readFileSync(new URL('../../content/vehicles/parking.json',import.meta.url))).vehicles.find(e=>e.asset==='blue')
const browser=await launch(), viewport=process.env.TALL?{width:412,height:890}:{width:1366,height:768}
const p=await browser.newPage({viewport,locale:'zh-CN'}),K=p.keyboard,M=p.mouse
const errors=[],trace=[],stages=[],keys=new Set()
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION|shader error/i.test(m.text()))errors.push(m.text().slice(0,300))})
const dist=(p,q)=>Math.hypot(q[0]-p[0],q[2]-p[2])
const aim=(p,q)=>Math.atan2(p[0]-q[0],p[2]-q[2])
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
const pt=(x,z)=>[x,0,z]
const round=x=>x?.map(n=>Number(n.toFixed(2)))
let r,stage='start',passed=false,prefix=0
const tag=()=>[r.tick,round(r.p),r.yaw.toFixed(3),round(r.bike),r.speed.toFixed(2),'head '+r.vehYaw.toFixed(2),r.focus?.id??'-',r.hold,r.held,r.seated?.slot,r.coast]
const hold=async(...wanted)=>{
  for(const k of keys)if(!wanted.includes(k)){await K.up(k);keys.delete(k)}
  for(const k of wanted)if(!keys.has(k)){await K.down(k);keys.add(k)}
}
const click=async id=>p.locator('#modal:not(.stowing) [data-action="'+id+'"]:visible').first().click({timeout:6000})
const clean=async()=>{if(!await p.evaluate(()=>!!document.pointerLockElement))await M.move(-11,-11);await p.evaluate(()=>document.activeElement?.blur())}
const step=async n=>{
 r=await p.evaluate(([n,bike,ball])=>{
  const api=wushan,f=api.renderSteps(n),s=api.data(),x=api.actor(),a=s.state.actor,v=s.state.vehicles[bike]
  return {tick:f.tick,p:a.p,v:a.v,yaw:a.yaw,pitch:a.pitch,facing:a.facing?.yaw,change:a.transition?.kind,duration:a.transition?.duration,index:a.transition?.index,
   riding:a.riding,helmet:a.helmet,seated:a.seated,held:a.held,hold:a.dribble?.mode,focus:x.focus,storage:x.storage,
   retrieve:x.retrieve,ball:s.objects[ball].p,bike:s.objects[bike].p,vehYaw:v.yaw,speed:v.speed,odo:v.odometer,coast:!!v.coast,
   tilt:v.roll,fall:v.fall?.phase,grounded:a.grounded,joints:f.joints,issue:f.metrics.campus?.errors??[],camera:f.camera,paused:f.paused}
 },[n,bike,ball])
 trace.push({stage,keys:[...keys],...r})
 assert(!r.issue?.length,r.issue?.join(','))
 return r
}
const advance=async(n,h=9)=>{while(n>0){const t=Math.min(h,n);await step(t);n-=t}}
// Conservative head volume and the actual radius of sport.entryball.
// Compare the cones subtended at the lens so changing FOV, resolution or
// camera distance cannot by itself make a hidden ball pass the test.
const headGap=({camera,joints,ball})=>{
 const eye=new Vector3(...camera.eye)
 const head=new Vector3(...joints.head).sub(eye)
 head.y+=.085
 const centre=new Vector3(...ball).sub(eye)
 return (Math.sin(head.angleTo(centre))-.122/centre.length())*head.length()-.156
}
const measure=()=>{
 const cam=new PerspectiveCamera(r.camera.fov,viewport.width/viewport.height,.055,330)
 cam.position.fromArray(r.camera.eye);cam.quaternion.fromArray(r.camera.q);cam.updateMatrixWorld()
 const project=p=>new Vector3().fromArray(p).project(cam).toArray().slice(0,2)
 const marks=Object.fromEntries(Object.entries(r.joints).map(([k,p])=>[k,project(p)]))
 return {marks,ball:project(r.ball),distance:cam.position.distanceTo(new Vector3(...r.joints.head)),fov:r.camera.fov}
}
const photo=async name=>{
 await clean()
 stage=name
 const label=String(++prefix).padStart(2,'0')+'-'+name
 console.log(label,JSON.stringify(tag()))
 stages.push({label,frame:trace.length,measure:measure(),...r})
 await p.screenshot({path:join(dir,label+'.png')})
}
const turn=async(yaw,pitch=-.105)=>{
 const rot=2.2/90,elev=1.38/90
 for(let i=0;i<46;i++){
  const x=wrap(yaw-r.yaw),y=pitch-r.pitch
  const nx=Math.round(Math.abs(x)/rot),ny=Math.round(Math.abs(y)/elev)
  if(!nx&&!ny)return
  const press=[]
  if(nx)press.push(x>0?'ArrowLeft':'ArrowRight')
  if(ny)press.push(y>0?'ArrowUp':'ArrowDown')
  for(const k of press)await K.down(k)
  await step(Math.min(10,nx||999,ny||999))
  for(const k of press)await K.up(k)
 }
 throw Error('cannot turn '+yaw+' / '+JSON.stringify(tag()))
}
// Walk to a point with ordinary direction keys, allowing braking distance.
const walk=async(x,z,{pitch=-.10,run=true,precision=.14}={})=>{
 const dest=pt(x,z)
 if(dist(r.p,dest)<precision)return
 await hold()
 await turn(aim(r.p,dest),pitch)
 let best=Infinity,stuck=0
 for(let i=0;i<220;i++){
  const d=dist(r.p,dest)
  const v=Math.hypot(r.v[0],r.v[2])
  const stop=Math.max(precision*.72,v*v/44-.005)
  if(d<stop+.046)break
  if(best>d+.015){best=d;stuck=0}else if(++stuck>15)throw Error('walk blocked '+[x,z]+' at '+JSON.stringify(tag()))
  const desired=aim(r.p,dest)
  if(Math.abs(wrap(desired-r.yaw))>.06&&d>1.5){await hold();await turn(desired,pitch)}
  if(run&&d>2.7)await hold('w','Shift');else await hold('w')
  await step(Math.min(10,Math.max(2,Math.round((d-stop)*90/Math.max(v,.8)))))
 }
 await hold();await advance(22)
 assert(dist(r.p,dest)<precision+.26,'near '+[x,z]+' / '+JSON.stringify(tag()))
}
const finish=async (name)=>{
 if(!r.change)await step(4)
 assert(r.change,'missing '+name+' '+JSON.stringify(tag()))
 let mid=false
 for(let i=0;r.change&&i<80;i++){
   if(!mid&&r.index>r.duration*.61){await photo(name);mid=true}
   await step(9)
 }
 await advance(21)
 assert(!r.change)
}
const phone=async()=>{
 await hold();await K.press('p');await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000',null,{timeout:12000})
}
const inspect=async()=>{
 const snapshot=await p.evaluate(()=>({build:document.querySelector('script[src*=engine]')?.getAttribute('src'),rec:wushan.record(),events:wushan.events(0)}))
 const events=snapshot.events.events
 writeFileSync(join(dir,'record.json'),JSON.stringify(snapshot.rec))
 writeFileSync(join(dir,'events.json'),JSON.stringify(events))
 writeFileSync(join(dir,'trace.json'),JSON.stringify(trace))
 writeFileSync(join(dir,'stages.json'),JSON.stringify(stages,null,2))
 const invalid=events.filter(e=>['actor.travelled','actor.recovered','command.rejected','transfer.cancelled','transfer.blocked','vehicle.impact','actor.blocked','grip.broken'].includes(e.type)||e.origin==='agent'||e.origin==='debug')
 const bad=snapshot.rec.steps.filter(s=>s.origin!=='player'||['travel','debug.pose'].includes(s.cmd.type))
 const trend=events.filter(e=>/^(vehicle\.|seat\.|tether\.|basket\.|shelter\.|gate\.|door\.|item\.|carry\.|grip\.|actor\.blocked|command\.rejected)/.test(e.type)).map(e=>[e.tick,e.type,e.subject,e.target])
 const done=errors.length===0&&invalid.length===0&&bad.length===0
 const at=(label)=>stages.find(s=>s.label.endsWith('-'+label))
 const ordered=[
  ['vehicle.summoned',bike],['vehicle.mounted','player',bike],['vehicle.dismounted','player',bike],
  ['vehicle.parked',bike],['gate.opened','arena.door.north-left'],['seat.occupied','player',at('rest')?.seated?.slot],
  ['seat.vacated','player'],['grip.taken','player',ball],['gate.opened','arena.door.north-left'],
  ['grip.released','player',ball],['basket.entered',bike,ball],['vehicle.mounted','player',bike],
  ['vehicle.dismounted','player',bike],['basket.left',bike,ball]
 ]
 let last=-1
 const missing=ordered.find(([type,subject,target])=>{
  const hit=events.findIndex((e,i)=>i>last&&e.type===type&&e.subject===subject&&(!target||e.target===target))
  if(hit<0)return true
  last=hit;return false
 })
 const stats=passed?{
  kmhAtExit:at('coast-before').speed*3.6,
  riderMetres:dist(at('separated').p,at('coast-ended').p),
  bikeMetres:dist(at('separated').bike,at('coast-ended').bike),
  loadedMetres:at('stopped').odo-at('return').odo,
  ticks:r.tick,
  seat:at('rest').measure,
  floor:at('floor-target').measure,
  clearances:['floor-target','near-target'].map(label=>headGap(at(label)))
 }:undefined
 const readable=stats&&stats.clearances.every(g=>g>0)&&['head','hip','kneeL','kneeR'].every(k=>
  stats.seat.marks[k].every(v=>Math.abs(v)<.95))
 const summary={build:snapshot.build,passed:passed&&done&&!missing&&readable,missing,stats,url:url.href,errors,invalid,bad,trend,samples:trace.length,events:events.length,commands:snapshot.rec.steps.length}
 writeFileSync(join(dir,'report.json'),JSON.stringify(summary,null,2))
 console.log('audit',summary.build,trace.length,summary.events,summary.commands,'invalid',invalid.length,invalid[0]?.type,invalid[0]?.data,'bad',bad.length,'errors',errors.length)
 if(passed){
  assert.equal(missing,undefined)
  assert.deepEqual(errors,[]);assert.deepEqual(invalid,[]);assert.deepEqual(bad,[])
  assert(readable,'camera hides the seat or the ball: '+JSON.stringify(stats))
 }
}
try{
 await p.goto(url.href)
 await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:90000})
 await p.evaluate(()=>wushan.warm())
 await clean();await advance(36)
 assert(dist(r.p,pt(97,467))<.3)
 await photo('plaza')
 if(errand){
   await phone();await click('addon:errand.club')
   await photo('club')
   await click('invoke:errand.club.carry')
   await p.waitForFunction(()=>document.querySelector('#modal').hidden)
   await advance(54)
   const started=await p.evaluate(()=>wushan.data().state.challenge)
   assert.equal(started?.id,'errand.home')
 }
 await walk(103,476)
 await walk(109.5,484.7)
 await turn(-Math.PI*.5,-.113)
 await advance(30)
 await photo('road')
 await phone();await click('garage');await click('unit:'+bike)
 await p.waitForTimeout(320)
 await photo('phone')
 await click('summon:'+bike)
 await p.waitForFunction(()=>document.querySelector('#modal').hidden)
 await advance(58)
 await photo('summoned')
 assert(dist(r.p,r.bike)<2.6)
 await turn(aim(r.p,r.bike),-.23);await advance(33)
 await K.press('e');await finish('mount')
 assert.equal(r.riding,bike)
 await turn(r.vehYaw,-.11)
 await photo('mounted')
 await hold('w')
 for(let j=0;j<135&&r.p[0]<134;j++){
   await step(10)
   if(j===14){await K.press('b');await photo('cruise')}
 }
 await hold();await advance(5)
 assert(r.speed>4.5)
 await photo('coast-before')
 await K.press('e')
 for(let j=0;j<12;j++){
  await step(6)
  if(j===3)await photo('dismount')
 }
 assert(!r.riding&&r.coast&&r.helmet===bike)
 await photo('separated')
 const clear={p:r.p,b:r.bike}
 for(let j=0;j<100&&r.coast;j++)await step(10)
 await photo('coast-ended')
 assert(!r.coast&&Math.abs(r.speed)<.01)
 assert(dist(clear.b,r.bike)>1.5)
 assert(dist(clear.p,r.p)<1.5)
 const parked=[...r.bike]
 await walk(146.5,492)
 await walk(146.5,504.4)
 await photo('approach')
 await walk(146.5,514,{run:false})
 await photo('door')
 await walk(146.5,519.75,{run:false})
 await photo('lobby')
 await walk(151.22,518.25,{run:false})
 // The seat faces the gym. Behind the player there is real glass.
 await turn(0,-.31);await advance(39);await photo('seat-focus')
 assert(r.focus?.kind==='sit')
 await K.press('e');await finish('sit-down')
 assert(r.seated)
 await photo('rest')
 await turn(-1.1,-.15);await advance(48);await photo('side-rest')
 await K.press('e');await finish('get-up')
 assert(!r.seated)
 await photo('stand')
 await walk(146.5,519.75,{run:false})
 await walk(146.5,530.5)
 await photo('tunnel')
 // The warm-up ball is on the floor. Keep it while crossing the
 // retracting north entrance, then find the bike where it coasted to.
 await walk(146.5,538.98,{pitch:-.22})
 await turn(aim(r.p,r.ball),-.59);await advance(42)
 assert.equal(r.focus?.id,ball)
 await photo('floor-target')
 await walk(146.07,539.65,{run:false,pitch:-.37})
 await turn(aim(r.p,r.ball),-.92);await advance(44)
 await photo('near-target')
 await K.press('c');await advance(25)
 await turn(aim(r.p,r.ball),-1.02);await advance(42)
 await photo('floor-ball')
 assert.equal(r.focus?.id,ball)
 await K.press('g');await advance(24);await photo('reach')
 await advance(84);await photo('grip')
 assert.equal(r.held,ball)
 if(r.hold&&r.hold!=='hold'){await K.press('r');await advance(55)}
 await turn(0,-.18);await advance(28)
 await K.press('c');await advance(35)
 await walk(146.5,538.2,{run:false,pitch:-.17})
 await photo('face-exit')
 await walk(146.5,535,{run:false})
 assert.equal(r.held,ball)
 await photo('rail')
 await walk(146.5,520.5,{run:false})
 await photo('exit-lobby')
 await walk(146.5,516.3,{run:false});await photo('exit-door')
 assert.equal(r.held,ball)
 await walk(146.5,509,{run:false});await photo('outside')
 assert.equal(r.held,ball)
 await walk(146.5,494)
 assert(dist(r.bike,parked)<.1)
 await photo('locate')
 const rack=(side=1)=>{
  const [x,,z]=spec.basket.floor,c=Math.cos(r.vehYaw),s=Math.sin(r.vehYaw)
  const m=pt(r.bike[0]+x*c+z*s,r.bike[2]-x*s+z*c)
  return {m,d:pt(m[0]+.69*c*side,m[2]-.69*s*side)}
 }
 const cargo=async()=>await p.evaluate(bike=>wushan.fleet({limit:500}).items.find(o=>o.id===bike)?.basket,bike)
 const nearRack=async(returning=false)=>{
  const side=Math.cos(r.vehYaw)*(r.p[0]-r.bike[0])-Math.sin(r.vehYaw)*(r.p[2]-r.bike[2])>0?1:-1
  const {m,d}=rack(side)
  if(!returning)await walk(d[0],d[2]+1.23,{pitch:-.24})
  await walk(d[0],d[2],{run:false,pitch:-.28,precision:.085})
  await turn(aim(r.p,m),-.48);await advance(108)
 }
 await nearRack()
 await photo('line-up')
 assert(r.storage?.inside&&r.storage.id===bike)
 await K.press('e');await advance(99);await photo('cargo')
 assert.deepEqual(await cargo(),[ball])
 const inside=await p.evaluate(([item,bike])=>wushan.cargo(item,bike),[ball,bike])
 assert(inside.state==='loaded'&&inside.loaded&&inside.fits&&inside.carrier===bike)
 await K.press('e');await finish('mount-loaded')
 assert.equal(r.riding,bike)
 await turn(r.vehYaw,-.14);await advance(24);await photo('return')
 await K.press('c');await advance(21);await turn(r.vehYaw,-.43);await advance(24)
 const odo=r.odo
 await hold('w');await advance(219);await hold()
 await photo('first-speed')
 assert(r.speed>6)
 await hold('Space');await advance(180);await hold();await advance(27)
 await photo('stopped')
 assert(r.odo-odo>12&&Math.abs(r.speed)<.001)
 assert.deepEqual(await cargo(),[ball])
 await K.press('c');await advance(21);await turn(r.vehYaw,-.19);await advance(27)
 await K.press('e');await finish('return-stand')
 assert(!r.riding)
 await photo('on-foot')
 await nearRack(true)
 await photo('take-back')
 assert.equal(r.retrieve,ball)
 await K.press('g');await advance(78);await photo('collected')
 assert.equal(r.held,ball)
 assert.deepEqual(await cargo(),[])
 const returned=await p.evaluate(([item,bike])=>wushan.cargo(item,bike),[ball,bike])
 assert(returned.state==='held'&&!returned.loaded&&returned.fits&&returned.carrier==='player')
 await turn(-.25,-.17);await advance(54)
 await photo('returned')
 if(errand){
   const summary=await p.evaluate(()=>({state:wushan.data().state,events:wushan.events(0).events}))
   const chain=summary.events.filter(e=>e.type==='activity.waypoint'&&e.subject==='errand.home')
     .map(hit=>summary.events.find(e=>e.id===hit.cause)?.type)
   assert.deepEqual(chain,['grip.taken','basket.entered','vehicle.mounted','vehicle.dismounted','basket.left'])
   const completed=summary.events.filter(e=>e.type==='activity.completed'&&e.subject==='errand.home')
   assert.equal(completed.length,1)
   assert.equal(summary.state.flags['errand.trips'],1)
   assert.equal(summary.events.find(e=>e.type==='state.changed'&&e.data.key==='errand.trips')?.cause,completed[0].id)
   await phone();await click('activities')
   const score=p.locator('[data-action="start:errand.home"] .personal-best')
   assert.equal(await score.textContent(),'已送回 1 次')
   await score.scrollIntoViewIfNeeded();await photo('score')
 }
 passed=true
}catch(e){
 console.error('FAIL',e)
 if(r)await photo('failure').catch(()=>{})
 throw e
}finally{
 try{if(r)await inspect()}finally{await browser.close()}
}

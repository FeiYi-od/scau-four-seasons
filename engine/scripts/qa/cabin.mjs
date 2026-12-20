// SPDX-License-Identifier: MIT
// Stage only the initial visit. All driving and leaving use regular input.
import {launch,wakeControls} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
const b=await launch()
const out=process.env.QA_OUT||'local/cab'
mkdirSync(out,{recursive:true})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','');url.searchParams.set('debug','')
const mobile=Boolean(process.env.MOBILE),errors=[],records=[]
const page=await b.newPage({viewport:mobile?{width:844,height:390}:{width:1344,height:792},isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
page.on('pageerror',e=>errors.push(e.message))
page.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,260))})
const item=JSON.parse(readFileSync('content/vehicles/'+(process.env.CATALOG||'coach-parked')+'.json')).units.find(u=>u.key===(process.argv[2]||'paifang'))
const {id,yaw,approach}=item
const exitSign=item.exit,street=id.startsWith('fleet.street.'),gas=exitSign<0?'s':'w'
assert([1,-1].includes(exitSign))
const key=page.keyboard
const cdp=await page.context().newCDPSession(page)
const input=(type,pt,id=1)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{id,...pt}]:[]})
const film=Boolean(process.env.FILM),takes=[]
let frames=0,started=0
async function interact(code,action){
  if(!mobile)return key.press(code)
  const button=page.locator('[data-action="'+action+'"]:visible').first()
  if(!await page.locator('#stick.pressed').count()){
    await wakeControls(page,true)
    return button.tap({timeout:5000})
  }
  // A separate locator.tap starts a new primary pointer. Use this same
  // session and release only the second finger, keeping the stick held.
  const {x,y,width,height}=await button.boundingBox({timeout:5000})
  const at={x:x+width/2,y:y+height/2}
  await input('touchStart',at,2)
  await input('touchEnd',at,2)
  assert.equal(await page.locator('#stick.pressed').count(),1)
}
async function step(n,label,look){
  if(film&&n>3){
    let end
    for(let i=0;i<n;i+=3)end=await step(Math.min(n-i,3),i+3>=n?label:undefined,i===0?look:undefined)
    return end
  }
  const row=await page.evaluate(({n,id,look,show})=>{
    if(look)wushan.command({type:'look',yaw:look[0],pitch:look[1]})
    let f
    for(let i=0;i<Math.max(n,1);i+=6)f=wushan.renderSteps(Math.min(6,n-i))
    const data=wushan.data(),a=data.state.actor
    return {tick:f.tick,actor:a,cam:f.camera,view:wushan.actor().camera.view,vehicle:data.state.vehicles[id],body:data.objects[id],
      ...(show&&{metrics:f.metrics.fleet,joints:f.joints,screen:f.screen})}
  },{n,id,look,show:!!label})
  if(film&&started){
    const target=Math.floor((row.tick-started)/3)
    if(target>frames){
      takes.push({tick:row.tick,p:row.actor.p,shaft:row.vehicle.engine,frame:frames,label,gear:row.vehicle.engine?.gear,metres:row.vehicle.odometer})
      await page.screenshot({quality:93,path:out+'/'+String(frames++).padStart(5,'0')+'.jpg'})
    }
  }
  if(label){
    await page.mouse.move(-20,-20);await page.evaluate(()=>document.activeElement?.blur())
    await page.screenshot({path:out+'/'+label+'.png',animations:'disabled'})
    const v=row.vehicle
    records.push({label,...row})
    console.log(label,row.tick,row.actor.riding,row.actor.transition?.index??'-',v.speed.toFixed(1),v.odometer.toFixed(2),row.cam.eye.map(x=>x.toFixed(2)).join(','))
    assert.deepEqual(errors,[])
  }
  return row
}
try{
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  await page.evaluate(({approach,yaw,item})=>wushan.debug({type:'debug.pose',p:approach,yaw:yaw+(item.side??-1)*1.31,pitch:-.14}),{approach,yaw,item})
  await step(24)
  for(let i=0;i<2;i++){await page.evaluate(()=>wushan.warm());await step(8)}
  await key.press('Shift')
  await page.waitForFunction(()=>wushan.audio.inspect().status==='running',null,{timeout:9000})
  await page.mouse.move(-24,-24);await page.evaluate(()=>document.activeElement?.blur())
  started=await page.evaluate(()=>{wushan.audio.begin();return wushan.data().state.tick})
  const near=await step(26,'01-door')
  assert(near.metrics.hidden.includes(id)&&near.metrics.active.includes(id))
  await interact('e','use')
  const t=(await step(2)).actor.transition
  assert.equal(t?.host,id)
  await step(39,'02-open')
  await step(33,'03-steps')
  await step(34,'04-seat')
  const mount=await step(t.duration-108+46,'05-ready')
  assert.equal(mount.actor.riding,id)
  assert(!mount.actor.helmet)
  {
    await interact('c','camera')
    assert.equal((await step(18,'06-cockpit')).view,'first')
    await step(12,'07-glance',[yaw-.97,-.18])
    await step(8,'08-window',[yaw+.96,-.38])
    await step(8,'09-instruments',[yaw,-.68])
    await step(6,'10-down',[yaw,-1.42])
    await step(16,'11-windscreen',[yaw,-.248])
  }
  const pullLeft=street&&exitSign>0
  let steerTouch
  if(mobile){
    const r=await page.locator('#stick').boundingBox(),x=r.x+r.width/2,y=r.y+r.height/2
    steerTouch=async left=>{
      // Chromium can acknowledge a touch move before the HUD dispatches
      // pointermove. Wait for the actual thumb position before ticking.
      const lateral=left?-.82:0,forward=exitSign*Math.sqrt(1-lateral*lateral)
      await input('touchMove',{x:x+lateral*r.width*.38,y:y-forward*r.width*.38})
      await page.waitForFunction(({lateral,forward})=>{
        const stick=document.querySelector('#stick.pressed')
        if(!stick)return false
        const m=new DOMMatrixReadOnly(stick.firstElementChild.style.transform)
        const radius=stick.getBoundingClientRect().width*.34
        return Math.hypot(m.m41-lateral*radius,m.m42+forward*radius)<1.2
      },{lateral,forward},{timeout:3000})
    }
    await input('touchStart',{x,y})
    await steerTouch(false)
  }else await key.down(gas)
  if(film&&!street)await step(124,'11b-start')
  if(pullLeft){
    // Clear the neighbouring car before turning between the trees.
    // The thumb cannot supply full lock and full throttle together.
    const straight=await step(90,'11b-move')
    assert.equal(straight.actor.motion.right,0)
    if(mobile)await steerTouch(true)
    else await key.down('a')
    const cruise=await step(38,'12-cruise')
    assert(cruise.actor.motion.right<-.72&&cruise.vehicle.steer>.2)
  }else await step(128,'12-cruise')
  await interact('b','bell')
  // Unwind before the second tree. A keyboard can hold both axes at
  // full travel, while the diagonal thumb input needs a little longer.
  if(pullLeft&&!mobile){await step(38);await key.up('a')}
  await step(pullLeft&&!mobile?8:46,'13-rolling')
  if(pullLeft&&mobile)await steerTouch(false)
  await interact('c','camera')
  // The coach has a narrow opening between posts. Use a small steering
  // correction and its countersteer, then coast straight on the throttle.
  const correct=!mobile&&!street
  if(correct){
    await key.down('d');await step(17);await key.up('d');await key.down('a')
  }
  assert.equal((await step(correct?11:28,'14-turn')).view,'third')
  if(correct){await step(9);await key.up('a')}
  const drive=await step(correct?29:38,'15-road')
  if(street)assert.equal(drive.actor.motion.right,0)
  if(!mobile){await key.up('a');await key.up(gas)}
  else{
    await input('touchEnd')
    await page.locator('#stick.pressed').waitFor({state:'detached',timeout:3000})
  }
  assert(drive.vehicle.odometer>(exitSign<0?3:5))
  assert.equal(Math.sign(drive.vehicle.speed),exitSign)
  await interact('e','use')
  const exit=await step(28,'16-exit')
  assert.equal(exit.actor.transition?.kind,'dismount')
  assert(exitSign*exit.vehicle.speed>1)
  await step(31,'17-out')
  const release=await step(92,'18-free')
  assert(!release.actor.riding&&!release.actor.transition&&!release.actor.helmet)
  assert(release.vehicle.coast)
  await step(99,'19-glide')
  const back=await step(12,'20-towards',[release.vehicle.yaw,-.16])
  assert(back.vehicle.odometer>drive.vehicle.odometer+4)
  const {wav,...mix}=await page.evaluate(()=>wushan.audio.finish())
  writeFileSync(out+'/drive.wav',Buffer.from(wav,'base64'))
  writeFileSync(out+'/sound.json',JSON.stringify({mix,frames,takes}))
  console.log('MIX',mix.events.map(e=>e.label),mix.peak,mix.rms,frames)
  assert(mix.peak<.95&&Math.min(...mix.rms)>.001&&!mix.skipped)
  for(const [label,n] of [['vehicle.bell',1],['vehicle.door.opening',2],['vehicle.door.latched',2]])
    assert.equal(mix.events.filter(e=>e.label===label).length,n,label)
  console.log('PASS',id,mobile,back.vehicle.odometer)
}finally{
  writeFileSync(out+'/driving.json',JSON.stringify({id,mobile,errors,records}))
  if(errors.length)console.error(errors)
  await b.close()
}

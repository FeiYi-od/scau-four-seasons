// SPDX-License-Identifier: MIT
// A controller drives only the real keyboard, pointer and map. No spawn
// override, debug pose, camera, teleportation or command injection.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
const dir=resolve(process.env.QA_OUT||'local/runs/ride-story')
mkdirSync(dir,{recursive:true})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const record=!!process.env.FILM,rate=Number(process.env.FPS||30),sample=90/rate
assert(Number.isInteger(sample))
const id='fleet.stock.113',target='113'
const browser=await launch(),page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'})
const errors=[],course=[],events=[],start=Date.now()
const status=(...args)=>console.log(Math.round((Date.now()-start)/100)/10,...args)
page.setDefaultTimeout(12000)
page.on('pageerror',err=>{errors.push(err.message);status(err.message.slice(0,155))})
page.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION|shader error/i.test(m.text()))errors.push(m.text().slice(0,175))})
const xy=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const angle=(a,b)=>Math.atan2(a[0]-b[0],a[2]-b[2])
const wrap=x=>Math.atan2(Math.sin(x),Math.cos(x))
const key=page.keyboard,mouse=page.mouse,held=new Set()
const hold=async(...list)=>{
  for(const code of held)if(!list.includes(code)){held.delete(code);await key.up(code)}
  for(const code of list)if(!held.has(code)){held.add(code);await key.down(code)}
}
const clean=async()=>{await mouse.move(-13,-13);await page.evaluate(()=>document.activeElement?.blur())}
const click=async code=>page.locator('#world-map [data-action="'+code+'"]:visible').first().click()
const snap=async name=>{if(!await page.evaluate(()=>!!document.pointerLockElement))await clean();await page.screenshot({path:dir+'/'+name+'.png',animations:'disabled'})}
let row,firstTick
async function draw(label,n=sample,save=true){
  row=await page.evaluate(([id,n])=>{
    const w=window.wushan,r=w.renderSteps(n),save=w.data(),a=save.state.actor,v=save.state.vehicles[id]
    return {tick:r.tick,paused:r.paused,p:a.p,yaw:a.yaw,pitch:a.pitch,
      riding:a.riding,transition:a.transition?.kind,nav:a.destination,helmet:a.helmet,
      speed:v.speed,distance:v.odometer,coast:!!v.coast,vehicle:save.objects[id].p,
      triangles:r.metrics.triangles,pages:r.metrics.campus?.errors??[]}
  },[id,n])
  if(save){
    firstTick??=row.tick-n
    assert.equal(row.tick,firstTick+(course.length+1)*sample,'timeline drift')
    assert(!row.paused&&!row.pages.length&&!errors.length,JSON.stringify({row,errors}))
    if(record)await page.screenshot({quality:92,path:dir+'/'+String(course.length).padStart(5,'0')+'.jpg'})
    if(!course.length||course.at(-1).label!==label){
      status(label,row.tick,row.p.map(v=>+v.toFixed(2)),row.nav,row.riding)
      events.push({label,tick:row.tick,frame:course.length})
    }
    course.push({...row,label})
  }
}
// A movement key can engage relative look. Moving an absolute automation
// cursor between frames then creates a phantom turn. Use the same keyboard
// control scheme available to a player without a mouse. Park the pointer
// before walking, not during each turn.
const steer=async(yaw,pitch,...move)=>{
  const dy=wrap(yaw-row.yaw),dp=pitch-row.pitch
  if(Math.abs(dy)>1.16/rate)move.push(dy>0?'ArrowLeft':'ArrowRight')
  if(Math.abs(dp)>.74/rate)move.push(dp>0?'ArrowUp':'ArrowDown')
  await hold(...move)
}
async function wait(ticks,label){
  for(let t=0;t<ticks;t+=sample)await draw(label)
}
try{
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:50000})
  await page.evaluate(()=>window.wushan.warm())
  await clean()
  await draw('start',18,false)
  const origin=row.p
  await key.press('m')
  if(!await page.locator('#place-search').isVisible())await click('directory')
  await page.locator('#place-search').fill(target)
  await click('select:'+id)
  await page.waitForTimeout(460);await snap('01-map')
  await click('mark:'+id)
  await clean()
  await draw('ready',3,false)
  assert.equal(row.nav,id)
  const route=await page.evaluate(id=>wushan.route(id),id)
  assert(route.reachable)
  await page.evaluate(()=>wushan.audio.begin())
  await wait(39,'广场')
  await snap('02-plaza')
  // Follow the same route a player sees to its exact final waypoint.
  const points=route.points.slice(1)
  const bike=row.vehicle
  assert(xy(points.at(-1),bike)>.5,'route ends inside the chassis')
  for(let i=0;i<points.length;i++){
    const q=points[i],last=i===points.length-1
    const label=i<3?'穿过广场':i<8?'沿路向西':i<13?'绕过长廊':last?'靠近车把':'走向停车带'
    let best=Infinity,stale=0
    for(let tick=0;tick<60*90;tick+=sample){
      const pos=row.p,d=xy(pos,q)
      if(d<(last?.16:.99))break
      if(d<best-.012){best=d;stale=0}
      if((stale+=sample)>140)throw Error('Blocked @'+i+' '+JSON.stringify({q,row}))
      const yaw=angle(pos,q),turn=Math.abs(wrap(yaw-row.yaw))
      const move=turn>1.04?[]:d>(last?1.98:1.45)&&turn<.49?['w','Shift']:['w']
      await steer(yaw,last?-.14:-.018,...move)
      await draw(label)
    }
    if(i===6||i===15)await snap(i===6?'03-lane':'04-arcade')
  }
  await hold()
  for(let t=0;t<86;t+=sample){await steer(angle(row.p,bike),-.27);await draw('选车')}
  await hold()
  assert(xy(row.p,bike)<1.45)
  await snap('05-found')
  await key.press('e')
  for(let t=0;t<375;t+=sample){await draw('上车');if(row.riding&&!row.transition)break}
  assert.equal(row.riding,id)
  await wait(27,'扶把');await snap('06-mounted')
  await hold('w');await wait(96,'起步')
  assert(row.speed>2.1)
  await key.press('b');await wait(39,'响铃')
  await key.press('c');await wait(68,'第一人称');await snap('07-first')
  await key.press('c')
  await hold();await wait(21,'回看')
  assert(row.speed>3)
  await key.press('e');await wait(65,'行进中下车')
  assert(!row.riding&&row.helmet===id&&row.coast)
  await snap('08-off')
  await wait(262,'独立滑行')
  for(let t=0;t<335&&row.coast;t+=sample)await draw('独立滑行')
  assert(!row.coast&&row.distance>11&&xy(row.p,row.vehicle)>2&&row.speed===0)
  await wait(38,'停稳')
  await snap('09-parked')
  const {wav,...audio}=await page.evaluate(()=>wushan.audio.finish())
  const history=await page.evaluate(()=>({log:wushan.events(0),record:wushan.record()}))
  const invalid=history.log.events.filter(e=>['command.rejected','actor.recovered','vehicle.summoned','actor.travelled','vehicle.impact','transfer.blocked'].includes(e.type))
  assert.deepEqual(invalid,[])
  assert(history.record.steps.every(s=>s.origin==='player'&&!['travel','summon','debug.pose'].includes(s.cmd.type)))
  assert(history.record.steps.some(s=>s.cmd.type==='mark'&&s.cmd.id===id))
  assert(audio.peak<.99&&Math.min(...audio.rms)>.0001&&audio.skipped===0)
  writeFileSync(dir+'/direct.wav',Buffer.from(wav,'base64'))
  const metres=course.slice(1).reduce((n,q,i)=>n+(!q.riding?xy(q.p,course[i].p):0),0)
  const result={origin,metres,ride:row.distance,frames:course.length,rate,duration:course.length/rate,events,audio,errors,route,course}
  writeFileSync(dir+'/ride.json',JSON.stringify(result));writeFileSync(dir+'/recording.json',JSON.stringify(history.record))
  if(record)execFileSync('ffmpeg',['-loglevel','error','-y','-framerate',String(rate),'-i',dir+'/%05d.jpg',
    '-i',dir+'/direct.wav','-frames:v',String(course.length),'-c:v','libx264','-preset','medium','-crf','17',
    '-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',dir+'/ride.mp4'])
  status('PASS',metres,row.distance,audio.peak,course.length)
}catch(e){
  writeFileSync(dir+'/failure.json',JSON.stringify({row,course,errors,events}))
  await snap('failure')
  throw e
}finally{await browser.close()}

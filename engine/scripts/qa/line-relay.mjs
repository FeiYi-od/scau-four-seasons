// SPDX-License-Identifier: MIT
// No authored path, debug poses or body swaps. Pick an outfit on the phone,
// leave the plaza, turn in flight, catch a second surface, release and land.
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
const dir=process.env.QA_OUT||'local/line-relay'
const touch=!!process.env.MOBILE,film=!!process.env.FILM,first=!!process.env.FIRST
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('map','campus');url.searchParams.set('capture','')
mkdirSync(dir,{recursive:true})
const chrome=await launch(),p=await chrome.newPage({viewport:touch?{width:844,height:390}:{width:1440,height:840},isMobile:touch,hasTouch:touch,locale:'zh-CN'})
const issues=[],samples=[],k=p.keyboard
p.on('pageerror',e=>issues.push(e.message))
p.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))issues.push(m.text().slice(0,290))})
p.setDefaultTimeout(30000)
const hud=key=>p.locator('#play [data-action="'+key+'"]:visible').first()
const act=async name=>{
  const el=p.locator('#modal:not(.stowing) [data-action="'+name+'"]:visible').first()
  if(touch)await el.tap()
  else await el.click()
}
const ready=()=>p.waitForSelector('.wear:enabled')
let movie=false,frames=0
async function step(n,name){
  let row
  do{
    const chunk=Math.min(n,film&&movie?3:6)
    n-=chunk
    row=await p.evaluate(t=>{
      const v=wushan.renderSteps(t),s=wushan.data().state,a=s.actor,mark=document.getElementById('line-aim')
      return {tick:v.tick,position:a.p,velocity:a.v,wind:wushan.audio.inspect().status,heading:a.yaw,body:a.facing?.yaw,
        grounded:a.grounded,motion:a.motion,tether:a.tether,flight:a.flight,look:v.camera,mask:s.appearance?.mask,
        joints:v.joints,screen:v.screen,lock:!mark.hidden?[mark.style.left,mark.style.top]:null}
    },chunk)
    if(movie){
      samples.push({...row,...(!n&&name?{name}:{})})
      if(film)await p.screenshot({type:'jpeg',quality:95,path:dir+'/'+String(frames++).padStart(5,'0')+'.jpg'})
    }
  }while(n)
  if(name){
    console.log(name,row.tick,row.position.map(n=>+n.toFixed(2)),row.velocity.map(n=>+n.toFixed(2)),row.tether?.host,row.tether?.next?.host,row.lock)
    await p.screenshot({path:dir+'/'+name+'.png'})
  }
  assert.deepEqual(issues,[])
  return row
}
try{
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:90000})
  await p.evaluate(async()=>{if(window.wushan.mods)await wushan.mods.install('campus.tether')})
  await step(30);await p.evaluate(()=>wushan.warm());await step(15)
  if(touch){await wakeControls(p,true);await hud('phone').tap()}else await k.press('p')
  await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
  await act('library');await act('powers');await ready()
  await act('weave-kit');await ready()
  const mask=p.locator('[data-action=equip-mask]')
  assert.equal(await mask.getAttribute('aria-checked'),'true')
  await act('hood:visor');await ready()
  await cleanShot(p,dir+'/00-visor.png')
  await act('hood:silk');await ready()
  await act('equip-mask');await ready()
  assert.equal(await mask.getAttribute('aria-checked'),'false')
  const reel=p.locator('[data-action=equip-line]')
  await act('equip-line');await ready()
  assert.equal(await reel.getAttribute('aria-checked'),'false')
  await act('equip-line');await ready()
  assert.equal(await reel.getAttribute('aria-checked'),'true')
  assert.equal(await mask.getAttribute('aria-checked'),'false')
  await act('fit-body')
  await cleanShot(p,dir+'/00-uncovered.png')
  await act('equip-mask');await ready()
  await cleanShot(p,dir+'/01-masked.png')
  await act('wear')
  await p.waitForFunction(()=>document.querySelector('#modal').hidden)
  await step(33)
  assert.deepEqual(await p.evaluate(()=>wushan.actor().appearance),{model:'human',outfit:'weave',reel:true,mask:true,maskStyle:'silk'})
  if(first){
    if(touch){await wakeControls(p,true);await hud('camera').tap()}
    else await k.press('c')
    await step(18)
  }
  await p.mouse.move(-12,-12)
  await p.evaluate(()=>{document.activeElement?.blur();wushan.audio.begin()})
  const cdp=await p.context().newCDPSession(p)
  const input=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  const centre=async(el,id)=>{
    const r=await el.boundingBox()
    assert(r,'missing live control')
    return {id,x:r.x+r.width/2,y:r.y+r.height/2}
  }
  movie=true
  const ground=await step(12,'02-start')
  let left,right
  if(touch){
    await wakeControls(p,true)
    const stick=p.locator('#stick')
    left=await centre(stick,1);right=await centre(p.locator('[data-hold=tether]'),2)
    await input('touchStart',left);await input('touchStart',right)
    left.y-=(await stick.boundingBox()).height*.278
    await input('touchMove',left)
  }else{await k.down('q');await k.down('w')}
  const cast=await step(48,'03-takeoff')
  assert(cast.tether&&cast.motion.forward>.45)
  await step(32,'04-climb')
  if(touch){
    const look={id:3,x:432,y:128}
    await input('touchStart',look)
    for(let j=0;j<9;j++){
      look.x+=15.19
      await input('touchMove',look)
      await step(3)
    }
    await input('touchEnd',look)
  }else{
    await k.down('ArrowRight');await step(27);await k.up('ArrowRight')
  }
  const aimed=await step(5,'05-aim')
  const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
  assert(angle(aimed.heading,cast.heading)>.53)
  assert(aimed.lock,'no on-screen surface')
  if(touch){
    const button=await centre(hud('transfer'),4)
    await input('touchStart',button);await input('touchEnd',button)
  }else if(process.env.CLICK){
    await p.mouse.click(698,287)
  }else await k.press('Space')
  const two=await step(13,'06-second')
  assert(two.tether?.next,'no incoming strand')
  assert.equal(two.tether.host,cast.tether.host)
  assert.notEqual(two.tether.next.host,cast.tether.host)
  await step(34,'07-catch')
  const turn=await step(26,'08-arc')
  assert(turn.tether?.host===two.tether.next.host)
  assert(angle(turn.body,cast.body)>.53&&angle(turn.body,turn.heading)<.12,'body still follows the last walking step')
  if(touch)await input('touchEnd',right)
  else await k.up('q')
  const released=await step(8,'09-release')
  assert(!released.tether&&released.flight)
  if(!touch)await k.down('d')
  await step(29,'10-dive')
  if(touch)await input('touchEnd',left)
  else{await k.up('w');await k.up('d')}
  await step(25,'11-brace')
  await step(24,'12-land')
  const end=await step(129,'13-recovered')
  movie=false
  const facts=await p.evaluate(()=>wushan.events().events)
  const chain=facts.filter(e=>e.type.startsWith('tether.')||['actor.apex','actor.landed'].includes(e.type))
  const height=Math.max(...samples.map(r=>r.position[1]-ground.position[1]))
  const desc=Math.min(...samples.map(r=>r.velocity[1]))
  const swing=Math.max(...samples.map(r=>angle(r.body,ground.body)))
  const reach=Math.hypot(end.position[0]-ground.position[0],end.position[2]-ground.position[2])
  const {wav,...mix}=await p.evaluate(()=>wushan.audio.finish())
  writeFileSync(dir+'/flight.wav',Buffer.from(wav,'base64'))
  writeFileSync(dir+'/record.json',JSON.stringify(await p.evaluate(()=>wushan.record())))
  writeFileSync(dir+'/relay.json',JSON.stringify({touch,first,frames,mix,chain,height,desc,swing,reach,samples,issues}))
  assert(!facts.some(e=>e.type==='actor.recovered'||e.type==='command.rejected'||e.origin==='debug'||e.origin==='agent'))
  assert.equal(chain.filter(e=>e.type==='tether.transferred').length,1)
  assert.equal(chain.filter(e=>e.type==='tether.attached').length,2)
  assert(chain.some(e=>e.type==='actor.apex')&&chain.some(e=>e.type==='actor.landed'))
  assert(samples.every(s=>s.mask===true)&&desc< -7&&height>4&&swing>.43&&end.grounded&&reach>18)
  assert(!mix.skipped&&mix.peak<.96&&Math.min(...mix.rms)>.001)
  console.log('PASS',{touch,first,frames,height,desc,swing,reach})
}catch(e){
  await p.screenshot({path:dir+'/failure.png'}).catch(()=>{})
  writeFileSync(dir+'/failure.json',JSON.stringify({issues,samples,events:await p.evaluate(()=>window.wushan?.events()).catch(()=>null)}))
  throw e
}finally{await chrome.close()}

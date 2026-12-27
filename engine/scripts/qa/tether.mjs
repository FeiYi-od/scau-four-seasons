// SPDX-License-Identifier: MIT
// Start at the ordinary plaza and equip through the actual handset.
// No author commands, teleporting, injected motion or staging camera.
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
const out=process.env.QA_OUT||'local/tether'
mkdirSync(out,{recursive:true})
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const mobile=!!process.env.MOBILE,first=!!process.env.FIRST,film=!!process.env.FILM,mouse=!!process.env.MOUSE
const b=await launch(),p=await b.newPage({viewport:mobile?{width:844,height:390}:{width:1344,height:792},locale:'zh-CN',isMobile:mobile,hasTouch:mobile})
const issues=[],takes=[],k=p.keyboard
p.on('pageerror',e=>issues.push(e.message))
p.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))issues.push(m.text().slice(0,260))})
p.setDefaultTimeout(22000)
let frames=0,filming=false
const get=(sel,id)=>p.locator(sel+' [data-action="'+id+'"]:visible').first()
const act=async id=>{
  const el=get('#modal:not(.stowing)',id)
  if(mobile)await el.tap()
  else await el.click()
}
const step=async(n,label)=>{
  let end
  do{
    const slice=Math.min(n,filming&&film?3:6)
    n-=slice
    end=await p.evaluate(t=>{
      const row=wushan.renderSteps(t),a=wushan.data().state.actor
      return {tick:row.tick,p:a.p,v:a.v,yaw:a.yaw,first:wushan.actor().camera.view,ground:a.grounded,
        motion:a.motion,line:a.tether,hand:row.joints.handR,head:row.joints.head,screen:row.screen.handR,eye:row.camera.eye}
    },slice)
    if(filming){
      takes.push({...end,label:!n?label:undefined})
      if(film)await p.screenshot({quality:94,path:out+'/'+String(frames++).padStart(5,'0')+'.jpg'})
    }
  }while(n>0)
  if(label){
    // Dragging the view with the secondary button would move the
    // aim. Chromium page captures omit the system cursor.
    if(mouse&&end.line)await p.screenshot({path:out+'/'+label+'.png'})
    else await cleanShot(p,out+'/'+label+'.png')
    console.log(label,end.tick,end.line?.host,end.p.map(x=>+x.toFixed(2)),end.v.map(x=>+x.toFixed(2)))
    assert.deepEqual(issues,[])
  }
  return end
}
try{
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  await p.evaluate(async()=>{if(window.wushan.mods)await wushan.mods.install('campus.tether')})
  await step(30);await p.evaluate(()=>wushan.warm());await step(12)
  if(mobile){await wakeControls(p,true);await get('#play','phone').tap()}
  else await k.press('p')
  await p.waitForFunction(()=>document.querySelector('#modal')?.style.getPropertyValue('--lift')==='1.0000')
  await act('settings');await act('models')
  await p.waitForSelector('.wear:enabled')
  await act('select-body:kite')
  await p.waitForSelector('.wear:enabled')
  await cleanShot(p,out+'/00-device.png')
  await act('wear')
  await p.waitForFunction(()=>document.querySelector('#modal').hidden)
  await step(33)
  assert((await p.evaluate(()=>wushan.actor().appearance.reel)))
  if(first){
    if(mobile){await wakeControls(p,true);await get('#play','camera').tap()}
    else await k.press('c')
    await step(33)
  }
  await p.waitForFunction(()=>wushan.audio.inspect().status==='running')
  await p.mouse.move(-10,-10);await p.evaluate(()=>{document.activeElement?.blur();wushan.audio.begin()})
  filming=true
  const start=await step(24,'01-ready')
  assert.equal(start.first,first?'first':'third')
  const cdp=await p.context().newCDPSession(p)
  const input=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
  let left,right
  if(mobile){
    await wakeControls(p,true)
    const r=await p.locator('#stick').boundingBox(),s=await p.locator('[data-hold=tether]').boundingBox()
    assert(r&&s)
    left={id:1,x:r.x+r.width*.5,y:r.y+r.height*.5};right={id:2,x:s.x+s.width*.5,y:s.y+s.height*.5}
    await input('touchStart',left)
    await input('touchStart',right)
    left.y-=r.height*.231
    await input('touchMove',left)
    await p.waitForFunction(()=>document.querySelector('#stick :first-child')?.style.transform.includes('-'))
  }else{
    if(mouse){
      const {width,height}=p.viewportSize()
      await p.mouse.move(width/2,height/2);await p.mouse.down({button:'right'})
    }
    else await k.down('q')
    await k.down('w')
  }
  const cast=await step(18,'02-cast')
  assert(cast.line&&cast.motion.forward>.45)
  await step(33,'03-catch')
  await step(60,'04-rise')
  await step(54,'05-swing')
  const top=await step(54,'06-high')
  assert(top.line)
  if(mobile)await input('touchEnd',right)
  else if(mouse)await p.mouse.up({button:'right'})
  else await k.up('q')
  const release=await step(9,'07-detach')
  assert(!release.line)
  assert(release.motion.forward>.45)
  await step(36,'08-free')
  if(mobile)await input('touchEnd')
  else await k.up('w')
  await step(39,'09-return')
  const end=await step(165,'10-landing')
  filming=false
  assert.equal(end.motion.forward,0)
  const events=await p.evaluate(()=>wushan.events().events)
  const facts=events.filter(e=>e.type.startsWith('tether.'))
  const height=Math.max(...takes.map(u=>u.p[1]))-start.p[1]
  const distance=Math.hypot(end.p[0]-start.p[0],end.p[2]-start.p[2])
  console.log({height,distance,ground:end.ground,facts:facts.map(f=>[f.type,f.tick,f.data?.reason])})
  assert.deepEqual(facts.map(f=>f.type),['tether.fired','tether.attached','tether.released'])
  assert.equal(facts[2].data.reason,'release')
  assert(!events.some(e=>e.type==='command.rejected'||e.type==='actor.recovered'||e.origin==='debug'||e.origin==='agent'))
  assert(height>3&&distance>19&&end.ground)
  const {wav,...mix}=await p.evaluate(()=>wushan.audio.finish())
  writeFileSync(out+'/drive.wav',Buffer.from(wav,'base64'))
  writeFileSync(out+'/sound.json',JSON.stringify({mix,frames,takes}))
  writeFileSync(out+'/cast.json',JSON.stringify({mobile,first,mouse,height,distance,facts,takes,issues},null,2))
  assert(mix.peak<.95&&Math.min(...mix.rms)>.001&&!mix.skipped)
  for(const fact of facts)assert.equal(mix.events.filter(e=>e.label===fact.type).length,1)
  console.log('PASS',mobile,first,mouse,frames)
}catch(e){
  await cleanShot(p,out+'/failure.png').catch(()=>{})
  console.log({issues});throw e
}finally{await b.close()}

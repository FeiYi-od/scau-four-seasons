// SPDX-License-Identifier: MIT
// Real-time play in disposable Chromium profiles. No capture clock, staged
// positions, simulated game commands or mock pointer-lock implementation.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,wakeControls} from '../chrome.mjs'

const url=process.env.WUSHAN_URL||'http://127.0.0.1:4187/'
const out=process.env.QA_OUT||'local/free-look',id='fleet.so7'
mkdirSync(out,{recursive:true})
const browser=await launch()
async function run(touch){
  const mode=touch?'touch':'desktop',errors=[],steps=[]
  const viewport=touch?{width:844,height:390}:{width:1280,height:800}
  const p=await browser.newPage({viewport,isMobile:touch,hasTouch:touch,locale:'zh-CN'})
  p.setDefaultTimeout(12000)
  p.on('pageerror',e=>errors.push(e.message))
  const press=key=>p.keyboard.press(key),mouse=p.mouse
  const hit=locator=>touch?locator.tap():locator.click()
  const act=(name,scope='#modal')=>hit(p.locator(scope+' [data-action="'+name+'"]:visible').first())
  const lock=(on,overlay=null)=>p.waitForFunction(([on,overlay])=>
    document.pointerLockElement===(on?document.querySelector('canvas'):null)&&wushan.overlay()===overlay,[on,overlay])
  const shot=async label=>{
    await p.locator('#vehicle-title').waitFor({state:'hidden'})
    await cleanShot(p,out+'/'+mode+'-'+label+'.png')
  }
  async function read(label){
    const row=await p.evaluate(id=>{
      const {tick,actor:a,vehicles}=wushan.data().state,v=vehicles[id]
      return {tick,view:wushan.actor().camera.view,overlay:wushan.overlay(),locked:!!document.pointerLockElement,
        riding:a.riding,yaw:a.yaw,pitch:a.pitch,forward:a.motion.forward,speed:v.speed,odometer:v.odometer,
        ...window.lookEvidence}
    },id)
    steps.push({label,...row})
    console.log(mode,label,row.tick,row.view,row.locked,row.yaw.toFixed(3),row.speed.toFixed(2))
    assert.equal(row.riding,id)
    if(touch)assert(!row.locked&&!row.captures&&!row.lockErrors)
    return row
  }
  async function move(x,y,label,engaged){
    const before=await read(label+'-start')
    assert.equal(before.locked,engaged)
    await mouse.move(x,y,{steps:4})
    await p.waitForFunction(tick=>wushan.data().state.tick>tick+3,await p.evaluate(()=>wushan.data().state.tick))
    const after=await read(label)
    assert.equal(after.locked,engaged)
    assert(after.freeMoves>before.freeMoves,'no trusted unpressed mouse movement')
    const yaw=Math.acos(Math.cos(after.yaw-before.yaw)),pitch=Math.abs(after.pitch-before.pitch)
    if(engaged)assert(yaw>.09&&pitch>.012,label+' did not turn the camera')
    else assert(yaw<.001&&pitch<.001,label+' rotated the camera while released')
  }
  try{
    await p.goto(url)
    await p.waitForFunction(()=>window.wushan?.actor,null,{timeout:65000})
    await p.evaluate(()=>{
      const log=window.lookEvidence={captures:0,freeMoves:0,lockErrors:0}
      document.addEventListener('pointerlockchange',()=>{if(document.pointerLockElement)log.captures++})
      document.addEventListener('pointerlockerror',()=>log.lockErrors++)
      document.addEventListener('mousemove',e=>{if(e.isTrusted&&!e.buttons&&(e.movementX||e.movementY))log.freeMoves++})
    })
    await wakeControls(p,touch)
    if(touch)await act('phone','#quick');else await press('p')
    await p.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
    await act('garage')
    await hit(p.getByRole('tab',{name:'汽车',exact:true}))
    await act('summon:'+id)
    await p.waitForFunction(()=>!wushan.overlay()&&wushan.events(0).events.some(e=>e.type==='vehicle.summoned'))
    await wakeControls(p,touch)
    if(touch)await act('use','#touch-buttons');else await press('e')
    await p.waitForFunction(id=>{const a=wushan.data().state.actor;return a.riding===id&&!a.transition},id)
    assert.equal((await read('boarded')).view,'third')
    if(touch){
      await wakeControls(p,true);await act('camera','#quick')
      await p.touchscreen.tap(430,184);await lock(false)
      const before=await read('tap'),cdp=await p.context().newCDPSession(p)
      const drag=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints})
      await drag('touchStart',{x:416,y:190})
      await drag('touchMove',{x:514,y:212});await drag('touchEnd')
      await p.waitForFunction(yaw=>Math.abs(wushan.data().state.actor.yaw-yaw)>.12,before.yaw)
      const after=await read('drag')
      assert.equal(after.view,'first')
      await shot('cab')
    }else{
      await shot('boarded')
      await mouse.click(640,376);await lock(true)
      await move(816,414,'third-look',true)
      await press('c');await p.waitForFunction(()=>wushan.actor().camera.view==='first')
      await move(640,376,'first-look',true)
      await p.keyboard.down('w')
      await p.waitForFunction(id=>wushan.data().state.vehicles[id].speed>1.2,id)
      await move(560,351,'driving',true)
      await press('l');await lock(false)
      await move(800,426,'released',false)
      const continuing=await read('released-with-throttle')
      assert(continuing.forward>0&&continuing.speed>1.2,'L reset the throttle')
      await p.keyboard.up('w');await p.keyboard.down('Space')
      await p.waitForFunction(id=>Math.abs(wushan.data().state.vehicles[id].speed)<.01,id)
      await p.keyboard.up('Space')
      const stopped=await read('braked')
      assert(stopped.odometer>.12&&stopped.forward===0)
      await shot('cab')
      await press('l');await lock(true)
      for(const [key,page] of [['p','home'],['m','map']]){
        await press(key);await lock(false,page);await read(page)
        await mouse.move(611,376,{steps:3})
        await press(key);await lock(true)
        await move(731,403,'resume-'+page,true)
      }
      await press('Escape');await lock(false)
      await move(528,338,'escape',false)
      await press('p');await lock(false,'home')
      await press('p');await lock(false)
      // After a deliberate unlock, neither a modal nor another drive input
      // may take the mouse back. Keep the wheel turning for the photograph.
      await p.keyboard.down('w')
      await p.waitForFunction(id=>wushan.data().state.vehicles[id].speed>1.2,id)
      await shot('driving')
      const last=await read('still-released')
      await p.keyboard.up('w')
      assert(last.captures===4&&!last.locked&&!last.lockErrors&&last.speed>1)
      assert.equal(last.view,'first')
    }
    const faults=await p.evaluate(()=>wushan.events(0).events.filter(e=>
      e.origin==='debug'||['actor.recovered','command.rejected','transfer.blocked','vehicle.impact'].includes(e.type)))
    assert.deepEqual(faults,[])
    assert.deepEqual(errors,[])
  }finally{
    writeFileSync(out+'/'+mode+'.json',JSON.stringify({url,mode,id,steps,errors},null,2))
    await p.close()
  }
}
try{await run(false);await run(true)}finally{await browser.close()}

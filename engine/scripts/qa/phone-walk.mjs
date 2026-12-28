// SPDX-License-Identifier: MIT
// WUSHAN_URL=http://127.0.0.1:4187/ node scripts/qa/phone-walk.mjs [keys|landscape|portrait|turned|supper|live]
// The capture clock alone fast-forwards the commute. No debug poses,
// injected commands or simulated player motion. CDP owns two real pointers.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,enterWorld,settleCapture,wakeControls} from '../chrome.mjs'

const browser=await launch(),out=process.env.QA_OUT||'local/phone-walk'
const cases={keys:[1340,760],landscape:[844,390],portrait:[390,844],turned:[390,844],supper:[1320,788],live:[1366,800]}
const distance=(a,b)=>Math.hypot(...a.p.map((x,i)=>x-b.p[i]))
const stopped=a=>!a.motion.forward&&!a.motion.right&&!a.motion.sprint
const walking=a=>a.page==='home'&&!a.paused&&a.walking&&!a.motion.sprint&&a.motion.forward>.35
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a.yaw-b.yaw),Math.cos(a.yaw-b.yaw)))
mkdirSync(out,{recursive:true})
async function visit(name,[width,height]){
  const touch=width<=900,turned=name==='turned',live=name==='live'
  const p=await browser.newPage({viewport:{width,height},locale:'zh-CN',isMobile:touch,hasTouch:touch})
  const errors=[],rows=[],keys=p.keyboard
  p.on('pageerror',e=>errors.push(e.message))
  p.setDefaultTimeout(9500)
  const u=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  if(!live){u.searchParams.set('capture','');u.searchParams.set('manualPhone','')}
  if(name==='supper')u.hash='supper'
  const frame=async(n,stage)=>{
    const a=await p.evaluate(n=>{
      const w=window.wushan,f=w.renderSteps?.(n)
      const s=w.data().state,a=s.actor,r=document.querySelector('#stick')
      return {tick:s.tick,p:a.p,yaw:a.yaw,speed:Math.hypot(a.v[0],a.v[2]),fitted:!!window.wushanNext,motion:a.motion,held:a.held,charge:a.charge,destination:a.destination,
        page:w.overlay(),paused:f?.paused??w.author.status().paused,walking:document.body.classList.contains('phone-walk'),
        pressed:r.classList.contains('pressed'),lock:document.pointerLockElement?.id,
        location:w.space.describe(a.p).location.name,device:f?.device,handset:f?.handset,
        hipX:f?(1+f.screen.hip[0])*innerWidth/2:undefined}
    },n)
    if(stage)rows.push({stage,...a})
    return a
  }
  const lift=async()=>{
    if(live)await p.waitForFunction(()=>window.wushan.overlay()==='home'&&!document.querySelector('#modal').inert)
    else await p.evaluate(()=>{for(let i=0;i<8;i++)window.wushan.renderSteps(9)})
  }
  const key=action=>keys.press(action)
  const button=action=>p.locator('#handset [data-action="'+action+'"]:visible').first()
  const shot=label=>cleanShot(p,out+'/'+name+'-'+label+'.png')
  try{
    await p.goto(u.href)
    await p.waitForFunction(()=>window.wushan?.data().state.tick>=0,undefined,{timeout:80000})
    if(live)await enterWorld(p,touch)
    else await settleCapture(p)
    await frame(38,'before')
    if(name==='landscape'){
      // Exercise the first touch after a real HUD timeout even on fast runs.
      await p.waitForTimeout(3300)
      await frame(1,'idle')
      assert.equal(await p.locator('#hud.resting').count(),1)
    }
    await wakeControls(p,touch)
    if(live){
      await keys.down('w')
      await key('p');await lift()
      const a=await frame(0,'open')
      await p.waitForFunction(t=>window.wushan.data().state.tick>t+63,a.tick)
      const b=await frame(0,'walk')
      const walkingNow=sample=>sample.fitted?
        sample.page==='home'&&!sample.paused&&sample.walking&&sample.speed>.35:walking(sample)
      assert(walkingNow(a)&&walkingNow(b)&&distance(a,b)>.88)
      await keys.up('w')
      await p.waitForFunction(()=>{
        const a=window.wushan.data().state.actor
        return !a.motion.forward&&Math.hypot(a.v[0],a.v[2])<.08
      })
      await button('saves').click()
      const pause=await frame(0,'author')
      await p.waitForTimeout(420)
      assert(pause.paused&&pause.tick===(await frame(0)).tick)
      await button('save').click()
      await button('home').click()
      await keys.down('s')
      // The fitted avatar pivots before walking back. Wait for the
      // displacement itself and bound the turn in simulation time.
      await p.waitForFunction(({tick,p})=>{
        const s=wushan.data().state
        return s.tick-tick>180||Math.hypot(s.actor.p[0]-p[0],s.actor.p[2]-p[2])>.60
      },pause)
      await keys.up('s')
      const moved=await frame(0,'moved')
      assert(moved.walking&&distance(moved,pause)>.5&&moved.tick-pause.tick<=190)
      await button('saves').click();await button('restore').click()
      await p.waitForFunction(t=>!window.wushan.overlay()&&window.wushan.data().state.tick>t+12,pause.tick)
      assert(distance(pause,await frame(0,'restored'))<.13)
      const released=await frame(0,'released')
      assert(stopped(released)&&released.speed<.08)
    }else if(name==='supper'){
      await key('e')
      const bag=await frame(75,'pickup')
      assert.equal(bag.held,'errand.supper')
      await keys.down('s');await keys.down('Enter')
      assert((await frame(18,'charge')).charge>.08)
      await key('p');await keys.up('Enter');await lift()
      const start=await frame(0,'reading')
      for(const k of ['g','q','Enter','Space','e','r','n','b','f','x'])await key(k)
      const end=await frame(110,'bag')
      assert(end.walking&&!end.paused&&!end.charge&&!end.device)
      assert(distance(start,end)>1&&end.motion.forward<-.4)
      assert.equal(end.held,bag.held);assert.equal(end.destination,bag.destination)
      await shot('parcel')
      await button('missions').click()
      const task=await frame(24,'mission')
      assert(task.walking&&!task.paused&&task.page==='missions'&&distance(task,end)>.15)
      assert.equal(task.held,bag.held);assert.equal(task.destination,bag.destination)
      await key('p');await keys.up('s')
      const parked=await frame(46,'closed')
      assert.equal(parked.held,bag.held);assert(stopped(parked))
    }else if(!touch){
      await keys.down('w')
      const before=await frame(30,'stride')
      await keys.down('p');await keys.down('p');await keys.up('p')
      await lift()
      const begin=await frame(0,'reading')
      assert(walking(begin)&&!begin.lock&&begin.tick===before.tick+72)
      await keys.down('Shift')
      for(const k of ['e','q','g','f','x','n','Space','r','b','Enter','c'])await key(k)
      const end=await frame(765,'crossing')
      assert(walking(end)&&distance(begin,end)>10&&distance(begin,end)<13)
      assert.notEqual(begin.location,end.location)
      assert.equal(await p.locator('#handset .home-locale').textContent(),end.location)
      await keys.up('Shift')
      await shot('crossing')
      await button('weather').click()
      const sky=p.locator('#handset .sky-choices h3 small').first()
      const beforeSky=await sky.innerText()
      const weather=await frame(118,'weather')
      assert(weather.walking&&weather.page==='weather'&&distance(weather,end)>1)
      assert.match(beforeSky,/秒后/)
      assert.notEqual(await sky.innerText(),beforeSky)
      assert((await p.locator('#handset .weather-now p').textContent()).startsWith(weather.location))
      await button('home').click()
      await key('p')
      if(before.lock)await p.waitForFunction(()=>document.pointerLockElement?.id==='view')
      const closed=await frame(44,'closed')
      assert(!closed.page&&!closed.walking&&closed.motion.forward>.35)
      await keys.up('w')
      const stop=await frame(55,'released')
      assert(stopped(stop))
      await key('p');await lift()
      for(const [key,axis,sign]of [['a','right',-1],['d','right',1],['s','forward',-1]]){
        await keys.down(key)
        const move=await frame(16,key)
        assert(move.motion[axis]*sign>.35&&!move.motion.sprint)
        await keys.up(key);assert(stopped(await frame(15)))
      }
      const face=await frame(1)
      await p.mouse.move(255,230);await p.mouse.down()
      await p.mouse.move(384,237,{steps:9});await p.mouse.up()
      const turn=await frame(9,'turn')
      assert(turn.page==='home'&&angle(turn,face)>.24)
      await button('garage').click()
      await button('rides').click()
      await p.locator('#ride-search').pressSequentially('wasdmp')
      assert.equal(await p.locator('#ride-search').inputValue(),'wasdmp')
      const search=await frame(50,'search')
      assert(search.page==='rides'&&stopped(search))
      await p.locator('#ride-search').blur()
      await key('m')
      const map=await frame(88,'map')
      assert(map.page==='map'&&map.tick===search.tick&&map.paused&&!map.walking)
      await key('m');await frame(38)
      await key('p');await lift()
      await button('closet').click();await button('atelier').click()
      const editor=await frame(85,'atelier')
      assert(editor.page==='atelier'&&editor.paused&&!editor.walking)
      assert.equal(await p.evaluate(()=>document.activeElement?.shadowRoot?.activeElement?.dataset.cmd),'exit')
      // Esc leaves the 3D preview first. Verify that this does not run a
      // simulation tick before the second Esc takes us back to the closet.
      const preview=p.locator('canvas.preview:visible')
      await preview.focus()
      await key('Escape')
      assert.equal(await preview.evaluate(c=>c.getRootNode().activeElement?.dataset.cmd),'more')
      const controls=await frame(3,'editor-controls')
      assert(controls.page==='atelier'&&controls.paused&&!controls.walking&&controls.tick===editor.tick)
      await key('Escape')
      const after=await frame(20,'return')
      assert(after.page==='closet'&&!after.paused&&after.walking&&after.tick===editor.tick+20)
      await key('p')
    }else{
      if(turned){
        await p.locator('#quick [data-action=orientation]').tap()
        await p.locator('html.landscape-turn').waitFor()
      }
      const cdp=await p.context().newCDPSession(p)
      const event=(type,...touchPoints)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints})
      const point=async(loc,id=2)=>{
        const r=await loc.boundingBox()
        assert(r,'target not visible '+loc)
        return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2),id}
      }
      const axis=(at,right,down)=>turned?{...at,x:at.x-down,y:at.y+right}:{...at,x:at.x+right,y:at.y+down}
      const tap=async loc=>{const at=await point(loc);await event('Start',at);await event('End',at)}
      const stick=await point(p.locator('#stick'),1)
      const forward=axis(stick,0,-38)
      await event('Start',stick);await event('Move',forward)
      const run=await frame(36,'stride')
      assert(run.pressed&&run.motion.forward>.45)
      await tap(p.locator('#quick [data-action=phone]'));await lift()
      const read=await frame(18,'reading')
      assert(walking(read)&&read.pressed&&read.tick===run.tick+90)
      const r=await p.locator('#stick').boundingBox(),h=await p.locator('#handset').boundingBox()
      assert(r.x+r.width<=h.x||r.y+r.height<=h.y||h.y+h.height<=r.y||h.x+h.width<=r.x,'stick overlaps handset')
      if(name==='portrait')assert(read.hipX>14&&read.hipX+14<h.x,'handset obscures the walker')
      await shot('dual')
      await tap(button('settings'))
      const settings=await frame(24,'settings')
      assert(settings.page==='settings'&&settings.pressed&&distance(settings,read)>.25)
      const strip=await point(p.locator('#handset .phone-foot'))
      const up=axis(strip,0,-46)
      await event('Start',strip);await event('Move',up);await event('End',up)
      assert(walking(await frame(23,'swipe')))
      const aside=await point(button('settings'))
      await event('Start',aside);await event('Move',axis(aside,-66,1));await event('End',axis(aside,-66,1))
      assert(walking(await frame(13,'cancel tap')))
      const at={id:2,...(turned?{x:width-116,y:193}:{x:193,y:height>width?height-62:116})}
      const q=axis(at,110,0)
      await event('Start',at);await event('Move',q);await event('End',q)
      const turn=await frame(24,'turn')
      assert(walking(turn)&&angle(turn,read)>.4)
      await tap(button('dismiss'))
      const stowed=await frame(53,'closed')
      assert(!stowed.walking&&!stowed.page&&stowed.pressed&&stowed.motion.forward>.35)
      await event('End')
      const idle=await frame(43,'released')
      assert(!idle.pressed&&stopped(idle))
      await p.locator('#quick [data-action=phone]').tap();await lift()
      await event('Start',stick);await event('Move',axis(stick,34,0))
      assert((await frame(29,'steer')).motion.right>.3)
      await event('Cancel')
      const cancel=await frame(36,'cancel')
      assert(!cancel.pressed&&stopped(cancel)&&cancel.page==='home')
      await event('Start',stick);await event('Move',forward)
      const prior=await frame(14,'resume')
      await tap(button('saves'))
      const frozen=await frame(70,'saves')
      assert(frozen.paused&&!frozen.walking&&!frozen.pressed&&frozen.tick===prior.tick)
      await event('End')
      await button('home').tap()
      const returned=await frame(18,'return')
      assert(stopped(returned)&&returned.walking&&!returned.pressed&&returned.tick===prior.tick+18)
      // A new grip starts higher over a reading sheet. Going through the
      // launcher to a taller preview must not steal or displace the thumb.
      await tap(button('missions'));await frame(12)
      const readingStick=await point(p.locator('#stick'),1)
      await event('Start',readingStick);await event('Move',axis(readingStick,0,-38))
      const task=await frame(18,'reading-grip')
      assert(task.page==='missions'&&task.pressed&&task.motion.forward>.35)
      await tap(button('home'));await frame(12)
      await tap(button('garage'))
      const fleet=await frame(15,'preview-grip')
      assert(fleet.page==='garage'&&fleet.pressed&&fleet.motion.forward>.35)
      assert.deepEqual(await point(p.locator('#stick'),1),readingStick)
      await event('End')
      assert(stopped(await frame(25,'free-grip')))
    }
    const start=rows.find(r=>r.stage==='pickup')??rows[0]
    const extra=await p.evaluate(tick=>window.wushan.events(0,{type:'command.requested'}).events
      .filter(e=>e.tick>tick).map(e=>e.data?.cmd).filter(t=>!['move','look','charge'].includes(t)),start.tick)
    assert.deepEqual(extra,[])
    assert.deepEqual(errors,[])
    console.log('PASS',name,rows.map(r=>r.stage+'@'+r.tick).join(' '))
  }finally{
    writeFileSync(out+'/'+name+'.json',JSON.stringify({errors,rows},null,2)+'\n')
    await p.close()
  }
}
try{
  for(const [name,size]of Object.entries(cases))
    if(process.argv.length===2||process.argv.includes(name))await visit(name,size)
}finally{await browser.close()}

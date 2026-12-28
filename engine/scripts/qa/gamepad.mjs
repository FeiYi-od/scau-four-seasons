// SPDX-License-Identifier: MIT
// Run against the source build, with its real frame loop and fixed simulation.
// Only the browser's standard pad snapshot is synthetic.
import {strict as assert} from 'node:assert'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {cleanShot,launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
const keys='a b x y lb rb lt rt view menu ls rs up down left right'.split(' ')
const browser=await launch()
const errors=[]
async function shot(page,name){
  const dir=process.env.QA_OUT
  if(!dir)return
  mkdirSync(dir,{recursive:true})
  await cleanShot(page,join(dir,name+'.png'))
}
async function open(route,mobile=false){
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:760},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  page.setDefaultTimeout(20000)
  page.on('pageerror',err=>{console.error(err);errors.push(err.message)})
  await page.addInitScript(()=>{
    const device={index:0,mapping:'standard',connected:true,axes:[0,0,0,0],
      buttons:Array.from({length:17},()=>({pressed:false,value:0,touched:false}))}
    window.qaPad=device
    Object.defineProperty(navigator,'getGamepads',{value:()=>device.connected?[device]:[]})
  })
  const target=new URL(url)
  target.hash=route
  await page.goto(target.href,{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>!!window.wushan&&!document.querySelector('#boot'),null,{timeout:90000})
  await page.mouse.move(-8,-8)
  const sample=async (button,axes,connected=true)=>{
    if(button)assert(keys.includes(button))
    await page.evaluate(({key,axes,connected})=>{
      const d=window.qaPad
      d.connected=connected
      d.axes=axes??[0,0,0,0]
      d.buttons.forEach((b,i)=>{b.pressed=i===key;b.value=Number(b.pressed)})
      return new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done())))
    },{key:keys.indexOf(button),axes,connected})
  }
  const tap=async button=>{await sample(button);await sample()}
  const overlay=expected=>page.waitForFunction(id=>wushan.overlay()===id,expected)
  const focus=action=>page.waitForFunction(id=>document.activeElement?.dataset.action===id,action)
  const choose=async action=>{
    for(let i=0;i<32;i++){
      if(await page.evaluate(id=>document.activeElement?.dataset.action===id,action)){await tap('a');return}
      await tap('right')
    }
    throw Error('Unreachable menu action '+action)
  }
  await sample()
  return {page,sample,tap,overlay,focus,choose}
}
// The fitted controller publishes vehicle focus directly and has no
// keyboard popover in immersive play. Both engines still need a real
// target, the pad input source and a successful boarding transition.
async function canBoard(page,id){
  await page.waitForFunction(id=>{
    const f=wushan.actor().focus
    if(!document.querySelector('#hud.using-pad')||f?.id!==id||f.kind!=='ride')return false
    return window.wushanNext?!!wushanNext.snapshot().hint:!!document.querySelector('#interaction [data-action=use]')
  },id)
  assert.equal(await page.locator('#hud.immersive #interaction kbd:visible').count(),0)
}
async function campus(){
  const {page:p,tap,sample,overlay,focus}=await open('admission')
  try{
    await overlay('admission');await tap('b');await overlay(null)
    await p.waitForFunction(()=>!document.querySelector('.admission'))
    const start=await p.evaluate(()=>wushan.data().state.actor.p)
    await sample(null,[0,-1,0,0])
    await p.waitForFunction(([x,,z])=>{const a=wushan.data().state.actor;return Math.hypot(a.p[0]-x,a.p[2]-z)>.18},start)
    await sample()
    await tap('view')
    assert.equal(await p.evaluate(()=>wushan.actor().camera.view),'first')
    await tap('view')
    console.log('admission, walking, view')
    await tap('up');await overlay('home');await focus('garage')
    await shot(p,'launcher')
    await tap('down');await focus('activities')
    await tap('down');await focus('saves')
    await tap('down');await focus('shuttle')
    await tap('down');await focus('garage')
    for(let i=0;i<3;i++)await tap('right')
    await focus('missions')
    await tap('down');await focus('github')
    await tap('down');await focus('room')
    await tap('down');await focus('settings')
    await tap('up');await focus('room')
    await tap('up');await focus('github')
    await tap('down');await tap('down');await focus('settings')
    for(let i=0;i<3;i++)await tap('left')
    await focus('shuttle')
    await tap('right');await focus('photo')
    await tap('a')
    await p.waitForSelector('#camera:not([hidden])')
    await tap('x')
    assert.equal(await p.locator('#camera small').textContent(),'自拍')
    await shot(p,'photo')
    await tap('rb');await tap('a')
    await p.waitForSelector('#camera [data-action=photo-roll] img')
    await tap('b')
    await p.waitForSelector('#camera',{state:'hidden'})
    console.log('phone grid, camera, zoom, shutter, exit')
    await tap('menu');await overlay('map')
    await sample(null,[0,0,.7,-.4]);await sample()
    await tap('a')
    await p.waitForSelector('#world-map.has-choice .map-title')
    await tap('x');await p.waitForSelector('#map-drawer:not([hidden])')
    assert(await p.evaluate(()=>!!document.activeElement?.closest('#place-list')))
    await p.locator('#place-search').fill('教三')
    await tap('a')
    assert.equal(await p.evaluate(()=>document.activeElement.id),'place-search')
    await tap('b')
    await p.waitForFunction(()=>!!document.activeElement?.closest('#place-list'))
    await tap('b')
    await p.waitForSelector('#map-drawer',{state:'hidden'})
    await tap('menu');await overlay(null)
    console.log('map pan, pin, list, back')
    await tap('up');await overlay('home');await focus('garage')
    await tap('a');await overlay('garage')
    await p.waitForFunction(()=>document.activeElement?.matches('.mobility .solid'))
    const summon=await p.evaluate(()=>document.activeElement.dataset.action)
    console.log('garage primary',summon)
    assert.match(summon,/^(summon|ride):/)
    const id=summon.split(':')[1]
    await tap('a');await overlay(null)
    if(summon.startsWith('summon:')){
      await canBoard(p,id)
      await tap('y')
    }
    await p.waitForFunction(id=>wushan.data().state.actor.riding===id,id)
    await sample('rt')
    await p.waitForFunction(id=>wushan.data().state.vehicles[id].speed>1,id)
    await sample(null,undefined,false)
    await p.waitForFunction(id=>Math.abs(wushan.data().state.vehicles[id].speed)<.05,id)
    await sample('rt')
    assert.equal(await p.evaluate(()=>wushan.data().state.actor.motion.forward),0)
    await sample()
    await tap('y')
    await p.waitForFunction(()=>{const a=wushan.data().state.actor;return !a.riding&&!a.transition})
    await p.keyboard.press('p');await overlay('home')
    assert(!await p.locator('#hud.using-pad').count())
    await p.keyboard.press('Escape');await overlay(null)
    console.log('ride, accelerate, disconnect brake, neutral reconnect, dismount, keyboard')
  }finally{await p.close()}
}
async function grids(mobile=false){
  const {page:p,tap,sample,overlay,focus,choose}=await open('arena',mobile)
  try{
    await tap('up');await overlay('home');await focus('garage')
    await choose('weather');await overlay('weather');await focus('season:spring')
    for(let i=0;i<3;i++)await tap('right')
    await focus('season:winter')
    await tap('down');await focus('cycle:paused')
    await tap('down');await focus('weather:mist')
    await tap('down');await focus('time:20')
    await shot(p,mobile?'weather-grid-touch':'weather-grid')
    for(let i=0;i<3;i++)await tap('up')
    await focus('season:winter')
    await tap('b');await overlay('home')
    await choose('settings');await overlay('settings')
    await choose('wallpapers');await overlay('wallpapers');await focus('wall:daybreak')
    await tap('right');await focus('wall:delta')
    await tap('down');await focus('wall:courtyard')
    await tap('left');await focus('wall:eclipse')
    await tap('up');await focus('wall:daybreak')
    await tap('b');await overlay('settings')
    await tap('b');await overlay('home')
    await choose('github');await overlay('github')
    await p.waitForFunction(()=>document.activeElement?.matches('.project-app a:first-of-type'))
    await tap('down')
    await p.waitForFunction(()=>document.activeElement?.matches('.project-app a:nth-of-type(2)'))
    await tap('b');await overlay('home');await focus('github')
    await choose('activities');await overlay('activities')
    await p.waitForFunction(()=>!!document.activeElement?.closest('.phone-body'))
    const original=await p.evaluate(()=>document.activeElement.dataset.action)
    await sample(null,[0,0,0,.9])
    await p.waitForFunction(()=>document.querySelector('#handset .phone-body').scrollTop>300)
    await sample();await tap('a')
    assert.equal(await p.evaluate(()=>wushan.overlay()),'activities')
    await focus(original)
    assert(await p.evaluate(()=>{const el=document.activeElement,r=el.getBoundingClientRect()
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}))
    await tap('b');await focus('activities')
    await tap('b');await overlay(null)
    console.log(mobile?'touch':'desktop','weather 4/3/4 columns, wallpaper 3 columns, GitHub links, right-stick reveal, launcher restore')
  }finally{await p.close()}
}
async function touchGrids(){await grids(true)}
async function car(){
  const {page:p,tap,sample,overlay,focus,choose}=await open('arena')
  try{
    await tap('up');await overlay('home');await focus('garage')
    await tap('a');await overlay('garage')
    await choose('fleet-group:fleet.so7')
    await choose('summon:fleet.so7')
    await overlay(null)
    await canBoard(p,'fleet.so7')
    await tap('y')
    await p.waitForFunction(()=>wushan.data().state.actor.riding==='fleet.so7')
    await tap('view')
    await p.waitForFunction(()=>wushan.actor().camera.view==='first')
    const yaw=await p.evaluate(()=>wushan.data().state.actor.yaw)
    await sample('rs');await shot(p,'rear')
    await sample();await shot(p,'cockpit')
    assert.equal(await p.evaluate(()=>wushan.actor().camera.view),'first')
    assert(Math.abs(await p.evaluate(()=>wushan.data().state.actor.yaw)-yaw)<.01)
    await sample('rt')
    await p.waitForFunction(()=>wushan.data().state.vehicles['fleet.so7'].speed>1)
    await sample('lt')
    await p.waitForFunction(()=>wushan.data().state.vehicles['fleet.so7'].speed<-.3)
    await sample('rb')
    await p.waitForFunction(()=>Math.abs(wushan.data().state.vehicles['fleet.so7'].speed)<.02)
    await sample();await tap('y')
    await p.waitForFunction(()=>{const a=wushan.data().state.actor;return !a.riding&&!a.transition})
    console.log('car, cockpit, rear view, throttle, reverse, brake, dismount')
  }finally{await p.close()}
}
async function football(){
  const {page:p,sample,tap}=await open('liuyi.kickoff')
  try{
    await tap('left')
    await p.waitForFunction(()=>wushan.football().context?.training)
    await tap('right')
    await p.waitForFunction(()=>{const c=wushan.football().context;return c?.drill==='penalty'&&c.kick})
    await shot(p,'penalty')
    await sample('b',[.9,0,0,0])
    await p.waitForTimeout(280)
    await sample()
    await p.waitForFunction(()=>wushan.events(0,{type:'football.kick'}).events.length)
    await tap('right')
    await p.waitForFunction(()=>wushan.football().context?.drill==='free-kick')
    await tap('down')
    await p.waitForFunction(()=>!wushan.football().match&&!wushan.football().context?.training)
    console.log('football practice, penalty, kick, free kick, exit')
  }finally{await p.close()}
}
// Optional long run, including restarts and the final scoreboard.
async function match(){
  const {page:p,tap,sample}=await open('here_-2803_5781_180_1_915')
  try{
    await p.waitForFunction(()=>wushan.football().context?.canAsk)
    await tap('y')
    await p.waitForSelector('.exchange .chosen[data-action="football:start"]')
    await tap('a')
    await p.waitForSelector('.exchange .chosen[data-action="football:friendly"]')
    await tap('a')
    await p.waitForFunction(()=>wushan.football().context.kick)
    await tap('a')
    await p.waitForFunction(()=>wushan.football().match.passes[0]>0)
    console.log('five-a-side invitation, team talk, kickoff')
    const deadline=Date.now()+600000
    while(Date.now()<deadline){
      const {context:c,match:m}=await p.evaluate(()=>wushan.football())
      assert(m)
      if(m.phase==='result')break
      if(c.kick){
        if(c.restart==='penalty'||c.restart==='free-kick'){
          await sample('b',[.62,0,0,0]);await p.waitForTimeout(330);await sample()
        }else await tap('a')
      }else if(c.challenge)await tap('b')
      await p.waitForTimeout(220)
    }
    const result=await p.evaluate(()=>wushan.football().match)
    assert.equal(result.phase,'result')
    console.log('five-a-side result',result.score,result.end)
    await tap('down')
    await p.waitForFunction(()=>!wushan.football().match)
    console.log('returned to pitch')
  }finally{await p.close()}
}
async function badminton(){
  const {page:p,tap,sample}=await open('sport.bird.4')
  try{
    await tap('y')
    await p.waitForSelector('.exchange .chosen[data-action="singles:friendly"]')
    const before=await p.evaluate(()=>wushan.data().state.actor.p)
    await tap('x');await tap('y')
    await sample(null,[0,-1,.8,0]);await sample()
    await p.waitForSelector('.exchange .chosen[data-action="singles:training"]')
    assert.equal(await p.locator('.exchange .chosen kbd').textContent(),'A')
    await shot(p,'dialogue')
    const after=await p.evaluate(()=>wushan.data().state.actor.p)
    assert(Math.hypot(after[0]-before[0],after[2]-before[2])<.05)
    await tap('a')
    await p.waitForFunction(()=>{const b=wushan.data().state.badminton;return b?.level==='training'&&b.ready&&!b.entry})
    await tap('a')
    await p.waitForFunction(()=>wushan.data().state.badminton?.phase==='flight')
    await tap('down')
    await p.waitForFunction(()=>!wushan.data().state.badminton)
    console.log('badminton dialogue isolation, stick choice, entry, serve, exit')
  }finally{await p.close()}
}
async function basketball(){
  const {page:p,tap,sample,focus,overlay,choose}=await open('arena.point.court')
  try{
    await tap('up');await overlay('home');await focus('garage')
    await tap('down');await focus('activities')
    await tap('a');await overlay('activities')
    // Choose the timed challenge using the live phone action list.
    await choose('start:sport.sprint')
    await p.waitForFunction(()=>wushan.actor().held==='sport.second')
    await sample('lt')
    await p.waitForFunction(()=>wushan.actor().dribble?.mode==='hold')
    await shot(p,'basketball')
    await sample()
    await p.waitForFunction(()=>wushan.actor().dribble?.mode==='auto')
    await sample(null,[0,0,-1,0]);await sample()
    await p.waitForFunction(()=>wushan.actor().dribble?.side===-1)
    await sample('x')
    await p.waitForFunction(()=>wushan.data().state.actor.charge>.12)
    await sample(null,undefined,false)
    await p.waitForFunction(()=>wushan.data().state.actor.charge===0)
    assert.equal(await p.evaluate(()=>wushan.actor().held),'sport.second')
    await sample();await sample('x')
    await p.waitForFunction(()=>wushan.data().state.actor.charge>.47)
    await sample()
    await p.waitForFunction(()=>wushan.events(0,{type:'grip.thrown'}).events.length)
    await tap('a');await p.waitForFunction(()=>wushan.actor().held==='sport.second')
    await tap('b');await p.waitForFunction(()=>!wushan.data().state.challenge)
    console.log('basketball challenge, dribble, hold, hand switch, cancelled charge, throw, return, exit')
  }finally{await p.close()}
}
async function touch(){
  const {page:p,tap,overlay,focus}=await open('arena',true)
  try{
    await tap('up');await overlay('home');await focus('garage')
    await shot(p,'touch')
    await p.locator('#handset [data-action=settings]').tap()
    await overlay('settings')
    assert(!await p.locator('#hud.using-pad').count())
    await tap('b');await overlay('home');await focus('garage')
    await tap('b');await overlay(null)
    await p.waitForSelector('#modal',{state:'hidden'})
    await p.touchscreen.tap(205,425)
    const stick=p.locator('#stick')
    await stick.waitFor({state:'visible'})
    const rect=await stick.boundingBox()
    assert(rect)
    const input=await p.context().newCDPSession(p)
    const origin=await p.evaluate(()=>wushan.data().state.actor.p)
    const point={x:rect.x+rect.width/2,y:rect.y+rect.height/2}
    await input.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
    await input.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...point,y:point.y-rect.height*.30}]})
    await p.waitForFunction(([x,,z])=>{
      const a=wushan.data().state.actor
      const moving=window.wushanNext?Math.hypot(a.v[0],a.v[2])>.4:a.motion.forward>.4
      return moving&&!!document.querySelector('#stick.pressed')&&Math.hypot(a.p[0]-x,a.p[2]-z)>.24
    },origin)
    await input.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await p.waitForFunction(()=>{
      const a=wushan.data().state.actor
      return !document.querySelector('#stick.pressed')&&!a.motion.forward&&Math.hypot(a.v[0],a.v[2])<.08
    })
    await input.detach()
    await p.locator('#quick [data-action=phone]').tap();await overlay('home')
    await p.locator('#handset [data-action=dismiss]').tap();await overlay(null)
    console.log('touch handoff, settings, stick, phone')
  }finally{await p.close()}
}
try{
  const normal=[campus,grids,car,football,badminton,basketball,touch,touchGrids]
  const names=process.argv.slice(2),all=[...normal,match]
  for(const name of names)assert(all.some(test=>test.name===name),'unknown gamepad case '+name)
  for(const test of names.length?all.filter(fn=>names.includes(fn.name)):normal)await test()
  assert.deepEqual(errors,[])
}finally{await browser.close()}

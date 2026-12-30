// SPDX-License-Identifier: MIT
// Actual map, phone, walking/driving controls and pickup. Capture mode
// steps the clock and reads state. Never moves a prop or the player.
import {launch,cleanShot,wakeControls} from '../chrome.mjs'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'

const out=process.env.QA_OUT||'local/basket-court'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch()
const mobile=process.env.MOBILE==='1',film=process.env.FILM==='1'
const key=process.argv[2]||(mobile?'yellow':'blue'),id='fleet.'+key
const spec=JSON.parse(readFileSync('content/vehicles/parking.json')).vehicles.find(e=>e.asset===key)
assert(spec?.basket,'This test expects a vehicle with a basket')
const viewport=mobile?{width:390,height:844}:{width:1366,height:768}
const p=await browser.newPage({viewport,locale:'zh-CN',hasTouch:mobile,isMobile:mobile})
const cdp=mobile?await p.context().newCDPSession(p):undefined
const touch=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{id:1,...pt}]:[]})
const errors=[],trace=[],dir=out+'/'+key+(mobile?'-touch':'-desktop')
mkdirSync(dir,{recursive:true})
p.setDefaultTimeout(7500)
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error'||/INVALID_OPERATION|shader error/i.test(m.text()))errors.push(m.text().slice(0,180))})
const click=async(name,within='')=>{
  const el=p.locator(within+' [data-action="'+name+'"]:visible').first()
  if(mobile)await el.tap();else await el.click()
}
const clean=async()=>{await p.mouse.move(-12,-12);await p.evaluate(()=>document.activeElement?.blur())}
const shot=async name=>{
  await clean();await cleanShot(p,dir+'/'+name+'.png')
  if(process.env.DETAIL&&['03-ready','04-in','06-drive','08-ready','09-held'].includes(name)){
    for(const angle of [1.42,-1.78]){
      await p.evaluate(angle=>wushan.renderSteps(0,false,{angle,radius:1.47,height:.32}),angle)
      await cleanShot(p,dir+'/'+name+'-'+angle+'.png')
    }
    await p.evaluate(()=>wushan.renderSteps(0,false,null))
  }
}
const stage=label=>console.log(label,row?.t,row?.p.map(v=>+v.toFixed(2)),row?.held,row?.cargo,row?.riding,row?.guide?.inside,row?.retrieve)
let row,frame=0
const read=async n=>{
  row=await p.evaluate(({id,n})=>{
    const w=window.wushan,f=w.renderSteps(n),s=w.data(),a=s.state.actor,v=s.state.vehicles[id],x=w.actor()
    return {t:f.tick,p:a.p,yaw:a.yaw,pitch:a.pitch,held:a.held,riding:a.riding,moving:a.motion.forward,
      change:a.transition?.kind,guide:x.storage,retrieve:x.retrieve,camera:f.camera,ball:s.objects['sport.ball'].p,
      cargo:w.fleet({limit:500}).items.find(o=>o.id===id)?.basket,dist:v.odometer,speed:v.speed,
      bike:s.objects[id].p,heading:v.yaw,side:v.side,errors:f.metrics.campus?.errors??[]}
  },{id,n})
  trace.push(row)
  return row
}
const step=async n=>{
  if(!film||!frame){
    for(let j=0;j<n;j+=6)await read(Math.min(6,n-j))
    return row
  }
  for(let j=0;j<n;j+=3){
    await read(Math.min(3,n-j))
    await p.screenshot({quality:93,path:dir+'/'+String(frame++).padStart(5,'0')+'.jpg'})
  }
  return row
}
const act=async(key,operation)=>{
  if(mobile)await wakeControls(p,true)
  if(mobile)await click(operation,'#touch-buttons');else await p.keyboard.press(key)
}
const phone=async()=>{
  if(mobile)await wakeControls(p,true)
  if(mobile)await click('phone','#quick');else await p.keyboard.press('p')
  await p.waitForFunction(()=>document.querySelector('#modal').style.getPropertyValue('--lift')==='1.0000')
}
const near=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2])
const look=(a,b)=>Math.atan2(a[0]-b[0],a[2]-b[2])
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a))
const clip=(v,d)=>Math.max(-d,Math.min(d,v))
async function turn(yaw,pitch){
  // One renderSteps call samples one mouse frame. Stay within the 0.18 rad
  // per-frame pan limit so a half-turn never builds a stale input queue.
  for(let i=0;i<(film?42:mobile?12:28);i++){
    const a=wrap(yaw-row.yaw),b=pitch-row.pitch
    if(Math.abs(a)<.009&&Math.abs(b)<.009)return
    const cx=Math.round(viewport.width/2),cy=Math.round(viewport.height*.48)
    const dx=-clip(a,film&&frame?.105:mobile?.82:.16)/(mobile?.0063:.00345),dy=-clip(b,film&&frame?.061:mobile?.55:.065)/(mobile?.0038:.0026)
    if(mobile){
      await touch('touchStart',{x:cx,y:cy});await touch('touchMove',{x:cx+dx,y:cy+dy});await touch('touchEnd')
    }else{
      await p.mouse.move(cx,cy);await p.mouse.down({button:'right'})
      await p.mouse.move(cx+dx,cy+dy);await p.mouse.up({button:'right'});await clean()
    }
    await step(3)
  }
  throw Error('Camera did not turn '+JSON.stringify({yaw,pitch,row}))
}
async function press(name,amount=1.06){
  if(!mobile){await p.keyboard.down(name==='brake'?'Space':'w');return}
  await wakeControls(p,true)
  const el=p.locator(name==='brake'?'[data-hold="brake"]:visible':'#stick')
  const {x,y,width,height}=await el.boundingBox()
  await touch('touchStart',{x:x+width*.5,y:y+height*(name==='brake'?.5:.5-.34*amount)})
}
async function release(name){
  if(mobile)await touch('touchEnd')
  else await p.keyboard.up(name==='brake'?'Space':'w')
}
function target(side=1){
  const c=Math.cos(row.heading),s=Math.sin(row.heading)
  const [x,,z]=spec.basket.floor
  const mid=[row.bike[0]+x*c+z*s,0,row.bike[2]-x*s+z*c]
  return {mid,stand:[mid[0]+.69*c*side,0,mid[2]-.69*s*side]}
}
async function approach(side=1){
  const {stand,mid}=target(side)
  await turn(look(row.p,stand),-.25)
  // Walk the last two steps at the keyboard jog pace. The subsequent
  // throttle still uses the full stick. Full-throw flank scrapes have
  // their own controller regression without treating a contact as free.
  await press('go',1/1.24)
  for(let n=0;n<72&&near(row.p,stand)>.128;n++){
    await step(3)
    if(near(row.p,stand)>.15&&Math.abs(wrap(look(row.p,stand)-row.yaw))>.43)break
  }
  await release('go')
  await step(27)
  await turn(look(row.p,mid),-.48)
  await step(108)
}
try{
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  await p.evaluate(()=>wushan.warm())
  await clean();await read(27)
  if(mobile)await p.locator('#radar').tap();else await p.keyboard.press('m')
  if(!await p.locator('#place-search').isVisible())await click('directory','#world-map')
  await p.locator('#place-search').fill('北门大厅')
  await click('select:arena.point.lobby','#world-map')
  await click('travel:arena.point.lobby','#world-map')
  await clean();await read(56);stage('lobby')
  await phone();await click('start:sport.practice','#modal')
  await clean();await read(54);stage('practice')
  assert.equal(row.held,'sport.ball')
  await turn(-Math.PI/2,-.17);await read(72)
  await phone();await click('garage','#modal')
  // The closest vehicle to the court can now be a car in the garage below.
  const bikes=p.locator('#modal [role=tab][aria-label="两轮"]')
  if(await bikes.getAttribute('aria-selected')!=='true')await (mobile?bikes.tap():bikes.click())
  await click('unit:'+id,'#modal')
  await p.waitForTimeout(430);await shot('01-call')
  await click('summon:'+id,'#modal')
  await clean();await read(45);stage('summoned')
  assert(near(row.p,row.bike)<2.6)
  if(film){frame=1;await p.evaluate(()=>wushan.audio.begin())}
  await step(42);await shot('02-holding')
  await approach();stage('present')
  await shot('03-ready')
  assert.equal(row.guide?.id,id)
  assert(row.guide.inside)
  await act('e','drop');await step(93);stage('released')
  await shot('04-in')
  assert.deepEqual(row.cargo,['sport.ball'])
  await act('e','use');await step(312);stage('mounted')
  await shot('05-ride')
  assert.equal(row.riding,id)
  // A pedal bike needs more strokes to reach the same stretch of road.
  // Keep the cruise speed and stopping distance assertions for all rigs.
  await press('go');await step(spec.pedals?327:201);await release('go')
  stage('cruising');await shot('06-drive')
  assert(row.speed>6)
  await press('brake');await step(180);await release('brake')
  await step(39);stage('stopped')
  assert(row.dist>12&&Math.abs(row.speed)<.001)
  const side=row.side
  await act('e','use');await step(249);stage('walk')
  assert(!row.riding)
  await shot('07-out')
  await approach(side);stage('retrieve');await shot('08-ready')
  assert.equal(row.retrieve,'sport.ball')
  await act('g','lift');await step(76);stage('own')
  await turn(-.2,-.17);await step(81);await shot('09-held')
  assert.equal(row.held,'sport.ball')
  assert.deepEqual(row.cargo,[])
  const history=await p.evaluate(()=>({record:wushan.record(),events:wushan.events(0)}))
  if(film){
    const {wav}=await p.evaluate(()=>wushan.audio.finish())
    writeFileSync(dir+'/direct.wav',Buffer.from(wav,'base64'))
    execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','30','-start_number','1','-i',dir+'/%05d.jpg',
      '-i',dir+'/direct.wav','-frames:v',String(frame-1),'-c:v','libx264','-preset','medium','-crf','17',
      '-pix_fmt','yuv420p','-c:a','aac','-b:a','192k','-movflags','+faststart',dir+'/ride.mp4'])
  }
  assert(history.record.steps.every(x=>x.origin==='player'&&!x.cmd.type.startsWith('debug')))
  const events=Array.isArray(history.events)?history.events:history.events.events
  const accepted=events.filter(e=>/^basket\.|command.rejected|actor.blocked/.test(e.type))
  writeFileSync(dir+'/record.json',JSON.stringify(history.record))
  writeFileSync(dir+'/course.json',JSON.stringify({accepted,trace,frames:frame}))
  assert.deepEqual(accepted.map(e=>e.type),['basket.entered','basket.left'])
  assert(!trace.some(t=>t.errors.length))
  assert.deepEqual(errors,[])
  console.log('PASS',id,row.dist,accepted.map(e=>[e.type,e.tick]))
}catch(error){
  console.log('FAILED',errors,row)
  writeFileSync(dir+'/repro.json',JSON.stringify({errors,trace}))
  await shot('failure').catch(()=>{})
  throw error
}finally{await browser.close()}

// SPDX-License-Identifier: MIT
// Repeat measured input durations in a real browser. Only initial placement
// uses debug.pose. Steering, walking, camera and Use go through the live UI.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,wakeControls} from '../chrome.mjs'
const read=name=>JSON.parse(readFileSync(name,'utf8'))
const units=['stock','commuter','street-parked','coach-parked'].flatMap(name=>read('content/vehicles/'+name+'.json').units)
const mobile=process.env.MOBILE==='1'
const folder=process.env.QA_OUT??'local/fleet-loop/'+(mobile?'touch':'desktop')
const {rows,summary}=read(process.env.FLEET_INPUT??'local/fleet-loop/report.json')
assert(!summary.thumb||mobile,'A recorded thumb route needs MOBILE=1')
const look=(from,to)=>Math.atan2(from[0]-to[0],from[2]-to[2]),wrap=t=>Math.atan2(Math.sin(t),Math.cos(t))
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
async function run(browser,key){
 const track=rows.find(row=>row.key===key),u=units.find(x=>x.key===key)
 assert(track&&u&&track.id===u.id,'Missing fixture '+key)
 assert(!track.stages.length,'Use the continuous steering fixture for garage routes')
 const {id,name:expected}=track
 const home=folder+'/'+key
 mkdirSync(home,{recursive:true})
 const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1050,height:682},locale:'zh-CN',isMobile:mobile,hasTouch:mobile})
 const kb=page.keyboard,frames=[],errors=[],actions=[]
 const cdp=mobile?await page.context().newCDPSession(page):null
 const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{id:1,...p}]:[]})
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
 await page.addInitScript(()=>localStorage.setItem('wushan.controls.guide','on'))
 await page.goto(url.href)
 await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:50000})
 await page.evaluate(({p,yaw})=>wushan.debug({type:'debug.pose',p,yaw,pitch:-.25}),{p:u.entry,yaw:look(u.entry,u.approach)})
 const step=async (n,label)=>{
  const d=await page.evaluate(({n,id})=>{
   let f
   do{ f=wushan.renderSteps(Math.min(n,8));n-=8 }while(n>0)
   const d=wushan.data()
   return {...f,p:d.objects[id].p,v:d.state.vehicles[id],a:d.state.actor,label:document.querySelector('#interaction strong')?.textContent??
     document.querySelector('#touch-buttons .primary')?.getAttribute('aria-label')}
  },{n,id})
  if(label){
   const {tick,p,v,a,joints,cranks,root,soles}=d
   frames.push({label,tick,p,v,a,joints,cranks,root,soles,prompt:d.label})
   await cleanShot(page,home+'/'+label+'.png')
   console.log(key,label,tick,d.label,v.odometer.toFixed(2),v.pitch.toFixed(2))
  }
  return d
 }
 async function press(keys,ticks,label){
  actions.push([keys,ticks])
  if(mobile){
   await wakeControls(page,true)
   const brake=keys.includes('Space')
   const lever=page.locator(brake?'[data-hold="brake"]':'#stick')
   const box=await lever.boundingBox({timeout:3000})
   assert(box,'Missing driving control')
   const x=Number(keys.includes('d'))-Number(keys.includes('a'))
   const y=Number(keys.includes('s'))-Number(keys.includes('w'))
   // A walking deflection just below sprint reaches full walking speed.
   const reach=box.width*.34*(label?1.08:1/1.24)
   const start={x:box.x+box.width*.5,y:box.y+box.height*.5}
   const ramp=summary.thumb??Math.SQRT1_2
   const sx=x*y?x*Math.sqrt(1-ramp*ramp):x,sy=x*y?y*ramp:y
   // Start inside the pad. A diagonal sent as a square-corner tap
   // misses the circular target entirely on a physical touch viewport.
   await touch('touchStart',start)
   try{
    if(!brake){
     await page.locator('#stick.pressed').waitFor({timeout:3000})
     await touch('touchMove',{x:start.x+sx*reach,y:start.y+sy*reach})
     // CDP may acknowledge the drag before the page dispatches it.
     await page.waitForFunction(({sx,sy,factor})=>{
      const pad=document.querySelector('#stick.pressed')
      if(!pad)return false
      const m=new DOMMatrixReadOnly(pad.firstElementChild.style.transform)
      const radius=pad.getBoundingClientRect().width*.34*factor
      return Math.hypot(m.m41-sx*radius,m.m42-sy*radius)<1.2
     },{sx,sy,factor:label?1:1/1.24},{timeout:3000})
    }
    return await step(ticks,label)
   }
   finally{
    await touch('touchEnd')
    if(!brake)await page.locator('#stick.pressed').waitFor({state:'detached',timeout:3000})
   }
  }
  for(const k of keys)await kb.down(k)
  const result=await step(ticks,label)
  for(const k of keys)await kb.up(k)
  return result
 }
 async function face(goal){
  let d=await step(1)
  if(mobile){
   for(let j=0;j<6&&Math.abs(wrap(goal-d.a.yaw))>.007;j++){
    const delta=wrap(goal-d.a.yaw),dx=Math.max(-280,Math.min(280,-delta/.0063))
    const x=422-dx*.5,y=146
    await touch('touchStart',{x,y})
    await touch('touchMove',{x:x+dx,y})
    await touch('touchEnd')
    d=await step(1)
   }
   assert(Math.abs(wrap(goal-d.a.yaw))<.018,'Touch camera turn')
   return step(3)
  }
  const change=wrap(goal-d.a.yaw),ticks=Math.round(Math.abs(change)*90/2.2)
  if(ticks)await press([change<0?'ArrowRight':'ArrowLeft'],ticks)
  return step(3)
 }
 async function tap(kind,label){
  if(mobile){
   await wakeControls(page,true)
   await page.locator('#touch-buttons [data-action="use"]').tap({timeout:4000})
  }else await kb.press('e')
  actions.push([['e'],1])
  const d=await step(1),t=d.a.transition
  assert.equal(t?.host,id,key+' '+kind)
  assert.equal(t.kind,kind)
  if(kind==='mount')await step(t.duration-43,label+'-step')
  return step(kind==='mount'?63:t.duration+20,label)
 }
 try{
  await step(15)
  for(let i=0;i<2;i++){await page.evaluate(()=>wushan.warm());await step(8)}
  await press(['w'],track.entry)
  const initial=await step(19)
  await face(look(initial.a.p,u.p))
  const arrived=await step(3,'01-arrive')
  assert.equal(arrived.label?.includes(expected),true,JSON.stringify({expected,label:arrived.label}))
  assert(arrived.metrics.fleet.hidden.includes(id)&&arrived.metrics.fleet.active.includes(id))
  assert.equal((await tap('mount','02-board')).a.riding,id)
  for(const [i,[dir,steer,ticks]] of track.controls.entries())
    await press([dir===1?'w':dir===-1?'s':'Space',...(steer===1?['d']:steer===-1?['a']:[])],ticks,'03-drive'+i)
  await press(['Space'],track.stop+13)
  const stopped=await step(21,'04-stop')
  assert(Math.abs(stopped.v.speed)<.01&&stopped.v.odometer>=7)
  const moved=await tap('dismount','05-off')
  assert(!moved.a.riding)
  await face(look(mobile?stopped.p:track.parked.after,moved.a.p)+track.offset)
  await press(['w'],track.away)
  const away=await step(19,'06-away')
  assert(Math.hypot(away.a.p[0]-moved.a.p[0],away.a.p[2]-moved.a.p[2])>1.46)
  await face(look(away.a.p,moved.a.p))
  await press(['w'],track.back)
  const back=await step(19)
  await face(look(back.a.p,moved.p))
  const final=await step(5,'07-back')
  assert(final.label?.includes(expected),JSON.stringify(final.label))
  assert.equal((await tap('mount','08-remount')).a.riding,id)
  const events=await page.evaluate(()=>wushan.events(0).events)
  const changes=events.filter(e=>['vehicle.mounted','vehicle.dismounted'].includes(e.type))
  assert.deepEqual(changes.map(e=>[e.type,e.target]),[
   ['vehicle.mounted',id],['vehicle.dismounted',id],['vehicle.mounted',id]])
  const faults=events.filter(e=>/^(vehicle\.(impact|scraped)|actor\.(recovered|blocked|travelled)|command.rejected|transfer\.(blocked|cancelled))$/.test(e.type))
  assert.deepEqual(faults,[])
  assert.deepEqual(errors,[])
  console.log(key,'PASS',stopped.v.odometer,'meters')
 }finally{
  const events=await page.evaluate(()=>wushan.events(0).events)
  writeFileSync(home+'/report.json',JSON.stringify({id,key,world:summary.world,mobile,actions,frames,errors,events}))
  await page.close()
 }
}
const browser=await launch()
const selected=process.argv.slice(2)
const keys=selected.length?selected:mobile?['024','life-001-01']:
 ['024','172','life-001-01','life-022-01','paifang','teaching-sedan']
let failed=0
try{
 for(const key of keys)try{await run(browser,key)}catch(e){console.log(key,'FAIL',e.message);failed++}
}finally{await browser.close()}
assert(!failed)

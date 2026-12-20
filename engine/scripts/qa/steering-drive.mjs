// SPDX-License-Identifier: MIT
// Stationary dry steer / centre / alternating turns, using real controls.
// Only the initial test position uses a fixture. The view never turns the car.
import {launch,wakeControls,settleCapture} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
const browser=await launch(),url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','');url.searchParams.set('debug','')
const out=process.env.QA_OUT||'local/steering',mobile=!!process.env.MOBILE,film=!!process.env.FILM
const old=!!process.env.BASELINE
async function run(model){
  assert(['so7','cove','coach','wagon','fastback','sedan','hatch'].includes(model))
  const id=model==='so7'||model==='cove'?'fleet.'+model:model==='coach'?'fleet.coach.yuehan':'fleet.street.teaching-'+model
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},isMobile:mobile,hasTouch:mobile})
  const dir=out+'/'+model+(mobile?'-touch':'-keys'),errors=[],trace=[],shots=[]
  mkdirSync(dir,{recursive:true})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,200))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:60000})
  await page.mouse.move(-20,-20);await page.evaluate(()=>document.activeElement?.blur())
  const key=page.keyboard,cdp=await page.context().newCDPSession(page)
  const touch=(type,pt)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pt?[{id:1,...pt}]:[]})
  const tap=async code=>{
    if(!mobile)return key.press(code)
    await wakeControls(page,true)
    const action=page.locator('[data-action="'+(code==='e'?'use':'camera')+'"]:visible').first()
    if(code==='e'&&!await action.count()){
      const state=await page.evaluate(()=>({
        controls:[...document.querySelectorAll('#hud [data-action]')].map(e=>[e.dataset.action,e.getAttribute('aria-label')]),
        hud:document.querySelector('#hud')?.className,events:wushan.events(0).events.slice(-5),player:wushan.data().state.actor}))
      writeFileSync(dir+'/entry.json',JSON.stringify(state,null,2))
      await page.screenshot({path:dir+'/entry.png'})
    }
    await action.tap({timeout:5000})
  }
  let down=[],centre,frames=0
  const stick=async(x,y)=>{
    if(!mobile){
      const keys=[x<0?'a':x>0?'d':null,y?'w':null].filter(Boolean)
      for(const k of down.filter(k=>!keys.includes(k)))await key.up(k)
      for(const k of keys.filter(k=>!down.includes(k)))await key.down(k)
      down=keys
      return
    }
    if(!x&&!y){
      await touch('touchEnd')
      centre=undefined
      return page.locator('#stick.pressed').waitFor({state:'detached',timeout:3000})
    }
    if(!centre){
      await wakeControls(page,true)
      const b=await page.locator('#stick').boundingBox()
      centre={x:b.x+b.width/2,y:b.y+b.height/2,r:b.width*.34}
      await touch('touchStart',{x:centre.x,y:centre.y})
    }
    const h=Math.hypot(x,y)
    x/=h;y/=h
    await touch('touchMove',{x:centre.x+x*centre.r*1.16,y:centre.y-y*centre.r*1.16})
    await page.waitForFunction(({x,y})=>{
      const t=document.querySelector('#stick.pressed')
      if(!t)return false
      const q=new DOMMatrixReadOnly(t.firstElementChild.style.transform),r=t.getBoundingClientRect().width*.34
      return Math.hypot(q.m41-x*r,q.m42+y*r)<1.2
    },{x,y},{timeout:3000})
  }
  const setup=async n=>page.evaluate(n=>{wushan.renderSteps(n)},n)
  try{
    await page.evaluate(()=>wushan.debug({type:'debug.pose',p:[-295,-2.86,-570],yaw:0,pitch:-.115}))
    await setup(35)
    await settleCapture(page)
    await page.evaluate(id=>wushan.command({type:'summon',id}),id)
    await setup(25)
    await tap('e')
    await setup(310)
    assert.equal(await page.evaluate(()=>wushan.data().state.actor.riding),id)
    await tap('c')
    await setup(31)
    await page.evaluate(()=>wushan.warm())
    const sample=async(n,label,phase)=>{
      const capture=!!label||film
      const row=await page.evaluate(({id,n,capture})=>{
        const f=wushan.renderSteps(n,capture),s=wushan.data().state,v=s.vehicles[id]
        return {tick:s.tick,p:s.actor.p,input:s.actor.motion,yaw:v.yaw,speed:v.speed,
          steer:v.steer,rate:v.steerRate,corners:v.corners,metres:v.odometer,
          left:f.joints.handL,right:f.joints.handR,eye:f.camera.eye,image:f.image}
      },{n,id,capture})
      if(capture){
        const bytes=Buffer.from(row.image.split(',')[1],'base64')
        if(label){
          shots.push({label,tick:row.tick})
          writeFileSync(dir+'/'+label+'.jpg',bytes)
        }
        if(film)writeFileSync(dir+'/'+String(frames++).padStart(5,'0')+'.jpg',bytes)
        delete row.image
      }
      trace.push({...row,phase})
      return row
    }
    const seated=await sample(0,'ready','ready')
    const run=async(x,y,n,label)=>{
      await stick(x,y)
      let q
      for(let i=0;i<n;i+=3)q=await sample(3,i===n-3?label:null,label)
      return q
    }
    const lock=await run(-1,0,90,'lock')
    const centre=await run(0,0,90,'neutral')
    assert.deepEqual(seated.p,lock.p)
    assert.equal(lock.yaw,seated.yaw)
    assert.equal(lock.speed,0)
    assert(lock.steer>(old?.5:.60)&&Math.abs(centre.steer)<.004)
    await tap('c')
    await run(0,1,120,'accelerate')
    const a=await run(-1,1,96,'turn-left')
    const b=await run(1,1,132,'turn-right')
    const c=await run(-1,1,66,'counter')
    const straight=await run(0,1,81,'straight')
    const end=await run(0,0,36,'coast')
    const events=await page.evaluate(()=>wushan.events(0).events.filter(e=>/^(command[.]rejected|actor[.](blocked|recovered)|vehicle[.]impact)$/.test(e.type)))
    const phase=tag=>trace.filter(x=>x.phase===tag)
    const ms=(list,ok)=>{const q=list.find(ok);return q?1000*(q.tick-list[0].tick+3)/90:Infinity}
    const t90=ms(phase('lock'),r=>r.steer>=.90*lock.steer)
    const return10=ms(phase('neutral'),r=>r.steer<.1*lock.steer)
    const reverse=ms(phase('turn-right'),r=>r.steer<0)
    const summary={model,mobile,old,t90,return10,reverse,steady:lock.steer,yaw:[a.yaw,b.yaw,c.yaw],metres:end.metres,end:end.p}
    writeFileSync(dir+'/result.json',JSON.stringify({summary,trace,events,errors,shots},null,2))
    console.log(JSON.stringify(summary))
    assert.deepEqual(errors,[])
    assert.deepEqual(events,[])
    assert(a.steer>0&&b.steer<0&&c.steer>0&&a.yaw>b.yaw&&c.yaw>b.yaw)
    assert(Math.abs(straight.steer)<.004&&end.speed>6&&end.metres>25)
    if(!old)assert(t90<=350&&return10<=350&&reverse<=300)
  }finally{await page.close()}
}
try{
  const models=process.argv.slice(2)
  for(const m of models.length?models:['wagon','coach','hatch','sedan','fastback','so7','cove'])await run(m)
}finally{await browser.close()}

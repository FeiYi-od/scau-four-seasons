// SPDX-License-Identifier: MIT
// Build and serve the matching campus bundle and run cabin-glancing.ts
// first. Enter and drive with normal keyboard input or MOBILE=1 touches.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {launch,wakeControls,cleanShot} from '../chrome.mjs'

const site=JSON.parse(readFileSync(process.env.GLANCING_INPUT??'local/cabin-glancing/site.json','utf8'))
const mobile=Boolean(Number(process.env.MOBILE))
const output=process.env.QA_OUT??'local/cabin-glancing/'+(mobile?'touch':'desktop')
mkdirSync(output,{recursive:true})
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const browser=await launch(),errors=[],results=[]
try{
  for(const [asset,dir,gap] of [['wagon',1,.168],['wagon',-1,.15],['wagon',1,0],['coach',1,.24]]){
    const row=site.find(q=>q.asset===asset&&q.dir===dir&&q.gap===gap)
    assert(row?.events[0],asset+' run the headless sweep first')
    const label=[asset,dir>0?'front':'rear',gap].join('-')
    const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1280,height:720},
      hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,220))})
    await page.addInitScript(()=>localStorage.setItem('wushan.controls.guide','on'))
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:90000})
    await page.evaluate(async ({id,place,entry,yaw,pitch})=>{
      const w=window.wushan
      w.debug({type:'debug.place',id,p:place,yaw:0})
      w.debug({type:'debug.pose',p:entry,yaw,pitch})
      w.renderSteps(10)
      await w.warm()
      w.renderSteps(10)
    },row)
    await page.mouse.move(-20,-20)
    if(mobile){
      await wakeControls(page,true)
      await page.locator('[data-action="use"]:visible').first().tap({timeout:5000})
    }else await page.keyboard.press('e')
    const boarded=await page.evaluate(({id,dir})=>{
      const w=window.wushan
      w.renderSteps(2)
      const t=w.data().state.actor.transition
      if(t?.host!==id)return t?.host
      w.renderSteps(t.duration+1)
      w.command({type:'look',yaw:dir>0?.19:-2.98,pitch:-.32})
      for(let j=0;j<8;j++)w.renderSteps(7)
      return w.data().state.actor.riding
    },row)
    assert.equal(boarded,row.id,label)
    await page.evaluate(()=>wushan.audio.begin())
    const key=dir>0?'w':'s',cdp=await page.context().newCDPSession(page)
    if(mobile){
      await wakeControls(page,true)
      const stick=await page.locator('#stick').boundingBox()
      const x=stick.x+stick.width/2,y=stick.y+stick.height/2
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{id:1,x,y}]})
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{id:1,x,y:y-dir*stick.width*.4}]})
      await page.waitForFunction(dir=>{
        const s=document.querySelector('#stick.pressed')
        return s&&new DOMMatrixReadOnly(s.firstElementChild.style.transform).m42*dir<-s.getBoundingClientRect().width*.3
      },dir,{timeout:5000})
    }else await page.keyboard.down(key)
    const run=await page.evaluate(({id})=>{
      const w=window.wushan
      for(let i=0;i<78;i++){
        const f=w.renderSteps(7)
        const hit=w.events(0).events.find(e=>e.subject===id&&['vehicle.scraped','vehicle.impact'].includes(e.type))
        if(hit){
          const v=w.data().state.vehicles[id],fleet=f.metrics.fleet
          return {hit,speed:v.speed,metres:v.odometer,visible:fleet.active.includes(id)&&fleet.hidden.includes(id)}
        }
      }
    },row)
    assert(run&&run.visible,label)
    await cleanShot(page,output+'/'+label+'.png')
    const later=await page.evaluate(id=>{
      const w=window.wushan
      for(let i=0;i<15;i++)w.renderSteps(6)
      const state=w.data().state
      return {host:state.actor.riding,speed:state.vehicles[id].speed,metres:state.vehicles[id].odometer}
    },row.id)
    if(mobile)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    else await page.keyboard.up(key)
    assert.equal(run.hit.target,row.events[0].target)
    assert.equal(run.hit.type,row.events[0].type)
    assert.equal(later.host,row.id)
    if(run.hit.type==='vehicle.scraped')assert(later.speed*dir>1&&later.metres>run.metres+1)
    else assert(Math.abs(later.speed)<.1&&later.metres-run.metres<.02)
    const {wav,...mix}=await page.evaluate(()=>wushan.audio.finish())
    const cue=mix.events.find(e=>e.label===run.hit.type&&e.tick===run.hit.tick)
    assert(cue,label+' contact audio emitted on simulation tick')
    assert.equal(run.hit.data.otherSurface,'wood')
    assert(run.hit.data.at?.length===3&&run.hit.data.normal?.length===3,label+' missing witness')
    assert(cue.parts.length>=5&&mix.peak>0&&mix.peak<=1&&mix.rms.length===2&&mix.rms.every(n=>n>0),
      label+' '+JSON.stringify({cue,peak:mix.peak,rms:mix.rms}))
    writeFileSync(output+'/'+label+'.wav',Buffer.from(wav,'base64'))
    results.push({label,...run,later,mix})
    console.log(label,run.hit.type,run.speed.toFixed(2),later.speed.toFixed(2))
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{
  await browser.close()
  writeFileSync(output+'/web.json',JSON.stringify({mobile,errors,results},null,2))
}

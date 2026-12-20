// SPDX-License-Identifier: MIT
// Capture the engine's own synthesis instructions and mix the same take
// offline. No microphone, desktop recorder or external sound files.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,wakeControls,settleCapture} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const out=process.env.QA_OUT||'local/hub-audio'
mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[]
function magnitude(pcm,rate,hz){
  // Hann window during the steady part of the powered roll.
  let re=0,im=0
  const n=Math.round(1.8*rate),from=Math.round(2.3*rate)
  for(let i=0;i<n;i++){
    const k=44+4*(from+i),x=(pcm.readInt16LE(k)+pcm.readInt16LE(k+2))/65536
    const w=x*(1-Math.cos(2*Math.PI*i/n)),angle=2*Math.PI*i*hz/rate
    re+=w*Math.cos(angle);im+=w*Math.sin(angle)
  }
  return 2*Math.hypot(re,im)/n
}
async function drive(name,touch=false){
  const id='fleet.'+name,page=await browser.newPage({
    isMobile:touch,hasTouch:touch,viewport:{width:844,height:390},locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,420))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.audio)
  if(touch)await page.touchscreen.tap(403,45)
  else await page.keyboard.press('Shift')
  await page.waitForFunction(()=>wushan.audio.inspect().status==='running')
  const start=await page.evaluate(id=>{
    const w=wushan
    for(const c of [{type:'travel',id:'campus.east-link'},{type:'summon',id},{type:'ride',id}]){
      w.command(c);w.renderSteps(c.type==='ride'?252:24)
    }
    w.audio.begin()
    return w.data().state.actor.riding
  },id)
  assert.equal(start,id)
  await settleCapture(page)
  await page.evaluate(()=>wushan.audio.ready?.())
  const cdp=touch?await page.context().newCDPSession(page):null
  let key=''
  const set=async direction=>{
    if(!touch){
      if(key)await page.keyboard.up(key)
      key=direction===0?'':direction>0?'w':'s'
      if(key)await page.keyboard.down(key)
      return
    }
    if(key)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    key=''
    if(!direction)return
    await wakeControls(page,true)
    const r=await page.locator('#stick').boundingBox()
    assert(r)
    const at={id:1,x:r.x+r.width*.5,y:r.y+r.height*.5}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...at,y:at.y-r.height*.38*direction}]})
    await page.waitForFunction(()=>document.querySelector('#stick.pressed')&&Math.abs(new DOMMatrixReadOnly(document.querySelector('#stick').firstElementChild.style.transform).m42)>9)
    key='touch'
  }
  const record=async(direction,count)=>{
    await set(direction)
    return page.evaluate(([id,n])=>{
      const samples=[],w=wushan
      for(let i=0;i<n;i+=6){
        w.renderSteps(6)
        const v=w.data().state.vehicles[id],b=w.audio.inspect().bed
        samples.push({tick:b.tick,speed:v.speed,load:b.rolling.load,braking:b.rolling.retard??0,
          turns:b.rolling.turns,scrub:b.skid})
      }
      return samples
    },[id,count])
  }
  const pull=await record(1,396),change=await record(-1,228),release=await record(0,144)
  const {wav,...take}=await page.evaluate(()=>wushan.audio.finish())
  await page.close()
  const pcm=Buffer.from(wav,'base64')
  const turns=pull.at(-1).turns,energy=order=>magnitude(pcm,take.rate,order*turns)
  const winding=energy(72),side=[energy(71),energy(73)],noise=Math.max(energy(69),energy(75))
  const metrics={touch,turns,hz:turns*72,winding,side,noise,peak:take.peak,rms:take.rms}
  writeFileSync(out+'/'+name+'.wav',pcm)
  writeFileSync(out+'/'+name+'.json',JSON.stringify({metrics,take,pull,change,release},null,2)+'\n')
  console.log(name,metrics)
  assert(pull.slice(-24).every(s=>s.load>.93&&s.speed>6&&Math.abs(s.turns-turns)<.02))
  const stopping=change.filter(s=>s.speed>.5)
  assert(stopping.length>10&&stopping.every(s=>!s.load&&s.braking>.9&&s.scrub>0))
  assert(change.at(-1).speed< -1.95&&change.at(-1).load>.93&&!change.at(-1).braking)
  assert(release.every(s=>!s.load&&!s.braking)&&release.at(-1).speed===0)
  assert(take.peak<.95&&!take.skipped&&Math.min(...take.rms)>.001)
  assert(winding>.001&&winding>noise*5,'missing rotor order')
}
try{
  for(const name of ['blue','yellow','moped'])await drive(name,name==='yellow')
  assert.deepEqual(errors,[])
}finally{await browser.close()}

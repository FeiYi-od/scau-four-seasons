// SPDX-License-Identifier: MIT
import {launch,wakeControls,cleanShot} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.QA_OUT||'local/turn',url=process.env.WUSHAN_URL||'http://127.0.0.1:4815/'
mkdirSync(out,{recursive:true})
const browser=await launch(),errors=[],states=[]
try{
  const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',deviceScaleFactor:1})
  p.setDefaultTimeout(45000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,170))})
  const cdp=await p.context().newCDPSession(p)
  const gesture=async(x,y,dx,dy,hold)=>{
    const touch=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x,y,id:0}]})
    await touch('touchStart',x,y)
    for(let i=1;i<=6;i++){
      await touch('touchMove',x+dx*i/6,y+dy*i/6)
      await p.waitForTimeout(22)
    }
    await p.waitForTimeout(hold)
    await touch('touchEnd')
    await p.waitForTimeout(240)
  }
  const wake=()=>wakeControls(p,true)
  const press=async(id,area='#quick')=>{
    if(area==='#quick')await wake()
    await p.locator(area+' [data-action="'+id+'"]:visible').first().tap({timeout:7000})
  }
  const shot=async(n)=>{
    await cleanShot(p,out+'/'+n+'.png')
    const state=await p.evaluate(()=>{
      const canvas=document.querySelector('#view'),a=wushan.data().state.actor
      return {logical:[canvas.clientWidth,canvas.clientHeight],buffer:[canvas.width,canvas.height],
        rotated:document.documentElement.classList.contains('landscape-turn'),p:a.p,yaw:a.yaw,pitch:a.pitch,
        overlay:wushan.overlay(),t:wushan.data().state.tick}
    })
    console.log(n,JSON.stringify(state))
    states.push({n,...state})
    writeFileSync(out+'/state.json',JSON.stringify({errors,states},null,2))
    return state
  }
  await p.goto(url,{waitUntil:'domcontentloaded',timeout:90000})
  await p.waitForFunction(()=>window.wushan?.metrics().frame>4&&!document.querySelector('#boot'),undefined,{timeout:90000})
  await wake()
  const vertical=await shot('portrait')
  assert.equal(vertical.rotated,false)
  assert(vertical.logical[0]<vertical.logical[1])
  await press('orientation')
  const start=await shot('wide')
  assert(start.rotated&&start.logical[0]>start.logical[1]&&start.buffer[0]>start.buffer[1])
  const aim=await p.locator('#quick [data-action=camera]').isVisible()
  assert(aim,'camera toggle is present')
  await wake()
  const r=await p.locator('#stick').boundingBox()
  await gesture(r.x+r.width*.5,r.y+r.height*.5,38,0,655)
  const end=await shot('walk')
  const dx=end.p[0]-start.p[0],dz=end.p[2]-start.p[2]
  assert(Math.hypot(dx,dz)>.6)
  assert(-Math.sin(start.yaw)*dx-Math.cos(start.yaw)*dz>.5,'forward is along perceived up')
  await gesture(183,416,0,71,55)
  const view=await shot('look')
  assert(Math.abs(view.yaw-end.yaw)>.12&&Math.abs(view.pitch-end.pitch)<.05)
  await press('phone')
  await p.waitForFunction(()=>wushan.overlay()!=null)
  await p.waitForTimeout(630)
  await shot('phone')
  await press('settings','#modal')
  await shot('settings')
  await press('orientation','#modal')
  assert.equal((await shot('back')).rotated,false)
  await press('orientation','#modal')
  assert.equal((await shot('wide-again')).rotated,true)
  await p.keyboard.press('p')
  await p.locator('#modal').waitFor({state:'hidden'})
  await p.locator('#radar').tap()
  await p.waitForFunction(()=>wushan.overlay()==='map')
  await shot('map')
  await press('paper:in','#world-map')
  await gesture(193,425,4,80,35)
  await shot('map-pan')
  await press('dismiss','#world-map')
  await press('camera')
  await shot('first')
  await p.setViewportSize({width:844,height:390})
  const actual=await shot('physical')
  assert(!actual.rotated&&actual.logical[0]>actual.logical[1])
  await p.setViewportSize({width:390,height:844})
  const again=await shot('again')
  assert(!again.rotated&&again.logical[0]<again.logical[1])
  assert(again.t>vertical.t)
  assert.deepEqual(errors,[])
}finally{await browser.close()}

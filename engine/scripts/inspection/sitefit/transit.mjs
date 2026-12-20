// SPDX-License-Identifier: MIT
// Deterministic captures exercise the actual map, ordinary travel command,
// streamed 3D scene and WebGL output. No debug position or camera warp.
import {launch} from '../../chrome.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const [html,out,dest='district.qilin37.entry',needle='四柱半圆门廊',home='campus.xy.fan',hour='15',fps='15']=process.argv.slice(2)
const mobile=!!process.env.TOUCH,skip=!!process.env.SKIP,reduced=!!process.env.REDUCE
const rate=Number(fps)
mkdirSync(out,{recursive:true})
const browser=await launch(),report={home,dest,rate,hour,mobile,skip,reduced,frames:[],errors:[]}
try{
  const page=await browser.newPage({offline:!html.startsWith('http:'),locale:'zh-CN',serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,
    reducedMotion:reduced?'reduce':'no-preference',
    viewport:mobile?{width:844,height:390}:process.env.FILM==='2'?{width:1920,height:1080}:process.env.FILM?{width:1536,height:864}:{width:1024,height:576}})
  page.setDefaultTimeout(135000)
  page.on('pageerror',e=>{console.error(e.message.slice(0,300));report.errors.push(String(e))})
  page.on('console',m=>{
    if(/GL_INVALID|lost context|THREE.WebGLProgram|framebuffer|Shader Error/i.test(m.text())){
      report.errors.push(m.text().slice(0,1600))
      console.log(m.text().slice(-550))
    }
  })
  const u=html.startsWith('http:')?new URL(html):pathToFileURL(resolve(html))
  u.hash=home;u.search='?capture&manualPhone&flight=1'
  await page.goto(u.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-7,-7)
  const sample=async(n,take=true,fraction=1)=>{
    const data=await page.evaluate(([n,take,fraction])=>{
      const started=performance.now(),w=window.wushan
      const {tick,camera,fixed,metrics:{transit,journey},image,paused}=w.renderSteps(n,take,undefined,fraction)
      return {tick,camera,fixed,transit,journey,paused,image,duration:performance.now()-started}
    },[n,take,fraction])
    const {image,...row}=data
    if(take)writeFileSync(join(out,String(report.frames.length).padStart(4,'0')+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
    report.frames.push(row)
    return row
  }
  await page.evaluate(async(hour)=>{
    const w=window.wushan
    document.activeElement?.blur()
    w.command({type:'cycle',pace:'paused'})
    w.command({type:'time',hour})
    w.command({type:'weather',mode:'clear',seconds:0})
    w.renderSteps(3);await w.warm();w.renderSteps(25);await w.warm()
  },Number(hour))
  const first=await sample(2)
  await page.keyboard.press('m')
  await page.evaluate(({dest,needle})=>{
    const root=document.querySelector('#world-map')
    if(root.hidden)throw Error('Map not open')
    if(root.querySelector('#map-drawer').hidden)root.querySelector('[data-action="directory"]').click()
    const input=root.querySelector('#place-search')
    input.value=needle;input.dispatchEvent(new Event('input',{bubbles:true}))
    const act=key=>{
      const row=root.querySelector('[data-action="'+key+'"]')
      if(!row)throw Error(key+' missing '+root.innerText.slice(-235))
      row.click()
    }
    act('select:'+dest)
  },{dest,needle})
  await page.mouse.move(-8,-8)
  if(!process.env.COLD)await page.waitForFunction(()=>['ready','failed','cold'].includes(window.wushan.renderSteps(0).metrics.transit?.plate))
  await page.evaluate(dest=>{
    const btn=document.querySelector('#world-map [data-action="travel:'+dest+'"]')
    if(!btn)throw Error(document.querySelector('#world-map').innerText.slice(-280))
    btn.click();document.activeElement?.blur()
  },dest)
  let phase,last=first,i=0
  for(i=1;i<=rate*9;i++){
    const ticks=90*i/rate
    last=await sample(Math.ceil(ticks)-Math.ceil(90*(i-1)/rate),true,1+ticks-Math.ceil(ticks))
    if(phase!==last.transit.phase){phase=last.transit.phase;console.log(i,phase,last.fixed.map(x=>Math.round(x)),last.transit.plate)}
    if(skip&&i===2){
      if(mobile)await page.touchscreen.tap(403,200)
      else await page.keyboard.press('Escape')
    }
    if(!last.transit.active&&!last.journey.pending)break
  }
  await page.evaluate(async()=>{await window.wushan.warm()})
  last=await sample(4)
  report.travel=await page.evaluate(()=>window.wushan.events(0).events.filter(e=>e.type==='actor.travelled'))
  console.log('End',JSON.stringify([last.tick,last.transit,last.journey,report.travel.length]))
  assert.equal(last.paused,false)
  assert.equal(last.transit.active,false)
  assert.equal(last.transit.completed,reduced?0:1)
  assert.equal(last.transit.skipped,skip?1:0)
  assert.equal(last.transit.plate,reduced?'cold':'ready')
  assert.ok(Math.hypot(...first.fixed.map((x,j)=>x-last.fixed[j]))>6)
  assert.equal(report.travel.filter(e=>e.tick>first.tick).length,1)
  assert.ok(!report.errors.length)
  if(!skip&&!reduced){
    for(const phase of ['lift','cross','land'])assert.ok(report.frames.some(k=>k.transit.phase===phase))
    const points=report.frames.filter(k=>k.transit.active)
    assert.ok(points.every(k=>k.tick>=first.tick&&k.tick<=first.tick+1))
    assert.ok(points.every(k=>!k.journey.pending||k.transit.alpha===1))
    assert.ok(points.some(k=>k.transit.tiles>=1&&k.transit.detail>.95))
    assert.ok(points.every(k=>k.transit.tiles<=2&&k.transit.failedTiles===0))
  }
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n')
  await browser.close()
}

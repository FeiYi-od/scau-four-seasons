// SPDX-License-Identifier: MIT
// Render a list of local shots using the real offline player and its normal streaming/picking system.
import {launch,cleanShot,settleCapture} from '../../chrome.mjs'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const [html,out,shots,...names]=process.argv.slice(2)
const set=JSON.parse(readFileSync(shots,'utf8')).filter(q=>!names.length||names.includes(q[0]))
const mobile=Boolean(process.env.TOUCH),label=mobile?'mobile':'desktop'
mkdirSync(out,{recursive:true})
const browser=await launch()
try{
  const page=await browser.newPage({offline:true,locale:'zh-CN',serviceWorkers:'block',isMobile:mobile,hasTouch:mobile,
    viewport:mobile?{width:844,height:390}:{width:1584,height:932}})
  const samples=[],errors=[]
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>{console.error(String(e));errors.push(String(e))})
  const url=pathToFileURL(resolve(html))
  url.searchParams.set('capture','')
  if(set[0][1])url.hash=set[0][1]
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  let last=set[0][1]
  for(const [name,id,eye,target,fov=58,hour=12.5]of set){
    const s=await page.evaluate(async ({id,travel,eye,target,fov,hour})=>{
      const w=window.wushan
      w.frameFrom(null)
      if(travel)w.command({type:'travel',id})
      w.command({type:'cycle',pace:'paused'})
      w.command({type:'time',hour})
      w.renderSteps(55)
      await w.warm()
      w.renderSteps(5)
      const a=w.data().state.actor
      if(eye)w.frameFrom({eye,target,fov})
      return {id,p:a.p,grounded:a.grounded}
    },{id,travel:!!id&&last!==id,eye,target,fov,hour})
    last=id
    await settleCapture(page)
    const sample=await page.evaluate(async ()=>{
      const w=window.wushan
      w.renderSteps(6)
      await w.warm()
      const image=w.renderSteps(3,true).image
      const {draws,triangles}=w.metrics()
      const hits=[[.5,.5],[.28,.54],[.75,.69],[.52,.26]].map(([u,v])=>w.pick(u,v).hits[0]?.glb?.sourceId??null)
      return {image,draws,triangles,hits,rejected:w.events(0).events.filter(e=>e.type==='command.rejected')}
    })
    const {image,...data}=sample
    writeFileSync(join(out,label+'-'+name+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
    if(!eye)await cleanShot(page,join(out,label+'-'+name+'.png'))
    console.log(name,s.p.map(t=>+t.toFixed(2)).join(' '),s.grounded,data.draws,data.triangles,data.rejected.map(e=>e.reason))
    samples.push({name,...s,...data})
  }
  writeFileSync(join(out,label+'.json'),JSON.stringify({errors,samples},null,2))
  assert(!errors.length&&samples.length&&samples.every(s=>s.grounded&&!s.rejected.length))
}finally{await browser.close()}

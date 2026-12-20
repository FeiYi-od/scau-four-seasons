// SPDX-License-Identifier: MIT
import {launch,cleanShot} from '../../chrome.mjs'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {pathToFileURL} from 'node:url'
const [file,out]=process.argv.slice(2)
const url=pathToFileURL(resolve(file)).href+'?capture'
const hash=body=>createHash('sha256').update(body).digest('hex')
const errors=[],report={sha256:hash(readFileSync(file)),samples:[],errors}
mkdirSync(out)
const browser=await launch()
const save=()=>writeFileSync(join(out,'checked.json'),JSON.stringify(report,null,2))
const median=arr=>arr.slice().sort((a,b)=>a-b)[Math.floor(arr.length/2)]
async function run(width,height,mobile){
  const device=mobile?'touch':'desktop'
  const page=await browser.newPage({viewport:{width,height},offline:true,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1})
  page.setDefaultTimeout(35000)
  page.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text())){
    const s=m.text().slice(0,1800);if(errors.length<3)console.error(s);errors.push(s)
  }})
  page.on('request',r=>{if(/^https?:/i.test(r.url()))errors.push('network request')})
  await page.goto(url)
  await page.waitForFunction(()=>window.wushan?.renderSteps&&window.chairStudy)
  await page.mouse.move(-9,-9)
  await page.evaluate(()=>document.activeElement?.blur())
  const box=await page.locator('#review-controls').boundingBox()
  assert.ok(box&&box.x>=0&&box.x+box.width<=width)
  for(const [scene,id] of [['tea','campus.xy.terrace'],['dinner','campus.xy.dining'],['court','arena.point.court'],['back','campus.xy.terrace']]){
    const initial=await page.evaluate(async({id,scene})=>{
      const w=window.wushan
      const tick=(cmd,n)=>{w.command(cmd);return w.renderSteps(n)}
      tick({type:'cycle',pace:'paused'},1)
      if(scene!=='tea')tick({type:'travel',id},25)
      tick({type:'time',hour:scene==='dinner'?14.1:16.05},10)
      tick({type:'weather',mode:'clear',seconds:.5},90)
      for(let j=0;j<3;j++){await w.warm();w.renderSteps(8)}
      for(let j=0;j<32;j++)w.renderSteps(10)
      const s=w.renderSteps(0)
      return {p:s.fixed,tick:s.tick,camera:s.camera}
    },{scene,id})
    const ids=new Map()
    for(const key of ['delivered','mid','auto','delivered']){
      const button=page.locator('#review-controls button[value="'+key+'"]')
      if(mobile)await button.tap()
      else if(scene==='tea')await page.keyboard.press('j')
      else await button.click()
      await page.mouse.move(-8,-8)
      await page.evaluate(()=>document.activeElement?.blur())
      await page.waitForFunction(key=>window.chairStudy.inspect().selected===key,key)
      const r=await page.evaluate(()=>{
        const w=window.wushan
        for(let j=0;j<4;j++)w.renderSteps(0)
        const times=Array.from({length:9},()=>w.profile().total)
        const s=w.renderSteps(0,true)
        return {p:s.fixed,tick:s.tick,camera:s.camera,image:s.image,times,metrics:{draws:s.metrics.draws,triangles:s.metrics.triangles},
          ...window.chairStudy.inspect()}
      })
      assert.equal(r.mode,key)
      assert.deepEqual(r.p,initial.p)
      assert.equal(r.tick,initial.tick)
      assert.deepEqual(r.camera,initial.camera)
      assert.ok(r.calls<=6)
      if(scene==='court')assert.equal(r.mid+r.near,0)
      else if(key==='delivered')assert.equal(r.mid+r.near+r.omitted,0)
      else{
        assert.ok(r.omitted>0&&r.mid+r.near>0)
        if(key==='auto')assert.ok(r.near>0)
        else assert.equal(r.near,0)
      }
      const bytes=Buffer.from(r.image.split(',')[1],'base64')
      r.sha=hash(bytes);delete r.image
      const name=device+'-'+scene+'-'+key
      if(ids.has(key)){
        assert.equal(ids.get(key),r.sha,'Restored frame differs')
      }else{
        ids.set(key,r.sha)
        if(scene!=='court'&&scene!=='back')writeFileSync(join(out,name+'.jpg'),bytes)
      }
      if(scene==='tea'&&key==='auto')await cleanShot(page,join(out,device+'-controls.png'))
      report.samples.push({device,scene,...r})
      console.log(name,r.active,r.mid,r.near,r.omitted,r.faces,r.calls,median(r.times).toFixed(2))
      assert.deepEqual(errors,[])
      save()
    }
    if(scene!=='court')assert.equal(new Set(ids.values()).size,3)
  }
  await page.close()
}
try{
  await run(1344,790,false)
  await run(390,844,true)
  report.ok=true
}finally{save();await browser.close()}

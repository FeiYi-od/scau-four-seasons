// SPDX-License-Identifier: MIT
// Offline cameras are for occlusion checks only. See walk.ts for control evidence.
import {launch} from '../../../chrome.mjs'
import {join,resolve} from 'node:path'
import {mkdirSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const home=resolve(process.argv[2]),dir=join(home,'checks','roof')
mkdirSync(dir,{recursive:true})
const c=Math.cos(.005945),s=Math.sin(.005945)
const xyz=([x,y,h])=>{
  const east=176.95*29/36+x
  return [627.538+c*east-s*y,2.024+h,547.061-s*east-c*y]
}
const checks=[
  ['front',[-2.64,-.95,25.25],[-1.45,5,24.55],52],
  ['flight',[-2.552,4.54,21.13],[-2.42,9.4,22.3],67],
  ['turn',[-.532,10.48,23.04],[-.59,4.76,24.29],64],
  ['door',[-.57,6.48,24.69],[-.78,3.9,24.28],68],
  ['return',[-.58,4.09,25.04],[-1.48,8.16,22.89],65]
]
const browser=await launch()
try{
  const p=await browser.newPage({offline:true,viewport:{width:1100,height:660},locale:'zh-CN'})
  p.setDefaultTimeout(90000)
  const errors=[],observations=[]
  p.on('pageerror',error=>errors.push(error.message))
  const u=pathToFileURL(join(home,'dist/worlds/campus/五山引擎.html'))
  u.searchParams.set('capture','')
  u.hash='east.roof'
  await p.goto(u.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps)
  await p.mouse.move(-8,-8)
  await p.evaluate(async()=>{
    document.activeElement?.blur()
    const w=window.wushan
    w.command({type:'time',hour:13})
    w.command({type:'cycle',pace:'paused'})
    w.renderSteps(45)
    await w.warm()
    w.renderSteps(10)
  })
  for(const [name,eye,target,fov] of checks){
    const data=await p.evaluate(async frame=>{
      const w=window.wushan
      w.frameFrom(frame)
      w.renderSteps(12)
      await w.warm()
      const shot=w.renderSteps(5,true)
      const picks=[[.5,.5],[.68,.55],[.37,.68],[.6,.33]].map(([u,v])=>w.pick(u,v))
      const hits=picks.map(p=>p.hits[0]).filter(h=>h?.glb?.asset==='eastlab')
        .map(({point,glb})=>({point,glb}))
      return {image:shot.image,live:shot.camera,at:shot.fixed,errors:shot.metrics.campus?.errors,
        version:picks[0].version,hits}
    },{eye:xyz(eye),target:xyz(target),fov})
    const path=join(dir,name+'.jpg')
    writeFileSync(path,Buffer.from(data.image.split(',')[1],'base64'))
    assert.ok(!data.errors?.length)
    assert.ok(Math.abs(data.at[1]-25.456)<.04)
    observations.push({name,version:data.version,hits:data.hits})
    console.log(name,data.at,data.hits.length)
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(dir,'picks.json'),JSON.stringify(observations))
}finally{await browser.close()}

// SPDX-License-Identifier: MIT
// Offline cameras are for occlusion checks only. See walk.ts for control evidence.
import {launch} from '../../../chrome.mjs'
import {join,resolve} from 'node:path'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

const home=resolve(process.argv[2]),dir=join(home,'checks','dorm9')
mkdirSync(dir,{recursive:true})
const authored=JSON.parse(readFileSync(join(home,'dorm9-path.json'),'utf8')).cameras
const names=['front','west','door','room','desk','balcony','bag']
const checks=authored.map(({eye,target,lens},i)=>[names[i],eye,target,2*Math.atan(15/lens)*180/Math.PI])
checks.push(['wide',[944,31,493],[921,3,456],52])
const browser=await launch()
try{
  const p=await browser.newPage({offline:true,viewport:{width:1100,height:660},locale:'zh-CN'})
  p.setDefaultTimeout(90000)
  const errors=[],observations=[]
  p.on('pageerror',error=>errors.push(error.message))
  const u=pathToFileURL(join(home,'dist/worlds/campus/五山引擎.html'))
  u.searchParams.set('capture','')
  u.hash='dorm9.room'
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
      const hits=picks.map(p=>p.hits[0]).filter(h=>h?.glb?.asset==='dorm9')
        .map(({point,glb})=>({point,glb}))
      return {image:shot.image,live:shot.camera,at:shot.fixed,errors:shot.metrics.campus?.errors,
        version:picks[0].version,hits}
    },{eye,target,fov})
    assert.ok(data.hits.length,'Camera does not resolve original dorm mesh '+name)
    const path=join(dir,name+'.jpg')
    writeFileSync(path,Buffer.from(data.image.split(',')[1],'base64'))
    assert.ok(!data.errors?.length)
    assert.ok(Math.abs(data.at[1]+1.7527)<.04)
    observations.push({name,version:data.version,hits:data.hits})
    console.log(name,data.at,data.hits.length)
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(dir,'picks.json'),JSON.stringify(observations))
}finally{await browser.close()}

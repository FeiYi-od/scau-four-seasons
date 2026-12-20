// SPDX-License-Identifier: MIT
// Repeatable view and input checks. A frameFrom pose affects capture only.
// A normal gameplay case never replaces the follow camera.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch} from '../chrome.mjs'

const browser=await launch()
const mobile=process.env.MOBILE==='1'
const out=process.env.QA_OUT||'local/witness'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const shots=JSON.parse(readFileSync(process.argv[2]||'scripts/inspection/samples.json','utf8'))
const viewport=mobile?{width:390,height:844}:{width:1600,height:960}
const result=[],errors=[]
try{
  const p=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  p.setDefaultTimeout(90000)
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',e=>{if(e.type()==='error'||/GL_INVALID|WebGL.*(?:error|lost)/i.test(e.text()))errors.push(e.text().slice(0,1000))})
  await p.goto(url.href);await p.waitForFunction(()=>window.wushan?.renderSteps)
  await p.mouse.move(-8,-8)
  await p.evaluate(()=>document.activeElement?.blur())
  mkdirSync(out,{recursive:true})
  if(!process.env.LEGACY)assert.equal(await p.evaluate(()=>{
    try{wushan.frameFrom({eye:[0,0,0],target:[0,0,0]})}catch(e){return e.message}
  }),'invalid-camera')
  const seen=new Set()
  for(const shot of shots){
    const {name,place,pose,frames=[0],yaw=0,pitch=-.085,hour=15.7,weather='clear'}=shot
    assert(/^[\w.-]+$/.test(name)&&!seen.has(name))
    seen.add(name)
    if(process.argv.length>3&&!process.argv.slice(3).includes(name))continue
    const dst=join(out,name)
    mkdirSync(dst,{recursive:true})
    const first=await p.evaluate(async({place,yaw,pitch,hour,weather,pose})=>{
      const w=window.wushan
      w.frameFrom?.(null)
      const c=(q,n=4)=>{w.command(q);w.renderSteps(n)}
      c({type:'cycle',pace:'paused'})
      c({type:'weather',mode:weather,seconds:.1})
      c({type:'time',hour});c({type:'travel',id:place},65)
      c({type:'look',yaw:yaw*Math.PI/180,pitch},65)
      await w.warm()
      for(let k=0;k<10;k++)w.renderSteps(10)
      const before=w.data(),events=w.events(0).events.length
      if(pose){
        w.frameFrom(pose)
        for(let k=0;k<3;k++){w.renderSteps(0);await w.warm()}
      }
      const image=w.renderSteps(0)
      return {still:JSON.stringify(w.data())===JSON.stringify(before)&&events===w.events(0).events.length,
        tick:image.tick,root:before.state.actor.p,cam:image.camera,version:before.version}
    },{place,yaw,pitch,hour,weather,pose})
    assert(first.still,'review must be read-only')
    if(pose)assert.deepEqual(first.cam.eye,pose.eye)
    let at=0
    const data=[]
    if(shot.walk){await p.keyboard.down('Shift');await p.keyboard.down('w')}
    for(const step of frames){
      assert(Number.isInteger(step)&&step>=at)
      const row=await p.evaluate(([ticks,uv])=>{
        const w=window.wushan,v=w.renderSteps(ticks,true)
        return {img:v.image,cam:v.camera,p:v.fixed||w.data().state.actor.p,tick:v.tick,
          hits:uv?w.pick(...uv).hits:undefined}
      },[step-at,shot.uv])
      const path=String(step).padStart(4,'0')+'.jpg'
      writeFileSync(join(dst,path),Buffer.from(row.img.split(',')[1],'base64'))
      delete row.img
      data.push({step,path,...row});at=step
    }
    if(shot.walk){await p.keyboard.up('w');await p.keyboard.up('Shift')}
    const record={shot,viewport,first,data}
    result.push(record)
    writeFileSync(join(dst,'evidence.json'),JSON.stringify(record,null,2))
    console.log(name,data.at(-1).p.map(x=>+x.toFixed(3)),data.at(-1).hits?.[0]?.point.map(x=>+x.toFixed(3)))
  }
  assert(result.length)
  writeFileSync(join(out,'report.json'),JSON.stringify({result,errors},null,2))
  assert.deepEqual(errors,[])
}finally{await browser.close()}

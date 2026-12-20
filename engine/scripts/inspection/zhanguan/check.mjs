// SPDX-License-Identifier: MIT
// After node scripts/serve.mjs. Set MOBILE=1 for landscape touch controls.
import assert from 'node:assert/strict'
import {launch,cleanShot,settleCapture} from '../../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert(['127.0.0.1','localhost','[::1]'].includes(url.hostname)&&url.protocol==='http:','Use the local test server')
url.searchParams.set('capture','')
url.searchParams.set('manualPhone','')
url.hash='district.qilin37.studio'
const mobile=!!process.env.MOBILE
const dir=process.env.QA_OUT||'local/zhanguan'+(mobile?'-mobile':'')
mkdirSync(dir,{recursive:true})
const b=await launch()
try{
  const page=await b.newPage({viewport:mobile?{width:852,height:393}:{width:1500,height:900},isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  const errors=[],samples=[]
  page.on('pageerror',e=>{errors.push(e.stack);console.error('page error',e.stack?.slice(0,300))})
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|framebuffer|feedback loop|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text())){errors.push(m.text());console.error('GL',m.text().slice(0,400))}})
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:75000})
  await page.mouse.move(-9,-9)
  await page.evaluate(()=>document.activeElement?.blur())
  const step=(ticks,cmd)=>page.evaluate(({ticks,cmd})=>{
   const w=window.wushan
   if(cmd)w.command(cmd)
   for(let t=0;t<ticks;t+=12)w.renderSteps(Math.min(ticks-t,12))
   return w.data().state.actor.p
  },{ticks,cmd})
  const shot=async(name,yaw,pitch=.02)=>{
   if(yaw!==undefined)await step(36,{type:'look',yaw,pitch})
   await settleCapture(page)
   const s=await page.evaluate(async()=>{
     document.activeElement?.blur()
     const w=window.wushan; await w.warm();w.renderSteps(3)
     const {tick,camera,image}=w.renderSteps(0,true),{p,yaw,pitch,grounded}=w.data().state.actor
     const {draws,triangles}=w.metrics()
     const hit=w.pick(.5,.5).hits[0]
     return {tick,camera,p,yaw,pitch,grounded,draws,triangles,image,hit}
   })
   const {image,...data}=s
   writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
   samples.push({name,...data});console.log(name,data.p,data.grounded,data.draws,data.triangles,data.hit?.glb?.sourceId)
   if(name==='front'||name==='show')await cleanShot(page,dir+'/'+name+'-ui.png')
  }
  await step(45)
  await step(15,{type:'time',hour:15.7})
  await shot('front')
  await page.keyboard.press('c')
  await shot('door',0,.15)
  const walk=async(x,z)=>{
   const dest=[844.83+x,-263.85-z]
   for(let i=0;i<55;i++){
    const p=await step(0),dx=dest[0]-p[0],dz=dest[1]-p[2],d=Math.hypot(dx,dz)
    if(d<.10)break
    assert(i<54,'Blocked en route to '+dest+' at '+p)
    await step(1,{type:'look',yaw:Math.atan2(-dx,-dz),pitch:-.055})
    await step(d<.6?4:9,{type:'move',forward:Math.max(.12,Math.min(1,d*1.6)),right:0})
   }
   await step(19,{type:'move',forward:0,right:0})
  }
  await walk(1.2,1.34)
  await shot('foyer',0,-.05)
  await shot('cups',-1.49,-.20)
  await walk(1.15,3.72)
  await shot('show',-1.18,-.09)
  await shot('display',-.66,-.01)
  await shot('repair',1.68,-.12)
  await walk(-.20,4.04)
  await shot('table',.84,-.39)
  await walk(.92,4.05)
  await walk(.91,5.68)
  await shot('island',-1.52,-.19)
  await shot('hall',-.84,-.08)
  await shot('bench',0,-.15)
  await page.keyboard.press('c')
  await shot('return',Math.PI,-.20)
  await walk(1.2,2.83)
  await walk(1.2,-3.33)
  await shot('outside',0,.055)
  await step(35,{type:'travel',id:'district.qilin37.gallery'})
  await shot('inside')
  await step(35,{type:'travel',id:'district.qilin37.studio'})
  await page.keyboard.press('c')
  await walk(-5.05,-4.34)
  await shot('approach',-.97,.23)
  await walk(6.77,-3.75)
  await shot('east',1.04,.25)
  await step(35,{type:'travel',id:'district.qilin37.gallery'})
  await step(15,{type:'time',hour:20.30})
  await shot('evening',-.67,-.08)

  const events=await page.evaluate(()=>window.wushan.events(0).events.filter(e=>['actor.travelled','actor.recovered','command.rejected'].includes(e.type)))
  console.log(events.map(e=>e.type))
  writeFileSync(dir+'/samples.json',JSON.stringify({errors,samples,events},null,2))
  assert.deepEqual(errors,[])
  assert(events.length>=3&&events.every(e=>e.type==='actor.travelled'))
  for(const s of samples){
    assert(s.grounded,s.name+' off ground')
    assert(s.hit?.glb?.node?.startsWith('qilin37.studio.'),s.name+' obstructed by '+s.hit?.glb?.node)
  }
}finally{await b.close()}

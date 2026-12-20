// SPDX-License-Identifier: MIT
// Optional live-camera verification against a local build. Only the first
// jump uses fast travel. Keep the same player and camera through both floors.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot,settleCapture,wakeControls} from '../../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
assert(['localhost','127.0.0.1','[::1]'].includes(url.hostname)&&url.protocol==='http:')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1'
const dir=process.env.QA_OUT||'local/tianhe-'+(mobile?'mobile':'desktop')
mkdirSync(dir,{recursive:true})
const browser=await launch(),samples=[],errors=[]
try{
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1440,height:900},
    locale:'zh-CN',isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1})
  page.setDefaultTimeout(15000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|context lost/i.test(m.text()))errors.push(m.text())
  })
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:75000})
  await page.mouse.move(-9,-9)
  await settleCapture(page)
  const boot=await page.evaluate(()=>window.wushan.metrics().campus.stream.sites.ready)
  assert(!boot.includes('tianhe'))
  const step=(n,cmd)=>page.evaluate(({n,cmd})=>{
    const w=window.wushan
    if(cmd)w.command(cmd)
    for(let i=0;i<n;i+=12)w.renderSteps(Math.min(12,n-i))
    return w.data().state.actor.p
  },{n,cmd})
  const shot=async(name,yaw,pitch=.01)=>{
    if(yaw!==undefined)await step(40,{type:'look',yaw,pitch})
    await settleCapture(page)
    const shot=await page.evaluate(async()=>{
      const w=window.wushan
      document.activeElement?.blur()
      await w.warm()
      const {tick,camera,image}=w.renderSteps(4,true)
      const {p,grounded,seated}=w.data().state.actor
      const {draws,triangles,campus}=w.metrics()
      return {tick,image,camera,p,grounded,slot:seated?.slot,draws,triangles,sites:campus.stream.sites,
        source:w.pick(.5,.5).hits[0]?.glb?.sourceId}
    })
    const {image,...data}=shot
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    if(['arrival','desk','seated','gallery'].includes(name))await cleanShot(page,dir+'/'+name+'-ui.png')
    samples.push({name,...data})
    console.log(name,data.p,data.slot??'',data.source)
    assert(data.sites.ready.includes('tianhe')&&!data.sites.failed)
    assert(data.grounded||data.slot,name)
    return data
  }
  const press=async action=>{
    if(!mobile)return page.keyboard.press(action==='camera'?'c':'e')
    await wakeControls(page,true)
    await page.locator(action==='camera'?'#quick [data-action=camera]':'button.primary[data-action=use]:visible').first().tap()
  }
  const walk=async(u,v)=>{
    const x=-522.919281+.999487*u+.032022*v,z=-580.169285+.032022*u-.999487*v
    for(let i=0;;i++){
      const p=await step(0),dx=x-p[0],dz=z-p[2],d=Math.hypot(dx,dz)
      if(d<.11)break
      assert(i<65,'Blocked at '+p+' approaching '+[u,v])
      await step(1,{type:'look',yaw:Math.atan2(-dx,-dz),pitch:-.08})
      await step(d<.6?3:8,{type:'move',forward:Math.max(.17,Math.min(1,d*1.85)),right:0})
    }
    await step(16,{type:'move',forward:0,right:0})
  }
  const north=-.032028
  await step(2,{type:'time',hour:10.5})
  await step(2,{type:'cycle',pace:'paused'})
  await step(4,{type:'travel',id:'district.tianhe.arrival'})
  await settleCapture(page)
  await step(100)
  await shot('arrival')
  await press('camera')
  await walk(0,-44.9)
  await shot('gate',north,.085)
  await walk(0,-35.5)
  await shot('porch',north,.18)
  await walk(0,-26.3)
  await shot('door',north)
  await walk(0,-14.6)
  await shot('desk',north,.035)
  await walk(-10,-7)
  await walk(-9.18,-2.214)
  await shot('terminal',north+.265,-.53)
  await press('camera')
  await step(35)
  await press('use')
  await step(325)
  const seat=await shot('seated')
  assert.equal(seat.slot,'district.tianhe.chair.2.place')
  await press('use')
  await step(310)
  await press('camera')
  await walk(-9.25,-3.15)
  await walk(-10,-7)
  await walk(0,-10)
  await walk(0,-19.24)
  await walk(10.5,-19.24)
  await shot('stair',north,.31)
  await walk(10.5,-7.4)
  await walk(5,-7.4)
  await walk(-4.9,-5.8)
  await shot('gallery',north-.608,.1)
  await walk(5,-7.4)
  await walk(10.5,-7.4)
  await shot('down',north+Math.PI,-.45)
  await walk(10.5,-19.24)
  await walk(0,-19.24)
  await walk(0,-23.32)
  await walk(6.88,-23.32)
  await shot('ramp',north+Math.PI,-.13)
  await walk(6.88,-31)
  await walk(0,-31)
  await walk(0,-43.8)
  await walk(0,-52.9)
  await press('camera')
  await shot('return',north,.25)
  const events=await page.evaluate(()=>window.wushan.events(0).events.filter(e=>
    ['actor.travelled','actor.recovered','transfer.blocked','command.rejected','seat.occupied','seat.vacated'].includes(e.type)))
  writeFileSync(dir+'/witness.json',JSON.stringify({boot,samples,events,errors},null,2))
  assert.deepEqual(errors,[])
  assert.deepEqual(events.map(e=>e.type),['actor.travelled','seat.occupied','seat.vacated'])
}finally{await browser.close()}

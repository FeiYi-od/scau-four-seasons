// SPDX-License-Identifier: MIT
// Exercise both original exported meshes, including their real LOD, lighting,
// steering and cockpit. No game object or simulation state is edited here.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch,cleanShot} from '../chrome.mjs'
const out=process.env.QA_OUT||'local/vehicle-review'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch(),errors=[]
mkdirSync(out,{recursive:true})
async function review(name,mobile){
  const id='fleet.'+name,prefix=out+'/'+(mobile?'mobile-':'desktop-')+name
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1500,height:1010},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,900))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  async function advance(n,cmd,orbit=null){
    return page.evaluate(([n,cmd,orbit,id])=>{
      const w=window.wushan
      if(cmd)w.command(cmd)
      for(let i=0;i<n;i+=8)w.renderSteps(Math.min(8,n-i),false,orbit)
      const {actor:a,vehicles,hour,tick}=w.data().state
      return {tick,hour,riding:a.riding,brake:a.motion.brake,...vehicles[id]}
    },[n,cmd,orbit,id])
  }
  const samples={}
  async function record(label,orbit=null,withHud=false){
    await advance(1,null,orbit)
    await page.evaluate(()=>window.wushan.warm())
    const state=await advance(1,null,orbit)
    const data=await page.evaluate(orbit=>{
      const w=window.wushan
      const {camera,image}=w.renderSteps(0,true,orbit)
      const {rows,metrics}=w.profile()
      return {camera,image,metrics,draws:rows.filter(r=>/^(Steering|FrontWheel|RearWheel|Frame|StandFeet|VehicleDisplay)$/.test(r.node))}
    },orbit)
    const {image,...frame}=data
    writeFileSync(prefix+'-'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    if(withHud){
      await page.waitForFunction(()=>!document.querySelector('#messages.show'))
      await cleanShot(page,prefix+'-'+label+'-hud.jpg')
    }
    samples[label]={state,...frame}
    assert(data.draws.filter(q=>q.node==='VehicleDisplay').length<=1)
    return state
  }
  await advance(25)
  await advance(22,{type:'travel',id:'arena.point.north'})
  await advance(3,{type:'summon',id})
  const rider=await advance(300,{type:'ride',id})
  assert.equal(rider.riding,id)
  if(!mobile){
    await record('profile',{angle:1.46,height:-.32,radius:2.7})
    await record('front',{angle:-2.31,height:-.2,radius:2.56})
    await record('third')
  }
  await page.keyboard.press('c')
  await advance(40)
  const idle=await record('idle')
  assert(Math.abs(idle.speed)<.001)
  await page.keyboard.down('w')
  await advance(72)
  const cruise=await record('drive',null,true)
  assert(cruise.speed>2)
  assert.equal(samples.drive.draws.filter(q=>q.node==='VehicleDisplay').length,1)
  await page.keyboard.up('w')
  await page.keyboard.down('Space')
  await advance(10,{type:'time',hour:20.25})
  const brake=await record('brake')
  assert.equal(brake.brake,true)
  assert(brake.speed<cruise.speed)
  assert.equal(brake.hour,20.25)
  if(!mobile){
    await record('tail',{angle:.68,height:-.23,radius:2.55})
    await record('head',{angle:-2.59,height:-.40,radius:2.67})
  }
  await advance(90)
  await page.keyboard.up('Space')
  await page.keyboard.down('s')
  await advance(40)
  const reverse=await record('reverse')
  assert(reverse.speed<-.5)
  await page.keyboard.up('s')
  writeFileSync(prefix+'.json',JSON.stringify(samples,null,2)+'\n')
  console.log(prefix,'km/h',[idle,cruise,brake,reverse].map(s=>Math.round(s.speed*3.6)),samples.drive.draws.map(r=>r.node))
  await page.close()
}
try{
  for(const device of process.argv.slice(2).length?process.argv.slice(2):['desktop','mobile']){
    for(const model of ['blue','yellow'])await review(model,device==='mobile')
  }
  assert.deepEqual(errors,[])
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}

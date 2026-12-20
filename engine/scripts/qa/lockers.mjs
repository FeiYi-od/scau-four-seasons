// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as T from 'three'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const root=process.env.QA_OUT||'local/lockers'
const baseline=process.argv.includes('--baseline')
const profiles=process.argv.slice(2).filter(x=>x!=='--baseline')
const browser=await launch(),errors=[]
const panel='arena.locker.w1.upper',pocket='arena.storage.w1.upper',ball='sport.ball'
async function review(name){
  const mobile=name==='mobile'
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1100,height:700},
    deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile})
  const dir=root+'/'+name
  mkdirSync(dir,{recursive:true})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{
    if(e.type()==='error'||/GL_INVALID|feedback loop|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(e.text()))
      errors.push(e.text().slice(0,600))
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.actor)
  async function step(n,cmd){
    return page.evaluate(([n,cmd,panel,ball])=>{
      const w=window.wushan
      if(cmd)w.command(cmd)
      for(let i=0;i<n;i+=12)w.renderSteps(Math.min(12,n-i))
      const data=w.data(),s=data.state
      return {p:s.actor.p,held:s.actor.held,gate:s.gates[panel],panel:w.actor().panel,
        ball:data.objects[ball].p,inside:s.inside,settled:s.settled}
    },[n,cmd,panel,ball])
  }
  async function shot(key){
    await page.mouse.move(-8,-8)
    await page.evaluate(()=>document.activeElement?.blur())
    await page.evaluate(()=>window.wushan.warm())
    const data=await page.evaluate(()=>{
      const w=window.wushan
      const {image,tick,camera,metrics}=w.renderSteps(0,true)
      const ms=Array.from({length:11},()=>w.profile().total).slice(1).sort((a,b)=>a-b)
      return {image,tick,camera,metrics,median:(ms[4]+ms[5])/2,trace:w.pick(.5,.5),actor:w.actor().panel,
        batches:w.profile().rows.filter(r=>r.node.startsWith('locker-'))}
    })
    const {image,...meta}=data
    const {eye,q,fov}=meta.camera,{width,height}=page.viewportSize()
    const view=new T.PerspectiveCamera(fov,width/height,.055,330)
    view.position.fromArray(eye);view.quaternion.fromArray(q);view.updateMatrixWorld()
    const obj=await page.evaluate(id=>window.wushan.data().objects[id],panel)
    const plaque=new T.Vector3(0,.134,-.026).applyQuaternion(new T.Quaternion().fromArray(obj?.q??[0,0,0,1]))
      .add(new T.Vector3().fromArray(obj?.p??[x,1.511,z])).project(view)
    if(Math.max(Math.abs(plaque.x),Math.abs(plaque.y))<=1)
      meta.tag=await page.evaluate(([u,v])=>window.wushan.pick(u,v),[(plaque.x+1)*.5,(1-plaque.y)*.5])
    writeFileSync(dir+'/'+key+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    writeFileSync(dir+'/'+key+'.json',JSON.stringify(meta,null,2)+'\n')
    console.log(name,key,meta.actor?.id,meta.tag?.hits[0]?.entity,meta.metrics.draws,meta.metrics.triangles,meta.median.toFixed(2)+'ms')
    return meta
  }
  const look=(yaw,pitch)=>step(65,{type:'look',yaw,pitch})
  async function walk(x,z,pitch){
    const {p,held}=await step(0)
    const d=Math.hypot(x-p[0],z-p[2]),speed=Math.min(1,Math.max(.105,d))
    await look(Math.atan2(p[0]-x,p[2]-z),pitch)
    await step(Math.round(90*d/(2.92*(held?.84:1)*speed)),{type:'move',forward:speed,right:0})
    return step(56,{type:'move',forward:0,right:0})
  }
  async function use(key,id){
    if(mobile){
      const control=page.locator('[data-action="'+id+'"]:visible').last()
      await control.tap()
    }else await page.keyboard.press(key)
  }
  const x=143.579,z=527.716
  await step(30,{type:'travel',id:'arena.point.court'})
  await step(55,{type:'action',id:'sport.practice'})
  await step(45,{type:'travel',id:'arena.point.lobby'})
  await page.keyboard.press('c')
  await walk(x-.19,z-1.14,-.08)
  await look(Math.PI+.13,-.16)
  const closed=await shot('closed')
  if(baseline){assert.deepEqual(errors,[]);await page.close();return}
  const leaves=closed.batches.filter(r=>r.node==='locker-leaves')
  assert(leaves.length&&leaves.every(r=>r.instances===18&&r.triangles<9000),'A bank should submit only its own 18 leaves')
  const hit=closed.tag.hits[0]
  assert.equal(hit?.entity,panel)
  assert.equal(hit.part,panel)
  assert.equal(hit.glb.component,'upper')
  assert.equal(hit.glb.ordinal,9)
  assert.equal(hit.blender.vertex,9)
  assert.equal(hit.blender.object,'阵列 / locker.001')
  await use('f','panel')
  await step(19)
  const swing=await shot('swing')
  const moving=swing.tag.hits[0]
  assert.equal(moving.entity,panel)
  assert.equal(moving.blender.vertex,hit.blender.vertex)
  assert.deepEqual(moving.glb.position,hit.glb.position)
  assert.equal((await step(55)).gate.fraction,1)
  await shot('open')
  const at=await walk(x-.19,z-.425,-.25)
  await look(Math.atan2(at.p[0]-x,at.p[2]-z),-.45)
  await shot('insert')
  const storage=await page.evaluate(()=>window.wushan.actor().storage)
  assert.deepEqual(storage,{id:pocket,name:'西1上柜内',inside:true})
  await use('g','drop')
  const stored=await step(320)
  assert(!stored.held&&stored.settled.includes(ball+'/'+pocket),JSON.stringify(stored))
  await look(Math.PI,-.23)
  await step(35,{type:'move',forward:-.6,right:0})
  const back=await step(40,{type:'move',forward:0,right:0})
  await look(Math.atan2(back.p[0]-x,back.p[2]-z),-.19)
  await shot('stored')
  await use('f','panel')
  assert.equal((await step(84)).gate.fraction,0)
  await shot('shut')
  assert.equal((await step(32,{type:'grab',id:ball})).held,null)
  await use('e','panel')
  assert.equal((await step(83)).gate.fraction,1)
  await use('e','use')
  const end=await step(74)
  assert.equal(end.held,ball)
  assert(!end.inside.includes(ball+'/'+pocket))
  await shot('retrieved')
  await page.keyboard.press('c')
  await step(62)
  await shot('third')
  assert.deepEqual(errors,[])
  const events=await page.evaluate(()=>window.wushan.events(0).events)
  writeFileSync(dir+'/events.json',JSON.stringify(events,null,2)+'\n')
  assert.equal(events.filter(e=>e.type==='command.rejected').length,1)
  assert.equal(events.filter(e=>e.type==='zone.settled'&&e.target===pocket&&e.subject===ball).length,1)
  await page.close()
}
try{
  for(const name of profiles.length?profiles:['desktop','mobile'])await review(name)
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}

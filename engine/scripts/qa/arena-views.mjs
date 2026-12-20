// SPDX-License-Identifier: MIT
// Observe the same first-person walk on two builds. No teleported camera,
// debug controls, scripted scene swaps or edits to gameplay state.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import * as T from 'three'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const out=process.env.QA_OUT||'local/arena-review'
const baseline=process.argv.includes('--baseline')
const profiles=process.argv.slice(2).filter(x=>x!=='--baseline')
if(!profiles.length)profiles.push('desktop','mobile','night')
const browser=await launch(),errors=[]
async function review(profile){
  assert(['desktop','mobile','night'].includes(profile),'Unknown profile '+profile)
  const mobile=profile==='mobile',hour=profile==='night'?20.5:16.4
  const dir=out+'/'+profile,frames={}
  mkdirSync(dir,{recursive:true})
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1100,height:700},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{
    // ANGLE reports framebuffer feedback loops only as warnings.
    if(e.type()==='error'||/GL_INVALID|framebuffer|feedback loop|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(e.text()))
      errors.push(e.text().slice(0,1000))
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  async function advance(ticks,cmd){
    return page.evaluate(([n,cmd])=>{
      const w=window.wushan
      if(cmd)w.command(cmd)
      for(let i=0;i<n;i+=15)w.renderSteps(Math.min(15,n-i))
      return w.data().state.actor
    },[ticks,cmd])
  }
  const look=(yaw,pitch=.02)=>advance(32,{type:'look',yaw,pitch})
  const travel=id=>advance(48,{type:'travel',id:'arena.point.'+id})
  async function walkTo(z,step=8){
    let actor
    for(let i=0;i<120;i++){
      actor=await advance(step)
      if(actor.p[2]>=z)return
    }
    assert.fail('Blocked at '+actor.p+' en route to '+z)
  }
  async function record(name,measure=false){
    await page.evaluate(()=>window.wushan.warm())
    const sample=await page.evaluate(measure=>{
      const w=window.wushan
      const {image,camera,screen,tick}=w.renderSteps(1,true)
      const {p,held,seated}=w.data().state.actor
      const {rows,metrics}=w.profile(),{draws,triangles,software,scale}=metrics
      const skin=rows.filter(r=>r.node==='player-skin').map(r=>r.triangles)
      const detail=rows.filter(r=>/^instance-seat.*-detail$/.test(r.node)).map(r=>r.instances)
      const times=[]
      if(measure){
        for(let i=0;i<3;i++)w.profile()
        for(let i=0;i<20;i++)times.push(w.profile().total)
        times.sort((a,b)=>a-b)
      }
      return {image,camera,tick,p,held,ball:screen.held,seat:seated?.slot,software,scale,draws,triangles,skin,
        largestDetailBatch:Math.max(0,...detail),ms:measure?{median:(times[9]+times[10])/2,p95:times[18]}:undefined}
    },measure)
    const {image,...data}=sample
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    frames[name]=data
    writeFileSync(dir+'/frames.json',JSON.stringify({profile,hour,baseline,frames},null,2)+'\n')
    const {skin,software}=data
    assert(skin.length>=1&&skin.length<=2,name+' avatar pass count '+skin.length)
    if(!baseline&&!software){
      if(name==='seatfront')assert(data.largestDetailBatch>0,'Missing close seats')
      if(name==='floor'||!mobile&&name.startsWith('mirror')){
        assert.equal(skin.length,2,name+' reflection missing')
        assert(skin[0]>skin[1],name+' first-person clipping leaked into the reflected pose')
      }
    }
    if(measure)console.log(profile,name,data.draws,data.triangles,data.ms.median.toFixed(2)+'ms',data.ms.p95.toFixed(2)+'ms p95')
    assert.deepEqual(errors,[])
    return data
  }
  await advance(12,{type:'time',hour})
  await page.keyboard.press('c')
  await advance(30)
  await record('plaza',true)
  await travel('north')
  await record('north',true)
  await look(Math.PI-.47,.43)
  await record('northside')
  await look(Math.PI,.12)
  await page.keyboard.down('w')
  for(const [name,z] of [['front',506.8],['entry',513.6],['lobby',520],['corridor',528],['under',535],['court',541],['center',547.3]]){
    await walkTo(z,14)
    await record(name,name==='lobby')
  }
  await page.keyboard.up('w')
  await advance(18)
  await look(Math.PI/2,.1)
  await record('basket',true)
  await look(0,.14)
  await record('stands')
  await look(-Math.PI/2,.39)
  await record('roof')
  await look(-Math.PI/2,-.64)
  await record('floor')
  await travel('court')
  await record('three')
  await look(Math.PI,-.26)
  await page.keyboard.down('w')
  for(const [name,z] of [['seatwide',553.1],['seats',556.55],['seatfront',557.84]]){
    await walkTo(z,6)
    await record(name,name==='seatfront')
  }
  if(!baseline){
    // Project one real plaque into the same screenshot on each device. The
    // normalized coordinate moves on a phone or after a camera adjustment.
    const {eye,q,fov}=frames.seatfront.camera,{width,height}=page.viewportSize()
    const camera=new T.PerspectiveCamera(fov,width/height,.055,330)
    camera.position.fromArray(eye);camera.quaternion.fromArray(q);camera.updateMatrixWorld()
    const loc=new T.Vector3(146.193756,1.067,559.418).project(camera)
    const sample=await page.evaluate(([u,v])=>window.wushan.pick(u,v),[(loc.x+1)/2,(1-loc.y)/2])
    writeFileSync(dir+'/seatfront-pick.json',JSON.stringify(sample,null,2)+'\n')
    assert.equal(sample.tick,frames.seatfront.tick)
    const seat=sample.hits[0]
    assert.equal(seat?.instance,'instance-seat.charcoal#196')
    assert.equal(seat.blender?.vertex,48)
    assert.equal(seat.nearestSlot,'arena.main-stands-south.row1-x146194')
    assert.equal(seat.part,'arena.chair.p146194-288-559214')
    assert.equal(seat.glb?.ordinal,196)
  }
  await page.keyboard.up('w')
  await advance(18)
  await look(Math.PI*.78,-.47)
  await record('seatdetail')
  await look(Math.PI*.98,-.64)
  const seat=await advance(174,{type:'sit',id:'arena.main-stands-south'})
  assert.equal(seat.seated?.host,'arena.main-stands-south')
  await look(Math.PI/2,-.09)
  await record('seated')
  assert(!(await advance(182,{type:'stand'})).seated)
  await travel('court')
  await advance(90,{type:'action',id:'sport.practice'})
  await look(Math.PI/2,-.57)
  const carry=await record('carry')
  assert.equal(carry.held,'sport.ball')
  assert(carry.ball.every(x=>Math.abs(x)<1),'Ball out of frame at '+carry.ball)
  await advance(20,{type:'drop'})
  await travel('lobby')
  await look(Math.PI/2,0)
  await record('foyer')
  await look(0,.09)
  await record('exit')
  await travel('north')
  await look(Math.PI-.26,.17)
  await page.keyboard.down('w')
  let last=0
  for(let i=0;i<5;i++){
    await walkTo(503.5+i)
    const move=await record('mirror-move-'+i)
    assert(move.camera.eye[2]>last)
    last=move.camera.eye[2]
  }
  await walkTo(507.95)
  await page.keyboard.up('w')
  await look(Math.PI,-.1)
  await record('mirror',true)
  await look(Math.PI-.83,.05)
  await record('oblique')
  await look(0,-.1)
  const returned=await record('turned')
  assert.equal(returned.skin.length,1,'Lingering reflected avatar after turning away')
  await page.close()
}
try{
  for(const profile of profiles)await review(profile)
  assert.deepEqual(errors,[])
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}

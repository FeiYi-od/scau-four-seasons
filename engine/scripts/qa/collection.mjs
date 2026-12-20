// SPDX-License-Identifier: MIT
// A read-only 3/4 camera around the live player. The only inputs are the
// ordinary appearance / riding commands and C; no model or pose override.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/collection'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('map','campus')
const mobile=!!process.env.MOBILE,quick=!!process.env.QUICK
const unit=mobile?'mobile':'desktop'
mkdirSync(out,{recursive:true})
const browser=await launch(),images=[],errors=[]
const p=await browser.newPage({isMobile:mobile,hasTouch:mobile,locale:'zh-CN',
  viewport:mobile?{width:390,height:844}:quick?{width:792,height:1056}:{width:1440,height:1920}})
p.on('pageerror',e=>errors.push(e.message))
p.on('console',m=>{if(m.type()==='error'||/INVALID_|shader error/i.test(m.text()))errors.push(m.text().slice(0,390))})
p.setDefaultTimeout(60000)
const step=async(cmd,n=5)=>p.evaluate(([cmd,n])=>{
  if(cmd)wushan.command(cmd)
  let f
  while(n>0){const dt=Math.min(9,n);f=wushan.renderSteps(dt);n-=dt}
  const a=wushan.actor()
  return {appearance:a.appearance,sample:a.sample,body:f.bearing.hip,root:f.root,head:f.joints.head,screen:f.screen}
},[cmd,n])
const wear=async(outfit,mask=false,maskStyle='silk')=>{
  const v=await step({type:'appearance',model:'human',outfit,mask,maskStyle,reel:outfit==='weave'},6)
  assert.equal(v.appearance.outfit,outfit)
  assert.equal(v.appearance.mask,mask)
  assert.equal(v.appearance.maskStyle,maskStyle)
  return v
}
async function shot(name,v,angle=.48,radius=1.481,height=1.376,tilt=.096){
  const row=await p.evaluate(async({v,angle,radius,height,tilt})=>{
    const w=wushan,[px,y,pz]=v.root
    // Head is vehicle-local on a bike. Off the bike, frame the actual
    // moving cranium rather than the static centre of the foot capsule.
    const follow=v.sample.vehicleId?0:radius<1?1:radius<1.6?.68:0
    const x=px+follow*(v.head[0]-px),z=pz+follow*(v.head[2]-pz)
    const a=(v.sample.bodyYaw??v.body)+angle
    const pose=radius?{eye:[x-radius*Math.sin(a),y+height+tilt,z-radius*Math.cos(a)],target:[x,y+height,z],fov:34}:null
    const state=JSON.stringify(w.data())
    w.frameFrom(pose);w.renderSteps(0);await w.warm()
    const r=w.renderSteps(0,true)
    const still=state===JSON.stringify(w.data())
    const img=new Image();img.src=r.image;await img.decode()
    w.frameFrom(null)
    return {tick:r.tick,still,pose,eye:r.camera.eye,root:r.root,screen:r.screen,width:img.width,height:img.height,image:r.image}
  },{v,angle,radius,height,tilt})
  const {image,...meta}=row
  assert(meta.still,'the review camera must not change the save')
  assert.deepEqual(errors,[])
  if(meta.pose)assert.deepEqual(meta.eye,meta.pose.eye)
  writeFileSync(out+'/'+unit+'-'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  images.push({name,...meta,appearance:v.appearance})
  console.log(name,meta.tick,meta.width+'×'+meta.height)
  return meta
}
try{
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:90000})
  await p.mouse.move(-9,-9)
  await p.evaluate(()=>document.activeElement?.blur())
  await step({type:'cycle',pace:'paused'})
  await step({type:'weather',mode:'clear',seconds:.1})
  await step({type:'time',hour:15.75},30)
  const turn=await step({type:'look',yaw:Number(process.env.BEARING??122)*Math.PI/180,pitch:0},100)
  await step({type:'look',yaw:turn.sample.bodyYaw,pitch:0},36)
  await p.evaluate(()=>wushan.warm())
  for(const name of ['silk','visor','weave','varsity','expedition']){
    const covered=name==='silk'||name==='visor'
    const v=await wear(covered?'weave':name,covered,name==='visor'?'visor':'silk')
    await shot(name,v)
    if(covered)await shot(name+'-close',v,.37,.81,1.568,.04)
    if(!mobile&&name!=='weave'){
      await shot(name+'-full',v,.41,3.32,.9,.25)
      await shot(name+'-back',v,2.61,2.12,1.198,.205)
    }
  }
  const id='fleet.blue'
  await wear('weave',true)
  await step({type:'travel',id:'arena.point.north'},16)
  await step({type:'summon',id})
  const rider=await step({type:'ride',id},300)
  assert.equal(rider.sample.vehicleId,id)
  await shot('helmet',rider,.52,1.69,1.454,.14)
  await p.keyboard.press('c')
  await step(null,32)
  for(const style of ['silk','visor']){
    const v=await wear('weave',true,style)
    assert.equal(v.sample.vehicleId,id)
    const r=await shot(style+'-ride-eyes',v,0,0)
    for(const k of ['handL','handR']){
      const [x,y,z]=r.screen[k]
      assert.ok(Math.abs(x)<.995&&y>-.99&&y<-.14&&z<1,'hidden handlebar '+JSON.stringify({style,k,x,y,z}))
    }
    const down=await step({type:'look',yaw:v.sample.bodyYaw,pitch:-1.38},50)
    await shot(style+'-down',down,0,0)
    await step({type:'look',yaw:v.sample.bodyYaw,pitch:v.sample.pitch},60)
  }
  assert.deepEqual(errors,[])
}finally{
  writeFileSync(out+'/'+unit+'.json',JSON.stringify({images,errors},null,2))
  await browser.close()
}

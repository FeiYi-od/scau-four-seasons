// SPDX-License-Identifier: MIT
// Deterministic side-by-side captures. The player enters via the normal
// ride command. The only injected transforms are inspection cameras.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {launch,wakeControls} from '../chrome.mjs'

const mobile=process.env.MOBILE==='1'
const out=process.env.QA_OUT||'local/traffic'+(mobile?'-touch':'')
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const options=process.argv.slice(2)
const browser=await launch(),errors=[]
mkdirSync(out,{recursive:true})
async function visit(name){
  const id='fleet.'+name,prefix=out+'/'+name
  const {seat,box,frontHub,wheelRadius}=JSON.parse(readFileSync('content/vehicles/'+name+'.json','utf8'))
  const viewport=mobile?{width:390,height:844}:{width:1140,height:736}
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,800))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  const advance=(steps=0,cmd)=>page.evaluate(([n,c,id])=>{
    const w=window.wushan
    if(c)w.command(c)
    for(let i=0;i<n;i+=9)w.renderSteps(Math.min(9,n-i))
    const {state:{actor,vehicles,hour,tick,weather},objects}=w.data()
    return {riding:actor.riding,v:vehicles[id],body:objects[id],hour,tick,wet:weather.wet,rain:weather.rain}
  },[steps,cmd,id])
  const frames={}
  async function photo(label,eye,target,fov=42){
    const s=await advance(),v=s.v,origin=[...s.body.p]
    origin[1]-=box.size[1]*.5+.02
    const c=Math.cos(v.yaw),t=Math.sin(v.yaw)
    const pt=p=>[origin[0]+p[0]*c+p[2]*t,origin[1]+p[1],origin[2]-p[0]*t+p[2]*c]
    const frame=eye?{eye:pt(eye),target:pt(target),fov}:null
    const {image,...capture}=await page.evaluate(async frame=>{
      const w=window.wushan
      w.frameFrom(frame);w.renderSteps(0)
      await w.warm()
      const {image,metrics,camera}=w.renderSteps(0,true)
      const {rows}=w.profile()
      const parts=rows.filter(r=>/^(Steering|FrontWheel|RearWheel|Frame|StandFeet|VehicleDisplay|VehicleHeadlamp|VehicleStop)$/.test(r.node))
      w.frameFrom(null)
      return {image,camera,metrics,parts}
    },frame)
    assert.deepEqual(capture.metrics.campus?.errors??[],[])
    assert.deepEqual(errors,[])
    frames[label]={s,...capture}
    writeFileSync(prefix+'-'+label+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  }
  await advance(22)
  await advance(20,{type:'travel',id:'arena.point.north'})
  await advance(12,{type:'time',hour:8})
  await advance(32,{type:'summon',id})
  if(!mobile){
    await photo('park',[1.65,1.16,-1.57],[0,.54,-.03],34)
    await photo('far',[-3.76,1.61,2.99],[0,.60,0],43)
    await photo('seat',[-.56,seat[1]+.29,.76],[0,seat[1]-.051,.277],31)
    await photo('wheel',[.79,wheelRadius+.114,frontHub[2]-.489],[0,wheelRadius,frontHub[2]],name==='cycle'?43:31)
    await photo('detail',[.33,1.41,.19],[0,seat[1]+.235,-.282],34)
  }
  await advance(4,{type:'time',hour:12.3})
  const start=await advance(300,{type:'ride',id})
  assert.equal(start.riding,id)
  await page.keyboard.press('c')
  await advance(30)
  await photo('idle')
  const cdp=mobile?await page.context().newCDPSession(page):undefined
  if(cdp){
    await wakeControls(page,true)
    const r=await page.locator('#stick').boundingBox()
    assert(r)
    const at={id:1,x:r.x+r.width*.5,y:r.y+r.height*.5}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[at]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...at,y:at.y-r.height*.38,x:at.x-r.width*.17}]})
  }else{
    await page.keyboard.down('a')
    await advance(50)
    await page.keyboard.down('w')
  }
  const ride=await advance(68)
  assert(ride.v.speed>1&&ride.v.steer>.04)
  await photo('drive')
  if(!mobile)await photo('curve',[-1.37,.41,-1.72],[0,.53,-.03])
  if(cdp)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  else{await page.keyboard.up('w');await page.keyboard.up('a')}
  await advance(47,{type:'time',hour:20.45})
  await photo('road')
  if(!mobile){
    await photo('head',[.48,1.07,-1.6],[0,.69,-.44])
    if(name==='moped')await photo('lens',[.09,.69,-1.26],[0,.646,-.69],17)
  }
  await page.keyboard.down('Space')
  await advance(3)
  if(!mobile)await photo('tail',[-.6,.71,1.6],[0,.52,.37])
  await advance(85)
  await page.keyboard.up('Space')
  const rain=await advance(310,{type:'weather',mode:'rain',seconds:1})
  assert(rain.rain>.5&&rain.wet>.05)
  await photo('rain')
  if(!mobile){
    await advance(10,{type:'time',hour:10.25})
    await photo('wet',[1.36,.79,-1.47],[0,.55,-.13],37)
  }
  if(process.env.REFERENCE){
    const old=JSON.parse(readFileSync(process.env.REFERENCE+'/'+name+'.json','utf8'))
    for(const [label,row] of Object.entries(frames)){
      const before=old[label],tag=name+'/'+label
      assert.deepEqual(row.s,before.s,tag+' vehicle state')
      assert.deepEqual(row.camera,before.camera,tag+' camera')
      for(const field of ['draws','triangles','textures'])
        assert.equal(row.metrics[field],before.metrics[field],tag+' '+field)
    }
  }
  writeFileSync(prefix+'.json',JSON.stringify(frames,null,2)+'\n')
  console.log(name,mobile?'touch':'desktop',Object.keys(frames).length,'frames',ride.v.speed.toFixed(2),'m/s, wet film',rain.wet.toFixed(2))
  await page.close()
}
try{
  for(const model of options.length?options:['blue','yellow','cycle','moped'])await visit(model)
  assert.deepEqual(errors,[])
}finally{await browser.close()}

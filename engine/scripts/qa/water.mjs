// SPDX-License-Identifier: MIT
// Initial anchor, heading and weather are reproducible scene fixtures. All
// movement and camera switches use the real controls, including the touch stick.
import {launch,wakeControls} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch()
const out=process.env.QA_OUT??'local/water'
mkdirSync(out,{recursive:true})
async function run(mobile){
  const name=mobile?'touch':'desktop',errors=[],frames=[]
  const p=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:855},
    isMobile:mobile,hasTouch:mobile,locale:'zh-CN'})
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',m=>{
    if(m.type()==='error'||/VALIDATE_STATUS|feedback loop|GL_INVALID|GLSL|shader error/i.test(m.text())){
      if(errors.length<5){errors.push(m.text());console.error(m.text().slice(0,1226))}
    }
  })
  p.setDefaultTimeout(60000)
  await p.goto(url.href)
  await p.waitForFunction(()=>window.wushan?.renderSteps)
  await p.mouse.move(-8,-8)
  const cmd=value=>p.evaluate(c=>wushan.command(c),value)
  const key=p.keyboard,cdp=await p.context().newCDPSession(p)
  const touch=(type,...points)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:points})
  async function go(on){
    if(!mobile){
      if(on){await key.down('Shift');await key.down('w')}
      else{await key.up('w');await key.up('Shift')}
    }else if(on){
      await wakeControls(p,true)
      const b=await p.locator('#stick').boundingBox()
      const point={x:b.x+.5*b.width,y:b.y+.5*b.height,id:1}
      await touch('touchStart',point)
      await touch('touchMove',{...point,y:point.y-b.width*.4})
    }else await touch('touchEnd')
  }
  async function cam(){
    if(mobile){
      await wakeControls(p,true)
      await p.locator('#quick [data-action="camera"]:visible').first().tap()
    }else await key.press('c')
  }
  const look=(deg,pitch=-.085)=>cmd({type:'look',yaw:deg*Math.PI/180,pitch})
  const step=(n,id,orbit)=>p.evaluate(async([n,id,orbit])=>{
    for(let i=0;i<n;i+=10)wushan.renderSteps(Math.min(n-i,10))
    if(!id)return
    await wushan.warm()
    wushan.renderSteps(0,false,orbit)
    const state=wushan.data(),actor=state.state.actor
    const f=wushan.renderSteps(0,true)
    const frames=[]
    for(let i=0;i<9;i++)frames.push(wushan.profile().total)
    if(JSON.stringify(state)!==JSON.stringify(wushan.data()))throw Error('Renderer changed simulation')
    return {id,p:actor.p,actor:actor.water,eye:f.camera.eye,camera:wushan.actor().view,water:f.metrics.water,
      renderMedian:frames.sort((a,b)=>a-b)[4],triangles:f.metrics.triangles,draws:f.metrics.draws,tick:f.tick,image:f.image}
  },[n,id,orbit])
  async function shot(id,n=0,orbit){
    const {image,...info}=await step(n,id,orbit)
    writeFileSync(out+'/'+name+'-'+id+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    frames.push(info)
    console.log(name,id,info.p.map(x=>x.toFixed(2)),info.water?.wakeCount,info.water?.particles,info.water?.reflection,info.renderMedian)
    return info
  }
  await cmd({type:'travel',id:'campus.ningyin'})
  const start=await shot('approach',35)
  await look(118)
  await go(true)
  await shot('bank',281)
  // Shore profiles change on a rebake. Find contact from the public state,
  // retaining the same route, travel budget and assertions on actual effects.
  const entered=await p.evaluate(()=>{
    for(let dt=0;dt<=90;dt+=3){
      if(wushan.data().state.actor.water)return dt
      wushan.renderSteps(3)
    }
    return -1
  })
  assert(entered>0&&entered<=90,'no physical water contact in first metre past the surveyed bank')
  const entry=await shot('entry',6)
  await shot('stride',98-entered-6)
  const swim=await shot('swim',112)
  await shot('stroke',32,{angle:2.2,radius:3.3,height:1.28,focus:'thorax'})
  await step(0,'return-camera',null)
  await go(false)
  await cam()
  await look(118,-.36)
  const first=await shot('first',53)
  await look(118,-1.48)
  await shot('down',55)
  await cam()
  await look(298,-.115)
  await go(true)
  await shot('turn',87)
  await shot('shallows',118)
  await step(209)
  await go(false)
  const back=await shot('ashore',40)
  await cmd({type:'travel',id:'campus.lake'})
  await cmd({type:'time',hour:16.9})
  await shot('pavilion',88)
  await look(-61,-.14)
  await shot('glints',32)
  await cmd({type:'weather',mode:'rain',seconds:0})
  await shot('rain',56)
  await cmd({type:'weather',mode:'clear',seconds:0})
  await cmd({type:'time',hour:20.15})
  await shot('night',58)
  const events=await p.evaluate(()=>wushan.events(0).events.filter(e=>e.type.startsWith('water.')||
    e.type.startsWith('swim.')||e.type==='actor.recovered'||e.type==='command.rejected'))
  writeFileSync(out+'/'+name+'-water.json',JSON.stringify({frames,events,errors},null,2))
  assert.deepEqual(errors,[])
  assert(!start.actor)
  assert(entry.actor&&!entry.actor.swimming&&entry.water.wakeCount>0&&entry.water.particles>0)
  assert(swim.actor?.swimming&&swim.water.wakeCount>2&&swim.water.bedFaces>0)
  assert(first.eye[1]>first.actor.level)
  assert(!back.actor)
  for(const type of ['water.entered','water.exited','swim.started','swim.ended'])
    assert.equal(events.filter(e=>e.subject==='player'&&e.type===type).length,1,type)
  assert(!events.some(e=>e.type==='actor.recovered'||e.type==='command.rejected'))
  await p.close()
}
try{
  if(process.env.MOBILE!=='1')await run(false)
  if(process.env.MOBILE!=='0')await run(true)
}finally{await browser.close()}

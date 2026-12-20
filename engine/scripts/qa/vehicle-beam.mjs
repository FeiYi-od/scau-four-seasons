// SPDX-License-Identifier: MIT
// Compare the same dry road at the same hour, before and after parking. The
// controlled lens-framed camera only runs after normal follow and first person.
// WUSHAN_URL accepts an HTTP or standalone file URL. Pass desktop or mobile
// to limit the run. All debug placements are confined to the browser session.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/vehicle-beam'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const browser=await launch(),errors=[],records=[]
async function check(model,place,mobile){
  const id='fleet.'+model
  const folder=join(out,(mobile?'mobile-':'desktop-')+model)
  mkdirSync(folder,{recursive:true})
  const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|WebGL.*(?:error|lost)/i.test(m.text()))errors.push(m.text().slice(0,1000))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.frameFrom)
  await page.mouse.move(-8,-8)
  const night=await page.evaluate(async({id,place})=>{
    document.activeElement?.blur()
    const w=window.wushan
    const command=(cmd,n=4)=>{w.command(cmd);w.renderSteps(n)}
    command({type:'cycle',pace:'paused'})
    command({type:'weather',mode:'clear',seconds:.1})
    command({type:'time',hour:21})
    command({type:'travel',id:place},65)
    command({type:'summon',id})
    if(w.metrics().beam)throw Error('parked beam')
    command({type:'ride',id},246)
    for(let i=0;i<8;i++)w.renderSteps(8)
    await w.warm()
    w.renderSteps(10)
    return {hour:w.data().state.hour,...w.metrics()}
  },{id,place})
  assert.equal(night.hour,21)
  assert.equal(night.beam?.id,id)
  assert.equal(night.beam.shadow,night.software?0:mobile?256:512)
  async function sample(label,n=0){
    const frame=await page.evaluate(async n=>{
      const w=window.wushan
      for(let i=0;i<n;i+=8)w.renderSteps(Math.min(n-i,8))
      await w.warm()
      const {camera,image,metrics,tick}=w.renderSteps(0,true)
      // Use the renderer's real pixels, before page compositing or JPEG decode.
      const gl=document.querySelector('canvas').getContext('webgl2')
      const size=96,pixels=new Uint8Array(size*size*4)
      gl.readPixels((gl.drawingBufferWidth-size)>>1,(gl.drawingBufferHeight-size)>>1,
        size,size,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let y=0
      for(let i=0;i<pixels.length;i+=4)y+=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
      const {hour,actor}=w.data().state
      return {tick,hour,riding:actor.riding,beam:metrics.beam,draws:metrics.draws,camera,
        centerLuma:y/(size*size),image}
    },n)
    const {image,...record}=frame
    writeFileSync(join(folder,label+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
    return record
  }
  const rear=await sample('rear',8)
  await page.keyboard.press('c')
  const pilot=await sample('pilot',40)
  await page.keyboard.down('a')
  const steering=await sample('steering',25)
  await page.keyboard.up('a')
  const alignment=pilot.beam.direction.reduce((sum,x,i)=>sum+x*steering.beam.direction[i],0)
  assert(alignment<.98,'optical axis must turn with handlebars')
  const pose=await page.evaluate(async()=>{
    const w=window.wushan
    w.renderSteps(80)
    w.command({type:'time',hour:12});w.renderSteps(5)
    if(w.metrics().beam)throw Error('daytime shadow work')
    w.command({type:'time',hour:21});w.renderSteps(10)
    const {position:p,direction:d}=w.metrics().beam
    const fixed={eye:[p[0],p[1]+1,p[2]],target:[p[0]+d[0]*4.25,p[1]-.48,p[2]+d[2]*4.25],fov:54}
    w.frameFrom(fixed)
    for(let i=0;i<3;i++){w.renderSteps(10);await w.warm()}
    return fixed
  })
  const on=await sample('lit')
  let obstruction
  if(!night.software){
    // Place a movable body only in the diagnostic runtime. The normal riding
    // sequence above and its fixed camera do not require any position edits.
    const probe=await page.evaluate(mobile=>{
      const w=window.wushan,{position:p,direction:d}=w.metrics().beam
      const state=w.data(),floor=state.state.actor.p[1]
      const target=[p[0]+d[0]*4.25,floor,p[2]+d[2]*4.25]
      const eye=mobile?[target[0]+d[2]*.44-d[0]*3,floor+2.65,target[2]-d[0]*.44-d[2]*3]:
        [target[0]+d[2]*2.7,floor+2.5,target[2]-d[0]*2.7]
      w.frameFrom({eye,target,fov:mobile?56:46})
      w.renderSteps(15)
      return {original:state.objects['freight.crate'].p,placed:[p[0]+d[0]*2.8,floor+.29,p[2]+d[2]*2.8]}
    },mobile)
    const clear=await sample('clear',15)
    await page.evaluate(p=>{wushan.debug({type:'debug.place',id:'freight.crate',p});wushan.renderSteps(50)},probe.placed)
    const blocked=await sample('blocked',16)
    await page.evaluate(({p,pose})=>{
      wushan.debug({type:'debug.place',id:'freight.crate',p})
      wushan.frameFrom(pose);wushan.renderSteps(40)
    },{p:probe.original,pose})
    assert.deepEqual(clear.camera,blocked.camera)
    const shadow=clear.centerLuma-blocked.centerLuma
    assert(shadow>18,'no cast shadow behind the physical crate '+shadow)
    obstruction={clear,blocked,shadow}
  }
  await page.evaluate(()=>{wushan.command({type:'dismount'});wushan.renderSteps(210)})
  const off=await sample('parked',18)
  assert.equal(on.riding,id)
  assert.equal(off.riding,null)
  assert.equal(off.beam,undefined)
  assert.deepEqual(on.camera,off.camera)
  assert.equal(on.hour,21);assert.equal(off.hour,21)
  const delta=on.centerLuma-off.centerLuma
  assert(delta>18,'no measured road illumination '+delta)
  let actor
  if(model==='blue'&&!mobile){
    // The light must keep running during an actual moving dismount. Put the
    // skinned actor across its path only after the normal transfer finishes.
    await page.evaluate(id=>{
      const w=window.wushan
      w.frameFrom(null);w.command({type:'ride',id});w.renderSteps(246)
      w.command({type:'move',forward:1,right:0});w.renderSteps(92)
      w.command({type:'dismount'});w.renderSteps(1)
      for(let i=0;i<80&&w.data().state.actor.transition;i++)w.renderSteps(3)
      const state=w.data().state
      if(!state.vehicles[id].coast||state.actor.riding)throw Error('expected rolling vehicle')
      const {position:p,direction:d}=w.metrics().beam
      const at=[p[0]+d[0]*4.2,state.actor.p[1],p[2]+d[2]*4.2]
      w.debug({type:'debug.pose',p:at,yaw:Math.atan2(d[0],d[2])});w.renderSteps(4)
      const eye=[p[0]+d[0]*1.1+2*d[2],p[1]+.67,p[2]+d[2]*1.1-2*d[0]]
      w.frameFrom({eye,target:[at[0],at[1]+.8,at[2]],fov:41})
    },id)
    actor=await sample('coasting',4)
    assert.equal(actor.riding,null)
    assert.equal(actor.beam?.id,id)
  }
  const result={id,mobile,place,software:night.software,pose,alignment,delta,rear,pilot,steering,on,off,obstruction,actor}
  writeFileSync(join(folder,'report.json'),JSON.stringify(result,null,2)+'\n')
  records.push({id,mobile,software:night.software,delta,alignment,shadow:obstruction?.shadow})
  console.log(folder,'brightness',off.centerLuma.toFixed(1),'->',on.centerLuma.toFixed(1),
    'axis change',Math.round(Math.acos(alignment)*180/Math.PI),'degrees')
  await page.close()
}
try{
  for(const device of process.argv.length>2?process.argv.slice(2):['desktop','mobile']){
    assert(device==='desktop'||device==='mobile','choose desktop or mobile')
    await check('blue','arena.point.north',device==='mobile')
    await check('yellow','campus.xy.street',device==='mobile')
  }
  assert.deepEqual(errors,[])
  writeFileSync(join(out,'summary.json'),JSON.stringify(records,null,2)+'\n')
}finally{
  if(errors.length)console.error(errors)
  await browser.close()
}

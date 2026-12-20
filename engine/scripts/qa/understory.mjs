// SPDX-License-Identifier: MIT
// Eye height, low grazing angles and lamplight on the same sloping lawn.
// Reuse capture's real renderer, warmup and manual 90 Hz simulation clock.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const cameras=[
  ['eye',[833,-3.15,479.3],[840,-4.28,474],16.75],
  ['trunk',[839,-4.21,479.2],[841,-4.91,476.33],16.75],
  ['low',[834,-4.47,478.6],[838,-4.49,477.2],15.52],
  ['flowers',[834,-3.14,480],[838,.45,477.7],15.37],
  ['sun',[838,-3.1,479],[841,-4.07,473],8.15],
  ['night',[833,-3.15,479.3],[840,-4.28,474],21.9],
  ['wet',[833,-3.15,479.3],[840,-4.28,474],15.52,'rain']
]
const out=process.env.QA_OUT||'local/understory'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1',film=process.env.FILM==='1'
const viewport=mobile?{width:844,height:390}:{width:1280,height:720}
const frames=[],track=[],errors=[]
mkdirSync(out,{recursive:true})
const write=(file,image)=>writeFileSync(out+'/'+file+'.jpg',Buffer.from(image.split(',')[1],'base64'))

const browser=await launch()
try{
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
      errors.push(m.text().slice(0,2700))
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.frameFrom)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  await page.evaluate(()=>{
    const w=window.wushan
    w.command({type:'cycle',pace:'paused'});w.renderSteps(1)
    w.command({type:'travel',id:'campus.avenue'});w.renderSteps(23)
  })
  for(const [key,eye,target,hour,mode='clear'] of cameras){
    const {image,...row}=await page.evaluate(async({eye,target,hour,mode})=>{
      const w=window.wushan
      w.frameFrom({eye,target,fov:56})
      w.command({type:'time',hour});w.renderSteps(5)
      w.command({type:'weather',mode,seconds:.5});w.renderSteps(90)
      for(let i=0;i<2;i++){await w.warm();w.renderSteps(8)}
      for(let i=0;i<12;i++)w.renderSteps(10)
      const {camera,image,tick,metrics}=w.renderSteps(0,true)
      const {draws,triangles,campus,software}=metrics
      const gl=document.querySelector('canvas').getContext('webgl2')
      return {camera,image,tick,draws,triangles,software,trees:campus.trees,grass:campus.tufts,
        faults:campus.errors,mode:w.data().state.weather.mode,gl:gl.getError()}
    },{eye,target,hour,mode})
    assert.deepEqual(errors,[])
    assert.deepEqual(row.faults,[])
    assert.equal(row.mode,mode)
    assert.equal(row.gl,0)
    assert.deepEqual(row.camera.eye,eye)
    assert.ok(row.trees>0&&row.draws>0)
    // The software fallback intentionally omits instanced grass.
    if(!row.software&&key==='eye')assert.ok(row.grass>0)
    write(key,image)
    frames.push({key,hour,...row})
    console.log(key,row.trees,row.grass,row.triangles)
  }
  if(film){
    mkdirSync(out+'/walk',{recursive:true})
    await page.evaluate(async()=>{
      const w=window.wushan
      w.frameFrom(null)
      w.command({type:'time',hour:16.75})
      w.command({type:'weather',mode:'clear',seconds:0})
      for(let i=0;i<12;i++)w.renderSteps(10)
      await w.warm()
    })
    for(let i=0;i<180;i++){
      if(i===24){await page.keyboard.down('Shift');await page.keyboard.down('w')}
      if(i===150){await page.keyboard.up('w');await page.keyboard.up('Shift')}
      const {image,...row}=await page.evaluate(()=>{
        const {image,fixed,tick,camera,metrics}=window.wushan.renderSteps(3,true)
        return {image,fixed,tick,camera,grass:metrics.campus.tufts,trees:metrics.campus.trees}
      })
      write('walk/'+String(i).padStart(4,'0'),image)
      if(i)assert.equal(row.tick,track[i-1].tick+3)
      track.push(row)
    }
    const a=track.at(0).fixed,b=track.at(-1).fixed
    const travel=Math.hypot(a[0]-b[0],a[2]-b[2])
    console.log('travel',travel.toFixed(2))
    assert.ok(travel>18)
  }
  assert.deepEqual(errors,[])
  writeFileSync(out+'/report.json',JSON.stringify({viewport,frames,track,errors},null,2))
}finally{await browser.close()}

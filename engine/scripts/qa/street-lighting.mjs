// SPDX-License-Identifier: MIT
// Exercise the real streamed materials and player cameras. WUSHAN_URL
// may be a file:// build. Use BASELINE=1 on an earlier build to record the
// same measurements without the new light metrics. MOBILE=1 for touch.
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {launch} from '../chrome.mjs'

const out=process.env.QA_OUT||'local/street-lighting'
const mobile=process.env.MOBILE==='1',baseline=process.env.BASELINE==='1'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const viewport=mobile?{width:390,height:844}:{width:1344,height:790}
const browser=await launch(),frames=[],errors=[]
mkdirSync(out,{recursive:true})
try{
  const page=await browser.newPage({viewport,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))errors.push(m.text().slice(0,1800))
  })
  page.setDefaultTimeout(90000)
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  await page.mouse.move(-8,-8)
  const twilight=await page.evaluate(()=>{
    document.activeElement?.blur()
    const w=window.wushan
    w.command({type:'cycle',pace:'paused'});w.renderSteps(1)
    const samples=[]
    for(let j=0;j<=40;j++){
      const hour=16.6+j*.09
      w.command({type:'time',hour})
      const {metrics}=w.renderSteps(1)
      samples.push([hour,metrics.campus.stream.street?.gain])
    }
    return samples
  })
  if(!baseline){
    assert.equal(twilight[0][1],0)
    assert.equal(twilight.at(-1)[1],1)
    assert(twilight.filter(([,x])=>x>.01&&x<.99).length>=3)
    assert(twilight.every(([,v],i)=>!i||v>=twilight[i-1][1]))
  }
  const save=()=>writeFileSync(join(out,'report.json'),JSON.stringify({viewport,baseline,twilight,frames,errors},null,2)+'\n')
  async function capture(key,place,hour=22.25,mode='clear',ride=false){
    const frame=await page.evaluate(async({place,hour,mode,ride})=>{
      const w=window.wushan
      const command=(cmd,n=1)=>{w.command(cmd);w.renderSteps(n)}
      command({type:'travel',id:place},23)
      command({type:'time',hour},3)
      command({type:'weather',mode,seconds:.5},90)
      for(let i=0;i<2;i++){await w.warm();w.renderSteps(6)}
      if(ride){
        command({type:'summon',id:'fleet.blue'},12)
        command({type:'ride',id:'fleet.blue'},246)
        command({type:'move',forward:1,right:0})
      }
      const start=w.data().state.vehicles['fleet.blue'].odometer
      for(let i=0;i<(ride?22:12);i++)w.renderSteps(9)
      await w.warm()
      const state=w.data().state
      // Commit any lamps discovered by the last settled page before
      // checking that stationary redraws leave the texture untouched.
      const before=w.renderSteps(0).metrics.campus.stream.street
      const times=[]
      for(let i=0;i<5;i++)times.push(w.profile().total)
      const {image,camera,metrics,tick}=w.renderSteps(0,true)
      const gl=document.querySelector('canvas').getContext('webgl2')
      const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
      const pixels=new Uint8Array(width*height*4)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let all=0,ground=0,burn=0
      const foot=Math.floor(height*.36)
      for(let i=0;i<pixels.length;i+=4){
        const y=.2126*pixels[i]+.7152*pixels[i+1]+.0722*pixels[i+2]
        all+=y;burn+=Number(y>249)
        if(i<4*width*foot)ground+=y
      }
      return {image,camera,tick,gain:metrics.campus.stream.street?.gain,street:metrics.campus.stream.street,
        prior:before?.updates,mean:all/(width*height),road:ground/(width*foot),clipped:burn/(width*height),
        medianMs:times.sort((a,b)=>a-b)[2],draws:metrics.draws,software:metrics.software,
        ridden:state.vehicles['fleet.blue'].odometer-start,beam:metrics.beam?.id,
        rejections:w.events(0).events.filter(e=>e.type==='command.rejected')}
    },{place,hour,mode,ride})
    const {image,...data}=frame
    writeFileSync(join(out,key+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
    frames.push({key,place,hour,mode,...data})
    console.log(key,'luma',data.mean.toFixed(1),'road',data.road.toFixed(1),'draws',data.draws,'ms',data.medianMs.toFixed(2))
    save()
    assert.deepEqual(errors,[])
    assert.deepEqual(data.rejections,[])
    assert(data.mean>10&&data.clipped<.10)
    if(ride){assert.equal(data.beam,'fleet.blue');assert(data.ridden>2)}
    if(baseline)return
    assert.equal(data.gain,hour<16?0:1)
    assert.equal(data.prior,data.street.updates)
    assert(data.street.bytes<=(mobile?44:84)*1024)
    if(hour>20)assert(data.street.active>0&&data.street.known>=41)
  }
  await capture('day','arena.point.plaza',14.4)
  await capture('plaza','arena.point.plaza')
  await capture('north','arena.point.north')
  await capture('avenue','campus.avenue')
  await capture('east','campus.east-bank')
  await capture('wet','campus.east-bank',22.25,'rain')
  await capture('ride','campus.east-bank',22.25,'clear',true)
}finally{await browser.close()}

// SPDX-License-Identifier: MIT
// Same parking bay, hour, weather and observer for the powered and parked
// readings. Exercise the live model, transfer, controller, lenses and beam.
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {launch,wakeControls} from '../chrome.mjs'

const [out,...names]=process.argv.slice(2)
assert(out,'node scripts/inspection/street-night.mjs OUTPUT [wagon fastback sedan hatch]')
const mobile=!!process.env.MOBILE
const json=file=>JSON.parse(readFileSync('content/vehicles/'+file+'.json','utf8'))
const cars=json('street-parked').units.filter(u=>u.key.startsWith('teaching-')&&(!names.length||names.includes(u.asset)))
assert(cars.length&&(!names.length||names.length===cars.length),'unknown or duplicate models')
mkdirSync(out)
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('debug','')
const browser=await launch(),errors=[],reports=[]
try{
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1296,height:756},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:mobile?2:1,locale:'zh-CN'})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|WebGL.*(?:error|lost)/i.test(m.text()))errors.push(m.text().slice(0,512))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.frameFrom,null,{timeout:60000})
  await page.mouse.move(-18,-18)
  async function key(code,action){
    if(!mobile)return page.keyboard.press(code)
    await wakeControls(page,true)
    await page.locator('[data-action="'+action+'"]:visible').first().tap({timeout:5000})
  }
  for(const car of cars){
    const {id,asset}=car
    const snap=async(name,n=0)=>{
      const {image,...sample}=await page.evaluate(async n=>{
        const w=window.wushan
        document.activeElement?.blur()
        while(n>0){w.renderSteps(Math.min(n,8));n-=8}
        await w.warm()
        const {camera,metrics,image,tick}=w.renderSteps(0,true)
        const gl=document.querySelector('canvas').getContext('webgl2')
        const size=72,p=new Uint8Array(size*size*4)
        gl.readPixels((gl.drawingBufferWidth-size)>>1,(gl.drawingBufferHeight-size)>>1,size,size,gl.RGBA,gl.UNSIGNED_BYTE,p)
        let luminance=0
        for(let i=0;i<p.length;i+=4)luminance+=.2126*p[i]+.7152*p[i+1]+.0722*p[i+2]
        const {actor,hour}=w.data().state
        return {camera,image,tick,hour,riding:actor.riding,beam:metrics.beam,software:metrics.software,
          draws:metrics.draws,mean:luminance/(size*size)}
      },n)
      writeFileSync(join(out,asset+'-'+name+'.jpg'),Buffer.from(image.split(',')[1],'base64'))
      return sample
    }
    await page.evaluate(async({approach,yaw,side})=>{
      const w=window.wushan
      w.frameFrom(null)
      w.command({type:'cycle',pace:'paused'})
      w.command({type:'weather',mode:'clear',seconds:.1})
      w.command({type:'time',hour:21})
      w.debug({type:'debug.pose',p:approach,yaw:yaw+(side??-1)*1.31,pitch:-.14})
      for(let i=0;i<5;i++){w.renderSteps(12);await w.warm()}
      if(w.metrics().beam)throw Error('parked beam')
    },car)
    await key('e','use')
    const rear=await snap('rear',220)
    assert.equal(rear.hour,21)
    assert.equal(rear.riding,id)
    assert.equal(rear.beam?.id,id)
    await key('c','camera')
    const pilot=await snap('pilot',32)
    const fixed=await page.evaluate(()=>{
      const w=window.wushan
      const {position:p,direction:d}=w.metrics().beam
      const at=(forward,up,right)=>[p[0]+d[0]*forward-d[2]*right,p[1]+up,p[2]+d[2]*forward+d[0]*right]
      const front={eye:at(3.65,.75,-1.92),target:at(-.92,.19,.19),fov:42}
      w.frameFrom(front)
      return {eye:at(.4,.82,0),target:at(4.6,-.55,0),fov:49}
    })
    const lamps=await snap('front',22)
    await page.evaluate(f=>wushan.frameFrom(f),fixed)
    const lit=await snap('on',22)
    await page.evaluate(()=>{const w=window.wushan;w.command({type:'time',hour:12});w.renderSteps(10)
      if(w.metrics().beam)throw Error('daytime beam');w.command({type:'time',hour:21});w.renderSteps(10)})
    await key('c','camera')
    await key('e','use')
    const off=await snap('off',210)
    assert.equal(off.riding,null)
    assert.equal(off.beam,undefined)
    assert.equal(off.hour,lit.hour)
    assert.deepEqual(off.camera,lit.camera)
    const gain=lit.mean-off.mean
    console.log(asset,'gain',gain.toFixed(1),'shadow',lit.beam.shadow,'lamp',lit.beam.position.map(d=>d.toFixed(3)).join(','))
    reports.push({asset,id,mobile,rear,pilot,lamps,lit,off,gain})
  }
  assert.deepEqual(errors,[])
  for(const item of reports){
    assert(item.gain>15,'no measured illumination '+item.asset)
    assert.equal(item.lit.beam.shadow,item.lit.software?0:mobile?256:512)
  }
}finally{
  writeFileSync(join(out,'report.json'),JSON.stringify({reports,errors},null,2))
  await browser.close()
}

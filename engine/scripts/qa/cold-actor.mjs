// SPDX-License-Identifier: MIT
// A cold indoor spawn should draw the actual skin before any sun pass.
// Exercise the real capture path and sample the rendered jersey at its
// projected thorax. A missing model can still have a fully working rig.
import assert from 'node:assert/strict'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'

const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.hash='court'
const dir=process.env.QA_OUT??'local/runs/cold-actor'
mkdirSync(dir,{recursive:true})
const browser=await launch()
try{
  const errors=[]
  const page=await browser.newPage({viewport:{width:1024,height:768}})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID_OPERATION|GL_INVALID_FRAMEBUFFER_OPERATION/.test(m.text()))
      if(errors.length<5)errors.push(m.text().slice(0,225))
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-16,-16)
  await page.evaluate(async()=>{
    document.activeElement?.blur()
    const w=window.wushan
    w.renderSteps(12)
    await w.warm()
    w.command({type:'look',yaw:0,pitch:0})
    for(let i=0;i<10;i++)w.renderSteps(4)
  })
  const rows=[]
  for(const outfit of ['home','court','home']){
    const {image,...row}=await page.evaluate(async outfit=>{
      const w=window.wushan
      w.command({type:'appearance',model:'human',outfit})
      const shot=w.renderSteps(3,true,{angle:0,radius:2.65,height:.096})
      const img=new Image()
      img.src=shot.image
      await img.decode()
      const [x,y]=shot.screen.thorax
      const ctx=document.createElement('canvas').getContext('2d')
      ctx.drawImage(img,Math.round(.5*(1+x)*img.width)-8,Math.round(.5*(1-y)*img.height)-8,16,16,0,0,16,16)
      const data=ctx.getImageData(0,0,16,16).data,rgb=[0,0,0]
      for(let i=0;i<data.length;i+=4)for(let channel=0;channel<3;channel++)rgb[channel]+=data[i+channel]/256
      return {outfit:w.data().state.appearance.outfit,screen:[x,y],rgb:rgb.map(Math.round),
        skyline:w.metrics().campus?.stream?.skyline??null,image:shot.image}
    },outfit)
    writeFileSync(dir+'/'+rows.length+'-'+outfit+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    rows.push(row)
  }
  const delta=(a,b)=>Math.hypot(...rows[a].rgb.map((v,i)=>v-rows[b].rgb[i]))
  const evidence={rows,errors,change:delta(0,1),restored:delta(0,2)}
  writeFileSync(dir+'/review.json',JSON.stringify(evidence,null,2))
  console.log(JSON.stringify(evidence))
  assert.deepEqual(errors,[])
  assert.deepEqual(rows.map(r=>r.outfit),['home','court','home'])
  for(const r of rows){
    assert(r.screen.every(x=>Math.abs(x)<.9))
    if(r.skyline)assert.equal(r.skyline.updates,0)
  }
  assert(evidence.change>48&&evidence.restored<22,'jersey did not visibly change and return')
}finally{await browser.close()}

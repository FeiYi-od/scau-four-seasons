// SPDX-License-Identifier: MIT
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const out=process.env.QA_OUT||'local/foliage',mobile=!!process.env.MOBILE,stats=[],err=[]
mkdirSync(out,{recursive:true})
const browser=await launch(),viewport=mobile?{width:844,height:390}:{width:1280,height:720}
const page=await browser.newPage({hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,viewport,locale:'zh-CN'})
page.setDefaultTimeout(60000)
page.on('console',c=>{if(c.type()==='error'||c.text().includes('VALIDATE_STATUS'))err.push(c.text().slice(0,1000))})
page.on('pageerror',e=>err.push(e.message.slice(0,1000)))
try{
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  url.searchParams.set('capture','')
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>document.activeElement?.blur())
  const ids=process.argv.slice(2)
  for(const key of ids.length?ids:['arena.point.plaza','campus.hall','campus.avenue',
    'campus.avenue:::::summer','campus.lake','campus.lake:::::winter','campus.gate:::::autumn','campus.ningyin::::rain:summer']){
    const [id,yaw,pitch,hour,weather,season]=key.split(':')
    const row=await page.evaluate(async({id,yaw,pitch,hour,weather,season})=>{
      const w=window.wushan
      w.command({type:'travel',id});w.renderSteps(30)
      if(yaw)w.command({type:'look',yaw:+yaw,pitch:+pitch||0})
      w.command({type:'season',value:season||'spring'})
      w.command({type:'time',hour:+hour||14.8})
      w.command({type:'weather',mode:weather||'clear',seconds:0})
      for(let j=0;j<12;j++)w.renderSteps(9)
      await w.warm()
      for(let j=0;j<3;j++)w.renderSteps(5)
      await w.warm()
      const frames=[]
      for(let j=0;j<11;j++){
        w.renderSteps(2)
        const f=w.profile()
        frames.push([f.total,f.cpu])
      }
      const f=w.renderSteps(0,true),m=f.metrics,gl=document.querySelector('canvas').getContext('webgl2')
      return {image:f.image,total:frames.map(v=>v[0]).sort((a,b)=>a-b)[5],cpu:frames.map(v=>v[1]).sort((a,b)=>a-b)[5],
        tris:m.triangles,draws:m.draws,trees:m.campus?.trees,tufts:m.campus?.tufts,gl:gl.getError(),season:w.data().state.weather.season,
        faults:m.campus?.errors,camera:f.camera,p:w.data().state.actor.p}
    },{id,yaw,pitch,hour,weather,season})
    const {image,...data}=row
    const file=key.replaceAll(':','_')
    writeFileSync(out+'/'+file+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    console.log(file,data.tris,data.draws,data.total.toFixed(2),data.cpu.toFixed(2),data.tufts,data.gl)
    stats.push({file,...data})
    writeFileSync(out+'/metrics.json',JSON.stringify({stats,err},null,2))
    assert.equal(data.gl,0)
    assert.equal(data.season,season||'spring')
    assert.ok(data.trees>0&&data.draws>0&&data.tris>0)
    assert.deepEqual(data.faults,[])
    assert.deepEqual(err,[])
  }
  if(process.env.TRACK){
    await page.evaluate(async()=>{
      const w=window.wushan
      w.command({type:'travel',id:'campus.avenue'})
      w.command({type:'weather',mode:'clear',seconds:0})
      w.command({type:'season',value:'spring'})
      w.renderSteps(35);await w.warm()
      for(let i=0;i<8;i++)w.renderSteps(2)
    })
    await page.keyboard.down('Shift');await page.keyboard.down('w')
    const track=await page.evaluate(async()=>{
      const w=window.wushan,gl=document.querySelector('canvas').getContext('webgl2')
      const px=new Uint8Array(4),start=w.data().state.actor.p,src=[],gpu=[],rows=[]
      for(let j=0;j<180;j++){
        const t0=performance.now(),f=w.renderSteps(2),t1=performance.now()
        gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)
        src.push(t1-t0);gpu.push(performance.now()-t0)
        rows.push([f.tick,f.metrics.campus?.tufts,f.metrics.triangles,f.metrics.draws])
        if(j%16===15)await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      const end=w.data().state.actor.p
      const summary=a=>{
        const b=a.slice().sort((u,v)=>u-v)
        return {median:b[90],p95:b[171],p99:b[178],peak:b[179]}
      }
      return {travel:Math.hypot(start[0]-end[0],start[2]-end[2]),start,end,
        cpu:summary(src),total:summary(gpu),gl:gl.getError(),rows}
    })
    await page.keyboard.up('w');await page.keyboard.up('Shift')
    writeFileSync(out+'/track.json',JSON.stringify(track,null,2))
    console.log('track',track.travel.toFixed(2),track.cpu,track.total)
    assert.ok(track.travel>18)
    assert.equal(track.gl,0);assert.deepEqual(err,[])
  }
}finally{console.log(err);await browser.close()}

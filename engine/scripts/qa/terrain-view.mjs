// SPDX-License-Identifier: MIT
// Re-render real command recordings at a fixed cadence, without changing
// player poses or the camera. The optional movie contains the full ride.
import {launch} from '../chrome.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

const mobile=process.env.MOBILE==='1'
const footage=process.env.FILM==='1'
const root=process.env.QA_OUT||'local/terrain'
const out=root+'/'+(mobile?'mobile':'desktop')
const hz=30,step=90/hz
mkdirSync(out,{recursive:true})
const args=process.argv.slice(2)
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch(),errors=[]
const read=path=>JSON.parse(readFileSync(root+'/'+path+'.json','utf8'))
try{
  for(const name of args.length?args:['blue-gallery','yellow-bank-118']){
    const rec=read(name+'.play'),row=read(name+'.report'),marks=row.marks
    const page=await browser.newPage({viewport:mobile?{width:390,height:844}:{width:1280,height:720},
      hasTouch:mobile,isMobile:mobile,locale:'zh-CN'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,130))})
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.review)
    await page.mouse.move(-10,-10)
    const start=marks.mounted-100
    await page.evaluate(async({rec,start})=>{
      document.activeElement?.blur()
      const w=window.wushan
      w.review(rec)
      w.renderSteps(start)
      await w.warm()
      w.renderSteps(0)
    },{rec,start})
    const pipe=footage?spawn('ffmpeg',['-v','error','-nostdin','-y','-f','image2pipe','-framerate',String(hz),
      '-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','fast','-crf','17','-pix_fmt','yuv420p',
      '-movflags','+faststart',out+'/'+name+'.mp4'],{stdio:['pipe','ignore','inherit']}):null
    const finished=pipe&&once(pipe,'exit')
    const snapped=new Set(),notes={}
    const labels={...marks,...(row.angle?{lip:marks.wet-32,approach:marks.wet-92,wake:marks.surface+118}:
      {up:marks.climb-57,turn:marks.bend-95,down:marks.descent-67})}
    try{
      for(let tick=start;tick<rec.ticks;){
        const n=Math.min(step,rec.ticks-tick)
        tick+=n
        const key=Object.keys(labels).find(k=>labels[k]<=tick&&!snapped.has(k))
        const frame=await page.evaluate(({n,snap})=>{
          const w=window.wushan,f=w.renderSteps(n,snap)
          return {tick:f.tick,image:f.image,cam:f.camera,draws:f.metrics.draws}
        },{n,snap:!!key||footage})
        assert.equal(tick,frame.tick)
        if(!frame.image)continue
        const jpg=Buffer.from(frame.image.split(',')[1],'base64')
        if(key){
          snapped.add(key)
          notes[key]={tick,cam:frame.cam,draws:frame.draws}
          writeFileSync(out+'/'+name+'-'+key+'.jpg',jpg)
        }
        if(pipe&&!pipe.stdin.write(jpg))await once(pipe.stdin,'drain')
      }
    }finally{
      if(pipe){pipe.stdin.end();assert.equal((await finished)[0],0)}
    }
    const state=await page.evaluate(()=>window.wushan.data().state)
    assert.equal(state.actor.riding,row.angle?null:row.id)
    if(row.angle)assert(state.actor.water?.swimming)
    assert(Math.abs(state.vehicles[row.id].odometer-row.metres)<.002)
    writeFileSync(out+'/'+name+'.json',JSON.stringify(notes,null,2))
    console.log(name,state.tick,snapped.size,'frames verified')
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}

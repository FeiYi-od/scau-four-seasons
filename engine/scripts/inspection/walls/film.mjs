// SPDX-License-Identifier: MIT
// Replay the recorded controls from tick zero. Only the witness camera changes.
// The second encode adds a measured telemetry strip below the untouched view.
import {launch} from '../../chrome.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'

const root=process.env.QA_OUT||'local/inspection/walls'
const dir=root+'/film'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
mkdirSync(dir,{recursive:true})
const read=name=>JSON.parse(readFileSync(root+'/'+name+'.json','utf8'))
function movie(label){
  const pipe=spawn('ffmpeg',['-v','error','-nostdin','-y','-f','image2pipe','-framerate','30',
    '-vcodec','mjpeg','-i','pipe:0','-an','-vcodec','libx264','-preset','fast','-crf','16','-pix_fmt','yuv420p',
    '-movflags','+faststart',dir+'/'+label+'.mp4'],{stdio:['pipe','ignore','inherit']})
  const end=once(pipe,'exit')
  return {
    async write(jpg){if(!pipe.stdin.write(jpg))await once(pipe.stdin,'drain')},
    async done(){pipe.stdin.end();assert.equal((await end)[0],0)}
  }
}

function camera(fifth,t,[x,y]){
  const shot=(eye,target,fov=56)=>({eye,target,fov})
  if(!fifth)return shot([x-.35,4.62,-393.1],[x+.15,3.9,-396.25])
  if(t<5448)return null
  if(t<5523)return shot([-1081.18,23.55,-391.55],[-1079.41,21.75,-392.95])
  if(t<5550)return shot([-1076.68,23,-392.15],[-1079.41,21.75,-392.95])
  if(t<5700)return shot([-1077.45,y+1.53,-390.45],[-1077.37,y+.73,-392.95],64)
  return shot([-1078.67,1.96,-390.73],[-1077.37,1.86,-392.95],61)
}

const browser=await launch(),errors=[]
const decode=data=>Buffer.from(data.split(',')[1],'base64')
try{
  for(const [name,start,stop,marks] of [
    ['hs-5',5325,5787,[5448,5496,5517,5526,5550,5571,5613,5667,5718]],
    ['hs-b1',1473,1911,[1521,1563,1590,1677,1722,1797,1854]]
  ]){
    const fifth=name==='hs-5',rec=read(name+'.recording'),samples=read(name+'.samples')
    assert.equal(rec.ticks,samples.length)
    assert(rec.ticks>=stop)
    const page=await browser.newPage({viewport:{width:1280,height:720},locale:'zh-CN'})
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
    await page.goto(url.href)
    await page.waitForFunction(()=>window.wushan?.review)
    await page.mouse.move(-16,-16)
    await page.evaluate(async({rec,start})=>{
      document.activeElement?.blur()
      const w=window.wushan
      w.review(rec)
      for(let i=0;i<start-30;i+=800)w.renderSteps(Math.min(800,start-30-i))
      await w.warm()
      for(let j=0;j<9;j++)w.renderSteps(3)
      await w.warm()
    },{rec,start})
    const raw=movie(name+'-raw'),strip=movie(name),frames=[]
    try{
      for(let t=start;t<=stop;t+=3){
        const ref=samples[t-1],cmd=rec.steps.findLast(r=>r.tick<=t&&r.cmd.type==='move')?.cmd
        assert.equal(t,ref.tick)
        const data=await page.evaluate(({pose,fifth,key})=>{
          const w=window.wushan
          w.frameFrom(pose)
          const {fixed,camera,tick,image}=w.renderSteps(3,true)
          const grounded=w.data().state.actor.grounded
          const c=document.createElement('canvas')
          c.width=1280;c.height=796
          const ctx=c.getContext('2d')
          ctx.drawImage(document.querySelector('canvas'),0,0,1280,720)
          ctx.fillStyle='#122125';ctx.fillRect(0,720,1280,76)
          ctx.fillStyle='#f6f5ed';ctx.font='600 26px sans-serif'
          ctx.fillText('华山 13 栋 · '+(fifth?'5F':'B1')+' 回放',32,767)
          ctx.font='25px monospace';ctx.fillStyle='#cad7db'
          ctx.fillText('tick '+tick,321,767)
          ctx.fillText('X '+fixed[0].toFixed(2),508,767)
          ctx.fillText('Y '+fixed[1].toFixed(3)+' m',737,767)
          ctx.font='600 24px sans-serif';ctx.fillStyle=grounded?'#9cdfbb':'#ffc174'
          ctx.fillText(grounded?'接地':'离地',961,767)
          ctx.fillStyle='#f6f5ed';ctx.fillText(key?'W  前进':'松键',1116,767)
          return {fixed,camera,tick,grounded,image,strip:c.toDataURL('image/jpeg',.945)}
        },{pose:camera(fifth,t,ref.p),fifth,key:!!cmd?.forward})
        const {fixed,camera:actual,tick,grounded}=data
        assert.equal(tick,t)
        assert.equal(grounded,!ref.air)
        assert(Math.hypot(...fixed.map((v,j)=>v-ref.p[j]))<.00001,'browser drift at '+tick)
        frames.push({tick,fixed,grounded,camera:actual})
        const jpg=decode(data.image)
        await Promise.all([raw.write(jpg),strip.write(decode(data.strip))])
        if(marks.includes(tick))writeFileSync(dir+'/'+name+'-'+tick+'.jpg',jpg)
      }
    }finally{await Promise.all([raw.done(),strip.done()])}
    writeFileSync(dir+'/'+name+'.frames.json',JSON.stringify({version:rec.version,start,stop,hz:90,fps:30,frames})+'\n')
    console.log(name,start,stop,frames.length,'verified frames')
    await page.close()
  }
  assert.deepEqual(errors,[])
}finally{await browser.close()}

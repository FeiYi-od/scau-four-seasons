// SPDX-License-Identifier: MIT
import {launch,wakeControls} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'
const b=await launch(),dir=process.env.QA_OUT||'local/handset',film=!!process.env.FILM
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','');url.searchParams.set('manualPhone','')
const errors=[],report=[]
try{
 for(const phone of [false,true]){
  const label=phone?'touch':'desktop'
  if(process.argv.length>2&&!process.argv.includes(label))continue
  const page=await b.newPage({viewport:phone?{width:390,height:844}:{width:1360,height:800},
    isMobile:phone,hasTouch:phone,locale:'zh-CN'})
  mkdirSync(dir,{recursive:true})
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,200))})
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan)
  await page.evaluate(()=>window.wushan.warm())
  await page.mouse.move(-20,-20)
  const tick=async n=>page.evaluate(n=>{
    const w=window.wushan
    const {handset,screen,device,paused,tick,camera}=w.renderSteps(n)
    const modal=document.querySelector('#modal')
    return {u:handset,projected:screen.phone,hands:[screen.handL,screen.handR],device,paused,tick,camera,
      opacity:modal.hidden?0:Number(modal.style.getPropertyValue('--lift')),inert:modal.inert}
  },n)
  const toggle=async on=>{
    if(phone&&on)await wakeControls(page,true)
    if(phone)await page.locator(on?'#play [data-action=phone]':'#modal button[data-action=dismiss]').tap()
    else await page.keyboard.press('p')
  }
  for(let i=0;i<30;i++)await tick(3)
  for(const eye of ['third','first']){
    if(eye==='first'){
      if(phone){
        await wakeControls(page,true)
        await page.locator('#play [data-action=camera]').tap()
      }
      else await page.keyboard.press('c')
    }
    const folder=dir+'/'+label+'-'+eye
    mkdirSync(folder,{recursive:true})
    const frames=[],start=await tick(3)
    for(let i=0;i<65;i++){
      if(i===4)await toggle(true)
      if(i===42)await toggle(false)
      const frame=await tick(3)
      frames.push(frame)
      if(i>=4&&i<42){
        assert.equal(frame.tick,start.tick+(i+1)*3)
        assert(!frame.paused)
        if(frame.u<.63)assert.equal(frame.opacity,0)
        if(i>25)assert.equal(frame.opacity,1)
        if(i>25){
          assert.equal(frame.device,eye==='third','only the external view needs a second screen')
          assert.ok(Math.abs(frame.camera.fov-start.camera.fov)<.1)
          const dot=frame.camera.q.reduce((a,v,j)=>a+v*start.camera.q[j],0)
          assert(Math.abs(dot)>.9998,'opening the handset turned the camera')
        }
      }
      if(i>=58)assert(!frame.device&&!frame.paused&&!frame.opacity)
      if(i===10||i===18||i===32||i===48||i===61||film){
        await page.evaluate(()=>document.activeElement?.blur())
        await page.screenshot({path:folder+'/'+String(i).padStart(4,'0')+'.jpg',quality:93})
      }
    }
    if(film){
      const result=spawnSync('ffmpeg',['-v','error','-y','-framerate','30','-i',folder+'/%04d.jpg','-c:v','libx264','-preset','fast','-pix_fmt','yuv420p','-crf','16','-movflags','+faststart',folder+'.mp4'],{encoding:'utf8'})
      assert.equal(result.status,0,result.stderr)
    }
    const speeds=frames.slice(5,25).map((f,i)=>{
      const q=f.camera.q,before=frames[i+4].camera.q
      const cos=Math.abs(q.reduce((sum,v,k)=>sum+v*before[k],0))
      return 2*Math.acos(Math.min(1,cos))*180/Math.PI*30
    })
    // A near-vertical aim at the wrist used to snap the view by 18° in
    // a single 30 Hz frame. Verify a natural starting gaze on both lenses.
    const peak=Math.max(...speeds)
    assert(peak<305,label+' '+eye+' deg/s '+peak)
    report.push({label,eye,frames,peak})
    console.log(label,eye,'draw',frames.findIndex(f=>f.device),'display',frames.findIndex(f=>f.opacity>0),'aim',frames[36].projected)
  }
  if(!phone){
    await toggle(true);await tick(9);const a=await tick(9)
    await toggle(false);const c=await tick(2)
    await toggle(true);const d=await tick(2)
    assert(c.u<a.u&&d.u>c.u&&d.u<a.u+.01)
    await toggle(false);for(let i=0;i<12;i++)await tick(3)
    await page.emulateMedia({reducedMotion:'reduce'})
    await toggle(true);assert.equal((await tick(0)).opacity,1)
    await toggle(false);assert.equal((await tick(0)).u,0)
  }
  assert.deepEqual(errors,[])
  await page.close()
 }
}finally{
 writeFileSync(dir+'/handset.json',JSON.stringify({errors,report},null,2))
 await b.close()
}

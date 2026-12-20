// SPDX-License-Identifier: MIT
// Magnified witness camera. No changes to the rig, animation or simulation.
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {mkdirSync,writeFileSync} from 'node:fs'
import {launch} from '../chrome.mjs'
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.searchParams.set('manualPhone','')
const dir=process.env.QA_OUT||'local/pocket'
mkdirSync(dir,{recursive:true})
const b=await launch()
try{
  const p=await b.newPage({viewport:{width:1320,height:840}}),errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,140))})
  await p.goto(url.href);await p.mouse.move(-14,-14)
  await p.waitForFunction(()=>window.wushan)
  const camera=await p.evaluate(async()=>{
    const w=window.wushan
    await w.warm()
    for(let i=0;i<40;i++)w.renderSteps(3)
    const a=w.renderSteps(1),[x,y,z]=a.joints.hip,theta=a.bearing.hip
    const pos=(u,v,h)=>[x+Math.cos(theta)*u+Math.sin(theta)*h,y+v,z+Math.cos(theta)*h-Math.sin(theta)*u]
    const pose={eye:pos(-.946,.196,-.855),target:pos(-.122,.272,-.169),fov:54}
    w.frameFrom(pose)
    return pose
  })
  const samples=[]
  for(let i=0;i<=126;i++){
    if(i===6||i===74)await p.keyboard.press('p')
    const shot=await p.evaluate(()=>{
      const a=window.wushan.renderSteps(1,true)
      return {tick:a.tick,hand:a.joints.handL,phone:a.joints.phone,hip:a.joints.hip,u:a.handset,device:a.device,image:a.image}
    })
    const {image,...rest}=shot
    samples.push(rest)
    writeFileSync(dir+'/'+String(i).padStart(4,'0')+'.jpg',Buffer.from(image.split(',')[1],'base64'))
  }
  assert.equal(errors.length,0,errors.join('\n'))
  assert(samples.every((f,i)=>f.tick===samples[0].tick+i),'phone interrupted the 90 Hz world')
  assert(!samples[8].device&&samples[73].u===1&&!samples[126].device)
  writeFileSync(dir+'/rig.json',JSON.stringify({camera,samples}))
  if(process.env.FILM){
    for(const rate of [90,30]){
      const clip=spawnSync('ffmpeg',['-v','error','-y','-framerate',String(rate),'-i',dir+'/%04d.jpg','-c:v','libx264','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',dir+'/pocket-'+rate+'.mp4'],{encoding:'utf8'})
      assert.equal(clip.status,0,clip.stderr)
    }
  }
  console.log(samples.length,'frames',JSON.stringify(camera))
}finally{await b.close()}

// SPDX-License-Identifier: MIT
// Three views of the same real 90 Hz walk. No camera movement is fed back
// into the player. Every image and joint reading comes from a live tick.
// WUSHAN_URL=http://127.0.0.1:4187/ FILM=1 node scripts/qa/stride-views.mjs
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import assert from 'node:assert/strict'

const out=process.env.QA_OUT??'local/runs/stride-views'
const film=process.env.FILM==='1'
const url=new URL(process.env.WUSHAN_URL??'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
url.hash='court'
mkdirSync(out,{recursive:true})
const browser=await launch()
const page=await browser.newPage({viewport:{width:560,height:736},locale:'zh-CN'})
const angles=[Math.PI,Math.PI/2,0]
const errors=[],rows=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('console',e=>{if(e.type()==='error')errors.push(e.text().slice(0,350))})
const encoder=film?spawn('ffmpeg',['-hide_banner','-nostdin','-loglevel','error','-y',
  '-f','image2pipe','-framerate','90','-vcodec','mjpeg','-i','pipe:0','-an',
  '-vf','tile=layout=3x1:nb_frames=3','-c:v','libx264','-crf','16','-pix_fmt','yuv420p',
  '-preset','veryfast','-movflags','+faststart',out+'/three-views.mp4'],{stdio:['pipe','ignore','inherit']}):null
const encoded=encoder&&once(encoder,'exit')
const move=async(forward=0,right=0,orient='view',sprint=false)=>{
  await page.evaluate(cmd=>window.wushan.command(cmd),{type:'move',forward,right,orient,sprint})
}
async function take(name,frames,forward=0,right=0,pace=.5,orient='view'){
  const scale=(pace==='sprint'?1:pace)/Math.max(1,Math.hypot(forward,right))
  await move(forward*scale,right*scale,orient,pace==='sprint')
  const start=rows.length
  for(let i=0;i<frames;i++){
    const still=i%8===0||i===frames-1
    const {images,...row}=await page.evaluate(([angles,show])=>{
      const w=window.wushan
      const shots=(show?angles:[angles[0]]).map((angle,i)=>w.renderSteps(i?0:3,show,{angle,radius:2.6,height:.105}))
      const {joints,soles,bearing,tick,root}=shots[0]
      const actor=w.data().state.actor
      const delta=shots.reduce((gap,shot)=>Math.max(gap,...Object.keys(joints).map(k=>
        Math.hypot(...shot.joints[k].map((v,a)=>v-joints[k][a])))),0)
      return {joints,soles,bearing,tick,root,delta,stride:actor.stride,speed:Math.hypot(actor.v[0],actor.v[2]),
        heading:actor.facing.yaw,yaw:actor.yaw,images:show?shots.map(s=>s.image):[]}
    },[angles,still||film])
    rows.push({name,i,...row})
    for(const [j,jpg] of images.entries()){
      const data=Buffer.from(jpg.split(',')[1],'base64')
      if(still)writeFileSync(out+'/'+name+'-'+i+'-'+j+'.jpg',data)
      if(encoder&&!encoder.stdin.write(data))await once(encoder.stdin,'drain')
    }
  }
  const group=rows.slice(start)
  const last=group.at(-1)
  if(forward||right)assert(last.speed>.8,name+' did not reach the stride')
  else assert(last.speed<.01,name+' did not stop')
  console.log(name,'speed',group.at(-1).speed.toFixed(2),'frame drift mm',
    (Math.max(...group.map(r=>r.delta))*1000).toFixed(2))
}
try{
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-64,-64)
  await page.evaluate(async()=>{
    document.activeElement?.blur()
    const w=window.wushan
    w.command({type:'look',yaw:0,pitch:-.052})
    w.renderSteps(15);await w.warm()
    for(let i=0;i<20;i++)w.renderSteps(6)
  })
  // Reach the centre by walking instead of moving the spawn or teleporting.
  await move(-1)
  await page.evaluate(()=>{for(let i=0;i<54;i++)window.wushan.renderSteps(6)})
  await move()
  await page.evaluate(()=>{for(let i=0;i<12;i++)window.wushan.renderSteps(6)})
  await take('stand',105)
  await take('forward',70,1)
  await take('backward',70,-1)
  await take('settle',20)
  await take('left',56,0,-1)
  await take('right',56,0,1)
  await take('stop',23)
  await take('left-up',48,1,-1)
  await take('right-up',48,1,1)
  await take('right-back',48,-1,1)
  await take('left-back',48,-1,-1)
  await take('load',18)
  await take('jog',46,1,0,1,'travel')
  await take('sprint',29,1,0,'sprint','travel')
  await take('reverse',68,-1,0,1,'travel')
  await take('brake',38)
  await take('turn',44,0,1,.5,'travel')
  await take('rest',28)
  assert.deepEqual(errors,[])
  assert(rows.every(r=>r.yaw===0),'camera influenced character state')
  assert(rows.every(r=>r.delta<1e-6),'same tick produced different review poses')
}finally{
  writeFileSync(out+'/tracks.json',JSON.stringify(rows))
  if(encoder)encoder.stdin.end()
  await browser.close()
  if(encoded)assert.equal((await encoded)[0],0)
}

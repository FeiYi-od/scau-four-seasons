// SPDX-License-Identifier: MIT
// Reproducible third-person contact and gesture footage. No animation
// override: drive the game, three physics ticks per captured frame.
import {launch,settleCapture} from '../../chrome.mjs'
import {once} from 'node:events'
import {spawn} from 'node:child_process'
import {mkdirSync,writeFileSync,readFileSync,existsSync} from 'node:fs'
import assert from 'node:assert/strict'
const folder=process.argv[2],probe=process.argv.includes('--probe')
assert(folder&&!existsSync(folder),'Pass a fresh directory path')
mkdirSync(folder,{recursive:true})
const cast=JSON.parse(readFileSync('content/packs/campus.people.json','utf8')).entities
const location=id=>cast.find(e=>e.id===id).p
const dest=folder+'/campus.mp4'
assert(!existsSync(dest))
const browser=await launch()
const movie=probe?null:spawn('ffmpeg',['-n','-hide_banner','-loglevel','error','-f','image2pipe','-vcodec','mjpeg','-r','30','-i','-','-an',
  '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
  '-c:v','libx264','-preset','fast','-crf','16','-movflags','+faststart','-colorspace','bt709',
  '-color_primaries','bt709','-color_trc','bt709',dest],{stdio:['pipe','ignore','inherit']})
const finished=movie?once(movie,'close'):null,trace=[],errors=[]
try{
 const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
 url.search='?capture&manualPhone&quality=clear&character=cen'
 let page
 const move=(forward=0,right=0,sprint=false)=>({type:'move',forward,right,sprint,orient:sprint?'travel':'view'})
 const crouch=low=>({type:'crouch',low})
 async function load(place){
   if(page)await page.close()
   url.hash=place
   page=await browser.newPage({viewport:{width:1920,height:1080},deviceScaleFactor:1,locale:'zh-CN'})
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,190))})
   await page.goto(url.href)
   await page.waitForFunction(()=>window.wushan?.renderSteps,null,{timeout:50000})
   await page.mouse.move(-40,-40)
   await page.evaluate(()=>document.activeElement?.blur())
   await settleCapture(page)
   await page.evaluate(async()=>{const w=window.wushan;w.renderSteps(2);await w.warm();w.renderSteps(0)})
 }
 async function frame(id,shots,options={}){
  for(let i=0;i<shots;i++){
    const sample=i===0||i===shots-1||i===Math.round(shots*.4)||i===Math.round(shots*.72)
    const f=await page.evaluate(({t,i,options})=>{
     const w=window.wushan
     if(i===0)for(const cmd of options.cmd??[])w.command(cmd)
     if(options.orbit){
       const {a,b,r,h}=options.orbit
       const cam={angle:a+(b-a)*t,radius:r,height:h}
       const f=w.renderSteps(3,false,cam)
       return {tick:f.tick,p:f.fixed,floor:f.soles.map(s=>s.clearance),legs:[f.screen.footL,f.screen.footR],hip:f.joints.hip,hand:f.joints.handR}
     }
     if(options.witness){
       const {at,yaw,offset,r,h,focus,fov}=options.witness,a=yaw+offset
       w.frameFrom({eye:[at[0]-r*Math.sin(a),at[1]+h,at[2]-r*Math.cos(a)],target:[at[0],at[1]+focus,at[2]],fov})
     }else w.frameFrom(null)
     const f=w.renderSteps(3),people=w.residents()
     return {tick:f.tick,p:f.fixed,resident:people.reply?.id,walk:people.intro?.walk}
    },{t:i/(shots-1),i,options})
    assert(!trace.length||id!==trace.at(-1).id||trace.at(-1).tick===f.tick-3)
    if(f.legs)for(const leg of f.legs)assert(leg.slice(0,2).every(x=>Math.abs(x)<1),id+' foot outside camera')
    trace.push({id,i,...f})
    if(probe&&!sample)continue
    const jpeg=await page.screenshot({type:'jpeg',quality:96,animations:'disabled'})
    if(sample)writeFileSync(folder+'/'+id+'-'+i+'.jpg',jpeg)
    if(movie&&!movie.stdin.write(jpeg))await once(movie.stdin,'drain')
  }
  console.log(id,shots,trace.at(-1).tick)
 }
 await load('dorm')
 const where=await page.evaluate(()=>window.wushan.data().state.actor.p)
 const bearing=(p,other)=>Math.atan2(p[0]-other[0],p[2]-other[2])
 const at=location('town.lin'),yaw=bearing(at,where)
 await frame('01-invite',43,{witness:{at,yaw,offset:.125,r:2.43,h:1.43,focus:1.22,fov:37}})
 await page.locator('#community .join').click()
 await page.mouse.move(-40,-40)
 await page.evaluate(()=>document.activeElement?.blur())
 await frame('02-go',63)
 await load('portrait')
 const pt=await page.evaluate(()=>window.wushan.renderSteps(20).fixed),face=location('town.qiao')
 assert(Math.hypot(...pt.map((v,i)=>v-face[i]))<2.5,'Qiao outside greeting range')
 await frame('03-talk',133,{witness:{at:face,yaw:bearing(face,pt),offset:-.421,r:1.76,h:1.52,focus:1.19,fov:40},cmd:[{type:'talk',id:'town.qiao'}]})
 await load('court')
 await page.evaluate(async()=>{
   const w=window.wushan
   w.command({type:'cycle',pace:'paused'});w.command({type:'time',hour:14})
   w.command({type:'visit',p:[150.45,.112,549.32],yaw:0,pitch:-.15})
   w.renderSteps(40);await w.warm()
 })
 await settleCapture(page)
 const cam=(a,b=a,r=2.87,h=.05)=>({a,b,r,h})
 await frame('04-down',30,{cmd:[crouch(true)],orbit:cam(1.54)})
 await frame('05-step',80,{cmd:[move(1)],orbit:cam(1.54)})
 await frame('06-back',69,{cmd:[move(-1)],orbit:cam(1.54)})
 await frame('07-left',56,{cmd:[move(0,-1)],orbit:cam(3.11,3.11,2.93)})
 await frame('08-right',62,{cmd:[move(0,1)],orbit:cam(3.11,3.11,2.93)})
 await frame('09-angle',59,{cmd:[move(.71,-.71)],orbit:cam(-.24,-.68,3.02)})
 // Keep the camera fixed across these two cuts so the planted foot is visible.
 await frame('10-run',38,{cmd:[move(1,0,true)],orbit:cam(-.68,-1.02,3.08)})
 await frame('11-cut',44,{cmd:[move(0,1,true)],orbit:cam(-1.02,-1.02,3.08)})
 await frame('12-pivot',42,{cmd:[move(-.71,-.71,true)],orbit:cam(-1.02,-1.02,3.08)})
 await frame('13-stop',20,{cmd:[move()],orbit:cam(-1.02,-1.02,3.08)})
 await frame('14-up',28,{cmd:[crouch(false)],orbit:cam(-1.02,-1.02,3.08)})
 assert(trace.some(f=>f.id==='01-invite'&&f.resident==='town.lin'))
 assert(trace.some(f=>f.id==='03-talk'&&f.resident==='town.qiao'))
 const steps=trace.filter(f=>f.id==='05-step')
 assert(Math.hypot(...steps.at(-1).p.map((x,k)=>x-steps[0].p[k]))>2.8)
 writeFileSync(folder+'/trace.json',JSON.stringify(trace))
 assert.deepEqual(errors,[])
}finally{
 movie?.stdin.end()
 await browser.close()
 if(errors.length)console.error(errors.slice(0,9))
 if(finished)assert.equal((await finished)[0],0)
}

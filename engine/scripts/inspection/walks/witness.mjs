// SPDX-License-Identifier: MIT
// Normal follow camera. Real keyboard and emulated touch events. Loopback only.
import {launch,wakeControls} from '../../chrome.mjs'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import assert from 'node:assert/strict'

const server='http://127.0.0.1:'+(process.env.PORT||'4344')
const cases=JSON.parse(readFileSync(new URL(process.env.EDGES==='1'?'./edges.json':'./cases.json',import.meta.url),'utf8'))
for(const name of process.argv.slice(2))assert(cases.some(c=>c.name===name),'unknown case '+name)
const out=(process.env.QA_OUT||'local/xy-walks')+'/witness',errors=[]
if(!/^http:\/\/127\.0\.0\.1:\d+$/.test(server))throw Error('Expected a local numeric port')
const browser=await launch()
try{
for(const touch of (process.env.MODE?[process.env.MODE==='touch']:[false,true])){
 const viewport=touch?{width:844,height:390}:{width:1152,height:648}
 const page=await browser.newPage({viewport,isMobile:touch,hasTouch:touch,locale:'zh-CN'})
 await page.route('**/*',route=>new URL(route.request().url()).origin===server?route.continue():route.abort())
 page.setDefaultTimeout(120000)
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text().slice(0,180))}})
 const cdp=touch?await page.context().newCDPSession(page):null
 for(const cfg of cases){
  if(process.argv.length>2&&!process.argv.slice(2).includes(cfg.name))continue
  await page.goto(server+'/?capture&sample='+encodeURIComponent(cfg.name))
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  const dir=out+'/'+cfg.name+'/'+(touch?'touch':'desktop')
  mkdirSync(dir,{recursive:true})
  await page.mouse.move(-20,-20)
  const first=await page.evaluate(async({place,yaw,pitch})=>{
   document.activeElement?.blur()
   const w=window.wushan
   const send=(cmd,n=4)=>{w.command(cmd);w.renderSteps(n)}
   send({type:'cycle',pace:'paused'});send({type:'weather',mode:'clear',seconds:.1});send({type:'time',hour:15.5})
   send({type:'travel',id:place},46);send({type:'look',yaw:yaw*Math.PI/180,pitch},24)
   await w.warm()
   for(let i=0;i<8;i++)w.renderSteps(8)
   return {version:w.data().version,tick:w.data().state.tick,actor:w.data().state.actor}
  },cfg)
  if(touch)await wakeControls(page,true)
  await page.evaluate(()=>document.activeElement?.blur())
  if(touch){
   const {x,y,width,height}=await page.locator('#stick').boundingBox()
   const p={x:x+width/2,y:y+height/2,id:1}
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p]})
   await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,y:p.y-width*.34*.84}]})
  }else await page.keyboard.down('KeyW')
  const record=[],dt=3
  let at=0
  for(let i=cfg.begin;i<=cfg.end;i+=dt){
   const row=await page.evaluate(n=>{
    const w=window.wushan
    while(n>300){w.renderSteps(300);n-=300}
    const v=w.renderSteps(n,true),a=w.data().state.actor
    return {image:v.image,tick:v.tick,p:a.p,v:a.v,grounded:a.grounded,wet:!!a.water,motion:a.motion,cam:v.camera}
   },i-at)
   assert(row.motion.forward>.95&&!row.motion.sprint,JSON.stringify(row.motion))
   const index=String(record.length).padStart(4,'0')+'.jpg'
   writeFileSync(dir+'/'+index,Buffer.from(row.image.split(',')[1],'base64'))
   delete row.image
   record.push({index,i,...row});at=i
  }
  if(touch)await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  else await page.keyboard.up('KeyW')
  const events=await page.evaluate(first=>{
   const w=window.wushan
   w.renderSteps(45)
   return w.events().events.filter(e=>e.tick>first&&/^(actor\.(landed|blocked|recovered|travelled)|command.rejected|water.entered)$/.test(e.type))
  },first.tick)
  writeFileSync(dir+'/evidence.json',JSON.stringify({cfg,viewport,first,record,events,errors},null,1))
  console.log(dir,record[0].p.map(x=>+x.toFixed(3)),record.at(-1).p.map(x=>+x.toFixed(3)),events.map(e=>[e.tick-first.tick,e.type,e.target]))
  assert.deepEqual(errors,[])
  assert(!events.some(e=>e.type==='actor.travelled'||e.type==='actor.recovered'))
  if(!process.env.NO_FILM){
   const r=spawnSync('ffmpeg',['-v','error','-y','-framerate',String(90/dt),'-i',dir+'/%04d.jpg','-an','-c:v','libx264','-threads','3','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',dir+'/walk.mp4'],{stdio:'inherit'})
   assert.equal(r.status,0)
  }
 }
 await page.close()
}
}finally{await browser.close()}

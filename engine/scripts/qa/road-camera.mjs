// SPDX-License-Identifier: MIT
// Strictly loopback. Read the normal simulation recording on its own version.
import {launch} from '../chrome.mjs'
import {spawnSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const folder=process.env.QA_OUT||'local/road-camera'
const source=process.env.SOURCE||'local/road-shoulder'
const site='http://127.0.0.1:'+Number(process.env.PORT||4383)
const panel=process.env.MODE==='panel'
const cases=process.argv.slice(2)
if(!cases.length)cases.push('nside:blue','nside')
const browser=await launch(),errors=[]
try{
for(const mobile of process.env.MODE?[process.env.MODE==='touch']:[false,true]){
 const viewport=panel?{width:960,height:996}:mobile?{width:844,height:390}:{width:1152,height:648}
 const page=await browser.newPage({viewport,deviceScaleFactor:1,isMobile:mobile,hasTouch:mobile})
 page.on('pageerror',e=>errors.push(String(e)))
 page.on('console',q=>{if(q.type()==='error'||/GL_INVALID|WebGL.*(?:error|lost)/i.test(q.text()))errors.push(q.text().slice(0,600))})
 await page.route('**/*',r=>new URL(r.request().url()).origin===site?r.continue():r.abort())
 page.setDefaultTimeout(180000)
 for(const id of cases){
  assert.match(id,/^nside(?::blue)?$/)
  const prefix='xy.street:'+id,key=prefix.replaceAll(':','-')
  const dst=folder+'/'+key+'/'+(panel?'panel':mobile?'touch':'desktop')
  mkdirSync(dst,{recursive:true})
  const rec=JSON.parse(readFileSync(source+'/pathing-'+key+'.recording.json','utf8'))
  const trace=JSON.parse(readFileSync(source+'/'+prefix+'.json','utf8'))
  assert.equal(rec.steps.filter(s=>s.cmd.type==='travel').length,1)
  const ride=id.includes(':')
  const departure=trace.summary?.entry??trace.history.find(t=>t.stage==='test')?.tick-1
  const start=Math.ceil((departure+(ride?panel?1:79:235))/3)*3
  const end=start+(ride?panel?660:546:486)
  assert.ok(start>135&&end<=rec.ticks,'insufficient recorded ticks')
  await page.goto(site+'/?capture')
  await page.waitForFunction(()=>window.wushan?.review)
  await page.mouse.move(-10,-10)
  const first=await page.evaluate(async({rec,start})=>{
   document.activeElement?.blur()
   const w=window.wushan
   const version=w.data().version
   if(rec.version!==version)throw Error('Recording version '+rec.version+' != '+version)
   const playback=w.review(rec)
   let tick=0
   while(tick<start-135){
    const delta=Math.min(630,start-135-tick)
    tick+=delta;w.renderSteps(delta)
   }
   await w.warm()
   for(let i=0;i<15;i++)w.renderSteps(9)
   await w.warm()
   return {playback,version,tick:w.renderSteps(0).tick}
  },{rec,start})
  assert.equal(first.tick,start)
  const rows=[]
  for(let tick=start;tick<=end;tick+=3){
   const item=await page.evaluate(n=>{
    const w=window.wushan
    const {fixed,root,camera,tick,image,metrics}=w.renderSteps(n,true)
    return {fixed,root,camera,tick,image,errors:metrics.campus.errors}
   },tick===start?0:3)
   const expected=trace.history.find(t=>t.tick===tick)?.p
   assert.deepEqual(item.errors,[])
   assert.equal(item.tick,tick)
   assert.ok(expected)
   assert(Math.hypot(...expected.map((x,j)=>x-item.fixed[j]))<.001,'position drift '+tick)
   const filename=String(rows.length).padStart(4,'0')+'.jpg'
   writeFileSync(dst+'/'+filename,Buffer.from(item.image.split(',')[1],'base64'))
   delete item.image
   rows.push({filename,...item})
  }
  writeFileSync(dst+'/trace.json',JSON.stringify({viewport,first,rows,errors},null,1))
  console.log(dst,rows.length,rows[0].fixed,rows.at(-1).fixed)
  assert.deepEqual(errors,[])
  if(panel)continue
  const r=spawnSync('ffmpeg',['-v','error','-n','-framerate','30','-i',dst+'/%04d.jpg','-an','-c:v','libx264','-threads','2','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart',dst+'/follow.mp4'],{stdio:'inherit'})
  assert.equal(r.status,0)
 }
 await page.close()
}
}finally{await browser.close()}

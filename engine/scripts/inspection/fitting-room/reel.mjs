// SPDX-License-Identifier: MIT
// Record deterministic animation at the actual fixed camera ticks, regardless
// of local GPU speed. All pixels come from the same playable fitting room.
import {launch} from '../../chrome.mjs'
import {pathToFileURL} from 'node:url'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {existsSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const [html,target]=process.argv.slice(2)
if(!html||!target||existsSync(target))throw Error('Expected a fitting room HTML and a fresh .mp4 path')
const motion=process.argv.includes('--motion')
const fps=motion?60:30,shots=process.env.QA_OUT
if(shots)mkdirSync(shots,{recursive:true})
const chrome=await launch()
const movie=spawn('ffmpeg',['-n','-hide_banner','-loglevel','error',
  '-f','image2pipe','-vcodec','mjpeg','-r',String(fps),'-i','-','-an',
  '-vf','scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
  '-c:v','libx264','-preset','fast','-crf','15','-movflags','+faststart','-colorspace','bt709',
  '-color_primaries','bt709','-color_trc','bt709',target],{stdio:['pipe','ignore','inherit']})
const finished=once(movie,'close')
movie.stdin.on('error',e=>console.error(e.message))
const frameCount=[],issues=[]
try{
  const page=await chrome.newPage({viewport:{width:1920,height:1080},locale:'zh-CN',reducedMotion:'reduce'})
  const url=pathToFileURL(html)
  url.search='qa'
  page.on('pageerror',e=>issues.push(e.message))
  page.on('console',msg=>{if(msg.type()==='error')issues.push(msg.text().slice(0,180))})
  await page.goto(url.href)
  await page.waitForFunction(()=>!!window.fitting)
  await page.mouse.move(-20,-20)
  if(motion){
    const {motionSequence}=await import('./motion.mjs')
    await motionSequence(page,fps,async(frame,name)=>{
      if(shots&&name)writeFileSync(join(shots,name+'.jpg'),frame,{flag:'wx'})
      if(!movie.stdin.write(frame))await once(movie.stdin,'drain')
      frameCount.push(1)
    },process.argv.includes('--probe'))
  }else await wardrobe(page)
  assert.deepEqual(issues,[])
}finally{
  movie.stdin.end()
  await chrome.close()
  const [status]=await finished
  assert.equal(status,0)
}
console.log({frames:frameCount.reduce((a,b)=>a+b,0),fps})

async function wardrobe(page){
  await page.addStyleTag({content:`
    .track,.top-actions,#motion,#way{display:none!important}
    header,#names,#looks,#credits{transform-origin:top left}
    header{transform:scale(1.22);top:5%} #credits{transform:scale(1.35);bottom:6%}
    #names{transform:translateY(-36%) scale(1.2)}
    #looks{transform-origin:center right;transform:translateY(-40%) scale(1.27)}
    *{transition:none!important}
  `})
  const ids=await page.locator('[data-person]').evaluateAll(els=>els.map(o=>o.dataset.person))
  for(const [n,id] of ids.entries()){
    await page.locator('[data-person="'+id+'"]').evaluate(b=>b.click())
    await page.waitForFunction(id=>window.fitting.inspect().id===id&&document.getElementById('load').hidden,id)
    await page.evaluate(async()=>{
      await Promise.all([...document.images].map(img=>img.decode()))
      await document.fonts.ready;document.activeElement?.blur()
    })
    const direction=n%2===0?1:-1
    const shotsForPerson=[
      {frames:69,action:0,start:.47,yaw:[-.39,.16],zoom:[.995,.92]},
      {frames:105,action:1,start:.07,yaw:[.29,-.28],zoom:[.61,.34],change:51},
      {frames:66,action:n%3===1?5:4,start:n%3===1?.2:.52,yaw:[1.37,.46],zoom:[0,.1]}
    ]
    const stable=await page.evaluate(()=>window.fitting.inspect())
    for(const [shot,q] of shotsForPerson.entries()){
      for(let i=0;i<q.frames;i++){
        const u=i/(q.frames-1),t=u*u*(3-2*u)*.42+u*.58
        const lerp=([a,b])=>a+(b-a)*t
        const check=await page.evaluate(({dt,start,action,yaw,zoom,change})=>{
          const f=window.fitting
          if(!dt)f.seek(action,start)
          else f.advance(dt)
          if(change)f.wear(1)
          f.view(yaw,zoom,.036)
          const {geometry,head,skeleton,active}=f.inspect()
          return {geometry,head,skeleton,active}
        },{dt:i?1/fps:0,start:q.start,action:q.action,yaw:direction*lerp(q.yaw),zoom:lerp(q.zoom),change:i===q.change})
        for(const key of ['geometry','head','skeleton'])assert.equal(check[key],stable[key])
        assert.equal(check.active.filter(Boolean).length,1)
        assert.equal(check.active[shot===2||i>=q.change?1:0],true)
        const frame=await page.screenshot({type:'jpeg',quality:96,animations:'disabled'})
        if(shots&&[0,Math.floor(q.frames/2),q.frames-1,50,51].includes(i))
          writeFileSync(join(shots,id+'-'+shot+'-'+i+'.jpg'),frame,{flag:'wx'})
        if(!movie.stdin.write(frame))await once(movie.stdin,'drain')
      }
      frameCount.push(q.frames)
      console.log(id,shot,q.frames)
    }
  }
}

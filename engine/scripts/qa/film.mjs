// SPDX-License-Identifier: MIT
// Render genuine WebGL frames at a fixed simulation cadence. Wall processing
// time is reported separately and must never be mistaken for interactive FPS.
import {launch} from '../chrome.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
import {resolve} from 'node:path'
export async function film(name,{mobile=false,hud=false,record,task}){
  const out=process.env.QA_OUT||'local/film'
  const dir=resolve(out,name),start=Date.now(),frames=[],errors=[]
  mkdirSync(dir,{recursive:true})
  const headless=await launch()
  const size=mobile?{width:844,height:390}:{width:1280,height:720}
  const p=await headless.newPage({viewport:size,isMobile:mobile,hasTouch:mobile,locale:'zh-CN',deviceScaleFactor:mobile?1:1.1112})
  const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
  const fps=+(process.env.FPS||15),sample=90/fps
  assert(Number.isSafeInteger(sample))
  url.searchParams.set('capture','')
  p.setDefaultTimeout(120000)
  p.on('pageerror',e=>{errors.push(String(e));console.error(String(e))})
  p.on('console',e=>{if(e.type()==='error'){errors.push(e.text().slice(0,510));console.log('GL',errors.at(-1))}})
  const log=(...a)=>console.log(name,((Date.now()-start)/1000).toFixed(2),...a)
  const save=(file,value)=>writeFileSync(dir+'/'+file+'.json',JSON.stringify(value))
  const shot=async label=>{await p.screenshot({path:dir+'/'+label+'.jpg',quality:94,animations:'disabled'})}
  let tick=0,rendered=0
  const progress=async(count,label,orbit,saveFrame=true)=>{
    const row=await p.evaluate(([n,orb,webgl])=>{
      const api=window.wushan,r=api.renderSteps(n,webgl,orb)
      const {state:s,objects}=api.data(),a=s.actor
      const id=a.riding||a.transition?.host||a.destination
      return {...r,place:document.querySelector('#place h2')?.textContent,actor:a,vehicles:s.vehicles,points:s.points,
        focus:id&&objects[id]?.p,holding:a.held&&objects[a.held]?.p}
    },[count,orbit,!hud&&saveFrame])
    if(count&&row.tick!==tick+count)throw Error('Clock drift '+tick+'+'+count+' -> '+row.tick)
    tick=row.tick
    assert.equal(row.metrics.campus?.errors?.length??0,0)
    if(saveFrame){
      const filename=String(rendered++).padStart(5,'0')+'.jpg'
      if(hud)await p.screenshot({path:dir+'/'+filename,quality:93})
      else writeFileSync(dir+'/'+filename,Buffer.from(row.image.split(',')[1],'base64'))
      delete row.image
      frames.push({label,filename,ms:Date.now()-start,advance:count,...row})
      if(frames.length%12===1){
        log(label,tick,'frame',frames.length,row.actor.p.map(x=>+x.toFixed(2)),row.metrics.triangles)
        save('progress',{name,fps,tick,rendered,errors})
      }
    }
    if(errors.length)throw Error(errors[0])
    return row
  }
  try{
    await p.goto(url.href)
    await p.waitForFunction(()=>window.wushan?.review)
    const init=Date.now()-start
    const info=await p.evaluate(log=>{
      const api=window.wushan
      if(log)api.review(log)
      const s=api.data()
      return {build:s.version,tick:s.state.tick}
    },record||null)
    tick=info.tick
    log('ready',info)
    const result=await task({p,progress,shot,save,log,sample,frames})
    const evidence=await p.evaluate(()=>({history:wushan.events(0),recording:wushan.record(),snapshot:wushan.data()}))
    save('history',evidence.history);save('recording',evidence.recording);save('final',evidence.snapshot)
    assert(!evidence.recording.steps.some(x=>x.origin==='debug'))
    save('frames',{fps,init,info,size,hud,mobile,elapsedMs:Date.now()-start,errors,frames,result})
    assert.deepEqual(errors,[])
    if(rendered>0){
      execFileSync('ffmpeg',['-y','-loglevel','error','-framerate',String(fps),'-i',dir+'/%05d.jpg','-frames:v',String(rendered),
        '-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','medium','-pix_fmt','yuv420p','-crf','17','-movflags','+faststart',resolve(out,name+'.mp4')])
      log('encoded',rendered,fps)
    }
    log('PASS',JSON.stringify(result))
  }catch(e){
    log('failed',e.message)
    save('failure',{message:e.message,errors,frames})
    try{await shot('failed');save('state',await p.evaluate(()=>({s:wushan.data(),e:wushan.events(0)})))}catch{}
    throw e
  }finally{await headless.close()}
}
export function read(path){return JSON.parse(readFileSync(path,'utf8'))}

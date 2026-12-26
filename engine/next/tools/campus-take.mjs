// SPDX-License-Identifier: MIT
// Browser-only instrumentation. Rendered height, joints and hand contacts
// are read back each animation frame. Only ordinary keys, pointer events
// and campus arrival links may change the action being checked.
import {launch} from './browser.mjs'
import {writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

export async function campusTake(routes,run){
 const browser=await launch(),results=[],errors=[]
 const film=!!process.env.FILM
 const root=process.env.OUTPUT??'local/v15'
 mkdirSync(root,{recursive:true})
 try{
 for(const [name,address,handheld] of routes){
   const viewport=handheld==='tall'?{width:402,height:874}:handheld?{width:874,height:402}:{width:1280,height:720}
   const p=await browser.newPage({viewport,hasTouch:!!handheld,isMobile:!!handheld,deviceScaleFactor:handheld?2:1})
   const k=p.keyboard,m=p.mouse,c=await p.context().newCDPSession(p)
   const url=process.env.BASE+'?qa&movement=1#here_'+address+'_0_600'
   const events=[],issues=[]
   const wait=(f,v,timeout=10000)=>p.waitForFunction(f,v,{timeout})
   const delay=ms=>p.waitForTimeout(ms)
   const capture=async tag=>{
     await m.move(-6,-4)
     const value=await p.evaluate(()=>window.readTake())
     events.push({...value,tag})
     if(!film)await p.screenshot({path:join(root,name+'-'+tag+'.jpg'),quality:95})
     console.log(name,tag,(value.time/60).toFixed(2),value.p.map(n=>+n.toFixed(3)).join(' '),value.route??'-',value.holding??'-',value.hand??'-',value.water?.depth.toFixed(2)??'-',+value.swim.toFixed(2),value.hint,JSON.stringify(value.labels))
     return value
   }
   const el=key=>p.locator('#touch-buttons [data-action="'+key+'"],#touch-buttons [data-hold="'+key+'"]').first()
   const touch=(type,...touchPoints)=>c.send('Input.dispatchTouchEvent',{type,touchPoints})
   const point=async(loc,id)=>{
     const q=await loc.boundingBox({timeout:2600})
     assert(q)
     return {x:q.x+q.width/2,y:q.y+q.height/2,id}
   }
   const stick=async(dx=0,dy=0)=>{
     const a=await point(p.locator('#stick'),1)
     await touch('touchStart',a)
     await touch('touchMove',{...a,x:a.x+dx,y:a.y+dy})
   }
   const heading=async(angle,steps=1,ms=0,dy=0)=>{
     const yaw=await p.evaluate(()=>wushanNext.input.yaw)
     const dx=Math.atan2(Math.sin(yaw-angle),Math.cos(yaw-angle))/.00345
     const origin=dx<0?1110:160
     await m.move(origin,330);await m.down({button:'middle'})
     for(let i=1;i<=steps;i++){
       const x=(1-Math.cos(i*Math.PI/steps))*.5
       await m.move(origin+x*dx,330+x*dy)
       if(ms)await delay(ms/steps)
     }
     await m.up({button:'middle'});await m.move(-5,-5)
   }
   p.on('pageerror',e=>issues.push(e.message))
   p.on('response',r=>{if(r.status()>=400)issues.push(r.status()+' '+r.url())})
   let ready=false
   try{
     await p.goto(url)
     await wait(()=>!!window.wushanNext?.activity&&!!window.wushan?.overlay&&window.wushanNext.stats().frames>2,null,25000)
     await m.move(-6,-4);await delay(550)
     await p.evaluate(record=>{
       const n=wushanNext,canvas=n.renderer.domElement,log=[]
       const stream=record?canvas.captureStream(30):null
       const recorder=record?new MediaRecorder(stream,{mimeType:'video/webm;codecs=vp8',videoBitsPerSecond:10000000}):null
       let raf,done
       if(recorder){
         const pieces=[]
         done=new Promise((res,rej)=>{
           recorder.ondataavailable=e=>{if(e.data.size)pieces.push(e.data)}
           recorder.onerror=rej
           recorder.onstop=()=>{const r=new FileReader();r.onloadend=()=>res(String(r.result).split(',')[1]);r.readAsDataURL(new Blob(pieces,{type:'video/webm'}))}
         })
         recorder.start()
       }
       const read=()=>{
         const g=n.game(),p=g.p,{rig}=n.actors[0].skin.human
         const j=key=>rig[key].matrixWorld.elements.slice(12,15)
         return {t:performance.now(),time:g.tick,p:[p.x,p.y,p.z],v:[p.vx,p.vy,p.vz],yaw:p.yaw,ground:p.grounded,
           feet:[j('footL'),j('footR')],knees:[j('shinL'),j('shinR')],hands:[j('handL'),j('handR')],
           fingers:[j('fingersL'),j('fingersR')],head:j('head'),hip:j('hip'),shoulders:[j('armL'),j('armR')],
           face:rig.head.visible,phone:j('phone'),first:n.input.first,jumpFoot:p.jumpFoot,stride:p.stride.phase,low:p.crouch,phase:p.vault,
           route:p.climb?.kind,tuck:!!p.climb?.tuck,deck:g.deck.present,ride:g.ride,prepare:p.prepare,...n.activity()}
       }
       const frame=()=>{log.push(read());raf=requestAnimationFrame(frame)}
       frame()
       window.readTake=()=>({...read(),hint:n.game().hint(),labels:[...document.querySelectorAll('#touch-buttons>*')].map(e=>[e.textContent,e.dataset.action??e.dataset.hold]),
         overlay:wushan.overlay(),events:n.game().events.map(e=>e.name)})
       window.endTake=async()=>{
         cancelAnimationFrame(raf)
         const e=n.game().events
         recorder?.stop()
         const data=await done
         stream?.getTracks().forEach(t=>t.stop())
         return {log,data,motor:e,world:wushan.events(0,{subject:'player'}).events.map(e=>e.type)}
       }
     },film)
     ready=true
     await capture('start')
     const trace=await run({name,handheld,p,m,k,c,el,capture,delay,wait,touch,point,stick,heading,film})
     await delay(380)
     if(trace)await p.evaluate(()=>window.readTake()).then(trace)
     assert.deepEqual(issues,[])
   }catch(e){
     errors.push(name+' '+e.message)
     console.log(name,'FAIL',String(e.stack).slice(0,320),issues.slice(0,3))
     if(ready)await capture('failed').catch(()=>{})
   }finally{
     if(ready){
      const {data,log,motor,world}=await p.evaluate(()=>window.endTake())
      const path=join(root,name)
      writeFileSync(path+'.json',JSON.stringify({name,url,issues,viewport,events,log,motor,world}))
      const jumps=log.slice(1).map((f,i)=>Math.hypot(...f.eye.map((n,j)=>n-log[i].eye[j])))
      const peak=Math.max(...jumps),at=jumps.indexOf(peak)+1
      const release=jumps.reduce((m,d,i)=>log[i].active&&!log[i+1].active&&log[i].first===log[i+1].first?Math.max(m,d):m,0)
      if(release>.36)errors.push(name+' camera jumped '+release+' m on release')
      console.log(name,log.length,'camera max',+peak.toFixed(3),'metres at',log[at]?.time,'events',motor.map(e=>e.name).join(','))
      results.push({name,issues,frames:log.length,peak,at,release})
      if(data){
       writeFileSync(path+'.webm',Buffer.from(data,'base64'))
       execFileSync('ffmpeg',['-loglevel','error','-y','-i',path+'.webm','-an','-vcodec','libx264','-threads','3','-preset','veryfast','-crf','16','-pix_fmt','yuv420p','-fps_mode','vfr','-movflags','+faststart',path+'.mp4'])
      }
     }
     await p.close()
   }
 }
 }finally{
   writeFileSync(join(root,'summary.json'),JSON.stringify({results,errors},null,2))
   await browser.close()
 }
 assert.deepEqual(errors,[])
}

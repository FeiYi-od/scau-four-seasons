// SPDX-License-Identifier: MIT
// Capture-only. Compare frozen frames, subpixel yaw, clipped third-person
// booms and a real walk. The repeated-pixel map is a way to find suspects,
// not a claim that animated foliage or a genuine movement is a bug.
import {launch} from '../chrome.mjs'
import {strict as assert} from 'node:assert'
import {mkdirSync,writeFileSync} from 'node:fs'

const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:4187/')
url.searchParams.set('capture','')
const browser=await launch(),pi=Math.PI
const modes=process.argv.slice(2).filter(x=>x!=='--strict')
if(!modes.length)modes.push('desktop','mobile')
const failures=[]
async function review(mode){
  const mobile=mode==='mobile'
  assert(mobile||mode==='desktop')
  const out=(process.env.QA_OUT||'local/flicker')+'/'+mode
  mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:mobile?{width:844,height:390}:{width:1000,height:640},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  const report={}
  page.on('pageerror',e=>failures.push(String(e)))
  page.on('console',e=>{
    if(e.type()==='error'||/GL_INVALID|framebuffer|feedback loop|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(e.text()))
      failures.push(e.text().slice(0,600))
  })
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.profile)
  // Fix quality through the public UI. A change of canvas size invalidates
  // any pixel-to-pixel comparison and must never be counted as motion.
  await page.keyboard.press('p')
  for(const key of ['settings','quality'])await page.locator('[data-action="'+key+'"]:visible').first().click()
  await page.keyboard.press('p')
  await page.mouse.move(-8,-8)
  await page.evaluate(()=>{
    document.activeElement?.blur()
    wushan.command({type:'cycle',pace:'paused'});wushan.renderSteps(1)
  })
  async function probe(name,id,yaw,pitch,walk=false){
    const data=await page.evaluate(async([id,yaw,pitch,walk])=>{
      const w=window.wushan
      const command=(cmd,ticks=1)=>{w.command(cmd);return w.renderSteps(ticks)}
      if(!walk){
        command({type:'travel',id:'arena.point.'+id},24)
        command({type:'look',yaw,pitch},43)
        for(let i=0;i<20;i++)w.renderSteps(7)
      }
      await w.warm()
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
      const {width,height}=canvas,count=width*height
      const read=()=>{
        if(canvas.width!==width||canvas.height!==height)throw Error('resolution changed')
        const data=new Uint8Array(4*count)
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,data)
        return data
      }
      const changes=new Uint8Array(count),previous=new Int8Array(count)
      const compare=(a,b,track)=>{
        let jumps=0
        for(let i=0;i<a.length;i+=4){
          const j=i/4,x=a[i]-b[i],y=a[i+1]-b[i+1],z=a[i+2]-b[i+2]
          const d=Math.max(Math.abs(x),Math.abs(y),Math.abs(z))
          if(d<=64)continue
          jumps++
          if(track){
            const sign=x+y+z<0?-1:1
            if(previous[j]===-sign)changes[j]++
            previous[j]=sign
          }
        }
        return jumps
      }
      w.renderSteps(0)
      const start=read()
      const base=w.renderSteps(0)
      let a=read(),camera=base.camera
      const frozen=compare(start,a,false),samples=[]
      for(let i=0;i<(walk?8:18);i++){
        const f=walk?w.renderSteps(2):command({type:'look',yaw:yaw-.00002*(i+1),pitch})
        const b=read(),eye=f.camera.eye
        const shift=Math.hypot(...eye.map((v,k)=>v-camera.eye[k]))
        samples.push({tick:f.tick,eye,shift,jumps:compare(a,b,!walk),triangles:f.metrics.triangles})
        a=b;camera=f.camera
      }
      const {image}=w.renderSteps(0,true)
      const repeated=[]
      for(let k=0;k<count;k++)if(changes[k]>0)repeated.push([changes[k],k%width,height-1-Math.floor(k/width)])
      const suspects=[]
      for(const [n,x,y] of repeated.sort((a,b)=>b[0]-a[0])){
        if(suspects.some(row=>Math.hypot(row.x-x,row.y-y)<18))continue
        const uv=[(x+.5)/width,(y+.5)/height]
        const h=w.pick(...uv).hits[0]
        suspects.push({x,y,uv,reversals:n,near:h&&{path:h.path,entity:h.entity,instance:h.instance,
          material:h.material,glb:h.glb,tile:h.tile,point:h.point}})
        if(suspects.length===8)break
      }
      return {image,width,height,actor:w.data().state.actor.p,frozen,repeated:repeated.length,suspects,
        camera,glError:gl.getError(),samples}
    },[id,yaw,pitch,walk])
    const {image,...metrics}=data
    writeFileSync(out+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    report[name]=metrics
    writeFileSync(out+'/metrics.json',JSON.stringify(report,null,2)+'\n')
    const peak=Math.max(...data.samples.map(s=>s.shift))
    const pulses=Math.max(...data.samples.map(s=>s.jumps))
    console.log(mode,name,'frozen',data.frozen,'reverse',data.repeated,'max',pulses,'eye mm',Math.round(peak*1000))
    if(data.frozen||data.glError)failures.push({mode,name,frozen:data.frozen,glError:data.glError})
    if(!walk&&process.argv.includes('--strict')&&(peak>.02||pulses>.04*data.width*data.height))
      failures.push({mode,name,peak,pulses})
  }
  await probe('boom-north','north',pi,.64)
  await probe('boom-roof','court',pi/2,.56)
  await page.keyboard.press('c')
  await probe('plaza','plaza',2.65,.18)
  await probe('front','north',pi,.25)
  await probe('court','court',pi/2,.085)
  await probe('stands','court',pi,.09)
  await probe('exit','lobby',0,.14)
  await probe('approach','north',pi,.015)
  await page.keyboard.down('w')
  for(const [label,z] of [['glass',506],['door',514],['lobby',520],['passage',529],['bowl',537],['seats',555.3]]){
    const current=await page.evaluate(z=>{
      const w=window.wushan
      for(let i=0;i<85;i++){w.renderSteps(9);if(w.data().state.actor.p[2]>=z)break}
      return w.data().state.actor.p[2]
    },z)
    assert(current>=z,'Footpath blocked at '+current)
    await probe('walk-'+label,null,0,0,true)
  }
  await page.keyboard.up('w')
  await page.close()
}
try{
  for(const mode of modes)await review(mode)
  assert.deepEqual(failures,[])
}finally{await browser.close()}

// SPDX-License-Identifier: MIT
// Measure the actual WebGL framebuffer. Freeze the simulation, then pan less
// than one pixel monotonically. A real edge can pass a pixel once. A strong
// sign reversal several times in that interval is a surface to investigate.
import assert from 'node:assert/strict'
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {launch} from '../../chrome.mjs'
const [html,manifest,folder,...names]=process.argv.slice(2)
const poses=JSON.parse(readFileSync(manifest,'utf8')).filter(q=>!names.length||names.includes(q[0]))
const mobile=!!process.env.TOUCH,mode=mobile?'mobile':'desktop',dir=resolve(folder,mode)
mkdirSync(dir,{recursive:true})
const browser=await launch(),errors=[],frames=[]
const save=data=>writeFileSync(dir+'/report.json',JSON.stringify(data,null,2)+'\n')
try{
  const page=await browser.newPage({offline:true,locale:'zh-CN',serviceWorkers:'block',isMobile:mobile,
    viewport:mobile?{width:844,height:390}:{width:1280,height:768},deviceScaleFactor:1,hasTouch:mobile})
  page.setDefaultTimeout(120000)
  page.on('pageerror',e=>errors.push(String(e)))
  page.on('console',e=>{if(/GL_INVALID|framebuffer|feedback loop|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(e.text()))errors.push(e.text().slice(0,360))})
  const u=pathToFileURL(resolve(html))
  u.searchParams.set('capture','')
  u.hash=poses[0][1]
  await page.goto(u.href,{timeout:120000})
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-9,-9)
  const start=await page.evaluate(async()=>{
    document.activeElement?.blur()
    const w=window.wushan
    const loaded=performance.now()
    w.command({type:'cycle',pace:'paused'})
    w.renderSteps(3)
    await w.warm()
    w.renderSteps(0)
    const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    return {loaded,firstWarm:performance.now(),gl:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):'n/a',
      depth:gl.getParameter(gl.DEPTH_BITS),samples:gl.getParameter(gl.SAMPLES)}
  })
  let last=poses[0][1]
  const report={mode,start,frames,errors}
  for(const [name,id,eye,target,fov=65,hour=13]of poses){
    const result=await page.evaluate(async({name,id,eye,target,fov,hour,travel})=>{
      const w=window.wushan,t0=performance.now()
      w.frameFrom(null)
      if(travel)w.command({type:'travel',id})
      w.command({type:'time',hour})
      w.renderSteps(60)
      const canvas=document.querySelector('canvas'),gl=canvas.getContext('webgl2')
      const camera=angle=>{
        const c=Math.cos(angle),s=Math.sin(angle),x=target[0]-eye[0],z=target[2]-eye[2]
        w.frameFrom({eye,target:[eye[0]+c*x-s*z,target[1],eye[2]+s*x+c*z],fov})
        return w.renderSteps(0)
      }
      camera(0);await w.warm();camera(0);await w.warm()
      const {width,height}=canvas,reach=width*height
      const ms=performance.now()-t0
      const pitch=2*Math.tan(Math.PI*fov/360)/height
      const luma=new Uint8Array(reach),rev=new Uint8Array(reach),sign=new Int8Array(reach)
      const px=new Uint8Array(reach*4)
      function capture(reset=false){
        if(canvas.width!==width||canvas.height!==height)throw Error('Capture resolution changed')
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,px)
        let jump=0
        for(let j=0,i=0;j<reach;j++,i+=4){
          const v=(px[i]+2*px[i+1]+px[i+2])>>2
          const delta=v-luma[j]
          if(!reset&&Math.abs(delta)>34){
            jump++
            const s=delta>0?1:-1
            if(sign[j]===-s)rev[j]++
            sign[j]=s
          }
          luma[j]=v
        }
        return jump
      }
      // Let shader setup / reflection settle before sampling uncompressed RGB.
      const a=camera(0)
      capture(true);camera(0)
      const frozen=capture()
      const file=w.renderSteps(0,true).image
      camera(-.22*pitch);capture(true)
      const frames=[],draws=[]
      rev.fill(0);sign.fill(0)
      for(let j=1;j<=18;j++){
        const m=camera((j/18-.5)*.44*pitch)
        frames.push(capture())
        draws.push([m.metrics.draws,m.metrics.triangles])
      }
      camera(0)
      const suspect=[],sum=[0,0,0]
      const map=document.createElement('canvas');map.width=width;map.height=height
      const ctx=map.getContext('2d'),im=ctx.createImageData(width,height)
      for(let j=0;j<reach;j++){
        const d=rev[j],x=j%width,y=height-1-Math.floor(j/width),i=(y*width+x)*4
        if(d>=1)sum[0]++
        if(d>=2)sum[1]++
        if(d>=4){sum[2]++;suspect.push([d,x,y])}
        im.data[i]=d>=2?255:luma[j]*.42
        im.data[i+1]=d>=4?49:d>=2?160:luma[j]*.42
        im.data[i+2]=d>=2?19:luma[j]*.42;im.data[i+3]=255
      }
      ctx.putImageData(im,0,0)
      const hints=[]
      for(const [d,x,y]of suspect.sort((a,b)=>b[0]-a[0])){
        if(hints.some(o=>Math.hypot(x-o.x,y-o.y)<22))continue
        const hits=w.pick((x+.5)/width,(y+.5)/height).hits.slice(0,3)
        hints.push({x,y,d,hits:hits.map(h=>({path:h.path,entity:h.entity,instance:h.instance,material:h.material,glb:h.glb,tile:h.tile,point:h.point}))})
        if(hints.length>=10)break
      }
      const errors=w.events(0).events.filter(e=>e.type==='command.rejected').map(e=>e.data)
      return {name,id,eye,target,width,height,ms,draws,frames,frozen,reverse:sum,hints,error:gl.getError(),errors,
        file,map:map.toDataURL('image/png')}
    },{name,id,eye,target,fov,hour,travel:last!==id})
    last=id
    const {file,map,...row}=result
    frames.push(row)
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(file.split(',')[1],'base64'))
    writeFileSync(dir+'/'+name+'-changes.png',Buffer.from(map.split(',')[1],'base64'))
    console.log(name,row.frozen,row.reverse.join('/'),Math.max(...row.frames),new Set(row.draws.map(a=>a.join())).size,row.errors.length)
    save(report)
  }
  assert.equal(errors.length,0,JSON.stringify(errors.slice(0,3)))
  assert.ok(frames.length>0&&frames.every(r=>!r.error&&!r.errors.length))
}finally{await browser.close()}

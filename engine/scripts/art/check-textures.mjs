// SPDX-License-Identifier: MIT
// Compare a bind pose through the game's own import path. All browser routes
// are served from memory and no GLB can initiate a network request.
import assert from 'node:assert/strict'
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {buildSync} from 'esbuild'
import {launch} from '../chrome.mjs'
import {checkDerivative,mipBytes} from './texture-profile.mjs'

const [source,balanced,lite,out]=process.argv.slice(2)
assert(out,'node scripts/art/check-textures.mjs ORIGINAL.glb BALANCED.glb LITE.glb NEW_REPORT_DIR')
const files=[source,balanced,lite].map(f=>readFileSync(f))
for(const variant of files.slice(1))checkDerivative(files[0],variant)
const code=buildSync({stdin:{contents:"export * as T from 'three';export {importModel} from './src/view/avatar/import.ts'",
  resolveDir:fileURLToPath(new URL('../../',import.meta.url))},write:false,bundle:true,minify:true,platform:'browser',
  format:'iife',globalName:'Test'}).outputFiles[0].text
mkdirSync(out)

async function compare(){
  const {T,importModel}=window.Test
  const files=await Promise.all([0,1,2].map(i=>fetch('/'+i).then(r=>r.arrayBuffer())))
  const names=['original','balanced','lite'],shots={},pixels={},stats=[]
  const renderer=new T.WebGLRenderer({antialias:true,alpha:true,preserveDrawingBuffer:true})
  const gl=renderer.getContext(),scene=new T.Scene(),camera=new T.PerspectiveCamera(28,1,.03,12)
  const size=640,ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  renderer.setSize(size,size);ctx.canvas.width=ctx.canvas.height=size
  const key=new T.DirectionalLight(0xfff1e5,2.3),rim=new T.DirectionalLight(0xdceeff,1.2)
  key.position.set(-3,4,-4);rim.position.set(2,3,4)
  scene.add(key,rim,new T.HemisphereLight(0xf3f8ff,0xffe1c9,1.65))
  const views={front:[1.63,.72,0],side:[1.63,.72,.7],body:[.88,3.96,0]}
  function render([y,d,a]){
    camera.position.set(d*Math.sin(a),y,-d*Math.cos(a));camera.lookAt(0,y,0)
    renderer.render(scene,camera)
  }
  // Exclude the background. Use 8x8 windows for local luminance SSIM.
  function quality(a,b){
    let windows=0,ssim=0,pixels=0,squared=0,changedAlpha=0
    const hist=new Uint32Array(256)
    for(let y=0;y<size;y+=8)for(let x=0;x<size;x+=8){
      let n=0,ax=0,bx=0,aa=0,bb=0,ab=0
      for(let j=y;j<y+8;j++)for(let i=x;i<x+8;i++){
        const k=(j*size+i)*4
        if(a[k+3]!==b[k+3])changedAlpha++
        if(a[k+3]<250||b[k+3]<250)continue
        for(let c=k;c<k+3;c++){
          const delta=a[c]-b[c]
          squared+=delta*delta;hist[Math.abs(delta)]++
        }
        const u=.2126*a[k]+.7152*a[k+1]+.0722*a[k+2],v=.2126*b[k]+.7152*b[k+1]+.0722*b[k+2]
        ax+=u;bx+=v;aa+=u*u;bb+=v*v;ab+=u*v;n++
      }
      pixels+=n
      if(n<32)continue
      const u=ax/n,v=bx/n
      ssim+=(2*u*v+6.5025)*(2*(ab/n-u*v)+58.5225)/((u*u+v*v+6.5025)*(aa/n-u*u+bb/n-v*v+58.5225))
      windows++
    }
    if(!windows||pixels<2000)throw Error('Capture missed the subject')
    let p95=0,acc=hist[0]
    while(acc<.95*3*pixels)acc+=hist[++p95]
    return {pixels,changedAlpha,p95,ssim:ssim/windows,psnr:squared?10*Math.log10(3*pixels*255**2/squared):null}
  }
  for(const [i,bytes] of files.entries()){
    stats.push({name:names[i],bytes:bytes.byteLength,samples:[],textures:[],quality:{}})
  }
  async function run(i,capture=false){
    const data=files[i].slice(0),s=stats[i],start=performance.now()
    const avatar=await importModel(data),loaded=performance.now()
    scene.add(avatar.root)
    avatar.root.traverse(mesh=>{if(mesh.isSkinnedMesh)mesh.pose()})
    render(views.front)
    gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
    const end=performance.now()
    if(gl.getError()||gl.isContextLost()||!renderer.info.render.triangles)throw Error('Invalid WebGL draw')
    if(capture){
      s.rig=avatar.kind
      const seen=new Set()
      avatar.root.traverse(mesh=>{
        if(!mesh.isMesh)return
        for(const m of [mesh.material].flat())for(const t of Object.values(m)){
          if(!t?.isTexture||seen.has(t))continue
          seen.add(t)
          s.textures.push({width:t.image.width,height:t.image.height,mips:t.generateMipmaps})
        }
      })
      for(const [name,view] of Object.entries(views)){
        render(view)
        ctx.clearRect(0,0,size,size);ctx.drawImage(renderer.domElement,0,0)
        const raw=ctx.getImageData(0,0,size,size).data
        if(i===0)pixels[name]=raw
        else s.quality[name]=quality(pixels[name],raw)
        shots[s.name+'-'+name]=ctx.canvas.toDataURL('image/png').split(',')[1]
      }
    }else s.samples.push({importMs:loaded-start,drawMs:end-loaded,totalMs:end-start})
    scene.remove(avatar.root);avatar.dispose()
  }
  for(const i of [0,1,2])await run(i,true)
  for(const order of ['012','120','201','210','102','021'])for(const i of order)await run(Number(i))
  const ext=gl.getExtension('WEBGL_debug_renderer_info'),gpu=ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)
  renderer.dispose()
  return {gpu,views,size,stats,shots}
}

const browser=await launch()
try{
  const page=await browser.newPage({serviceWorkers:'block'})
  await page.route('**/*',route=>{
    const url=new URL(route.request().url())
    if(url.origin!=='https://textures.invalid')return route.abort()
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8">'})
    if(/^\/[012]$/.test(url.pathname))return route.fulfill({contentType:'model/gltf-binary',body:files[Number(url.pathname.slice(1))]})
    return route.abort()
  })
  await page.goto('https://textures.invalid/')
  await page.addScriptTag({content:code})
  const {shots,...report}=await page.evaluate(compare)
  report.chromium=browser.version()
  for(const s of report.stats){
    assert(s.textures.length,'No texture decoded')
    s.mipBytes=s.textures.reduce((n,t)=>n+(t.mips?mipBytes(t.width,t.height):4*t.width*t.height),0)
    s.median={}
    for(const key of Object.keys(s.samples[0])){
      const ordered=s.samples.map(sample=>sample[key]).sort((a,b)=>a-b)
      s.median[key]=(ordered[2]+ordered[3])*.5
    }
    console.log(s.name,s.bytes,s.mipBytes,s.median,s.quality)
  }
  for(const [stem,base64] of Object.entries(shots))
    writeFileSync(join(out,stem+'.png'),Buffer.from(base64,'base64'),{flag:'wx'})
  writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n',{flag:'wx'})
}finally{await browser.close()}

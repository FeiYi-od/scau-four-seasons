// SPDX-License-Identifier: MIT
// node scripts/inspection/liuyi/track.mjs dist/worlds/campus local/check-bends
// The first pose is the original 393 x 852 penalty camera. The scene clock,
// eye position and FOV remain fixed for comparisons against older builds.
import {launch,settleCapture} from '../../chrome.mjs'
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs'
import {resolve,sep} from 'node:path'
import {PerspectiveCamera,Vector3,Quaternion} from 'three'
import assert from 'node:assert/strict'
const [root,folder,...opts]=process.argv.slice(2)
const base=resolve(root)
const q=[-0.24538840309146337,-0.0013458519979754186,-0.00034067293888028985,0.9694238517039747],eye=[-283.70483197703464,3.2232452883203315,-658.8191555750022]
const target=new Vector3(0,0,-46).applyQuaternion(new Quaternion(...q)).add(new Vector3(...eye)).toArray()
const poses=[
  ['penalty',eye,target,75.45944169881325],
  ['bend',[-275,-1.2,-692],[-278,-3,-714],57],
  ['north',[-278,24,-696],[-278,-3,-708],60],
  ['sky',[-284.7,74,-627],[-284.7,-3,-626.5],118],
  ['far',[-285,19,-581],[-285,-3,-708],43],
  ['track',[-244.5,-1.20,-632],[-244.5,-3,-695],62],
  ['south',[-285,3.25,-594],[-284.8,-3,-550],75.4594],
  ['curb',[-269,-1.2,-718],[-275,-3,-710],58],
  ['close',[-273,-1.1,-705],[-274,-2.86,-709.5],58]
]

// Compare each projected stroke to the grass one metre either side.
// Skip intersections, which are also painted. Sample the saved JPEG so
// this catches both geometry loss and cuts introduced by the shader.
async function markings(page,image,pose){
  const {width,height}=page.viewportSize()
  const camera=new PerspectiveCamera(pose.fov,width/height,.055,2000)
  camera.position.fromArray(pose.eye);camera.quaternion.fromArray(pose.q)
  camera.updateMatrixWorld()
  const angle=-.0027766,c=Math.cos(angle),s=Math.sin(angle)
  const point=(x,z)=>{
    const p=new Vector3(-284.728+c*x+s*z,-2.87,-626.657+c*z-s*x).project(camera)
    return [Math.floor(width*(1+p.x)/2),Math.floor(height*(1-p.y)/2)]
  }
  const groups={circle:[],middle:[],box:[],arc:[]}
  const sample=(group,x,z,u,v)=>groups[group].push([-.22,0,.22,-1,1].map(d=>point(x+d*u,z+d*v)))
  for(let i=0;i<180;i++){
    const a=i*Math.PI/90,x=Math.cos(a),z=Math.sin(a)
    if(Math.abs(z)>.16)sample('circle',9.15*x,9.15*z,x,z)
  }
  for(let x=-32;x<32;x+=.33)if(Math.abs(Math.abs(x)-9.15)>1.1)sample('middle',x,0,0,1)
  for(const sign of [-1,1]){
    for(let x=-19;x<19;x+=.33)if(Math.abs(Math.abs(x)-7.3)>2)sample('box',x,sign*(50.6907-16.5),0,1)
    for(let i=0;i<44;i++){
      const a=.73*(2*i/43-1),u=Math.sin(a),v=-sign*Math.cos(a)
      sample('arc',9.15*u,sign*(50.6907-11)+9.15*v,u,v)
    }
  }
  return page.evaluate(async({image,groups,width,height})=>{
    const img=new Image()
    img.src=image;await img.decode()
    const canvas=document.createElement('canvas')
    canvas.width=width;canvas.height=height
    const ctx=canvas.getContext('2d')
    ctx.drawImage(img,0,0,width,height)
    const data=ctx.getImageData(0,0,width,height).data
    const light=([x,y])=>{
      const k=4*(y*width+x)
      return (data[k]+data[k+1]+data[k+2])/3
    }
    return Object.fromEntries(Object.entries(groups).map(([key,rows])=>{
      const visible=rows.filter(row=>{
        const [a,b,c,left,right]=row.map(light)
        return Math.max(a,b,c)>(left+right)/2+6
      }).length
      return [key,{visible,samples:rows.length}]
    }))
  },{image,groups,width,height})
}

const url='http://127.0.0.1:48218', browser=await launch()
try{
for(const mobile of [true,false]){
  if(opts.includes('--mobile')&&!mobile||opts.includes('--desktop')&&mobile)continue
  const out=resolve(folder,mobile?'touch':'wide'),errors=[],shots=[]
  mkdirSync(out,{recursive:true})
  const page=await browser.newPage({viewport:mobile?{width:393,height:852}:{width:1440,height:842},
    hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1,locale:'zh-CN',serviceWorkers:'block'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))errors.push(m.text().slice(0,500))})
  await page.route('**/*',async r=>{
    const u=new URL(r.request().url()),path=resolve(base,'.'+decodeURIComponent(u.pathname==='/'?'/index.html':u.pathname))
    if(u.origin!==url||!path.startsWith(base+sep)||!existsSync(path))return r.abort()
    return r.fulfill({path})
  })
  await page.goto(url+'/?capture#liuyi.kickoff')
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-16,-16)
  await page.evaluate(()=>document.activeElement?.blur())
  await settleCapture(page)
  let interrupted
  if(opts.includes('--interrupt')){
    interrupted=await page.evaluate(async poses=>{
      const w=window.wushan
      const queue=()=>w.renderSteps(0).metrics.campus.stream.queue
      const before=queue()
      // Move only the diagnostic camera. Interrupt in-flight WSP requests
      // before returning to the opposite bend or opening the whole field.
      for(const i of [2,3,7,4,0]){
        w.frameFrom({eye:[-826,12,208],target:[-817,-8,211],fov:72})
        w.renderSteps(2)
        await new Promise(resolve=>setTimeout(resolve,5))
        const [,eye,target,fov]=poses[i]
        w.frameFrom({eye,target,fov})
        w.renderSteps(1)
        await new Promise(resolve=>requestAnimationFrame(resolve))
      }
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(6)}
      return {before,after:queue()}
    },poses)
    const {before,after}=interrupted
    assert(after.cancelled>before.cancelled)
    assert.equal(after.failed,0)
    assert.equal(after.pending+after.active,0)
  }
  for(const [name,eye,target,fov]of poses){
    const shot=await page.evaluate(async({eye,target,fov,sample})=>{
      const w=window.wushan
      w.frameFrom({eye,target,fov})
      w.command({type:'time',hour:14});w.renderSteps(3)
      const start=performance.now()
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(6)}
      const warm=performance.now()-start
      for(let i=0;i<7;i++)w.renderSteps(9)
      document.activeElement?.blur()
      const {camera,image,metrics}=w.renderSteps(0,true)
      const cpu=[],spans=[]
      if(sample){
        const frame=()=>new Promise(r=>requestAnimationFrame(r))
        let t=await frame()
        for(let i=0;i<84;i++){
          const s=performance.now();w.renderSteps(1);const ms=performance.now()-s
          const u=await frame()
          if(i>=12){cpu.push(ms);spans.push(u-t)}
          t=u
        }
      }
      const p95=a=>+a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1].toFixed(2)
      return {image,camera,warm,draws:metrics.draws,triangles:metrics.triangles,ready:metrics.campus?.stream?.sites.ready,failures:metrics.campus?.errors,
        perf:sample?{frames:spans.length,fps:Math.round(72000/spans.reduce((x,y)=>x+y)),p95:p95(spans),cpu95:p95(cpu)}:undefined}
    },{eye,target,fov,sample:name==='penalty'||name==='north'||name==='sky'})
    const {image,...data}=shot
    writeFileSync(out+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    console.log(name,Math.round(data.warm),data.triangles,data.draws,data.perf??'')
    if(name==='sky'){
      data.markings=await markings(page,image,data.camera)
      if(opts.includes('--proof'))for(const [key,row] of Object.entries(data.markings))
        assert(row.visible>=.96*row.samples,key+' marking disappeared')
    }
    shots.push({name,...data})
    if(errors.length)break
  }
  assert(shots.every(s=>!s.failures?.length),JSON.stringify(shots.map(s=>s.failures)))
  writeFileSync(out+'/report.json',JSON.stringify({browser:browser.version(),errors,interrupted,shots},null,2))
  assert.deepEqual(errors,[])
  await page.close()
}
}finally{await browser.close()}

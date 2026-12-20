// SPDX-License-Identifier: MIT
// Fixed comparison cameras, all in the campus XYZ frame. Keep the source
// camera poses independent from placement code to catch a changed transform.
import {launch,settleCapture} from '../../chrome.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const shots=[
  ['approach',[-1012,7.91,-384.8],[-1043,11.2,-384.8],9.5],
  ['south',[-1058,9.3,-345],[-1057,12,-370],9.3],
  ['west',[-1114,31,-367],[-1056,9.3,-386],9.3],
  ['inner',[-1072,4.32,-391.06],[-1051,9.7,-392.65],11.9],
  ['corridor',[-1034.34,8.17,-376.36],[-1050,7.96,-376.36],13.1],
  ['stairs',[-1036.55,8.18,-376.49],[-1036.55,9.4,-371],12.2],
  ['north',[-1072,7.3,-417],[-1050,11,-401],16.3],
  ['bike',[-1059.93,4.31,-405.01],[-1062,3.65,-402.66],10.2],
  ['open',[-1031.65,8.1,-373.95],[-1031.63,7.78,-367.32],11.5,72],
  ['booth',[-1042.83,8.02,-367.5],[-1042.83,7.92,-373.66],14.2,75],
  ['mixed',[-1041.514,8.13,-395.88],[-1041.52,7.72,-402.22],10,73],
  ['gallery',[-1052.54,8.12,-403.98],[-1073.9,8.17,-403.81],10,63],
  ['terrace',[-1078.36,18.99,-372.33],[-1068.3,19.51,-375.08],9.5,70],
  ['basement',[-1034.64,4.42,-365.3],[-1034.73,4.04,-372.95],11.7,70],
  ['westpass',[-1059.78,4.44,-365.28],[-1059.81,4.1,-375.22],10.9,65],
  ['sill',[-1034.0,6.44,-358.06],[-1036.4,4.05,-365.1],9.7,72],
  ['base',[-1069.51,4.22,-359.86],[-1059.72,3.41,-365.51],10.7,70],
  ['threshold',[-1031.7,8.17,-376.22],[-1031.68,6.74,-373.98],12.9,70],
  ['westbase',[-1088.2,2.45,-356.19],[-1072.98,4.65,-365.16],9.65,72],
  ['street',[-1060.98,4.17,-410.43],[-1062.1,4.13,-402.95],12.2,67],
  ['join',[-1085.64,4.15,-386.53],[-1082.9,3.13,-377.05],10.6,67],
  ['walkway',[-1053.2,4.59,-404.91],[-1064.21,3.61,-404.12],12.4,68],
  ['laundry',[-1054.65,9.7,-357.4],[-1052.5,9.9,-366.2],10.5,60],
  ['landing',[-1035.66,8.13,-379.56],[-1030.52,7.88,-375.17],10.85],
  ['yard',[-1051.23,4.31,-390.96],[-1046.6,7.15,-394.18],10.2,67],
  ['plaza',[145,3.8,467],[141,6,520],10.7,64],
  ['return',[-1034.34,8.17,-376.36],[-1050,7.96,-376.36],13.1]
]
const url=new URL(process.env.WUSHAN_URL||'http://127.0.0.1:42473/worlds/campus/')
assert.equal(url.hostname,'127.0.0.1')
url.searchParams.set('capture','')
const mobile=process.env.MOBILE==='1',baseline=process.env.BASELINE==='1'
const selected=process.argv.slice(2), frames=Number(process.env.SAMPLE_FRAMES??0)
const dir=process.env.QA_OUT||'local/hs17'+(mobile?'-mobile':'')
mkdirSync(dir,{recursive:true})
const browser=await launch(),errors=[],records=[]
try{
  const page=await browser.newPage({viewport:mobile?{width:852,height:393}:{width:1440,height:868},
    isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1,locale:'zh-CN'})
  page.setDefaultTimeout(90000)
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/GL_INVALID|THREE.WebGLProgram|WebGL.*(?:error|lost)/i.test(m.text()))
      errors.push(m.text().slice(0,600))
  })
  await page.route('**/*',r=>new URL(r.request().url()).origin===url.origin?r.continue():r.abort())
  await page.goto(url.href)
  await page.waitForFunction(()=>window.wushan?.renderSteps)
  await page.mouse.move(-10,-10)
  await page.evaluate(()=>document.activeElement?.blur())
  await settleCapture(page)
  const boot=await page.evaluate(()=>({ms:performance.now(),coarse:matchMedia('(pointer: coarse)').matches,
    sites:window.wushan.metrics().campus?.stream?.sites}))
  assert.equal(boot.coarse,mobile)
  assert(!boot.sites?.ready.some(s=>s.startsWith('hs17')))
  for(const [name,eye,target,hour,fov=63] of shots){
    if(selected.length&&!selected.includes(name))continue
    const shot=await page.evaluate(async({eye,target,hour,fov,frames})=>{
      const w=window.wushan
      w.frameFrom({eye,target,fov})
      w.command({type:'time',hour})
      w.renderSteps(3)
      const start=performance.now()
      for(let i=0;i<3;i++){await w.warm();w.renderSteps(6)}
      const warm=performance.now()-start
      for(let i=0;i<9;i++)w.renderSteps(9)
      let sample
      if(frames){
        const next=()=>new Promise(resolve=>requestAnimationFrame(resolve))
        const spans=[],cpu=[]
        let t=await next()
        for(let i=0;i<frames+12;i++){
          const at=performance.now()
          w.renderSteps(1)
          const work=performance.now()-at,now=await next()
          if(i>=12){spans.push(now-t);cpu.push(work)}
          t=now
        }
        const p95=a=>Number(a.sort((a,b)=>a-b)[Math.ceil(a.length*.95)-1].toFixed(1))
        sample={frames,fps:Math.round(1000*frames/spans.reduce((a,b)=>a+b,0)),p95:p95(spans),cpu95:p95(cpu)}
      }
      document.activeElement?.blur()
      const {camera,image,metrics}=w.renderSteps(0,true)
      const profile=w.profile(),hs17={triangles:0,draws:0,instances:0}
      for(const row of profile.rows)if(/^HS17 /i.test(row.material)||/^hs17-/i.test(row.node)){
        hs17.triangles+=row.triangles
        hs17.draws+=row.draws
        hs17.instances+=row.instances
      }
      return {image,camera,warm,sample,hs17,draws:metrics.draws,triangles:metrics.triangles,
        sites:metrics.campus?.stream?.sites,pick:w.pick(.5,.5).hits[0]}
    }, {eye,target,hour,fov,frames})
    const {image,...data}=shot
    writeFileSync(dir+'/'+name+'.jpg',Buffer.from(image.split(',')[1],'base64'))
    console.log(name,Math.round(data.warm),data.triangles,data.draws,data.sample??'',data.sites?.ready,data.pick?.glb?.sourceId)
    records.push({name,...data})
    writeFileSync(dir+'/report.json',JSON.stringify({boot,errors,shots:records},null,2))
  }
  if(process.env.SWEEP==='1'){
    const pans=await page.evaluate(sweep)
    writeFileSync(dir+'/motion.json',JSON.stringify(pans,null,2))
    for(const p of pans)console.log(p.name,p.mean,p.bright,p.flicker)
  }
  assert.deepEqual(errors,[])
  for(const s of records){
    assert(!s.sites?.failed,JSON.stringify(s.sites?.errors))
    if(!baseline)assert.equal(s.sites?.ready.includes('hs17'),s.name!=='plaza',s.name+' hs17 residency')
  }
}finally{await browser.close()}

// Move the camera parallel to flat patches by three physical pixels at
// their measured depth. Compare raw frames after cancelling that motion.
// Values remain diagnostic, since antialiasing depends on the GPU.
async function sweep(){
  const w=window.wushan,canvas=document.querySelector('canvas')
  const crop=document.createElement('canvas')
  const width=crop.width=Math.min(260,canvas.width>>2)
  const height=crop.height=Math.min(180,canvas.height>>2)
  const context=crop.getContext('2d',{willReadFrequently:true})
  const result=[]
  for(const [name,eye,target]of [
    ['room',[-1031.66,8.1,-371.9],[-1031.66,6.6,-371.91]],
    ['gallery',[-1031.66,8.1,-376.43],[-1031.66,6.595,-376.44]],
    ['brick',[-1032.81,7.39,-376.35],[-1032.81,7.39,-375.46]],
    ['entry',[-1034.5,4.45,-365.41],[-1034.5,3,-365.42]],
    ['shelter',[-1059.92,4.45,-404.12],[-1059.92,3,-404.13]]
  ]){
    const fov=56
    w.frameFrom({eye,target,fov});w.command({type:'time',hour:11.1})
    w.renderSteps(2);await w.warm();w.renderSteps(3)
    const depth=Math.hypot(...eye.map((a,i)=>a-target[i]))
    const dx=6*depth*Math.tan(fov*Math.PI/360)/canvas.height
    const offset=target[2]>eye[2]?-3:3
    let prev,total=0,spike=0,n=0,peak=0,low=255,bright=0
    for(let i=-8;i<=8;i++){
      const pan=p=>[p[0]+i*dx,p[1],p[2]]
      w.frameFrom({eye:pan(eye),target:pan(target),fov})
      w.renderSteps(0)
      context.drawImage(canvas,-Math.floor((canvas.width-width)/2),-Math.floor((canvas.height-height)/2))
      const raw=context.getImageData(0,0,width,height).data
      for(let j=0;j<raw.length;j+=4){
        const x=(j>>2)%width,y=raw[j]*.2126+raw[j+1]*.7152+raw[j+2]*.0722
        low=Math.min(low,y);peak=Math.max(peak,y)
        if(y>247)bright++
        if(!prev||x<3||x>=width-3)continue
        const k=j+4*offset
        const err=Math.abs(y-prev[k]*.2126-prev[k+1]*.7152-prev[k+2]*.0722)
        total+=err
        if(err>24)spike++
        n++
      }
      prev=raw
    }
    if(peak-low<1)throw Error('Empty material probe '+name)
    result.push({name,frames:17,low,peak,mean:total/n,bright:bright/(width*height*17),flicker:spike/n})
  }
  return result
}
